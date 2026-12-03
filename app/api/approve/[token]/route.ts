import { NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'
import { sendEmail } from '@/lib/email'
import { buildInitiatorNotification } from '@/lib/split-sheets/initiator-notification'
import { identityDigest } from '@/lib/split-sheets/identity-policy'
import { resolvePartyIdentitiesForSheet } from '@/lib/split-sheets/resolve-party-identities.server'
import { assertEditable, type SplitSheetStatus } from '@/lib/split-sheets/lifecycle'
import { SPLIT_SHEET_RPC_WRITES } from '@/lib/split-sheets/rpc-writes-flag'

// ─── §7 identity-update allowlist ──────────────────────────────────────
// Mass-assignment defense (V5): only these fields may be written by the
// identity action, to the token's OWN party row. No free-text field —
// legal_name/pro/ipi/publishing_designee/administrator are all structured
// rights-registry values, never a caller-supplied note (P18-13).
const IDENTITY_FIELDS = ['legal_name', 'pro', 'ipi', 'publishing_designee', 'administrator'] as const

// ─── §7 collaborators write-back allowlist (Ruling 2, Finding D) ───────
// PERSON-SCOPED ONLY. legal_name/pro/ipi describe the person and are safe
// to propagate onto their roster-wide collaborators row so future sheets
// pick them up. publishing_designee and administrator are WORK-SPECIFIC —
// a publisher/administrator choice for THIS song is not a fact about the
// person, and collaborators.administrator exists (018/063) but this path
// must never write it (Finding D: the tempting `publishing_designee ->
// publisher` mapping is the same error in the opposite direction — a
// work-specific choice would become a person-scoped default for every
// future sheet). The two work-specific fields land ONLY on this sheet's
// own split_sheet_parties row, never on collaborators.
const COLLABORATOR_WRITEBACK_FIELDS = ['legal_name', 'pro', 'ipi'] as const

// ─── Task 2 slice A: mint-in-progress copy for a refused counter ───────
// No equivalent exists today — this outcome is new with migration 255. A
// counter is a formal objection to the terms on offer; refusing it while a
// signature request is being prepared for those same terms keeps DocuSeal
// from billing over an active objection. An APPROVE never hits this path —
// approvals are additive assent and always land, mint or no mint.
const MINT_IN_PROGRESS_MESSAGE =
  "We're getting a signature request ready for this split sheet. Give it a few minutes and send your counter again."

type ApproveOrCounterOutcome =
  | 'ok'
  | 'not_found'
  | 'expired'
  | 'already_used'
  | 'frozen'
  | 'mint_in_progress'

type ApproveOrCounterRpcRow = {
  outcome: ApproveOrCounterOutcome
  sheet_id: string | null
  party_id: string | null
  party_name: string | null
  sheet_song_name: string | null
  sheet_status: string | null
  initiator_user_id: string | null
  party_transitioned: boolean | null
  counter_split: number | null
}

// ─── POST /api/approve/[token] ─────────────────────────────────────────
// Public endpoint — no auth required. The 256-bit token is the authorization
// secret (T-01-10). Handles approve, counter-proposal, and (§7) a
// recipient's own identity-correction action.
//
// Task 2 slice A (pre-C2a RPC plan): approve/counter now call
// split_sheet_approve_or_counter when SPLIT_SHEET_RPC_WRITES is true.
// update_identity is explicitly OUT OF SCOPE for that RPC (255:181-184) and
// always runs the legacy path below, flag or no flag — the token lookup it
// needs cannot be removed on its account. With the flag false, approve and
// counter also run the legacy path, unchanged, so a diff against
// origin/main proves nothing moved.
export async function POST(
  request: Request,
  { params }: { params: Promise<{ token: string }> }
) {
  const { token } = await params
  const body = (await request.json()) as Record<string, unknown>

  const action = typeof body.action === 'string' ? body.action : ''
  if (action !== 'approve' && action !== 'counter' && action !== 'update_identity') {
    return NextResponse.json({ error: 'Invalid action' }, { status: 400 })
  }

  if (action !== 'update_identity' && SPLIT_SHEET_RPC_WRITES) {
    // Safe: the guard above already narrowed action to exactly
    // 'approve' | 'counter' | 'update_identity', and this branch excludes
    // the last of those.
    return handleApproveOrCounterViaRpc(token, action as 'approve' | 'counter', body)
  }

  return handleLegacy(token, action, body)
}

// ─── Legacy path — byte-for-byte what this route did before Task 2 ─────
// Unchanged from before the RPC flag existed. Still the ONLY path for
// update_identity (the RPC explicitly scopes that action out), and the
// path for approve/counter whenever SPLIT_SHEET_RPC_WRITES is false.
async function handleLegacy(token: string, action: string, body: Record<string, unknown>) {
  const service = createServiceClient()
  const now = new Date().toISOString()

  // ── 1. Look up party by token (T-01-13 stale token guard) — the token
  // is the identity; the write/update target below is NEVER client-
  // selected by any other means (V4). ─────────────────────────────────
  const { data: party, error: partyError } = await service
    .from('split_sheet_parties')
    .select('*, split_sheets(id, song_name, status, initiator_user_id)')
    .eq('approval_token', token)
    .maybeSingle()

  if (partyError || !party) {
    return NextResponse.json({ error: 'Invalid or expired link' }, { status: 404 })
  }

  // Reject if token is expired
  if (party.token_expires_at && party.token_expires_at < now) {
    return NextResponse.json({ error: 'This link has expired' }, { status: 410 })
  }

  const sheet = party.split_sheets as {
    id: string
    song_name: string
    status: string
    initiator_user_id: string
  } | null

  if (!sheet) {
    return NextResponse.json({ error: 'Split sheet not found' }, { status: 404 })
  }

  // ── §7 identity-update action — a distinct action from approve/counter,
  // never gated by the "already used" approval_status check below (a
  // party who already approved may still correct their own identity). ──
  if (action === 'update_identity') {
    // Freeze boundary (lib/split-sheets/lifecycle.ts): a minted or
    // executed document's party identity is frozen — refuse rather than
    // silently re-animating a signed/minting document's identity.
    if (sheet.status === 'esign_pending' || sheet.status === 'executed') {
      return NextResponse.json({ error: 'This split sheet can no longer be edited.' }, { status: 409 })
    }

    const update: Record<string, string | null> = {}
    for (const key of IDENTITY_FIELDS) {
      if (!(key in body)) continue
      const value = body[key]
      if (typeof value === 'string') {
        const trimmed = value.trim()
        update[key] = trimmed === '' ? null : trimmed
      } else if (value === null) {
        update[key] = null
      }
    }

    if (Object.keys(update).length === 0) {
      return NextResponse.json({ error: 'No identity fields provided' }, { status: 400 })
    }

    // Write target resolved strictly from the token-matched party row
    // above — never a client-supplied party id (T-18-01b). identity_source
    // and identity_submitted_at (migration 228) land in the SAME UPDATE —
    // named 'token_holder_submitted' (Finding C), not 'party_asserted':
    // this records only that the holder of this 256-bit token POSTed the
    // value, never a claim that the described person asserted it — email
    // control is unverified and out of scope.
    const { error: updateError } = await service
      .from('split_sheet_parties')
      .update({ ...update, identity_source: 'token_holder_submitted', identity_submitted_at: now })
      .eq('id', party.id)

    if (updateError) {
      return NextResponse.json({ error: 'Request could not be completed.' }, { status: 500 })
    }

    // Reuse on future sheets (deliberation §7): propagate onto the linked
    // collaborators row too, when this party is linked to one — this is
    // the person's own verified data correcting itself (deliberation §1),
    // never a call into or mutation of backfill_claimed_collaborators()
    // (research Pitfall 5; that function stays additive/COALESCE for its
    // own unrelated callers). PERSON-SCOPED FIELDS ONLY (Ruling 2, Finding
    // D — see COLLABORATOR_WRITEBACK_FIELDS above): a publishing_designee
    // or administrator correction stays on THIS sheet's party row and is
    // never written to the roster-wide collaborators row.
    if (party.collaborator_id) {
      const collaboratorUpdate: Record<string, string | null> = {}
      for (const key of COLLABORATOR_WRITEBACK_FIELDS) {
        if (key in update) collaboratorUpdate[key] = update[key]
      }
      if (Object.keys(collaboratorUpdate).length > 0) {
        const { error: collaboratorError } = await service
          .from('collaborators')
          .update(collaboratorUpdate)
          .eq('id', party.collaborator_id)
        // Checked, not swallowed (CLAUDE.md error-handling convention):
        // the party row's own write already succeeded above, so this
        // failure is reported as a partial-completion 500 rather than a
        // false 200 — the caller can retry the whole correction.
        if (collaboratorError) {
          return NextResponse.json({ error: 'Request could not be completed.' }, { status: 500 })
        }
      }
    }

    return NextResponse.json({ ok: true })
  }

  // ── Freeze boundary (lib/split-sheets/lifecycle.ts) — applies to
  // approve/counter the same way it applies to update_identity above. A
  // minted (esign_pending) or signed (executed) sheet's consensus is
  // frozen: nothing below this line may flip split_sheets.status again.
  //
  // This gate is why the approval-retry exemption below is safe. Without
  // it, an `approve` POST from a party whose row already reads 'approved'
  // on an EXECUTED sheet passes the already-used guard (the exemption
  // exists precisely to let an already-approved party through), finds
  // every party still 'approved' at the re-check, and re-runs the
  // `allApproved` flip — UPDATE split_sheets SET status = 'approved' — on
  // a sheet that had already moved to 'executed'. That is not a retry of
  // an unresolved action, it is un-freezing a signed legal document via a
  // request this route was never meant to treat as live. editsParties is
  // `false` here (deliberately, unlike the identity-update check above):
  // approve/counter never touch the party set or a split percentage, so
  // the only outcome assertEditable can return for this call is the
  // frozen-status refusal or an unconditional pass-through — it is not
  // being asked to decide a consensus reset.
  const editGate = assertEditable(sheet.status as SplitSheetStatus, false)
  if (!editGate.ok) {
    return NextResponse.json({ error: editGate.error }, { status: editGate.status })
  }

  // Reject if already in a final state (already-used guard) — applies to
  // approve/counter only; an identity correction is handled above and
  // never reaches this gate.
  //
  // ONE EXEMPTION, and it is a recovery path rather than a loosening. An
  // `approve` from a party whose own row ALREADY reads 'approved' is let
  // through, to re-run the consensus flip below. The consensus writes used
  // to be unchecked, so a failed flip left the party approved, the sheet
  // stuck in 'pending_approval', and this gate refusing every retry — the
  // sheet could never reach consensus and could never be minted for
  // signature, and the collaborator had already been told "Split
  // approved". Re-running the flip writes the state the party row already
  // implies, so it is idempotent, and it is the only way a collaborator can
  // clear that state themselves. The freeze gate above is what keeps this
  // exemption from being exploitable once the sheet has moved past
  // 'approved' into esign_pending/executed — this retry path is only ever
  // reachable while the sheet is still unfrozen.
  //
  // 'countered' is NOT exempt: flipping a counter-proposal to an approval
  // is a change of position, not a retry. A countered party's sheet is
  // left editable by assertEditable(), so the initiator has a way forward.
  const finalStatuses = ['approved', 'countered']
  const isApprovalRetry = action === 'approve' && party.approval_status === 'approved'
  if (finalStatuses.includes(party.approval_status) && !isApprovalRetry) {
    return NextResponse.json({ error: 'This link has already been used' }, { status: 410 })
  }

  // ── 2. Apply action ───────────────────────────────────────────────
  if (action === 'approve') {
    // Skipped on a retry: this row already reads 'approved', and
    // re-stamping approved_at would move the recorded time of a decision
    // the party made earlier.
    if (!isApprovalRetry) {
      const { data: updatedParty, error: updateError } = await service
        .from('split_sheet_parties')
        .update({ approval_status: 'approved', approved_at: now })
        .eq('id', party.id)
        .eq('approval_status', 'pending')
        .select('id')
        .maybeSingle()

      if (updateError) {
        return NextResponse.json({ error: 'Request could not be completed.' }, { status: 500 })
      }
      if (!updatedParty) {
        return NextResponse.json({ error: 'This link has already been used' }, { status: 410 })
      }
    }

    // Re-check if ALL parties are now approved — if so, flip sheet to 'approved'.
    //
    // CHECKED, not best-effort. This is the write that lets the sheet be
    // minted for signature, and the party row beside it has already
    // committed. A swallowed failure here returned `{ ok: true, status:
    // 'approved' }` over a sheet that never left 'pending_approval' —
    // SplitApprovalView's own res.ok check (components/split-sheets/
    // SplitApprovalView.tsx:492) is correct and was useless, because it was
    // handed a 200.
    const { data: allParties, error: partiesError } = await service
      .from('split_sheet_parties')
      .select('id, approval_status')
      .eq('split_sheet_id', sheet.id)

    // The re-read is part of the same decision: skipping the block on a
    // failed read (the old `if (!partiesError && allParties)`) left the
    // sheet exactly as unflipped as a failed write did.
    if (partiesError || !allParties) {
      return NextResponse.json({ error: 'Request could not be completed.' }, { status: 500 })
    }

    const allApproved = allParties.every(p => p.approval_status === 'approved')
    const { error: sheetStatusError } = allApproved
      ? await service
          .from('split_sheets')
          .update({ status: 'approved', all_approved_at: now })
          .eq('id', sheet.id)
      : // Ensure sheet reflects pending state (may have been 'countered' before)
        await service
          .from('split_sheets')
          .update({ status: 'pending_approval' })
          .eq('id', sheet.id)

    if (sheetStatusError) {
      return NextResponse.json({ error: 'Request could not be completed.' }, { status: 500 })
    }

    // Both side effects are skipped on a retry — the baseline was already
    // recorded for this action, and the initiator has already been told
    // this party approved. Re-sending would mail a duplicate.
    if (!isApprovalRetry) {
      // The gate's approval-time baseline (best-effort, see header comment).
      await recordApprovalIdentityBaseline(service, sheet.id, party.id)

      // Notify initiator (best-effort)
      await notifyInitiator(service, sheet, party.name, 'approved', null)
    }

    return NextResponse.json({ ok: true, status: 'approved' })
  }

  // action === 'counter'
  const counterRaw = body.counter_split
  const counterSplit = typeof counterRaw === 'number' ? counterRaw : Number(counterRaw)

  if (!Number.isFinite(counterSplit) || counterSplit < 0 || counterSplit > 100) {
    return NextResponse.json(
      { error: 'Your proposed split must be between 0% and 100%.' },
      { status: 400 }
    )
  }

  const { data: updatedParty, error: counterError } = await service
    .from('split_sheet_parties')
    .update({
      approval_status: 'countered',
      counter_proposal: counterSplit,
    })
    .eq('id', party.id)
    .eq('approval_status', 'pending')
    .select('id')
    .maybeSingle()

  if (counterError) {
    return NextResponse.json({ error: 'Request could not be completed.' }, { status: 500 })
  }
  if (!updatedParty) {
    return NextResponse.json({ error: 'This link has already been used' }, { status: 410 })
  }

  // Set sheet status to 'countered' — CHECKED, for the same reason as the
  // approve path above: the party row already committed its counter, so a
  // swallowed failure here reported `{ ok: true, status: 'countered' }`
  // over a sheet that still claimed the previous consensus state. Unlike
  // the approve path this is recoverable without an exemption — the
  // counter IS recorded on the party row, and a sheet in
  // 'pending_approval' stays editable (CONSENSUS_RESET_STATUSES), so the
  // initiator can still resolve it.
  const { error: counterSheetError } = await service
    .from('split_sheets')
    .update({ status: 'countered' })
    .eq('id', sheet.id)

  if (counterSheetError) {
    return NextResponse.json({ error: 'Request could not be completed.' }, { status: 500 })
  }

  // The gate's approval-time baseline (best-effort, see header comment).
  await recordApprovalIdentityBaseline(service, sheet.id, party.id)

  // Notify initiator (best-effort)
  await notifyInitiator(service, sheet, party.name, 'countered', counterSplit)

  return NextResponse.json({ ok: true, status: 'countered' })
}

// ─── RPC path — SPLIT_SHEET_RPC_WRITES === true, approve/counter only ──
// Calls split_sheet_approve_or_counter (migration 255). No pre-read: the
// RPC resolves and locks the party BY TOKEN itself, under
// SECURITY INVOKER/service_role, and returns everything the route needs
// to respond and to decide whether a notification is owed.
async function handleApproveOrCounterViaRpc(
  token: string,
  action: 'approve' | 'counter',
  body: Record<string, unknown>
) {
  // The action allowlist already ran in POST(). The counter range check
  // must still run HERE, because the RPC RAISEs on an out-of-range value
  // (255:375-378) — that arrives as a Postgres error, not a structured
  // outcome, and cannot produce the existing 400 body.
  let counterSplit: number | null = null
  if (action === 'counter') {
    const counterRaw = body.counter_split
    const parsed = typeof counterRaw === 'number' ? counterRaw : Number(counterRaw)
    if (!Number.isFinite(parsed) || parsed < 0 || parsed > 100) {
      return NextResponse.json(
        { error: 'Your proposed split must be between 0% and 100%.' },
        { status: 400 }
      )
    }
    counterSplit = parsed
  }

  const service = createServiceClient()
  const { data, error } = await service.rpc('split_sheet_approve_or_counter', {
    p_token: token,
    p_action: action,
    p_counter_split: counterSplit,
  })

  if (error) {
    return NextResponse.json({ error: 'Request could not be completed.' }, { status: 500 })
  }

  const result = (data as ApproveOrCounterRpcRow[] | null)?.[0]
  if (!result) {
    return NextResponse.json({ error: 'Request could not be completed.' }, { status: 500 })
  }

  switch (result.outcome) {
    case 'not_found':
      return NextResponse.json({ error: 'Invalid or expired link' }, { status: 404 })
    case 'expired':
      return NextResponse.json({ error: 'This link has expired' }, { status: 410 })
    case 'already_used':
      return NextResponse.json({ error: 'This link has already been used' }, { status: 410 })
    case 'frozen': {
      // Reuse assertEditable's own copy rather than growing a second set
      // of freeze-boundary strings. The RPC only returns 'frozen' when
      // sheet_status is esign_pending or executed (255:208-212), so this
      // gate is never ok here — the fallback exists only so the switch is
      // exhaustively typed, not because it is reachable.
      const gate = assertEditable((result.sheet_status ?? 'esign_pending') as SplitSheetStatus, false)
      const message = gate.ok ? 'This split sheet can no longer be edited.' : gate.error
      const status = gate.ok ? 409 : gate.status
      return NextResponse.json({ error: message }, { status })
    }
    case 'mint_in_progress':
      // Counter only — the RPC never returns this outcome for an approve
      // (255:267, p_action = 'counter' gates the whole refusal block). An
      // approve made during the same mint state falls through to 'ok'
      // below with its own 200, by owner decision.
      return NextResponse.json({ error: MINT_IN_PROGRESS_MESSAGE }, { status: 409 })
    case 'ok':
      break
    default:
      // An outcome with no mapping here is an unhandled branch in a money
      // path (plan: "Every outcome the routes must map"). Fail closed
      // rather than guess at a status code.
      return NextResponse.json({ error: 'Request could not be completed.' }, { status: 500 })
  }

  if (
    result.party_transitioned &&
    result.sheet_id &&
    result.party_id &&
    result.party_name &&
    result.sheet_song_name &&
    result.initiator_user_id
  ) {
    // The gate's approval-time baseline (best-effort, see header comment
    // on recordApprovalIdentityBaseline below).
    await recordApprovalIdentityBaseline(service, result.sheet_id, result.party_id)

    // Notify initiator (best-effort). party_transitioned replaces the
    // legacy path's isApprovalRetry inference (Open Question 1, answered
    // 2026-12-01): it is TRUE only when THIS call actually flipped
    // approval_status, so a retry that changes nothing sends nothing.
    await notifyInitiator(
      service,
      {
        id: result.sheet_id,
        song_name: result.sheet_song_name,
        initiator_user_id: result.initiator_user_id,
      },
      result.party_name,
      action === 'approve' ? 'approved' : 'countered',
      result.counter_split
    )
  }

  // sheet_status may legitimately be 'countered' on an approve — a
  // sibling's objection outranks this approval in the reducer's
  // precedence (countered > approved > pending_approval). Pass it through
  // rather than treating it as an error.
  return NextResponse.json({ ok: true, status: result.sheet_status })
}

// ─── The gate's approval-time baseline (Ruling 1) ──────────────────────
/**
 * Records this party's resolved-identity digest as the mint gate's
 * approval-time baseline (identity_digest_at_approval, migration 228).
 * Finding C: this is NOT a claim that the party reviewed or approved that
 * identity — a party approves a SPLIT, not an identity (the correction UI
 * is optional and collapsed). It records only the resolved identity at
 * the instant this approve/counter response was recorded.
 *
 * BEST-EFFORT, matching the already-best-effort notifyInitiator call this
 * runs alongside: a resolver hiccup must never block a party's
 * approve/counter action from registering — that action is the one this
 * route exists to record. The worst case on failure is that no baseline
 * is recorded, which is exactly today's default state for every party on
 * every sheet, before this column existed.
 */
async function recordApprovalIdentityBaseline(
  service: ReturnType<typeof createServiceClient>,
  sheetId: string,
  partyId: string
): Promise<void> {
  try {
    const resolution = await resolvePartyIdentitiesForSheet(sheetId)
    const resolvedParty = resolution.parties.find(p => p.partyId === partyId)
    if (!resolvedParty) return
    await service
      .from('split_sheet_parties')
      .update({ identity_digest_at_approval: identityDigest(resolvedParty.identity) })
      .eq('id', partyId)
  } catch {
    // Best-effort — see header comment above.
  }
}

// ─── Initiator notification helper ─────────────────────────────────────
async function notifyInitiator(
  service: ReturnType<typeof createServiceClient>,
  sheet: { id: string; song_name: string; initiator_user_id: string },
  partyName: string,
  action: 'approved' | 'countered',
  counterSplit: number | null
) {
  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? ''

  // Look up initiator email via auth.users — use service role
  const { data: initiator } = await service.auth.admin.getUserById(sheet.initiator_user_id)
  const initiatorEmail = initiator?.user?.email
  if (!initiatorEmail) return

  const { subject, html } = buildInitiatorNotification({
    partyName,
    songName: sheet.song_name,
    action,
    counterSplit,
    appUrl,
  })

  await sendEmail({ to: initiatorEmail, subject, html })
}
