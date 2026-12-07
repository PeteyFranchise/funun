// ─── Phase 42 closeout fix — the null living-draft read ────────────────
// This file proves the exact snapshot-construction formula the executor
// landed at app/(artist)/vault/works/[workId]/page.tsx (the
// `authoritativeMissingWriters` line, immediately above the
// GuidingLineSnapshot literal): `writersMissingFromSheet` is computed from
// the sheet's real parties ONLY when `loadWorkSplits()` returned a
// non-null living-draft sheet; a null read (no sheet, or any status
// outside LIVING_DRAFT_STATUSES — 'pending_approval', 'approved',
// 'esign_pending', 'executed') passes `[]` straight through instead of
// comparing contributors against an invented empty party list.
//
// Page.tsx itself is not unit-tested in this codebase (no other page.tsx
// in the repo has a test file — it is Supabase/cookies/headers
// integration glue). This file instead exercises the two PURE modules
// page.tsx's fix actually calls — writersMissingFromSheet() (./splits)
// and resolveGuidingLine() (./guiding-line) — through the identical
// decision the page now makes, so the logic itself is proven directly
// rather than by inference from reading the page's source.

import { writersMissingFromSheet, type PartyIdentity, type WorkMember } from './splits'
import { resolveGuidingLine, type GuidingLineSnapshot } from './guiding-line'

const ben: WorkMember = { collaboratorId: 'collab-ben', name: 'Ben', hasContributed: true }

function baseSnapshot(overrides: Partial<GuidingLineSnapshot> = {}): GuidingLineSnapshot {
  return {
    versionCount: 1,
    blockCount: 1,
    members: [],
    writersMissingFromSheet: [],
    unresolvedAiEntries: 0,
    dismissedStepKeys: [],
    splitsNudgeFiredFor: [],
    splitReminderSetting: 'on',
    ...overrides,
  }
}

/**
 * Mirrors page.tsx's `authoritativeMissingWriters` line exactly: a sheet
 * is `WorkSplitsSheet | null` (loadWorkSplits()'s own return type); when
 * it is non-null, parties come from the sheet's own living-draft rows;
 * when it is null, there is no authoritative party list to compare
 * against, so the result is `[]`, never a computation against an
 * invented empty one.
 */
function resolveMissingWriters(
  sheet: { parties: PartyIdentity[] } | null,
  members: WorkMember[]
): PartyIdentity[] {
  if (!sheet) return []
  return writersMissingFromSheet(members, sheet.parties)
}

describe('the null living-draft read — missing-writer computation', () => {
  it('a LIVING DRAFT with a real, empty party list still reports a missing writer (the must-succeed arm)', () => {
    const livingDraftSheet = { parties: [] as PartyIdentity[] }
    const missing = resolveMissingWriters(livingDraftSheet, [ben])
    expect(missing).toHaveLength(1)
    expect(missing[0].name).toBe('Ben')

    const step = resolveGuidingLine(baseSnapshot({ writersMissingFromSheet: missing }))
    expect(step?.key).toBe('splits')
    expect(step?.headline).toContain('Ben')
  })

  it('a LIVING DRAFT that already carries the contributor reports nobody missing', () => {
    const livingDraftSheet = { parties: [{ collaboratorId: 'collab-ben', name: 'Ben' }] }
    const missing = resolveMissingWriters(livingDraftSheet, [ben])
    expect(missing).toHaveLength(0)
  })

  it('a NULL read (no sheet, or pending_approval/approved/esign_pending/executed) reports nobody missing', () => {
    const missing = resolveMissingWriters(null, [ben])
    expect(missing).toEqual([])
  })

  it('a null read produces NO splits nudge, even though the same contributor would trigger one on a living draft', () => {
    const nullReadSnapshot = baseSnapshot({ writersMissingFromSheet: resolveMissingWriters(null, [ben]) })
    const step = resolveGuidingLine(nullReadSnapshot)
    expect(step?.key).not.toBe('splits')
  })

  it('a null read never selects the splits step, so its contributorIdentity is never set — the fired-cadence write in WorkPage.tsx keys off exactly that field and is therefore never reached', () => {
    const nullReadSnapshot = baseSnapshot({
      writersMissingFromSheet: resolveMissingWriters(null, [ben]),
      // Even with an empty cadence/dismissal history, a null read must
      // not surface a splits step to fire cadence against.
      splitsNudgeFiredFor: [],
      dismissedStepKeys: [],
    })
    const step = resolveGuidingLine(nullReadSnapshot)
    expect(step === null || step.key !== 'splits').toBe(true)
    expect(step?.contributorIdentity).toBeUndefined()
  })
})
