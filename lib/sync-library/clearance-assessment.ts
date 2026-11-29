import { hireCreditsOf, type HireCreditSource } from '@/lib/vault/hire-credits'

// ─── clearance-assessment — the per-song clearance authority ────────────
//
// Phase 50.5C1. A requirement reaches a view only after THIS module decides
// it applies to ONE captured song. No database, no migration, no React, no
// route. Both buyer-facing flags (CRATE_CAPTURE_ENABLED,
// BYTE_TIED_QUALITY_REVIEW_ENABLED) stay false; nothing here is wired to a
// caller yet, which is the rollback story — delete the two files this plan
// adds and the repository returns to today's behaviour.
//
// THE DEFECT THIS EXISTS TO PREVENT. Stage 3 (lib/vault/stage3.ts) computes
// requirements PROJECT-WIDE: one call sees every track on a release. Its
// hire-right key carries only the collaborator's FIRST track id
// (stage3.ts:272, grouped across all tracks at :250-252), so a producer
// credited on songs A and B would silently lose the requirement on B if
// anything filtered on that trackId. The Crate's unit is ONE SONG — a
// project is a Sound Vault release container, never the licensing unit — so
// this module's input type cannot express a sibling at all: no array of
// tracks, no project row, no Stage3Result. Follows the precedent set by
// TrackExposureInput (lib/sync-library/track-exposure.ts), whose own header
// explains why a type that cannot express the forbidden decision beats a
// comment asking the next reader not to make it.
//
// THE ITEM VOCABULARY is migration 248's CHECK constraints verbatim
// (248:520-521), so C2 can persist what this module produces with no
// translation layer:
//   applicability IN ('applicable', 'not_applicable')
//   state         IN ('satisfied', 'outstanding', 'unknown')
//
// THE KEY SET is the canonical definition's three blocking facts plus its
// two human-review facts, and nothing else. Copyright registration, cover
// art, and "a track row exists" are deliberately absent: each is a
// presentation or release fact, not a licensing one.
//   splitsheet       required      more than one writer credited on THIS song
//   hireright:{name}  required      one key per name in hireCreditsOf(thisTrack)
//   sampleclear       human review  this song's own sample flag
//   ai_provenance     human review  always applicable; absence of a
//                                   disqualifier is never clearance
//
// FAIL CLOSED ON APPLICABILITY. Evidence whose track cannot be matched to
// THIS song (a null track id, or a different song's track id) is NOT
// APPLICABLE until applicability is affirmatively established. Defaulting
// it to applicable would recreate the sibling-inheritance defect inside the
// module built to prevent it, one layer down.

// ─── The item vocabulary (248:520-524) ───────────────────────────────────

export type ClearanceApplicability = 'applicable' | 'not_applicable'
export type ClearanceState = 'satisfied' | 'outstanding' | 'unknown'

export type ClearanceAssessmentItem = {
  requirementKey: string
  applicability: ClearanceApplicability
  state: ClearanceState
  responsibleParty: string | null
  evidenceRef: string | null
}

// ─── Task 1 — applicability for ONE captured song ────────────────────────

/**
 * One row of document evidence available to a song's assessment. `trackId`
 * is nullable in schema (supabase/migrations/001_initial_schema.sql:169) and
 * real fixtures carry it — the null case is not hypothetical.
 */
export type ClearanceEvidence = {
  /** The vault track this evidence row is bound to, or null when unknown. */
  trackId: string | null
  type: 'split_sheet' | 'hire_right' | 'sample_clearance'
  status: 'missing' | 'pending' | 'signed'
  /** Collaborator name, for `hire_right` evidence only. */
  collaborator?: string | null
  documentId?: string | null
}

/**
 * Everything the authority needs to assess ONE captured song. Deliberately
 * narrow: no array of tracks, no project row, no Stage3Result. A type that
 * cannot express a sibling is the structural guarantee that this authority
 * cannot be made to answer for one.
 */
export type ClearanceSongInput = {
  crateSongId: string
  /** The vault track this song was captured from (provenance only). */
  sourceTrackId: string
  writers: string[] | null | undefined
  producers?: string[] | null
  mixingEngineer?: string | null
  masteringEngineer?: string | null
  hasSample: boolean | null
  aiProvenanceVerdict: 'clear' | 'flagged' | null
  evidence: ClearanceEvidence[]
}

/**
 * Resolves ONE evidence row against ONE song's track id. Fail closed: a
 * null track, or a track that does not match, can never be treated as
 * applicable to this song — the standing instruction this module exists to
 * enforce. This is the primitive the per-key resolvers below are built on,
 * and it is exported because the fail-closed guarantee is itself the thing
 * worth testing directly, not only through the items it feeds.
 */
export function resolveEvidenceApplicability(
  evidence: ClearanceEvidence,
  sourceTrackId: string
): { applicability: ClearanceApplicability; state: ClearanceState } {
  if (evidence.trackId === null || evidence.trackId !== sourceTrackId) {
    return { applicability: 'not_applicable', state: 'unknown' }
  }
  return {
    applicability: 'applicable',
    state: evidence.status === 'signed' ? 'satisfied' : 'outstanding',
  }
}

function notApplicable(requirementKey: string): ClearanceAssessmentItem {
  return {
    requirementKey,
    applicability: 'not_applicable',
    state: 'unknown',
    responsibleParty: null,
    evidenceRef: null,
  }
}

/**
 * Resolves a track-scoped, song-level-applicable requirement (splitsheet,
 * sampleclear) against the evidence available. Prefers a matching signed
 * row; otherwise reports outstanding, never unknown — the song's own facts
 * already established that this requirement applies, so the absence of
 * confirming evidence is a real open requirement, not an unresolved
 * question.
 */
function resolveTrackScopedItem(
  requirementKey: string,
  evidence: ClearanceEvidence[],
  sourceTrackId: string
): ClearanceAssessmentItem {
  let best: { state: ClearanceState; evidenceRef: string | null } | null = null
  for (const row of evidence) {
    const resolved = resolveEvidenceApplicability(row, sourceTrackId)
    if (resolved.applicability !== 'applicable') continue
    if (resolved.state === 'satisfied') {
      best = { state: 'satisfied', evidenceRef: row.documentId ?? null }
      break
    }
    if (!best) best = { state: 'outstanding', evidenceRef: row.documentId ?? null }
  }
  return {
    requirementKey,
    applicability: 'applicable',
    state: best?.state ?? 'outstanding',
    responsibleParty: null,
    evidenceRef: best?.evidenceRef ?? null,
  }
}

function splitSheetItem(input: ClearanceSongInput): ClearanceAssessmentItem {
  const writers = (input.writers ?? []).map(w => (w ?? '').trim()).filter(Boolean)
  if (writers.length <= 1) return notApplicable('splitsheet')
  const evidence = input.evidence.filter(e => e.type === 'split_sheet')
  return resolveTrackScopedItem('splitsheet', evidence, input.sourceTrackId)
}

/**
 * One item per name in `hireCreditsOf(thisTrack)` — derived from THIS
 * song's own credit fields, never from `DocRequirement.trackId`. Evidence is
 * matched by collaborator name, the same way Stage 3 matches hire-right
 * documents (stage3.ts filters by `document_data.collaborator`, not
 * track_id, because a hire-right agreement is with a person, not a track).
 */
function hireRightItems(input: ClearanceSongInput): ClearanceAssessmentItem[] {
  const source: HireCreditSource = {
    producers: input.producers,
    mixing_engineer: input.mixingEngineer,
    mastering_engineer: input.masteringEngineer,
  }
  return hireCreditsOf(source).map(credit => {
    const evidence = input.evidence.filter(
      e => e.type === 'hire_right' && (e.collaborator ?? '').trim() === credit.name
    )
    const signed = evidence.find(e => e.status === 'signed')
    const pending = evidence.find(e => e.status !== 'signed')
    const chosen = signed ?? pending ?? null
    return {
      requirementKey: `hireright:${credit.name}`,
      applicability: 'applicable',
      state: signed ? 'satisfied' : 'outstanding',
      responsibleParty: credit.name,
      evidenceRef: chosen?.documentId ?? null,
    }
  })
}

function sampleClearItem(input: ClearanceSongInput): ClearanceAssessmentItem {
  if (input.hasSample !== true) return notApplicable('sampleclear')
  const evidence = input.evidence.filter(e => e.type === 'sample_clearance')
  return resolveTrackScopedItem('sampleclear', evidence, input.sourceTrackId)
}

/**
 * Always applicable — "absence of a disqualifier is never clearance". With
 * no verdict supplied the state is unknown, never satisfied by default.
 */
function aiProvenanceItem(input: ClearanceSongInput): ClearanceAssessmentItem {
  const verdict = input.aiProvenanceVerdict
  const state: ClearanceState =
    verdict === 'clear' ? 'satisfied' : verdict === 'flagged' ? 'outstanding' : 'unknown'
  return {
    requirementKey: 'ai_provenance',
    applicability: 'applicable',
    state,
    responsibleParty: null,
    evidenceRef: null,
  }
}

/**
 * The full item set for ONE captured song. Every item's `requirementKey`
 * comes from the authority's own namespace (never a vault track id), so a
 * sibling's identifier can never land in this song's record.
 */
export function assessApplicability(input: ClearanceSongInput): ClearanceAssessmentItem[] {
  return [
    splitSheetItem(input),
    ...hireRightItems(input),
    sampleClearItem(input),
    aiProvenanceItem(input),
  ]
}

// ─── Task 2 — versioning by compare-and-set ──────────────────────────────

/**
 * Mirrors `crate_clearance_assessments` (248:480-508). Version 1 carries no
 * predecessor; every later version carries both fields — the shape CHECK at
 * 248:496-503 states the same rule in SQL, and both must agree.
 */
export type ClearanceAssessmentRecord = {
  id: string
  crateSongId: string
  version: number
  previousAssessmentId: string | null
  previousVersion: number | null
  createdBy: string
  createdAt: string
  reason: string
  items: ClearanceAssessmentItem[]
}

export type ClearanceAssessmentInput = {
  /** 248:488 declares this NOT NULL — the human control on the authority. */
  reason: string
  createdBy: string
  createdAt: string
  items: ClearanceAssessmentItem[]
}

function requireNonBlankReason(reason: string): void {
  if (reason.trim().length === 0) {
    throw new Error('A clearance assessment reason must not be blank')
  }
}

/** Version 1. No predecessor — there is nothing to compare-and-set against. */
export function createInitialAssessment(
  crateSongId: string,
  id: string,
  input: ClearanceAssessmentInput
): ClearanceAssessmentRecord {
  requireNonBlankReason(input.reason)
  return {
    id,
    crateSongId,
    version: 1,
    previousAssessmentId: null,
    previousVersion: null,
    createdBy: input.createdBy,
    createdAt: input.createdAt,
    reason: input.reason,
    items: input.items,
  }
}

export type AdvanceResult =
  | { ok: true; record: ClearanceAssessmentRecord }
  | { ok: false; reason: 'stale_version'; record: ClearanceAssessmentRecord }

/**
 * Advances `predecessor` by compare-and-set. `observedVersion` must equal
 * the predecessor's version or the advance is refused and the predecessor is
 * returned BY IDENTITY, never a reshaped copy — the same discipline
 * `findRequirementByKey` (stage3.ts:370-376) follows, for the same reason: a
 * copy would be a second, unauthoritative record of the same row.
 *
 * This is a pure statement of the rule C2's SECURITY DEFINER writer will
 * enforce in SQL. There is no lock, no transaction and no query here — the
 * tables are append-only by trigger (248:510-512), so this function never
 * mutates its `predecessor` argument either.
 */
export function advanceAssessment(
  predecessor: ClearanceAssessmentRecord,
  observedVersion: number,
  id: string,
  input: ClearanceAssessmentInput
): AdvanceResult {
  if (observedVersion !== predecessor.version) {
    return { ok: false, reason: 'stale_version', record: predecessor }
  }
  requireNonBlankReason(input.reason)
  return {
    ok: true,
    record: {
      id,
      crateSongId: predecessor.crateSongId,
      version: predecessor.version + 1,
      previousAssessmentId: predecessor.id,
      previousVersion: predecessor.version,
      createdBy: input.createdBy,
      createdAt: input.createdAt,
      reason: input.reason,
      items: input.items,
    },
  }
}

export type ClearanceBadge = 'rights_ready' | 'clearance_required'

/**
 * Staff-facing prose only. NEVER consulted by any gate — see 248:605-611:
 * "nothing ever has to decide whether a clearance change was better or
 * worse — a design question disappears rather than being answered." D-20
 * keeps a human in the loop for both directions instead.
 */
export type AdvanceDirection = 'improved' | 'worsened' | 'lateral'

export type AdvanceConsequences = {
  /** Read off the NEXT version's item states alone. No predecessor consulted. */
  badge: ClearanceBadge
  /** True on EVERY advance, in both directions. */
  cacheInvalidated: true
  /** True on EVERY advance, in both directions (license_request_holds_one_per_advance, 248:625). */
  requestsHold: true
  direction: AdvanceDirection
}

function badgeFor(items: ClearanceAssessmentItem[]): ClearanceBadge {
  const applicable = items.filter(i => i.applicability === 'applicable')
  const allSatisfied = applicable.every(i => i.state === 'satisfied')
  return allSatisfied ? 'rights_ready' : 'clearance_required'
}

function outstandingCount(items: ClearanceAssessmentItem[]): number {
  return items.filter(i => i.applicability === 'applicable' && i.state !== 'satisfied').length
}

function directionOf(
  previousItems: ClearanceAssessmentItem[],
  nextItems: ClearanceAssessmentItem[]
): AdvanceDirection {
  const before = outstandingCount(previousItems)
  const after = outstandingCount(nextItems)
  if (after < before) return 'improved'
  if (after > before) return 'worsened'
  return 'lateral'
}

/**
 * The mechanical consequences of an advance, and nothing else. Does not
 * persist, enqueue, or notify — the producer inventory that decides what
 * triggers a reassessment is an open owner decision (50.5C-READINESS.md).
 * This function only states what must happen once an advance occurs.
 */
export function advanceConsequences(
  previous: ClearanceAssessmentRecord,
  next: ClearanceAssessmentRecord
): AdvanceConsequences {
  return {
    badge: badgeFor(next.items),
    cacheInvalidated: true,
    requestsHold: true,
    direction: directionOf(previous.items, next.items),
  }
}

// ─── Task 3 — the execution gate ─────────────────────────────────────────
//
// Implements the predicate migration 248 already states in prose (248:757-758):
// "Execution requires BOTH no undecided hold AND an authority row naming the
// song's CURRENT assessment." Compares against the authority record, never a
// submission snapshot — revision 6 required equality with
// clearance_assessment_id_at_submission and bricked every request whose
// clearance later improved. That field is not accepted as input here at all,
// so this function cannot be made to repeat that mistake.

export type ExecutionHold = {
  id: string
  requestId: string
  crateSongId: string
  triggeringAssessmentId: string
}

export type ExecutionHoldDecision = {
  id: string
  requestId: string
}

export type ExecutionHoldDecisionCoverage = {
  decisionId: string
  holdId: string
}

export type ExecutionAuthority = {
  id: string
  requestId: string
  crateSongId: string
  acceptedAssessmentId: string
  authorityKind: 'initial_acceptance' | 'hold_decision'
  decisionId: string | null
}

export type MayExecuteInput = {
  requestId: string
  /** The song's CURRENT assessment id — never the value captured at submission. */
  currentAssessmentId: string
  holds: ExecutionHold[]
  decisions: ExecutionHoldDecision[]
  decisionHoldCoverage: ExecutionHoldDecisionCoverage[]
  authority: ExecutionAuthority[]
}

export type ExecutionVerdict =
  | { mayExecute: true }
  | { mayExecute: false; reason: 'undecided_hold' | 'authority_not_current' }

export function mayExecute(input: MayExecuteInput): ExecutionVerdict {
  const { requestId, currentAssessmentId, holds, decisions, decisionHoldCoverage, authority } = input

  const requestHolds = holds.filter(h => h.requestId === requestId)
  const decisionIdsForRequest = new Set(
    decisions.filter(d => d.requestId === requestId).map(d => d.id)
  )
  const decidedHoldIds = new Set(
    decisionHoldCoverage
      .filter(c => decisionIdsForRequest.has(c.decisionId))
      .map(c => c.holdId)
  )
  const hasUndecidedHold = requestHolds.some(h => !decidedHoldIds.has(h.id))
  if (hasUndecidedHold) {
    return { mayExecute: false, reason: 'undecided_hold' }
  }

  // `authority_kind: 'initial_acceptance'` with no decision is sufficient —
  // the owner's 2026-11-27 note (248:716-722) is explicit that a request
  // whose clearance never changed must still be executable.
  const hasCurrentAuthority = authority.some(
    a => a.requestId === requestId && a.acceptedAssessmentId === currentAssessmentId
  )
  if (!hasCurrentAuthority) {
    return { mayExecute: false, reason: 'authority_not_current' }
  }

  return { mayExecute: true }
}
