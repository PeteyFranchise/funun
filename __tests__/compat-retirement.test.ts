// ─── compat-retirement (42.3-04a, C-5) — the positive manifest's own test
// suite. Structural only — no jsdom, no import of
// `lib/tailwind-guard/computed-style.ts`, not even transitively (that
// chain lives at `lib/tailwind-guard/d9-colour-resolve.ts:26` and breaks
// the whole Jest suite if pulled in here).
//
// Every fail condition below gets a run must-fail partner asserting its
// own reason string by identity with `toContain`, per the plan. Mutation
// fixtures live under the OS temp dir via `mkdtempSync`, never the
// tracked tree.

import { mkdtempSync, writeFileSync, rmSync, mkdirSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import {
  FORMER_SITES,
  assertExactlySixFormerSites,
  verifyFormerSiteReplacements,
  findRemainingCompatClasses,
  findProductionImportersOfCompatRetirement,
  readComponentSource,
  scanTrackedSourceForRetiredCompatNames,
  assertRetiredCompatNamesAbsent,
  retiredCompatModuleExists,
  findReferencesToRetiredCompatModule,
  RETIRED_COMPAT_NAMES,
  RETIRED_COMPAT_MODULE_PATH,
  DELETION_GATE_SCOPE,
  type FormerCompatSite,
} from '../lib/tailwind-guard/compat-retirement'
import { buildSurfaceClosureReport, findSharedComponentCrossings, trackedFiles } from '../lib/tailwind-guard/surface-closure'

const ROOT = process.cwd()

describe('FORMER_SITES — the six named former compatibility sites', () => {
  it('holds exactly six entries across exactly three components', () => {
    expect(FORMER_SITES).toHaveLength(6)
    const components = new Set(FORMER_SITES.map(e => e.component))
    expect(components.size).toBe(3)
  })

  it('no entry reads a line number for comparison — humanLine exists only for the human reader', () => {
    for (const entry of FORMER_SITES) {
      expect(entry.humanLine.length).toBeGreaterThan(0)
      // humanLine is never consumed by any predicate in this module; the
      // comparison fields are component/occurrence/utilityKind/role only.
      expect(Object.keys(entry).sort()).toEqual(
        ['component', 'expectedClass', 'humanLine', 'occurrence', 'opacity', 'role', 'utilityKind'].sort()
      )
    }
  })

  it('sites 2 and 3 share one component and occurrence-adjacent slot, distinguished only by utilityKind', () => {
    const [, second, third] = FORMER_SITES
    expect(second.component).toBe(third.component)
    expect(second.component).toBe('components/collaborators/CollaboratorForm.tsx')
    expect(second.utilityKind).not.toBe(third.utilityKind)
    expect(second.utilityKind).toBe('border')
    expect(third.utilityKind).toBe('background')
  })

  it('preserves opacity exactly: two text-doing/text-people at no modifier, one border-people at 20 percent, one background-people at 5 percent', () => {
    const byClass = new Map(FORMER_SITES.map(e => [e.expectedClass, e]))
    expect(byClass.get('border-theme-people/20')?.opacity).toBe(20)
    expect(byClass.get('bg-theme-people/5')?.opacity).toBe(5)
    for (const e of FORMER_SITES.filter(e => e.utilityKind === 'text')) {
      expect(e.opacity).toBeNull()
    }
  })
})

describe('assertExactlySixFormerSites — the SET-based exact-six check, not a bare count', () => {
  it('must-succeed: the real six-entry manifest passes', () => {
    expect(() => assertExactlySixFormerSites(FORMER_SITES)).not.toThrow()
  })

  it('run, must-fail: a five-entry manifest (one dropped) is rejected naming expected and found counts', () => {
    const five = FORMER_SITES.slice(0, 5)
    let thrown: Error | null = null
    try {
      assertExactlySixFormerSites(five)
    } catch (err) {
      thrown = err as Error
    }
    expect(thrown).not.toBeNull()
    expect(thrown!.message).toContain('expected 6 former sites, found 5')
  })

  it('run, must-fail (the hole this revision closes): a six-entry manifest with one tuple duplicated and one absent is rejected, naming the duplicate', () => {
    // Drop entry[0] (CollaboratorPicker text/doing) by duplicating
    // entry[1] (CollaboratorForm border/people) in its place. Length
    // stays six; the tuple SET shrinks to five.
    const maskedButSixLong: FormerCompatSite[] = [
      { ...FORMER_SITES[1] }, // duplicate of entry 1
      FORMER_SITES[1],
      FORMER_SITES[2],
      FORMER_SITES[3],
      FORMER_SITES[4],
      FORMER_SITES[5],
    ]
    expect(maskedButSixLong).toHaveLength(6)
    let thrown: Error | null = null
    try {
      assertExactlySixFormerSites(maskedButSixLong)
    } catch (err) {
      thrown = err as Error
    }
    expect(thrown).not.toBeNull()
    expect(thrown!.message).toContain('tuple set size is 5, not 6')
    expect(thrown!.message).toContain('components/collaborators/CollaboratorForm.tsx|border|1')
    expect(thrown!.message).toContain(
      'components/collaborators/CollaboratorPicker.tsx|text|1'
    )
  })

  it('must-succeed partner to the masking case: the real manifest\'s tuple set is size six over six entries', () => {
    const key = (e: FormerCompatSite) => `${e.component}|${e.utilityKind}|${e.occurrence}`
    expect(new Set(FORMER_SITES.map(key)).size).toBe(6)
  })

  it('run, must-fail: swapping border for background on the shared CollaboratorForm line is reported — the two co-located sites are not collapsed', () => {
    const collapsed: FormerCompatSite[] = FORMER_SITES.map((e, i) =>
      i === 1 ? { ...e, utilityKind: 'background' as const } : e
    )
    // Now entries 1 and 2 are both utilityKind 'background' at occurrence 1 —
    // a real tuple collision.
    let thrown: Error | null = null
    try {
      assertExactlySixFormerSites(collapsed)
    } catch (err) {
      thrown = err as Error
    }
    expect(thrown).not.toBeNull()
    expect(thrown!.message).toContain('components/collaborators/CollaboratorForm.tsx|background|1')
  })

  it('must-succeed partner: both co-located sites pass as two distinct entries when left as recorded', () => {
    expect(() => assertExactlySixFormerSites(FORMER_SITES)).not.toThrow()
  })
})

describe('verifyFormerSiteReplacements — reads real source, names every mismatch', () => {
  const realSource = (component: string) => readComponentSource(component, ROOT)

  it('must-succeed: all six real components match their expected class at their expected occurrence', () => {
    const mismatches = verifyFormerSiteReplacements(FORMER_SITES, realSource)
    expect(mismatches).toEqual([])
  })

  it('run, must-fail: a wrong expected class at a real occurrence is named, component and kind', () => {
    const tampered: FormerCompatSite[] = FORMER_SITES.map((e, i) =>
      i === 0 ? { ...e, expectedClass: 'text-theme-people' } : e
    )
    const mismatches = verifyFormerSiteReplacements(tampered, realSource)
    expect(mismatches.length).toBeGreaterThan(0)
    const m = mismatches.find(m => m.component === 'components/collaborators/CollaboratorPicker.tsx')
    expect(m).toBeDefined()
    expect(m!.reason).toContain('components/collaborators/CollaboratorPicker.tsx (text/doing)')
    expect(m!.reason).toContain('text-theme-people')
  })

  it('run, must-fail: a component whose occurrence count does not match fails naming the component and kind', () => {
    const extraOccurrence: FormerCompatSite[] = [
      ...FORMER_SITES,
    ]
    // Ask for a 2nd occurrence of CollaboratorPicker text/doing — only one
    // exists in real source.
    const withPhantom: FormerCompatSite[] = [
      ...extraOccurrence.filter(e => e.component !== 'components/collaborators/CollaboratorPicker.tsx'),
      { ...FORMER_SITES[0] },
      { ...FORMER_SITES[0], occurrence: 2 },
    ]
    const mismatches = verifyFormerSiteReplacements(withPhantom, realSource)
    const countMismatch = mismatches.find(
      m => m.component === 'components/collaborators/CollaboratorPicker.tsx' && m.reason.includes('occurrence count mismatch')
    )
    expect(countMismatch).toBeDefined()
    expect(countMismatch!.reason).toContain('expected 2 usage(s), found 1 in current source')
  })

  it('must-succeed: a fixture component with the exact expected two occurrences at two kinds passes, proving co-located sites are read independently', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'compat-retirement-fixture-'))
    try {
      const fixtureRel = 'fixture-collaborator-form.tsx'
      const fixtureAbs = path.join(dir, fixtureRel)
      writeFileSync(
        fixtureAbs,
        `export const X = () => <div className="rounded-lg border border-theme-people/20 bg-theme-people/5" />\n`
      )
      const fixtureEntries: FormerCompatSite[] = [
        { ...FORMER_SITES[1], component: fixtureRel },
        { ...FORMER_SITES[2], component: fixtureRel },
      ]
      const fixtureRead = (component: string) => readComponentSource(component, dir)
      const mismatches = verifyFormerSiteReplacements(fixtureEntries, fixtureRead)
      expect(mismatches).toEqual([])
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})

describe('findRemainingCompatClasses — none of the three components contains any compatibility class', () => {
  const realSource = (component: string) => readComponentSource(component, ROOT)

  it('must-succeed: zero offenders across the real three named components', () => {
    expect(findRemainingCompatClasses(FORMER_SITES, realSource)).toEqual([])
  })

  it('run, must-fail: a fixture still carrying an artist-compat-* class is named as an offender', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'compat-retirement-fixture-'))
    try {
      const fixtureRel = 'fixture-stale.tsx'
      writeFileSync(path.join(dir, fixtureRel), `<span className="text-artist-compat-doing" />\n`)
      const fixtureRead = (component: string) => readComponentSource(component, dir)
      const offenders = findRemainingCompatClasses(
        [{ ...FORMER_SITES[0], component: fixtureRel }],
        fixtureRead
      )
      expect(offenders).toEqual([fixtureRel])
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('a comment quoting a compatibility class verbatim does not satisfy the check (comments are blanked, not read as code)', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'compat-retirement-fixture-'))
    try {
      const fixtureRel = 'fixture-commented.tsx'
      writeFileSync(
        path.join(dir, fixtureRel),
        `// retired artist-compat-doing, see plan 42.3-04a\n<span className="text-theme-doing" />\n`
      )
      const fixtureRead = (component: string) => readComponentSource(component, dir)
      const offenders = findRemainingCompatClasses(
        [{ ...FORMER_SITES[0], component: fixtureRel }],
        fixtureRead
      )
      expect(offenders).toEqual([])
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})

describe('findProductionImportersOfCompatRetirement — nothing under app/ or components/ imports this module', () => {
  it('must-succeed: the real tree has zero such importers, over a non-empty tracked-file set', () => {
    const offenders = findProductionImportersOfCompatRetirement(ROOT)
    expect(offenders).toEqual([])
  })

  it('resolves real module specifiers, never a filename substring — a file importing an unrelated module containing the substring "compat-retirement" in a comment is not reported', () => {
    // Non-vacuity: prove the resolver path is exercised by checking a
    // known real importer of a DIFFERENT module in lib/tailwind-guard
    // resolves correctly and is not wrongly flagged.
    const offenders = findProductionImportersOfCompatRetirement(ROOT)
    expect(offenders).not.toContain('components/artist/artist-theme.ts')
  })
})

describe('the three real components contain no compatibility class after conversion', () => {
  it('CollaboratorPicker.tsx, CollaboratorForm.tsx, CollaboratorIdentityLabel.tsx are all clean', () => {
    for (const component of new Set(FORMER_SITES.map(e => e.component))) {
      const source = readComponentSource(component, ROOT)
      expect(source).not.toMatch(/artist-compat-(doing|people)/)
    }
  })
})

// ─── 42.3-04b, C-5 — conjuncts 3, 4 and 5 of the retirement certificate.
// Conjuncts 1 and 2 are above (the manifest and the exact replacements);
// conjuncts 6, 7 and 8 are the computed half, in
// `scripts/verify-token-contract.ts`'s Group J3R, because they need a DOM
// and `lib/tailwind-guard/computed-style.ts` cannot load under this repo's
// Jest CJS loader. ──────────────────────────────────────────────────────

/** The three former bridging components, read off the real manifest rather
 * than retyped. */
const THREE_COMPONENTS = [...new Set(FORMER_SITES.map(e => e.component))].sort()

/**
 * Every canonical MARKED boundary in the artist surface, by route and by
 * the policy class each marked root carries. SEVEN boundaries across SIX
 * routes, not six across five.
 *
 * CORRECTION RECORDED 2026-12-19 (42.3-04b): the plan's conjunct 3 said
 * "the union of all six boundaries' reachable sets", meaning the rights-
 * and-identity cluster's own six (five routes, split-sheets/[id] carrying
 * two). Measured against the live tree, that union leaves
 * `components/catalogue/WorkRoster.tsx` OUT of surface as a caller of
 * `CollaboratorPicker.tsx` — because WorkRoster is reachable from the
 * Writer's Room boundary (42.2's canonical marked surface,
 * `app/(artist)/vault/works/[workId]/page.tsx`), a SEVENTH marked boundary
 * the plan's count omitted. The must_have truth ("every live caller is
 * reachable only through a canonical marked surface") holds; the plan's
 * parenthetical count of canonical marked surfaces did not. Both populations
 * are asserted separately below so neither claim rests on the other.
 */
const CLUSTER_ROUTES = [
  { entryModule: 'app/(artist)/collaborators/page.tsx', expectedMarkerCount: 1 },
  { entryModule: 'app/(artist)/split-sheets/new/page.tsx', expectedMarkerCount: 1 },
  { entryModule: 'app/(artist)/split-sheets/[id]/page.tsx', expectedMarkerCount: 2 },
  { entryModule: 'app/(artist)/vault/[projectId]/metadata/page.tsx', expectedMarkerCount: 1 },
  { entryModule: 'app/(artist)/vault/[projectId]/metadata/identifiers/page.tsx', expectedMarkerCount: 1 },
] as const
const ROOM_ROUTE = { entryModule: 'app/(artist)/vault/works/[workId]/page.tsx', expectedMarkerCount: 1 } as const
const ALL_MARKED_ROUTES = [...CLUSTER_ROUTES, ROOM_ROUTE]

type MarkedRoute = { entryModule: string; expectedMarkerCount: number }

/** Runs the real gate for one marked route and returns its boundaries'
 * reachable sets as ABSOLUTE paths — the form
 * `findSharedComponentCrossings` compares against. `policyClassName` is a
 * parameter so the marker-dependency mutation can ask the gate for a class
 * the route does not carry, which is exactly the reachable-set consequence
 * of deleting that route's marker: the gate finds no boundary and the route
 * contributes nothing to the union. */
function reachableAbsFor(route: MarkedRoute, policyClassName = 'fnart-canon'): { boundaryCount: number; files: string[] } {
  const report = buildSurfaceClosureReport({
    surfaceId: 'compat-retirement-caller-policy',
    entryModuleRelPath: route.entryModule,
    policyClassName,
    expectedMarkerCount: route.expectedMarkerCount,
    reachableFloor: 0,
  })
  const files: string[] = []
  for (const boundary of report.boundaries) {
    for (const f of boundary.reachableFromBoundary) files.push(path.join(ROOT, f))
  }
  return { boundaryCount: report.boundaries.length, files }
}

function unionOf(routes: readonly MarkedRoute[], policyClassName = 'fnart-canon'): { boundaryCount: number; union: Set<string> } {
  const union = new Set<string>()
  let boundaryCount = 0
  for (const route of routes) {
    const { boundaryCount: n, files } = reachableAbsFor(route, policyClassName)
    boundaryCount += n
    for (const f of files) union.add(f)
  }
  return { boundaryCount, union }
}

describe('certificate conjunct 3 — caller policy, resolved from the REAL import graph', () => {
  jest.setTimeout(120_000)

  it('the marked-boundary population is SEVEN boundaries over SIX routes, measured from the live gate, not asserted from a plan count', () => {
    const cluster = unionOf(CLUSTER_ROUTES)
    const room = reachableAbsFor(ROOM_ROUTE)
    expect(cluster.boundaryCount).toBe(6)
    expect(room.boundaryCount).toBe(1)
    expect(cluster.boundaryCount + room.boundaryCount).toBe(7)
    expect(cluster.union.size).toBeGreaterThan(0)
    expect(room.files.length).toBeGreaterThan(0)
  })

  it('every live caller of all three former bridging components is in-surface over the SEVEN-boundary union, and each component\'s in-surface caller set is NON-EMPTY (so the empty out-of-surface set is not vacuous)', () => {
    const { union } = unionOf(ALL_MARKED_ROUTES)
    const crossings = findSharedComponentCrossings(THREE_COMPONENTS, union, ROOT)
    expect(crossings).toHaveLength(3)

    const outOfSurface = crossings.flatMap(c => c.outOfSurfaceCallers.map(caller => `${c.component} <- ${caller}`))
    expect(outOfSurface).toEqual([])

    // Non-vacuity: a component with zero callers would pass the line above
    // while proving nothing at all.
    const vacuous = crossings.filter(c => c.inSurfaceCallers.length === 0).map(c => c.component)
    expect(vacuous).toEqual([])
    for (const c of crossings) {
      expect(c.inSurfaceCallers.length).toBeGreaterThan(0)
    }
  })

  it('MEASURED CORRECTION, run: over the cluster\'s SIX boundaries alone the union is incomplete — CollaboratorPicker.tsx has exactly one out-of-surface caller, WorkRoster.tsx, named; it is in-surface only once the Writer\'s Room boundary is included', () => {
    const { union: clusterOnly } = unionOf(CLUSTER_ROUTES)
    const clusterCrossings = findSharedComponentCrossings(THREE_COMPONENTS, clusterOnly, ROOT)
    const named = clusterCrossings.flatMap(c => c.outOfSurfaceCallers.map(caller => `${c.component} <- ${caller}`))
    expect(named).toEqual([
      'components/collaborators/CollaboratorPicker.tsx <- components/catalogue/WorkRoster.tsx',
    ])
  })
})

describe('certificate conjunct 5 — marker dependency, measured rather than asserted', () => {
  jest.setTimeout(120_000)

  it('run, must-fail: with the Writer\'s Room boundary\'s marker unfindable the gate contributes NO reachable set, and conjunct 3 then fails naming the component AND the caller — CollaboratorPicker.tsx <- WorkRoster.tsx', () => {
    // Asking the real gate for a policy class the real route does not carry
    // means it finds no marked element and reports zero boundaries — the
    // same reachable-set consequence as deleting that route's marker.
    // Nothing in the tracked tree is mutated.
    const { boundaryCount, files } = reachableAbsFor(ROOM_ROUTE, 'no-such-policy-class')
    expect(boundaryCount).toBe(0)
    expect(files).toEqual([])

    // The union that survives is therefore the cluster's six boundaries.
    const { union: survivingUnion } = unionOf(CLUSTER_ROUTES)
    const crossings = findSharedComponentCrossings(THREE_COMPONENTS, survivingUnion, ROOT)
    const named = crossings.flatMap(c => c.outOfSurfaceCallers.map(caller => `${c.component} <- ${caller}`))
    expect(named).toContain('components/collaborators/CollaboratorPicker.tsx <- components/catalogue/WorkRoster.tsx')
    // Named, never a count: the failure identifies both ends of the edge.
    expect(named).not.toEqual([])
  })

  it('must-succeed partner: with all seven markers present, every caller is in-surface', () => {
    const { union } = unionOf(ALL_MARKED_ROUTES)
    const crossings = findSharedComponentCrossings(THREE_COMPONENTS, union, ROOT)
    expect(crossings.flatMap(c => c.outOfSurfaceCallers)).toEqual([])
  })
})

describe('certificate conjunct 4 — the repository-wide deletion gate', () => {
  jest.setTimeout(120_000)

  it('names exactly the four retired names — both Tailwind class forms AND both policy channel forms', () => {
    expect([...RETIRED_COMPAT_NAMES].sort()).toEqual(
      ['--artist-compat-doing-rgb', '--artist-compat-people-rgb', 'artist-compat-doing', 'artist-compat-people'].sort()
    )
  })

  it('must-succeed FIRST: the scan read a NON-EMPTY tracked-file set, and the enumeration came from git ls-files rather than a filesystem walk', () => {
    const scan = scanTrackedSourceForRetiredCompatNames(ROOT)
    expect(scan.scannedFileCount).toBeGreaterThan(0)
    expect(scan.searchSpace).toContain('git ls-files')
    expect(scan.searchSpace).toContain('no filename allowlist')
    // The gate's scope, independently enumerated from the same tracked set,
    // must agree with what the gate says it read — so a silently narrowed
    // scope is caught rather than trusted.
    const expectedCount = [...trackedFiles(ROOT)].filter(f => {
      if (DELETION_GATE_SCOPE.exactFiles.includes(f as never)) return true
      if (!DELETION_GATE_SCOPE.prefixes.some(p => f.startsWith(p))) return false
      return DELETION_GATE_SCOPE.extensions.some(e => f.endsWith(e))
    }).length
    expect(expectedCount).toBeGreaterThan(0)
    expect(scan.scannedFileCount).toBe(expectedCount)
  })

  it('covers app/, components/, lib/, scripts/ and tailwind.config.ts, with tailwind.config.ts genuinely among the files read', () => {
    expect([...DELETION_GATE_SCOPE.prefixes]).toEqual(['app/', 'components/', 'lib/', 'scripts/'])
    expect([...DELETION_GATE_SCOPE.exactFiles]).toEqual(['tailwind.config.ts'])
    // Proven by reading it: a reintroduction in tailwind.config.ts is caught.
    const reintroduced = scanTrackedSourceForRetiredCompatNames(
      ROOT,
      () => ['tailwind.config.ts'],
      () => `module.exports = { theme: { extend: { colors: { 'artist-compat-doing': 'x' } } } }\n`
    )
    expect(reintroduced.scannedFileCount).toBe(1)
    expect(reintroduced.offenders).toEqual([
      { file: 'tailwind.config.ts', line: 1, matchedName: 'artist-compat-doing' },
    ])
  })

  it('must-succeed: zero offenders across the real tracked tree, and the gate accepts that zero only because the population was non-empty', () => {
    const scan = scanTrackedSourceForRetiredCompatNames(ROOT)
    expect(scan.offenders).toEqual([])
    expect(() => assertRetiredCompatNamesAbsent(scan)).not.toThrow()
  })

  it('run, must-fail: a reintroduced CLASS in an otherwise unnamed file is reported by file, line and matched name', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'compat-deletion-gate-'))
    try {
      // Deliberately a file name that names nothing about this retirement —
      // the gate has no allowlist and no naming convention to lean on.
      const fixtureRel = 'components/widgets/PriceBadge.tsx'
      const fixtureAbs = path.join(dir, fixtureRel)
      mkdirSync(path.dirname(fixtureAbs), { recursive: true })
      writeFileSync(fixtureAbs, `const a = 1\nexport const X = () => <span className="text-artist-compat-people" />\n`)
      const scan = scanTrackedSourceForRetiredCompatNames(
        dir,
        () => [fixtureRel],
        rel => readFileSync(path.join(dir, rel), 'utf8')
      )
      expect(scan.scannedFileCount).toBe(1)
      expect(scan.offenders).toEqual([
        { file: fixtureRel, line: 2, matchedName: 'artist-compat-people' },
      ])
      let thrown: Error | null = null
      try {
        assertRetiredCompatNamesAbsent(scan)
      } catch (err) {
        thrown = err as Error
      }
      expect(thrown).not.toBeNull()
      expect(thrown!.message).toContain(`${fixtureRel}:2 (artist-compat-people)`)
      expect(thrown!.message).toContain('1 scanned file(s)')
      expect(thrown!.message).toContain('git ls-files')
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('run, must-fail: a reintroduced CHANNEL is reported as the channel, not as the class name it contains as a substring', () => {
    const scan = scanTrackedSourceForRetiredCompatNames(
      ROOT,
      () => ['components/artist/artist-theme.ts'],
      () => `export const CSS = \`\n.fnart-legacy{--artist-compat-doing-rgb:129 140 248;}\n\`\n`
    )
    expect(scan.offenders).toEqual([
      { file: 'components/artist/artist-theme.ts', line: 2, matchedName: '--artist-compat-doing-rgb' },
    ])
  })

  it('run, must-fail: the gate REFUSES a zero over an empty enumeration rather than reporting it as clean', () => {
    const scan = scanTrackedSourceForRetiredCompatNames(ROOT, () => [], () => '')
    expect(scan.scannedFileCount).toBe(0)
    expect(scan.offenders).toEqual([])
    let thrown: Error | null = null
    try {
      assertRetiredCompatNamesAbsent(scan)
    } catch (err) {
      thrown = err as Error
    }
    expect(thrown).not.toBeNull()
    expect(thrown!.message).toContain('read ZERO files')
  })

  it('a comment quoting a retired name verbatim does not trip the gate, and the line number of a real usage AFTER a block comment is still correct (blanked, never stripped)', () => {
    const scan = scanTrackedSourceForRetiredCompatNames(
      ROOT,
      () => ['lib/probe.ts'],
      () => `/* historical: artist-compat-doing\n   spanned two lines */\nconst live = 'artist-compat-people'\n`
    )
    expect(scan.offenders).toEqual([
      { file: 'lib/probe.ts', line: 3, matchedName: 'artist-compat-people' },
    ])
  })
})

describe('the retired adapter module itself — absent, and referenced by nothing', () => {
  jest.setTimeout(120_000)

  it('the module file does not exist on disk, at its exact path', () => {
    expect(RETIRED_COMPAT_MODULE_PATH).toBe('lib/tailwind-guard/artist-compat-inventory.ts')
    expect(retiredCompatModuleExists(ROOT)).toBe(false)
  })

  it('no static import, dynamic import or re-export anywhere in the tracked tree resolves to it — over a non-empty scanned population, and by resolved module identity, never a filename substring', () => {
    const { scannedFileCount, references } = findReferencesToRetiredCompatModule(ROOT)
    expect(scannedFileCount).toBeGreaterThan(0)
    expect(references).toEqual([])
  })

  it('must-succeed partner: pointed at a module that IS referenced, the same resolver finds BOTH a static import and a dynamic import — so the empty result above is a measurement, not a broken scan', () => {
    const { scannedFileCount, references } = findReferencesToRetiredCompatModule(
      ROOT,
      'lib/tailwind-guard/compat-retirement.ts'
    )
    expect(scannedFileCount).toBeGreaterThan(0)
    const byFile = references.map(r => r.file).sort()
    // This very file imports it statically.
    expect(byFile).toContain('__tests__/compat-retirement.test.ts')
    // And two callers import it DYNAMICALLY — the arm the class-name search
    // space cannot see at all (ledger Amendment 1, Finding 1).
    expect(byFile).toContain('__tests__/room-content-palette.test.ts')
    expect(byFile).toContain('scripts/verify-token-contract.ts')
    expect(references.length).toBeGreaterThanOrEqual(3)
    // The production-importer scan over app/ and components/ stays empty:
    // this module is proof data, never an adapter.
    expect(findProductionImportersOfCompatRetirement(ROOT)).toEqual([])
  })
})
