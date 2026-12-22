// ─── Audit gate tests ──────────────────────────────────────────────────────
// Quick task 261003-adt. Pure fixture tests, no network and no dependence on
// the real clock -- `now` is passed explicitly in every case so nothing here
// starts failing on 2026-11-03 for the wrong reason. No jsdom exists in this
// repo (jest.config.js is testEnvironment: 'node'); nothing here touches the
// DOM.

import { existsSync, readFileSync } from 'node:fs'
import {
  AUDIT_DEFERRALS,
  advisoryId,
  classifyDeferral,
  evaluate,
  groupFailuresByAdvisory,
  parseCalendarDate,
  resolveAdvisories,
  validateDeferralSet,
  type AuditAdvisory,
  type AuditDeferral,
  type AuditReport,
} from './audit-gate'

// ─── Fixture: the exact 7-entry graph measured against this repo's real
// `npm audit --json` output (F4) -- trimmed to the fields the gate reads,
// but shape-faithful. Kept inline (not snapshotted from a live run, which
// changes under us) so a reader can see the graph directly.

const BRACES_ADVISORY: AuditAdvisory = {
  source: 1240992,
  name: 'braces',
  dependency: 'braces',
  title: 'braces vulnerable to stack-exhaustion denial of service through deeply nested patterns',
  url: 'https://github.com/advisories/GHSA-vfj7-8cjw-p6xm',
  severity: 'high',
  range: '<=3.0.3',
}

function buildReport(): AuditReport {
  return {
    auditReportVersion: 2,
    vulnerabilities: {
      '@next/eslint-plugin-next': {
        name: '@next/eslint-plugin-next',
        severity: 'high',
        isDirect: false,
        via: ['fast-glob'],
        effects: ['eslint-config-next'],
        range: '*',
      },
      braces: {
        name: 'braces',
        severity: 'high',
        isDirect: false,
        via: [BRACES_ADVISORY],
        effects: ['chokidar', 'micromatch'],
        range: '*',
      },
      chokidar: {
        name: 'chokidar',
        severity: 'high',
        isDirect: false,
        via: ['braces'],
        effects: ['tailwindcss'],
        range: '*',
      },
      'eslint-config-next': {
        name: 'eslint-config-next',
        severity: 'high',
        isDirect: true,
        via: ['@next/eslint-plugin-next'],
        effects: [],
        range: '*',
      },
      'fast-glob': {
        name: 'fast-glob',
        severity: 'high',
        isDirect: false,
        via: ['micromatch'],
        effects: ['@next/eslint-plugin-next', 'tailwindcss'],
        range: '*',
      },
      micromatch: {
        name: 'micromatch',
        severity: 'high',
        isDirect: false,
        via: ['braces'],
        effects: ['fast-glob', 'tailwindcss'],
        range: '*',
      },
      tailwindcss: {
        name: 'tailwindcss',
        severity: 'high',
        isDirect: true,
        via: ['chokidar', 'fast-glob', 'micromatch'],
        effects: [],
        range: '*',
      },
    },
  }
}

const ACTIVE_DEFERRAL = {
  advisory: 'GHSA-vfj7-8cjw-p6xm',
  package: 'braces',
  reason: 'test fixture',
  approvedBy: 'test',
  approvedOn: '2026-10-03',
  expires: '2026-11-02',
}

const NOW_WITHIN_WINDOW = new Date('2026-10-15T00:00:00.000Z')
const NOW_AFTER_EXPIRY = new Date('2026-11-03T00:00:00.000Z')

describe('resolveAdvisories', () => {
  it('resolves eslint-config-next to the braces advisory through the 5-hop string chain', () => {
    const report = buildReport()
    const resolved = resolveAdvisories(report, 'eslint-config-next')
    expect(resolved).toHaveLength(1)
    expect(resolved[0].url).toBe(BRACES_ADVISORY.url)
  })

  it('resolves braces to its own advisory directly (0 hops)', () => {
    const report = buildReport()
    const resolved = resolveAdvisories(report, 'braces')
    expect(resolved).toEqual([BRACES_ADVISORY])
  })

  it('terminates on a cyclic via graph instead of exhausting the stack', () => {
    const report: AuditReport = {
      vulnerabilities: {
        a: { name: 'a', severity: 'high', isDirect: false, via: ['b'], effects: [], range: '*' },
        b: { name: 'b', severity: 'high', isDirect: false, via: ['a'], effects: [], range: '*' },
      },
    }
    expect(() => resolveAdvisories(report, 'a')).not.toThrow()
    expect(resolveAdvisories(report, 'a')).toEqual([])
  })
})

describe('advisoryId', () => {
  it('reads the GHSA off the end of the url, uppercased', () => {
    expect(advisoryId(BRACES_ADVISORY)).toBe('GHSA-VFJ7-8CJW-P6XM')
  })

  it('falls back to npm:<source> when the url carries no GHSA', () => {
    const noGhsa: AuditAdvisory = { ...BRACES_ADVISORY, url: 'https://example.com/nope' }
    expect(advisoryId(noGhsa)).toBe('npm:1240992')
  })
})

describe('classifyDeferral', () => {
  it('is active when now is before expires', () => {
    expect(classifyDeferral(ACTIVE_DEFERRAL, NOW_WITHIN_WINDOW)).toBe('active')
  })

  it('is expired when now is after expires', () => {
    expect(classifyDeferral(ACTIVE_DEFERRAL, NOW_AFTER_EXPIRY)).toBe('expired')
  })

  it('is invalid-date for an unparseable expires string', () => {
    expect(classifyDeferral({ ...ACTIVE_DEFERRAL, expires: 'soon' }, NOW_WITHIN_WINDOW)).toBe(
      'invalid-date',
    )
  })
})

describe('evaluate', () => {
  it('suppresses all 7 packages with one active deferral for the shared GHSA', () => {
    const result = evaluate({
      report: buildReport(),
      deferrals: [ACTIVE_DEFERRAL],
      threshold: 'high',
      now: NOW_WITHIN_WINDOW,
    })
    expect(result.failures).toHaveLength(0)
    expect(result.expiredDeferrals).toHaveLength(0)
    expect(result.invalidDeferrals).toHaveLength(0)
    expect(result.staleDeferrals).toHaveLength(0)
  })

  it('fails all 7 packages once the deferral has expired, and lists it as expired', () => {
    const result = evaluate({
      report: buildReport(),
      deferrals: [ACTIVE_DEFERRAL],
      threshold: 'high',
      now: NOW_AFTER_EXPIRY,
    })
    expect(result.failures).toHaveLength(7)
    expect(result.expiredDeferrals).toEqual([ACTIVE_DEFERRAL])
  })

  it('fails an at-or-above-threshold advisory with no deferral at all', () => {
    const result = evaluate({
      report: buildReport(),
      deferrals: [],
      threshold: 'high',
      now: NOW_WITHIN_WINDOW,
    })
    expect(result.failures.length).toBeGreaterThan(0)
  })

  it('still fails a package resolving to two advisories when only one is deferred (D-07)', () => {
    const secondAdvisory: AuditAdvisory = {
      source: 999999,
      name: 'braces',
      dependency: 'braces',
      title: 'a second, unrelated braces advisory',
      url: 'https://github.com/advisories/GHSA-aaaa-bbbb-cccc',
      severity: 'high',
      range: '*',
    }
    const report = buildReport()
    report.vulnerabilities.braces.via = [BRACES_ADVISORY, secondAdvisory]

    const result = evaluate({
      report,
      deferrals: [ACTIVE_DEFERRAL],
      threshold: 'high',
      now: NOW_WITHIN_WINDOW,
    })

    const bracesFailures = result.failures.filter((f) => f.package === 'braces')
    expect(bracesFailures).toHaveLength(1)
    expect(bracesFailures[0].advisory.url).toBe(secondAdvisory.url)
  })

  it('reports a deferral matching nothing in the report as stale, with zero failures', () => {
    const result = evaluate({
      report: buildReport(),
      deferrals: [{ ...ACTIVE_DEFERRAL, advisory: 'GHSA-zzzz-zzzz-zzzz', package: 'nonexistent' }],
      threshold: 'high',
      now: NOW_WITHIN_WINDOW,
    })
    expect(result.staleDeferrals).toHaveLength(1)
    // the real advisories are still unsuppressed since the stale deferral
    // doesn't cover them
    expect(result.failures.length).toBeGreaterThan(0)
  })

  it('reports an unparseable expires as invalid and suppresses nothing', () => {
    const result = evaluate({
      report: buildReport(),
      deferrals: [{ ...ACTIVE_DEFERRAL, expires: 'soon' }],
      threshold: 'high',
      now: NOW_WITHIN_WINDOW,
    })
    expect(result.invalidDeferrals).toHaveLength(1)
    expect(result.failures.length).toBeGreaterThan(0)
  })

  it('ignores a moderate-severity advisory at threshold high, but catches it at threshold moderate', () => {
    const report = buildReport()
    report.vulnerabilities.braces.severity = 'moderate'
    report.vulnerabilities.braces.via = [{ ...BRACES_ADVISORY, severity: 'moderate' }]

    const highResult = evaluate({ report, deferrals: [], threshold: 'high', now: NOW_WITHIN_WINDOW })
    expect(highResult.failures.some((f) => f.package === 'braces')).toBe(false)

    const moderateResult = evaluate({
      report,
      deferrals: [],
      threshold: 'moderate',
      now: NOW_WITHIN_WINDOW,
    })
    expect(moderateResult.failures.some((f) => f.package === 'braces')).toBe(true)
  })

  it('terminates on a cyclic via graph rather than exhausting the stack', () => {
    const report: AuditReport = {
      vulnerabilities: {
        a: { name: 'a', severity: 'high', isDirect: false, via: ['b'], effects: [], range: '*' },
        b: { name: 'b', severity: 'high', isDirect: false, via: ['a'], effects: [], range: '*' },
      },
    }
    expect(() =>
      evaluate({ report, deferrals: [], threshold: 'high', now: NOW_WITHIN_WINDOW }),
    ).not.toThrow()
  })

  it('throws when the report has no vulnerabilities key (D-05)', () => {
    const badReport = {} as AuditReport
    expect(() =>
      evaluate({ report: badReport, deferrals: [], threshold: 'high', now: NOW_WITHIN_WINDOW }),
    ).toThrow()
  })
})

describe('AUDIT_DEFERRALS (committed const guard)', () => {
  // The old assertion here required at least one entry, written when there was
  // one. That encodes the wrong invariant: an EMPTY list is the ideal state, and
  // on 2026-11-28 it became the real one when the zod upgrade landed and its
  // deferral was removed. A guard that fails when the last advisory is fixed
  // would pressure someone into keeping a suspension alive for the test's sake.
  it('is an array, and may legitimately be empty when nothing is deferred', () => {
    expect(Array.isArray(AUDIT_DEFERRALS)).toBe(true)
  })

  it('every entry has a parseable expires, a non-empty reason, and a non-empty approvedBy', () => {
    for (const entry of AUDIT_DEFERRALS) {
      expect(classifyDeferral(entry, new Date())).not.toBe('invalid-date')
      expect(entry.reason.trim().length).toBeGreaterThan(0)
      expect(entry.approvedBy.trim().length).toBeGreaterThan(0)
    }
  })
})

// ─── Hardening, 2026-12-22 ────────────────────────────────────────────────
// Seven changes made when the domutils deferrals were added. Each one is a
// way the gate could previously have printed something true-looking while
// suppressing more, or less, than the record claimed.

const DOMUTILS_ADVISORY: AuditAdvisory = {
  source: 1111111,
  name: 'domutils',
  dependency: 'domutils',
  title: 'domutils denial of service through removeSubsets()',
  url: 'https://github.com/advisories/GHSA-42h4-gpjh-8xhf',
  severity: 'high',
  range: '<=4.0.2',
}

/** The real 5-package / 1-advisory-object shape of the resend chain. */
function buildResendChainReport(): AuditReport {
  return {
    auditReportVersion: 2,
    vulnerabilities: {
      domutils: {
        name: 'domutils',
        severity: 'high',
        isDirect: false,
        via: [DOMUTILS_ADVISORY],
        effects: ['htmlparser2'],
        range: '<=4.0.2',
      },
      htmlparser2: {
        name: 'htmlparser2',
        severity: 'high',
        isDirect: false,
        via: ['domutils'],
        effects: ['html-to-text'],
        range: '*',
      },
      'html-to-text': {
        name: 'html-to-text',
        severity: 'high',
        isDirect: false,
        via: ['htmlparser2'],
        effects: ['@react-email/render'],
        range: '*',
      },
      '@react-email/render': {
        name: '@react-email/render',
        severity: 'high',
        isDirect: false,
        via: ['html-to-text'],
        effects: ['resend'],
        range: '*',
      },
      resend: {
        name: 'resend',
        severity: 'high',
        isDirect: true,
        via: ['@react-email/render'],
        effects: [],
        range: '*',
      },
    },
  }
}

const DOMUTILS_DEFERRAL: AuditDeferral = {
  advisory: 'GHSA-42H4-GPJH-8XHF',
  package: 'domutils',
  reason: 'test fixture',
  approvedBy: 'test',
  approvedOn: '2026-12-22',
  expires: '2027-01-19',
}

const NOW_IN_DEFERRAL_WINDOW = new Date('2026-12-23T00:00:00.000Z')

describe('hardening 1 -- duplicate advisory ids are rejected', () => {
  it('reports a duplicate rather than silently keeping the last entry', () => {
    const defects = validateDeferralSet([
      DOMUTILS_DEFERRAL,
      { ...DOMUTILS_DEFERRAL, reason: 'a different reason', expires: '2027-06-01' },
    ])
    expect(defects).toHaveLength(1)
    expect(defects[0].problem).toContain('duplicate advisory id')
  })

  it('treats case-differing ids as the same advisory', () => {
    const defects = validateDeferralSet([
      DOMUTILS_DEFERRAL,
      { ...DOMUTILS_DEFERRAL, advisory: 'ghsa-42h4-gpjh-8xhf' },
    ])
    expect(defects.some((d) => d.problem.includes('duplicate advisory id'))).toBe(true)
  })

  it('fails the gate through evaluate, not only the standalone validator', () => {
    const result = evaluate({
      report: buildResendChainReport(),
      deferrals: [DOMUTILS_DEFERRAL, { ...DOMUTILS_DEFERRAL }],
      threshold: 'high',
      now: NOW_IN_DEFERRAL_WINDOW,
    })
    expect(result.malformedDeferrals.some((d) => d.problem.includes('duplicate'))).toBe(true)
  })
})

describe('hardening 2 -- package must match the advisory dependency', () => {
  it('suppresses when package names the real originating dependency', () => {
    const result = evaluate({
      report: buildResendChainReport(),
      deferrals: [DOMUTILS_DEFERRAL],
      threshold: 'high',
      now: NOW_IN_DEFERRAL_WINDOW,
    })
    expect(result.failures).toHaveLength(0)
    expect(result.malformedDeferrals).toHaveLength(0)
  })

  it('refuses to suppress, and reports a mismatch, when package names something else', () => {
    const result = evaluate({
      report: buildResendChainReport(),
      // The GHSA is right; the package label is a lie. Previously this
      // suppressed all five packages anyway, because suppression was keyed
      // on the advisory id alone and `package` was documentary.
      deferrals: [{ ...DOMUTILS_DEFERRAL, package: 'lodash' }],
      threshold: 'high',
      now: NOW_IN_DEFERRAL_WINDOW,
    })
    expect(result.malformedDeferrals).toHaveLength(1)
    expect(result.malformedDeferrals[0].problem).toContain('package mismatch')
    expect(result.malformedDeferrals[0].problem).toContain('domutils')
    // and the suppression is withheld, so the advisory is still reported
    expect(result.failures.length).toBeGreaterThan(0)
  })

  it('reports the mismatch once, not once per reached package', () => {
    const result = evaluate({
      report: buildResendChainReport(),
      deferrals: [{ ...DOMUTILS_DEFERRAL, package: 'resend' }],
      threshold: 'high',
      now: NOW_IN_DEFERRAL_WINDOW,
    })
    // `resend` is in the chain but is NOT where the advisory originates.
    expect(result.malformedDeferrals).toHaveLength(1)
  })
})

describe('hardening 3 -- approvedOn is validated and must precede expires', () => {
  it('rejects an unparseable approvedOn', () => {
    const defects = validateDeferralSet([{ ...DOMUTILS_DEFERRAL, approvedOn: 'last tuesday' }])
    expect(defects.some((d) => d.problem.includes('approvedOn'))).toBe(true)
  })

  it('rejects approvedOn after expires', () => {
    const defects = validateDeferralSet([
      { ...DOMUTILS_DEFERRAL, approvedOn: '2027-02-01', expires: '2027-01-19' },
    ])
    expect(defects.some((d) => d.problem.includes('is after expires'))).toBe(true)
  })

  it('accepts approvedOn equal to expires (a same-day, zero-length window is coherent)', () => {
    const defects = validateDeferralSet([
      { ...DOMUTILS_DEFERRAL, approvedOn: '2027-01-19', expires: '2027-01-19' },
    ])
    expect(defects).toEqual([])
  })
})

describe('hardening 4 -- real calendar dates, not just the YYYY-MM-DD shape', () => {
  it('rejects an impossible day that JavaScript silently normalizes', () => {
    // Measured 2026-12-22: `new Date('2027-02-31T23:59:59.999Z')` is neither
    // a throw nor NaN -- it is 2027-03-03, which the old shape-only check
    // would have accepted as an active expiry two days late.
    expect(new Date('2027-02-31T23:59:59.999Z').toISOString()).toBe('2027-03-03T23:59:59.999Z')
    expect(parseCalendarDate('2027-02-31')).toBeNull()
    expect(classifyDeferral({ ...DOMUTILS_DEFERRAL, expires: '2027-02-31' }, new Date())).toBe(
      'invalid-date',
    )
  })

  it('rejects a 31st in a 30-day month', () => {
    expect(parseCalendarDate('2026-11-31')).toBeNull()
  })

  it('rejects an out-of-range month', () => {
    expect(parseCalendarDate('2027-13-01')).toBeNull()
  })

  it('accepts a real leap day and rejects a fake one', () => {
    expect(parseCalendarDate('2028-02-29')).not.toBeNull()
    expect(parseCalendarDate('2027-02-29')).toBeNull()
  })

  it('still accepts ordinary dates, so the check is not simply rejecting everything', () => {
    expect(parseCalendarDate('2027-01-19')?.toISOString()).toBe('2027-01-19T00:00:00.000Z')
  })
})

describe('hardening 5 -- empty reason/approvedBy rejected inside the evaluator', () => {
  it('rejects an empty reason through evaluate, not only through the committed-array test', () => {
    const result = evaluate({
      report: buildResendChainReport(),
      deferrals: [{ ...DOMUTILS_DEFERRAL, reason: '   ' }],
      threshold: 'high',
      now: NOW_IN_DEFERRAL_WINDOW,
    })
    expect(result.malformedDeferrals.some((d) => d.problem.includes('empty reason'))).toBe(true)
  })

  it('rejects an empty approvedBy through evaluate', () => {
    const result = evaluate({
      report: buildResendChainReport(),
      deferrals: [{ ...DOMUTILS_DEFERRAL, approvedBy: '' }],
      threshold: 'high',
      now: NOW_IN_DEFERRAL_WINDOW,
    })
    expect(result.malformedDeferrals.some((d) => d.problem.includes('empty approvedBy'))).toBe(true)
  })
})

describe('hardening 6 -- output grouped by root advisory', () => {
  it('collapses the five-package chain into one entry per advisory', () => {
    const result = evaluate({
      report: buildResendChainReport(),
      deferrals: [],
      threshold: 'high',
      now: NOW_IN_DEFERRAL_WINDOW,
    })
    // Five flat FAIL lines...
    expect(result.failures).toHaveLength(5)
    // ...but one root finding.
    const grouped = groupFailuresByAdvisory(result.failures)
    expect(grouped).toHaveLength(1)
    expect(grouped[0].advisoryId).toBe('GHSA-42H4-GPJH-8XHF')
    expect(grouped[0].advisory.dependency).toBe('domutils')
    expect(grouped[0].packages).toEqual([
      '@react-email/render',
      'domutils',
      'html-to-text',
      'htmlparser2',
      'resend',
    ])
  })

  it('keeps two distinct advisories in the same chain as two groups', () => {
    const second: AuditAdvisory = {
      ...DOMUTILS_ADVISORY,
      source: 2222222,
      url: 'https://github.com/advisories/GHSA-67qx-9g9r-35qr',
      title: 'domutils denial of service through getFeed()',
    }
    const report = buildResendChainReport()
    report.vulnerabilities.domutils.via = [DOMUTILS_ADVISORY, second]

    const result = evaluate({ report, deferrals: [], threshold: 'high', now: NOW_IN_DEFERRAL_WINDOW })
    expect(result.failures).toHaveLength(10) // the ten lines that blocked every PR
    expect(groupFailuresByAdvisory(result.failures).map((g) => g.advisoryId)).toEqual([
      'GHSA-42H4-GPJH-8XHF',
      'GHSA-67QX-9G9R-35QR',
    ])
  })

  it('does not change whether the gate fails -- grouping is presentation only', () => {
    const result = evaluate({
      report: buildResendChainReport(),
      deferrals: [],
      threshold: 'high',
      now: NOW_IN_DEFERRAL_WINDOW,
    })
    expect(groupFailuresByAdvisory(result.failures).length).toBeGreaterThan(0)
    expect(result.failures.length).toBeGreaterThan(0)
  })
})

describe('hardening 7 -- the opening comment describes the current situation', () => {
  const gate = readFileSync('scripts/audit-gate.ts', 'utf8')
  const header = gate.slice(0, gate.indexOf("import { execFileSync }"))

  it('no longer claims every flagged package is dev-only', () => {
    // The old comment asserted `npm audit --omit=dev --audit-level=moderate`
    // reported zero vulnerabilities and that none of it reached the deployed
    // bundle. Both stopped being true.
    expect(header).not.toMatch(/All 7\s*\n?\/\/ flagged packages are devDependencies-only/)
    expect(header).not.toContain('none of this reaches the deployed bundle')
  })

  it('records that mermaid is a production dependency, with where it is imported', () => {
    expect(header).toContain('mermaid')
    expect(header).toContain('components/playbook/PlaybookDiagram.tsx:28')
  })

  it('records the domutils chain as the second occurrence', () => {
    expect(header).toContain('domutils')
    expect(header).toContain('resend')
  })

  it('keeps the no-omit-dev instruction explicit', () => {
    expect(header).toContain('--omit=dev')
    expect(header).toMatch(/must not be added/)
  })
})

describe('the mermaid premise the comment now rests on', () => {
  // Hardening 7 asserts a fact about package.json and a file:line. Assert
  // the fact itself too, so the comment cannot quietly become wrong again.
  const pkg = JSON.parse(readFileSync('package.json', 'utf8')) as {
    dependencies: Record<string, string>
    devDependencies?: Record<string, string>
  }

  it('has mermaid in dependencies, not devDependencies', () => {
    expect(pkg.dependencies.mermaid).toBeDefined()
    expect(pkg.devDependencies?.mermaid).toBeUndefined()
  })

  it('is dynamically imported by PlaybookDiagram at the cited line', () => {
    const lines = readFileSync('components/playbook/PlaybookDiagram.tsx', 'utf8').split('\n')
    expect(lines[27]).toContain("import('mermaid')")
  })
})

describe('the committed domutils deferrals', () => {
  const gate = readFileSync('scripts/audit-gate.ts', 'utf8')
  const TODO_PATH = '.planning/todos/pending/2027-01-19-resend-6-upgrade.md'

  it('is exactly the two domutils entries, both expiring 2027-01-19', () => {
    expect(AUDIT_DEFERRALS).toHaveLength(2)
    expect(AUDIT_DEFERRALS.map((d) => d.advisory).sort()).toEqual([
      'GHSA-42H4-GPJH-8XHF',
      'GHSA-67QX-9G9R-35QR',
    ])
    for (const deferral of AUDIT_DEFERRALS) {
      expect(deferral.package).toBe('domutils')
      expect(deferral.expires).toBe('2027-01-19')
      expect(deferral.approvedOn).toBe('2026-12-22')
    }
  })

  it('passes its own structural validator', () => {
    expect(validateDeferralSet(AUDIT_DEFERRALS)).toEqual([])
  })

  it('states unreachability, not low severity, as the reason', () => {
    for (const deferral of AUDIT_DEFERRALS) {
      expect(deferral.reason).toContain('lib/email/index.ts')
      expect(deferral.reason).toContain('never forwards `react`')
      expect(deferral.reason).toContain('resend@4.8.0')
      expect(deferral.reason).not.toMatch(/low severity|harmless/i)
    }
  })

  it('preserves the history the previously-empty list recorded', () => {
    // The emptiness between 2026-11-28 and 2026-12-22 was the mechanism
    // working; adding entries must not erase that record.
    expect(gate).toContain('GHSA-MRHX-C7XC-M3W5')
    expect(gate).toContain('2026-11-28')
    expect(gate).toMatch(/never to push the date out/)
  })

  it('records every renewal condition next to the entries', () => {
    for (const condition of [
      '6.51.0',
      'no longer appears in `npm audit`',
      'Both deferrals below removed',
      'idempotency-key',
      'test-domain delivery',
      'webhook',
    ]) {
      expect(gate).toContain(condition)
    }
    expect(gate).toMatch(/never a date-only edit/)
  })

  it('is discoverable from the tracked follow-up, and vice versa', () => {
    expect(gate).toContain(TODO_PATH)
    expect(existsSync(TODO_PATH)).toBe(true)

    const todo = readFileSync(TODO_PATH, 'utf8')
    expect(todo).toContain('scripts/audit-gate.ts')
    expect(todo).toContain('scripts/resend-reachability-guard.ts')
    expect(todo).toContain(
      '.planning/reviews/CODEX-PROMPT-261222-audit-gate-resend-chain.md',
    )
    expect(todo).toContain('GHSA-42H4-GPJH-8XHF')
    expect(todo).toContain('GHSA-67QX-9G9R-35QR')
  })
})

describe('Verification Gate doc/workflow drift guard', () => {
  const workflow = readFileSync('.github/workflows/quality.yml', 'utf8')
  const claudeMd = readFileSync('.claude/CLAUDE.md', 'utf8')

  // Every `run: npm ...` step inside the `validate` job, in file order,
  // whether written inline (`- run: npm foo`) or as a named step (`- name: ...`
  // followed by `run: npm foo` on its own line) -- EXCLUDING `npm ci`, which
  // installs dependencies and is not one of the verification commands the
  // Verification Gate section documents.
  const npmSteps = Array.from(workflow.matchAll(/run:\s*(npm [^\n]+)/g))
    .map((m) => m[1].trim())
    .filter((step) => step !== 'npm ci')

  function extractVerificationGateBlock(doc: string): string {
    const marker = '## Verification Gate'
    const start = doc.indexOf(marker)
    expect(start).toBeGreaterThanOrEqual(0)
    const fenceStart = doc.indexOf('```bash', start)
    expect(fenceStart).toBeGreaterThanOrEqual(0)
    const fenceEnd = doc.indexOf('```', fenceStart + 7)
    expect(fenceEnd).toBeGreaterThan(fenceStart)
    return doc.slice(fenceStart + 7, fenceEnd)
  }

  it('lists every npm-invoking validate-job step, with none missing and none left over', () => {
    const block = extractVerificationGateBlock(claudeMd)
    const blockCommands = block
      .split('\n')
      .map((line) => line.split('#')[0].trim())
      .filter((line) => line.length > 0)

    expect(npmSteps.length).toBeGreaterThan(0)
    expect(blockCommands).toHaveLength(npmSteps.length)
    for (const step of npmSteps) {
      expect(blockCommands).toContain(step)
    }
    for (const command of blockCommands) {
      expect(npmSteps).toContain(command)
    }
  })

  it('keeps audit:gate as the single audit authority in CI and the verification docs', () => {
    const block = extractVerificationGateBlock(claudeMd)

    expect(workflow).toContain('run: npm run audit:gate')
    expect(block).toContain('npm run audit:gate')
    expect(workflow).not.toMatch(/run:\s*npm audit\b/)
    expect(block).not.toMatch(/^npm audit\b/m)
  })
})
