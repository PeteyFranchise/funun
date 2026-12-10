// ─── Phase 42.1's decision-set gate ───────────────────────────────────────
// AMENDED banner, 42.1-05-PLAN.md, ruling:
// .planning/reviews/CODEX-RESPONSE-261208-contract-gaps-and-ids.md
// ("RULING 2 — keep the decision IDs; do not mint mirrors"):
//
// No 42.1 requirement IDs are minted. D-2..D-11 are the obligation set;
// D-1 is roadmap framing and non-executable. "Traceability comes from a
// stable obligation, an implementation mapping, and evidence — not from
// assigning two numbers to the same sentence."
//
// This module reads the PLAN files themselves (the only artifact that
// actually carries a `requirements:` frontmatter array, a task body, and
// an output destination) rather than trusting a remembered list — the
// same "verify against source, not memory" standing rule this repository
// already applies to everything else.

import { readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'

export const EXPECTED_DECISION_IDS = ['D-2', 'D-3', 'D-4', 'D-5', 'D-6', 'D-7', 'D-8', 'D-9', 'D-10', 'D-11'] as const
export const NON_EXECUTABLE_DECISION_ID = 'D-1'

export type PlanDecisionRecord = {
  planFile: string
  requirementIds: string[]
  /** D-IDs from the frontmatter array that also appear somewhere in the
   *  plan's task bodies (a real task citation, not just a frontmatter
   *  listing). */
  taskCitedIds: string[]
  /** The SUMMARY.md path this plan's own `<output>` section names as its
   *  evidence destination. */
  evidenceDestination: string | null
}

const REQUIREMENTS_LINE_RE = /^requirements:\s*\[([^\]]*)\]/m
const OUTPUT_SUMMARY_RE = /Create `([^`]+SUMMARY\.md)`/

function parseDecisionIds(frontmatterValue: string): string[] {
  return frontmatterValue
    .split(',')
    .map(s => s.trim())
    .filter(Boolean)
}

/** Reads one plan file and extracts its requirements frontmatter, which
 *  of those IDs are cited again in a task body (beyond the frontmatter
 *  list itself), and its declared SUMMARY.md evidence destination. */
export function readPlanDecisionRecord(planPath: string): PlanDecisionRecord {
  const content = readFileSync(planPath, 'utf8')
  const match = content.match(REQUIREMENTS_LINE_RE)
  const requirementIds = match ? parseDecisionIds(match[1]) : []

  // The frontmatter line itself is excluded from the citation search —
  // a task citation must appear in the BODY (after frontmatter closes),
  // never merely re-reading the same list that declared it.
  const frontmatterEnd = content.indexOf('\n---', content.indexOf('---') + 3)
  const body = frontmatterEnd === -1 ? content : content.slice(frontmatterEnd)
  const taskCitedIds = requirementIds.filter(id => {
    const re = new RegExp(`\\b${id.replace('-', '\\-')}\\b`)
    return re.test(body)
  })

  const outputMatch = content.match(OUTPUT_SUMMARY_RE)
  const evidenceDestination = outputMatch ? outputMatch[1] : null

  return { planFile: path.basename(planPath), requirementIds, taskCitedIds, evidenceDestination }
}

export function readAllPlanDecisionRecords(phaseDir: string): PlanDecisionRecord[] {
  const files = readdirSync(phaseDir)
    .filter(f => /^42\.1-\d+-PLAN\.md$/.test(f))
    .sort()
  if (files.length === 0) {
    throw new Error(`readAllPlanDecisionRecords: no plan files found under ${phaseDir} — refusing to report an empty decision set as real`)
  }
  return files.map(f => readPlanDecisionRecord(path.join(phaseDir, f)))
}

export type DecisionContractReport = {
  expected: readonly string[]
  actual: string[]
  missing: string[]
  unknownOrStale: string[]
  excludedNonExecutable: string
  excludedIsPresentAsRequirement: boolean
  idsWithoutTaskCitation: string[]
  idsWithoutEvidenceDestination: string[]
}

/**
 * Asserts: the expected set is EXACTLY D-2..D-11 across every plan's
 * `requirements` frontmatter · every one has a task citation · every one
 * has an evidence destination · no unknown or stale D-ID appears · D-1 is
 * explicitly excluded as non-executable (never appearing as a
 * requirement anywhere), not merely absent by coincidence.
 */
/** D-IDs sort numerically by their suffix (`D-9` before `D-10`), not
 *  lexicographically (which would read `D-10` before `D-2`). */
function sortDecisionIds(ids: readonly string[]): string[] {
  return [...ids].sort((a, b) => Number(a.replace('D-', '')) - Number(b.replace('D-', '')))
}

export function buildDecisionContractReport(records: readonly PlanDecisionRecord[]): DecisionContractReport {
  const actualSet = new Set<string>()
  // Citation and evidence are PHASE-LEVEL obligations (the ruling: "each
  // must appear in at least one plan's requirements frontmatter, map to
  // at least one executable task, and map to verification evidence") —
  // aggregated across every plan that mentions the ID, not required of
  // every single plan that happens to list it. A plan whose own
  // frontmatter lists an ID it never cites in its own body (found: this
  // wave's own 42.1-05-PLAN.md lists D-9 but cites it nowhere in its task
  // bodies — D-9 was already closed by waves 0/2/3) is a real finding,
  // reported in the summary, but does not by itself fail this gate: the
  // aggregate obligation is still satisfied elsewhere in the phase.
  const citedAnywhere = new Set<string>()
  const evidencedAnywhere = new Set<string>()
  let excludedIsPresentAsRequirement = false

  for (const record of records) {
    for (const id of record.requirementIds) {
      actualSet.add(id)
      if (id === NON_EXECUTABLE_DECISION_ID) excludedIsPresentAsRequirement = true
    }
    for (const id of record.taskCitedIds) citedAnywhere.add(id)
    if (record.evidenceDestination) {
      for (const id of record.requirementIds) evidencedAnywhere.add(id)
    }
  }

  const actual = sortDecisionIds([...actualSet])
  const expectedSet = new Set<string>(EXPECTED_DECISION_IDS)
  const missing = EXPECTED_DECISION_IDS.filter(id => !actualSet.has(id))
  const unknownOrStale = actual.filter(id => !expectedSet.has(id) && id !== NON_EXECUTABLE_DECISION_ID)
  const idsWithoutTaskCitation = sortDecisionIds([...actualSet].filter(id => !citedAnywhere.has(id)))
  const idsWithoutEvidenceDestination = sortDecisionIds([...actualSet].filter(id => !evidencedAnywhere.has(id)))

  return {
    expected: EXPECTED_DECISION_IDS,
    actual,
    missing,
    unknownOrStale,
    excludedNonExecutable: NON_EXECUTABLE_DECISION_ID,
    excludedIsPresentAsRequirement,
    idsWithoutTaskCitation,
    idsWithoutEvidenceDestination,
  }
}

/**
 * Passes only when: the actual set equals EXPECTED_DECISION_IDS exactly
 * (no missing, no unknown/stale) · D-1 never appears as a requirement
 * anywhere · every D-ID has at least one task citation · every D-ID has
 * an evidence destination.
 */
export function decisionContractPassed(report: DecisionContractReport): boolean {
  return (
    report.missing.length === 0 &&
    report.unknownOrStale.length === 0 &&
    !report.excludedIsPresentAsRequirement &&
    report.idsWithoutTaskCitation.length === 0 &&
    report.idsWithoutEvidenceDestination.length === 0
  )
}
