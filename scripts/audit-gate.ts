#!/usr/bin/env node
// ─── Audit gate ──────────────────────────────────────────────────────────
// A blanket `npm audit --audit-level=high` step turns any unfixed advisory
// anywhere in the tree into a red CI `validate` job, which blocks every PR
// in the repository regardless of what it touches. That happened twice:
// first with `braces` (GHSA-vfj7-8cjw-p6xm), whose installed 3.0.3 was also
// the latest published version so there was no patched range to move to,
// and npm's only offered fix was a semver-major Tailwind 3.4 -> 4.3.3
// rewrite; then on 2026-12-22 with the `resend` -> `@react-email/render` ->
// `html-to-text` -> `htmlparser2` -> `domutils` chain, whose offered fix is
// a two-major-version bump on the live transactional-email path.
//
// NOTE, because the original version of this comment said the opposite and
// that mattered: it is NOT true that everything this gate flags is
// dev-only. `npm audit --omit=dev` is not a safe simplification here and
// must not be added (D-08). `mermaid` is a PRODUCTION dependency
// (`dependencies` in package.json), dynamically imported by
// `components/playbook/PlaybookDiagram.tsx:28`, and it was the sole path to
// the `es-toolkit` advisory cleared on 2026-12-22. Dev dependencies are
// audited on purpose as well: build and test dependencies execute in CI, so
// they carry real supply-chain and developer-machine risk. If the owner
// moves the risk bar, change THIS gate's threshold — never add a second
// `npm audit` authority alongside it.
//
// This script replaces the blanket `--audit-level=high` step with a
// dependency-free gate that applies the severity threshold itself (so no
// npm flag decides it — D-06) and carries a short list of dated, justified,
// self-expiring DEFERRALS. "Deferral" names what this is precisely: the
// entry's authority comes from a human-asserted reason AND an enforced
// expiry date — past that date it stops suppressing and the build goes red
// again on its own security merits. A time-bounded suspension on the
// record is a different claim than permanent permission would be. See
// `label-integrity-funun`.
//
// The one subtlety that makes a naive implementation look finished while
// leaving CI red: `npm audit --json`'s `via` array is MIXED. Exactly one of
// the 7 flagged packages (`braces`) carries the advisory object directly;
// the other six reach it only by following a `via` STRING back into another
// key of `vulnerabilities`, recursively, up to 5 hops
// (`eslint-config-next -> @next/eslint-plugin-next -> fast-glob ->
// micromatch -> braces -> GHSA-vfj7-8cjw-p6xm`). A gate that matches the
// GHSA against advisory objects only would suppress `braces` alone and
// still fail CI on the other six (F4). `resolveAdvisories` below walks that
// graph with a cycle guard. The 2026-12-22 `domutils` chain has the same
// shape: only the `domutils` key carries the two advisory objects, and
// `resend`, `@react-email/render`, `html-to-text` and `htmlparser2` all
// reach them through string `via` hops.
//
// That mixed graph is also why raw FAIL lines over-count. Two root
// advisories reached through five packages printed as ten independent
// lines, which reads like ten vulnerabilities and invites ten separate
// fixes for one upgrade. Output is grouped by root advisory below (D-09).
//
// A second subtlety: `npm audit --json` EXITS 1 whenever vulnerabilities
// exist, while still writing valid JSON to stdout (F6). Exit code alone
// cannot distinguish "found vulnerabilities" (normal) from "registry
// unreachable, no parseable output" (a real failure) — see D-05. This
// script treats only the latter as fatal.
//
// A deferral is only as good as its stated reason, and a reason nothing
// checks is the failure mode this repository keeps paying for. So the
// `domutils` entries below are paired with `verifyResendReachability()`,
// which is invoked from this script's `main()` — same npm script, therefore
// the same required CI job (`validate` in .github/workflows/quality.yml),
// which is what makes the deferral's own justification falsifiable rather
// than merely asserted. See scripts/resend-reachability-guard.ts.
//
// CLI:
//   npx tsx scripts/audit-gate.ts
//     Runs `npm audit --json`, evaluates it against AUDIT_DEFERRALS at
//     threshold "high", prints every unsuppressed advisory grouped by root
//     advisory / expired deferral / invalid or malformed deferral / stale
//     deferral / violated reachability premise, and exits 1 if there is
//     anything the build should fail on, else 0.

import { execFileSync } from 'node:child_process'

import { verifyResendReachability } from './resend-reachability-guard'

// ─── Types ────────────────────────────────────────────────────────────────

export type Severity = 'info' | 'low' | 'moderate' | 'high' | 'critical'

// Shape of `npm audit --json` (auditReportVersion: 2), trimmed to the
// fields this script reads (F3).
export type AuditAdvisory = {
  source: number
  name: string
  dependency: string
  title: string
  url: string
  severity: Severity
  range: string
}

export type AuditViaEntry = AuditAdvisory | string

export type AuditVulnerability = {
  name: string
  severity: Severity
  isDirect: boolean
  via: AuditViaEntry[]
  effects: string[]
  range: string
}

export type AuditReport = {
  auditReportVersion?: number
  vulnerabilities: Record<string, AuditVulnerability>
  metadata?: unknown
}

// A DEFERRAL (D-01): a dated, justified, self-expiring suspension of ONE
// advisory, recorded with a reason and an approver. Past `expires` it
// simply stops suppressing — the build goes red again by design (D-02).
export type AuditDeferral = {
  advisory: string // GHSA id, e.g. "GHSA-vfj7-8cjw-p6xm"
  package: string // the package the advisory originates in, e.g. "braces"
  reason: string
  approvedBy: string
  approvedOn: string // YYYY-MM-DD
  expires: string // YYYY-MM-DD
}

export type DeferralClassification = 'active' | 'expired' | 'invalid-date'

/** A structurally broken deferral, with what is wrong with it. */
export type DeferralDefect = {
  deferral: AuditDeferral
  problem: string
}

export type EvaluateResult = {
  failures: Array<{ package: string; advisory: AuditAdvisory }>
  staleDeferrals: AuditDeferral[]
  expiredDeferrals: AuditDeferral[]
  invalidDeferrals: AuditDeferral[]
  /**
   * Structural defects (duplicate ids, empty reason/approver, bad or
   * inconsistent dates) and package/dependency mismatches. Hard failures,
   * kept separate from `invalidDeferrals` so the existing `expires`-specific
   * reporting keeps its own wording.
   */
  malformedDeferrals: DeferralDefect[]
}

// ─── The committed deferrals ────────────────────────────────────────────

/**
 * Shared by both `domutils` entries, because they are the same finding
 * reached twice. Wording matters here and is quoted verbatim from the
 * 2026-12-22 ruling: it asserts UNREACHABILITY, not low severity, and every
 * clause of it is checked by `verifyResendReachability()`. An earlier draft
 * justified the deferral with "our templates, so the input is not
 * attacker-controlled" — that was false (pitch emails interpolate user- and
 * AI-authored bodies at app/api/tools/pitchplug/send/route.ts) and is why
 * the reason says what it says.
 */
const DOMUTILS_DEFERRAL_REASON =
  'Funūn sends email only through `lib/email/index.ts`, which constructs a raw `html`/optional ' +
  '`text` Resend payload from an allowlist and never forwards `react`. Production source has no ' +
  'other Resend or `@react-email` import. In the locked `resend@4.8.0` CJS and ESM ' +
  'implementations, `@react-email/render` is dynamically imported only for a truthy `react` ' +
  'payload, so current Funūn email requests do not execute the affected `domutils` parser paths. ' +
  'CI enforces the wrapper-only/no-React boundary and the reviewed Resend version. Temporary ' +
  'pending a provider-tested Resend 6 upgrade; do not renew without re-verifying those premises.'

// The list was EMPTY between 2026-11-28 and 2026-12-22, and that emptiness
// was the mechanism working rather than a gap. The zod deferral
// (GHSA-MRHX-C7XC-M3W5) was removed on 2026-11-28 when the upgrade actually
// landed, nearly a month before its 2026-12-21 expiry, and the gate itself
// flagged it: "matches nothing in the current audit report -- the advisory
// appears fixed. Remove this entry." That history is the standard the two
// entries below are held to.
//
// A dated entry here suspends a real advisory. It is not a note, and it is
// not free: it expires on purpose, and the correct response to an expiry is
// to re-evaluate the advisory, never to push the date out.
//
// ── RENEWAL CONDITIONS for the two domutils entries ──────────────────────
// Tracked as its own piece of work in
// `.planning/todos/pending/2027-01-19-resend-6-upgrade.md`; the ruling that
// authorized these entries is
// `.planning/reviews/CODEX-PROMPT-261222-audit-gate-resend-chain.md`.
//
// ALL of the following must be true before 2027-01-19, or the gate goes red
// on purpose:
//
//   1. resend upgraded to a non-vulnerable version (npm currently
//      recommends 6.51.0).
//   2. The `resend -> @react-email/render -> html-to-text -> htmlparser2 ->
//      domutils` chain no longer appears in `npm audit`.
//   3. Both deferrals below removed.
//   4. `npm run audit:gate` passing with NO deferral for either advisory.
//   5. Wrapper unit tests passing for HTML, optional text, `replyTo`,
//      sender override, suppression behaviour and idempotency-key
//      forwarding.
//   6. A real Resend test-domain delivery inspected for HTML / text / from
//      / reply-to behaviour.
//   7. At least one webhook delivery or webhook regression test confirming
//      the SDK upgrade did not disturb existing event handling.
//
// If that work is incomplete at expiry, the gate SHOULD go red. Renewal
// requires a fresh reachability review and an explicit owner decision —
// never a date-only edit. Note that `verifyResendReachability()` pins the
// reviewed version independently, so bumping resend without re-reviewing
// fails the gate from the other direction too.
export const AUDIT_DEFERRALS: readonly AuditDeferral[] = [
  {
    advisory: 'GHSA-42H4-GPJH-8XHF',
    package: 'domutils',
    reason: DOMUTILS_DEFERRAL_REASON,
    approvedBy: 'Pete Zora (repo owner)',
    approvedOn: '2026-12-22',
    expires: '2027-01-19',
  },
  {
    advisory: 'GHSA-67QX-9G9R-35QR',
    package: 'domutils',
    reason: DOMUTILS_DEFERRAL_REASON,
    approvedBy: 'Pete Zora (repo owner)',
    approvedOn: '2026-12-22',
    expires: '2027-01-19',
  },
]

// ─── Severity threshold (D-06 — applied in our code, not via npm's flag) ──

const SEVERITY_ORDER: readonly Severity[] = ['info', 'low', 'moderate', 'high', 'critical']

function severityAtLeast(severity: Severity, threshold: Severity): boolean {
  return SEVERITY_ORDER.indexOf(severity) >= SEVERITY_ORDER.indexOf(threshold)
}

// ─── Advisory resolution (F4 — the load-bearing recursion) ───────────────

/**
 * Returns the full set of advisory objects a package is vulnerable
 * through, walking string `via` entries recursively. Only `braces` carries
 * an advisory object directly (F4); every other package in the measured
 * graph reaches it by a string reference into another key of
 * `vulnerabilities`, up to 5 hops for `eslint-config-next`. A visited-set
 * cycle guard means a cyclic `via` graph terminates instead of recursing
 * forever.
 */
export function resolveAdvisories(
  report: AuditReport,
  pkgName: string,
  visited: Set<string> = new Set(),
): AuditAdvisory[] {
  if (visited.has(pkgName)) return []
  visited.add(pkgName)

  const vuln = report.vulnerabilities[pkgName]
  if (!vuln) return []

  const advisories: AuditAdvisory[] = []
  for (const entry of vuln.via) {
    if (typeof entry === 'string') {
      advisories.push(...resolveAdvisories(report, entry, visited))
    } else {
      advisories.push(entry)
    }
  }
  return advisories
}

/**
 * Reads the GHSA id off the end of an advisory's `url` (F5 — there is no
 * dedicated `ghsa` field in the npm audit JSON, only `url` and the numeric
 * `source`). Falls back to `npm:<source>` when the URL carries no GHSA
 * (defensive — not observed in this repo's audit, but the field is
 * unstructured and should not throw on an unexpected shape).
 */
export function advisoryId(advisory: AuditAdvisory): string {
  const match = advisory.url.match(/GHSA-[a-z0-9]+-[a-z0-9]+-[a-z0-9]+/i)
  if (match) return match[0].toUpperCase()
  return `npm:${advisory.source}`
}

// ─── Deferral classification (D-02 / D-03 / D-04) ─────────────────────────

/**
 * Classifies a single deferral against `now`. `expires` is parsed strictly
 * as YYYY-MM-DD and treated as active through the end of that day in UTC.
 * Anything that fails to parse is its own `invalid-date` state -- it never
 * silently counts as active (D-04). `now` is an explicit parameter so this
 * stays a pure function; never read the clock inside it.
 */
export function classifyDeferral(entry: AuditDeferral, now: Date): DeferralClassification {
  const expiresDay = parseCalendarDate(entry.expires)
  if (!expiresDay) return 'invalid-date'

  const expiresEndOfDay = new Date(expiresDay.getTime() + END_OF_DAY_OFFSET_MS)
  return now.getTime() <= expiresEndOfDay.getTime() ? 'active' : 'expired'
}

const END_OF_DAY_OFFSET_MS = 24 * 60 * 60 * 1000 - 1

/**
 * Parses YYYY-MM-DD as a REAL calendar date at UTC midnight, or returns null
 * (D-10). The shape check alone is not enough, and this is not theoretical:
 * `new Date('2027-02-31T23:59:59.999Z')` does not throw and is not NaN — it
 * silently normalizes to 2027-03-03, so the previous implementation would
 * have classified an impossible `expires` as `active` and handed the
 * deferral two extra days of suppression. Month overflow (`2027-13-01`) does
 * yield NaN; day overflow does not. Round-tripping the parsed components
 * catches both without caring which is which.
 */
export function parseCalendarDate(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!match) return null

  const [, year, month, day] = match
  const parsed = new Date(`${value}T00:00:00.000Z`)
  if (Number.isNaN(parsed.getTime())) return null

  const roundTripped =
    parsed.getUTCFullYear() === Number(year) &&
    parsed.getUTCMonth() + 1 === Number(month) &&
    parsed.getUTCDate() === Number(day)

  return roundTripped ? parsed : null
}

// ─── Deferral well-formedness (D-10 — enforced in the evaluator) ─────────

/**
 * Structural defects in the deferral list itself, independent of any audit
 * report. These used to be checked only by the committed-array Jest test in
 * `audit-gate.test.ts`, which is the wrong place for them: that test can be
 * skipped, retargeted by a bracketed path that silently matches zero tests,
 * or simply not run by someone invoking `npm run audit:gate` directly. A
 * malformed deferral must fail the GATE, because the gate is the thing whose
 * output is trusted. The Jest test stays as a second opinion.
 *
 * Every defect here is a HARD failure, never a warning: a deferral that
 * cannot be read is a suppression nobody authorized.
 */
export function validateDeferralSet(deferrals: readonly AuditDeferral[]): DeferralDefect[] {
  const defects: DeferralDefect[] = []
  const seenAdvisoryIds = new Map<string, number>()

  deferrals.forEach((deferral, index) => {
    const id = deferral.advisory.toUpperCase()

    // D-10a: duplicate advisory ids. `activeByAdvisoryId` is a Map keyed on
    // the id, so a second entry for the same advisory silently overwrote the
    // first -- two different reasons, approvers and expiry dates collapsing
    // into whichever happened to be last. Reject rather than pick a winner.
    const firstIndex = seenAdvisoryIds.get(id)
    if (firstIndex !== undefined) {
      defects.push({
        deferral,
        problem:
          `duplicate advisory id -- ${deferral.advisory} is already deferred by entry ` +
          `${firstIndex + 1}. Two entries for one advisory means one of them (with its own ` +
          'reason, approver and expiry) is silently ignored. Keep exactly one.',
      })
    } else {
      seenAdvisoryIds.set(id, index)
    }

    // D-10b: a reason or approver that says nothing. The entry's whole
    // authority is the human assertion; an empty one is permission with no
    // author.
    if (deferral.reason.trim().length === 0) {
      defects.push({
        deferral,
        problem: 'empty reason -- a deferral with no stated justification authorizes nothing.',
      })
    }
    if (deferral.approvedBy.trim().length === 0) {
      defects.push({
        deferral,
        problem: 'empty approvedBy -- a deferral with no named approver authorizes nothing.',
      })
    }

    // D-10c: `approvedOn` was previously never validated at all -- only
    // `expires` was. An unparseable approval date makes the audit trail
    // unreadable, and `approvedOn` after `expires` describes a window that
    // never existed.
    const approvedOn = parseCalendarDate(deferral.approvedOn)
    const expires = parseCalendarDate(deferral.expires)
    if (!approvedOn) {
      defects.push({
        deferral,
        problem:
          `approvedOn ("${deferral.approvedOn}") is not a real calendar date in YYYY-MM-DD ` +
          'form.',
      })
    }
    if (approvedOn && expires && approvedOn.getTime() > expires.getTime()) {
      defects.push({
        deferral,
        problem:
          `approvedOn (${deferral.approvedOn}) is after expires (${deferral.expires}) -- that ` +
          'describes a suspension window that never opened.',
      })
    }
  })

  return defects
}

// ─── Evaluation (D-07 — suppression requires ALL advisories covered) ─────

/**
 * Evaluates a report against a set of deferrals at a severity threshold.
 * Collects ALL failures / stale / expired / invalid deferrals before
 * returning -- never short-circuits (F8 house style), so one run reports
 * everything wrong rather than one thing at a time.
 */
export function evaluate(params: {
  report: AuditReport
  deferrals: readonly AuditDeferral[]
  threshold: Severity
  now: Date
}): EvaluateResult {
  const { report, deferrals, threshold, now } = params

  if (!report || typeof report.vulnerabilities !== 'object' || report.vulnerabilities === null) {
    throw new Error(
      'audit-gate: report has no `vulnerabilities` key -- cannot evaluate. This usually means ' +
        '`npm audit --json` returned unparseable or unexpected output (registry unreachable, ' +
        'npm version mismatch, etc). Treat this as a hard failure, not a pass (D-05).',
    )
  }

  const activeByAdvisoryId = new Map<string, AuditDeferral>()
  const expiredDeferrals: AuditDeferral[] = []
  const invalidDeferrals: AuditDeferral[] = []
  for (const deferral of deferrals) {
    const classification = classifyDeferral(deferral, now)
    if (classification === 'active') {
      activeByAdvisoryId.set(deferral.advisory.toUpperCase(), deferral)
    } else if (classification === 'expired') {
      expiredDeferrals.push(deferral)
    } else {
      invalidDeferrals.push(deferral)
    }
  }

  const malformedDeferrals: DeferralDefect[] = validateDeferralSet(deferrals)

  // D-10d: `package` must name the package the advisory actually originates
  // in. Suppression was keyed on the GHSA alone, which made `package` purely
  // documentary -- a field whose name claims to identify the suspended
  // dependency while nothing checked that it did. That is the named failure
  // class in `label-integrity-funun`, and this repository has shipped it to
  // production twice. An entry reading `package: 'lodash'` against a
  // `domutils` advisory would have suppressed it just the same, and the
  // reviewer reading the list would have been misinformed by the gate's own
  // record. Mismatches are reported AND withheld from suppression below.
  const mismatchedAdvisoryIds = new Set<string>()
  for (const [id, deferral] of activeByAdvisoryId) {
    for (const pkgName of Object.keys(report.vulnerabilities)) {
      for (const advisory of resolveAdvisories(report, pkgName)) {
        if (advisoryId(advisory) !== id) continue
        if (advisory.dependency === deferral.package) continue
        if (mismatchedAdvisoryIds.has(id)) continue
        mismatchedAdvisoryIds.add(id)
        malformedDeferrals.push({
          deferral,
          problem:
            `package mismatch -- the entry claims package "${deferral.package}", but ` +
            `${deferral.advisory} originates in "${advisory.dependency}". Fix the entry rather ` +
            'than relying on the advisory id alone; the suppression is withheld until it names ' +
            'the right dependency.',
        })
      }
    }
  }
  for (const id of mismatchedAdvisoryIds) {
    activeByAdvisoryId.delete(id)
  }

  const matchedAdvisoryIds = new Set<string>()
  const failures: EvaluateResult['failures'] = []

  for (const pkgName of Object.keys(report.vulnerabilities)) {
    const vuln = report.vulnerabilities[pkgName]
    if (!severityAtLeast(vuln.severity, threshold)) continue

    const resolved = resolveAdvisories(report, pkgName)
    const atOrAboveThreshold = resolved.filter((a) => severityAtLeast(a.severity, threshold))
    if (atOrAboveThreshold.length === 0) continue

    for (const advisory of atOrAboveThreshold) {
      matchedAdvisoryIds.add(advisoryId(advisory))
    }

    // D-07: suppressed only when EVERY advisory this package resolves to
    // (at/above threshold) is covered by an active deferral -- not any one
    // of them. A package with a second, undeferred advisory still fails.
    const allCovered = atOrAboveThreshold.every((advisory) =>
      activeByAdvisoryId.has(advisoryId(advisory)),
    )

    if (!allCovered) {
      for (const advisory of atOrAboveThreshold) {
        if (!activeByAdvisoryId.has(advisoryId(advisory))) {
          failures.push({ package: pkgName, advisory })
        }
      }
    }
  }

  // Stale: an active or expired deferral whose advisory id never appeared
  // anywhere in the report. Fixed, not a bookkeeping error (D-03) -- warn,
  // do not fail.
  const staleDeferrals: AuditDeferral[] = []
  for (const deferral of deferrals) {
    const classification = classifyDeferral(deferral, now)
    if (classification === 'invalid-date') continue // already counted as invalid
    if (!matchedAdvisoryIds.has(deferral.advisory.toUpperCase())) {
      staleDeferrals.push(deferral)
    }
  }

  return { failures, staleDeferrals, expiredDeferrals, invalidDeferrals, malformedDeferrals }
}

// ─── Output grouping (D-09) ────────────────────────────────────────────────

export type GroupedFailure = {
  advisoryId: string
  advisory: AuditAdvisory
  /** Every package in the report that reaches this advisory, sorted. */
  packages: string[]
}

/**
 * Collapses per-package failure lines into one entry per ROOT advisory.
 * Ten FAIL lines for the `domutils` chain were two findings with one fix
 * between them; printed flat they read as ten independent vulnerabilities
 * and invite ten separate investigations. Grouping is presentation only --
 * it never changes whether the gate fails.
 */
export function groupFailuresByAdvisory(
  failures: EvaluateResult['failures'],
): GroupedFailure[] {
  const groups = new Map<string, GroupedFailure>()
  for (const failure of failures) {
    const id = advisoryId(failure.advisory)
    const existing = groups.get(id)
    if (existing) {
      if (!existing.packages.includes(failure.package)) existing.packages.push(failure.package)
    } else {
      groups.set(id, { advisoryId: id, advisory: failure.advisory, packages: [failure.package] })
    }
  }
  return [...groups.values()]
    .map((group) => ({ ...group, packages: group.packages.sort() }))
    .sort((a, b) => a.advisoryId.localeCompare(b.advisoryId))
}

// ─── CLI ───────────────────────────────────────────────────────────────────

/**
 * Shells out to `npm audit --json` with NO `--audit-level` flag (D-06 --
 * the threshold is applied in `evaluate`, not by npm). npm exits 1
 * whenever vulnerabilities exist while still writing valid JSON to stdout
 * (F6), so a nonzero exit is NOT itself an error -- only output that fails
 * to parse as a report with a `vulnerabilities` key is (D-05).
 */
export function runNpmAudit(): AuditReport {
  let stdout: string
  try {
    stdout = execFileSync('npm', ['audit', '--json'], { encoding: 'utf8' })
  } catch (err) {
    const maybeStdout = (err as { stdout?: string | Buffer }).stdout
    if (maybeStdout === undefined) {
      throw new Error(
        `audit-gate: \`npm audit --json\` failed to run and produced no stdout: ${String(err)}`,
      )
    }
    stdout = typeof maybeStdout === 'string' ? maybeStdout : maybeStdout.toString('utf8')
  }

  let parsed: unknown
  try {
    parsed = JSON.parse(stdout)
  } catch (parseErr) {
    throw new Error(
      `audit-gate: \`npm audit --json\` output could not be parsed as JSON -- treating as a ` +
        `hard failure rather than printing green (D-05). Parse error: ${String(parseErr)}`,
    )
  }

  const report = parsed as AuditReport
  if (!report || typeof report.vulnerabilities !== 'object' || report.vulnerabilities === null) {
    throw new Error(
      'audit-gate: `npm audit --json` output parsed but has no `vulnerabilities` key -- ' +
        'treating as a hard failure rather than printing green (D-05).',
    )
  }

  return report
}

function main(): void {
  const report = runNpmAudit()
  const result = evaluate({ report, deferrals: AUDIT_DEFERRALS, threshold: 'high', now: new Date() })

  // Grouped by root advisory (D-09), with the affected packages named on a
  // continuation line -- the package list is the useful detail, but it is
  // one finding, not N.
  for (const group of groupFailuresByAdvisory(result.failures)) {
    // eslint-disable-next-line no-console
    console.error(
      `FAIL: ${group.advisoryId} (${group.advisory.severity}) in ` +
        `${group.advisory.dependency} -- ${group.advisory.url}`,
    )
    // eslint-disable-next-line no-console
    console.error(
      `      reached through ${group.packages.length} package path(s): ` +
        group.packages.join(', '),
    )
  }

  for (const expired of result.expiredDeferrals) {
    // eslint-disable-next-line no-console
    console.error(
      `FAIL: deferral for ${expired.advisory} (package ${expired.package}) expired on ` +
        `${expired.expires} -- it no longer suppresses. Re-evaluate the advisory; do not ` +
        'just push the date out.',
    )
  }

  for (const invalid of result.invalidDeferrals) {
    // eslint-disable-next-line no-console
    console.error(
      `FAIL: deferral for ${invalid.advisory} has an unparseable expires date ` +
        `("${invalid.expires}") -- it suppresses nothing.`,
    )
  }

  for (const malformed of result.malformedDeferrals) {
    // eslint-disable-next-line no-console
    console.error(
      `FAIL: deferral for ${malformed.deferral.advisory} is malformed -- ${malformed.problem}`,
    )
  }

  for (const stale of result.staleDeferrals) {
    // eslint-disable-next-line no-console
    console.warn(
      `WARN: deferral for ${stale.advisory} (package ${stale.package}) matches nothing in ` +
        'the current audit report -- the advisory appears fixed. Remove this entry.',
    )
  }

  // The reachability premises the domutils deferrals rest on, checked in
  // this same script so they run in the same required CI job as the gate
  // itself (quality.yml's `validate`). Unconditional on purpose -- see the
  // guard's own header.
  const reachability = verifyResendReachability()
  for (const violation of reachability.violations) {
    // eslint-disable-next-line no-console
    console.error(
      `FAIL: resend reachability premise ${violation.premise} (${violation.name}) -- ` +
        violation.detail,
    )
  }

  const hardFailure =
    result.failures.length > 0 ||
    result.expiredDeferrals.length > 0 ||
    result.invalidDeferrals.length > 0 ||
    result.malformedDeferrals.length > 0 ||
    reachability.violations.length > 0

  if (hardFailure) {
    process.exit(1)
  }

  const activeDeferrals = AUDIT_DEFERRALS.filter((d) => classifyDeferral(d, new Date()) === 'active')
  if (activeDeferrals.length > 0) {
    const earliestExpiry = activeDeferrals
      .map((d) => d.expires)
      .sort()[0]
    // eslint-disable-next-line no-console
    console.log(
      `audit-gate: clean -- ${activeDeferrals.length} active deferral(s), earliest expiry ` +
        `${earliestExpiry}.`,
    )
    // Named individually, not just counted. A clean run that silently
    // swallows what it is suppressing is how a deferral becomes invisible
    // and then permanent; the point of this gate is that the suspension
    // stays on the record every time it is relied upon.
    for (const deferral of activeDeferrals) {
      // eslint-disable-next-line no-console
      console.log(
        `  DEFERRED: ${deferral.advisory} (${deferral.package}) until ${deferral.expires}, ` +
          `approved ${deferral.approvedOn} by ${deferral.approvedBy}`,
      )
    }
    // eslint-disable-next-line no-console
    console.log(
      `  Premises re-checked against ${reachability.filesScanned.length} production source ` +
        'file(s); see scripts/resend-reachability-guard.ts.',
    )
  } else {
    // eslint-disable-next-line no-console
    console.log('audit-gate: clean -- no active deferrals.')
  }
}

if (require.main === module) {
  main()
}
