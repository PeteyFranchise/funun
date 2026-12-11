// The decision-set gate — 42.1-05-PLAN.md's AMENDED banner, ruling:
// .planning/reviews/CODEX-RESPONSE-261208-contract-gaps-and-ids.md
// ("RULING 2 — keep the decision IDs; do not mint mirrors").
//
// Asserts: the expected decision set is EXACTLY D-2..D-11 · every one
// appears in a plan's `requirements` frontmatter · every one has at
// least one task citation · every one has an evidence destination · no
// unknown or stale D-ID appears · D-1 is explicitly EXCLUDED as
// non-executable, not merely absent · removing one D-ID from a fixture
// makes the gate FAIL (the must-fail arm — "a coverage check that has
// only ever returned complete is the fifth structurally-green control").

import path from 'node:path'
import {
  EXPECTED_DECISION_IDS,
  NON_EXECUTABLE_DECISION_ID,
  readAllPlanDecisionRecords,
  buildDecisionContractReport,
  decisionContractPassed,
  type PlanDecisionRecord,
} from '@/lib/tailwind-guard/decision-contract'

const PHASE_DIR = path.resolve(
  __dirname,
  '../.planning/phases/42.1-the-app-wide-d9-palette-port-and-the-token-architecture-it-n'
)

describe('the real plan set', () => {
  let records: PlanDecisionRecord[]

  beforeAll(() => {
    records = readAllPlanDecisionRecords(PHASE_DIR)
  })

  it('found every plan file (non-vacuity)', () => {
    expect(records.length).toBeGreaterThanOrEqual(7)
  })

  it('MUST SUCCEED: the expected decision set is EXACTLY D-2 through D-11', () => {
    const report = buildDecisionContractReport(records)
    expect(report.actual).toEqual([...EXPECTED_DECISION_IDS])
    expect(report.missing).toEqual([])
    expect(report.unknownOrStale).toEqual([])
  })

  it('MUST SUCCEED: D-1 is explicitly excluded as non-executable — never appears as a requirement in any plan', () => {
    const report = buildDecisionContractReport(records)
    expect(report.excludedNonExecutable).toBe(NON_EXECUTABLE_DECISION_ID)
    expect(report.excludedIsPresentAsRequirement).toBe(false)
    for (const record of records) {
      expect(record.requirementIds).not.toContain(NON_EXECUTABLE_DECISION_ID)
    }
  })

  it('MUST SUCCEED: every D-ID has at least one task citation (appears in a task body, not only the frontmatter list)', () => {
    const report = buildDecisionContractReport(records)
    expect(report.idsWithoutTaskCitation).toEqual([])
  })

  it('MUST SUCCEED: every D-ID has an evidence destination (its owning plan names a SUMMARY.md output)', () => {
    const report = buildDecisionContractReport(records)
    expect(report.idsWithoutEvidenceDestination).toEqual([])
    for (const record of records) {
      if (record.requirementIds.length > 0) {
        expect(record.evidenceDestination).toMatch(/SUMMARY\.md$/)
      }
    }
  })

  it('MUST SUCCEED: the full gate passes over the real plan set', () => {
    const report = buildDecisionContractReport(records)
    expect(decisionContractPassed(report)).toBe(true)
  })
})

describe('the gate can fail (must-fail arms, proved on fixtures)', () => {
  const REAL: PlanDecisionRecord[] = EXPECTED_DECISION_IDS.map(id => ({
    planFile: `fixture-${id}.md`,
    requirementIds: [id],
    taskCitedIds: [id],
    evidenceDestination: `fixture-${id}-SUMMARY.md`,
  }))

  it('a passing fixture set is a real must-succeed control (confirms the fixture itself is not pre-broken)', () => {
    const report = buildDecisionContractReport(REAL)
    expect(decisionContractPassed(report)).toBe(true)
  })

  it('MUST FAIL: removing one D-ID from the fixture set makes the gate fail with a named missing ID', () => {
    const withoutOne = REAL.filter(r => r.requirementIds[0] !== 'D-7')
    const report = buildDecisionContractReport(withoutOne)
    expect(decisionContractPassed(report)).toBe(false)
    expect(report.missing).toEqual(['D-7'])
  })

  it('MUST FAIL: an unknown/stale D-ID (not in D-2..D-11, and not D-1) fails the gate', () => {
    const withStale: PlanDecisionRecord[] = [
      ...REAL,
      { planFile: 'fixture-stale.md', requirementIds: ['D-99'], taskCitedIds: ['D-99'], evidenceDestination: 'x-SUMMARY.md' },
    ]
    const report = buildDecisionContractReport(withStale)
    expect(decisionContractPassed(report)).toBe(false)
    expect(report.unknownOrStale).toEqual(['D-99'])
  })

  it('MUST FAIL: D-1 appearing as a requirement anywhere fails the gate, even though D-1 is otherwise just absent from the expected set', () => {
    const withD1: PlanDecisionRecord[] = [
      ...REAL,
      { planFile: 'fixture-d1.md', requirementIds: ['D-1'], taskCitedIds: ['D-1'], evidenceDestination: 'x-SUMMARY.md' },
    ]
    const report = buildDecisionContractReport(withD1)
    expect(decisionContractPassed(report)).toBe(false)
    expect(report.excludedIsPresentAsRequirement).toBe(true)
  })

  it('MUST FAIL: a D-ID with no task citation (frontmatter-only) fails the gate', () => {
    const noCitation: PlanDecisionRecord[] = REAL.map(r =>
      r.requirementIds[0] === 'D-4' ? { ...r, taskCitedIds: [] } : r
    )
    const report = buildDecisionContractReport(noCitation)
    expect(decisionContractPassed(report)).toBe(false)
    expect(report.idsWithoutTaskCitation).toEqual(['D-4'])
  })

  it('MUST FAIL: a D-ID with no evidence destination fails the gate', () => {
    const noEvidence: PlanDecisionRecord[] = REAL.map(r =>
      r.requirementIds[0] === 'D-9' ? { ...r, evidenceDestination: null } : r
    )
    const report = buildDecisionContractReport(noEvidence)
    expect(decisionContractPassed(report)).toBe(false)
    expect(report.idsWithoutEvidenceDestination).toEqual(['D-9'])
  })

  it('MUST FAIL: an empty plan set refuses rather than reporting a vacuous pass', () => {
    const report = buildDecisionContractReport([])
    expect(decisionContractPassed(report)).toBe(false)
    expect(report.missing).toEqual([...EXPECTED_DECISION_IDS])
  })
})
