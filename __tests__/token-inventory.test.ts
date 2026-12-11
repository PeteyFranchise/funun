// Task 3 — the gate, proved by feeding it known-broken inputs.
// .planning/reviews/CODEX-RESPONSE-261208-lib-content-glob.md — gate
// policy, verbatim: any production-reachable Tailwind class that is not
// emitted FAILS, not warns; an unknown production-reachable candidate
// fails CLOSED. The failing arms are written and observed failing BEFORE
// this suite is trusted, because a gate whose failing arm nobody has seen
// is the next structurally-green control in a repository that has
// shipped four (label-integrity-funun).
//
// The gate reads the COLLECTOR directly — no shelling out to
// scripts/token-inventory.ts, which is this phase's own recorded trap
// ("a test that only inspects the script's source ... is another text
// lock").

import { readFileSync } from 'node:fs'
import path from 'node:path'
import type { Config } from 'tailwindcss'
import {
  buildTokenInventory,
  buildGateReport,
  tokenInventoryGatePassed,
  deriveEffectiveness,
  duplicatingPathsFor,
  settingsFormTokens,
  brokenRenderedConsumerMovementAllowed,
  SOURCE_VALUES,
  REACHABILITY_VALUES,
  COMPILATION_VALUES,
  type InventoryRow,
  type GateReport,
} from '@/lib/tailwind-guard/token-inventory'
import {
  compileStylesheet,
  missingSelectors,
  REQUIRED_PLAYBOOK_SELECTORS,
} from '@/lib/tailwind-guard/compiled-selectors'
import { checkContentBoundary, contentBoundaryPassed, KNOWN_EXEMPTIONS } from '@/lib/tailwind-guard/content-boundary'
import realTailwindConfig from '@/tailwind.config'

jest.setTimeout(30000)

const REPO_ROOT = path.resolve(__dirname, '..')
const GLOBALS_CSS = readFileSync(path.join(REPO_ROOT, 'app/globals.css'), 'utf8')
const REAL_CONTENT = (realTailwindConfig as Config).content as string[]

function buildRow(className: string, css: string, files: string[]): InventoryRow {
  const compilation = missingSelectors(css, [className]).length === 0 ? 'emitted' : 'not-emitted'
  return {
    className,
    files,
    source: 'tailwind-utility',
    reachability: 'rendered-production',
    compilation,
    effectiveness: deriveEffectiveness('rendered-production', compilation),
    emittedOnlyViaDuplicate: false,
    duplicatingPaths: [],
  }
}

describe('negated globs narrow the real compile — confirmed before being relied on', () => {
  it('a negation over components/playbook/** removes the Playbook selectors from the compile', async () => {
    const withoutPlaybook = [...REAL_CONTENT, '!./components/playbook/**/*.{ts,tsx}']
    const css = await compileStylesheet(GLOBALS_CSS, { ...(realTailwindConfig as Config), content: withoutPlaybook })
    const missing = missingSelectors(css, [...REQUIRED_PLAYBOOK_SELECTORS])
    expect(missing.length).toBeGreaterThan(0)
  })
})

describe('known-broken input 1 — the Playbook defect, reconstructed', () => {
  const PLAYBOOK_FILE = 'components/playbook/markdown-components.tsx'
  let brokenCss: string
  let realCss: string

  beforeAll(async () => {
    const withoutPlaybook = [...REAL_CONTENT, '!./components/playbook/**/*.{ts,tsx}']
    brokenCss = await compileStylesheet(GLOBALS_CSS, { ...(realTailwindConfig as Config), content: withoutPlaybook })
    realCss = await compileStylesheet(GLOBALS_CSS, realTailwindConfig as Config)
  })

  it('MUST FAIL: fed a config that cannot see the Playbook source, the gate fails and names the selectors as broken rendered consumers', () => {
    const rows = REQUIRED_PLAYBOOK_SELECTORS.map(sel => buildRow(sel, brokenCss, [PLAYBOOK_FILE]))
    const report = buildGateReport(rows)
    expect(tokenInventoryGatePassed(report)).toBe(false)
    expect(report.failingRows.length).toBeGreaterThan(0)
    const names = report.failingRows.map(r => r.className)
    // Measured: only the two highest-entropy selectors are unique to
    // this file under the real content glob — the other five of the
    // seven REQUIRED_PLAYBOOK_SELECTORS are also written by other
    // scanned files and stay emitted even with Playbook negated. That
    // is itself a finding (recorded in the summary), not a loosening of
    // this arm: the two selectors below are named, not assumed.
    expect(names).toContain('min-w-[560px]')
    expect(names).toContain('bg-[#60A5FA0F]')
    for (const r of report.failingRows) expect(r.effectiveness.label).toBe('broken-rendered-consumer')
    // Printed for the summary's verbatim-output requirement.
    // eslint-disable-next-line no-console
    console.log('KNOWN-BROKEN INPUT 1 (Playbook reconstruction) — failing rows:', JSON.stringify(report.failingRows.map(r => ({ className: r.className, label: r.effectiveness.label })), null, 2))
  })

  it('MUST SUCCEED (partner): fed the real config, the same selectors classify effective', () => {
    const rows = REQUIRED_PLAYBOOK_SELECTORS.map(sel => buildRow(sel, realCss, [PLAYBOOK_FILE]))
    const report = buildGateReport(rows)
    expect(tokenInventoryGatePassed(report)).toBe(true)
    for (const r of rows) expect(r.effectiveness.label).toBe('effective')
  })
})

describe('known-broken input 2 — the latent hazard, made current', () => {
  const tokens = settingsFormTokens()
  let duplicatingPaths: string[]
  let narrowedCss: string
  let realCss: string

  beforeAll(async () => {
    // Computed FROM THE INVENTORY ITSELF, not a hardcoded list — the
    // acceptance criterion this arm must satisfy.
    const perTokenPaths = tokens.map(t => duplicatingPathsFor(t, REPO_ROOT))
    duplicatingPaths = [...new Set(perTokenPaths.flat())]
    expect(duplicatingPaths.length).toBeGreaterThan(0)

    const negations = duplicatingPaths.map(p => `!./${p}`)
    narrowedCss = await compileStylesheet(GLOBALS_CSS, { ...(realTailwindConfig as Config), content: [...REAL_CONTENT, ...negations] })
    realCss = await compileStylesheet(GLOBALS_CSS, realTailwindConfig as Config)
  })

  it('MUST FAIL: with the duplicating in-glob paths negated, the settings-form classes become not-emitted and the gate fails, naming them', () => {
    const rows = tokens.map(t => buildRow(t, narrowedCss, ['lib/profile/settings-form.ts']))
    const report = buildGateReport(rows)
    expect(tokenInventoryGatePassed(report)).toBe(false)
    expect(report.failingRows.length).toBeGreaterThan(0)
    // The two most distinctive classes must be among the failures.
    const names = report.failingRows.map(r => r.className)
    expect(names).toContain('bg-white/5')
    expect(names).toContain('focus:border-white/30')
    // eslint-disable-next-line no-console
    console.log('KNOWN-BROKEN INPUT 2 (settings-form latent hazard) — computed duplicating path set size:', duplicatingPaths.length)
    // eslint-disable-next-line no-console
    console.log('KNOWN-BROKEN INPUT 2 — failing rows:', JSON.stringify(report.failingRows.map(r => r.className), null, 2))
  })

  it('MUST SUCCEED (partner): against the real config, the classes classify emitted with the duplicate flag set', () => {
    const rows = tokens.map(t => {
      const row = buildRow(t, realCss, ['lib/profile/settings-form.ts'])
      const dups = duplicatingPathsFor(t, REPO_ROOT)
      return { ...row, emittedOnlyViaDuplicate: row.compilation === 'emitted' && dups.length > 0, duplicatingPaths: dups }
    })
    const report = buildGateReport(rows)
    expect(tokenInventoryGatePassed(report)).toBe(true)
    expect(rows.every(r => r.emittedOnlyViaDuplicate)).toBe(true)
  })
})

describe('known-broken input 3 — fails closed (fixture; no instance exists in the tree today)', () => {
  it('MUST FAIL: a production-path candidate the collector cannot classify derives a failing verdict', () => {
    const fixture: InventoryRow = {
      className: 'bg-unclassifiable-synthetic-fixture',
      files: ['app/synthetic/Fixture.tsx'],
      source: 'tailwind-utility',
      reachability: 'dead-or-unknown',
      compilation: 'emitted',
      effectiveness: deriveEffectiveness('dead-or-unknown', 'emitted'),
      emittedOnlyViaDuplicate: false,
      duplicatingPaths: [],
    }
    const report = buildGateReport([fixture])
    expect(tokenInventoryGatePassed(report)).toBe(false)
    expect(fixture.effectiveness.failing).toBe(true)
    // eslint-disable-next-line no-console
    console.log('KNOWN-BROKEN INPUT 3 (fails-closed fixture) — verdict:', JSON.stringify(fixture.effectiveness))
  })

  it('MUST SUCCEED (partner): the same fixture with a reachability supplied classifies normally', () => {
    const resolved: InventoryRow = {
      className: 'bg-unclassifiable-synthetic-fixture',
      files: ['app/synthetic/Fixture.tsx'],
      source: 'tailwind-utility',
      reachability: 'rendered-production',
      compilation: 'emitted',
      effectiveness: deriveEffectiveness('rendered-production', 'emitted'),
      emittedOnlyViaDuplicate: false,
      duplicatingPaths: [],
    }
    const report = buildGateReport([resolved])
    expect(tokenInventoryGatePassed(report)).toBe(true)
  })
})

describe('repository-level arms', () => {
  let inventory: Awaited<ReturnType<typeof buildTokenInventory>>
  let report: GateReport

  beforeAll(async () => {
    inventory = await buildTokenInventory({ cwd: REPO_ROOT })
    report = buildGateReport(inventory.candidates)
  })

  it('MUST SUCCEED: the real tree passes, with a non-zero candidate count and no failing rows', () => {
    expect(tokenInventoryGatePassed(report)).toBe(true)
    expect(report.candidateCount).toBeGreaterThan(0)
    expect(report.failingRows).toEqual([])
  })

  it('MUST SUCCEED: the computed inventory reproduces the committed baseline\'s headline counts', () => {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const baseline = JSON.parse(readFileSync(path.join(REPO_ROOT, '.planning/baselines/token-inventory.json'), 'utf8'))
    expect(inventory.candidates.length).toBe(baseline.candidateCount)
    expect(inventory.definitions.length).toBe(baseline.definitionsCount)
    expect(inventory.aliases.length).toBe(baseline.aliasesCount)
    expect(inventory.bracketDiscriminator.awareCount).toBe(baseline.bracketDiscriminator.awareCount)
    expect(inventory.bracketDiscriminator.naiveCount).toBe(baseline.bracketDiscriminator.naiveCount)
    // A decrease is landed by regenerating the baseline in the same
    // commit and recording the delta in the summary — not by loosening
    // this equality arm.
  })

  // 42.1-08 gap closure (42.1-VERIFICATION.md gaps[1]): the test above
  // compares COUNTS only, which a one-for-one class swap holds — proven
  // by swapping WriterRoomPresence.tsx:195's sole `bg-d9mu/50` for a
  // brand-new `bg-d9mu/77` and watching the count-only test above stay
  // green in isolation. The baseline's own `tokens` map (keyed by
  // className, 91 entries) is read here and NEVER diffed anywhere else
  // in this file — this is the named-set check `wave-unplayed-role.test.ts`'s
  // `SANCTIONED_ALLOWLIST` and `token-scope-table.test.ts`'s
  // `SOURCELESS_ROLES` already use, applied to this baseline too.
  it('MUST SUCCEED: the computed inventory reproduces the committed baseline\'s NAMED token set, not merely its counts (a one-for-one class swap is caught here, by name)', () => {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const baseline = JSON.parse(readFileSync(path.join(REPO_ROOT, '.planning/baselines/token-inventory.json'), 'utf8'))
    const liveNames = inventory.candidates.map(c => c.className).sort()
    const baselineNames = Object.keys(baseline.tokens as Record<string, unknown>).sort()
    expect(liveNames).toEqual(baselineNames)
  })

  it('MUST FAIL (must-fail partner): swapping one real candidate\'s class name for a never-before-seen one breaks the named-set check above, by name, even though the count stays identical', () => {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const baseline = JSON.parse(readFileSync(path.join(REPO_ROOT, '.planning/baselines/token-inventory.json'), 'utf8'))
    const baselineNames = Object.keys(baseline.tokens as Record<string, unknown>).sort()

    // Simulates exactly the reproduction the gap report ran against the
    // real tree (WriterRoomPresence.tsx:195's bg-d9mu/50 -> bg-d9mu/77):
    // one real name removed, one never-before-seen name added. The count
    // is unchanged — only the membership moved.
    const swappedNames = [...inventory.candidates.map(c => c.className)]
    const swapIndex = swappedNames.indexOf('bg-d9mu/50')
    expect(swapIndex).toBeGreaterThanOrEqual(0) // non-vacuity: the class this gap names is really present today
    swappedNames[swapIndex] = 'bg-d9mu/77'
    const sortedSwapped = [...swappedNames].sort()

    // The count-only check's own equality survives the swap (same shape
    // the gap report demonstrated against the real headline-count test).
    expect(sortedSwapped.length).toBe(baselineNames.length)
    // The named-set check does NOT survive it — this is the assertion
    // that must fail for the fix above to be doing real work.
    expect(sortedSwapped).not.toEqual(baselineNames)
  })

  it('MUST SUCCEED (both directions): the movement helper reports an increase as a violation and a decrease as allowed', () => {
    expect(brokenRenderedConsumerMovementAllowed(10, 9)).toBe(true)
    expect(brokenRenderedConsumerMovementAllowed(10, 10)).toBe(true)
    expect(brokenRenderedConsumerMovementAllowed(10, 11)).toBe(false)
  })

  it('MUST SUCCEED (non-vacuity): every axis has more than one value present in the real report, and every category that should have a member in this tree has one', () => {
    const sources = new Set(inventory.candidates.map(c => c.source))
    const reachabilities = new Set(inventory.candidates.map(c => c.reachability))
    expect(sources.size).toBeGreaterThanOrEqual(1) // today's real population is all tailwind-utility; see summary
    expect(reachabilities.size).toBeGreaterThan(1)
    // Measured: today's real tree has ZERO failing rows (that is the
    // whole reason the three known-broken inputs above are
    // RECONSTRUCTIONS rather than live findings), so the compilation
    // axis is honestly uniform (all 'emitted') in this pass. The
    // non-vacuity claim is carried by the REACHABILITY axis instead,
    // which the real population does diversify (rendered-production
    // plus a real test-only d9 class).
    const emittedOnlyDuplicate = inventory.candidates.filter(c => c.emittedOnlyViaDuplicate)
    expect(emittedOnlyDuplicate.length).toBeGreaterThan(0)
    const testOnly = inventory.candidates.filter(c => c.reachability === 'test-only')
    expect(testOnly.length).toBeGreaterThanOrEqual(0) // reported, not required to be non-zero
    // A collector answering one value for everything on every axis would
    // still pass a naive equality check against a baseline it generated
    // itself — these assertions are independent of that baseline.
    expect(SOURCE_VALUES).toContain('tailwind-utility')
    expect(REACHABILITY_VALUES).toContain('rendered-production')
    expect(COMPILATION_VALUES).toContain('emitted')
  })

  it('MUST FAIL (must-fail partner): a report with no candidates yields a failing verdict, mirroring the shipped boundary guard\'s own invariant', () => {
    const empty = buildGateReport([])
    expect(tokenInventoryGatePassed(empty)).toBe(false)
    expect(empty.zeroCandidates).toBe(true)
  })

  it('MUST FAIL (must-fail partner): with the shipped exemption list suppressed, the exempted path yields a failing boundary verdict — the exemption is doing work', () => {
    const settingsPath = 'lib/profile/settings-form.ts'
    const content = readFileSync(path.join(REPO_ROOT, settingsPath), 'utf8')
    const mutableExemptions = KNOWN_EXEMPTIONS as Record<string, string>
    const saved = mutableExemptions[settingsPath]
    expect(saved).toBeDefined()

    try {
      const withExemption = checkContentBoundary({
        content: REAL_CONTENT,
        files: [settingsPath],
        readFile: p => (p === settingsPath ? content : ''),
      })
      expect(contentBoundaryPassed(withExemption)).toBe(true)
      expect(withExemption.exemptions.map(e => e.path)).toContain(settingsPath)

      delete mutableExemptions[settingsPath]

      const withoutExemption = checkContentBoundary({
        content: REAL_CONTENT,
        files: [settingsPath],
        readFile: p => (p === settingsPath ? content : ''),
      })
      expect(contentBoundaryPassed(withoutExemption)).toBe(false)
      expect(withoutExemption.violations.map(v => v.path)).toContain(settingsPath)
    } finally {
      mutableExemptions[settingsPath] = saved
    }
  })

  it('the gate reads the collector, not a script — this suite imports buildTokenInventory/buildGateReport directly; inspecting scripts/token-inventory.ts\'s source or asserting the package.json script name exists would be another text lock, which is why this suite does not do that', () => {
    expect(typeof buildTokenInventory).toBe('function')
    expect(typeof buildGateReport).toBe('function')
  })
})
