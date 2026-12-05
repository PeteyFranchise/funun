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
import { EsignProviderError } from '@/lib/esign/provider'
import { resolvePartyIdentitiesForSheet, type ResolvedParty } from '@/lib/split-sheets/resolve-party-identities.server'
import { identityDriftSinceLastAction } from '@/lib/split-sheets/identity-policy'
import { SPLIT_SHEET_RPC_WRITES } from '@/lib/split-sheets/rpc-writes-flag'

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
//
// Task 2 slice D (pre-C2a RPC plan): calls the four-RPC mint sequence --
// split_sheet_prepare_mint, split_sheet_begin_provider_mint,
// record_esign_mint_provider (migration 216, unchanged), then
// split_sheet_finalize_mint -- when SPLIT_SHEET_RPC_WRITES is true.
// handleLegacy holds the original POST body byte-for-byte (diffed against
// origin/main in test); handleMintViaRpc holds the RPC path. Order is not
// interchangeable: prepare_mint locks the sheet and parties and hands back
// a fence_token, the route re-reads sheet+parties AFTER that lock (never
// rendering from the pre-prepare snapshot -- trap 2), renders the PDF
// locally and for free, begin_provider_mint plants the durable
// provider_in_flight fence immediately before the first charge-capable
// DocuSeal call, then createRequest actually bills, then
// record_esign_mint_provider (trap 1 -- must not be deleted), then
// finalize_mint. See CODEX-RESPONSE-261201-counter-during-mint.md, ruling
// (D), for why the fence exists as its own RPC rather than a route-side
// check.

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
  context: { params: Promise<{ id: string }> }
) {
  if (SPLIT_SHEET_RPC_WRITES) {
    return handleMintViaRpc(_request, context)
  }
  return handleLegacy(_request, context)
}

// ─── Legacy path — byte-for-byte what this route did before Task 2 ────
// Unchanged from before the RPC flag existed. The only path when
// SPLIT_SHEET_RPC_WRITES is false.
async function handleLegacy(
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
    // Only drop the claim when the failure provably predates the billable
    // call. createRequest is two DocuSeal requests, and only the second
    // (POST /submissions) creates the object they charge for, so an
    // EsignProviderError reporting submissionAttempted=false cannot have
    // billed and the artist may retry at once.
    //
    // Anything else is ambiguous: DocuSeal may have accepted and billed
    // the submission and then failed to answer. Migration 255's
    // release_esign_mint_claim refuses a 'legacy_provider_pending' claim
    // for exactly this reason, so the claim stays and the sheet waits for
    // someone who can check the provider rather than silently opening a
    // second billable submission on the next attempt.
    const neverSent = e instanceof EsignProviderError && !e.submissionAttempted
    if (neverSent) {
      // PRE-APPLY COMPATIBILITY, and the reason it is needed: this is
      // handleLegacy, which runs TODAY with SPLIT_SHEET_RPC_WRITES false,
      // while release_esign_mint_claim_unsent exists only in migration 255
      // -- which is committed and NOT applied. supabase-js returns
      // { data, error } rather than throwing, so without this check the
      // call fails silently as an unknown function and the claim is never
      // released. That is a regression against the behaviour this branch
      // had before the fix: a legacy mint that failed before POST
      // /submissions used to free its claim at once, and would instead have
      // waited out migration 216's 900 second age reclaim.
      //
      // So: try the narrow function, and fall back to the release that has
      // existed since 216 when it is not there yet. The fallback is correct
      // in both worlds. Before 255 is applied, esign_mint_claims has no
      // claim_state column, so 216's predicate is just the
      // provider_request_id IS NULL arm and the claim is dropped exactly as
      // it always was. After 255 is applied the first call succeeds and the
      // fallback never runs; and if it somehow did, the strict release
      // refuses a 'legacy_provider_pending' claim and no-ops, which is the
      // post-apply behaviour we want anyway.
      //
      // Delete this fallback once 255 is applied in every environment. It
      // is the only 255-only function reachable with the flag off; the six
      // split_sheet_* RPCs are all inside the *ViaRpc handlers, and
      // __tests__/migration-255-apply-ordering.test.ts fails if that ever
      // stops being true.
      const { error: unsentError } = await service.rpc('release_esign_mint_claim_unsent', {
        p_instrument_kind: 'split_sheet',
        p_subject_id: id,
        p_claim_token: mintClaimToken,
      })
      if (unsentError) {
        await service.rpc('release_esign_mint_claim', {
          p_instrument_kind: 'split_sheet',
          p_subject_id: id,
          p_claim_token: mintClaimToken,
        })
      }
      return NextResponse.json(
        { error: 'Could not start the signature request. Give it another shot.' },
        { status: 502 }
      )
    }
    return NextResponse.json(
      {
        error:
          'We could not confirm whether that signature request went out. Hold off on resending, we need to check on our end first.',
      },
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
    // createRequest SUCCEEDED and created.requestId is in hand, but the id
    // could not be attached to the claim. Returning straight away used to
    // destroy the only copy of it: this file has no logger, the id is in no
    // response body, and the claim is left with provider_request_id NULL,
    // which since the 2026-12-03 Critical fix is a shape the release
    // functions deliberately refuse. A real signable submission then stands
    // with no record of it anywhere in Funūn.
    //
    // Retry once: the likely cause is a transient database failure on a
    // single-statement RPC, and a retry that lands leaves the ordinary
    // reconcilable state.
    //
    // This retry is only safe because migration 255 re-declares
    // record_esign_mint_provider as IDEMPOTENT for the same provider id.
    // Migration 216's predicate ended `AND provider_request_id IS NULL`, so
    // it was single-shot: a first call that COMMITTED but lost its response
    // made this retry match zero rows, return false, and the archive below
    // fire against a submission that had in fact been recorded. That was a
    // defect this retry introduced, found in
    // CODEX-RESPONSE-261205-reconciliation-authority.md.
    //
    // So read the retry's false carefully: with the widened predicate it no
    // longer means "the write did not land". It means either nothing landed,
    // or the claim already carries a DIFFERENT provider id -- two provider
    // objects for one claim, which is a reconciliation case rather than
    // something this route can resolve. Archiving THIS submission is the
    // right move in both, since this is the one whose id we hold and the one
    // nobody has been invited to.
    const { data: retryRecorded } = await service.rpc('record_esign_mint_provider', {
      p_instrument_kind: 'split_sheet',
      p_subject_id: id,
      p_claim_token: mintClaimToken,
      p_provider_request_id: created.requestId,
      p_provider_template_id: created.templateId ?? null,
    })

    if (retryRecorded !== true) {
      // Still unrecorded, so archive the submission. That is what stops the
      // orphan being signed, and it is also what makes it cost nothing:
      // DocuSeal's DELETE sets archived_at and leaves status at 'pending',
      // so the document never reaches 'completed' and never bills (see
      // archiveSubmission in lib/esign/docuseal.ts, confirmed live at the
      // provider gate on submission 9477116).
      //
      // Best effort on purpose. If this throws we are no worse off than
      // before this block existed, and the 503 below is already the honest
      // answer, so a secondary provider failure must not replace it.
      try {
        await docusealProvider.archiveSubmission(created.requestId)
      } catch {
        // Deliberately swallowed, see above. There is nowhere in this route
        // to report it without inventing a log sink.
      }
    }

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

// ─── RPC path — SPLIT_SHEET_RPC_WRITES === true ────────────────────────
// Four RPC calls, in this exact order:
//
//   split_sheet_prepare_mint        locks the sheet + parties, creates the
//                                   mint claim, hands back a fence_token
//   (re-read sheet + parties)       NEVER the pre-prepare snapshot (trap 2)
//   renderSplitSheet                local and free -- a failure here costs
//                                   nothing, so the claim is just released
//   split_sheet_begin_provider_mint the durable fence, immediately before
//                                   the first charge-capable DocuSeal call
//   docusealProvider.createRequest  creates a real signable submission.
//                                   NOT the billing point: DocuSeal bills
//                                   per COMPLETED document (docuseal.ts:18,
//                                   and archiveSubmission's comment
//                                   confirms it live on submission
//                                   9477116). It IS the point of no
//                                   return, because anything signable can
//                                   be completed and so billed.
//   record_esign_mint_provider      migration 216, unchanged (trap 1 --
//                                   must not be deleted, or finalize
//                                   returns claim_mismatch on every mint
//                                   while a signable submission stands)
//   split_sheet_finalize_mint       the local writes, atomically
//
// Re-derives its own complete pre-flight sequence (ownership, legal-name
// gate, identity-drift gate, counsel gate, the AM-2c cap check) rather
// than sharing it with handleLegacy, same discipline slices B and C used
// for their own, smaller pre-reads -- handleLegacy owns its own complete
// body byte-for-byte, and none of prepare_mint/begin_provider_mint/
// finalize_mint perform these checks themselves (they are TypeScript-side
// facts: identity resolution against collaborator claims/user_profiles,
// counsel-review env gate, and the AM-2c recipient history query).
async function handleMintViaRpc(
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

  // ── 2c. The one identity resolver — resolved ONCE, used for the
  // legal-name gate, the identity-drift gate, and the agreement/PDF
  // input built AFTER prepare_mint re-reads the sheet below. Identity is
  // deliberately outside agreement_digest's coverage (see migration
  // 255's column comment), so reusing this resolution post-prepare is
  // correct, not stale -- the drift gate below is what guards identity
  // freshness, not the digest. ───────────────────────────────────────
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

  // ── 3a. Identity drift gate ──────────────────────────────────────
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

  // ── 3b. Counsel gate ──────────────────────────────────────────────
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

  // ── 3c. AM-2c new-recipient cap ───────────────────────────────────
  const { data: historyRows, error: historyError } = await service
    .from('esign_envelopes')
    .select(
      'status, created_at, split_sheets!inner(initiator_user_id), esign_envelope_signers(split_sheet_parties(email))'
    )
    .eq('split_sheets.initiator_user_id', user.id)

  if (historyError) {
    return NextResponse.json(
      { error: 'Request could not be completed.' },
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

  // ── 4. split_sheet_prepare_mint — locks sheet + parties, claims ────
  const mintClaimToken = randomUUID()
  const { data: prepareData, error: prepareError } = await service.rpc('split_sheet_prepare_mint', {
    p_sheet_id: id,
    p_actor_user_id: user.id,
    p_claim_token: mintClaimToken,
    p_party_identity_snapshot: partyIdentitySnapshot,
    p_lease_seconds: 900,
  })

  if (prepareError) {
    return NextResponse.json({ error: 'Signature setup is temporarily unavailable.' }, { status: 503 })
  }

  const prepared = (prepareData as PrepareMintRpcRow[] | null)?.[0]
  if (!prepared) {
    return NextResponse.json({ error: 'Request could not be completed.' }, { status: 500 })
  }

  switch (prepared.outcome) {
    case 'not_found':
    case 'forbidden':
      // Collapsed into the pre-read's own not-found-or-unauthorized shape
      // (step 2 above) — a race between that read and this call lands in
      // the identical response, same pattern as the sibling slices.
      return NextResponse.json({ error: 'Not found or not authorized' }, { status: 404 })
    case 'frozen':
      return NextResponse.json(
        { error: `A split sheet in "${prepared.sheet_status ?? status}" cannot be minted for signature` },
        { status: 409 }
      )
    case 'not_eligible':
      return NextResponse.json({ error: 'Split sheet has no parties' }, { status: 400 })
    case 'missing_email':
      return NextResponse.json(
        { error: 'Every party needs an email address before the sheet can be sent for signature' },
        { status: 400 }
      )
    case 'snapshot_mismatch':
      return NextResponse.json(
        { error: 'This split sheet changed since you loaded it. Refresh the page and try again.' },
        { status: 409 }
      )
    case 'existing':
      return NextResponse.json(
        { error: 'This split sheet already has a signature request.' },
        { status: 409 }
      )
    case 'busy':
      return NextResponse.json(
        { error: 'This signature request is already being created. Try again shortly.' },
        { status: 409 }
      )
    case 'reconcile':
      return NextResponse.json(
        { error: 'This split sheet already has a signature request or needs reconciliation.' },
        { status: 409 }
      )
    case 'objection_detected':
      return NextResponse.json(
        {
          error:
            'One or more collaborators has disputed these terms. Resolve that before sending for signature.',
        },
        { status: 409 }
      )
    case 'ok':
      break
    default:
      // An outcome with no mapping here is an unhandled branch in a money
      // path. Fail closed rather than guess at a status code.
      return NextResponse.json({ error: 'Request could not be completed.' }, { status: 500 })
  }

  const fenceToken = prepared.fence_token
  if (fenceToken === null || fenceToken === undefined) {
    // Release before returning. prepare_mint has committed a 'prepared'
    // claim and nothing has reached DocuSeal, so this is the provably safe
    // shape to drop; abandoning it instead left the sheet on a 900 second
    // lease that self-heals only while the flag is on, and permanently
    // stuck the moment it is off.
    await service.rpc('release_esign_mint_claim', {
      p_instrument_kind: 'split_sheet',
      p_subject_id: id,
      p_claim_token: mintClaimToken,
    })
    return NextResponse.json({ error: 'Request could not be completed.' }, { status: 500 })
  }

  // Defensive, and should be unreachable when outcome is 'ok': prepare_mint
  // itself refuses with snapshot_mismatch unless the snapshot we supplied
  // names exactly the party set it locked. Asserted again here, before
  // anything is rendered, so a future change to either side cannot drift
  // silently (trap-adjacent: the render below must never run against a
  // party set this route has not itself verified).
  const sortedRequired = [...(prepared.required_party_ids ?? [])].slice().sort()
  const sortedSignable = signableParties.map(p => p.id).slice().sort()
  if (
    sortedRequired.length !== sortedSignable.length ||
    sortedRequired.some((v, i) => v !== sortedSignable[i])
  ) {
    // Same reasoning as the fence-token arm above: a 'prepared' claim with
    // nothing sent to the provider must not be abandoned.
    await service.rpc('release_esign_mint_claim', {
      p_instrument_kind: 'split_sheet',
      p_subject_id: id,
      p_claim_token: mintClaimToken,
    })
    return NextResponse.json({ error: 'Request could not be completed.' }, { status: 500 })
  }

  // ── 5. Re-read sheet + parties AFTER prepare_mint's lock (trap 2) ──
  // The render below must never use the step-2 snapshot: prepare_mint's
  // digest covers the rows it just locked, and rendering from the
  // pre-prepare read would make a divergence between the two invisible
  // end to end (finalize_mint digests the same post-prepare rows and
  // would still return ok).
  const { data: freshSheet, error: freshSheetError } = await service
    .from('split_sheets')
    .select('song_name, artist_name, album_project_title, record_label, split_sheet_parties(id, name, email, role, split_percentage)')
    .eq('id', id)
    .maybeSingle()

  if (freshSheetError || !freshSheet) {
    await service.rpc('release_esign_mint_claim', {
      p_instrument_kind: 'split_sheet',
      p_subject_id: id,
      p_claim_token: mintClaimToken,
    })
    return NextResponse.json({ error: 'Request could not be completed.' }, { status: 500 })
  }

  const freshParties = (freshSheet.split_sheet_parties ?? []) as PartyRow[]

  const agreementParties: SplitSheetParty[] = freshParties.map(p => {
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

  const songName = String(freshSheet.song_name)

  const agreementInput: SplitSheetAgreementInput = {
    songName,
    artistName: (freshSheet.artist_name as string | null) ?? initiatorName,
    albumProjectTitle: (freshSheet.album_project_title as string | null) ?? null,
    recordLabel: (freshSheet.record_label as string | null) ?? null,
    agreementDate: nowIso,
    initiatorName,
    parties: agreementParties,
  }

  // ── 6. Render — LOCAL and free. A failure here costs nothing, so the
  // claim is simply released rather than left to expire on its lease. ──
  let pdfBytes: Buffer
  try {
    pdfBytes = await renderSplitSheet(agreementInput)
  } catch (e) {
    await service.rpc('release_esign_mint_claim', {
      p_instrument_kind: 'split_sheet',
      p_subject_id: id,
      p_claim_token: mintClaimToken,
    })
    return NextResponse.json({ error: 'Could not render the split sheet.' }, { status: 500 })
  }

  // ── 7. split_sheet_begin_provider_mint — the durable fence ─────────
  // Called immediately before the first charge-capable DocuSeal call,
  // and that call ordering is the whole point (trap 4): omitting this
  // step still produces a happy path that looks correct right up to the
  // moment a collaborator's counter lands in the window it exists to
  // close. The fence token threaded below is the one prepare_mint
  // issued — never regenerated or guessed.
  const { data: beginData, error: beginError } = await service.rpc('split_sheet_begin_provider_mint', {
    p_sheet_id: id,
    p_actor_user_id: user.id,
    p_claim_token: mintClaimToken,
    p_fence_token: fenceToken,
  })

  if (beginError) {
    return NextResponse.json({ error: 'Signature setup is temporarily unavailable.' }, { status: 503 })
  }

  const begun = (beginData as BeginProviderMintRpcRow[] | null)?.[0]
  if (!begun) {
    return NextResponse.json({ error: 'Request could not be completed.' }, { status: 500 })
  }

  switch (begun.outcome) {
    case 'not_found':
    case 'forbidden':
      return NextResponse.json({ error: 'Not found or not authorized' }, { status: 404 })
    case 'claim_mismatch':
      return NextResponse.json(
        { error: 'This signature request could not be verified. Start the mint again.' },
        { status: 409 }
      )
    case 'fence_lost':
      return NextResponse.json(
        { error: 'This signature request is already being created. Try again shortly.' },
        { status: 409 }
      )
    case 'lease_expired':
      return NextResponse.json(
        { error: 'This signature request is already being created. Try again shortly.' },
        { status: 409 }
      )
    case 'objection_detected':
      return NextResponse.json(
        {
          error:
            'One or more collaborators has disputed these terms. Resolve that before sending for signature.',
        },
        { status: 409 }
      )
    case 'snapshot_stale':
    case 'signer_mismatch':
      return NextResponse.json(
        { error: 'This split sheet changed since you loaded it. Refresh the page and try again.' },
        { status: 409 }
      )
    case 'already_in_flight':
      // The claim was already provider_in_flight when this call ran, so a
      // DocuSeal request for this sheet may be live. Nothing here may send
      // another one. Reaching this is not expected through this route (the
      // prepare_mint call above returns 'reconcile' on such a claim and we
      // never get here), so treat it as a state that needs a human rather
      // than something the artist can clear by waiting.
      return NextResponse.json(
        {
          error:
            'We could not confirm whether that signature request went out. Hold off on resending, we need to check on our end first.',
        },
        { status: 409 }
      )
    case 'ok':
      break
    default:
      return NextResponse.json({ error: 'Request could not be completed.' }, { status: 500 })
  }

  // ── 8. The provider call ───────────────────────────────────────────
  // The marker that used to sit here read *** BILLS HERE ***. That is the
  // odd one out in this repo and it is wrong: DocuSeal bills per COMPLETED
  // document, which lib/esign/docuseal.ts:18 states and the archive path's
  // comment confirms live against submission 9477116 (an archived
  // submission stays 'pending', never reaches 'completed', and therefore
  // never bills). app/(admin)/admin/esign-usage/page.tsx counts on
  // completed_at for the same reason.
  //
  // This call is still the point of no return, which is what the marker was
  // reaching for: after it a real signable submission exists, and anything
  // that can be signed can be completed and therefore billed. So the claim
  // discipline below is unchanged. The distinction matters only for
  // deciding what a failed mint costs, and archiving is what makes it cost
  // nothing.
  let created
  try {
    created = await docusealProvider.createRequest({
      title: `Split Sheet — ${songName}`,
      pdf: {
        filename: `split-sheet-${id}.pdf`,
        bytes: new Uint8Array(pdfBytes),
      },
      signers: freshParties.map((p, index) => ({
        name: p.name,
        email: String(p.email),
        role: partyRoleTag(index),
        externalId: p.id,
      })),
      embedded: true,
      replyTo: (process.env.ESIGN_FROM_EMAIL ?? '').trim() || undefined,
    })
  } catch (e) {
    // begin_provider_mint already transitioned this claim to
    // provider_in_flight, and migration 255's re-declaration of
    // release_esign_mint_claim refuses to delete a claim in that state —
    // the call below is expected to return false here, not true. The
    // claim is left behind on purpose: it holds no provider_request_id,
    // so a fresh attempt still reads 'busy'/'reconcile' until an operator
    // or reconciliation resolves it, which is the right behaviour for a
    // DocuSeal call whose outcome this route genuinely does not know (it
    // may have billed despite the thrown error).
    const { data: released } = await service.rpc('release_esign_mint_claim', {
      p_instrument_kind: 'split_sheet',
      p_subject_id: id,
      p_claim_token: mintClaimToken,
    })
    void released
    return NextResponse.json({ error: 'Could not create the signature request.' }, { status: 502 })
  }

  // ── 9. record_esign_mint_provider — TRAP 1, must not be deleted ────
  // prepare_mint never sets provider_request_id; finalize_mint requires
  // it to equal the value this call records. Deleting this call makes
  // every mint bill DocuSeal and then fail at finalize with
  // claim_mismatch.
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
    // createRequest SUCCEEDED and created.requestId is in hand, but the id
    // could not be attached to the claim. Returning straight away used to
    // destroy the only copy of it: this file has no logger, the id is in no
    // response body, and the claim is left with provider_request_id NULL,
    // which since the 2026-12-03 Critical fix is a shape the release
    // functions deliberately refuse. A real signable submission then stands
    // with no record of it anywhere in Funūn.
    //
    // Retry once: the likely cause is a transient database failure on a
    // single-statement RPC, and a retry that lands leaves the ordinary
    // reconcilable state.
    //
    // This retry is only safe because migration 255 re-declares
    // record_esign_mint_provider as IDEMPOTENT for the same provider id.
    // Migration 216's predicate ended `AND provider_request_id IS NULL`, so
    // it was single-shot: a first call that COMMITTED but lost its response
    // made this retry match zero rows, return false, and the archive below
    // fire against a submission that had in fact been recorded. That was a
    // defect this retry introduced, found in
    // CODEX-RESPONSE-261205-reconciliation-authority.md.
    //
    // So read the retry's false carefully: with the widened predicate it no
    // longer means "the write did not land". It means either nothing landed,
    // or the claim already carries a DIFFERENT provider id -- two provider
    // objects for one claim, which is a reconciliation case rather than
    // something this route can resolve. Archiving THIS submission is the
    // right move in both, since this is the one whose id we hold and the one
    // nobody has been invited to.
    const { data: retryRecorded } = await service.rpc('record_esign_mint_provider', {
      p_instrument_kind: 'split_sheet',
      p_subject_id: id,
      p_claim_token: mintClaimToken,
      p_provider_request_id: created.requestId,
      p_provider_template_id: created.templateId ?? null,
    })

    if (retryRecorded !== true) {
      // Still unrecorded, so archive the submission. That is what stops the
      // orphan being signed, and it is also what makes it cost nothing:
      // DocuSeal's DELETE sets archived_at and leaves status at 'pending',
      // so the document never reaches 'completed' and never bills (see
      // archiveSubmission in lib/esign/docuseal.ts, confirmed live at the
      // provider gate on submission 9477116).
      //
      // Best effort on purpose. If this throws we are no worse off than
      // before this block existed, and the 503 below is already the honest
      // answer, so a secondary provider failure must not replace it.
      try {
        await docusealProvider.archiveSubmission(created.requestId)
      } catch {
        // Deliberately swallowed, see above. There is nowhere in this route
        // to report it without inventing a log sink.
      }
    }

    return NextResponse.json(
      { error: 'Signature request created but requires reconciliation.' },
      { status: 503 }
    )
  }

  // ── 10. split_sheet_finalize_mint — the local writes, atomically ───
  const signerRows = freshParties.map((party, index) => {
    const role = partyRoleTag(index)
    const match =
      created.signers?.find(s => s.externalId === party.id) ??
      created.signers?.find(s => s.role === role) ??
      created.signers?.find(s => normalizeRecipient(s.email) === normalizeRecipient(party.email))
    return {
      party_id: party.id,
      docuseal_submitter_id: match?.submitterId ?? null,
      signer_slug: match?.slug ?? null,
    }
  })

  const expiresAt = new Date(now)
  expiresAt.setDate(expiresAt.getDate() + APPROVAL_TOKEN_EXPIRY_DAYS)

  const { data: finalizeData, error: finalizeError } = await service.rpc('split_sheet_finalize_mint', {
    p_sheet_id: id,
    p_claim_token: mintClaimToken,
    p_provider_request_id: created.requestId,
    p_provider_template_id: created.templateId ?? null,
    p_signers: signerRows,
    p_is_fast_lane: isFastLane,
    p_token_expires_at: expiresAt.toISOString(),
  })

  // Every non-ok outcome from here on arrives AFTER the provider call
  // above has already billed (spec item 8) — this is defense in depth,
  // not charge prevention, and the response must not read like a clean
  // failure. The claim and the provider identifiers survive (finalize_mint
  // never calls complete_esign_mint_claim on a refusal), which is exactly
  // what reconciliation needs.
  if (finalizeError) {
    return NextResponse.json(
      { error: 'Signature request created but requires reconciliation.' },
      { status: 503 }
    )
  }

  const finalized = (finalizeData as FinalizeMintRpcRow[] | null)?.[0]
  if (!finalized) {
    return NextResponse.json(
      { error: 'Signature request created but requires reconciliation.' },
      { status: 503 }
    )
  }

  switch (finalized.outcome) {
    case 'not_found':
      // The sheet itself is gone — unlike the other outcomes below, there
      // is no envelope row this could ever reconcile against.
      return NextResponse.json(
        { error: 'Signature request created but could not be recorded. Contact support.' },
        { status: 500 }
      )
    case 'claim_mismatch':
    case 'frozen':
    case 'snapshot_stale':
    case 'signer_mismatch':
    case 'objection_detected':
      return NextResponse.json(
        { error: 'Signature request created but requires reconciliation.' },
        { status: 503 }
      )
    case 'ok':
      break
    default:
      return NextResponse.json(
        { error: 'Signature request created but requires reconciliation.' },
        { status: 503 }
      )
  }

  // ── 11. Tokens — finalize_mint already persisted one for every party
  // lacking a live one. Re-read the values to build the invite links. ──
  const { data: tokenRows } = await service
    .from('split_sheet_parties')
    .select('id, approval_token')
    .eq('split_sheet_id', id)

  const tokens: Record<string, string> = {}
  for (const row of (tokenRows ?? []) as { id: string; approval_token: string | null }[]) {
    if (row.approval_token) tokens[row.id] = row.approval_token
  }

  const inviteParties = agreementParties.map(p => ({
    name: p.name,
    splitPercentage: p.split_percentage,
  }))

  const inviteResults: SignatureInviteResult[] = []
  for (const party of freshParties) {
    const token = tokens[party.id]
    // Guaranteed present after a successful finalize; skipped rather than
    // thrown on, consistent with the legacy path's own defensiveness.
    if (!token) continue
    inviteResults.push(
      await sendSignatureInvite({
        songName,
        initiatorName,
        signerName: party.name,
        signerEmail: String(party.email),
        signerSplitPercentage: Number(party.split_percentage),
        token,
        parties: inviteParties,
      })
    )
  }

  const invitesSent = inviteResults.filter(r => r.ok).length
  const invitesFailed = inviteResults.filter(r => !r.ok && !r.notConfigured).map(r => r.email)
  const invitesNotConfigured = inviteResults.some(r => r.notConfigured)

  return NextResponse.json({
    ok: true,
    envelopeId: finalized.envelope_id,
    docusealSubmissionId: created.requestId,
    fastLane: isFastLane,
    status: finalized.sheet_status ?? 'esign_pending',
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

// ─── RPC row shapes — re-extracted from migration 255's function bodies,
// not trusted from the plan's outcome table (which itself corrected one
// miss -- invalid_total on send_for_approval -- after a first pass). ───

type PrepareMintOutcome =
  | 'ok'
  | 'existing'
  | 'not_found'
  | 'forbidden'
  | 'frozen'
  | 'not_eligible'
  | 'missing_email'
  | 'snapshot_mismatch'
  | 'busy'
  | 'reconcile'
  | 'objection_detected'

type PrepareMintRpcRow = {
  outcome: PrepareMintOutcome
  sheet_id: string | null
  sheet_status: string | null
  required_party_ids: string[] | null
  agreement_digest: string | null
  lease_expires_at: string | null
  fence_token: number | null
  claim_state: string | null
}

type BeginProviderMintOutcome =
  | 'ok'
  | 'not_found'
  | 'forbidden'
  | 'claim_mismatch'
  | 'fence_lost'
  // Added 2026-12-03 (P4): the arm that used to return 'ok' as an
  // idempotent re-entry now refuses. Keeping it in this union is what makes
  // the switch's exhaustiveness check catch an unmapped money-path outcome
  // at compile time rather than at the `default` fail-closed arm.
  | 'already_in_flight'
  | 'lease_expired'
  | 'objection_detected'
  | 'snapshot_stale'
  | 'signer_mismatch'

type BeginProviderMintRpcRow = {
  outcome: BeginProviderMintOutcome
  sheet_id: string | null
  sheet_status: string | null
  claim_state: string | null
  lease_expires_at: string | null
  fence_token: number | null
}

type FinalizeMintOutcome =
  | 'ok'
  | 'not_found'
  | 'claim_mismatch'
  | 'frozen'
  | 'snapshot_stale'
  | 'signer_mismatch'
  | 'objection_detected'

type FinalizeMintRpcRow = {
  outcome: FinalizeMintOutcome
  sheet_id: string | null
  sheet_status: string | null
  envelope_id: string | null
}
