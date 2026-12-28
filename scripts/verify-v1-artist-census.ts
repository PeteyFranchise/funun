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
    const blanked = blankCommentsPreservingPositions(readFileSync(toAbs(rel), 'utf8'))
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

/** The six figures 42.4-POST-MERGE-RECOMPUTE.md records, as a checkable
 * contract. A moved figure is reported by name, never silently absorbed. */
export const RECORDED_V1_FIGURES = {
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

  const deltas = compareToRecorded(r)
  if (deltas.length === 0) {
    console.log('AGREES with 42.4-POST-MERGE-RECOMPUTE.md on all 13 figures.')
  } else {
    console.log(`DELTA against 42.4-POST-MERGE-RECOMPUTE.md — ${deltas.length} figure(s) moved:`)
    for (const d of deltas) console.log(`  ${d}`)
    process.exitCode = 1
  }
}

if (require.main === module) main()
