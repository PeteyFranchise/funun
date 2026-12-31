// ─── V1 artist-census re-verification (42.4-02) ─────────────────────────
//
// WHY THIS IS A COMMITTED SCRIPT AND NOT A SCRATCHPAD ONE-LINER: the
// recompute recorded in 42.4-POST-MERGE-RECOMPUTE.md was produced by a
// scratchpad script that was then lost, so the figures it reports cannot
// be re-derived by anyone reading the repository. This file is that
// script, rebuilt, so the V1 union is re-derivable on demand and a future
// drift in any of its six figures is a one-command finding.
//
// IT MEASURES V1 AND ONLY V1: the eleven-key `LEGACY_VOCABULARY`, through
// the repository's one `findLegacyUsages`, over the one canonical walker
// `transitiveClosure`, with comments blanked by the one exported
// `blankCommentsPreservingPositions`. Nothing here is a second copy.
//
// PATH DISCIPLINE: `transitiveClosure` takes ABSOLUTE roots and returns
// absolute paths for discovered modules while echoing each root back
// exactly as given. Every path is normalised to a repo-relative POSIX
// string before any set operation — passing a relative root and then
// comparing against absolute discoveries is what produced an earlier
// census reading "1 file" per route.
//
// Run: npx tsx scripts/verify-v1-artist-census.ts

import { readFileSync } from 'node:fs'
import path from 'node:path'
import {
  LEGACY_VOCABULARY,
  blankCommentsPreservingPositions,
  languageForPath,
  findLegacyUsages,
  transitiveClosure,
  trackedFiles,
} from '../lib/tailwind-guard/surface-closure'
import {
  enumerateTrackedArtistRoutePages,
  loadArtistRouteManifest,
} from '../lib/tailwind-guard/artist-route-manifest'

const REPO_ROOT = process.cwd()

export const INJECTED_LAYOUTS = ['app/(artist)/layout.tsx', 'app/(artist)/settings/layout.tsx'] as const

function toRel(abs: string): string {
  return path.relative(REPO_ROOT, abs).split(path.sep).join('/')
}

function toAbs(rel: string): string {
  return path.join(REPO_ROOT, rel)
}

export type LegacyCensus = {
  /** Repo-relative paths of modules carrying at least one V1 usage. */
  files: string[]
  usages: number
  /** file -> usage count. */
  perFile: Map<string, number>
}

/** Closure of `roots` (repo-relative), censused for V1 usages. Only
 * tracked files are counted — `.claude/worktrees/` is a second untracked
 * checkout of this repository and must never enter a count. */
export function censusClosure(roots: readonly string[]): { reached: string[]; census: LegacyCensus; unresolved: string[]; unknown: string[] } {
  const tracked = trackedFiles(REPO_ROOT)
  const result = transitiveClosure(roots.map(toAbs), REPO_ROOT)
  const reached = [...result.reached].map(toRel).filter(f => tracked.has(f)).sort()

  const perFile = new Map<string, number>()
  let usages = 0
  for (const rel of reached) {
    const blanked = blankCommentsPreservingPositions(readFileSync(toAbs(rel), 'utf8'), languageForPath(rel))
    const hits = findLegacyUsages(blanked)
    if (hits.length > 0) {
      perFile.set(rel, hits.length)
      usages += hits.length
    }
  }
  return {
    reached,
    census: { files: [...perFile.keys()].sort(), usages, perFile },
    unresolved: result.unresolvedImportEdges,
    unknown: result.unknownCandidates,
  }
}

function union(a: LegacyCensus, b: LegacyCensus): LegacyCensus {
  const perFile = new Map(a.perFile)
  for (const [f, n] of b.perFile) perFile.set(f, n)
  let usages = 0
  for (const n of perFile.values()) usages += n
  return { files: [...perFile.keys()].sort(), usages, perFile }
}

function intersect(a: LegacyCensus, b: LegacyCensus): LegacyCensus {
  const perFile = new Map<string, number>()
  for (const [f, n] of a.perFile) if (b.perFile.has(f)) perFile.set(f, n)
  let usages = 0
  for (const n of perFile.values()) usages += n
  return { files: [...perFile.keys()].sort(), usages, perFile }
}

export type V1CensusResult = {
  trackedRoutes: number
  routeUnion: LegacyCensus
  injectedUnion: LegacyCensus
  overlap: LegacyCensus
  combined: LegacyCensus
  shellOnly: LegacyCensus
  phase4210: LegacyCensus
  perPhase: Map<string, LegacyCensus>
  unresolved: string[]
  unknown: string[]
}

export function computeV1Census(): V1CensusResult {
  const manifest = loadArtistRouteManifest(REPO_ROOT)
  const trackedRoutes = enumerateTrackedArtistRoutePages(REPO_ROOT)
  if (trackedRoutes.length === 0) {
    throw new Error('EMPTY POPULATION: no tracked artist route pages enumerated; every emptiness claim below would be vacuous')
  }

  const routeScan = censusClosure(trackedRoutes)
  const injectedScan = censusClosure(INJECTED_LAYOUTS)

  const routeUnion = routeScan.census
  const injectedUnion = injectedScan.census
  const combined = union(routeUnion, injectedUnion)
  const overlap = intersect(routeUnion, injectedUnion)

  // Shell-only: carried by the injected layers and by no route module.
  const shellOnlyPerFile = new Map<string, number>()
  for (const [f, n] of injectedUnion.perFile) if (!routeUnion.perFile.has(f)) shellOnlyPerFile.set(f, n)
  let shellUsages = 0
  for (const n of shellOnlyPerFile.values()) shellUsages += n
  const shellOnly: LegacyCensus = { files: [...shellOnlyPerFile.keys()].sort(), usages: shellUsages, perFile: shellOnlyPerFile }

  // Per owning phase, from the manifest's own rows.
  const perPhase = new Map<string, LegacyCensus>()
  const byPhase = new Map<string, string[]>()
  for (const row of manifest.routes) {
    if (!byPhase.has(row.owningPhase)) byPhase.set(row.owningPhase, [])
    byPhase.get(row.owningPhase)!.push(row.entryModule)
  }
  for (const [phase, modules] of byPhase) {
    const roots = phase === '42.10' ? [...modules, 'app/(artist)/settings/layout.tsx'] : modules
    perPhase.set(phase, censusClosure(roots).census)
  }

  return {
    trackedRoutes: trackedRoutes.length,
    routeUnion,
    injectedUnion,
    overlap,
    combined,
    shellOnly,
    phase4210: perPhase.get('42.10') ?? { files: [], usages: 0, perFile: new Map() },
    perPhase,
    unresolved: [...routeScan.unresolved, ...injectedScan.unresolved],
    unknown: [...routeScan.unknown, ...injectedScan.unknown],
  }
}

/**
 * THE HISTORICAL FIGURES, MEASURED WITH THE NARROW MATCHER.
 *
 * These are the thirteen figures `42.4-POST-MERGE-RECOMPUTE.md` records
 * and every 42.1–42.3 artifact quotes. They were produced by
 * `findLegacyUsages` when it recognised the eleven `LEGACY_VOCABULARY`
 * keys in SEVEN utility prefixes only — `bg text border outline accent
 * decoration ring` — and was blind to the same keys written as a gradient
 * stop, placeholder, stroke, divide, ring offset or directional border
 * side. That was a predicate bug, repaired by 42.4-03.
 *
 * They are kept, LABELLED, rather than overwritten. Deleting them would
 * make the corrected numbers look like they had always been the numbers,
 * which is the one thing a corrected measurement must not do. NOTHING
 * RECOMPUTES THEM — the narrow matcher no longer exists, by design (one
 * canonical V1 predicate, not two competing meanings of "legacy"), so
 * these are a record, not a live comparison.
 */
export const NARROW_MATCHER_V1_FIGURES = {
  trackedRoutes: 49,
  routeUnionFiles: 91,
  routeUnionUsages: 1091,
  injectedUnionFiles: 20,
  injectedUnionUsages: 150,
  overlapFiles: 8,
  overlapUsages: 49,
  combinedFiles: 103,
  combinedUsages: 1192,
  shellOnlyFiles: 12,
  shellOnlyUsages: 101,
  phase4210Files: 10,
  phase4210Usages: 94,
} as const

/**
 * The thirteen CURRENT figures, measured with the one canonical V1
 * predicate after the 42.4-03 prefix repair. A moved figure is reported by
 * name, never silently absorbed.
 *
 * FIVE of the thirteen moved, and every unit is accounted for:
 *   routeUnionUsages      1091 -> 1113   (+22)
 *   injectedUnionUsages    150 ->  158   (+8)
 *   overlapUsages           49 ->   53   (+4, counted in both above)
 *   combinedUsages        1192 -> 1218   (+26 = 22 + 8 - 4)
 *   shellOnlyUsages        101 ->  105   (+4)
 * The other eight — every FILE count, `trackedRoutes`, and both 42.10
 * figures — did not move at all. All 26 newly-visible usages sit in files
 * that already carried at least one narrow-visible usage, which is why no
 * file count changes, and no settings route reaches any of them.
 */
export const RECORDED_V1_FIGURES = {
  trackedRoutes: 49,
  routeUnionFiles: 91,
  routeUnionUsages: 1113,
  injectedUnionFiles: 20,
  injectedUnionUsages: 158,
  overlapFiles: 8,
  overlapUsages: 53,
  combinedFiles: 103,
  combinedUsages: 1218,
  shellOnlyFiles: 12,
  shellOnlyUsages: 105,
  phase4210Files: 10,
  phase4210Usages: 94,
} as const

/**
 * The 26 usages the narrow matcher could not see, by token, with their
 * total. Inventoried here rather than in prose so the correction is
 * re-derivable: these are the eleven keys appearing in prefixes V1's old
 * regex did not cover, NOT new vocabulary.
 *
 * Twelve of them are the legacy brand gradient written as `from-`/`to-`
 * stops, in `WorkCard`, four `messages/` components, `MessagesIcon`,
 * `NotificationPanel`, `PlaybackView` x2 and `VaultProjectCard`.
 */
export const WIDENED_PREFIX_RECOVERY = {
  'from-brandindigo': 6,
  'to-brandfuchsia': 6,
  'from-brandindigo/40': 3,
  'to-brandfuchsia/30': 3,
  'placeholder-lavdim': 3,
  'from-brandindigo/20': 1,
  'to-brandfuchsia/20': 1,
  'stroke-lav': 1,
  'stroke-lavdim': 1,
  'divide-hair': 1,
} as const

/**
 * THE RECONCILIATION the ruling required before any corrected number is
 * published, VERIFIED rather than restated.
 *
 * The 42.4 census doc explained the gap between "26 usages" and the
 * reported 1,192 -> 1,217 as *"1,217 - 1,192 = 25 for the union including
 * the declaration layer; the 26th is the `bg-ink` inside `artist-theme.ts`'s
 * provenance string."* That account is ARITHMETICALLY RIGHT and
 * DESCRIPTIVELY WRONG, and the wrong half matters: `bg-ink` is not one of
 * the 26. It is a `bg-` usage the NARROW matcher already saw, and what
 * removes it is V2's declaration-layer exclusion, not the prefix widening.
 *
 * Measured, three independent figures:
 *   V1 narrow, union INCLUDING the declaration layer   1,192
 *   V1 widened, union INCLUDING the declaration layer  1,218   (+26)
 *   V2 conjunct 1, surface population (declaration
 *     layer EXCLUDED)                                  1,217
 *
 * So: 1,192 + 26 (newly visible in wide prefixes) - 1 (`bg-ink` at
 * `components/artist/artist-theme.ts:145`, which the declaration-layer
 * exclusion removes from the SURFACE population) = 1,217. The two
 * populations are not the same population, which is the whole of the
 * discrepancy. `artist-theme.ts:148`'s `text-white` is not a legacy key
 * and plays no part.
 *
 * The canonical V1 figure for the artist union is therefore 1,218, and
 * V2's 1,217 is the same tree measured over a deliberately smaller
 * population.
 */
export const RECONCILIATION = {
  v1NarrowCombinedUsages: 1192,
  widenedPrefixRecovery: 26,
  declarationLayerLegacyUsages: 1,
  declarationLayerSite: 'components/artist/artist-theme.ts:145 (bg-ink, inside a provenance `source:` string)',
  v1WidenedCombinedUsages: 1218,
  v2Conjunct1SurfacePopulation: 1217,
} as const

export function compareToRecorded(r: V1CensusResult): string[] {
  const actual: Record<keyof typeof RECORDED_V1_FIGURES, number> = {
    trackedRoutes: r.trackedRoutes,
    routeUnionFiles: r.routeUnion.files.length,
    routeUnionUsages: r.routeUnion.usages,
    injectedUnionFiles: r.injectedUnion.files.length,
    injectedUnionUsages: r.injectedUnion.usages,
    overlapFiles: r.overlap.files.length,
    overlapUsages: r.overlap.usages,
    combinedFiles: r.combined.files.length,
    combinedUsages: r.combined.usages,
    shellOnlyFiles: r.shellOnly.files.length,
    shellOnlyUsages: r.shellOnly.usages,
    phase4210Files: r.phase4210.files.length,
    phase4210Usages: r.phase4210.usages,
  }
  const deltas: string[] = []
  for (const key of Object.keys(RECORDED_V1_FIGURES) as (keyof typeof RECORDED_V1_FIGURES)[]) {
    if (actual[key] !== RECORDED_V1_FIGURES[key]) {
      deltas.push(`${key}: recorded ${RECORDED_V1_FIGURES[key]}, measured ${actual[key]}`)
    }
  }
  return deltas
}

function main(): void {
  const r = computeV1Census()

  console.log('── V1 artist census, re-verified ──────────────────────────────')
  console.log(`vocabulary: ${LEGACY_VOCABULARY.length} keys — ${LEGACY_VOCABULARY.join(', ')}`)
  console.log(`tracked artist route pages:        ${r.trackedRoutes}`)
  console.log(`route-module union:                ${r.routeUnion.files.length} files / ${r.routeUnion.usages} usages`)
  console.log(`injected-layer union (2 layouts):  ${r.injectedUnion.files.length} files / ${r.injectedUnion.usages} usages`)
  console.log(`overlap:                           ${r.overlap.files.length} files / ${r.overlap.usages} usages`)
  console.log(`combined union:                    ${r.combined.files.length} files / ${r.combined.usages} usages`)
  console.log(`shell-only:                        ${r.shellOnly.files.length} files / ${r.shellOnly.usages} usages`)
  console.log(`42.10 (6 routes + settings layout):${r.phase4210.files.length} files / ${r.phase4210.usages} usages`)
  console.log('')
  console.log('per owning phase (manifest rows, closures walked fresh):')
  for (const phase of [...r.perPhase.keys()].sort()) {
    const c = r.perPhase.get(phase)!
    console.log(`  ${phase.padEnd(6)} ${String(c.files.length).padStart(3)} files / ${String(c.usages).padStart(4)} usages`)
  }
  console.log('')
  console.log(`unresolved import edges: ${r.unresolved.length}`)
  for (const u of r.unresolved) console.log(`  ${u}`)
  console.log(`unknown candidates:      ${r.unknown.length}`)
  for (const u of r.unknown) console.log(`  ${u}`)
  console.log('')

  console.log('── Narrow-matcher history, and the repair ────────────────────')
  console.log('The figures below labelled NARROW were measured before 42.4-03 by a')
  console.log('matcher that saw the eleven keys in SEVEN prefixes only. They are')
  console.log('history, not a live measurement — nothing recomputes them.')
  console.log('')
  console.log('figure                 NARROW (historical)   CANONICAL (widened)   delta')
  for (const key of Object.keys(RECORDED_V1_FIGURES) as (keyof typeof RECORDED_V1_FIGURES)[]) {
    const was = NARROW_MATCHER_V1_FIGURES[key]
    const now = RECORDED_V1_FIGURES[key]
    const delta = now - was
    console.log(
      `  ${key.padEnd(20)} ${String(was).padStart(10)}          ${String(now).padStart(10)}          ${delta === 0 ? '—' : `+${delta}`}`
    )
  }
  console.log('')
  console.log(`reconciliation: ${RECONCILIATION.v1NarrowCombinedUsages} + ${RECONCILIATION.widenedPrefixRecovery} (wide-prefix recovery) - ${RECONCILIATION.declarationLayerLegacyUsages} (declaration layer) = ${RECONCILIATION.v2Conjunct1SurfacePopulation} = V2 conjunct 1`)
  console.log(`                canonical V1 union figure = ${RECONCILIATION.v1WidenedCombinedUsages} (declaration layer INCLUDED)`)
  console.log(`                removed from the surface population: ${RECONCILIATION.declarationLayerSite}`)
  const recoveryTotal = Object.values(WIDENED_PREFIX_RECOVERY).reduce((a, b) => a + b, 0)
  console.log(`wide-prefix recovery, by token (total ${recoveryTotal}):`)
  for (const [token, n] of Object.entries(WIDENED_PREFIX_RECOVERY)) console.log(`  ${token.padEnd(22)} ${n}`)
  if (recoveryTotal !== RECONCILIATION.widenedPrefixRecovery) {
    console.log(`BROKEN RECONCILIATION: the per-token inventory sums to ${recoveryTotal}, not ${RECONCILIATION.widenedPrefixRecovery}`)
    process.exitCode = 1
  }
  if (
    RECONCILIATION.v1NarrowCombinedUsages + RECONCILIATION.widenedPrefixRecovery !==
    RECONCILIATION.v1WidenedCombinedUsages
  ) {
    console.log('BROKEN RECONCILIATION: narrow + recovery does not equal the widened union figure')
    process.exitCode = 1
  }
  if (
    RECONCILIATION.v1WidenedCombinedUsages - RECONCILIATION.declarationLayerLegacyUsages !==
    RECONCILIATION.v2Conjunct1SurfacePopulation
  ) {
    console.log('BROKEN RECONCILIATION: the widened union minus the declaration layer does not equal V2 conjunct 1')
    process.exitCode = 1
  }
  console.log('')

  const deltas = compareToRecorded(r)
  if (deltas.length === 0) {
    console.log('AGREES with the recorded CANONICAL figures on all 13.')
  } else {
    console.log(`DELTA against the recorded CANONICAL figures — ${deltas.length} figure(s) moved:`)
    for (const d of deltas) console.log(`  ${d}`)
    process.exitCode = 1
  }
}

if (require.main === module) main()
