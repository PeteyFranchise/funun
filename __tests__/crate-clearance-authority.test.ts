import { readFileSync, readdirSync, statSync } from 'fs'
import path from 'path'
import {
  assessApplicability,
  resolveEvidenceApplicability,
  createInitialAssessment,
  advanceAssessment,
  advanceConsequences,
  mayExecute,
  type ClearanceSongInput,
  type ClearanceEvidence,
  type ClearanceAssessmentItem,
  type ClearanceAssessmentRecord,
} from '@/lib/sync-library/clearance-assessment'
import { CRATE_CAPTURE_ENABLED } from '@/lib/sync-library/crate-capture'
import { BYTE_TIED_QUALITY_REVIEW_ENABLED } from '@/lib/sync-library/crate-byte-tied-review'

// ─── Why this file exists ─────────────────────────────────────────────────
//
// 50.5C1 — the pure clearance authority. A requirement reaches a view only
// after `clearance-assessment.ts` decides it applies to ONE captured song,
// assessments are immutable versions advanced by compare-and-set, and a
// regression has defined, evidenced consequences. Ships DARK: both
// buyer-facing flags stay false and no production module imports the
// authority yet.
//
// Every must-fail control below is paired with its must-succeed positive
// control in the same `describe`, per decomposition rule 4 — a refusal-only
// test passes against a function that refuses everything and proves
// nothing, in the style of __tests__/crate-sibling-track-isolation.test.ts.
//
// Flat __tests__/ path on purpose: a bracketed path parses as a regex
// character class and silently matches zero tests, one of this repo's two
// known harness traps. The other — no jsdom — does not apply here; nothing
// in this module renders.

function itemByKey(items: ClearanceAssessmentItem[], key: string): ClearanceAssessmentItem | null {
  return items.find(i => i.requirementKey === key) ?? null
}

// ─── Task 1 — applicability belongs to ONE captured song, never a sibling ─

describe('Task 1 — a sibling song\'s writers never produce this song\'s split sheet requirement', () => {
  const thisSong: ClearanceSongInput = {
    crateSongId: 'song-a',
    sourceTrackId: 'track-a',
    writers: ['Alice'],
    hasSample: false,
    aiProvenanceVerdict: null,
    evidence: [],
  }
  const siblingAsSubject: ClearanceSongInput = {
    crateSongId: 'song-b',
    sourceTrackId: 'track-b',
    writers: ['Alice', 'Bob'],
    hasSample: false,
    aiProvenanceVerdict: null,
    evidence: [],
  }

  it('the one-writer song gets no splitsheet requirement', () => {
    const item = itemByKey(assessApplicability(thisSong), 'splitsheet')
    expect(item?.applicability).toBe('not_applicable')
  })

  it('POSITIVE CONTROL: the two-writer sibling, when IT is the subject, does get the requirement — so the filter is not simply refusing everything', () => {
    const item = itemByKey(assessApplicability(siblingAsSubject), 'splitsheet')
    expect(item?.applicability).toBe('applicable')
  })
})

describe('Task 1 — a collaborator credited only on another song does not appear for this song', () => {
  const songWithoutJamie: ClearanceSongInput = {
    crateSongId: 'song-a',
    sourceTrackId: 'track-a',
    writers: [],
    producers: [],
    hasSample: false,
    aiProvenanceVerdict: null,
    evidence: [],
  }
  const songB: ClearanceSongInput = {
    crateSongId: 'song-b',
    sourceTrackId: 'track-b',
    writers: [],
    producers: ['Jamie'],
    hasSample: false,
    aiProvenanceVerdict: null,
    evidence: [],
  }
  const songC: ClearanceSongInput = {
    crateSongId: 'song-c',
    sourceTrackId: 'track-c',
    writers: [],
    producers: ['Jamie'],
    hasSample: false,
    aiProvenanceVerdict: null,
    evidence: [],
  }

  it('song A, which never credits Jamie, has no hireright:Jamie requirement', () => {
    const items = assessApplicability(songWithoutJamie)
    expect(items.some(i => i.requirementKey === 'hireright:Jamie')).toBe(false)
  })

  it('POSITIVE CONTROL: a collaborator credited on BOTH songs B and C produces the requirement for BOTH, even though Stage 3 would have named only the first track (stage3.ts:272)', () => {
    const bItem = itemByKey(assessApplicability(songB), 'hireright:Jamie')
    const cItem = itemByKey(assessApplicability(songC), 'hireright:Jamie')
    expect(bItem?.applicability).toBe('applicable')
    expect(cItem?.applicability).toBe('applicable')
  })
})

describe('Task 1 — evidence whose track is null is never treated as applicable', () => {
  const nullTrackEvidence: ClearanceEvidence = {
    trackId: null,
    type: 'split_sheet',
    status: 'signed',
    documentId: 'doc-1',
  }

  it('yields applicability \'not_applicable\' with state \'unknown\', never \'applicable\'', () => {
    expect(resolveEvidenceApplicability(nullTrackEvidence, 'track-a')).toEqual({
      applicability: 'not_applicable',
      state: 'unknown',
    })
  })

  it('POSITIVE CONTROL: the same evidence with this song\'s track id yields \'applicable\'', () => {
    const resolved = resolveEvidenceApplicability({ ...nullTrackEvidence, trackId: 'track-a' }, 'track-a')
    expect(resolved.applicability).toBe('applicable')
    expect(resolved.state).toBe('satisfied')
  })

  it('a different song\'s track id is treated identically to a null track — fail closed either way', () => {
    const resolved = resolveEvidenceApplicability({ ...nullTrackEvidence, trackId: 'track-z' }, 'track-a')
    expect(resolved).toEqual({ applicability: 'not_applicable', state: 'unknown' })
  })
})

describe('Task 1 — ai_provenance is always applicable', () => {
  it('is applicable with state \'unknown\' when no verdict is supplied', () => {
    const song: ClearanceSongInput = {
      crateSongId: 'song-a',
      sourceTrackId: 'track-a',
      writers: [],
      hasSample: false,
      aiProvenanceVerdict: null,
      evidence: [],
    }
    expect(itemByKey(assessApplicability(song), 'ai_provenance')).toEqual({
      requirementKey: 'ai_provenance',
      applicability: 'applicable',
      state: 'unknown',
      responsibleParty: null,
      evidenceRef: null,
    })
  })

  it('POSITIVE CONTROL: a clear verdict reads satisfied, and a flagged verdict reads outstanding — so the key is not hardcoded to unknown', () => {
    const clear: ClearanceSongInput = {
      crateSongId: 'song-a', sourceTrackId: 'track-a', writers: [], hasSample: false,
      aiProvenanceVerdict: 'clear', evidence: [],
    }
    const flagged: ClearanceSongInput = {
      crateSongId: 'song-a', sourceTrackId: 'track-a', writers: [], hasSample: false,
      aiProvenanceVerdict: 'flagged', evidence: [],
    }
    expect(itemByKey(assessApplicability(clear), 'ai_provenance')?.state).toBe('satisfied')
    expect(itemByKey(assessApplicability(flagged), 'ai_provenance')?.state).toBe('outstanding')
  })
})

describe('Task 1 — the item vocabulary matches migration 248\'s CHECK constraints verbatim', () => {
  it('every item\'s applicability and state fall inside the 248:520-521 unions', () => {
    const song: ClearanceSongInput = {
      crateSongId: 'song-a',
      sourceTrackId: 'track-a',
      writers: ['Alice', 'Bob'],
      producers: ['Jamie'],
      hasSample: true,
      aiProvenanceVerdict: null,
      evidence: [],
    }
    for (const item of assessApplicability(song)) {
      expect(['applicable', 'not_applicable']).toContain(item.applicability)
      expect(['satisfied', 'outstanding', 'unknown']).toContain(item.state)
    }
  })
})

// ─── Task 2 — versioning by compare-and-set, and the consequences of an advance

describe('Task 2 — version origin shape', () => {
  it('version 1 carries no predecessor', () => {
    const record = createInitialAssessment('song-x', 'assessment-1', {
      reason: 'initial capture',
      createdBy: 'staff-1',
      createdAt: '2026-11-29T00:00:00Z',
      items: [
        { requirementKey: 'ai_provenance', applicability: 'applicable', state: 'unknown', responsibleParty: null, evidenceRef: null },
      ],
    })
    expect(record.version).toBe(1)
    expect(record.previousAssessmentId).toBeNull()
    expect(record.previousVersion).toBeNull()
  })

  it('POSITIVE CONTROL: a later version carries BOTH predecessor fields', () => {
    const v1 = createInitialAssessment('song-x', 'assessment-1', {
      reason: 'initial capture',
      createdBy: 'staff-1',
      createdAt: '2026-11-29T00:00:00Z',
      items: [],
    })
    const result = advanceAssessment(v1, 1, 'assessment-2', {
      reason: 'ai provenance cleared',
      createdBy: 'staff-1',
      createdAt: '2026-11-29T01:00:00Z',
      items: [],
    })
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.record.version).toBe(2)
      expect(result.record.previousVersion).toBe(1)
      expect(result.record.previousAssessmentId).toBe('assessment-1')
    }
  })
})

describe('Task 2 — two concurrent advances against the same observed version', () => {
  const predecessor = createInitialAssessment('song-x', 'assessment-1', {
    reason: 'initial capture',
    createdBy: 'staff-1',
    createdAt: '2026-11-29T00:00:00Z',
    items: [
      { requirementKey: 'ai_provenance', applicability: 'applicable', state: 'unknown', responsibleParty: null, evidenceRef: null },
    ],
  })
  // Both callers read `predecessor` (version 1) before either wrote. The
  // winner commits first, so the authoritative current record becomes
  // winner.record (version 2). The loser's write still carries its STALE
  // observed version (1) — advanceAssessment takes the AUTHORITATIVE current
  // record as `predecessor` and the caller's observed version separately, so
  // committing the loser means calling it against winner.record with the
  // loser's own stale observedVersion of 1.
  const winner = advanceAssessment(predecessor, 1, 'assessment-2a', {
    reason: 'first advance wins',
    createdBy: 'staff-1',
    createdAt: '2026-11-29T01:00:00Z',
    items: predecessor.items,
  })
  if (!winner.ok) throw new Error('winner must have succeeded for this suite to mean anything')
  const loser = advanceAssessment(winner.record, 1, 'assessment-2b', {
    reason: 'second advance, same stale observed version',
    createdBy: 'staff-2',
    createdAt: '2026-11-29T01:00:01Z',
    items: predecessor.items,
  })

  it('the first advance against the observed version succeeds', () => {
    expect(winner.ok).toBe(true)
  })

  it('the SECOND advance, committed with the SAME stale observed version, is refused as stale, and returns the unchanged current record', () => {
    expect(loser.ok).toBe(false)
    if (!loser.ok) {
      expect(loser.reason).toBe('stale_version')
      // Returned BY IDENTITY, never a reshaped copy — a caller that ignores
      // the refusal still cannot produce a mutated record.
      expect(loser.record).toBe(winner.record)
    }
  })

  it('POSITIVE CONTROL: the loser, recomputed against the winner\'s version, succeeds — proving the refusal is about staleness, not a dead code path', () => {
    if (!winner.ok) throw new Error('winner must have succeeded for this control to mean anything')
    const retried = advanceAssessment(winner.record, winner.record.version, 'assessment-3', {
      reason: 'loser retried against the current version',
      createdBy: 'staff-2',
      createdAt: '2026-11-29T01:00:02Z',
      items: predecessor.items,
    })
    expect(retried.ok).toBe(true)
  })
})

describe('Task 2 — revoking evidence under a satisfied requirement', () => {
  const satisfiedPredecessor: ClearanceAssessmentRecord = createInitialAssessment('song-y', 'assessment-y1', {
    reason: 'initial capture, sample clearance already on file',
    createdBy: 'staff-1',
    createdAt: '2026-11-29T00:00:00Z',
    items: [
      { requirementKey: 'sampleclear', applicability: 'applicable', state: 'satisfied', responsibleParty: null, evidenceRef: 'doc-1' },
    ],
  })
  const revoked = advanceAssessment(satisfiedPredecessor, 1, 'assessment-y2', {
    reason: 'sample clearance document was revoked by the rights holder',
    createdBy: 'staff-1',
    createdAt: '2026-11-29T02:00:00Z',
    items: [
      { requirementKey: 'sampleclear', applicability: 'applicable', state: 'outstanding', responsibleParty: null, evidenceRef: null },
    ],
  })

  it('produces a NEW version whose item regresses to outstanding', () => {
    expect(revoked.ok).toBe(true)
    if (revoked.ok) {
      expect(itemByKey(revoked.record.items, 'sampleclear')?.state).toBe('outstanding')
    }
  })

  it('the predecessor\'s items are returned UNCHANGED — history survives', () => {
    expect(itemByKey(satisfiedPredecessor.items, 'sampleclear')?.state).toBe('satisfied')
  })

  it('a cached \'Rights ready\' answer does not survive: the badge on the new version reads Clearance required', () => {
    if (!revoked.ok) throw new Error('advance must have succeeded for this control to mean anything')
    const consequences = advanceConsequences(satisfiedPredecessor, revoked.record)
    expect(consequences.badge).toBe('clearance_required')
    expect(consequences.cacheInvalidated).toBe(true)
    expect(consequences.requestsHold).toBe(true)
  })

  it('POSITIVE CONTROL: an improving advance reports the SAME hold/invalidation outputs as the regression above, and only the direction label differs', () => {
    const outstandingPredecessor = createInitialAssessment('song-z', 'assessment-z1', {
      reason: 'initial capture, sample clearance outstanding',
      createdBy: 'staff-1',
      createdAt: '2026-11-29T00:00:00Z',
      items: [
        { requirementKey: 'sampleclear', applicability: 'applicable', state: 'outstanding', responsibleParty: null, evidenceRef: null },
      ],
    })
    const improved = advanceAssessment(outstandingPredecessor, 1, 'assessment-z2', {
      reason: 'sample clearance document signed',
      createdBy: 'staff-1',
      createdAt: '2026-11-29T03:00:00Z',
      items: [
        { requirementKey: 'sampleclear', applicability: 'applicable', state: 'satisfied', responsibleParty: null, evidenceRef: 'doc-2' },
      ],
    })
    expect(improved.ok).toBe(true)
    if (!improved.ok || !revoked.ok) {
      throw new Error('both advances must have succeeded for this control to mean anything')
    }

    const improvedConsequences = advanceConsequences(outstandingPredecessor, improved.record)
    const worsenedConsequences = advanceConsequences(satisfiedPredecessor, revoked.record)

    expect(improvedConsequences.cacheInvalidated).toBe(worsenedConsequences.cacheInvalidated)
    expect(improvedConsequences.requestsHold).toBe(worsenedConsequences.requestsHold)
    expect(improvedConsequences.direction).toBe('improved')
    expect(worsenedConsequences.direction).toBe('worsened')
    expect(improvedConsequences.direction).not.toBe(worsenedConsequences.direction)
  })
})

// ─── Task 3 — the execution gate, and proof the module is dark ───────────

describe('Task 3 — the execution gate reads the song\'s CURRENT assessment, never the submission snapshot', () => {
  const CURRENT = 'assessment-current'
  const SUPERSEDED = 'assessment-superseded'

  it('a request with an authority row naming a SUPERSEDED assessment may not execute, even though an authority row exists', () => {
    const verdict = mayExecute({
      requestId: 'req-1',
      currentAssessmentId: CURRENT,
      holds: [],
      decisions: [],
      decisionHoldCoverage: [],
      authority: [
        { id: 'auth-1', requestId: 'req-1', crateSongId: 'song-1', acceptedAssessmentId: SUPERSEDED, authorityKind: 'initial_acceptance', decisionId: null },
      ],
    })
    expect(verdict.mayExecute).toBe(false)
    if (!verdict.mayExecute) expect(verdict.reason).toBe('authority_not_current')
  })

  it('POSITIVE CONTROL: the same request with an authority row naming the CURRENT assessment may execute', () => {
    const verdict = mayExecute({
      requestId: 'req-1',
      currentAssessmentId: CURRENT,
      holds: [],
      decisions: [],
      decisionHoldCoverage: [],
      authority: [
        { id: 'auth-1', requestId: 'req-1', crateSongId: 'song-1', acceptedAssessmentId: CURRENT, authorityKind: 'initial_acceptance', decisionId: null },
      ],
    })
    expect(verdict.mayExecute).toBe(true)
  })
})

describe('Task 3 — an undecided hold blocks execution regardless of authority', () => {
  const CURRENT = 'assessment-current'

  it('a request with an undecided hold may not execute, even when authority names the current assessment', () => {
    const verdict = mayExecute({
      requestId: 'req-2',
      currentAssessmentId: CURRENT,
      holds: [
        { id: 'hold-1', requestId: 'req-2', crateSongId: 'song-1', triggeringAssessmentId: CURRENT },
      ],
      decisions: [],
      decisionHoldCoverage: [],
      authority: [
        { id: 'auth-2', requestId: 'req-2', crateSongId: 'song-1', acceptedAssessmentId: CURRENT, authorityKind: 'initial_acceptance', decisionId: null },
      ],
    })
    expect(verdict.mayExecute).toBe(false)
    if (!verdict.mayExecute) expect(verdict.reason).toBe('undecided_hold')
  })

  it('POSITIVE CONTROL: once that hold is covered by a decision, and authority names the current assessment, the request may execute', () => {
    const verdict = mayExecute({
      requestId: 'req-2',
      currentAssessmentId: CURRENT,
      holds: [
        { id: 'hold-1', requestId: 'req-2', crateSongId: 'song-1', triggeringAssessmentId: CURRENT },
      ],
      decisions: [
        { id: 'decision-1', requestId: 'req-2' },
      ],
      decisionHoldCoverage: [
        { decisionId: 'decision-1', holdId: 'hold-1' },
      ],
      authority: [
        { id: 'auth-3', requestId: 'req-2', crateSongId: 'song-1', acceptedAssessmentId: CURRENT, authorityKind: 'hold_decision', decisionId: 'decision-1' },
      ],
    })
    expect(verdict.mayExecute).toBe(true)
  })

  it('accepts authority_kind \'initial_acceptance\' with no decision as sufficient for a request whose clearance never changed (248:716-722)', () => {
    const verdict = mayExecute({
      requestId: 'req-3',
      currentAssessmentId: CURRENT,
      holds: [],
      decisions: [],
      decisionHoldCoverage: [],
      authority: [
        { id: 'auth-4', requestId: 'req-3', crateSongId: 'song-1', acceptedAssessmentId: CURRENT, authorityKind: 'initial_acceptance', decisionId: null },
      ],
    })
    expect(verdict.mayExecute).toBe(true)
  })
})

describe('Task 3 — the module\'s import specifiers are a subset of a declared pure allowlist', () => {
  const MODULE_PATH = path.join(process.cwd(), 'lib', 'sync-library', 'clearance-assessment.ts')
  // The ONLY module clearance-assessment.ts is permitted to import from.
  // hireCreditsOf (lib/vault/hire-credits.ts) has no imports of its own and
  // performs no I/O — it is the one shared, pure definition of "who was
  // hired on this song".
  const ALLOWED_SPECIFIERS = ['@/lib/vault/hire-credits']

  function importSpecifiers(source: string): string[] {
    return Array.from(source.matchAll(/from\s+['"]([^'"]+)['"]/g), m => m[1])
  }

  it('imports only from the declared pure allowlist', () => {
    const source = readFileSync(MODULE_PATH, 'utf8')
    const specifiers = importSpecifiers(source)
    expect(specifiers.length).toBeGreaterThan(0)
    for (const spec of specifiers) {
      expect(ALLOWED_SPECIFIERS).toContain(spec)
    }
  })

  it('POSITIVE CONTROL: the same checker, run over a synthetic source string containing a disallowed specifier, reports a violation — proving the checker is capable of failing', () => {
    const synthetic = [
      "import { createClient } from '@supabase/supabase-js'",
      "import { hireCreditsOf } from '@/lib/vault/hire-credits'",
      '',
    ].join('\n')
    const specifiers = importSpecifiers(synthetic)
    const violations = specifiers.filter(s => !ALLOWED_SPECIFIERS.includes(s))
    expect(violations).toEqual(['@supabase/supabase-js'])
  })
})

describe('Task 3 — both buyer-facing flags still read false', () => {
  it('CRATE_CAPTURE_ENABLED is false', () => {
    expect(CRATE_CAPTURE_ENABLED).toBe(false)
  })

  it('BYTE_TIED_QUALITY_REVIEW_ENABLED is false', () => {
    expect(BYTE_TIED_QUALITY_REVIEW_ENABLED).toBe(false)
  })
})

describe('Task 3 — no production module imports the authority yet (the dark proof)', () => {
  // AMENDMENT NOTE: this lock is EXPECTED to be amended by C3, the slice
  // that isolates track-clearance.ts's callers onto this authority. That is
  // the clean handoff signal named in 50.5C-PLAN.md. Do not grow the
  // permitted-importer list without naming the slice that adds the import —
  // today that list is empty on purpose.
  const ROOTS = ['app', 'components', 'lib']
  const MODULE_FILE = path.join('lib', 'sync-library', 'clearance-assessment.ts')
  const MODULE_SPECIFIER = '@/lib/sync-library/clearance-assessment'

  function walk(dir: string, out: string[] = []): string[] {
    for (const entry of readdirSync(dir)) {
      const full = path.join(dir, entry)
      if (statSync(full).isDirectory()) walk(full, out)
      else if (/\.(ts|tsx)$/.test(entry) && !/\.test\.(ts|tsx)$/.test(entry)) out.push(full)
    }
    return out
  }

  const files = ROOTS.flatMap(root => walk(path.join(process.cwd(), root))).map(f =>
    path.relative(process.cwd(), f)
  )

  it('walked a non-trivial tree, so a passing result means something', () => {
    expect(files.length).toBeGreaterThan(400)
  })

  it('has ZERO production importers of the new module', () => {
    const importers = files
      .filter(rel => rel !== MODULE_FILE)
      .filter(rel => readFileSync(path.join(process.cwd(), rel), 'utf8').includes(MODULE_SPECIFIER))
    expect(importers).toEqual([])
  })
})
