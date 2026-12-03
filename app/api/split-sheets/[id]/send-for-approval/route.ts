import { NextResponse } from 'next/server'
import { createApiClient, createServiceClient } from '@/lib/supabase/server'
import {
  generateApprovalToken,
  validateApprovalTotal,
  APPROVAL_TOKEN_EXPIRY_DAYS,
} from '@/lib/split-sheets/approval'
import { sendEmail } from '@/lib/email'
import { esc } from '@/lib/email/esc'
import { checkRateLimit } from '@/lib/security/rate-limit'
import { assertEditable, type SplitSheetStatus } from '@/lib/split-sheets/lifecycle'
import { SPLIT_SHEET_RPC_WRITES } from '@/lib/split-sheets/rpc-writes-flag'

// ─── Task 2 slice B: mint-in-progress copy for a refused re-send ──────
// A re-send resets the WHOLE approval cycle -- every party's approved_at
// and counter_proposal are cleared (M-1, 255:703-711) -- so letting one
// land while a signature request is being prepared for the terms on
// offer right now would reset consensus under a document already going
// out for signature. This refusal is scoped to the whole call, not one
// party's action, which is why it shares the approve route's reasoning
// but needs its own copy.
const MINT_IN_PROGRESS_MESSAGE =
  "We're getting a signature request ready for this split sheet. Sending it again right now would reset every collaborator's approval, so give it a few minutes and try again."

type SendForApprovalOutcome =
  | 'ok'
  | 'not_found'
  | 'forbidden'
  | 'frozen'
  | 'mint_in_progress'
  | 'stale'
  | 'empty'
  | 'invalid_total'

type SendForApprovalRpcRow = {
  outcome: SendForApprovalOutcome
  sheet_id: string | null
  sheet_status: string | null
  party_id: string | null
  party_name: string | null
  party_email: string | null
  split_percentage: number | null
  approval_token: string | null
}

// ─── POST /api/split-sheets/[id]/send-for-approval ───────────────────
// Generates a per-party approval token and emails each party the link to
// /approve/[token]. Ownership verified via .eq('initiator_user_id') before
// any service-client write (T-01-12).
//
// Task 2 slice B (pre-C2a RPC plan): calls split_sheet_send_for_approval
// when SPLIT_SHEET_RPC_WRITES is true. The pre-read below (steps 1-3) is
// kept for BOTH flag states -- it is load-bearing three ways: it supplies
// p_expected_status (the CAS token), it supplies song_name for the emails
// below (the RPC does not return it, 255:577-584), and it is what makes a
// malformed path id a 404 here rather than an opaque 500 from UUID
// coercion inside the RPC call. With the flag false, everything from
// "Service client" onward runs exactly as it did before Task 2 -- a diff
// against origin/main proves nothing moved.
export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  // ── 1. Auth gate — must be an authenticated user ──────────────────
  const apiClient = await createApiClient()
  const {
    data: { user },
  } = await apiClient.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  // Per-sender send limit: 20 per hour, fail-closed, before any token or email.
  if (await checkRateLimit(`split-approval-send:${user.id}`, { windowMs: 60 * 60 * 1000, maxAttempts: 20, failClosed: true })) {
    return NextResponse.json({ error: 'Too many requests. Please try again later.' }, { status: 429 })
  }

  const { id } = await params

  // ── 2. Verify ownership before any service-client write (T-01-12) ─
  // Narrowed from split_sheet_parties(*) to the safe columns this route uses —
  // migration 115 revoked the authenticated client's approval_token access, and
  // this route GENERATES fresh tokens (below) rather than reading them (audit #1).
  const { data: sheet, error: sheetError } = await apiClient
    .from('split_sheets')
    .select('*, split_sheet_parties(id, name, email, role, split_percentage)')
    .eq('id', id)
    .eq('initiator_user_id', user.id)
    .maybeSingle()

  if (sheetError || !sheet) {
    return NextResponse.json({ error: 'Not found or not authorized' }, { status: 404 })
  }

  // ── 3. Re-validate 100% total before sending ─────────────────────
  const parties = (sheet.split_sheet_parties ?? []) as {
    id: string
    name: string
    email: string | null
    role: string | null
    split_percentage: number
  }[]

  if (parties.length === 0) {
    return NextResponse.json({ error: 'Split sheet has no parties' }, { status: 400 })
  }

  if (!validateApprovalTotal(parties.map(p => p.split_percentage))) {
    return NextResponse.json({ error: 'Splits must total 100% before sending' }, { status: 400 })
  }

  if (SPLIT_SHEET_RPC_WRITES) {
    return handleSendForApprovalViaRpc(id, user.id, sheet.song_name as string, sheet.status as string)
  }

  return handleLegacy(sheet as { song_name: string }, parties, id)
}

// ─── Legacy path — byte-for-byte what this route did before Task 2 ────
// Unchanged from before the RPC flag existed. The only path when
// SPLIT_SHEET_RPC_WRITES is false.
async function handleLegacy(
  sheet: { song_name: string },
  parties: {
    id: string
    name: string
    email: string | null
    role: string | null
    split_percentage: number
  }[],
  id: string
) {
  // ── 4. Service client — cross-user party rows (ownership already verified) ─
  const service = createServiceClient()

  // Calculate expiry date
  const expiresAt = new Date()
  expiresAt.setDate(expiresAt.getDate() + APPROVAL_TOKEN_EXPIRY_DAYS)

  // ── 5. Generate tokens + update each party row ────────────────────
  // CHECKED, and the whole request fails before a single email goes out.
  // The emails below build their /approve/<token> URLs from this in-memory
  // map and used to send regardless, so a lost write mailed a collaborator
  // a real approval link whose token existed in no database row —
  // /approve/<token> could never resolve it, and the initiator was told
  // `ok`. Each token enters the map only once its write has landed.
  //
  // Failing the whole request leaves nothing user-visible behind: no email
  // was sent, the sheet keeps its previous status, and a retry regenerates
  // every token from scratch. There is no transaction around the loop, so
  // earlier parties may hold fresh tokens — harmless, because a token is
  // only reachable through an email that was never sent.
  const tokenMap: Record<string, string> = {}
  for (const party of parties) {
    const token = generateApprovalToken()
    const { error: tokenError } = await service
      .from('split_sheet_parties')
      .update({
        approval_token: token,
        token_expires_at: expiresAt.toISOString(),
        approval_status: 'pending',
      })
      .eq('id', party.id)

    if (tokenError) {
      return NextResponse.json({ error: 'Request could not be completed.' }, { status: 500 })
    }
    tokenMap[party.id] = token
  }

  // Update sheet status to pending_approval — CHECKED: the `ok` below is
  // the initiator's only signal that the sheet is out for approval, and a
  // sheet that never left its previous status is not out for approval.
  const { error: sheetStatusError } = await service
    .from('split_sheets')
    .update({ status: 'pending_approval' })
    .eq('id', id)

  if (sheetStatusError) {
    return NextResponse.json({ error: 'Request could not be completed.' }, { status: 500 })
  }

  // ── 6. Send approval emails (best-effort) ─────────────────────────
  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? ''
  const songName = sheet.song_name as string
  // User-supplied strings are escaped before landing in email HTML; the text part stays raw.
  const songNameHtml = esc(songName)
  // Subject is plain text: keep it on one line instead of HTML-escaping it.
  const songNameSubject = songName.replace(/[\r\n]+/g, ' ')

  // Build a summary of all parties for the email body
  const splitSummaryRows = parties
    .map(p => `<tr><td style="padding:4px 8px">${esc(p.name)}</td><td style="padding:4px 8px;text-align:right">${esc(String(p.split_percentage))}%</td></tr>`)
    .join('')
  const splitSummaryHtml = `<table style="border-collapse:collapse;width:100%;max-width:400px"><tbody>${splitSummaryRows}</tbody></table>`

  const failed: string[] = []
  let sent = 0

  for (const party of parties) {
    if (!party.email) continue
    const token = tokenMap[party.id]
    const approveUrl = `${appUrl}/approve/${token}`

    const result = await sendEmail({
      to: party.email,
      subject: `Split sheet approval requested for "${songNameSubject}"`,
      html: `
        <h2>You've been sent a split sheet for approval</h2>
        <p>The song <strong>${songNameHtml}</strong> has the following proposed splits:</p>
        ${splitSummaryHtml}
        <p>Click the link below to approve or propose a different split:</p>
        <p><a href="${esc(approveUrl)}" style="display:inline-block;padding:10px 20px;background:#818CF8;color:#fff;border-radius:8px;text-decoration:none;font-weight:600">Review split sheet</a></p>
        <p style="color:#888;font-size:12px">This link expires in ${APPROVAL_TOKEN_EXPIRY_DAYS} days.</p>
      `,
      text: `Split sheet approval for "${songName}"\n\n${parties.map(p => `${p.name}: ${p.split_percentage}%`).join('\n')}\n\nReview: ${approveUrl}`,
    })

    if (result.ok) {
      sent++
    } else {
      failed.push(party.email)
    }
  }

  return NextResponse.json({ ok: true, sent, ...(failed.length > 0 ? { failed } : {}) })
}

// ─── RPC path — SPLIT_SHEET_RPC_WRITES === true ────────────────────────
// Calls split_sheet_send_for_approval (migration 255). No local token
// generation or sheet-status write -- the RPC does both, atomically, with
// exact affected-row verification and a CAS on the status the pre-read
// above already captured. Returns one row per party with its fresh
// approval_token so the emails below can be sent AFTER commit (255:581).
async function handleSendForApprovalViaRpc(
  sheetId: string,
  actorId: string,
  songName: string,
  sheetStatus: string
) {
  const service = createServiceClient()

  const expiresAt = new Date()
  expiresAt.setDate(expiresAt.getDate() + APPROVAL_TOKEN_EXPIRY_DAYS)

  const { data, error } = await service.rpc('split_sheet_send_for_approval', {
    p_sheet_id: sheetId,
    p_actor_id: actorId,
    p_token_expires_at: expiresAt.toISOString(),
    p_expected_status: sheetStatus,
  })

  if (error) {
    return NextResponse.json({ error: 'Request could not be completed.' }, { status: 500 })
  }

  const rows = (data as SendForApprovalRpcRow[] | null) ?? []
  const first = rows[0]
  if (!first) {
    return NextResponse.json({ error: 'Request could not be completed.' }, { status: 500 })
  }

  switch (first.outcome) {
    case 'not_found':
    case 'forbidden':
      // Collapsed into the same shape the pre-read's own ownership check
      // already answers (":45-47" above) -- a race between that read and
      // this call lands in the identical not-found-or-unauthorized
      // response the caller gets today, rather than growing a second
      // ownership-failure message.
      return NextResponse.json({ error: 'Not found or not authorized' }, { status: 404 })
    case 'frozen': {
      // NEW -- today's route has no lifecycle gate at all and would send
      // over a frozen sheet. Reuse assertEditable's own copy rather than
      // growing a second set of freeze-boundary strings, same pattern as
      // the approve route's 'frozen' mapping. The RPC only returns
      // 'frozen' when sheet_status is esign_pending or executed
      // (255:619-626).
      const gate = assertEditable((first.sheet_status ?? 'esign_pending') as SplitSheetStatus, false)
      const message = gate.ok ? 'This split sheet can no longer be edited.' : gate.error
      const status = gate.ok ? 409 : gate.status
      return NextResponse.json({ error: message }, { status })
    }
    case 'mint_in_progress':
      // NEW -- unlike an approve, a re-send is refused outright while a
      // mint claim is live for this sheet, because it resets every
      // party's consensus (M-1) under a document already being prepared
      // for signature. See the module-level comment on this message.
      return NextResponse.json({ error: MINT_IN_PROGRESS_MESSAGE }, { status: 409 })
    case 'stale':
      // NEW -- the sheet's status changed between the pre-read above and
      // this call (another request raced it). The caller's view is out
      // of date rather than wrong, so this is a conflict, not a client
      // error.
      return NextResponse.json(
        { error: 'This split sheet changed since you loaded it. Refresh the page and try again.' },
        { status: 409 }
      )
    case 'empty':
      // Mirrors the pre-read's own empty-parties 400 above; reachable
      // here only if every party was removed between that read and this
      // call.
      return NextResponse.json({ error: 'Split sheet has no parties' }, { status: 400 })
    case 'invalid_total':
      // NEW to this route's outcome list (the original survey missed it)
      // -- mirrors the pre-read's own total-validation 400 above;
      // reachable here only if a split changed between that read and
      // this call.
      return NextResponse.json({ error: 'Splits must total 100% before sending' }, { status: 400 })
    case 'ok':
      break
    default:
      // An outcome with no mapping here is an unhandled branch in a money
      // path. Fail closed rather than guess at a status code.
      return NextResponse.json({ error: 'Request could not be completed.' }, { status: 500 })
  }

  // ── Send approval emails (best-effort), outside and after the commit ──
  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? ''
  // User-supplied strings are escaped before landing in email HTML; the text part stays raw.
  const songNameHtml = esc(songName)
  // Subject is plain text: keep it on one line instead of HTML-escaping it.
  const songNameSubject = songName.replace(/[\r\n]+/g, ' ')

  // Build a summary of all parties for the email body
  const splitSummaryRows = rows
    .map(
      p =>
        `<tr><td style="padding:4px 8px">${esc(p.party_name ?? '')}</td><td style="padding:4px 8px;text-align:right">${esc(String(p.split_percentage ?? ''))}%</td></tr>`
    )
    .join('')
  const splitSummaryHtml = `<table style="border-collapse:collapse;width:100%;max-width:400px"><tbody>${splitSummaryRows}</tbody></table>`

  const failed: string[] = []
  let sent = 0

  for (const row of rows) {
    if (!row.party_email) continue
    const approveUrl = `${appUrl}/approve/${row.approval_token}`

    const result = await sendEmail({
      to: row.party_email,
      subject: `Split sheet approval requested for "${songNameSubject}"`,
      html: `
        <h2>You've been sent a split sheet for approval</h2>
        <p>The song <strong>${songNameHtml}</strong> has the following proposed splits:</p>
        ${splitSummaryHtml}
        <p>Click the link below to approve or propose a different split:</p>
        <p><a href="${esc(approveUrl)}" style="display:inline-block;padding:10px 20px;background:#818CF8;color:#fff;border-radius:8px;text-decoration:none;font-weight:600">Review split sheet</a></p>
        <p style="color:#888;font-size:12px">This link expires in ${APPROVAL_TOKEN_EXPIRY_DAYS} days.</p>
      `,
      text: `Split sheet approval for "${songName}"\n\n${rows.map(p => `${p.party_name}: ${p.split_percentage}%`).join('\n')}\n\nReview: ${approveUrl}`,
    })

    if (result.ok) {
      sent++
    } else {
      failed.push(row.party_email)
    }
  }

  // ok: true even when every send above failed -- the RPC already
  // committed the token/status change, so there is nothing left to roll
  // back. This mirrors the legacy path's own shape (it has never checked
  // sendEmail's result before answering ok) rather than fixing it; the
  // M-1 interaction this guards is tested explicitly (all-sends-fail).
  return NextResponse.json({ ok: true, sent, ...(failed.length > 0 ? { failed } : {}) })
}
