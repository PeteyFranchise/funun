// ─── White-at-alpha CONTEXT census (42.4b) ──────────────────────────────
//
// WHAT THIS ANSWERS, and why a token list could not.
//
// The 42.4 census reports WHICH tokens exist and WHERE. The 2026-12-30
// ruling asked a different question: a `text-white/40` cannot be converted
// by looking at `text-white/40`. Two sites spelled identically are
// different decisions when one sits on the ordinary warm panel and the
// other sits on a brand gradient — the ruling is explicit that "this file
// uses white is not sufficient", and that the guard must check the
// CONTEXTUAL role. So every finding here carries the surface it renders
// on, the foreground role it plays, its opacity, and its state.
//
// WHAT IT DOES NOT DO: convert anything, and decide nothing. The
// `proposedRole` field on every row is a PROPOSAL FOR THE OWNER, named as
// such in the artifact. Naming and valuing the alpha-bearing roles is the
// design ruling this measurement exists to make answerable; it is not this
// module's to make, and no consumer should read `proposedRole` as settled.
//
// NO jsdom, directly or transitively. This module imports `typescript`,
// node builtins, `./route-surface-ast` and `./canonical-paint` — none of
// which reach `./computed-style`. A static import of that module breaks
// EVERY Jest suite in this repository under its CJS loader.
//
// COMMENT SAFETY is obtained STRUCTURALLY, not by a second blanking
// handler: every class string below is read from the AST's string and
// template literal nodes, and a comment is trivia rather than a literal, so
// comment text cannot reach the corpus at all. `surface-closure.ts` keeps
// the only copy of `blankCommentsPreservingPositions`; this module does not
// need it and must not grow one.

import path from 'node:path'
import * as ts from 'typescript'
import { parseRouteFile } from './route-surface-ast'
import type { PaintFinding } from './canonical-paint'

// ─── Surface semantics, stated before anything is counted ───────────────
//
// The four verdicts are the ruling's, and the definitions below are what
// this module means by them. Writing them down is load-bearing: Funūn's
// app shell is DARK BY DEFAULT, so "a deliberately dark surface" — the
// ruling's example of an inverse context — is not actually an inverse of
// anything here. The genuine inverse is a LIGHT island. Reading the
// ruling's wording literally would have classified the entire application
// as inverse-surface and made the whole measurement vacuous.

export type SurfaceVerdict =
  /** The ordinary warm/dark Funūn ground or panel. Cream `theme-ink` is
   * the intended default here, so pure white is a candidate for
   * conversion. */
  | 'normal-surface'
  /** A saturated brand or status FILL — a gradient, a brand colour, a
   * status colour at full strength. White is a legible contrast decision
   * against it, so it is a candidate for an allowlisted exception. */
  | 'brand-surface'
  /** A deliberately LIGHT surface. White text on one is a contrast DEFECT,
   * not a style. Measured, not assumed: the artist union's only light
   * island is the fixed-light print surface, which carries its own
   * declared palette and its own exception register entry. */
  | 'inverse-surface'
  /** The honest answer. The surface could not be determined from the
   * rendered ancestry or from the call sites inside the measured
   * population. */
  | 'unresolved'

/** Below this, a background utility is a WASH: it tints the surface
 * underneath without replacing it, so the surface beneath still governs
 * what the foreground must contrast against. A `bg-white/[0.03]` over the
 * shell ground is still the shell ground. */
export const WASH_ALPHA_CEILING = 0.25

/** Saturated brand and status FILLS. */
const BRAND_FILL =
  /^(grad(-money)?|nav-rail|gradient-to-|brandindigo|brandfuchsia|(indigo|fuchsia|violet|purple|blue|amber|emerald|rose|red|sky|cyan|green|orange|yellow)-\d{2,3}|theme-(doing|people|money|done|blocked|success|warning|danger)|accent|primary)$/

/** Deliberately LIGHT fills. `lav` is `#d4d4d8` and `theme-ink` is the
 * cream `236 230 218`; both are light surfaces, and both are listed by
 * VALUE rather than by the connotation of their names. */
const LIGHT_FILL = /^(white|lav|(neutral|zinc|gray|slate|stone)-(50|[1-4]\d{2})|theme-ink(-2|-3)?)$/

/** The ordinary dark Funūn surface.
 *
 * `ink` IS IN THIS LIST AND THAT LOOKS WRONG, so it is justified here
 * rather than left to be queried: the legacy `ink` key is `#000000`, a
 * BACKGROUND, while the canonical `theme-ink` role is the cream `236 230
 * 218`, a FOREGROUND. Two keys one character apart mean opposite ends of
 * the contrast. `bg-ink` is the artist shell's own ground
 * (`app/(artist)/layout.tsx:139`), which makes it the most normal surface
 * in the application. */
const NORMAL_FILL =
  /^(card|card2|ink|black|ground|panel(-2)?|theme-(ground|panel|panel-2)|d9bg|d9sf|(neutral|zinc|gray|slate|stone)-(8\d{2}|9\d{2}))$/

const NO_PAINT = new Set(['transparent', 'none', 'inherit', 'current'])

// ─── Token arithmetic ───────────────────────────────────────────────────

/** The opacity a utility asks for, as a 0..1 number. `null` means the
 * utility wrote no modifier at all — which is NOT the same as 1.0 for a
 * config token that carries a fixed alpha of its own, hence
 * `configWashTokens` below. */
export function utilityAlpha(token: string): number | null {
  const m = token.match(/\/(\[?)([0-9]*\.?[0-9]+)\]?$/)
  if (!m) return null
  const v = parseFloat(m[2])
  return v > 1 ? v / 100 : v
}

/** The opacity LABEL used for grouping: the verbatim modifier, or `FULL`.
 * Kept as the written text rather than a number so `/[0.03]` and `/3` stay
 * distinguishable in the report — they render identically and are written
 * differently, and the owner is deciding about written forms. */
export function alphaLabel(token: string): string {
  const m = token.match(/\/(\[[0-9]*\.?[0-9]+\]|[0-9]+(?:\.[0-9]+)?)$/)
  return m ? m[1].replace(/^\[|\]$/g, '') : 'FULL'
}

/** The variant chain, e.g. `hover`, `focus`, `placeholder`. */
export function variantsOf(token: string): string[] {
  return token.replace(/\/.*$/, '').split(':').slice(0, -1)
}

/** base | hover | focus | placeholder | a compound chain, verbatim. */
export function stateOf(token: string): string {
  const v = variantsOf(token)
  return v.length === 0 ? 'base' : v.join(':')
}

/** The rendered ROLE the paint plays, from its utility prefix. */
export function foregroundRole(prefix: string | null, token: string): string {
  const p = prefix ?? ''
  if (variantsOf(token).includes('placeholder') || p === 'placeholder') return 'placeholder'
  if (p === 'text') return 'text'
  if (p === 'bg') return 'wash'
  if (p === 'divide' || p.startsWith('border')) return 'border'
  if (p === 'ring' || p === 'ring-offset' || p === 'outline') return 'ring'
  if (p === 'from' || p === 'via' || p === 'to') return 'gradient-stop'
  if (p === 'decoration' || p === 'accent' || p === 'caret') return p
  return p || 'unknown'
}

/** The bare colour key of a background utility, with variants and modifier
 * stripped: `hover:bg-theme-panel/40` -> `theme-panel`. */
export function bareBackgroundKey(token: string): string {
  return token
    .replace(/^(?:[a-zA-Z0-9_-]+:)*/, '')
    .replace(/^bg-/, '')
    .replace(/\/.*$/, '')
}

// ─── AST helpers ────────────────────────────────────────────────────────

const sourceCache = new Map<string, ts.SourceFile>()
function sourceOf(file: string): ts.SourceFile {
  const hit = sourceCache.get(file)
  if (hit) return hit
  const sf = parseRouteFile(file)
  sourceCache.set(file, sf)
  return sf
}

/** Every string and template literal text inside a node, joined. */
function literalTextOf(node: ts.Node): string {
  const out: string[] = []
  const visit = (n: ts.Node): void => {
    if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) out.push(n.text)
    else if (ts.isTemplateExpression(n)) {
      out.push(n.head.text)
      for (const s of n.templateSpans) out.push(s.literal.text)
    }
    n.forEachChild(visit)
  }
  visit(node)
  return out.join(' ')
}

export type JsxEl = ts.JsxElement | ts.JsxSelfClosingElement
const openingOf = (el: JsxEl): ts.JsxOpeningLikeElement => (ts.isJsxElement(el) ? el.openingElement : el)
export const tagNameOf = (el: JsxEl): string => openingOf(el).tagName.getText()

/** `className`, `class`, and every `*ClassName` prop. The suffix form
 * matters: `CollaboratorCard.tsx:346` hands two different `text-white`
 * spellings to `CollaboratorIdentityLabel` through `nameClassName`, and a
 * scanner that only knew `className` would see neither. */
const isClassAttrName = (n: string): boolean => /^(className|class)$/.test(n) || /[Cc]lassName$/.test(n)

export function classTextOf(el: JsxEl): string {
  const parts: string[] = []
  for (const a of openingOf(el).attributes.properties) {
    if (!ts.isJsxAttribute(a) || !a.initializer) continue
    if (!isClassAttrName(a.name.getText())) continue
    parts.push(literalTextOf(a.initializer))
  }
  return parts.join(' ')
}

export type ModuleJsx = { sf: ts.SourceFile; elements: JsxEl[]; parentOf: Map<JsxEl, JsxEl> }

export function moduleJsx(file: string): ModuleJsx {
  const sf = sourceOf(file)
  const elements: JsxEl[] = []
  const visit = (n: ts.Node): void => {
    if (ts.isJsxElement(n) || ts.isJsxSelfClosingElement(n)) elements.push(n)
    n.forEachChild(visit)
  }
  visit(sf)
  const parentOf = new Map<JsxEl, JsxEl>()
  for (const el of elements) {
    let p: ts.Node | undefined = el.parent
    while (p) {
      if (ts.isJsxElement(p) || ts.isJsxSelfClosingElement(p)) {
        parentOf.set(el, p)
        break
      }
      p = p.parent
    }
  }
  return { sf, elements, parentOf }
}

/** Background utilities from an element up through its JSX ancestors, in
 * nearest-first order. */
export function backgroundChain(el: JsxEl, parentOf: Map<JsxEl, JsxEl>): string[] {
  const out: string[] = []
  let cur: JsxEl | undefined = el
  let depth = 0
  while (cur && depth < 24) {
    for (const tok of classTextOf(cur).split(/\s+/)) {
      if (/^(?:[a-zA-Z0-9_-]+:)*bg-/.test(tok)) out.push(tok)
    }
    cur = parentOf.get(cur)
    depth += 1
  }
  return out
}

// ─── The surface resolver ───────────────────────────────────────────────

export type SurfaceHit = { verdict: SurfaceVerdict; why: string }

/**
 * Walks a nearest-first background chain and returns the first OPAQUE fill
 * it classifies. `null` means "nothing in this chain settles it" — either
 * the chain is empty or every entry is a wash — and the caller must keep
 * looking outward, at the call sites.
 *
 * `configWashTokens` is the set of theme keys whose own VALUE carries a
 * fixed alpha. It must be derived from the Tailwind config and passed in,
 * never guessed from a token's spelling: `bg-theme-warning-bg` and
 * `bg-hair` are written with no modifier and are an 11% and an 8% wash
 * respectively. Treating them as opaque fills classified two sites in this
 * very census wrongly before the set was derived.
 */
export function resolveFromChain(chain: readonly string[], configWashTokens: ReadonlySet<string>): SurfaceHit | null {
  for (const token of chain) {
    const bare = bareBackgroundKey(token)
    if (NO_PAINT.has(bare)) continue
    const alpha = utilityAlpha(token)
    if (alpha !== null && alpha <= WASH_ALPHA_CEILING) continue
    if (alpha === null && configWashTokens.has(bare)) continue
    if (BRAND_FILL.test(bare)) return { verdict: 'brand-surface', why: `bg-${bare} is a saturated brand/status fill` }
    if (LIGHT_FILL.test(bare)) return { verdict: 'inverse-surface', why: `bg-${bare} is a deliberately light surface` }
    if (NORMAL_FILL.test(bare)) return { verdict: 'normal-surface', why: `bg-${bare} is an ordinary dark Funūn surface` }
    return { verdict: 'unresolved', why: `bg-${bare} is an opaque fill this classifier does not enumerate` }
  }
  return null
}

/** Extracts the Tailwind theme keys whose value carries a fixed alpha at or
 * below the wash ceiling. */
export function deriveConfigWashTokens(colors: Record<string, unknown>): Set<string> {
  const out = new Set<string>()
  const walk = (obj: Record<string, unknown>, prefix: string): void => {
    for (const [k, v] of Object.entries(obj)) {
      const key = prefix ? `${prefix}-${k}` : k
      if (typeof v === 'string') {
        const m = v.match(/\/\s*(0?\.\d+)\s*\)/) ?? v.match(/rgba?\([^)]*,\s*(0?\.\d+)\s*\)/)
        if (m && parseFloat(m[1]) <= WASH_ALPHA_CEILING) out.add(key)
      } else if (v && typeof v === 'object') {
        walk(v as Record<string, unknown>, key)
      }
    }
  }
  walk(colors, '')
  return out
}

// ─── Cross-module resolution ────────────────────────────────────────────

export type ImportEdge = { file: string; localNames: string[] }

/** Which modules in `population` render which, and under what local names.
 * Restricted to the population on purpose: a caller outside it is OUTSIDE
 * THE MEASURED SET, and resolving through it would import a surface this
 * census has not verified. */
export function buildComponentImporters(population: readonly string[]): Map<string, ImportEdge[]> {
  const members = new Set(population)
  const out = new Map<string, ImportEdge[]>()
  const resolve = (from: string, spec: string): string | null => {
    let base: string | null = null
    if (spec.startsWith('@/')) base = spec.slice(2)
    else if (spec.startsWith('.')) base = path.posix.normalize(path.posix.join(path.posix.dirname(from), spec))
    if (!base) return null
    for (const ext of ['.tsx', '.ts', '/index.tsx', '/index.ts']) if (members.has(base + ext)) return base + ext
    return members.has(base) ? base : null
  }
  for (const file of population) {
    for (const st of sourceOf(file).statements) {
      if (!ts.isImportDeclaration(st) || !ts.isStringLiteral(st.moduleSpecifier)) continue
      const target = resolve(file, st.moduleSpecifier.text)
      if (!target) continue
      const names: string[] = []
      const clause = st.importClause
      if (clause?.name) names.push(clause.name.text)
      if (clause?.namedBindings && ts.isNamedImports(clause.namedBindings)) {
        for (const e of clause.namedBindings.elements) names.push(e.name.text)
      }
      // A component is an identifier JSX can use as a tag, i.e. capitalised.
      const components = names.filter(n => /^[A-Z]/.test(n))
      if (components.length === 0) continue
      if (!out.has(target)) out.set(target, [])
      out.get(target)!.push({ file, localNames: components })
    }
  }
  return out
}

export type SurfaceResolverOptions = {
  population: readonly string[]
  configWashTokens: ReadonlySet<string>
  /** The module whose root establishes the application surface, and the
   * classes on that root. Passed in with its coordinates rather than
   * discovered, because it is OUTSIDE the measured population — no page
   * imports the layout, the framework injects it — and a resolver that
   * silently invented a root would be unfalsifiable. */
  shellRoot: { module: string; classes: string }
}

export type SurfaceResolver = {
  /** Surfaces a module can be rendered on, resolved through its callers. */
  surfacesOf: (file: string) => SurfaceHit[]
  importers: Map<string, ImportEdge[]>
}

export function buildSurfaceResolver(options: SurfaceResolverOptions): SurfaceResolver {
  const importers = buildComponentImporters(options.population)
  const cache = new Map<string, SurfaceHit[]>()

  const shellHit = resolveFromChain(
    options.shellRoot.classes.split(/\s+/).filter(t => /^(?:[a-zA-Z0-9_-]+:)*bg-/.test(t)),
    options.configWashTokens
  )

  const surfacesOf = (file: string, stack: readonly string[] = []): SurfaceHit[] => {
    const cached = cache.get(file)
    if (cached) return cached
    if (stack.includes(file)) return [{ verdict: 'unresolved', why: `import cycle: ${[...stack, file].join(' -> ')}` }]

    // Base case: a route module's outermost surface is the injected shell.
    if (/^app\//.test(file)) {
      const r: SurfaceHit[] = [
        shellHit
          ? { verdict: shellHit.verdict, why: `route module -> ${options.shellRoot.module} root: ${shellHit.why}` }
          : {
              verdict: 'unresolved',
              why: `route module -> ${options.shellRoot.module} root paints no opaque fill (classes: ${options.shellRoot.classes})`,
            },
      ]
      cache.set(file, r)
      return r
    }

    const callers = importers.get(file) ?? []
    if (callers.length === 0) {
      const r: SurfaceHit[] = [{ verdict: 'unresolved', why: 'no caller inside the measured population renders this module' }]
      cache.set(file, r)
      return r
    }

    const out: SurfaceHit[] = []
    for (const caller of callers) {
      const { elements, parentOf } = moduleJsx(caller.file)
      const sites = elements.filter(e => caller.localNames.includes(tagNameOf(e)))
      for (const site of sites) {
        const hit = resolveFromChain(backgroundChain(site, parentOf), options.configWashTokens)
        if (hit) out.push({ verdict: hit.verdict, why: `${caller.file} renders it on ${hit.why}` })
        else {
          for (const up of surfacesOf(caller.file, [...stack, file])) {
            out.push({ verdict: up.verdict, why: `${caller.file} (wash-only) <- ${up.why}` })
          }
        }
      }
    }
    if (out.length === 0) out.push({ verdict: 'unresolved', why: 'imported but rendered through no JSX tag (dynamic render)' })
    const uniq = [...new Map(out.map(o => [`${o.verdict}|${o.why}`, o])).values()]
    cache.set(file, uniq)
    return uniq
  }

  return { surfacesOf: (f: string) => surfacesOf(f), importers }
}

// ─── The contextual row ─────────────────────────────────────────────────

export type WhiteContextRow = {
  file: string
  line: number
  token: string
  /** Which of the two closed surfaces owns the module, or SHARED. */
  owner: string
  /** The JSX tag the paint lands on, or `-` when the class text lives in an
   * expression with no owning element in this module. */
  tag: string
  /** The attribute that carried the class text. */
  attr: string
  /** text | border | wash | placeholder | ring | gradient-stop */
  foregroundRole: string
  /** The verbatim opacity modifier, or `FULL`. */
  opacity: string
  /** base | hover | focus | placeholder | a compound chain. */
  state: string
  /** Background utilities from the paint outward, nearest first. */
  backgroundChain: string[]
  surface: SurfaceVerdict
  /** The citation chain that produced `surface`, so the verdict is
   * checkable rather than asserted. */
  surfaceWhy: string
  /** A PROPOSAL FOR THE OWNER TO ACCEPT OR REJECT. Not a decision, and
   * recorded nowhere as one. */
  proposedRole: string
}

/**
 * A PROPOSED grouping only. Alpha-bearing white keeps the white channel
 * and the written opacity, because the ruling is explicit that the four
 * alpha levels must not collapse onto the solid `ink` roles. The names are
 * placeholders shaped like the contract; the owner decides the real ones.
 */
export function proposeRole(row: Omit<WhiteContextRow, 'proposedRole'>): string {
  const inverse = row.surface === 'brand-surface' || row.surface === 'inverse-surface'
  if (row.opacity === 'FULL') {
    if (inverse) return 'PROPOSED theme-ink-inverse (pure white, allowlisted contrast context)'
    return 'PROPOSED theme-ink (cream) — full-opacity white on a normal surface'
  }
  const base = inverse ? 'theme-ink-inverse' : 'theme-ink-inverse'
  switch (row.foregroundRole) {
    case 'border':
      return `PROPOSED theme-hairline/${row.opacity} (alpha-bearing white border role)`
    case 'wash':
      return `PROPOSED theme-veil/${row.opacity} (alpha-bearing white surface wash)`
    case 'placeholder':
      return `PROPOSED theme-ink-placeholder/${row.opacity}`
    default:
      return `PROPOSED ${base}/${row.opacity} (alpha-bearing white ${row.foregroundRole} role)`
  }
}

export type WhiteContextCensusOptions = SurfaceResolverOptions & {
  findings: readonly PaintFinding[]
  ownerOf: (file: string) => string
}

export function buildWhiteContextRows(options: WhiteContextCensusOptions): WhiteContextRow[] {
  const resolver = buildSurfaceResolver(options)
  const rows: WhiteContextRow[] = []
  const files = [...new Set(options.findings.map(f => f.file))].sort()

  for (const file of files) {
    const { sf, elements, parentOf } = moduleJsx(file)
    for (const finding of options.findings.filter(f => f.file === file)) {
      // Find the element whose class attribute both CONTAINS the token and
      // SPANS the finding's line. Containment alone is not enough: the same
      // token appears on many elements in one module.
      let hit: JsxEl | null = null
      let attr = '-'
      for (const el of elements) {
        const match = openingOf(el).attributes.properties.find(
          p =>
            ts.isJsxAttribute(p) &&
            p.initializer !== undefined &&
            isClassAttrName(p.name.getText()) &&
            literalTextOf(p.initializer).split(/\s+/).includes(finding.token)
        )
        if (!match) continue
        const start = sf.getLineAndCharacterOfPosition(match.getStart(sf)).line + 1
        const end = sf.getLineAndCharacterOfPosition(match.getEnd()).line + 1
        if (finding.line < start || finding.line > end) continue
        hit = el
        attr = (match as ts.JsxAttribute).name.getText()
        break
      }

      const chain = hit ? backgroundChain(hit, parentOf) : []
      const direct = hit ? resolveFromChain(chain, options.configWashTokens) : null
      let surface: SurfaceVerdict
      let why: string
      if (direct) {
        surface = direct.verdict
        why = `in-file ancestry: ${direct.why}`
      } else {
        const lead = hit
          ? 'wash-only in-file ancestry; '
          : `class text sits in a ${attr === '-' ? 'dynamic' : attr} expression with no owning JSX element here; `
        const up = resolver.surfacesOf(file)
        const verdicts = [...new Set(up.map(u => u.verdict))]
        if (verdicts.length === 1 && verdicts[0] !== 'unresolved') {
          surface = verdicts[0]
          why = `${lead}caller-resolved: ${up[0].why}`
        } else if (!verdicts.includes('unresolved')) {
          surface = 'unresolved'
          why = `${lead}caller-resolved to MORE THAN ONE surface (${verdicts.join(' + ')})`
        } else {
          surface = 'unresolved'
          why = `${lead}caller: ${up.map(u => u.why).join(' | ')}`
        }
      }

      const partial: Omit<WhiteContextRow, 'proposedRole'> = {
        file,
        line: finding.line,
        token: finding.token,
        owner: options.ownerOf(file),
        tag: hit ? tagNameOf(hit) : '-',
        attr,
        foregroundRole: foregroundRole(finding.prefix, finding.token),
        opacity: alphaLabel(finding.token),
        state: stateOf(finding.token),
        backgroundChain: chain,
        surface,
        surfaceWhy: why,
      }
      rows.push({ ...partial, proposedRole: proposeRole(partial) })
    }
  }
  // Deterministic order, so the artifact is byte-identical across runs.
  return rows.sort(
    (a, b) => a.file.localeCompare(b.file) || a.line - b.line || a.token.localeCompare(b.token) || a.tag.localeCompare(b.tag)
  )
}

// ─── Evidence for "intentional step" versus "drift" ─────────────────────

export type AlphaLevelEvidence = {
  foregroundRole: string
  opacity: string
  usages: number
  files: number
  /** Distinct modules that WRITE it, which is the figure that separates a
   * shared design step from one component's private habit. */
  writers: string[]
  states: string[]
  tokens: string[]
}

/**
 * Per-role, per-alpha evidence. Deliberately returns counts and the writer
 * list rather than a verdict: "intentional" and "drift" are the owner's
 * call, and this module's job is to make that call cheap, not to pre-empt
 * it. A level written at one site in one file is EVIDENCE OF a stray; it is
 * not proof of one, because a one-off can be a deliberate one-off.
 */
export function alphaLevelEvidence(rows: readonly WhiteContextRow[]): AlphaLevelEvidence[] {
  const key = (r: WhiteContextRow): string => `${r.foregroundRole}|${r.opacity}`
  const groups = new Map<string, WhiteContextRow[]>()
  for (const r of rows) {
    if (!groups.has(key(r))) groups.set(key(r), [])
    groups.get(key(r))!.push(r)
  }
  return [...groups.entries()]
    .map(([k, rs]) => {
      const [foregroundRoleName, opacity] = k.split('|')
      return {
        foregroundRole: foregroundRoleName,
        opacity,
        usages: rs.length,
        files: new Set(rs.map(r => r.file)).size,
        writers: [...new Set(rs.map(r => r.file))].sort(),
        states: [...new Set(rs.map(r => r.state))].sort(),
        tokens: [...new Set(rs.map(r => r.token))].sort(),
      }
    })
    .sort(
      (a, b) =>
        a.foregroundRole.localeCompare(b.foregroundRole) ||
        b.usages - a.usages ||
        a.opacity.localeCompare(b.opacity)
    )
}
