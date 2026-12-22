// ─── Regenerates the `union` block of
// `.planning/baselines/rights-identity-cluster-reachable-set.json` (42.3-05
// Task 1) ───────────────────────────────────────────────────────────────
//
// WHY A GENERATOR AND NOT A HAND-WRITTEN BLOCK: the committed union is
// asserted against a LIVE run by
// `__tests__/rights-identity-cluster-closure.test.ts`, which means a
// hand-typed set is a second claim about the same graph that can only ever
// go stale. This script computes it from the SAME
// `buildSurfaceClosureReport` the gate and the tests call — one
// implementation, one number, one name for each number.
//
// It does NOT touch the five per-route blocks (42.3-02a's own output,
// asserted by `__tests__/rights-identity-cluster-baseline.test.ts`); it
// reads them as the route list and rewrites only `union`.
//
// Run: npx tsx scripts/build-cluster-union-baseline.ts

import { readFileSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import path from 'node:path'
import {
  buildSurfaceClosureReport,
  findPortalsInReachableGraph,
  type SurfaceClosureReport,
} from '../lib/tailwind-guard/surface-closure'

const REPO_ROOT = process.cwd()
const BASELINE_PATH = path.join(REPO_ROOT, '.planning/baselines/rights-identity-cluster-reachable-set.json')
export const CLUSTER_SURFACE_ID = 'rights-identity-cluster'
export const CLUSTER_POLICY_CLASS = 'fnart-canon'

export type ClusterRoute = {
  entryModule: string
  expectedMarkerCount: number
  reachableFloor: number
}

export function clusterRoutes(): ClusterRoute[] {
  const baseline = JSON.parse(readFileSync(BASELINE_PATH, 'utf8')) as { routes: ClusterRoute[] }
  return baseline.routes.map(r => ({
    entryModule: r.entryModule,
    expectedMarkerCount: r.expectedMarkerCount,
    reachableFloor: r.reachableFloor,
  }))
}

/** One gate run per route, with THIS cluster's surfaceId and each route's
 * own declared marker count. A per-route pass is a necessary INPUT to the
 * union claim and is never the claim itself (C-2). */
export function clusterRouteReports(routes: ClusterRoute[] = clusterRoutes()): SurfaceClosureReport[] {
  return routes.map(route =>
    buildSurfaceClosureReport({
      surfaceId: CLUSTER_SURFACE_ID,
      entryModuleRelPath: route.entryModule,
      policyClassName: CLUSTER_POLICY_CLASS,
      expectedMarkerCount: route.expectedMarkerCount,
      reachableFloor: route.reachableFloor,
    })
  )
}

export type ClusterUnion = {
  /** Count of marked ELEMENTS across the cluster — six (C-3's six-for-five). */
  boundaryCount: number
  /** Count of entry MODULES — five. */
  routeCount: number
  /** Each boundary's own reachable-set size, named by its scope owner. The
   * per-BOUNDARY count: "how many modules does this one marked element
   * reach?" */
  perBoundaryReachableCounts: { scopeOwner: string; reachableFromBoundaryCount: number }[]
  /** Each route's aggregate across its own boundaries. The per-ROUTE
   * count: "how many modules does this entry module's marked surface
   * reach, over all of its boundaries?" Not summable — boundaries within a
   * route overlap. */
  perRouteAggregateCounts: { entryModule: string; reachableFromBoundaryCount: number; reachableFromModuleCount: number }[]
  /** The UNION-OF-BOUNDARIES count: "how many distinct modules does the
   * whole cluster's marked surface reach?" This is the closure claim's own
   * population. */
  reachableFromBoundary: string[]
  /** The UNION-OF-MODULES count: "how many distinct modules do the five
   * entry modules' whole import graphs reach?" A different question, and
   * the only one that sees the fenced-out sibling layout component. */
  reachableFromModule: string[]
  reachableFloor: number
  moduleFloor: number
  legacyConsumers: { site: string; token: string }[]
  intersection: { site: string; token: string }[]
  deferredSites: string[]
  portalInventory: { site: string; destination: string }[]
  externalSpecifiers: { specifier: string; classification: string; usedBy: string[] }[]
  moduleOnlyModules: string[]
}

export function computeClusterUnion(reports: SurfaceClosureReport[]): ClusterUnion {
  const boundarySet = new Set<string>()
  const moduleSet = new Set<string>()
  const legacyConsumers: { site: string; token: string }[] = []
  const intersection: { site: string; token: string }[] = []
  const deferredSites = new Set<string>()
  const externalBySpecifier = new Map<string, Set<string>>()

  for (const report of reports) {
    for (const f of report.reachableFromBoundary) boundarySet.add(f)
    for (const f of report.reachableFromModule) moduleSet.add(f)
    for (const c of report.legacyConsumers) legacyConsumers.push({ site: c.site, token: c.token })
    for (const c of report.intersection) intersection.push({ site: c.site, token: c.token })
    for (const d of report.deferrals) deferredSites.add(d.site)
    for (const e of report.externalSpecifiers) {
      if (!externalBySpecifier.has(e.specifier)) externalBySpecifier.set(e.specifier, new Set())
      for (const f of e.usedBy) externalBySpecifier.get(e.specifier)!.add(f)
    }
  }

  const reachableFromBoundary = [...boundarySet].sort()
  const reachableFromModule = [...moduleSet].sort()

  return {
    boundaryCount: reports.reduce((n, r) => n + r.boundaries.length, 0),
    routeCount: reports.length,
    perBoundaryReachableCounts: reports.flatMap(r =>
      r.boundaries.map(b => ({ scopeOwner: b.scopeOwner, reachableFromBoundaryCount: b.reachableFromBoundary.length }))
    ),
    perRouteAggregateCounts: reports.map(r => ({
      entryModule: r.entryPoint.module,
      reachableFromBoundaryCount: r.reachableFromBoundary.length,
      reachableFromModuleCount: r.reachableFromModule.length,
    })),
    reachableFromBoundary,
    reachableFromModule,
    reachableFloor: reachableFromBoundary.length,
    moduleFloor: reachableFromModule.length,
    legacyConsumers,
    intersection,
    deferredSites: [...deferredSites].sort(),
    portalInventory: findPortalsInReachableGraph(
      reachableFromBoundary.map(f => path.join(REPO_ROOT, f)),
      REPO_ROOT
    ),
    externalSpecifiers: [...externalBySpecifier]
      .map(([specifier, usedBy]) => ({ specifier, classification: 'external', usedBy: [...usedBy].sort() }))
      .sort((a, b) => a.specifier.localeCompare(b.specifier)),
    moduleOnlyModules: reachableFromModule.filter(f => !boundarySet.has(f)),
  }
}

// ─── Enumeration 2: the directory walk, scoped to tracked files ──────────
//
// A genuinely DIFFERENT source from the gate's import-graph walk. The
// template's own trap 3 records the method and its over-counting: files
// share a folder by convention, not by relationship. The directory list is
// DERIVED from the union itself (every `components/<dir>` the union
// actually reaches) rather than hand-typed, so a cluster that grows a new
// component directory cannot silently fall out of this enumeration.
//
// `git ls-files` only (template trap 4): `.claude/worktrees/` is a second,
// UNTRACKED checkout of this repository and must never enter any count.

export function clusterComponentDirectories(reachableFromBoundary: readonly string[]): string[] {
  return [
    ...new Set(
      reachableFromBoundary.filter(f => f.startsWith('components/')).map(f => f.split('/').slice(0, 2).join('/'))
    ),
  ].sort()
}

export function directoryWalkEnumeration(dirs: readonly string[], repoRoot: string = REPO_ROOT): string[] {
  if (dirs.length === 0) throw new Error('directoryWalkEnumeration: refusing to enumerate over an empty directory list')
  let out: string
  try {
    out = execFileSync('git', ['ls-files', '--', ...dirs], { cwd: repoRoot, encoding: 'utf8' })
  } catch (err) {
    throw new Error(
      `directoryWalkEnumeration: \`git ls-files\` failed for ${dirs.join(', ')} — if this is CI, confirm the checkout is not shallow (42.2 added fetch-depth: 0 at .github/workflows/quality.yml after three suites failed with "fatal: bad object"). Underlying: ${(err as Error).message}`
    )
  }
  const files = out.split('\n').filter(Boolean).filter(f => /\.(ts|tsx)$/.test(f))
  if (files.length === 0) throw new Error(`directoryWalkEnumeration: zero tracked .ts/.tsx files under ${dirs.join(', ')} — an empty population, never a clean answer`)
  return files.sort()
}

// ─── The five classification labels, and the forbidden sixth ────────────

export const CLASSIFICATIONS = [
  'added-by-root-change',
  'added-by-import-added-since-42.2',
  'absent-never-reachable',
  'absent-import-removed-since-42.2',
] as const
export const FORBIDDEN_CLASSIFICATION = 'UNEXPLAINED'
export type Classification = (typeof CLASSIFICATIONS)[number] | typeof FORBIDDEN_CLASSIFICATION

export type DifferenceEntry = { file: string; side: 'only-in-import-walk' | 'only-in-directory-walk'; classification: Classification; note: string }

/** Classifies EVERY entry of the symmetric difference. Nothing falls
 * through to a default: a file this function cannot account for is
 * labelled with the forbidden classification explicitly, so it shows up in
 * the row-shaped gate rather than being quietly omitted. */
export function classifySymmetricDifference(
  reachableFromBoundary: readonly string[],
  reachableFromModule: readonly string[],
  directoryWalk: readonly string[],
  dirs: readonly string[]
): DifferenceEntry[] {
  const boundary = new Set(reachableFromBoundary)
  const moduleWalk = new Set(reachableFromModule)
  const dirWalk = new Set(directoryWalk)
  const entries: DifferenceEntry[] = []

  for (const file of reachableFromBoundary) {
    if (dirWalk.has(file)) continue
    const insideEnumeratedDirs = dirs.some(d => file.startsWith(`${d}/`))
    entries.push(
      insideEnumeratedDirs
        ? {
            file,
            side: 'only-in-import-walk',
            classification: FORBIDDEN_CLASSIFICATION,
            note: 'reached by the import walk and inside an enumerated directory, yet absent from the tracked directory walk — an untracked file in the search space, which this report must not absorb',
          }
        : {
            file,
            side: 'only-in-import-walk',
            classification: 'added-by-root-change',
            note: `outside the ${dirs.length} enumerated component directories; reachable because this enumeration starts at the six marked JSX boundaries and the five entry modules' own import lists, not at a directory`,
          }
    )
  }

  for (const file of directoryWalk) {
    if (boundary.has(file)) continue
    entries.push({
      file,
      side: 'only-in-directory-walk',
      classification: 'absent-never-reachable',
      note: moduleWalk.has(file)
        ? 'shares a directory with the surface but is reached only by a MODULE walk, never from any of the six boundaries'
        : 'shares a directory with the surface but is reached by neither the six boundary walks nor the five module walks',
    })
  }

  return entries.sort((a, b) => a.file.localeCompare(b.file))
}

/** ROW-SHAPED, never a bare count over a whole document: a report that
 * PRINTS the forbidden label in its own legend will always contain the
 * string, so a count-based gate can never be set to zero without failing on
 * its own legend. The classification must sit in its OWN column.
 *
 * Backticks are accepted around the cell because a markdown table may fence
 * the value — 42.2's own §7 table backticks every classification, which the
 * template's literally-specified `^\| *[^|]+ *\| *UNEXPLAINED *\|` regex
 * could never have matched. This cluster writes the classification column
 * UNBACKTICKED so that the literal inherited form is discriminating too,
 * and accepts both here so the predicate cannot be defeated by formatting. */
export function forbiddenClassificationRows(markdown: string): string[] {
  const rowShaped = new RegExp(`^\\| *[^|]+ *\\| *\`?${FORBIDDEN_CLASSIFICATION}\`? *\\|`)
  return markdown.split('\n').filter(line => rowShaped.test(line))
}

export function renderDifferenceTable(entries: readonly DifferenceEntry[]): string {
  return [
    '| file | classification | side | why |',
    '|---|---|---|---|',
    ...entries.map(e => `| \`${e.file}\` | ${e.classification} | ${e.side} | ${e.note} |`),
  ].join('\n')
}

function main() {
  const routes = clusterRoutes()
  const reports = clusterRouteReports(routes)
  const failed = reports.filter(r => !r.passed)
  if (failed.length > 0) {
    throw new Error(`refusing to write a union over failing per-route reports: ${failed.map(r => `${r.entryPoint.module}: ${r.failReason}`).join('; ')}`)
  }
  const union = computeClusterUnion(reports)
  const dirs = clusterComponentDirectories(union.reachableFromBoundary)
  const directoryWalk = directoryWalkEnumeration(dirs)
  const difference = classifySymmetricDifference(union.reachableFromBoundary, union.reachableFromModule, directoryWalk, dirs)

  const baseline = JSON.parse(readFileSync(BASELINE_PATH, 'utf8')) as Record<string, unknown>
  baseline.union = {
    ...union,
    enumerations: {
      importWalkCount: union.reachableFromBoundary.length,
      importWalkComponentsCount: union.reachableFromBoundary.filter(f => f.startsWith('components/')).length,
      directoryWalkDirectories: dirs,
      directoryWalkCount: directoryWalk.length,
      directoryWalk,
    },
    symmetricDifference: difference,
  }
  writeFileSync(BASELINE_PATH, `${JSON.stringify(baseline, null, 2)}\n`)
  // eslint-disable-next-line no-console
  console.log(
    `union written: ${union.boundaryCount} boundaries over ${union.routeCount} routes | union-of-boundaries ${union.reachableFromBoundary.length} | union-of-modules ${union.reachableFromModule.length} | directory walk ${directoryWalk.length} | symmetric difference ${difference.length}`
  )
}

if (require.main === module) main()
