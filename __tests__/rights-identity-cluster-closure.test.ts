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
import * as ts from 'typescript'
import {
  findPortalsInReachableGraph,
  classifySpecifier,
  findLegacyUsages,
  blankCommentsPreservingPositions,
  resolveLocalSpecifier,
  buildSurfaceClosureReport,
  type SurfaceClosureReport,
} from '@/lib/tailwind-guard/surface-closure'
import {
  CLASSIFICATIONS,
  FORBIDDEN_CLASSIFICATION,
  CLUSTER_POLICY_CLASS,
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
const CLOSURE_REPORT_PATH = '.planning/phases/42.3-the-rights-and-identity-cluster/42.3-CLOSURE-REPORT.md'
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

  it('MUST-SUCCEED PARTNER: the committed closure report prints the forbidden label in its own legend AND returns zero rows under the same row-shaped predicate — and its 79 classified rows are exactly the live symmetric difference, not a re-typed table', () => {
    const abs = path.join(process.cwd(), CLOSURE_REPORT_PATH)
    expect(existsSync(abs)).toBe(true)
    const report = readFileSync(abs, 'utf8')
    expect(report).toContain(FORBIDDEN_CLASSIFICATION)
    expect(forbiddenClassificationRows(report)).toEqual([])
    // Every classified file in the live difference carries a row in the
    // report, so the document cannot drift into claiming a smaller
    // population than the one that was measured.
    const missingRows = difference.filter(e => !report.includes(`| \`${e.file}\` | ${e.classification} |`))
    expect(missingRows.map(e => e.file)).toEqual([])
    // The report writes the classification column UNBACKTICKED so the
    // literal inherited grep form is discriminating over it too.
    expect(report).not.toMatch(new RegExp(`\\| *\`${FORBIDDEN_CLASSIFICATION}\``))
  })

  // UPDATED 2026-12-21. This arm was written while Task 4 was outstanding and
  // asserted §6 carried the PENDING sentence and nothing stronger. Task 4 is now
  // resolved — as an owner WAIVER, not as a performed review — so the state it
  // guarded no longer exists. The control's PURPOSE is unchanged and is what is
  // re-expressed here: §6 must never claim the visual review happened. It is
  // deliberately not loosened to "contains one of several sentences": the exact
  // closing sentence is pinned, and the three forbidden overclaims are named.
  it('the closure report records the visual gate as WAIVED and never as performed or passed', () => {
    const report = readFileSync(path.join(process.cwd(), CLOSURE_REPORT_PATH), 'utf8')

    // The exact closing sentence, pinned.
    expect(report).toContain(
      'Automated palette closure complete; owner visual verification WAIVED 2026-12-21, not performed.'
    )
    // The waiver must be stated as a waiver, with the owner named as its source.
    expect(report).toContain('OWNER DECISION 2026-12-21: the visual gate is WAIVED, not satisfied.')

    // Must-fail direction: the superseded pending sentence must be GONE, so the
    // report cannot simultaneously claim pending and waived.
    expect(report).not.toContain('owner visual verification pending.')

    // The three overclaims this arm exists to refuse. None may appear.
    for (const forbidden of [
      'visual verification complete',
      'visual gate green',
      'all eighteen pass',
    ]) {
      expect(report.toLowerCase()).not.toContain(forbidden.toLowerCase())
    }

    // Non-vacuity: the two items the phase's own plan says no computed check can
    // answer must still be named as unverified, so a future edit cannot quietly
    // drop them from the record while leaving the sentences above intact.
    expect(report).toContain('Item 13')
    expect(report).toContain('Item 18')
  })
})

// ─── Mutation proofs (42.3-05 Task 2) ────────────────────────────────────
//
// All seven inherited proofs, plus this cluster's branch-coverage pair,
// RUN against THIS surface. Citing 42.2's runs does not discharge them: a
// proof run against a different graph proves something about that graph.
//
// Every mutation touches a REAL tracked file, asserts, then restores the
// exact original content captured BEFORE the write, in a `finally`.
// Deliberately NOT `git checkout --`: that restores to HEAD, not to
// "before my mutation", and in 42.3-04b it silently reverted that task's
// own uncommitted edits along with the mutation.

function withRestoredFile(relPath: string, mutate: (original: string) => string, run: () => void) {
  const abs = path.join(process.cwd(), relPath)
  const original = readFileSync(abs, 'utf8')
  try {
    const mutated = mutate(original)
    expect(mutated).not.toBe(original) // the mutation must actually mutate
    writeFileSync(abs, mutated)
    run()
  } finally {
    writeFileSync(abs, original)
    // Positive restore assertion, never assumed (42.3-04b's near-miss).
    expect(readFileSync(abs, 'utf8')).toBe(original)
  }
}

/** Replaces the className on ONE given 1-based line. The two
 * `split-sheets/[id]` markers carry byte-identical className strings, so a
 * `String.replace` would always hit the first (the initiator branch) and
 * silently never test the read-only branch. */
function removePolicyClassOnLine(original: string, line: number): string {
  const lines = original.split('\n')
  const index = line - 1
  if (!lines[index] || !lines[index].includes(CLUSTER_POLICY_CLASS)) {
    throw new Error(`removePolicyClassOnLine: line ${line} does not carry "${CLUSTER_POLICY_CLASS}" — the mutation target moved, so this proof would have passed over nothing`)
  }
  lines[index] = lines[index].replace(`${CLUSTER_POLICY_CLASS} `, '')
  return lines.join('\n')
}

function reportFor(route: { entryModule: string; expectedMarkerCount: number; reachableFloor: number }): SurfaceClosureReport {
  return buildSurfaceClosureReport({
    surfaceId: CLUSTER_SURFACE_ID,
    entryModuleRelPath: route.entryModule,
    policyClassName: CLUSTER_POLICY_CLASS,
    expectedMarkerCount: route.expectedMarkerCount,
    reachableFloor: route.reachableFloor,
  })
}

// ─── The deepest reachable leaf, DERIVED BY BFS AT RUN TIME ──────────────
//
// Never hardcoded. A hardcoded leaf is a claim about a graph that may have
// moved; the whole point of proof 1 is that the gate names the real
// ordered import path from a real boundary.

/** Every static import/export-from edge of a module, resolved with the
 * gate's OWN exported resolver so this BFS follows the SAME edges the gate
 * followed rather than deriving the graph a second, possibly-inconsistent
 * way. Parsed with the TypeScript compiler API — never a regex pretending
 * to understand module syntax. Each edge carries the source LINE so a
 * mutation can target the exact statement. */
function staticLocalEdgesOf(relFile: string): { target: string; line: number; text: string }[] {
  const abs = path.join(process.cwd(), relFile)
  const text = readFileSync(abs, 'utf8')
  const sourceFile = ts.createSourceFile(
    abs,
    text,
    ts.ScriptTarget.Latest,
    true,
    abs.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS
  )
  const lines = text.split('\n')
  const out: { target: string; line: number; text: string }[] = []
  function visit(node: ts.Node) {
    if (
      (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) &&
      node.moduleSpecifier &&
      ts.isStringLiteral(node.moduleSpecifier)
    ) {
      const specifier = node.moduleSpecifier.text
      if (classifySpecifier(specifier) === 'local') {
        const resolved = resolveLocalSpecifier(specifier, path.dirname(abs), process.cwd())
        if (resolved) {
          const line = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile)).line + 1
          out.push({
            target: path.relative(process.cwd(), resolved).split(path.sep).join('/'),
            line,
            text: lines[line - 1],
          })
        }
      }
    }
    ts.forEachChild(node, visit)
  }
  visit(sourceFile)
  return out
}

function staticLocalImportsOf(relFile: string): string[] {
  return staticLocalEdgesOf(relFile).map(e => e.target)
}

function bfsFromBoundaries(): { depth: Map<string, number>; parent: Map<string, string | null> } {
  const depth = new Map<string, number>()
  const parent = new Map<string, string | null>()
  const queue: string[] = []
  for (const route of routes) {
    depth.set(route.entryModule, 0)
    parent.set(route.entryModule, null)
    queue.push(route.entryModule)
  }
  while (queue.length > 0) {
    const file = queue.shift()!
    for (const next of staticLocalImportsOf(file)) {
      if (depth.has(next)) continue
      depth.set(next, depth.get(file)! + 1)
      parent.set(next, file)
      queue.push(next)
    }
  }
  return { depth, parent }
}

const { depth: bfsDepth, parent: bfsParent } = bfsFromBoundaries()
const bfsCoveredUnion = liveUnion.reachableFromBoundary.filter(f => bfsDepth.has(f))
const deepestDepth = Math.max(...bfsCoveredUnion.map(f => bfsDepth.get(f)!))
/** Tie broken by sorted path so the derivation is deterministic across runs
 * without becoming a hardcoded name. */
const DEEPEST_LEAF = bfsCoveredUnion.filter(f => bfsDepth.get(f) === deepestDepth).sort()[0]
/** The mid-graph module whose one static import reaches the deepest leaf —
 * also derived, from the same BFS parent pointers. */
const MID_GRAPH_MODULE = bfsParent.get(DEEPEST_LEAF)!
/** The route whose boundary walk reaches the derived leaf, so the mutation
 * is asserted against a gate run that actually contains it. */
const LEAF_ROUTE = routes.find(r => {
  const report = liveReports.find(x => x.entryPoint.module === r.entryModule)!
  return report.reachableFromBoundary.includes(DEEPEST_LEAF)
})!

describe('42.3-05 Task 2 — the BFS derivation itself, before any mutation depends on it', () => {
  it('the BFS covers the entire union, so the derived leaf is a real member of the claimed population rather than a file the BFS happened to see', () => {
    expect(bfsCoveredUnion).toHaveLength(liveUnion.reachableFromBoundary.length)
    expect(liveUnion.reachableFromBoundary).toContain(DEEPEST_LEAF)
    expect(liveUnion.reachableFromBoundary).toContain(MID_GRAPH_MODULE)
    expect(deepestDepth).toBeGreaterThan(2)
    // eslint-disable-next-line no-console
    console.log('[BFS derivation]', JSON.stringify({ deepestDepth, DEEPEST_LEAF, MID_GRAPH_MODULE, route: LEAF_ROUTE.entryModule }))
  })
})

describe('42.3-05 Task 2 — mutation proof 1/2: the BFS-derived deepest reachable leaf, injected then restored', () => {
  it('proof 1: injecting a legacy key into the derived deepest leaf fails the gate, naming the FILE, the TOKEN, and the ORDERED import path from the boundary', () => {
    withRestoredFile(
      DEEPEST_LEAF,
      original => `${original}\nexport const __mutation_probe__ = 'border-hairstrong'\n`,
      () => {
        const report = reportFor(LEAF_ROUTE)
        expect(report.passed).toBe(false)
        expect(report.failReason).toContain('non-empty undeferred intersection')
        expect(report.failReason).toContain(DEEPEST_LEAF)
        expect(report.failReason).toContain('hairstrong')
        const site = Object.keys(report.importPaths).find(s => s.startsWith(`${DEEPEST_LEAF}:`))
        expect(site).toBeDefined()
        const importPath = report.importPaths[site!]
        expect(importPath[0]).toBe(LEAF_ROUTE.entryModule)
        expect(importPath[importPath.length - 1]).toBe(DEEPEST_LEAF)
        expect(importPath.length).toBeGreaterThan(2)
        // eslint-disable-next-line no-console
        console.log('[mutation proof 1 output]', JSON.stringify({ failReason: report.failReason, importPath }, null, 2))
      }
    )
  })

  it('proof 2: restoring the same leaf makes every route gate pass again, and the union intersection is empty again', () => {
    const reports = clusterRouteReports(routes)
    expect(reports.every(r => r.passed)).toBe(true)
    expect(computeClusterUnion(reports).intersection).toEqual([])
    // eslint-disable-next-line no-console
    console.log('[mutation proof 2 output]', JSON.stringify({ allRoutesPassed: true, unionIntersection: [] }))
  })
})

describe('42.3-05 Task 2 — mutation proof 3: the unreachable sibling, BOTH halves', () => {
  // Derived, not hand-picked: the file the DIRECTORY walk found (so it
  // shares a folder with this surface), which the union does NOT reach, and
  // which carries real legacy usage today. The first such file in sorted
  // order, so the choice is reproducible.
  const directoryWalk = directoryWalkEnumeration(clusterComponentDirectories(liveUnion.reachableFromBoundary))
  const boundary = new Set(liveUnion.reachableFromBoundary)
  const UNREACHABLE_SIBLING = directoryWalk
    .filter(f => !boundary.has(f) && !/\.test\.tsx?$/.test(f))
    .find(f => findLegacyUsages(blankCommentsPreservingPositions(readFileSync(path.join(process.cwd(), f), 'utf8'))).length > 0)!

  it('half 1 — the union\'s boundary walk never reaches the sibling, so it cannot appear in the intersection at all (scoping, not blindness)', () => {
    expect(UNREACHABLE_SIBLING).toBeDefined()
    expect(liveUnion.reachableFromBoundary).not.toContain(UNREACHABLE_SIBLING)
    expect(liveUnion.intersection.some(c => c.site.startsWith(`${UNREACHABLE_SIBLING}:`))).toBe(false)
  })

  it('half 2 — the SAME file, scanned directly by the identical findLegacyUsages the gate uses, still finds real legacy usage. Half 1 alone is satisfied by a blind walk; half 2 alone is satisfied by a file nobody claimed', () => {
    const usages = findLegacyUsages(
      blankCommentsPreservingPositions(readFileSync(path.join(process.cwd(), UNREACHABLE_SIBLING), 'utf8'))
    )
    expect(usages.length).toBeGreaterThan(0)
    // eslint-disable-next-line no-console
    console.log('[mutation proof 3 output]', JSON.stringify({ sibling: UNREACHABLE_SIBLING, reachableFromBoundary: false, directScanUsages: usages }, null, 2))
  })
})

describe('42.3-05 Task 2 — mutation proof 4: edge removal, and the three disguises', () => {
  // The exact edge statement, derived from the same parse the BFS used.
  const EDGE = staticLocalEdgesOf(MID_GRAPH_MODULE).find(e => e.target === DEEPEST_LEAF)!

  it('removing the mid-graph module\'s import of the derived leaf fails a POPULATION assertion — the reachable count drops below its committed floor — rather than a smaller set silently passing', () => {
    expect(EDGE).toBeDefined()
    expect(EDGE.text).toContain('import')
    withRestoredFile(
      MID_GRAPH_MODULE,
      original => original.replace(`${EDGE.text}\n`, ''),
      () => {
        const report = reportFor(LEAF_ROUTE)
        expect(report.passed).toBe(false)
        expect(report.failReason).toContain('reachable set below committed floor')
        // eslint-disable-next-line no-console
        console.log('[mutation proof 4a (edge removal) output]', report.failReason)
      }
    )
  })

  it('restoring the removed edge makes the gate pass again — proof 4 is not a permanent regression', () => {
    expect(reportFor(LEAF_ROUTE).passed).toBe(true)
  })

  it('disguise 1/3 — a dynamic import() with a computed (non-string-literal) specifier fails as an unresolved edge, never silently, and the node: widening did not weaken it', () => {
    withRestoredFile(
      MID_GRAPH_MODULE,
      original => `${original}\nexport const __disguise1 = (p: string) => import(p)\n`,
      () => {
        const report = reportFor(LEAF_ROUTE)
        expect(report.passed).toBe(false)
        expect(report.failReason).toContain('unresolved import edge')
        expect(report.failReason).toContain('non-string-literal')
        // eslint-disable-next-line no-console
        console.log('[mutation proof 4b (disguise 1/3: computed specifier) output]', report.failReason)
      }
    )
  })

  it('disguise 2/3 — a re-export pointing at a file that does not exist on disk fails as an unresolved edge naming the specifier', () => {
    withRestoredFile(
      MID_GRAPH_MODULE,
      original => `${original}\nexport { nothing } from '@/lib/profile/__nonexistent_barrel__'\n`,
      () => {
        const report = reportFor(LEAF_ROUTE)
        expect(report.passed).toBe(false)
        expect(report.failReason).toContain('unresolved import edge')
        expect(report.failReason).toContain('__nonexistent_barrel__')
        // eslint-disable-next-line no-console
        console.log('[mutation proof 4c (disguise 2/3: re-export barrel) output]', report.failReason)
      }
    )
  })

  it('disguise 3/3 — a dynamic import() with a template-literal specifier fails as an unresolved edge', () => {
    withRestoredFile(
      MID_GRAPH_MODULE,
      // eslint-disable-next-line no-template-curly-in-string
      original => `${original}\nexport const __disguise3 = (n: string) => import(\`./\${n}\`)\n`,
      () => {
        const report = reportFor(LEAF_ROUTE)
        expect(report.passed).toBe(false)
        expect(report.failReason).toContain('unresolved import edge')
        expect(report.failReason).toContain('non-string-literal')
        // eslint-disable-next-line no-console
        console.log('[mutation proof 4d (disguise 3/3: template-literal specifier) output]', report.failReason)
      }
    )
  })

  it('the node: widening (42.3-02a) is narrow, confirmed against each disguise shape: only a bare node:<name> classifies external', () => {
    expect(classifySpecifier('node:crypto')).toBe('external')
    expect(classifySpecifier('node: crypto')).toBe('unknown')
    expect(classifySpecifier('data:text/javascript')).toBe('unknown')
    // eslint-disable-next-line no-template-curly-in-string
    expect(classifySpecifier('./${n}')).toBe('local')
    expect(classifySpecifier('${n}')).toBe('unknown')
  })
})

describe('42.3-05 Task 2 — mutation proof 5, Half A (structural): two marker mutations, two DIFFERENT reasons', () => {
  const singleMarkerRoute = routes.find(r => r.expectedMarkerCount === 1)!
  const twoMarkerRoute = routes.find(r => r.expectedMarkerCount === 2)!

  it('a SINGLE-marker route with its marker removed fails with the MISSING-SCOPE-MARKER reason specifically — never the empty-reachable-set reason — and makes NO claim about the intersection, because there is no boundary to compute one over', () => {
    const line = liveReports.find(r => r.entryPoint.module === singleMarkerRoute.entryModule)!.entryPoint.markedElementLine
    withRestoredFile(
      singleMarkerRoute.entryModule,
      original => removePolicyClassOnLine(original, line),
      () => {
        const report = reportFor(singleMarkerRoute)
        expect(report.passed).toBe(false)
        expect(report.failReason).toContain('missing-scope-marker')
        expect(report.failReason).not.toContain('empty reachable set')
        expect(report.intersection).toEqual([])
        expect(report.boundaries).toEqual([])
        // eslint-disable-next-line no-console
        console.log('[mutation proof 5 Half A (single-marker route) output]', report.failReason)
      }
    )
  })

  it('split-sheets/[id] with ONE of its two markers removed fails with the marker-COUNT reason instead, naming both numbers — a textually distinct reason for a different mutation', () => {
    const boundaries = liveReports.find(r => r.entryPoint.module === twoMarkerRoute.entryModule)!.boundaries
    withRestoredFile(
      twoMarkerRoute.entryModule,
      original => removePolicyClassOnLine(original, boundaries[0].markedElementLine),
      () => {
        const report = reportFor(twoMarkerRoute)
        expect(report.passed).toBe(false)
        expect(report.failReason).toContain('boundary count mismatch')
        expect(report.failReason).toContain('declared 2 boundaries')
        expect(report.failReason).toContain('found 1 elements')
        expect(report.failReason).not.toContain('missing-scope-marker')
        // eslint-disable-next-line no-console
        console.log('[mutation proof 5 Half A (two-marker route, initiator branch) output]', report.failReason)
      }
    )
  })

  it('restoring both markers makes every route gate pass again', () => {
    expect(clusterRouteReports(routes).every(r => r.passed)).toBe(true)
  })
})

describe('42.3-05 Task 2 — portal mutations 6 and 7 (D-5), run against THIS surface', () => {
  it('proof 6: a portal inserted into a reachable leaf with an UNRESOLVABLE destination fails closed, named', () => {
    withRestoredFile(
      DEEPEST_LEAF,
      original =>
        [
          original,
          "import { createPortal } from 'react-dom'",
          'export function __mutationProbePortal(target: unknown) {',
          '  return createPortal(null, target as Element)',
          '}',
        ].join('\n'),
      () => {
        const report = reportFor(LEAF_ROUTE)
        expect(report.passed).toBe(false)
        expect(report.failReason).toContain('unresolved portal destination')
        expect(report.failReason).toContain(DEEPEST_LEAF)
        // eslint-disable-next-line no-console
        console.log('[mutation proof 6 (unresolvable portal) output]', report.failReason)
      }
    )
  })

  it('proof 7: a portal resolving to document.body PASSES and is named "outside" in the inventory — D-5: the inventory measures, it does not assume', () => {
    withRestoredFile(
      DEEPEST_LEAF,
      original =>
        [
          original,
          "import { createPortal } from 'react-dom'",
          'export function __mutationProbePortal2() {',
          '  return createPortal(null, document.body)',
          '}',
        ].join('\n'),
      () => {
        const report = reportFor(LEAF_ROUTE)
        expect(report.passed).toBe(true)
        const finding = report.portalInventory.find(p => p.site.startsWith(`${DEEPEST_LEAF}:`))
        expect(finding).toBeDefined()
        expect(finding!.destination).toBe('outside')
        // eslint-disable-next-line no-console
        console.log('[mutation proof 7 (document.body portal) output]', JSON.stringify(finding))
      }
    )
  })

  it('restoring the leaf returns the union\'s portal inventory to its measured zero', () => {
    const reports = clusterRouteReports(routes)
    expect(reports.every(r => r.passed)).toBe(true)
    expect(computeClusterUnion(reports).portalInventory).toEqual([])
  })
})

describe('42.3-05 Task 2 — proof 8, the branch-coverage pair this cluster adds (C-3\'s six-for-five)', () => {
  const twoMarkerRoute = routes.find(r => r.expectedMarkerCount === 2)!
  const boundaries = liveReports.find(r => r.entryPoint.module === twoMarkerRoute.entryModule)!.boundaries

  it('MUST-FAIL: removing the marker from the read-only branch\'s root ALONE fails, rather than passing on the initiator branch\'s marker — which is why a gate finding one marker string somewhere in the route file would have been insufficient', () => {
    // The read-only branch is the SECOND marked element; both carry
    // byte-identical className strings, so the mutation is applied by LINE.
    const readOnlyLine = boundaries[1].markedElementLine
    expect(readOnlyLine).toBeGreaterThan(boundaries[0].markedElementLine)
    withRestoredFile(
      twoMarkerRoute.entryModule,
      original => removePolicyClassOnLine(original, readOnlyLine),
      () => {
        const report = reportFor(twoMarkerRoute)
        expect(report.passed).toBe(false)
        expect(report.failReason).toContain('boundary count mismatch')
        expect(report.failReason).toContain('found 1 elements')
        // The surviving marker is the initiator's: a gate asserting mere
        // presence would have found it and passed.
        const survivingSource = readFileSync(path.join(process.cwd(), twoMarkerRoute.entryModule), 'utf8')
        expect(survivingSource.split('\n')[boundaries[0].markedElementLine - 1]).toContain(CLUSTER_POLICY_CLASS)
        // eslint-disable-next-line no-console
        console.log('[mutation proof 8 (read-only branch marker removed) output]', report.failReason)
      }
    )
  })

  it('MUST-SUCCEED PARTNER: with both markers present the route passes and the report names BOTH boundaries separately, each with its own line, its own scope owner and its own reachable set — neither branch covered only by the other\'s', () => {
    const report = reportFor(twoMarkerRoute)
    expect(report.passed).toBe(true)
    expect(report.boundaries).toHaveLength(2)
    const [initiator, readOnly] = report.boundaries
    expect(initiator.markedElementLine).not.toBe(readOnly.markedElementLine)
    expect(initiator.scopeOwner).not.toBe(readOnly.scopeOwner)
    expect(initiator.reachableFromBoundary).not.toEqual(readOnly.reachableFromBoundary)
    expect(initiator.reachableFromBoundary.length).toBeGreaterThan(0)
    expect(readOnly.reachableFromBoundary.length).toBeGreaterThan(0)
    // eslint-disable-next-line no-console
    console.log(
      '[mutation proof 8 must-succeed partner output]',
      JSON.stringify(
        report.boundaries.map(b => ({ scopeOwner: b.scopeOwner, reachableFromBoundaryCount: b.reachableFromBoundary.length })),
        null,
        2
      )
    )
  })
})
