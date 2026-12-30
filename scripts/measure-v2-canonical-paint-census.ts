// ─── V2 canonical-paint census (42.4-02) ────────────────────────────────
//
// WHAT THIS PRODUCES: the parser-backed census that replaces the SURVEY
// figures 2,285 white usages / 163 white-carrying files / 70 raw
// indigo-family usages. Those three were measured before PR #255 merged,
// without blanking comments, with no handling of dynamic class
// expressions and no coordinate discipline. The ROADMAP amendment forbids
// promoting them to baselines until all three are handled; this script is
// the handling.
//
// WHAT IT DOES NOT DO: convert anything. 42.4 applies no marker, changes
// no paint, and claims no closure. This measures.
//
// TOPBAR, AND WHY IT IS SPLIT OUT OF EVERY BATCH: `components/layout/
// Topbar.tsx` is reachable from most artist route closures and carries 5
// V1 usages, but it is fenced out of every content boundary until 42.11 by
// the programme's own scope rule. Reporting a batch population that
// silently includes it would overstate every batch by one module and
// understate 42.11. Every per-batch figure below is therefore reported
// BOTH ways, with the fence named.
//
// PATH DISCIPLINE: `transitiveClosure` takes ABSOLUTE roots and returns
// absolute paths while echoing roots as given. Everything is normalised to
// repo-relative POSIX before any set lookup.
//
// Run: npx tsx scripts/measure-v2-canonical-paint-census.ts [--write]

import { writeFileSync } from 'node:fs'
import path from 'node:path'
import { transitiveClosure, trackedFiles } from '../lib/tailwind-guard/surface-closure'
import {
  buildCanonicalPaintReport,
  canonicalPaintVerdict,
  TAILWIND_PALETTE_FAMILIES,
  type CanonicalPaintReport,
  type PaintFinding,
} from '../lib/tailwind-guard/canonical-paint'
import { loadArtistRouteManifest } from '../lib/tailwind-guard/artist-route-manifest'
import { INJECTED_LAYOUTS } from './verify-v1-artist-census'

const REPO_ROOT = process.cwd()

export const CENSUS_PATH = '.planning/baselines/artist-canonical-paint-census.json'

/** The one module fenced out of every content boundary until 42.11. */
export const FENCED_SHELL_MODULE = 'components/layout/Topbar.tsx'

/** Stylesheets reachable from an artist surface AT RUNTIME. `app/globals.
 * css` is imported by `app/layout.tsx:3`, the ROOT layout, which wraps the
 * artist group at runtime but is never statically imported by any artist
 * module — so no import-graph walk reaches it and a closure-only census
 * would miss the entire global declaration layer. Named here instead of
 * discovered, with the reason, rather than left out silently.
 *
 * `git ls-files '*.css'` returns exactly three files: this one, a 42.1
 * pre-deletion test fixture, and a wave-4 design doc. Neither of the other
 * two is reachable from any rendered surface. That is the whole search
 * space, enumerated. */
export const RUNTIME_STYLESHEETS = ['app/globals.css'] as const

/**
 * The design-system DECLARATION layer: modules whose colour content
 * DEFINES the contract rather than consuming it. Excluded from every
 * surface population and censused as its own, because counting a config
 * key's own hex as unclassified paint on a route surface is a category
 * error — the route consumes `bg-card`, it does not consume `#121214`.
 *
 * Each is reachable from an artist closure and each is already governed:
 * `tailwind.config.ts` and `app/globals.css` by the 96-check
 * `scripts/verify-token-contract.ts` and
 * `__tests__/palette-single-source.test.ts`;
 * `components/artist/artist-theme.ts` by
 * `__tests__/artist-palette-policies.test.ts`.
 *
 * `artist-theme.ts` is the module that proved this exclusion is needed
 * rather than tidy: its only two raw findings, `bg-ink` at :145 and
 * `text-white` at :148, are inside the `source:` strings of a PROVENANCE
 * TABLE documenting where each legacy triplet came from. They are prose
 * about classes, not classes. See "measured limits" in the report — a
 * literal corpus cannot tell a class name from a string that names one.
 */
export const DESIGN_SYSTEM_DECLARATION_MODULES = [
  'tailwind.config.ts',
  'components/artist/artist-theme.ts',
] as const

function toRel(abs: string): string {
  return path.relative(REPO_ROOT, abs).split(path.sep).join('/')
}

export function closureOf(roots: readonly string[]): string[] {
  const tracked = trackedFiles(REPO_ROOT)
  const result = transitiveClosure(
    roots.map(r => path.join(REPO_ROOT, r)),
    REPO_ROOT
  )
  if (result.unresolvedImportEdges.length > 0) {
    throw new Error(`UNRESOLVED IMPORT EDGES (${result.unresolvedImportEdges.length}): ${result.unresolvedImportEdges.join('; ')}`)
  }
  if (result.unknownCandidates.length > 0) {
    throw new Error(`UNKNOWN SPECIFIER CANDIDATES (${result.unknownCandidates.length}): ${result.unknownCandidates.join('; ')}`)
  }
  return [...result.reached]
    .map(toRel)
    .filter(f => tracked.has(f) && (f.endsWith('.ts') || f.endsWith('.tsx')))
    .sort()
}

/** A surface population: the closure minus the declaration layer and minus
 * the fenced shell module. Both exclusions are named, and both excluded
 * sets are censused as populations of their own, so nothing leaves the
 * programme by being filtered. */
export function surfaceModules(closure: readonly string[], options: { fenceShell: boolean }): string[] {
  const excluded = new Set<string>(DESIGN_SYSTEM_DECLARATION_MODULES)
  if (options.fenceShell) excluded.add(FENCED_SHELL_MODULE)
  return closure.filter(m => !excluded.has(m))
}

export type PopulationSummary = {
  name: string
  description: string
  moduleCount: number
  stylesheetCount: number
  literalCount: number
  verdict: string
  counts: CanonicalPaintReport['counts']
  totalPaintFindings: number
  unclassifiedCount: number
  /** Alias-normalisation work: canonical colour, older name. Reported as
   * its own field so no future estimate can reach a semantic total by
   * adding it in. */
  aliasCount: number
  /** Semantic-backfill work on the 2026-12-30 ruling's composition
   * (`keyword` included). Published ALONGSIDE `unclassifiedCount`, which
   * is the gate's conjunct-2 population and excludes `keyword` — the two
   * answer different questions and differ by exactly that count. */
  semanticBackfillCount: number
  exceptedCount: number
  legacyCount: number
  /** Files carrying at least one UNCLASSIFIED finding. */
  unclassifiedFiles: number
  blindSpotCount: number
  /** Every blind spot classified, so none of them reads as "clear". The
   * `dynamic-paint-fragment` count is the limit that costs nothing today;
   * the four `*-binding` counts partition the opaque-classname-binding
   * population exhaustively. */
  blindSpotBreakdown: Record<string, number>
  /** Declared prose class-name sites matched in this population, and the
   * register's own self-check. */
  proseCount: number
  proseRegisterViolations: string[]
  /** Raw-family usages by family, including enumerated zeros. */
  rawFamilyBreakdown: Record<string, number>
  /** Files carrying at least one usage of each raw family — the figure
   * comparable with the survey's "163 white-carrying files". */
  rawFamilyFileBreakdown: Record<string, number>
  /** The heaviest carriers, so the shape of the work is visible. */
  heaviestFiles: { file: string; unclassified: number }[]
}

function rawFamilyBreakdown(findings: readonly PaintFinding[]): Record<string, number> {
  const out: Record<string, number> = {}
  for (const fam of [...TAILWIND_PALETTE_FAMILIES, 'white', 'black']) out[fam] = 0
  for (const f of findings) {
    if (f.classification !== 'raw-family' || !f.family) continue
    out[f.family] = (out[f.family] ?? 0) + 1
  }
  return out
}

function rawFamilyFileBreakdown(findings: readonly PaintFinding[]): Record<string, number> {
  const files: Record<string, Set<string>> = {}
  for (const fam of [...TAILWIND_PALETTE_FAMILIES, 'white', 'black']) files[fam] = new Set()
  for (const f of findings) {
    if (f.classification !== 'raw-family' || !f.family) continue
    if (!files[f.family]) files[f.family] = new Set()
    files[f.family].add(f.file)
  }
  return Object.fromEntries(Object.entries(files).map(([k, v]) => [k, v.size]))
}

function blindSpotBreakdown(report: CanonicalPaintReport): Record<string, number> {
  // Enumerated keys, including zeros, so a missing category is a measured
  // zero rather than a population nobody looked at.
  const out: Record<string, number> = {
    'dynamic-paint-fragment': 0,
    'opaque-classname-binding': 0,
    'opaque:local-binding': 0,
    'opaque:imported-binding': 0,
    'opaque:parameter-binding': 0,
    'opaque:unresolved-binding': 0,
  }
  for (const b of report.blindSpots) {
    out[b.kind] += 1
    if (b.kind === 'opaque-classname-binding' && b.origin) out[`opaque:${b.origin}`] += 1
  }
  return out
}

export function summarise(name: string, description: string, report: CanonicalPaintReport): PopulationSummary {
  const byFile = new Map<string, number>()
  for (const f of report.unclassifiedFindings) byFile.set(f.file, (byFile.get(f.file) ?? 0) + 1)
  return {
    name,
    description,
    moduleCount: report.modules.length,
    stylesheetCount: report.stylesheets.length,
    literalCount: report.literalCount,
    verdict: canonicalPaintVerdict(report),
    counts: report.counts,
    totalPaintFindings: report.findings.length,
    unclassifiedCount: report.unclassifiedFindings.length,
    aliasCount: report.aliasFindings.length,
    semanticBackfillCount: report.semanticBackfillFindings.length,
    exceptedCount: report.exceptedFindings.length,
    legacyCount: report.legacyFindings.length,
    unclassifiedFiles: byFile.size,
    blindSpotCount: report.blindSpots.length,
    blindSpotBreakdown: blindSpotBreakdown(report),
    proseCount: report.proseFindings.length,
    proseRegisterViolations: report.proseRegisterViolations,
    rawFamilyBreakdown: rawFamilyBreakdown(report.findings),
    rawFamilyFileBreakdown: rawFamilyFileBreakdown(report.findings),
    heaviestFiles: [...byFile.entries()]
      .map(([file, unclassified]) => ({ file, unclassified }))
      .sort((a, b) => b.unclassified - a.unclassified || a.file.localeCompare(b.file))
      .slice(0, 12),
  }
}

export type CensusBuild = {
  populations: PopulationSummary[]
  reports: Map<string, CanonicalPaintReport>
}

export function buildCensus(): CensusBuild {
  const manifest = loadArtistRouteManifest(REPO_ROOT)
  const routeModules = manifest.routes.map(r => r.entryModule)

  const populations: PopulationSummary[] = []
  const reports = new Map<string, CanonicalPaintReport>()

  const add = (name: string, description: string, modules: readonly string[], stylesheets: readonly string[] = []): void => {
    const report = buildCanonicalPaintReport({ surface: name, modules, stylesheets, repoRoot: REPO_ROOT })
    reports.set(name, report)
    populations.push(summarise(name, description, report))
  }

  // ── 1. The whole artist union, the figure that replaces 2,285 / 163 ──
  const combined = closureOf([...routeModules, ...INJECTED_LAYOUTS])
  add(
    'artist-union',
    'Every module reachable from all 49 tracked artist route pages plus both framework-injected layouts (app/(artist)/layout.tsx, app/(artist)/settings/layout.tsx), minus the design-system declaration layer. The V1 twin of this population is 103 files / 1,192 usages. This is the figure that replaces the SURVEY 2,285 / 163.',
    surfaceModules(combined, { fenceShell: false })
  )
  add(
    'artist-union-content-fenced',
    `The same union with ${FENCED_SHELL_MODULE} also removed — the content boundary every batch from 42.5 to 42.10 actually owns, with the shell fenced out until 42.11.`,
    surfaceModules(combined, { fenceShell: true })
  )

  // ── 2. Per future batch ──
  const byPhase = new Map<string, string[]>()
  for (const row of manifest.routes) {
    if (!byPhase.has(row.owningPhase)) byPhase.set(row.owningPhase, [])
    byPhase.get(row.owningPhase)!.push(row.entryModule)
  }
  for (const phase of ['42.5', '42.6', '42.7', '42.8', '42.9', '42.10']) {
    const roots = byPhase.get(phase) ?? []
    if (roots.length === 0) throw new Error(`EMPTY POPULATION: manifest assigns no route to ${phase}`)
    const withLayout = phase === '42.10' ? [...roots, 'app/(artist)/settings/layout.tsx'] : roots
    const modules = surfaceModules(closureOf(withLayout), { fenceShell: true })
    add(
      `batch-${phase}`,
      `Closure of the ${roots.length} route(s) the manifest assigns to ${phase}${phase === '42.10' ? ', plus the nested settings layout that owns their chrome' : ''}, with ${FENCED_SHELL_MODULE} fenced out.`,
      modules
    )
  }

  // ── 3. 42.11 — the shell, and Topbar is a ROOT of it, not a filter ──
  //
  // MEASURED CORRECTION, recorded because the obvious construction is
  // wrong: `components/layout/Topbar.tsx` is NOT imported by
  // `app/(artist)/layout.tsx`. It is imported directly by 14 route pages.
  // So a 42.11 population built as "the artist layout's closure, keeping
  // Topbar if present" contains no Topbar at all — the population would
  // have omitted the one module 42.11 exists to port. Topbar is therefore
  // a ROOT of the shell walk alongside the layout, and anything reachable
  // only through Topbar joins 42.11 with it.
  const shellClosure = closureOf([INJECTED_LAYOUTS[0], FENCED_SHELL_MODULE])
  const contentClosure = new Set(surfaceModules(closureOf(routeModules), { fenceShell: true }))
  const shellOnly = surfaceModules(
    shellClosure.filter(m => !contentClosure.has(m) || m === FENCED_SHELL_MODULE),
    { fenceShell: false }
  )
  if (!shellOnly.includes(FENCED_SHELL_MODULE)) {
    throw new Error(`BROKEN POPULATION: ${FENCED_SHELL_MODULE} is absent from 42.11, the batch that owns it`)
  }
  add(
    'batch-42.11',
    `The shell: modules reachable from app/(artist)/layout.tsx or from ${FENCED_SHELL_MODULE} and from no route module, plus ${FENCED_SHELL_MODULE} itself, which every content batch fences out and 42.11 owns. Ported LAST, per the ROADMAP.`,
    shellOnly
  )

  // ── 4. The V2 gap over 42.2's and 42.3's already-closed V1 surfaces ──
  for (const phase of ['42.2', '42.3']) {
    const roots = byPhase.get(phase) ?? []
    if (roots.length === 0) throw new Error(`EMPTY POPULATION: manifest assigns no route to ${phase}`)
    const modules = surfaceModules(closureOf(roots), { fenceShell: true })
    add(
      `closed-v1-${phase}`,
      `Closure of the ${roots.length} route(s) ${phase} closed under V1, with ${FENCED_SHELL_MODULE} fenced out. ${phase} is complete for V1 and has claimed no V2; this is the V2 gap the ruling requires computing now that #255 is merged.`,
      modules
    )
  }

  // ── 4b. The backfill union 42.4b is actually planned against ──
  //
  // ADDED 42.4b. The two closed surfaces were censused separately above,
  // and a planner then had to add them by hand — which double-counts the
  // ELEVEN shared modules. 42.2's 1,635 plus 42.3's 716 is 2,351; the
  // union is 2,287. The 64-finding gap is the shared collaborator
  // components counted twice, and it is exactly the arithmetic the
  // ownership partition exists to prevent. The union is therefore a named
  // population rather than a sum a reader is trusted to get right.
  {
    const u22 = surfaceModules(closureOf(byPhase.get('42.2') ?? []), { fenceShell: true })
    const u33 = surfaceModules(closureOf(byPhase.get('42.3') ?? []), { fenceShell: true })
    const shared = u22.filter(m => u33.includes(m))
    if (shared.length === 0) {
      throw new Error('BROKEN POPULATION: 42.2 and 42.3 are expected to overlap; a zero intersection means a closure changed shape')
    }
    add(
      'backfill-42.4b-union',
      `The union of the 42.2 and 42.3 V1-closed surfaces — the population the V2 semantic backfill is planned against, with ${FENCED_SHELL_MODULE} fenced out. ${u22.length} + ${u33.length} modules sharing ${shared.length}, so the union is ${new Set([...u22, ...u33]).size} and NOT the sum. Reported as one population because adding the two per-surface figures double-counts the shared modules.`,
      [...new Set([...u22, ...u33])].sort()
    )
  }

  // ── 5. The declaration layer, censused rather than merely excluded ──
  add(
    'design-system-declaration',
    `The declaration layer excluded from every surface population above: ${DESIGN_SYSTEM_DECLARATION_MODULES.join(', ')} plus ${RUNTIME_STYLESHEETS.join(', ')}. Its colour content DEFINES the contract instead of consuming it, and it is already governed by scripts/verify-token-contract.ts. Censused here so the exclusion is a visible population rather than a filter nobody can see.`,
    DESIGN_SYSTEM_DECLARATION_MODULES,
    RUNTIME_STYLESHEETS
  )

  return { populations, reports }
}

/**
 * EVERY finding, by file, line and matched token — a census, not a count.
 *
 * Stored ONCE across all populations and referenced by each population's
 * module list, because the populations overlap heavily (a module in
 * `batch-42.5` is also in `artist-union`). Emitting per-population
 * findings produced a 4.6 MB artifact that was 85% the same rows written
 * seven times.
 *
 * The compact field names are legended in the artifact itself: `l` line,
 * `t` token, `s` source, `c` classification, `f` family, `p` prefix. Null
 * fields are omitted.
 */
function mergedFindingsByFile(reports: Iterable<CanonicalPaintReport>): Record<string, Record<string, unknown>[]> {
  const seen = new Set<string>()
  const out: Record<string, Record<string, unknown>[]> = {}
  for (const report of reports) {
    for (const f of report.findings) {
      const key = `${f.file}|${f.line}|${f.token}|${f.source}|${f.classification}`
      if (seen.has(key)) continue
      seen.add(key)
      if (!out[f.file]) out[f.file] = []
      const row: Record<string, unknown> = { l: f.line, t: f.token, s: f.source, c: f.classification }
      if (f.family !== null) row.f = f.family
      if (f.prefix !== null) row.p = f.prefix
      out[f.file].push(row)
    }
  }
  for (const k of Object.keys(out)) {
    out[k].sort((a, b) => (a.l as number) - (b.l as number) || String(a.t).localeCompare(String(b.t)))
  }
  return out
}

function mergedBlindSpots(
  reports: Iterable<CanonicalPaintReport>
): Record<string, { l: number; kind: string; origin: string | null; root: string | null; from: string | null; detail: string }[]> {
  const seen = new Set<string>()
  const out: Record<string, { l: number; kind: string; origin: string | null; root: string | null; from: string | null; detail: string }[]> = {}
  for (const report of reports) {
    for (const b of report.blindSpots) {
      const key = `${b.file}|${b.line}|${b.kind}|${b.detail}`
      if (seen.has(key)) continue
      seen.add(key)
      if (!out[b.file]) out[b.file] = []
      out[b.file].push({
        l: b.line,
        kind: b.kind,
        origin: b.origin,
        root: b.rootIdentifier,
        from: b.importedFrom,
        detail: b.detail,
      })
    }
  }
  return out
}

function main(): void {
  const write = process.argv.includes('--write')
  const { populations, reports } = buildCensus()
  const moduleMembership = new Map<string, string[]>()
  for (const [name, report] of reports) moduleMembership.set(name, [...report.modules, ...report.stylesheets])

  for (const p of populations) {
    console.log(`── ${p.name} ────────────────────────────────────────`)
    console.log(`  modules ${p.moduleCount} · stylesheets ${p.stylesheetCount} · literals ${p.literalCount}`)
    console.log(`  paint findings ${p.totalPaintFindings} = legacy ${p.legacyCount} + canonical-role ${p.counts['canonical-role']} + canonical-var ${p.counts['canonical-variable']} + d9 ${p.counts['canonical-transitional']} + keyword ${p.counts.keyword} + raw-family ${p.counts['raw-family']} + arbitrary ${p.counts['arbitrary-colour']} + unknown-var ${p.counts['unknown-variable']} + config-gradient ${p.counts['config-gradient']}`)
    console.log(`  UNCLASSIFIED ${p.unclassifiedCount} across ${p.unclassifiedFiles} files · excepted ${p.exceptedCount} · prose ${p.proseCount} · blind spots ${p.blindSpotCount}`)
    console.log(`  WORK PARTITION: alias-normalisation ${p.aliasCount} (canonical colour, older name — zero rendered change) · semantic backfill ${p.semanticBackfillCount} (real colour decisions; = UNCLASSIFIED ${p.unclassifiedCount} + keyword ${p.counts.keyword})`)
    console.log(
      `  blind spots classified: dynamic-paint-fragment ${p.blindSpotBreakdown['dynamic-paint-fragment']} · opaque ${p.blindSpotBreakdown['opaque-classname-binding']} = local ${p.blindSpotBreakdown['opaque:local-binding']} + imported ${p.blindSpotBreakdown['opaque:imported-binding']} + parameter ${p.blindSpotBreakdown['opaque:parameter-binding']} + unresolved ${p.blindSpotBreakdown['opaque:unresolved-binding']}`
    )
    if (p.proseRegisterViolations.length > 0) {
      console.log(`  PROSE REGISTER VIOLATIONS (${p.proseRegisterViolations.length}):`)
      for (const v of p.proseRegisterViolations) console.log(`    ${v}`)
    }
    console.log(`  ${p.verdict}`)
    const nonZero = Object.entries(p.rawFamilyBreakdown).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1])
    console.log(`  raw families: ${nonZero.map(([f, n]) => `${f} ${n}`).join(' · ') || '(none)'}`)
    if (p.heaviestFiles.length > 0) {
      console.log('  heaviest unclassified carriers:')
      for (const h of p.heaviestFiles) console.log(`    ${String(h.unclassified).padStart(4)}  ${h.file}`)
    }
    console.log('')
  }

  if (write) {
    const artifact = {
      artifact: 'artist-canonical-paint-census',
      // v2 (42.4b): ADDITIVE ONLY. `canonical-transitional` was already
      // CLASSIFIED in v1, so no count in v1 was wrong and none of them
      // moved — what v1 lacked was a way to state the WORK partition, so a
      // reader summed four classification counts and sized the backfill at
      // 2,117 instead of 770. v2 adds `aliasCount`, `semanticBackfillCount`
      // and the `backfill-42.4b-union` population. Every v1 figure is
      // reproduced unchanged.
      version: 2,
      predicate: 'V2',
      generatedForPhase: '42.4b',
      generatedAt: new Date().toISOString().slice(0, 10),
      note:
        'A MEASUREMENT. 42.4 converts nothing: no paint changed, no .fnart-canon marker applied, no closure claimed. This artifact replaces the SURVEY figures 2,285 white usages / 163 white-carrying files / 70 raw indigo-family utilities with a parser-backed census.',
      fencedShellModule: FENCED_SHELL_MODULE,
      runtimeStylesheets: RUNTIME_STYLESHEETS,
      fieldLegend: {
        l: 'line — the real 1-based source line',
        t: 'token — the exact matched text, verbatim, including variant chain and opacity modifier',
        s: 'source — class | inline-style | stylesheet',
        c: 'classification — legacy-v1 | canonical-role | canonical-transitional | canonical-variable | config-gradient | raw-family | arbitrary-colour | unknown-variable | keyword',
        f: 'family — palette family or variable name, omitted when the classification has none',
        p: 'prefix — the paint utility prefix, omitted for non-class findings',
      },
      populations: populations.map(p => ({
        ...p,
        modules: moduleMembership.get(p.name) ?? [],
      })),
      findings: mergedFindingsByFile(reports.values()),
      blindSpots: mergedBlindSpots(reports.values()),
    }
    // One finding per line. `JSON.stringify(..., null, 1)` spreads each of
    // the ~6,200 rows across six lines; collapsing them keeps the artifact
    // diffable and readable while roughly halving its size. The collapse
    // is applied to finding rows only, matched by their exact key set.
    const pretty = JSON.stringify(artifact, null, 1).replace(
      /\{\n\s+"l": [^{}]*?\n\s+\}/g,
      m => JSON.stringify(JSON.parse(m))
    )
    writeFileSync(path.join(REPO_ROOT, CENSUS_PATH), `${pretty}\n`)
    console.log(`wrote ${CENSUS_PATH}`)
  }
}

if (require.main === module) main()
