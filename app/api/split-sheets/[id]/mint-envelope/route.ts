import { NextResponse } from 'next/server'
import { randomUUID } from 'node:crypto'
import { createApiClient, createServiceClient } from '@/lib/supabase/server'
import { renderSplitSheet, partyRoleTag } from '@/lib/vault/pdf/split-sheet'
import type { SplitSheetAgreementInput } from '@/lib/vault/pdf/split-sheet'
import type { SplitSheetParty } from '@/lib/split-sheets/approval'
import { generateApprovalToken, APPROVAL_TOKEN_EXPIRY_DAYS } from '@/lib/split-sheets/approval'
import { assertCounselReviewedForProduction, partiesMissingLegalName } from '@/lib/split-sheets/agreement'
import {
  MONTHLY_NEW_RECIPIENT_CAP,
  checkNewRecipientCap,
  envelopeCountsTowardCap,
  normalizeRecipient,
  buildFastLaneBackfill,
} from '@/lib/split-sheets/envelopes'
import { sendSignatureInvite } from '@/lib/split-sheets/esign-invite'
import type { SignatureInviteResult } from '@/lib/split-sheets/esign-invite'
import { docusealProvider } from '@/lib/esign/docuseal'
import { resolvePartyIdentitiesForSheet, type ResolvedParty } from '@/lib/split-sheets/resolve-party-identities.server'
import { identityDriftSinceLastAction } from '@/lib/split-sheets/identity-policy'

// ─── POST /api/split-sheets/[id]/mint-envelope ────────────────────────
// Mints the DocuSeal envelope for a split sheet (ESIGN-04/ESIGN-13).
// Structure mirrors send-for-approval: ownership verified with the SESSION
// client first, then service-client writes (T-01-12).
//
// RUNTIME: default Node. renderSplitSheet -> renderToBuffer() depends on
// Node built-ins (fonts, buffers). NEVER add `export const runtime = 'edge'`
// to this file (RESEARCH Pitfall 6).
//
// This route is the ONLY path that spends money in Phase 17 — each
// completed document bills $0.20 and each signer gets a real email. Every
// gate below runs BEFORE the first DocuSeal call, deliberately: once
// createRequest returns, the envelope exists and the spend is committed.
//
// Two entry paths:
//   post-consensus  sheet.status === 'approved'  — the normal loop
//   fast lane       sheet.status === 'draft'     — initiator skips straight
//                   to signing on a sheet already agreed in person (P17-01,
//                   signature ⊃ approval)

/** Statuses a mint may start from. Anything else is already past this stage. */
const MINTABLE_STATUSES = new Set(['approved', 'draft'])

// Deliberately NO identity columns (260926-v1w) — this route reads party
// identity exclusively through resolvePartyIdentitiesForSheet() below,
// never from its own query. Pinned by
// __tests__/split-sheet-identity-boundary.test.ts.
type PartyRow = {
  id: string
  name: string
  email: string | null
  role: string | null
  split_percentage: number
}

/** Envelope history rows used to derive the initiator's recipient sets. */
type HistoryRow = {
  status: string
  created_at: string | null
  esign_envelope_signers: { split_sheet_parties: { email: string | null } | null }[] | null
}

function startOfCurrentMonth(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1))
}

/**
 * Derives the two recipient sets the AM-2c cap needs from an initiator's
 * envelope history:
 *
 *   priorRecipients       every address ever contacted, all time
 *   newRecipientsThisMonth those whose FIRST contact falls in this month
 *
 * History is filtered through envelopeCountsTowardCap first, so a voided
 * attempt's recipients never enter either set — a void spends no allowance
 * (VOIDED_ENVELOPES_COUNT_TOWARD_CAP), so those people become "new" again
 * on a re-mint.
 */
function deriveRecipientHistory(
  rows: HistoryRow[],
  now: Date
): { priorRecipients: string[]; newRecipientsThisMonth: string[] } {
  const monthStart = startOfCurrentMonth(now)
  // Earliest counting contact per recipient.
  const firstSeen = new Map<string, number>()

  for (const row of rows) {
    if (!envelopeCountsTowardCap(row.status)) continue
    const at = row.created_at ? Date.parse(row.created_at) : Number.NaN
    const timestamp = Number.isFinite(at) ? at : Date.now()

    for (const signer of row.esign_envelope_signers ?? []) {
      const email = normalizeRecipient(signer.split_sheet_parties?.email)
      if (!email) continue
      const existing = firstSeen.get(email)
      if (existing === undefined || timestamp < existing) firstSeen.set(email, timestamp)
    }
  }

  const priorRecipients = [...firstSeen.keys()]
  const newRecipientsThisMonth = priorRecipients.filter(
    email => (firstSeen.get(email) ?? 0) >= monthStart.getTime()
  )

  return { priorRecipients, newRecipientsThisMonth }
}

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  // ── 1. Auth gate ───────────────────────────────────────────────────
  const apiClient = await createApiClient()
  const {
    data: { user },
  } = await apiClient.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { id } = await params

  // ── 2. Ownership — only the initiator mints (session client) ───────
  // Narrowed from split_sheet_parties(*) to the safe columns — migration 115
  // revoked the authenticated client's approval_token access. Existing tokens
  // (for reuse) are read via the service client just before the invite loop
  // below, gated behind this initiator ownership check (audit #1).
  const { data: sheet, error: sheetError } = await apiClient
    .from('split_sheets')
    .select('*, split_sheet_parties(id, name, email, role, split_percentage)')
    .eq('id', id)
    .eq('initiator_user_id', user.id)
    .maybeSingle()

  if (sheetError || !sheet) {
    return NextResponse.json({ error: 'Not found or not authorized' }, { status: 404 })
  }

  const status = String(sheet.status)
  if (!MINTABLE_STATUSES.has(status)) {
    return NextResponse.json(
      { error: `A split sheet in "${status}" cannot be minted for signature` },
      { status: 409 }
    )
  }
  const isFastLane = status === 'draft'

  const parties = (sheet.split_sheet_parties ?? []) as PartyRow[]
  if (parties.length === 0) {
    return NextResponse.json({ error: 'Split sheet has no parties' }, { status: 400 })
  }

  const signableParties = parties.filter(p => normalizeRecipient(p.email))
  if (signableParties.length !== parties.length) {
    return NextResponse.json(
      { error: 'Every party needs an email address before the sheet can be sent for signature' },
      { status: 400 }
    )
  }

  // ── 2c. The one identity resolver (260926-v1w) — resolved ONCE, used
  // for the legal-name gate below, the identity-drift gate (3a), and the
  // agreement/PDF input. No surface after this point reads a party's
  // identity columns independently. ───────────────────────────────────
  const resolution = await resolvePartyIdentitiesForSheet(id)
  const resolvedByPartyId = new Map<string, ResolvedParty>(resolution.parties.map(p => [p.partyId, p]))

  function resolvedIdentityFor(partyId: string) {
    return (
      resolvedByPartyId.get(partyId)?.identity ?? {
        legal_name: null,
        pro: null,
        ipi: null,
        publishing_designee: null,
        administrator: null,
      }
    )
  }

  // A split sheet is a legally-binding record of WHO owns what. A party
  // fast-added by email/phone carries a placeholder `name` but an empty
  // legal name, which would bind them to the executed instrument under a
  // non-legal (or em-dash) name. Block the mint until every party's
  // RESOLVED legal name is real — checking the stored row (as this used
  // to) blocks spuriously when a claimed party's profile supplies the
  // legal name, and passes wrongly when the stored value is stale. Runs
  // with the email gate, BEFORE any DocuSeal spend. (Phase 18 review WR /
  // research A4; behaviour corrected 260926-v1w.)
  const partiesForLegalNameCheck = parties.map(p => ({
    id: p.id,
    name: p.name,
    legal_name: resolvedIdentityFor(p.id).legal_name,
  }))
  const missingLegalName = partiesMissingLegalName(partiesForLegalNameCheck)
  if (missingLegalName.length > 0) {
    return NextResponse.json(
      {
        error:
          'Every party needs a legal name before the sheet can be sent for signature. ' +
          `Still missing for: ${missingLegalName.map(p => p.name).join(', ')}.`,
        missingLegalName: missingLegalName.map(p => p.id),
      },
      { status: 400 }
    )
  }

  const service = createServiceClient()
  const now = new Date()
  const nowIso = now.toISOString()

  // ── 3. PRE-FLIGHT GATES — ALL run BEFORE any DocuSeal call ──────────
  // Kept together and first so the things that must never reach a real
  // artist's signature are visibly adjacent: a stale identity nobody
  // re-confirmed, unreviewed legal language, and uncapped spend.

  // 3a. IDENTITY DRIFT GATE (Ruling 1, 260926-v1w). BLOCKS — no PDF
  // rendered, no DocuSeal envelope, no signer emails, no spend, nothing
  // frozen — when a party's freshly-resolved identity differs from the
  // identity in force when they last approved/countered. No baseline
  // (nobody has responded yet, or their row predates migration 228) means
  // no possible conflict — the fast lane is unaffected, exactly as before
  // this gate existed (T-v1w-06, accepted DoS disposition).
  const identityConflicts = signableParties.flatMap(p => {
    const resolvedParty = resolvedByPartyId.get(p.id)
    if (!resolvedParty) return []
    return identityDriftSinceLastAction(
      {
        partyId: p.id,
        partyName: p.name,
        identityDigestAtApproval: resolvedParty.identity_digest_at_approval,
        ...resolvedParty.frozen,
      },
      resolvedParty.identity
    )
  })

  if (identityConflicts.length > 0) {
    return NextResponse.json(
      {
        error:
          "One or more collaborators' details have changed since they last responded to this split sheet.",
        conflicts: identityConflicts,
      },
      { status: 409 }
    )
  }

  // 3b. Counsel gate (P17-09a, T-17-35). No-op outside production;
  // throws in production while AGREEMENT_CLAUSES is unreviewed.
  try {
    assertCounselReviewedForProduction()
  } catch {
    return NextResponse.json(
      {
        error: 'Split-sheet operative language has not cleared attorney review',
      },
      { status: 503 }
    )
  }

  // 3b. AM-2c new-recipient cap (T-17-16). NOT a document cap: many
  // documents to known collaborators is normal use (a 12-track album to
  // three bandmates must succeed); many documents to many strangers is
  // the spam vector this throttles.
  const { data: historyRows, error: historyError } = await service
    .from('esign_envelopes')
    .select(
      'status, created_at, split_sheets!inner(initiator_user_id), esign_envelope_signers(split_sheet_parties(email))'
    )
    .eq('split_sheets.initiator_user_id', user.id)

  if (historyError) {
    return NextResponse.json(
      { error: "Request could not be completed." },
      { status: 500 }
    )
  }

  const { priorRecipients, newRecipientsThisMonth } = deriveRecipientHistory(
    (historyRows ?? []) as unknown as HistoryRow[],
    now
  )

  const capCheck = checkNewRecipientCap({
    priorRecipients,
    newRecipientsThisMonth,
    outgoingRecipients: signableParties.map(p => p.email),
  })

  if (!capCheck.allowed) {
    return NextResponse.json(
      {
        error:
          `This sheet would bring you to ${capCheck.projectedCount} new collaborators this month, ` +
          `over the limit of ${capCheck.cap}. Sheets to people you have already sent to don't count — ` +
          'only first-time recipients do.',
        cap: capCheck.cap,
        projectedCount: capCheck.projectedCount,
        newRecipients: capCheck.newRecipients.length,
      },
      { status: 429 }
    )
  }

  // ── 4. Render the legal-grade agreement (17-09) ────────────────────
  // The FULL SplitSheetAgreementInput, not a reduced shape: work details,
  // agreement date, and every party's legal name / PRO / publishing
  // designee / administrator. A reduced input would put the old ambiguous
  // single-percentage table in front of real signers.
  const agreementParties: SplitSheetParty[] = signableParties.map(p => {
    const identity = resolvedIdentityFor(p.id)
    return {
      name: p.name,
      email: p.email,
      pro: identity.pro,
      ipi: identity.ipi,
      role: p.role,
      split_percentage: Number(p.split_percentage),
      legal_name: identity.legal_name,
      publishing_designee: identity.publishing_designee,
      administrator: identity.administrator,
    }
  })

  // ── The exact resolved-identity array the PDF above was built from,
  // persisted verbatim in the SAME insert that records the envelope
  // (step 6 below) — every post-mint reader (the approval page, the
  // Certificate of Signature) then gets this snapshot back from
  // resolvePartyIdentitiesForSheet(), not a second live read. ──────────
  const partyIdentitySnapshot = signableParties.map(p => ({
    partyId: p.id,
    identity: resolvedIdentityFor(p.id),
  }))

  const { data: initiatorProfile } = await service
    .from('user_profiles')
    .select('artist_name')
    .eq('id', user.id)
    .maybeSingle()

  const initiatorName = (initiatorProfile?.artist_name as string | null) ?? null

  const agreementInput: SplitSheetAgreementInput = {
    songName: String(sheet.song_name),
    artistName: (sheet.artist_name as string | null) ?? initiatorName,
    albumProjectTitle: (sheet.album_project_title as string | null) ?? null,
    recordLabel: (sheet.record_label as string | null) ?? null,
    // Snapshotted at mint time so the executed record is stable even if
    // the sheet is edited later.
    agreementDate: nowIso,
    initiatorName,
    parties: agreementParties,
  }

  let pdfBytes: Buffer
  try {
    pdfBytes = await renderSplitSheet(agreementInput)
  } catch (e) {
    return NextResponse.json(
      { error: 'Could not render the split sheet.' },
      { status: 500 }
    )
  }

  const mintClaimToken = randomUUID()
  const { data: claimOutcome, error: claimError } = await service.rpc('claim_esign_mint', {
    p_instrument_kind: 'split_sheet',
    p_subject_id: id,
    p_actor_user_id: user.id,
    p_claim_token: mintClaimToken,
    p_lease_seconds: 900,
  })
  if (claimError) {
    return NextResponse.json({ error: 'Signature setup is temporarily unavailable.' }, { status: 503 })
  }
  if (claimOutcome !== 'claimed') {
    const retryable = claimOutcome === 'busy'
    return NextResponse.json(
      {
        error: retryable
          ? 'This signature request is already being created. Try again shortly.'
          : 'This split sheet already has a signature request or needs reconciliation.',
      },
      { status: 409 }
    )
  }

  // ── 5. Mint — the first and only DocuSeal call, after every gate ───
  let created
  try {
    created = await docusealProvider.createRequest({
      title: `Split Sheet — ${sheet.song_name}`,
      pdf: {
        filename: `split-sheet-${id}.pdf`,
        bytes: new Uint8Array(pdfBytes),
      },
      signers: signableParties.map((p, index) => ({
        name: p.name,
        email: String(p.email),
        // Must match the {{Signature;role=PartyN}} tags the renderer
        // embedded, by the same index — this is what binds a submitter to
        // their own signature field.
        role: partyRoleTag(index),
        externalId: p.id,
      })),
      embedded: true,
      replyTo: (process.env.ESIGN_FROM_EMAIL ?? '').trim() || undefined,
    })
  } catch (e) {
    await service.rpc('release_esign_mint_claim', {
      p_instrument_kind: 'split_sheet',
      p_subject_id: id,
      p_claim_token: mintClaimToken,
    })
    return NextResponse.json(
      { error: 'Could not create the signature request.' },
      { status: 502 }
    )
  }

  const { data: providerRecorded, error: providerRecordError } = await service.rpc(
    'record_esign_mint_provider',
    {
      p_instrument_kind: 'split_sheet',
      p_subject_id: id,
      p_claim_token: mintClaimToken,
      p_provider_request_id: created.requestId,
      p_provider_template_id: created.templateId ?? null,
    }
  )
  if (providerRecordError || providerRecorded !== true) {
    return NextResponse.json(
      { error: 'Signature request created but requires reconciliation.' },
      { status: 503 }
    )
  }

  // ── 6. Persist the attempt ─────────────────────────────────────────
  // A new esign_envelopes ROW per attempt — a re-mint after a void never
  // overwrites the voided attempt (P17-02, T-17-18).
  const { data: envelope, error: envelopeError } = await service
    .from('esign_envelopes')
    .insert({
      split_sheet_id: id,
      docuseal_submission_id: created.requestId,
      docuseal_template_id: created.templateId ?? null,
      status: 'pending',
      order_mode: 'random',
      // Unbilled until completion — DocuSeal bills per COMPLETED document
      // (provider gate, 2026-07-20). The webhook (17-07) flips this.
      billed: false,
      // The one persisted mint snapshot (260926-v1w, migration 228) — the
      // exact resolved-identity array the PDF above was rendered from.
      party_identity_snapshot: partyIdentitySnapshot,
    })
    .select('id')
    .single()

  if (envelopeError || !envelope) {
    // The envelope exists at DocuSeal but Funūn could not record it.
    // Surfaced loudly rather than swallowed: the submission id below is
    // the only handle left for reconciliation.
    return NextResponse.json(
      {
        error: 'Signature request created but could not be recorded. Contact support.',
      },
      { status: 500 }
    )
  }

  const signerRows = signableParties.map((party, index) => {
    const role = partyRoleTag(index)
    const match =
      created.signers?.find(s => s.externalId === party.id) ??
      created.signers?.find(s => s.role === role) ??
      created.signers?.find(s => normalizeRecipient(s.email) === normalizeRecipient(party.email))
    return {
      envelope_id: envelope.id,
      split_sheet_party_id: party.id,
      docuseal_submitter_id: match?.submitterId ?? null,
      signer_slug: match?.slug ?? null,
      status: 'pending',
    }
  })

  const { error: signersError } = await service.from('esign_envelope_signers').insert(signerRows)
  if (signersError) {
    return NextResponse.json(
      {
        error: 'Signature request created but signer records require reconciliation.',
      },
      { status: 500 }
    )
  }

  // ── 7. Advance the sheet ───────────────────────────────────────────
  // Fast lane backfills approval onto every party first (P17-01,
  // signature ⊃ approval) so downstream logic — readiness tiering,
  // notifications, the approve-page phase resolver — has one truth: the
  // sheet ENTERS at tier 10 exactly as one that came through the normal
  // approve/counter loop.
  //
  // DELIBERATE ORDERING: the backfill is applied AFTER a successful mint
  // rather than before it. Writing approval state ahead of a call that can
  // fail would leave a sheet claiming consensus with no envelope behind
  // it; the semantics ("the signature backfills approval") are unchanged
  // either way.
  //
  // THE ORDERING HAS A FAILURE WINDOW, AND THESE WRITES WERE IT. This
  // comment used to end "and this ordering has no failure window" while
  // both writes below were unchecked — the one claim in this file that was
  // false. They are what moves the sheet past the freeze boundary
  // (lib/split-sheets/lifecycle.ts, which reads split_sheets.status and
  // nothing else), so a swallowed failure left a real, billed DocuSeal
  // envelope out for signature with the sheet still reading 'approved' or
  // 'draft' — not frozen, so the artist could keep editing parties and
  // percentages underneath a live signature request on a legal document.
  //
  // ON FAILURE the mint claim is deliberately NOT completed below: it keeps
  // its provider_request_id, so claim_esign_mint() returns 'reconcile' and
  // refuses a second billable mint (migration 216). The esign_envelopes row
  // exists and is 'pending', which is exactly what the void route needs to
  // withdraw the envelope — that is the way out of this state.
  const backfill = buildFastLaneBackfill(nowIso)

  if (isFastLane) {
    const { error: backfillError } = await service
      .from('split_sheet_parties')
      .update(backfill.partyUpdate)
      .eq('split_sheet_id', id)

    if (backfillError) {
      return NextResponse.json(
        {
          error: 'Signature request created but requires reconciliation. Contact support.',
        },
        { status: 500 }
      )
    }
  }

  // One write for both lanes — buildFastLaneBackfill's sheetUpdate sets the
  // same 'esign_pending' status, plus all_approved_at for the fast lane.
  const { error: advanceError } = await service
    .from('split_sheets')
    .update(isFastLane ? backfill.sheetUpdate : { status: 'esign_pending' })
    .eq('id', id)

  if (advanceError) {
    return NextResponse.json(
      {
        error: 'Signature request created but requires reconciliation. Contact support.',
      },
      { status: 500 }
    )
  }

  // ── 8. Funūn's own invites (P17-10, ESIGN-18, T-17-36) ─────────────
  // The provider's invite email was disabled at mint, so these are the
  // ONLY messages a collaborator receives. Each party needs a live
  // approval token — the fast lane starts from draft, where no token was
  // ever issued.
  const expiresAt = new Date(now)
  expiresAt.setDate(expiresAt.getDate() + APPROVAL_TOKEN_EXPIRY_DAYS)

  // Existing tokens are read via the service client (service-role-only after
  // migration 115) so re-minting reuses a live link rather than burning a new
  // one — ownership was verified at step 2 (audit #1).
  const existingTokenById = new Map<string, string | null>()
  const { data: tokenRows } = await service
    .from('split_sheet_parties')
    .select('id, approval_token')
    .eq('split_sheet_id', id)
  for (const row of (tokenRows ?? []) as { id: string; approval_token: string | null }[]) {
    existingTokenById.set(row.id, row.approval_token)
  }

  // CHECKED, and the token is recorded in `tokens` only once its write has
  // landed. The invite below builds its /approve/<token> link from this map,
  // so an unchecked failure here mailed a collaborator a real signing link
  // whose token existed in no database row — /approve/<token> could never
  // resolve it. Found alongside the same defect in send-for-approval.
  //
  // A failure does NOT abort the mint: the envelope is already created and
  // the spend committed (T-17-33). This party's invite is withheld and
  // reported instead, because no email beats a dead link.
  const tokens: Record<string, string> = {}
  const tokenWriteFailed: string[] = []
  for (const party of signableParties) {
    const existing = existingTokenById.get(party.id)
    if (existing) {
      tokens[party.id] = existing
      continue
    }
    const token = generateApprovalToken()
    const { error: tokenError } = await service
      .from('split_sheet_parties')
      .update({ approval_token: token, token_expires_at: expiresAt.toISOString() })
      .eq('id', party.id)

    if (tokenError) {
      tokenWriteFailed.push(String(party.email))
      continue
    }
    tokens[party.id] = token
  }

  const inviteParties = agreementParties.map(p => ({
    name: p.name,
    splitPercentage: p.split_percentage,
  }))

  // An invite failure must NEVER abort or roll back the mint (T-17-33):
  // the envelope is already spent by this point. Partial delivery is
  // reported instead, and re-delivery is the nudge path's job (17-04).
  const inviteResults: SignatureInviteResult[] = []
  for (const party of signableParties) {
    // No live token means the write above failed — withheld, not mailed.
    if (!tokens[party.id]) continue
    inviteResults.push(
      await sendSignatureInvite({
        songName: String(sheet.song_name),
        initiatorName,
        signerName: party.name,
        signerEmail: String(party.email),
        signerSplitPercentage: Number(party.split_percentage),
        token: tokens[party.id],
        parties: inviteParties,
      })
    )
  }

  const invitesSent = inviteResults.filter(r => r.ok).length
  // Withheld invites are reported as failed alongside the ones that were
  // attempted and bounced — from the initiator's side both mean the same
  // thing: that collaborator has no usable link yet.
  const invitesFailed = [
    ...inviteResults.filter(r => !r.ok && !r.notConfigured).map(r => r.email),
    ...tokenWriteFailed,
  ]
  const invitesNotConfigured = inviteResults.some(r => r.notConfigured)

  await service.rpc('complete_esign_mint_claim', {
    p_instrument_kind: 'split_sheet',
    p_subject_id: id,
    p_claim_token: mintClaimToken,
    p_provider_request_id: created.requestId,
  })

  return NextResponse.json({
    ok: true,
    envelopeId: envelope.id,
    docusealSubmissionId: created.requestId,
    fastLane: isFastLane,
    status: 'esign_pending',
    cap: {
      limit: MONTHLY_NEW_RECIPIENT_CAP,
      newRecipients: capCheck.newRecipients.length,
      usedThisMonth: capCheck.projectedCount,
    },
    invites: {
      sent: invitesSent,
      ...(invitesFailed.length > 0 ? { failed: invitesFailed } : {}),
      ...(invitesNotConfigured ? { notConfigured: true } : {}),
    },
  })
}
