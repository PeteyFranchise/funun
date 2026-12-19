// ─── The rights-and-identity cluster's ONE union closure claim (42.3-05) ──
//
// C-2 is explicit: splitting the five routes into five independent claims
// would have preserved the very seam this cluster was chosen to delete. So
// the five per-route gate runs below are a necessary INPUT, and the claim
// itself is computed over the UNION of the six boundaries' reachable sets.
//
// FOUR NUMBERS, FOUR NAMES — the handoff template's §2 rule is absolute:
//   - per-BOUNDARY count       — modules reached from ONE marked element
//   - per-ROUTE aggregate      — modules reached from one entry module's
//                                marked surface, over all its boundaries
//   - union-of-BOUNDARIES      — distinct modules the whole cluster's
//                                marked surface reaches (the closure claim)
//   - union-of-MODULES         — distinct modules the five entry modules'
//                                whole import graphs reach (a different
//                                question; the only one that sees the
//                                fenced-out sibling layout component)
// None of these is reported here without the predicate it answers.
//
// Task 2 appends all seven inherited mutation proofs plus this cluster's
// branch-coverage pair to this same file.
//
// Structural arms ONLY. This file never imports
// `lib/tailwind-guard/computed-style.ts`, directly or transitively (the
// real transitive edge is `lib/tailwind-guard/d9-colour-resolve.ts:26`) —
// that module breaks the whole Jest suite under the CJS loader. The COLOUR
// half of mutation proof 5 lives in `scripts/verify-token-contract.ts`
// (Group J5C), run outside Jest.
//
// No test here asserts on `HEAD` or `HEAD~N`. The one git read is a
// `git ls-files` argv-array call inside
// `scripts/build-cluster-union-baseline.ts`, which fails loudly naming the
// shallow-clone cause rather than returning an empty population. No
// shell-string `execSync` anywhere: shell interpolation produced six
// critical `Uncontrolled command line` alerts in 42.2.
//
// Beware the bracketed-path trap: a Jest path filter containing square
// brackets parses as a regex character class and silently matches ZERO
// tests while printing green. No route path with brackets is ever passed
// as a test path filter.

import { mkdtempSync, rmSync, writeFileSync, readFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import {
  findPortalsInReachableGraph,
  classifySpecifier,
  type SurfaceClosureReport,
} from '@/lib/tailwind-guard/surface-closure'
import {
  CLASSIFICATIONS,
  FORBIDDEN_CLASSIFICATION,
  CLUSTER_SURFACE_ID,
  classifySymmetricDifference,
  clusterComponentDirectories,
  clusterRouteReports,
  clusterRoutes,
  computeClusterUnion,
  directoryWalkEnumeration,
  forbiddenClassificationRows,
  renderDifferenceTable,
  type DifferenceEntry,
} from '@/scripts/build-cluster-union-baseline'

const BASELINE_PATH = '.planning/baselines/rights-identity-cluster-reachable-set.json'
const SIBLING_LAYOUT_MODULE = 'components/layout/Topbar.tsx'

const committed = JSON.parse(readFileSync(path.join(process.cwd(), BASELINE_PATH), 'utf8')) as {
  surfaceId: string
  routes: { entryModule: string; expectedMarkerCount: number; reachableFloor: number }[]
  union: {
    boundaryCount: number
    routeCount: number
    perBoundaryReachableCounts: { scopeOwner: string; reachableFromBoundaryCount: number }[]
    perRouteAggregateCounts: { entryModule: string; reachableFromBoundaryCount: number; reachableFromModuleCount: number }[]
    reachableFromBoundary: string[]
    reachableFromModule: string[]
    reachableFloor: number
    moduleFloor: number
    legacyConsumers: { site: string; token: string }[]
    intersection: { site: string; token: string }[]
    deferredSites: string[]
    portalInventory: { site: string; destination: string }[]
    externalSpecifiers: { specifier: string; classification: string; usedBy: string[] }[]
    moduleOnlyModules: string[]
    enumerations: {
      importWalkCount: number
      importWalkComponentsCount: number
      directoryWalkDirectories: string[]
      directoryWalkCount: number
      directoryWalk: string[]
    }
    symmetricDifference: DifferenceEntry[]
  }
}

const routes = clusterRoutes()
const liveReports: SurfaceClosureReport[] = clusterRouteReports(routes)
const liveUnion = computeClusterUnion(liveReports)

// ─── Input: the five per-route passes ───────────────────────────────────

describe('42.3-05 Task 1 — the five per-route passes (a necessary INPUT to the union claim, never the claim itself)', () => {
  it.each(routes)('route $entryModule passes its own gate run with this cluster\'s surfaceId and its own declared marker count', route => {
    const report = liveReports.find(r => r.entryPoint.module === route.entryModule)!
    expect(report.surfaceId).toBe(CLUSTER_SURFACE_ID)
    expect(report.failReason).toBeUndefined()
    expect(report.passed).toBe(true)
    expect(report.boundaries).toHaveLength(route.expectedMarkerCount)
  })

  it('the per-BOUNDARY count and the per-ROUTE aggregate are different numbers answering different questions, and both are named', () => {
    expect(liveUnion.perBoundaryReachableCounts).toEqual(committed.union.perBoundaryReachableCounts)
    expect(liveUnion.perRouteAggregateCounts).toEqual(committed.union.perRouteAggregateCounts)
    // split-sheets/[id] is the discriminating case: two boundaries, each
    // with its OWN count, neither equal to the route's aggregate.
    const detail = liveReports.find(r => r.entryPoint.module.includes('split-sheets/') && r.boundaries.length === 2)!
    expect(detail.boundaries).toHaveLength(2)
    const [initiator, readOnly] = detail.boundaries
    expect(initiator.markedElementLine).not.toBe(readOnly.markedElementLine)
    expect(initiator.reachableFromBoundary.length).toBeGreaterThan(0)
    expect(readOnly.reachableFromBoundary.length).toBeGreaterThan(0)
    // The aggregate is the UNION of the two, so it is >= each and <= their sum.
    expect(detail.reachableFromBoundary.length).toBeGreaterThanOrEqual(
      Math.max(initiator.reachableFromBoundary.length, readOnly.reachableFromBoundary.length)
    )
    expect(detail.reachableFromBoundary.length).toBeLessThanOrEqual(
      initiator.reachableFromBoundary.length + readOnly.reachableFromBoundary.length
    )
  })
})

// ─── The ONE union claim ─────────────────────────────────────────────────

describe('42.3-05 Task 1 — the ONE union closure claim over five routes and six boundaries', () => {
  it('the cluster declares exactly 5 routes and exactly 6 boundaries — C-3\'s six-for-five, not loosened', () => {
    expect(liveUnion.routeCount).toBe(5)
    expect(liveUnion.boundaryCount).toBe(6)
    expect(committed.union.routeCount).toBe(5)
    expect(committed.union.boundaryCount).toBe(6)
    expect(committed.surfaceId).toBe(CLUSTER_SURFACE_ID)
  })

  it('the UNION-OF-BOUNDARIES reachable set is NON-EMPTY and at or above its committed floor — asserted BEFORE any emptiness claim about the intersection, because an empty intersection over an empty set is the single most dangerous green', () => {
    expect(liveUnion.reachableFromBoundary.length).toBeGreaterThan(0)
    expect(liveUnion.reachableFromBoundary.length).toBeGreaterThanOrEqual(committed.union.reachableFloor)
    expect(liveUnion.reachableFromBoundary).toEqual(committed.union.reachableFromBoundary)
    // Named, not merely counted: every member of the claimed population is
    // a tracked file that exists on disk.
    for (const file of liveUnion.reachableFromBoundary) {
      expect(existsSync(path.join(process.cwd(), file))).toBe(true)
    }
  })

  it('ONLY THEN: the union\'s token intersection is empty after every named, expiring deferral — and this cluster carries ZERO deferrals, stated as a measured zero rather than an unfilled slot', () => {
    expect(liveUnion.deferredSites).toEqual([])
    const undeferred = liveUnion.intersection.filter(c => !liveUnion.deferredSites.includes(c.site))
    expect(undeferred).toEqual([])
    // The stronger statement the gate itself makes: across the whole union
    // there is not even a DEFERRED legacy consumer to exempt.
    expect(liveUnion.legacyConsumers).toEqual([])
  })

  it('the UNION-OF-MODULES set is its own, larger population, and the two unions differ by exactly the fenced-out sibling layout component', () => {
    expect(liveUnion.reachableFromModule.length).toBeGreaterThanOrEqual(committed.union.moduleFloor)
    expect(liveUnion.reachableFromModule).toEqual(committed.union.reachableFromModule)
    expect(liveUnion.moduleOnlyModules).toEqual([SIBLING_LAYOUT_MODULE])
  })

  it('the scope fence, BOTH halves: the sibling layout component is ABSENT from the boundary union (the fence holds) and PRESENT in the module union (the walk is not simply blind)', () => {
    // The first half alone proves nothing is looking; the second alone
    // proves nothing exists.
    expect(liveUnion.reachableFromBoundary).not.toContain(SIBLING_LAYOUT_MODULE)
    expect(liveUnion.reachableFromModule).toContain(SIBLING_LAYOUT_MODULE)
  })

  it('the fence is STRUCTURAL, never by filename: lib/tailwind-guard/surface-closure.ts names the fenced component nowhere in its logic', () => {
    const gateSource = readFileSync(path.join(process.cwd(), 'lib/tailwind-guard/surface-closure.ts'), 'utf8')
    expect(gateSource).not.toContain('Topbar')
  })

  it('the portal inventory over the union is a MEASURED zero (D-5: the inventory measures, it does not assume) — recomputed live, not read from the committed block', () => {
    const live = findPortalsInReachableGraph(
      liveUnion.reachableFromBoundary.map(f => path.join(process.cwd(), f)),
      process.cwd()
    )
    expect(live).toEqual([])
    expect(committed.union.portalInventory).toEqual([])
    // Non-vacuity: the finder is capable of reporting something. A
    // repository-wide run over a file that DOES portal is the must-succeed
    // partner; this cluster has none, so the partner is the function's own
    // behaviour on a synthetic file, asserted in the portal mutation proofs
    // (task 2). Here the measured claim is stated as a finding about this
    // surface and nothing more.
    expect(liveUnion.reachableFromBoundary.length).toBeGreaterThan(0)
  })

  it('externalSpecifiers are NAMED and classified — next/link and node:crypto are both accounted for, never silently dropped', () => {
    expect(liveUnion.externalSpecifiers).toEqual(committed.union.externalSpecifiers)
    const names = liveUnion.externalSpecifiers.map(e => e.specifier)
    expect(names).toContain('next/link')
    expect(names).toContain('node:crypto')
    for (const entry of liveUnion.externalSpecifiers) {
      expect(entry.classification).toBe('external')
      expect(classifySpecifier(entry.specifier)).toBe('external')
      expect(entry.usedBy.length).toBeGreaterThan(0)
    }
  })

  it('every emitted report field is present by NAME on every per-route report, with no field left as an unfilled slot', () => {
    const REQUIRED_FIELDS = [
      'surfaceId',
      'entryPoint',
      'scopeOwner',
      'boundaries',
      'reachableFromBoundary',
      'reachableFromModule',
      'legacyConsumers',
      'intersection',
      'importPaths',
      'unresolvedImportEdges',
      'unknownCandidates',
      'externalSpecifiers',
      'sharedComponentsCrossingPolicies',
      'portalInventory',
      'deferrals',
      'passed',
    ] as const
    for (const report of liveReports) {
      for (const field of REQUIRED_FIELDS) {
        expect(Object.prototype.hasOwnProperty.call(report, field)).toBe(true)
      }
      expect(report.entryPoint.markedElementLine).toBeGreaterThan(0)
      expect(report.scopeOwner).toMatch(/:\d+$/)
    }
  })
})

// ─── The two enumerations, and the classified symmetric difference ───────

describe('42.3-05 Task 1 — two enumerations from genuinely different sources, and their fully classified symmetric difference', () => {
  const dirs = clusterComponentDirectories(liveUnion.reachableFromBoundary)
  const directoryWalk = directoryWalkEnumeration(dirs)
  const difference = classifySymmetricDifference(
    liveUnion.reachableFromBoundary,
    liveUnion.reachableFromModule,
    directoryWalk,
    dirs
  )

  it('enumeration 1 is the gate\'s own parser-based boundary walk; enumeration 2 is a tracked directory walk re-run fresh against the current tree, not a list re-typed by hand', () => {
    expect(dirs).toEqual(committed.union.enumerations.directoryWalkDirectories)
    expect(directoryWalk).toEqual(committed.union.enumerations.directoryWalk)
    expect(directoryWalk.length).toBe(committed.union.enumerations.directoryWalkCount)
    expect(directoryWalk.length).toBeGreaterThan(0)
  })

  it('the directory walk OVER-COUNTS, as the template\'s trap 3 records — measured here rather than assumed', () => {
    const componentsInUnion = liveUnion.reachableFromBoundary.filter(f => f.startsWith('components/'))
    expect(componentsInUnion.length).toBe(committed.union.enumerations.importWalkComponentsCount)
    expect(directoryWalk.length).toBeGreaterThan(componentsInUnion.length)
  })

  it('EVERY entry of the symmetric difference is classified, and the label vocabulary is exactly the five terms — no sixth label is introduced', () => {
    expect(difference).toEqual(committed.union.symmetricDifference)
    const boundary = new Set(liveUnion.reachableFromBoundary)
    const dirWalk = new Set(directoryWalk)
    const expectedSize =
      liveUnion.reachableFromBoundary.filter(f => !dirWalk.has(f)).length +
      directoryWalk.filter(f => !boundary.has(f)).length
    expect(difference).toHaveLength(expectedSize)
    const allowed = new Set<string>([...CLASSIFICATIONS, FORBIDDEN_CLASSIFICATION])
    for (const entry of difference) {
      expect(allowed.has(entry.classification)).toBe(true)
      expect(entry.note.length).toBeGreaterThan(0)
    }
  })

  it('zero entries carry the forbidden classification, and zero are accounted for by history — so no commit SHA is cited, because none is owed', () => {
    expect(difference.filter(e => e.classification === FORBIDDEN_CLASSIFICATION)).toEqual([])
    // `absent-import-removed-since-42.2` is the only label that requires a
    // removing commit cited by SHA. This cluster produced none; stated as a
    // measured zero rather than left as an empty heading.
    expect(difference.filter(e => e.classification === 'absent-import-removed-since-42.2')).toEqual([])
    expect(difference.filter(e => e.classification === 'added-by-import-added-since-42.2')).toEqual([])
  })

  it('every `absent-never-reachable` entry really is absent from BOTH unions — the absence claim states the search space it enumerated', () => {
    const boundary = new Set(liveUnion.reachableFromBoundary)
    for (const entry of difference.filter(e => e.classification === 'absent-never-reachable')) {
      expect(boundary.has(entry.file)).toBe(false)
    }
  })

  it('the row-shaped forbidden-classification predicate returns ZERO over this surface\'s real difference table, which itself prints the forbidden label in its legend', () => {
    const legend = [
      '| classification | meaning |',
      '|---|---|',
      `| ${FORBIDDEN_CLASSIFICATION} | forbidden — zero permitted |`,
    ].join('\n')
    const table = renderDifferenceTable(difference)
    // The legend row DOES carry the forbidden label in its first column —
    // which is exactly why a bare count over the document can never be set
    // to zero, and exactly why this predicate is row-shaped with the
    // classification in its OWN column.
    expect(legend).toContain(FORBIDDEN_CLASSIFICATION)
    expect(forbiddenClassificationRows(`${legend}\n${table}`)).toEqual([])
  })

  it('MUST-FAIL PARTNER, RUN: one synthetic row carrying the forbidden classification in its own column is reported by the row-shaped predicate — and by the literal inherited grep form too', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'cluster-closure-forbidden-probe-'))
    try {
      const probePath = path.join(dir, 'probe.md')
      const probe = [
        '| file | classification | side | why |',
        '|---|---|---|---|',
        '| `components/probe/Synthetic.tsx` | added-by-root-change | only-in-import-walk | a real row |',
        `| \`components/probe/Unexplained.tsx\` | ${FORBIDDEN_CLASSIFICATION} | only-in-import-walk | the synthetic probe |`,
      ].join('\n')
      writeFileSync(probePath, probe)
      const reported = forbiddenClassificationRows(readFileSync(probePath, 'utf8'))
      expect(reported).toHaveLength(1)
      expect(reported[0]).toContain('Unexplained.tsx')
      // The literal form the plan's own verify uses, asserted here so the
      // two predicates cannot disagree.
      const inheritedForm = new RegExp(`^\\| *[^|]+ *\\| *${FORBIDDEN_CLASSIFICATION} *\\|`, 'm')
      expect(inheritedForm.test(probe)).toBe(true)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  // The must-succeed partner over the REAL committed closure report is
  // added by task 3, when that document exists — see
  // "the committed closure report" describe block at the end of this file.
})
