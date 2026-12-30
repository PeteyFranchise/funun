// ─── White-at-alpha context census (42.4b) ──────────────────────────────
//
// WHAT THIS PRODUCES: the contextual measurement the 2026-12-30 ruling
// asked for before 42.4b can be planned — every white finding in the
// 42.2 ∪ 42.3 backfill union carrying the surface it renders on, the
// foreground role it plays, its opacity and its state, plus the
// alpha-level evidence the owner needs to tell an intentional design step
// from drift.
//
// WHAT IT DOES NOT DO: convert anything, and decide nothing. Every
// `proposedRole` in the artifact is a PROPOSAL the owner accepts or
// rejects. The alpha-role naming and values are a D-7-scale design ruling;
// this script exists to make that ruling answerable, not to pre-empt it.
//
// NO jsdom: imports `typescript`, node builtins and the tailwind-guard leaf
// modules only. A static import of `lib/tailwind-guard/computed-style.ts`
// breaks EVERY Jest suite under this repository's CJS loader.
//
// Run: npx tsx scripts/measure-white-alpha-context-census.ts [--write]

import { writeFileSync } from 'node:fs'
import path from 'node:path'
import tailwindConfig from '../tailwind.config'
import { buildCanonicalPaintReport, type PaintFinding } from '../lib/tailwind-guard/canonical-paint'
import {
  alphaLevelEvidence,
  buildWhiteContextRows,
  deriveConfigWashTokens,
  moduleJsx,
  classTextOf,
  type WhiteContextRow,
} from '../lib/tailwind-guard/white-alpha-context'
import { closureOf, surfaceModules } from './measure-v2-canonical-paint-census'
import { loadArtistRouteManifest } from '../lib/tailwind-guard/artist-route-manifest'

const REPO_ROOT = process.cwd()

export const WHITE_CONTEXT_CENSUS_PATH = '.planning/baselines/white-alpha-context-census.json'

/**
 * The module whose root establishes the application surface every artist
 * route renders inside.
 *
 * IT IS OUTSIDE THE MEASURED POPULATION, and that is the reason it is named
 * here with its coordinates instead of discovered by a walk: no page
 * imports the artist layout — Next injects it — so no import-graph closure
 * reaches it, and a resolver that terminated at "no background found" would
 * have reported every site as unresolved. `app/(artist)/layout.tsx:139`
 * declares `fnart-legacy flex min-h-screen bg-ink text-white`.
 *
 * TWO FACTS ON THAT LINE MATTER TO THE RULING AND ARE EASY TO MISS:
 *
 *   1. `bg-ink` is the legacy `ink` key, which is `#000000` — pure black,
 *      a BACKGROUND. The canonical `theme-ink` role is the cream `236 230
 *      218` — a FOREGROUND. Two keys one character apart sit at opposite
 *      ends of the contrast, so "ink" alone never identifies a surface.
 *
 *   2. The same element declares `text-white`, which makes PURE WHITE THE
 *      INHERITED DEFAULT TEXT COLOUR OF THE ENTIRE ARTIST SHELL. Most of
 *      the full-opacity `text-white` sites below therefore restate a value
 *      they would already inherit. That is a sequencing fact for planning:
 *      this declaration lives in the shell, which the programme fences out
 *      of every content batch until 42.11.
 */
export const SHELL_ROOT_MODULE = 'app/(artist)/layout.tsx'

/** Resolved from source rather than hardcoded, so a shell edit shows up
 * here as a changed figure instead of a stale constant. The layout assigns
 * its rendered tree to a local and then wraps it, so "the element with no
 * JSX parent" is the WRAPPER and carries no className — the root is found
 * structurally, as the element that establishes the full-viewport surface. */
export function resolveShellRootClasses(): string {
  const { elements } = moduleJsx(SHELL_ROOT_MODULE)
  const root = elements.find(el => {
    const classes = classTextOf(el)
    return /\bmin-h-screen\b/.test(classes) && /(?:^|\s)(?:[a-zA-Z0-9_-]+:)*bg-/.test(classes)
  })
  if (!root) {
    throw new Error(
      `SHELL ROOT UNRESOLVED: no element in ${SHELL_ROOT_MODULE} carries both min-h-screen and a bg- utility. ` +
        'Every surface verdict in this census terminates at that element, so a census built without it would be unfalsifiable.'
    )
  }
  return classTextOf(root)
}

export type BackfillUnion = {
  modules42_2: string[]
  modules42_3: string[]
  shared: string[]
  union: string[]
}

export function backfillUnion(): BackfillUnion {
  const manifest = loadArtistRouteManifest(REPO_ROOT)
  const byPhase = new Map<string, string[]>()
  for (const r of manifest.routes) {
    if (!byPhase.has(r.owningPhase)) byPhase.set(r.owningPhase, [])
    byPhase.get(r.owningPhase)!.push(r.entryModule)
  }
  const modules42_2 = surfaceModules(closureOf(byPhase.get('42.2') ?? []), { fenceShell: true })
  const modules42_3 = surfaceModules(closureOf(byPhase.get('42.3') ?? []), { fenceShell: true })
  const shared = modules42_2.filter(m => modules42_3.includes(m)).sort()
  return { modules42_2, modules42_3, shared, union: [...new Set([...modules42_2, ...modules42_3])].sort() }
}

export type WhiteContextCensus = {
  union: BackfillUnion
  shellRootClasses: string
  configWashTokens: string[]
  /** Every paint finding in the union, by work partition. */
  partition: { total: number; alias: number; semantic: number; unclassified: number; keyword: number; canonicalRole: number }
  whiteRows: WhiteContextRow[]
  nonWhiteSemantic: PaintFinding[]
  evidence: ReturnType<typeof alphaLevelEvidence>
}

export function buildWhiteContextCensus(): WhiteContextCensus {
  const union = backfillUnion()
  const report = buildCanonicalPaintReport({ surface: 'backfill-42.4b-union', modules: union.union, repoRoot: REPO_ROOT })
  const themeColors = (tailwindConfig.theme?.extend?.colors ?? {}) as Record<string, unknown>
  const configWashTokens = deriveConfigWashTokens(themeColors)

  const white = report.findings.filter(f => f.classification === 'raw-family' && f.family === 'white')
  const nonWhiteSemantic = report.semanticBackfillFindings.filter(f => !(f.classification === 'raw-family' && f.family === 'white'))

  const in22 = new Set(union.modules42_2)
  const in33 = new Set(union.modules42_3)
  const ownerOf = (f: string): string => (in22.has(f) && in33.has(f) ? 'SHARED' : in22.has(f) ? '42.2' : '42.3')

  const whiteRows = buildWhiteContextRows({
    findings: white,
    population: union.union,
    configWashTokens,
    shellRoot: { module: SHELL_ROOT_MODULE, classes: resolveShellRootClasses() },
    ownerOf,
  })

  return {
    union,
    shellRootClasses: resolveShellRootClasses(),
    configWashTokens: [...configWashTokens].sort(),
    partition: {
      total: report.findings.length,
      alias: report.aliasFindings.length,
      semantic: report.semanticBackfillFindings.length,
      unclassified: report.unclassifiedFindings.length,
      keyword: report.counts.keyword,
      canonicalRole: report.counts['canonical-role'],
    },
    whiteRows,
    nonWhiteSemantic: [...nonWhiteSemantic].sort(
      (a, b) => a.file.localeCompare(b.file) || a.line - b.line || a.token.localeCompare(b.token)
    ),
    evidence: alphaLevelEvidence(whiteRows),
  }
}

/** Non-white semantic findings grouped the way the owner reads them. */
export function nonWhiteBreakdown(findings: readonly PaintFinding[]): Record<string, { usages: number; files: number; tokens: string[] }> {
  const bucket = (f: PaintFinding): string => {
    if (f.classification === 'keyword') return 'keyword (paints nothing of its own)'
    if (f.classification === 'config-gradient') return 'config-gradient (literal hexes inside a theme gradient)'
    if (f.classification === 'arbitrary-colour') return 'arbitrary-colour (a literal hex/rgb at the call site)'
    if (f.classification === 'unknown-variable') return 'unknown-variable'
    const fam = f.family ?? '?'
    if (['amber', 'emerald', 'rose', 'red', 'green', 'yellow', 'orange'].includes(fam)) return `status-family: ${fam}`
    if (['indigo', 'fuchsia', 'violet', 'purple', 'blue', 'sky', 'cyan'].includes(fam)) return `brand-family: ${fam}`
    if (['black'].includes(fam)) return 'achromatic: black'
    return `other raw family: ${fam}`
  }
  const out: Record<string, { usages: number; files: Set<string>; tokens: Set<string> }> = {}
  for (const f of findings) {
    const k = bucket(f)
    if (!out[k]) out[k] = { usages: 0, files: new Set(), tokens: new Set() }
    out[k].usages += 1
    out[k].files.add(f.file)
    out[k].tokens.add(f.token)
  }
  return Object.fromEntries(
    Object.entries(out)
      .sort((a, b) => b[1].usages - a[1].usages || a[0].localeCompare(b[0]))
      .map(([k, v]) => [k, { usages: v.usages, files: v.files.size, tokens: [...v.tokens].sort() }])
  )
}

function main(): void {
  const write = process.argv.includes('--write')
  const census = buildWhiteContextCensus()
  const { partition: p, union: u } = census

  console.log('── the 42.4b backfill union ──────────────────────────────')
  console.log(`  42.2 ${u.modules42_2.length} modules + 42.3 ${u.modules42_3.length} modules, sharing ${u.shared.length} -> union ${u.union.length}`)
  console.log(`  shell root (${SHELL_ROOT_MODULE}): ${census.shellRootClasses}`)
  console.log(`  config-level wash tokens (fixed alpha in their own VALUE): ${census.configWashTokens.join(', ')}`)
  console.log('')
  console.log('── work partition ────────────────────────────────────────')
  console.log(`  total paint findings ${p.total} = canonical-role ${p.canonicalRole} + alias ${p.alias} + semantic ${p.semantic}`)
  console.log(`  ALIAS-NORMALISATION ${p.alias} — canonical colour under an older name, zero rendered change, NOT semantic work`)
  console.log(`  SEMANTIC BACKFILL   ${p.semantic} = gate-unclassified ${p.unclassified} + keyword ${p.keyword}`)
  console.log(`      of which white ${census.whiteRows.length} and non-white ${census.nonWhiteSemantic.length}`)
  console.log('')

  console.log('── white by foreground role and alpha level ───────────────')
  const roles = [...new Set(census.evidence.map(e => e.foregroundRole))]
  for (const role of roles) {
    const rs = census.evidence.filter(e => e.foregroundRole === role)
    const n = rs.reduce((s, r) => s + r.usages, 0)
    console.log(`  ${role.toUpperCase().padEnd(13)} ${String(rs.length).padStart(2)} levels, ${String(n).padStart(3)} usages`)
    for (const r of rs) {
      console.log(
        `     /${r.opacity.padEnd(5)} usages ${String(r.usages).padStart(3)} · files ${String(r.files).padStart(2)} · states ${r.states.join(',')} · tokens ${r.tokens.join(',')}`
      )
    }
  }
  console.log('')

  console.log('── full-opacity white by rendered context ─────────────────')
  const full = census.whiteRows.filter(r => r.opacity === 'FULL' && r.foregroundRole === 'text')
  const tally: Record<string, { all: number; base: number; hover: number }> = {}
  for (const k of ['normal-surface', 'brand-surface', 'inverse-surface', 'unresolved']) tally[k] = { all: 0, base: 0, hover: 0 }
  for (const r of full) {
    tally[r.surface].all += 1
    if (r.state === 'base') tally[r.surface].base += 1
    else tally[r.surface].hover += 1
  }
  console.log(`  population ${full.length} = text-white ${full.filter(r => r.state === 'base').length} + hover:text-white ${full.filter(r => r.state !== 'base').length}`)
  for (const k of ['normal-surface', 'brand-surface', 'inverse-surface', 'unresolved']) {
    console.log(`     ${k.padEnd(16)} all ${String(tally[k].all).padStart(3)} · base ${String(tally[k].base).padStart(3)} · hover ${String(tally[k].hover).padStart(3)}`)
  }
  console.log('')
  console.log('  brand/inverse sites — the allowlist candidates, named:')
  for (const r of full.filter(r => r.surface === 'brand-surface' || r.surface === 'inverse-surface')) {
    console.log(`     ${r.surface} ${r.file}:${r.line} ${r.token} <${r.tag}> :: ${r.surfaceWhy}`)
  }
  console.log('')

  console.log('── the non-white semantic findings ────────────────────────')
  for (const [k, v] of Object.entries(nonWhiteBreakdown(census.nonWhiteSemantic))) {
    console.log(`  ${String(v.usages).padStart(4)} usages · ${String(v.files).padStart(2)} files · ${k}`)
  }
  console.log('')

  console.log('── ownership after wave 1 collapses into the 42.3 slice ───')
  const byOwner: Record<string, number> = { '42.2': 0, '42.3': 0, SHARED: 0 }
  for (const r of census.whiteRows) byOwner[r.owner] += 1
  console.log(`  white findings by owner: 42.2 ${byOwner['42.2']} · 42.3 ${byOwner['42.3']} · SHARED ${byOwner.SHARED}`)
  console.log(`  the 11 shared modules: ${u.shared.length}`)

  if (write) {
    const artifact = {
      artifact: 'white-alpha-context-census',
      version: 1,
      generatedForPhase: '42.4b',
      generatedAt: new Date().toISOString().slice(0, 10),
      note:
        'A MEASUREMENT AND A CLASSIFICATION. 42.4b pre-planning converts nothing: no paint changed, no Tailwind role added, no closure claimed. Every `proposedRole` field is a PROPOSAL FOR THE OWNER to accept or reject — naming and valuing the alpha-bearing white roles is a design ruling this artifact exists to make answerable, and it is recorded nowhere as decided.',
      shellRoot: { module: SHELL_ROOT_MODULE, classes: census.shellRootClasses },
      configWashTokens: census.configWashTokens,
      union: {
        modules42_2: u.modules42_2.length,
        modules42_3: u.modules42_3.length,
        shared: u.shared,
        unionSize: u.union.length,
        modules: u.union,
      },
      partition: census.partition,
      whiteCount: census.whiteRows.length,
      nonWhiteSemanticCount: census.nonWhiteSemantic.length,
      alphaLevelEvidence: census.evidence,
      nonWhiteBreakdown: nonWhiteBreakdown(census.nonWhiteSemantic),
      whiteRows: census.whiteRows,
      nonWhiteSemantic: census.nonWhiteSemantic,
    }
    const pretty = JSON.stringify(artifact, null, 1).replace(/\{\n\s+"l": [^{}]*?\n\s+\}/g, m => JSON.stringify(JSON.parse(m)))
    writeFileSync(path.join(REPO_ROOT, WHITE_CONTEXT_CENSUS_PATH), `${pretty}\n`)
    console.log(`\nwrote ${WHITE_CONTEXT_CENSUS_PATH}`)
  }
}

if (require.main === module) main()
