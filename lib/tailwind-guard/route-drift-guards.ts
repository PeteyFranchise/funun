// ─── Route-surface drift guards (42.4) ──────────────────────────────────
//
// Two guards, both AST-backed, both answering a question a grep cannot:
//
//   1. `classifyRouteByAst` — is this route a non-rendering redirect, or
//      does it render? `app/(artist)/deals/page.tsx` imports `redirect`
//      from `next/navigation` (`:1`) and calls it twice (`:32`, `:38`) as
//      an auth guard, then renders a 125-line server component. It is the
//      named POSITIVE CONTROL for this function: an import-based detector
//      classifies it `redirect` and is wrong; this one must return
//      `rendered`.
//
//   2. `checkFixedLightPrintIsland` — does the one declared fixed-light
//      print surface still consume nothing from either artist policy, and
//      still paint only from the palette it declares? It PERMITS the
//      declared print palette. `bg-white` and `text-white` are the correct
//      paint for a print document on white paper; a "zero white" assertion
//      here would be factually wrong and would fail on correct code.
//
// Both read class text out of the AST literal corpus, so comment text is
// structurally unable to satisfy any match — no second copy of
// `blankCommentsPreservingPositions` (surface-closure.ts:109) is made or
// needed. No jsdom import, direct or transitive.

import path from 'node:path'
import { VARIANT_CHAIN, MODIFIER_GROUP } from './d9-census'
import { LEGACY_VOCABULARY, transitiveClosure } from './surface-closure'
import type { PrintPalette } from './artist-route-manifest'
import {
  buildLiteralCorpus,
  corpusLineOfOffset,
  findCallsToIdentifier,
  findJsxAttributes,
  findJsxElements,
  findLocalRenderedComponents,
  findNamedImportBindings,
  parseRouteFile,
  type LiteralCorpus,
} from './route-surface-ast'

export const NEXT_NAVIGATION = 'next/navigation'
export const REDIRECT_IMPORT_NAME = 'redirect'

// ─── Paint scanning vocabulary ──────────────────────────────────────────

/** Every raw Tailwind colour family the V2 ruling names, plus the two
 * achromatic ones. Longest-first so `fuchsia` cannot be shadowed and
 * `grey` does not swallow `gray`. */
export const PAINT_FAMILIES = [
  'white',
  'black',
  'neutral',
  'gray',
  'grey',
  'zinc',
  'slate',
  'stone',
  'indigo',
  'violet',
  'purple',
  'fuchsia',
  'blue',
  'cyan',
  'sky',
  'teal',
  'red',
  'rose',
  'orange',
  'amber',
  'yellow',
  'lime',
  'emerald',
  'green',
  'pink',
] as const
export type PaintFamily = (typeof PAINT_FAMILIES)[number]

/** Utility prefixes that paint. A superset of the legacy census's six: this
 * scanner must also see gradient stops, divides, placeholders, fills,
 * strokes and carets, per the V2 inventory list. */
const PAINT_PREFIX_GROUP =
  '(?:bg|text|border|outline|accent|decoration|ring|divide|from|via|to|placeholder|fill|stroke|caret|shadow)'

function familyAlternation(): string {
  return [...PAINT_FAMILIES].sort((a, b) => b.length - a.length).join('|')
}

export type PaintUsage = { utility: string; family: PaintFamily; line: number }

/** Every raw-palette colour utility in a literal corpus. */
export function findPaintUsages(corpus: LiteralCorpus): PaintUsage[] {
  const regex = new RegExp(
    `(?<![\\w:-])${VARIANT_CHAIN}${PAINT_PREFIX_GROUP}-(?:${familyAlternation()})(?:-(?:50|[1-9]00|950))?${MODIFIER_GROUP}(?![\\w-])`,
    'g'
  )
  const out: PaintUsage[] = []
  let m: RegExpExecArray | null
  while ((m = regex.exec(corpus.text)) !== null) {
    const utility = m[0]
    const family = (familyAlternation()
      .split('|')
      .find(f => new RegExp(`-${f}(?:-|/|$)`).test(utility)) ?? 'white') as PaintFamily
    out.push({
      utility,
      family,
      line: corpus.realLine(corpusLineOfOffset(corpus.text, m.index)),
    })
  }
  return out
}

export type CssColourUsage = { property: string; value: string; line: number }

/** Colour-bearing CSS declarations inside the module's own literal corpus —
 * this is what reaches the island's inline `<style>` block, whose
 * `background: white` is real paint that no className scanner would see. */
export function findCssColourDeclarations(corpus: LiteralCorpus): CssColourUsage[] {
  const regex =
    /(background-color|background|border-color|outline-color|color|fill|stroke)\s*:\s*([^;}\n]+)/g
  const out: CssColourUsage[] = []
  let m: RegExpExecArray | null
  while ((m = regex.exec(corpus.text)) !== null) {
    out.push({
      property: m[1],
      value: m[2].trim(),
      line: corpus.realLine(corpusLineOfOffset(corpus.text, m.index)),
    })
  }
  return out
}

function findAll(corpus: LiteralCorpus, regex: RegExp): { match: string; line: number }[] {
  const out: { match: string; line: number }[] = []
  let m: RegExpExecArray | null
  const re = new RegExp(regex.source, regex.flags.includes('g') ? regex.flags : `${regex.flags}g`)
  while ((m = re.exec(corpus.text)) !== null) {
    out.push({ match: m[0], line: corpus.realLine(corpusLineOfOffset(corpus.text, m.index)) })
  }
  return out
}

// ─── Guard 1: redirect classification and destination ───────────────────

export type RouteAstClassification = 'rendered' | 'redirect' | 'inert'

export type RouteAstFacts = {
  entryModule: string
  classification: RouteAstClassification
  jsxElementCount: number
  localRenderedComponents: string[]
  redirectLocalBinding: string | null
  redirectCallTargets: (string | null)[]
  moduleClosure: string[]
}

/**
 * Classifies a route from its syntax tree alone.
 *
 * - ANY JSX element in the module -> `rendered`. This is the arm that
 *   catches `deals`, whose `redirect` import proves nothing.
 * - No JSX and a `next/navigation` `redirect` binding that is actually
 *   CALLED -> `redirect`.
 * - Neither -> `inert`, reported rather than silently folded into either.
 */
export function readRouteAstFacts(entryModule: string, repoRoot: string = process.cwd()): RouteAstFacts {
  const abs = path.join(repoRoot, entryModule)
  const sf = parseRouteFile(abs)

  const jsx = findJsxElements(sf)
  const locals = findLocalRenderedComponents(sf).map(c => c.name)
  const binding = findNamedImportBindings(sf, NEXT_NAVIGATION).find(
    b => b.imported === REDIRECT_IMPORT_NAME
  )
  const calls = binding ? findCallsToIdentifier(sf, binding.local) : []

  const closure = transitiveClosure([abs], repoRoot)
  const moduleClosure = [...closure.reached]
    .map(f => path.relative(repoRoot, f).split(path.sep).join('/'))
    .sort()

  let classification: RouteAstClassification = 'inert'
  if (jsx.length > 0) classification = 'rendered'
  else if (binding && calls.length > 0) classification = 'redirect'

  return {
    entryModule,
    classification,
    jsxElementCount: jsx.length,
    localRenderedComponents: locals,
    redirectLocalBinding: binding ? binding.local : null,
    redirectCallTargets: calls.map(c => c.literalArgument),
    moduleClosure,
  }
}

export type GuardResult = { ok: boolean; violations: string[]; facts: RouteAstFacts }

/**
 * The redirect drift guard. Asserts, for a route the manifest classifies
 * `redirect`: no JSX · a `redirect` binding imported from `next/navigation`
 * · that binding invoked with the exact literal target the manifest records
 * · no reachable local rendered component population · a tracked module
 * closure of exactly the route module.
 */
export function checkRedirectRoute(options: {
  entryModule: string
  expectedTarget: string
  repoRoot?: string
}): GuardResult {
  const repoRoot = options.repoRoot ?? process.cwd()
  const facts = readRouteAstFacts(options.entryModule, repoRoot)
  const violations: string[] = []
  const id = options.entryModule

  if (facts.jsxElementCount > 0) {
    violations.push(
      `REDIRECT ROUTE RENDERS JSX: ${id} contains ${facts.jsxElementCount} JSX element(s); a route classified redirect must render nothing`
    )
  }
  if (facts.localRenderedComponents.length > 0) {
    violations.push(
      `REDIRECT ROUTE HAS A RENDERED COMPONENT POPULATION: ${id} declares ${facts.localRenderedComponents.join(', ')}`
    )
  }
  if (facts.redirectLocalBinding === null) {
    violations.push(
      `REDIRECT BINDING ABSENT: ${id} has no \`${REDIRECT_IMPORT_NAME}\` binding imported from \`${NEXT_NAVIGATION}\``
    )
  } else if (facts.redirectCallTargets.length === 0) {
    violations.push(`REDIRECT NEVER INVOKED: ${id} imports \`${facts.redirectLocalBinding}\` but never calls it`)
  } else {
    if (facts.redirectCallTargets.length !== 1) {
      violations.push(
        `REDIRECT INVOKED ${facts.redirectCallTargets.length} TIMES: ${id} must have exactly one redirect call for its destination to be a single checkable fact`
      )
    }
    for (const target of facts.redirectCallTargets) {
      if (target === null) {
        violations.push(`REDIRECT DESTINATION NOT A LITERAL: ${id} calls redirect with a computed argument, so no destination can be asserted`)
      } else if (target !== options.expectedTarget) {
        violations.push(
          `REDIRECT DESTINATION DRIFT: ${id} redirects to ${JSON.stringify(target)} but the manifest records ${JSON.stringify(options.expectedTarget)}`
        )
      }
    }
  }
  if (facts.classification !== 'redirect') {
    violations.push(
      `CLASSIFICATION DRIFT: ${id} reads as ${JSON.stringify(facts.classification)} from its syntax tree, not "redirect"`
    )
  }
  if (facts.moduleClosure.length !== 1 || facts.moduleClosure[0] !== id) {
    violations.push(
      `REDIRECT MODULE CLOSURE GREW: ${id} reaches ${facts.moduleClosure.length} tracked module(s) [${facts.moduleClosure.join(', ')}]; a non-rendering redirect must close over exactly itself`
    )
  }

  return { ok: violations.length === 0, violations, facts }
}

// ─── Guard 2: the fixed-light print island ──────────────────────────────

export type IslandReport = {
  ok: boolean
  violations: string[]
  declarationCount: number
  literalCount: number
  paintUsages: PaintUsage[]
  cssColourDeclarations: CssColourUsage[]
  familiesFound: string[]
  utilitiesFound: string[]
}

/**
 * The fixed-light print-island guard. PERMITS the declared print palette;
 * asserts no artist-policy consumption of any kind.
 */
export function checkFixedLightPrintIsland(options: {
  entryModule: string
  palette: PrintPalette
  repoRoot?: string
}): IslandReport {
  const repoRoot = options.repoRoot ?? process.cwd()
  const { palette } = options
  const id = options.entryModule
  const sf = parseRouteFile(path.join(repoRoot, id))
  const corpus = buildLiteralCorpus(sf)
  const violations: string[] = []

  // ── Non-vacuity, before any membership verdict ───────────────────────
  if (corpus.literalCount === 0) {
    violations.push(`EMPTY LITERAL CORPUS: ${id} yielded zero string/template literals; no paint verdict may be accepted over an empty corpus`)
  }

  // ── 1. The declaration, exactly once ─────────────────────────────────
  const declarations = findJsxAttributes(sf, palette.declarationAttribute)
  const matching = declarations.filter(d => d.value === palette.declarationValue)
  if (matching.length !== 1) {
    violations.push(
      `ISLAND DECLARATION COUNT: ${id} carries ${matching.length} \`${palette.declarationAttribute}="${palette.declarationValue}"\` declaration(s); exactly one is required`
    )
  }
  if (declarations.length !== matching.length) {
    const stray = declarations.filter(d => d.value !== palette.declarationValue)
    violations.push(
      `ISLAND DECLARATION VALUE DRIFT: ${id} carries \`${palette.declarationAttribute}\` with unexpected value(s) ${stray.map(s => JSON.stringify(s.value)).join(', ')}`
    )
  }

  // ── 2. No eleven-key legacy utilities ────────────────────────────────
  const legacyRegex = new RegExp(
    `(?<![\\w:-])${VARIANT_CHAIN}(?:bg|text|border|outline|accent|decoration|ring)-(?:${[...LEGACY_VOCABULARY]
      .sort((a, b) => b.length - a.length)
      .join('|')})${MODIFIER_GROUP}(?![\\w])`,
    'g'
  )
  for (const hit of findAll(corpus, legacyRegex)) {
    violations.push(`ISLAND CARRIES A LEGACY KEY: ${id}:${hit.line} uses \`${hit.match}\``)
  }

  // ── 3/4. No theme-* and no d9* utilities ─────────────────────────────
  for (const hit of findAll(corpus, /(?<![\w:-])(?:[a-zA-Z0-9_-]+:)*[a-z-]+-theme-[a-z0-9-]+/g)) {
    violations.push(`ISLAND CARRIES A CANONICAL THEME ROLE: ${id}:${hit.line} uses \`${hit.match}\``)
  }
  for (const hit of findAll(corpus, /(?<![\w:-])(?:[a-zA-Z0-9_-]+:)*[a-z-]+-d9[a-z0-9-]*/g)) {
    violations.push(`ISLAND CARRIES A d9 UTILITY: ${id}:${hit.line} uses \`${hit.match}\``)
  }

  // ── 5. No raw canonical CSS-variable consumers ───────────────────────
  for (const hit of findAll(corpus, /var\(\s*--[a-zA-Z0-9-]+/g)) {
    violations.push(`ISLAND CONSUMES A RAW CSS VARIABLE: ${id}:${hit.line} reads \`${hit.match})\``)
  }

  // ── 6. No artist policy marker inside the island ─────────────────────
  for (const hit of findAll(corpus, /fnart-(?:canon|legacy)/g)) {
    violations.push(`ISLAND CARRIES AN ARTIST POLICY MARKER: ${id}:${hit.line} declares \`${hit.match}\``)
  }

  // ── 7/8. Palette membership, families and utilities ──────────────────
  const paintUsages = findPaintUsages(corpus)
  const familiesFound = [...new Set(paintUsages.map(p => p.family))].sort()
  const utilitiesFound = [...new Set(paintUsages.map(p => p.utility))].sort()

  if (paintUsages.length === 0) {
    violations.push(
      `NO PAINT FOUND: ${id} yielded zero raw-palette utilities; the island is known to paint (bg-white, text-neutral-*), so an empty result means the scanner did not run against real class text`
    )
  }
  for (const family of familiesFound) {
    if (!palette.families.includes(family)) {
      const sites = paintUsages.filter(p => p.family === family)
      violations.push(
        `UNCLASSIFIED COLOUR FAMILY: ${id} paints with \`${family}\` at ${sites
          .map(s => `${s.utility}@${s.line}`)
          .join(', ')}; the declared print palette permits only [${palette.families.join(', ')}]`
      )
    }
  }
  for (const usage of paintUsages) {
    if (!palette.utilities.includes(usage.utility)) {
      violations.push(
        `UNDECLARED PRINT UTILITY: ${id}:${usage.line} uses \`${usage.utility}\`, which the declared print palette does not enumerate`
      )
    }
  }

  // ── Raw CSS colour values in the island's own <style> block ──────────
  const cssColourDeclarations = findCssColourDeclarations(corpus)
  for (const decl of cssColourDeclarations) {
    if (!palette.cssColourValues.includes(decl.value)) {
      violations.push(
        `UNDECLARED PRINT CSS COLOUR: ${id}:${decl.line} declares \`${decl.property}: ${decl.value}\`, which the declared print palette does not enumerate`
      )
    }
  }

  return {
    ok: violations.length === 0,
    violations,
    declarationCount: matching.length,
    literalCount: corpus.literalCount,
    paintUsages,
    cssColourDeclarations,
    familiesFound,
    utilitiesFound,
  }
}
