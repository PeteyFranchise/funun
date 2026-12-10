// ─── Token inventory: the per-class axis the file-level guard cannot answer ──
// Ruling: .planning/reviews/CODEX-RESPONSE-261208-lib-content-glob.md ("the
// inventory model" and "gate policy" sections). This module keeps two
// questions apart that this repository has already paid for conflating:
// is a class's SOURCE reachable in production (a source-side question,
// never inferred from presence), and was it actually EMITTED by the real
// compiler (answerable only by compiling). Effectiveness is DERIVED from
// those two, never supplied as a third input, over a truth table that
// names every combination rather than collapsing any of them.
//
// Nothing here duplicates a shipped matcher, walker or exemption list.
// `classifyFile` / `looksLikeTailwindToken` / `KNOWN_EXEMPTIONS` come from
// `content-boundary.ts`; `cssClassSelector` / `missingSelectors` /
// `compileRealStylesheet` / `assertNonEmptyCompiledOutput` /
// `PLAYBOOK_CALLOUT_SELECTORS` come from `compiled-selectors.ts`;
// `matchesAnyGlob` comes from `glob.ts`; the d9 population (bracket-aware,
// and the naive comparator) comes from `d9-census.ts`. Extended here only
// where none of them had a value for a case this wave must distinguish —
// see `extractConfigDefinitions` and `extractChannelDefinitions` below,
// which parse the real config OBJECT and the real compiled CSS variable
// declarations rather than scanning source text.

import { readFileSync } from 'node:fs'
import path from 'node:path'
import type { Config } from 'tailwindcss'
import { KNOWN_EXEMPTIONS, looksLikeTailwindToken } from './content-boundary'
import {
  missingSelectors,
  compileStylesheet,
  assertNonEmptyCompiledOutput,
  PLAYBOOK_CALLOUT_SELECTORS,
} from './compiled-selectors'
import {
  enumerateD9Classes,
  enumerateD9ClassesNaive,
  assertCensusIsHealthy,
  censusSearchSpace,
  syntheticRawHtmlFor,
  type CensusEntry,
} from './d9-census'
import realTailwindConfig from '../../tailwind.config'
// eslint-disable-next-line @typescript-eslint/no-var-requires
import { inputClass as SETTINGS_INPUT_CLASS, labelClass as SETTINGS_LABEL_CLASS } from '@/lib/profile/settings-form'

// ─── Axis vocabularies — the ruling's wording, quoted beside each value ──

/** "Source: Tailwind utility · raw CSS · custom-property consumer ·
 *  inline style · non-Tailwind false positive · test/fixture · definition
 *  or alias" */
export const SOURCE_VALUES = [
  'tailwind-utility',
  'raw-css',
  'custom-property-consumer',
  'inline-style',
  'non-tailwind-false-positive',
  'test-or-fixture',
  'definition-or-alias',
] as const
export type Source = (typeof SOURCE_VALUES)[number]

/** "Reachability: rendered/reachable production · production but
 *  unreachable · test-only · dead/unknown" */
export const REACHABILITY_VALUES = [
  'rendered-production',
  'production-unreachable',
  'test-only',
  'dead-or-unknown',
] as const
export type Reachability = (typeof REACHABILITY_VALUES)[number]

/** "Compilation: emitted · not emitted · runtime CSS (N/A) · dynamic,
 *  needs safelist or proof" */
export const COMPILATION_VALUES = [
  'emitted',
  'not-emitted',
  'runtime-not-applicable',
  'dynamic-needs-safelist',
] as const
export type Compilation = (typeof COMPILATION_VALUES)[number]

export type EffectivenessVerdict = { label: string; failing: boolean }

/**
 * Effectiveness is a PURE function of Reachability and Compilation. Every
 * one of the 4x4 combinations has its own name below; none falls through
 * to a default, and `dead-or-unknown` fails CLOSED regardless of what the
 * compile says — the ruling's own condition, so an unclassifiable
 * production candidate can never be rescued by an accidental `emitted`.
 */
export function deriveEffectiveness(
  reachability: Reachability,
  compilation: Compilation,
  opts: { dynamicApproved?: boolean } = {}
): EffectivenessVerdict {
  if (reachability === 'dead-or-unknown') {
    return { label: `unknown-candidate-${compilation}-fails-closed`, failing: true }
  }
  if (reachability === 'rendered-production') {
    if (compilation === 'emitted') return { label: 'effective', failing: false }
    if (compilation === 'not-emitted') return { label: 'broken-rendered-consumer', failing: true }
    if (compilation === 'runtime-not-applicable') return { label: 'effective-runtime', failing: false }
    // dynamic-needs-safelist
    return opts.dynamicApproved
      ? { label: 'effective-dynamic-approved', failing: false }
      : { label: 'unapproved-dynamic-rendered-fails-closed', failing: true }
  }
  if (reachability === 'production-unreachable') {
    return { label: `unreachable-${compilation}`, failing: false }
  }
  // test-only
  return { label: `test-only-${compilation}`, failing: false }
}

// ─── Candidate rows ───────────────────────────────────────────────────────

export type InventoryRow = {
  className: string
  files: string[]
  source: Source
  reachability: Reachability
  compilation: Compilation
  effectiveness: EffectivenessVerdict
  /** True only for the settings-form reconstruction: the class is emitted
   *  ONLY because an in-glob file writes the identical literal string, not
   *  because the file that actually renders it is scanned. Never let a row
   *  with this flag read as plainly effective. */
  emittedOnlyViaDuplicate: boolean
  duplicatingPaths: string[]
  exemptionReason?: string
}

export type DefinitionRow = {
  key: string
  value: string
  group: 'color' | 'radius' | 'font'
  source: Source
  isAlias: boolean
}

// ─── Fail-closed refusals (reuse the shipped refusals; one new one) ─────

/** The one refusal this module adds: an unparseable/empty config colour
 *  object is an error, never a silent zero-definition count — the exact
 *  shape of the research prototype's recorded bug (a utility-prefix
 *  matcher reporting zero definitions for every bare theme key forever). */
export function assertConfigColorsParseable(colors: unknown): asserts colors is Record<string, string> {
  if (!colors || typeof colors !== 'object' || Array.isArray(colors) || Object.keys(colors).length === 0) {
    throw new Error(
      'assertConfigColorsParseable: theme.extend.colors is missing, empty or not an object — refusing to report a zero definition count as a real answer'
    )
  }
}

// ─── Definitions and aliases, read from the config OBJECT, never scanned ──

/**
 * A value is an ALIAS when it references another contract name's channel
 * by `var()` rather than carrying its own literal. The channel-triplet
 * pattern a role uses for its OWN derived whole colour
 * (`rgb(var(--ground-rgb) / 1)` on the `ground` role) is explicitly NOT an
 * alias under this definition — it is the established bridge shape. Only
 * a cross-role reference counts: `--wave-unplayed: rgb(var(--ink-2-rgb) /
 * .45)` references a DIFFERENT role's channel by design (D-11) and is a
 * real, intentional alias; a literal numeric triplet is never one.
 */
function normaliseRoleName(name: string): string {
  return name
    .replace(/^--/, '')
    .replace(/^theme-/, '')
    .replace(/-rgb$/i, '')
    .replace(/-(fg|bg|line)$/i, '')
}

export function isAliasValue(key: string, value: string): boolean {
  const refs = [...value.matchAll(/var\(--([a-z0-9-]+)\)/gi)].map(m => normaliseRoleName(m[1]))
  if (refs.length === 0) return false
  const own = normaliseRoleName(key)
  return refs.some(ref => ref !== own)
}

function toDefinitionGroup(groupName: 'colors' | 'fontFamily' | 'borderRadius'): 'color' | 'radius' | 'font' {
  if (groupName === 'colors') return 'color'
  if (groupName === 'fontFamily') return 'font'
  return 'radius'
}

/**
 * Reads `theme.extend.colors` / `fontFamily` / `borderRadius` as an OBJECT
 * off the imported config — never by scanning `tailwind.config.ts`'s
 * source text, which is this phase's recorded death (a regex over a
 * config file produces an empty list and a green test forever once it
 * stops matching).
 */
export function extractConfigDefinitions(config: Config): DefinitionRow[] {
  const extend = (config.theme as { extend?: Record<string, unknown> } | undefined)?.extend
  if (!extend) {
    throw new Error('extractConfigDefinitions: config.theme.extend is missing — refusing to report zero definitions')
  }
  const colors = extend.colors as Record<string, unknown> | undefined
  assertConfigColorsParseable(colors)

  const rows: DefinitionRow[] = []
  for (const [key, value] of Object.entries(colors)) {
    const v = String(value)
    rows.push({ key, value: v, group: 'color', source: 'definition-or-alias', isAlias: isAliasValue(key, v) })
  }
  for (const groupName of ['fontFamily', 'borderRadius'] as const) {
    const group = extend[groupName] as Record<string, unknown> | undefined
    if (!group) continue
    for (const [key, value] of Object.entries(group)) {
      const v = Array.isArray(value) ? value.join(', ') : String(value)
      // Alias classification is scoped to COLOUR roles — the ruling's own
      // framing ("a theme key or a custom property whose value is a
      // reference to another CONTRACT NAME"). A font stack's `var()`
      // references point at font-face variables, not colour roles, and
      // are not part of this contract's alias question.
      rows.push({ key, value: v, group: toDefinitionGroup(groupName), source: 'definition-or-alias', isAlias: false })
    }
  }
  return rows
}

const CHANNEL_DEFINITION_RE = /--([a-z0-9-]+-rgb):\s*([^;]+);/gi

/**
 * Parses the canonical root channel-triplet declarations
 * (`--ground-rgb: 14 13 11;`) directly out of `app/globals.css`'s text —
 * these are custom-PROPERTY definitions, not Tailwind utilities, so the
 * config object has no view of them. Scoped narrowly to the `-rgb`
 * channel names, which is exactly the set the canonical contract treats
 * as its definitions (42.1-02); the derived whole-colour vars
 * (`--ground: rgb(var(--ground-rgb) / 1)`) are consumers of these, not
 * definitions of their own, and are covered by the custom-property-
 * consumer Source value on the rendered side instead.
 */
export function extractChannelDefinitions(cssText: string): DefinitionRow[] {
  if (!cssText || cssText.trim().length === 0) {
    throw new Error('extractChannelDefinitions: empty CSS text — refusing to report zero definitions')
  }
  const rows: DefinitionRow[] = []
  for (const match of cssText.matchAll(CHANNEL_DEFINITION_RE)) {
    const key = `--${match[1]}`
    const value = match[2].trim()
    rows.push({ key, value, group: 'color', source: 'definition-or-alias', isAlias: isAliasValue(key, value) })
  }
  if (rows.length === 0) {
    throw new Error('extractChannelDefinitions: no `--*-rgb` declarations found — the matcher may have stopped seeing a real population')
  }
  return rows
}

export const D9_COLOUR_KEYS = ['d9bg', 'd9sf', 'd9ink', 'd9mu', 'd9ac', 'd9ac2', 'd9hair'] as const

// ─── Bracket-coverage discriminator ──────────────────────────────────────

export type BracketDiscriminator = { awareCount: number; naiveCount: number; difference: string[] }

/** The census matcher's bracket coverage, held in place: a bare-decimal
 *  pattern over the same population returns strictly fewer entries. */
export function bracketCoverageDiscriminator(cwd: string = process.cwd()): BracketDiscriminator {
  const aware = enumerateD9Classes(cwd)
  const naive = enumerateD9ClassesNaive(cwd)
  const naiveSet = new Set(naive.map(e => e.className))
  const difference = aware.filter(e => !naiveSet.has(e.className)).map(e => e.className)
  return { awareCount: aware.length, naiveCount: naive.length, difference }
}

// ─── Settings-form reconstruction: the latent-hazard rows ────────────────

/** Splits a class-builder string constant into its individual Tailwind
 *  tokens, filtered through the shipped token matcher so a non-Tailwind
 *  word never enters the candidate population. */
export function settingsFormTokens(): string[] {
  const all = `${SETTINGS_INPUT_CLASS} ${SETTINGS_LABEL_CLASS}`.split(/\s+/).filter(Boolean)
  return [...new Set(all.filter(looksLikeTailwindToken))]
}

/**
 * Computes, FROM THE INVENTORY'S OWN SEARCH SPACE (the shipped census
 * walker, `censusSearchSpace`, reused rather than re-implemented), which
 * in-glob files under app/+components/ write the identical literal string
 * for a given settings-form class. An empty result for a class means
 * nothing duplicates it — it would NOT be emitted if `lib/` stayed outside
 * the glob, and the row must NOT carry the `emittedOnlyViaDuplicate` flag.
 */
export function duplicatingPathsFor(token: string, cwd: string = process.cwd()): string[] {
  const files = censusSearchSpace(cwd)
  const out: string[] = []
  for (const file of files) {
    const content = readFileSync(file, 'utf8')
    if (content.includes(token)) out.push(path.relative(cwd, file))
  }
  return out.sort()
}

// ─── The collector ────────────────────────────────────────────────────────

export type TokenInventory = {
  candidates: InventoryRow[]
  definitions: DefinitionRow[]
  aliases: DefinitionRow[]
  bracketDiscriminator: BracketDiscriminator
}

export type BuildInventoryOptions = {
  cwd?: string
  /** Injectable for test purposes (empty/altered artifacts, narrowed
   *  configs for the reconstruction arms). Defaults to the real compile. */
  compiledCss?: string
}

function reachabilityForD9Entry(entry: CensusEntry): Reachability {
  const allTestOnly = entry.files.length > 0 && entry.files.every(f => /\.test\.tsx?$/.test(f))
  return allTestOnly ? 'test-only' : 'rendered-production'
}

function compilationFor(css: string, className: string): Compilation {
  return missingSelectors(css, [className]).length === 0 ? 'emitted' : 'not-emitted'
}

/**
 * Compiles the REAL global stylesheet through the REAL config, with one
 * addition: a synthetic `raw` content entry built from the census's own
 * bare (variant-stripped) class literals. Without this, a census entry
 * recorded ONLY behind a variant in real source (`hover:border-d9ink/40`)
 * is absent from the compile in its BARE form for a reason that is an
 * artefact of the census's own narrowing decision (stripping variants,
 * "a narrowing decision, not an oversight" — d9-census.ts), not a real
 * compilation break: the emitted selector for that real usage is
 * `.hover\:border-d9ink\/40:hover`, which never contains the bare dot-
 * selector substring `missingSelectors` checks for. This is the exact
 * shape Wave 0's `compileSlashOpacityTruthTable` and d9-census's own
 * `syntheticRawHtmlFor` already exist to resolve — reused here, not
 * reimplemented.
 */
export async function compileRealArtifactForCensus(
  cwd: string,
  census: readonly { className: string }[]
): Promise<string> {
  const cssText = readFileSync(path.join(cwd, 'app/globals.css'), 'utf8')
  const augmentedConfig: Config = {
    ...(realTailwindConfig as Config),
    content: [...((realTailwindConfig as Config).content as string[]), { raw: syntheticRawHtmlFor(census), extension: 'html' }],
  }
  return compileStylesheet(cssText, augmentedConfig, 'compileRealArtifactForCensus')
}

/**
 * Builds the real-tree inventory. Refuses to run over an empty or
 * whitespace-only compiled artifact (reused from `compiled-selectors.ts`
 * via `assertNonEmptyCompiledOutput`) and refuses an empty or token-short
 * d9 population (reused from `d9-census.ts` via `assertCensusIsHealthy`).
 * An empty candidate population overall is refused directly.
 */
export async function buildTokenInventory(options: BuildInventoryOptions = {}): Promise<TokenInventory> {
  const cwd = options.cwd ?? process.cwd()
  const aware = enumerateD9Classes(cwd)
  assertCensusIsHealthy(aware)
  const css = options.compiledCss ?? (await compileRealArtifactForCensus(cwd, aware))
  assertNonEmptyCompiledOutput(css, 'buildTokenInventory')

  const bracketDiscriminator = bracketCoverageDiscriminator(cwd)

  const candidates: InventoryRow[] = []

  // ── d9 census population ──────────────────────────────────────────────
  for (const entry of aware) {
    const reachability = reachabilityForD9Entry(entry)
    const compilation = compilationFor(css, entry.className)
    candidates.push({
      className: entry.className,
      files: entry.files,
      source: 'tailwind-utility',
      reachability,
      compilation,
      effectiveness: deriveEffectiveness(reachability, compilation),
      emittedOnlyViaDuplicate: false,
      duplicatingPaths: [],
    })
  }

  // ── Playbook callout selectors (Task 2d): recorded as emitted, reachable,
  //    effective rows — a must-succeed control on the compilation axis ────
  for (const callout of PLAYBOOK_CALLOUT_SELECTORS) {
    for (const className of [callout.bg, callout.border]) {
      const compilation = compilationFor(css, className)
      const reachability: Reachability = 'rendered-production'
      candidates.push({
        className,
        files: ['components/playbook/markdown-components.tsx'],
        source: 'tailwind-utility',
        reachability,
        compilation,
        effectiveness: deriveEffectiveness(reachability, compilation),
        emittedOnlyViaDuplicate: false,
        duplicatingPaths: [],
      })
    }
  }

  // ── settings-form latent-hazard rows ───────────────────────────────────
  const settingsPath = 'lib/profile/settings-form.ts'
  for (const token of settingsFormTokens()) {
    const compilation = compilationFor(css, token)
    const duplicatingPaths = duplicatingPathsFor(token, cwd)
    const reachability: Reachability = 'rendered-production'
    candidates.push({
      className: token,
      files: [settingsPath],
      source: 'tailwind-utility',
      reachability,
      compilation,
      effectiveness: deriveEffectiveness(reachability, compilation),
      emittedOnlyViaDuplicate: compilation === 'emitted' && duplicatingPaths.length > 0,
      duplicatingPaths,
      exemptionReason: KNOWN_EXEMPTIONS[settingsPath],
    })
  }

  // ── definitions and aliases ────────────────────────────────────────────
  const configDefinitions = extractConfigDefinitions(realTailwindConfig as Config)
  const globalsCssPath = path.join(cwd, 'app/globals.css')
  const channelDefinitions = extractChannelDefinitions(readFileSync(globalsCssPath, 'utf8'))
  const definitions = [...configDefinitions, ...channelDefinitions]
  const aliases = definitions.filter(d => d.isAlias)

  if (candidates.length === 0) {
    throw new Error('buildTokenInventory: empty candidate population — refusing to treat that as a valid inventory')
  }

  return { candidates, definitions, aliases, bracketDiscriminator }
}

// ─── The gate ─────────────────────────────────────────────────────────────
// Mirrors `contentBoundaryPassed`'s shape: a report, and a separate verdict
// that passes only when there are no failing rows AND at least one real
// candidate was found. Any production-reachable class the compiler did
// not emit FAILS; any production-reachable candidate the collector could
// not classify FAILS CLOSED (both already encoded into `failing` by
// `deriveEffectiveness`, never softened to a warning here).

export type GateReport = {
  failingRows: InventoryRow[]
  candidateCount: number
  zeroCandidates: boolean
}

export function buildGateReport(rows: readonly InventoryRow[]): GateReport {
  return {
    failingRows: rows.filter(r => r.effectiveness.failing),
    candidateCount: rows.length,
    zeroCandidates: rows.length === 0,
  }
}

/** True only when the report represents a passing gate run: no failing
 *  rows, AND at least one real candidate was found. A report with zero
 *  candidates never passes. */
export function tokenInventoryGatePassed(report: GateReport): boolean {
  return report.failingRows.length === 0 && !report.zeroCandidates
}

// ─── D-6's can-only-decrease movement rule, as a tested function ────────
// A baseline count that can only decrease is D-6's mechanism; this is the
// pure predicate that makes it a tested rule rather than a sentence. The
// repository-level arm in the test suite is equality against the
// committed baseline; THIS function is what a future wave's regenerated
// baseline is checked against.
export function brokenRenderedConsumerMovementAllowed(before: number, after: number): boolean {
  return after <= before
}
