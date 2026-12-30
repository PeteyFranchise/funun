// ─── V2 canonical-paint predicate and scanner (42.4-02) ─────────────────
//
// WHAT THIS MODULE ANSWERS, and how it differs from the gate next door:
//
//   V1 (surface-closure.ts) — "does this boundary contain any of the
//   ELEVEN NAMED legacy Funun utilities?"  That is the predicate 42.2 and
//   42.3 proved, and `LEGACY_VOCABULARY` is NOT grown here: it has a
//   stable historical meaning, and expanding it would silently change what
//   every earlier report claims to have measured.
//
//   V2 (this module) — "does this boundary contain any UNCLASSIFIED paint
//   outside the canonical semantic contract?"  Two conjuncts:
//     1. the V1 legacy intersection is empty; AND
//     2. every OTHER paint consumer is canonical semantic paint, a named
//        reasoned exception, or a violation.
//
// V2 REQUIRES ZERO UNCLASSIFIED PAINT, NOT ZERO LITERAL COLOUR. That
// distinction is the whole design. `bg-white` on a printed sheet is
// correct paint; a guard that demanded the absence of colour would fail on
// correct code and would teach the next reader to delete colour rather
// than classify it.
//
// WHY THE SCANNER COVERS THE WHOLE TAILWIND PALETTE AND NOT JUST WHITE AND
// INDIGO: a V2 built on white and indigo alone is a SECOND partial
// vocabulary, which is the defect V2 exists to correct. Every default
// Tailwind family is enumerated below, INCLUDING the four this checkout
// currently has zero of (`stone`, `lime`, `teal`, `pink`) — so a zero for
// those is an enumerated finding rather than a population nobody looked
// at.
//
// COMMENT SAFETY — OBTAINED STRUCTURALLY FOR TS/TSX, AND BY THE ONE
// EXPORTED HANDLER FOR CSS:
//   - `.ts` / `.tsx`: class text is read from the AST's string, template
//     and JSX-text literals (`buildLiteralCorpus`). A comment is TRIVIA,
//     not a literal node, so comment text cannot reach the corpus at all.
//     No second copy of a comment handler is written here.
//   - `.css`: there is no literal corpus to read, so this module calls the
//     ONE exported `blankCommentsPreservingPositions` from
//     `./surface-closure`. Never `stripComments` — that one DELETES
//     comment text, shifting every later line number, and every finding
//     below carries a file:line.
// A second copy of either handler is what produced the 65% undercount
// recorded in 42.2-SURFACE-HANDOFF-TEMPLATE.md §7.
//
// DOES NOT IMPORT `./computed-style` OR `./d9-colour-resolve`, directly or
// transitively. jsdom cannot load under this repository's Jest CJS loader,
// and a static import of either module breaks EVERY suite. Computed-colour
// checks live in `scripts/verify-token-contract.ts`.

import { readFileSync } from 'node:fs'
import path from 'node:path'
import * as ts from 'typescript'
import { VARIANT_CHAIN, MODIFIER_GROUP, D9_TOKEN_NAMES } from './d9-census'
import { LEGACY_VOCABULARY, blankCommentsPreservingPositions, trackedFiles } from './surface-closure'
import { parseRouteFile, buildLiteralCorpus, type LiteralCorpus } from './route-surface-ast'

// ─── The paint vocabulary ───────────────────────────────────────────────

/** Every family in Tailwind 3's default colour palette. Enumerated in
 * full, deliberately including families with zero live usages in this
 * checkout, so "zero `teal`" is a measured result and not an unexamined
 * population. */
export const TAILWIND_PALETTE_FAMILIES = [
  'slate',
  'gray',
  'zinc',
  'neutral',
  'stone',
  'red',
  'orange',
  'amber',
  'yellow',
  'lime',
  'green',
  'emerald',
  'teal',
  'cyan',
  'sky',
  'blue',
  'indigo',
  'violet',
  'purple',
  'fuchsia',
  'pink',
  'rose',
] as const
export type PaletteFamily = (typeof TAILWIND_PALETTE_FAMILIES)[number]

/** Scale-free paint families. `white` and `black` carry no numeric step. */
export const ACHROMATIC_FAMILIES = ['white', 'black'] as const

/** Keywords that paint nothing of their own: they inherit, clear, or take
 * the current colour. Counted and reported as their own population, never
 * as a violation — `text-transparent` is how gradient text is clipped. */
export const PAINT_KEYWORDS = ['transparent', 'current', 'inherit'] as const

/**
 * Utility prefixes that paint, RE-EXPORTED from `./paint-prefixes` so this
 * module's importers are unaffected by where the constant now lives.
 *
 * It moved to a leaf module in 42.4-03 because V1's `findLegacyUsages`
 * needs the SAME enumeration and cannot import it from here — this module
 * imports `blankCommentsPreservingPositions` from `surface-closure.ts`, so
 * the reverse edge would be a cycle. Until then V1 used a private
 * seven-prefix group and could not see its own vocabulary as a gradient
 * stop, placeholder, stroke, divide, ring offset or directional border
 * side. There is one definition, in `./paint-prefixes`, and a test asserts
 * both predicates read it.
 */
export { PAINT_PREFIX_GROUP } from './paint-prefixes'
import { PAINT_PREFIX_GROUP } from './paint-prefixes'

/** Tailwind 3 numeric steps. Written out rather than `\d{2,3}` so a
 * non-colour utility that happens to end in digits cannot match. */
const SCALE_GROUP = '(?:50|100|200|300|400|500|600|700|800|900|950)'

/**
 * The canonical semantic contract: the namespaced `theme-*` keys declared
 * in `tailwind.config.ts`. Held as a constant here rather than imported,
 * because importing the Tailwind config pulls its type-only dependency
 * chain into every Jest suite that loads this module. A drift test
 * (`__tests__/canonical-paint-v2.test.ts`) re-reads the real config and
 * asserts exact set equality with this list, so a role added there and not
 * here FAILS rather than silently reading as unclassified paint.
 */
export const CANONICAL_ROLE_KEYS = [
  'theme-border-2',
  'theme-border',
  'theme-ground',
  'theme-panel-2',
  'theme-panel',
  'theme-ink-2',
  'theme-ink-3',
  'theme-ink',
  'theme-doing',
  'theme-people',
  'theme-earnings',
  'theme-success-fg',
  'theme-success-bg',
  'theme-success-line',
  'theme-warning-fg',
  'theme-warning-bg',
  'theme-warning-line',
  'theme-danger-fg',
  'theme-danger-bg',
  'theme-danger-line',
  'theme-wave-unplayed',
] as const

/**
 * The canonical custom properties the `theme-*` keys resolve through,
 * declared in `app/globals.css`'s second `:root` rule. A raw
 * `var(--ink-rgb)` consumer is reading the canonical contract directly —
 * classified, not unclassified — but it is still inventoried, because the
 * ruling asks for raw canonical variable consumers by name.
 */
export const CANONICAL_VARIABLE_ROOTS = [
  'ground',
  'panel',
  'panel-2',
  'ink',
  'ink-2',
  'ink-3',
  'border',
  'border-2',
  'doing',
  'people',
  'earnings',
  'success',
  'warning',
  'danger',
  'danger-fg',
  'wave-unplayed',
] as const

/**
 * `backgroundImage` keys in `tailwind.config.ts` that paint a literal
 * gradient. `bg-grad` and `bg-grad-money` hardcode the legacy brand hexes
 * (#818CF8 / #D946EF and #F4C77B / #F59E0B) and `bg-nav-rail` hardcodes
 * two literal darks. They are config-declared, so they are not "raw"
 * utilities — but they are equally not the canonical semantic contract,
 * and classifying them as canonical would hide a real population behind a
 * config indirection. They get their own named class and count as
 * UNCLASSIFIED pending a per-site disposition.
 */
export const CONFIG_GRADIENT_KEYS = ['grad-money', 'grad', 'nav-rail'] as const

// ─── Finding shape ──────────────────────────────────────────────────────

export type PaintSource = 'class' | 'inline-style' | 'stylesheet'

export type PaintClassification =
  /** One of the eleven named legacy keys. V2 conjunct 1 fails on any. */
  | 'legacy-v1'
  /** A namespaced `theme-*` canonical role. */
  | 'canonical-role'
  /** A `d9*` key: CANONICAL BY RESOLUTION, not an unclassified violation.
   *
   * AMENDED 42.4b per the 2026-12-30 ruling, because the previous wording
   * ("the rename is a later phase's work") left the reader free to read
   * these as outstanding paint debt, and a planner did: it sized 42.4b at
   * 2,117 findings when the semantic population is 770.
   *
   * The resolution is stated by the config itself, not inferred.
   * `tailwind.config.ts:85` carries the mapping in its own comment —
   * `d9bg -> ground, d9sf -> panel, d9ink -> ink, d9mu -> ink-2, d9ac ->
   * doing, d9ac2 -> people` — and `:99-:105` define each key against the
   * canonical channel it names, e.g. `d9sf: 'rgb(var(--panel-rgb) /
   * <alpha-value>)'`. So `bg-d9sf` and `bg-theme-panel` resolve to THE SAME
   * COLOUR, and replacing one with the other changes no rendered output.
   *
   * ONE KEY IS NOT AN `<alpha-value>` ALIAS, and the difference matters to
   * anyone estimating the rename: `d9hair` is `rgb(var(--ink-rgb) / 0.11)`,
   * a FIXED alpha, because Tailwind 3 cannot multiply a token's own alpha
   * by a `/NN` modifier. It resolves to a canonical channel at a fixed
   * eleven hundredths, which is why it is canonical-by-resolution too, but
   * it has no single `theme-*` counterpart to be renamed TO.
   *
   * CONSEQUENCE FOR SCOPE, which is the whole point of the amendment:
   * converting these is mechanical vocabulary normalisation with zero
   * visual effect, and it is counted SEPARATELY — see
   * `CANONICAL_BY_RESOLUTION_CLASSIFICATIONS` and the report's
   * `aliasFindings`. It must never be folded into semantic backfill work,
   * in either direction: it cannot inflate a semantic estimate, and a
   * semantic phase cannot claim credit for retiring it. */
  | 'canonical-transitional'
  /** A raw `var(--<canonical role>)` or `var(--<role>-rgb)` consumer. */
  | 'canonical-variable'
  /** A config `backgroundImage` gradient with literal hexes inside. */
  | 'config-gradient'
  /** A raw Tailwind palette utility: `bg-white`, `text-indigo-400`, ... */
  | 'raw-family'
  /** An arbitrary colour value: `bg-[#1a1400]`, `text-[rgb(...)]`, an
   * inline `style` colour, or a raw CSS declaration. */
  | 'arbitrary-colour'
  /** A `var(--x)` consumer whose property is not a canonical role. */
  | 'unknown-variable'
  /** `transparent` / `current` / `inherit`. Paints nothing of its own. */
  | 'keyword'

export type PaintFinding = {
  /** Repo-relative POSIX path. */
  file: string
  /** 1-based REAL source line. For TS/TSX this is mapped back through the
   * literal corpus; for CSS it survives because comments are blanked, not
   * deleted. */
  line: number
  /** The exact token matched, verbatim, including variant chain and
   * opacity modifier. */
  token: string
  source: PaintSource
  classification: PaintClassification
  /** The palette family, when the classification has one. */
  family: string | null
  /** The paint prefix (`bg`, `text`, `border-t`, `from`, ...) when the
   * finding came from a class utility. */
  prefix: string | null
}

/** The three limits this scanner CANNOT see, measured rather than merely
 * stated. Each is a real population with file:line coordinates. */
/**
 * Where an opaque `className={expr}` gets its class text from, RESOLVED
 * from the module's own syntax rather than guessed.
 *
 * 42.4-02 reported 162 of these with coordinates and said the class text
 * "exists wherever the binding is produced; when that is inside the
 * closure it is scanned there, and when it is a prop supplied by a caller
 * outside the closure it is invisible". True, and not a classification —
 * it left every one of the 162 in a state the reader could mistake for
 * "clear". These four values are the classification, and every site gets
 * exactly one.
 *
 *  - `local-binding`      the expression's root identifier resolves to a
 *                         declaration IN THIS MODULE, so its class text is
 *                         in this module's literal corpus and WAS scanned.
 *  - `imported-binding`   it resolves to an import, so the text is in that
 *                         module — scanned iff that module is in the
 *                         population. Named, so the "iff" is checkable.
 *  - `parameter-binding`  it resolves to a function parameter or a
 *                         destructured prop: the text comes from CALLERS
 *                         and is genuinely outside this module.
 *  - `unresolved-binding` no declaration found in this module at all.
 *                         The only value that is an admission.
 */
export type OpaqueBindingOrigin =
  | 'local-binding'
  | 'imported-binding'
  | 'parameter-binding'
  | 'unresolved-binding'

export type PaintBlindSpot = {
  file: string
  line: number
  kind: 'dynamic-paint-fragment' | 'opaque-classname-binding'
  detail: string
  /** Set for every `opaque-classname-binding`; null for a
   * `dynamic-paint-fragment`, which has no binding to resolve. */
  origin: OpaqueBindingOrigin | null
  /** The root identifier whose declaration was looked up, and — for
   * `imported-binding` — the module specifier it came from. Data for the
   * reader and for the per-site audit; no predicate reads it. */
  rootIdentifier: string | null
  importedFrom: string | null
}

// ─── Regex construction ─────────────────────────────────────────────────

function alternation(values: readonly string[]): string {
  return [...values].sort((a, b) => b.length - a.length).join('|')
}

function boundedClassRegex(body: string): RegExp {
  return new RegExp(`(?<![\\w:-])${VARIANT_CHAIN}${body}${MODIFIER_GROUP}(?![\\w])`, 'g')
}

function buildClassMatchers(): { regex: RegExp; classify: (raw: string) => Omit<PaintFinding, 'file' | 'line' | 'source'> }[] {
  const bare = (raw: string): string => raw.replace(new RegExp(`^${VARIANT_CHAIN}`), '').replace(/\/.*$/, '')
  const splitPrefix = (bareToken: string): { prefix: string; rest: string } => {
    const m = new RegExp(`^(${PAINT_PREFIX_GROUP.slice(3, -1)})-(.*)$`).exec(bareToken)
    if (!m) return { prefix: '', rest: bareToken }
    return { prefix: m[1], rest: m[2] }
  }

  return [
    // 1. The eleven legacy keys — V1's own vocabulary, re-read here so a
    //    V2 report can state conjunct 1 from its own scan rather than
    //    trusting a number computed elsewhere.
    //
    //    NOTE, so the two numbers are never confused: this scan applies
    //    the eleven keys over V2's WIDER prefix set, which adds `divide`,
    //    `from`, `via`, `to`, `placeholder`, `caret`, `fill`, `stroke`,
    //    `shadow` and `ring-offset` to V1's seven. It is therefore a
    //    SUPERSET of V1's own count and must never be reported as "the V1
    //    figure" — the V1 figure comes from `findLegacyUsages` in
    //    `surface-closure.ts`, unchanged, and is re-verified separately by
    //    `scripts/verify-v1-artist-census.ts`.
    {
      regex: boundedClassRegex(`${PAINT_PREFIX_GROUP}-(?:${alternation(LEGACY_VOCABULARY)})`),
      classify: raw => {
        const { prefix, rest } = splitPrefix(bare(raw))
        return { token: raw, classification: 'legacy-v1', family: rest, prefix }
      },
    },
    // 2. Canonical `theme-*` roles.
    {
      regex: boundedClassRegex(`${PAINT_PREFIX_GROUP}-(?:${alternation(CANONICAL_ROLE_KEYS)})`),
      classify: raw => {
        const { prefix, rest } = splitPrefix(bare(raw))
        return { token: raw, classification: 'canonical-role', family: rest, prefix }
      },
    },
    // 3. Transitional `d9*` keys.
    {
      regex: boundedClassRegex(`${PAINT_PREFIX_GROUP}-(?:${alternation(D9_TOKEN_NAMES)})`),
      classify: raw => {
        const { prefix, rest } = splitPrefix(bare(raw))
        return { token: raw, classification: 'canonical-transitional', family: rest, prefix }
      },
    },
    // 4. Config gradients (`bg-grad`, `bg-grad-money`, `bg-nav-rail`).
    {
      regex: boundedClassRegex(`bg-(?:${alternation(CONFIG_GRADIENT_KEYS)})`),
      classify: raw => ({ token: raw, classification: 'config-gradient', family: bare(raw).replace(/^bg-/, ''), prefix: 'bg' }),
    },
    // 5. Raw scale families.
    {
      regex: boundedClassRegex(`${PAINT_PREFIX_GROUP}-(?:${alternation(TAILWIND_PALETTE_FAMILIES)})-${SCALE_GROUP}`),
      classify: raw => {
        const { prefix, rest } = splitPrefix(bare(raw))
        return { token: raw, classification: 'raw-family', family: rest.replace(/-\d+$/, ''), prefix }
      },
    },
    // 6. Raw achromatic families (no scale step).
    {
      regex: boundedClassRegex(`${PAINT_PREFIX_GROUP}-(?:${alternation(ACHROMATIC_FAMILIES)})`),
      classify: raw => {
        const { prefix, rest } = splitPrefix(bare(raw))
        return { token: raw, classification: 'raw-family', family: rest, prefix }
      },
    },
    // 7. Paint keywords.
    {
      regex: boundedClassRegex(`${PAINT_PREFIX_GROUP}-(?:${alternation(PAINT_KEYWORDS)})`),
      classify: raw => {
        const { prefix, rest } = splitPrefix(bare(raw))
        return { token: raw, classification: 'keyword', family: rest, prefix }
      },
    },
  ]
}

/** Arbitrary-value colour utilities: `bg-[#1a1400]`, `text-[rgb(2 6 23)]`,
 * `border-[hsl(...)]`, `ring-[oklch(...)]`, `bg-[var(--x)]`. The bracket
 * body must actually contain a colour producer — `w-[32px]` and
 * `bg-[url(...)]` are not paint and must not be counted as paint. */
const ARBITRARY_CLASS_REGEX = new RegExp(
  `(?<![\\w:-])${VARIANT_CHAIN}(${PAINT_PREFIX_GROUP.slice(3, -1)})-\\[([^\\]]*)\\]${MODIFIER_GROUP}(?![\\w])`,
  'g'
)

const COLOUR_PRODUCER_REGEX = /#[0-9a-fA-F]{3,8}\b|\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color-mix)\s*\(/

const VAR_CONSUMER_REGEX = /var\(\s*(--[A-Za-z0-9_-]+)/g

// ─── Inline `style` colour properties ───────────────────────────────────

/** React style-object properties that paint. Spelled in camelCase as JSX
 * requires, plus the two vendor spellings live in real stylesheets. */
export const INLINE_STYLE_COLOUR_PROPERTIES = [
  'color',
  'background',
  'backgroundColor',
  'backgroundImage',
  'border',
  'borderColor',
  'borderTopColor',
  'borderRightColor',
  'borderBottomColor',
  'borderLeftColor',
  'borderInlineColor',
  'borderBlockColor',
  'outline',
  'outlineColor',
  'fill',
  'stroke',
  'boxShadow',
  'textShadow',
  'textDecorationColor',
  'caretColor',
  'accentColor',
  'columnRuleColor',
  'WebkitTextFillColor',
] as const

/**
 * The same list in CSS kebab spelling, for stylesheet scanning, sorted
 * LONGEST-FIRST. That sort is load-bearing, not cosmetic: regex
 * alternation is leftmost-alternative, so `background|background-color`
 * matches `background` inside `background-color:` and then fails on the
 * `-`, while the word-boundary lookbehind blocks a restart at `color`.
 * Every `background-color` declaration in the repository would have been
 * silently invisible.
 */
export const CSS_COLOUR_PROPERTIES = INLINE_STYLE_COLOUR_PROPERTIES.map(p =>
  p.replace(/^Webkit/, '-webkit-').replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase()
).sort((a, b) => b.length - a.length)

/** CSS-wide keywords and non-paint values that may legally appear in a
 * colour property. Not paint, so not a violation — but enumerated, so
 * `background: none` cannot read as an arbitrary colour. */
const NON_PAINT_VALUES = /^(?:none|unset|initial|revert|revert-layer|auto|0|undefined|null)$/i

function classifyRawValue(value: string): { classification: PaintClassification; family: string | null } {
  if (NON_PAINT_VALUES.test(value.trim())) return { classification: 'keyword', family: value.trim().toLowerCase() }
  const varMatch = /var\(\s*(--[A-Za-z0-9_-]+)/.exec(value)
  if (varMatch) {
    const prop = varMatch[1].replace(/^--/, '').replace(/-rgb$/, '')
    const canonical = (CANONICAL_VARIABLE_ROOTS as readonly string[]).includes(prop)
    return { classification: canonical ? 'canonical-variable' : 'unknown-variable', family: varMatch[1] }
  }
  if (COLOUR_PRODUCER_REGEX.test(value)) return { classification: 'arbitrary-colour', family: null }
  const trimmed = value.trim().toLowerCase()
  if ((PAINT_KEYWORDS as readonly string[]).includes(trimmed) || trimmed === 'currentcolor') {
    return { classification: 'keyword', family: trimmed }
  }
  if (/^(white|black)$/.test(trimmed)) return { classification: 'raw-family', family: trimmed }
  return { classification: 'arbitrary-colour', family: null }
}

// ─── Module scanning (.ts / .tsx) ───────────────────────────────────────

function toRel(absPath: string, repoRoot: string): string {
  return path.relative(repoRoot, absPath).split(path.sep).join('/')
}

function scanCorpusClasses(corpus: LiteralCorpus, file: string): PaintFinding[] {
  const out: PaintFinding[] = []
  const lineOfOffset = (offset: number): number => corpus.realLine(corpus.text.slice(0, offset).split('\n').length)

  for (const matcher of buildClassMatchers()) {
    let m: RegExpExecArray | null
    matcher.regex.lastIndex = 0
    while ((m = matcher.regex.exec(corpus.text)) !== null) {
      out.push({ file, line: lineOfOffset(m.index), source: 'class', ...matcher.classify(m[0]) })
    }
  }

  ARBITRARY_CLASS_REGEX.lastIndex = 0
  let a: RegExpExecArray | null
  while ((a = ARBITRARY_CLASS_REGEX.exec(corpus.text)) !== null) {
    const body = a[2]
    const classified = classifyRawValue(body)
    // `w-[32px]` never reaches here (not a paint prefix); `bg-[url(...)]`
    // and `shadow-[0_1px_2px]` do, and must not be counted as paint.
    if (classified.classification === 'arbitrary-colour' && !COLOUR_PRODUCER_REGEX.test(body) && !/^(white|black)$/i.test(body.trim())) {
      continue
    }
    out.push({ file, line: lineOfOffset(a.index), source: 'class', token: a[0], prefix: a[1], ...classified })
  }

  return out
}

function scanCorpusVariables(corpus: LiteralCorpus, file: string): PaintFinding[] {
  const out: PaintFinding[] = []
  VAR_CONSUMER_REGEX.lastIndex = 0
  let m: RegExpExecArray | null
  while ((m = VAR_CONSUMER_REGEX.exec(corpus.text)) !== null) {
    const prop = m[1].replace(/^--/, '').replace(/-rgb$/, '')
    const canonical = (CANONICAL_VARIABLE_ROOTS as readonly string[]).includes(prop)
    out.push({
      file,
      line: corpus.realLine(corpus.text.slice(0, m.index).split('\n').length),
      source: 'class',
      token: `var(${m[1]})`,
      classification: canonical ? 'canonical-variable' : 'unknown-variable',
      family: m[1],
      prefix: null,
    })
  }
  return out
}

function scanInlineStyles(sf: ts.SourceFile, file: string): PaintFinding[] {
  const out: PaintFinding[] = []
  const props = new Set<string>(INLINE_STYLE_COLOUR_PROPERTIES)

  const lineOf = (pos: number): number => sf.getLineAndCharacterOfPosition(pos).line + 1

  const readObject = (obj: ts.ObjectLiteralExpression): void => {
    for (const p of obj.properties) {
      if (!ts.isPropertyAssignment(p)) continue
      const name = ts.isIdentifier(p.name) || ts.isStringLiteral(p.name) ? p.name.text : null
      if (!name || !props.has(name)) continue
      const init = p.initializer
      const valueText =
        ts.isStringLiteral(init) || ts.isNoSubstitutionTemplateLiteral(init)
          ? init.text
          : init.getText(sf)
      const classified = classifyRawValue(valueText)
      out.push({
        file,
        line: lineOf(p.getStart(sf)),
        source: 'inline-style',
        token: `${name}: ${valueText}`,
        prefix: null,
        ...classified,
      })
    }
  }

  const visit = (node: ts.Node): void => {
    if (ts.isJsxAttribute(node) && node.name.getText(sf) === 'style') {
      const init = node.initializer
      if (init && ts.isJsxExpression(init) && init.expression) {
        const expr = init.expression
        if (ts.isObjectLiteralExpression(expr)) readObject(expr)
        else {
          // `style={styleVar}` — the object is elsewhere. Its literals are
          // still scanned wherever that module lives, if it is in closure.
        }
      }
    }
    ts.forEachChild(node, visit)
  }
  visit(sf)
  return out
}

/**
 * The root identifier of a `className={…}` expression — the one whose
 * declaration decides where the class text comes from.
 *
 * For `p.cls` it is `p`; for `cn(a, b)` it is `cn`; for `a ?? b` it is the
 * first identifier reached in source order. One root per binding, chosen
 * deterministically, so the classification is reproducible.
 */
function rootIdentifierOf(expr: ts.Node): ts.Identifier | null {
  let found: ts.Identifier | null = null
  const walk = (n: ts.Node): void => {
    if (found) return
    if (ts.isPropertyAccessExpression(n)) {
      walk(n.expression)
      return
    }
    if (ts.isIdentifier(n)) {
      found = n
      return
    }
    ts.forEachChild(n, walk)
  }
  walk(expr)
  return found
}

/**
 * Resolves where an opaque binding's class text originates, from this
 * module's own syntax. Declaration lookup is lexical and local: imports
 * first (an import shadows nothing and is unambiguous), then enclosing
 * function parameters walking outward, then module-level and block-level
 * variable declarations.
 *
 * NOT a type-checker resolution, and deliberately so: a `ts.Program` over
 * this repository costs minutes per census run and the question here is
 * answerable syntactically. The honest consequence is that a binding this
 * cannot place returns `unresolved-binding` rather than a guess — the one
 * value that admits it does not know.
 */
function classifyOpaqueBinding(
  sf: ts.SourceFile,
  expr: ts.Node
): { origin: OpaqueBindingOrigin; rootIdentifier: string | null; importedFrom: string | null } {
  const root = rootIdentifierOf(expr)
  if (!root) return { origin: 'unresolved-binding', rootIdentifier: null, importedFrom: null }
  const name = root.text

  // (a) An import binding.
  let importedFrom: string | null = null
  const findImport = (n: ts.Node): void => {
    if (importedFrom) return
    if (ts.isImportDeclaration(n) && n.importClause && ts.isStringLiteral(n.moduleSpecifier)) {
      const clause = n.importClause
      const names: string[] = []
      if (clause.name) names.push(clause.name.text)
      if (clause.namedBindings) {
        if (ts.isNamespaceImport(clause.namedBindings)) names.push(clause.namedBindings.name.text)
        else for (const el of clause.namedBindings.elements) names.push(el.name.text)
      }
      if (names.includes(name)) importedFrom = n.moduleSpecifier.text
    }
    ts.forEachChild(n, findImport)
  }
  findImport(sf)
  if (importedFrom) return { origin: 'imported-binding', rootIdentifier: name, importedFrom }

  // (b) A parameter of an enclosing function, including a destructured
  //     prop — the case where the class text comes from CALLERS.
  const bindsName = (bindingName: ts.BindingName): boolean => {
    if (ts.isIdentifier(bindingName)) return bindingName.text === name
    if (ts.isObjectBindingPattern(bindingName) || ts.isArrayBindingPattern(bindingName)) {
      for (const el of bindingName.elements) {
        if (ts.isBindingElement(el) && bindsName(el.name)) return true
      }
    }
    return false
  }
  for (let node: ts.Node | undefined = expr; node; node = node.parent) {
    if (
      ts.isFunctionDeclaration(node) ||
      ts.isFunctionExpression(node) ||
      ts.isArrowFunction(node) ||
      ts.isMethodDeclaration(node)
    ) {
      for (const param of node.parameters) {
        if (bindsName(param.name)) return { origin: 'parameter-binding', rootIdentifier: name, importedFrom: null }
      }
    }
  }

  // (c) A declaration in this module — const/let/var or a function. Its
  //     initializer's literals are in THIS module's corpus, so they were
  //     scanned here.
  let local = false
  const findLocal = (n: ts.Node): void => {
    if (local) return
    if (ts.isVariableDeclaration(n) && bindsName(n.name)) local = true
    if ((ts.isFunctionDeclaration(n) || ts.isClassDeclaration(n)) && n.name?.text === name) local = true
    ts.forEachChild(n, findLocal)
  }
  findLocal(sf)
  if (local) return { origin: 'local-binding', rootIdentifier: name, importedFrom: null }

  return { origin: 'unresolved-binding', rootIdentifier: name, importedFrom: null }
}

/** The measured blind spots. Both are real populations with coordinates,
 * not a prose caveat — and every `opaque-classname-binding` additionally
 * carries a resolved ORIGIN, so none of them can be read as "clear". */
function scanBlindSpots(sf: ts.SourceFile, file: string): PaintBlindSpot[] {
  const out: PaintBlindSpot[] = []
  const lineOf = (pos: number): number => sf.getLineAndCharacterOfPosition(pos).line + 1
  const prefixTail = new RegExp(`(?:^|\\s)(?:${VARIANT_CHAIN})(?:${PAINT_PREFIX_GROUP.slice(3, -1)})-$`)

  const visit = (node: ts.Node): void => {
    // (1) A paint prefix immediately before an interpolation: the token
    //     `bg-${family}-500` is assembled at runtime and no literal of it
    //     exists anywhere.
    if (ts.isTemplateExpression(node)) {
      if (prefixTail.test(node.head.text)) {
        out.push({
          file,
          line: lineOf(node.head.getStart(sf)),
          kind: 'dynamic-paint-fragment',
          detail: `template head ends in a paint prefix: ${JSON.stringify(node.head.text.slice(-24))}`,
          origin: null,
          rootIdentifier: null,
          importedFrom: null,
        })
      }
      for (const span of node.templateSpans) {
        if (prefixTail.test(span.literal.text)) {
          out.push({
            file,
            line: lineOf(span.literal.getStart(sf)),
            kind: 'dynamic-paint-fragment',
            detail: `template span ends in a paint prefix: ${JSON.stringify(span.literal.text.slice(-24))}`,
            origin: null,
            rootIdentifier: null,
            importedFrom: null,
          })
        }
      }
    }
    // (2) `className={something}` with no literal anywhere inside: the
    //     class text may originate outside this closure entirely.
    if (ts.isJsxAttribute(node) && node.name.getText(sf) === 'className') {
      const init = node.initializer
      if (init && ts.isJsxExpression(init) && init.expression) {
        let sawLiteral = false
        const walk = (n: ts.Node): void => {
          if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n) || ts.isTemplateExpression(n)) sawLiteral = true
          ts.forEachChild(n, walk)
        }
        walk(init.expression)
        if (!sawLiteral) {
          const resolved = classifyOpaqueBinding(sf, init.expression)
          out.push({
            file,
            line: lineOf(node.getStart(sf)),
            kind: 'opaque-classname-binding',
            detail: `className={${init.expression.getText(sf).slice(0, 48)}} carries no literal in this module`,
            ...resolved,
          })
        }
      }
    }
    ts.forEachChild(node, visit)
  }
  visit(sf)
  return out
}

export type ModulePaintScan = {
  file: string
  findings: PaintFinding[]
  blindSpots: PaintBlindSpot[]
  /** Non-vacuity figure: how many literal nodes the corpus was built from.
   * Zero on a `.tsx` file is a BROKEN scan, not an empty one. */
  literalCount: number
}

export function scanModulePaint(absPath: string, repoRoot: string = process.cwd()): ModulePaintScan {
  const file = toRel(absPath, repoRoot)
  const sf = parseRouteFile(absPath)
  const corpus = buildLiteralCorpus(sf)
  return {
    file,
    literalCount: corpus.literalCount,
    findings: [...scanCorpusClasses(corpus, file), ...scanCorpusVariables(corpus, file), ...scanInlineStyles(sf, file)],
    blindSpots: scanBlindSpots(sf, file),
  }
}

// ─── Stylesheet scanning (.css) ─────────────────────────────────────────

/**
 * Paint in a real stylesheet. Uses the ONE exported
 * `blankCommentsPreservingPositions` so every reported line is the real
 * source line.
 *
 * RETIRED LIMIT, kept in the record rather than quietly dropped: until
 * 42.4-03 that handler also blanked from `//` to end of line, which in CSS
 * is not a comment and occurs for real inside `url(https://…)`, so any
 * declaration written AFTER such a URL on the SAME line was blanked with
 * it. The handler is now CSS-aware — it blanks `/* *\/` ranges only, with
 * string literals respected — and this call passes `'css'` explicitly.
 * `stylesheetSlashSlashSites` still enumerates every `//` in every scanned
 * stylesheet, and a test now asserts those lines SURVIVE blanking, so the
 * repair is a checked condition rather than a claim.
 */
export function scanStylesheetPaint(absPath: string, repoRoot: string = process.cwd()): PaintFinding[] {
  const file = toRel(absPath, repoRoot)
  const blanked = blankCommentsPreservingPositions(readFileSync(absPath, 'utf8'), 'css')
  const out: PaintFinding[] = []
  const lineAt = (offset: number): number => blanked.slice(0, offset).split('\n').length

  const declRegex = new RegExp(`(?<![\\w-])(${CSS_COLOUR_PROPERTIES.join('|')})\\s*:\\s*([^;}]+)`, 'gi')
  let m: RegExpExecArray | null
  while ((m = declRegex.exec(blanked)) !== null) {
    const value = m[2].trim()
    if (!value) continue
    out.push({
      file,
      line: lineAt(m.index),
      source: 'stylesheet',
      token: `${m[1]}: ${value}`,
      prefix: null,
      ...classifyRawValue(value),
    })
  }

  // Custom-property DECLARATIONS. A colour-property scan alone misses the
  // entire declaration layer: `app/globals.css`'s first `:root` rule
  // declares `--bg: #000000`, `--indigo: #818cf8`, `--white: #ffffff` and
  // eleven more literal colours, and its second declares the canonical
  // role channels. Scanning only `color:`/`background-color:` would have
  // reported six findings for a file that declares thirty-odd colours —
  // precisely the "zero because nobody looked" shape V2 exists to refuse.
  const customPropRegex = /(?<![\w-])(--[A-Za-z0-9_-]+)\s*:\s*([^;}]+)/g
  customPropRegex.lastIndex = 0
  let c: RegExpExecArray | null
  while ((c = customPropRegex.exec(blanked)) !== null) {
    const name = c[1]
    const value = c[2].trim()
    if (!value) continue
    const isColourish =
      COLOUR_PRODUCER_REGEX.test(value) ||
      /^\d{1,3}\s+\d{1,3}\s+\d{1,3}$/.test(value) || // a bare channel triplet
      /^(?:white|black|currentcolor|transparent)$/i.test(value) ||
      /gradient\(/i.test(value)
    if (!isColourish) continue
    const root = name.replace(/^--/, '').replace(/-rgb$/, '')
    const canonical = (CANONICAL_VARIABLE_ROOTS as readonly string[]).includes(root)
    out.push({
      file,
      line: lineAt(c.index),
      source: 'stylesheet',
      token: `${name}: ${value}`,
      prefix: null,
      classification: canonical ? 'canonical-variable' : 'arbitrary-colour',
      family: name,
    })
  }
  return out
}

/** `//` occurrences in a stylesheet — the one input that USED to make the
 * comment handler blank real declarations, before 42.4-03 made it
 * CSS-aware. Still reported, because an enumeration is what turns the
 * repair into a checkable claim: a test feeds each of these lines through
 * the handler and asserts the text survives. Reported, not assumed away,
 * in either direction. */
export function stylesheetSlashSlashSites(absPath: string, repoRoot: string = process.cwd()): string[] {
  const file = toRel(absPath, repoRoot)
  const text = readFileSync(absPath, 'utf8')
  const out: string[] = []
  text.split('\n').forEach((line, i) => {
    if (line.includes('//')) out.push(`${file}:${i + 1}`)
  })
  return out
}

// ─── Prose class names: declared, proved, and classified ────────────────
//
// A class name written as PROSE inside a string literal is textually
// indistinguishable from a class. 42.4-02 found two real instances and
// reported them as a stated limit. A stated limit is better than a silent
// miss, and it is still not a classification — so the two sites are now
// DECLARED, with a proof that the field they live in is not a rendering
// input, and the scanner partitions them into their own population instead
// of counting them as paint.

/**
 * One declared prose class-name site: a string that LOOKS like a class
 * because it NAMES one, in a data field nothing renders.
 *
 * Matching is by `(file, token, occurrence)`, the same shape the exception
 * register uses and for the same reason — a line-pinned assertion reports
 * a false failure on the next unrelated edit, while a blanket "ignore
 * `bg-ink` in this file" would be exactly the kind of allowlist this
 * programme refuses to make expressible.
 *
 * `renderingProof` is CHECKED, not described. It names the module's
 * exported symbol and the complete set of files permitted to consume it;
 * `validateProseClassNameRegister` reads the real import graph and refuses
 * the entry if any other file imports that symbol, or if any permitted
 * consumer is a `.tsx` module — because a `.tsx` consumer is, by
 * definition, something that could render it.
 */
export type ProseClassNameSite = {
  file: string
  token: string
  /** 1-based occurrence of that exact token within the file. */
  occurrence: number
  coordinate: string
  /** The data field the string belongs to, named. */
  field: string
  reason: string
  renderingProof: {
    /** Every exported symbol through which the field is reachable. */
    exportedSymbols: readonly string[]
    /**
     * Every tracked file permitted to REFERENCE any of those symbols.
     *
     * Checked by NAME REFERENCE, not by import form. An earlier draft of
     * this check matched `import … from '…'` and reported a false
     * violation against `scripts/verify-token-contract.ts`, which reaches
     * the module through `await import(…)` and destructures the
     * namespace — exactly the form a static-import regex cannot see. A
     * name-reference check is conservative in the safe direction: it
     * over-reports a file that merely mentions the symbol in a comment,
     * and can never miss one that renders it.
     */
    permittedConsumers: readonly string[]
  }
}

/**
 * The live prose register: TWO entries, both inside the `source:` strings
 * of `deriveArtistLegacyValues`'s provenance table.
 *
 * CONFIRMED DATA-ONLY, not assumed. `ARTIST_LEGACY_VALUES` and
 * `deriveArtistLegacyValues` are imported by exactly two files in the
 * tracked tree — `__tests__/artist-palette-policy.test.ts` and
 * `scripts/verify-token-contract.ts` — and by no component, no page and no
 * `.tsx` module of any kind. The `source` field is never read by either of
 * them for rendering; it is provenance text recording where each legacy
 * triplet came from. The sibling export `ARTIST_PALETTE_CSS` IS injected
 * into the page, which is exactly why the distinction had to be checked
 * rather than inferred from the module's name: one export of this module
 * really is a rendering input, and these two strings are not in it.
 */
export const PROSE_CLASS_NAME_SITES: readonly ProseClassNameSite[] = [
  {
    file: 'components/artist/artist-theme.ts',
    token: 'bg-ink',
    occurrence: 1,
    coordinate: 'components/artist/artist-theme.ts:145',
    field: "deriveArtistLegacyValues().ground.source",
    reason:
      'Provenance text recording that the ground role derives from the artist shell\'s own bg-ink utility at app/(artist)/layout.tsx:138. It names a class; it is not one.',
    renderingProof: {
      exportedSymbols: ['deriveArtistLegacyValues', 'ARTIST_LEGACY_VALUES'],
      permittedConsumers: [
        '__tests__/artist-palette-policy.test.ts',
        'scripts/verify-token-contract.ts',
        // This register module itself, which names the symbols in the
        // prose above. Listed rather than special-cased, because the check
        // found it and a check that found something real should not be
        // taught to look away — and because a `.ts` scanner is exactly the
        // kind of consumer the `.tsx` arm is there to distinguish it from.
        'lib/tailwind-guard/canonical-paint.ts',
      ],
    },
  },
  {
    file: 'components/artist/artist-theme.ts',
    token: 'text-white',
    occurrence: 1,
    coordinate: 'components/artist/artist-theme.ts:148',
    field: "deriveArtistLegacyValues().ink.source",
    reason:
      "Provenance text recording that the ink role's 255 255 255 is Tailwind's built-in white, used by the shell as text-white, and not a config key. It names a class; it is not one.",
    renderingProof: {
      exportedSymbols: ['deriveArtistLegacyValues', 'ARTIST_LEGACY_VALUES'],
      permittedConsumers: [
        '__tests__/artist-palette-policy.test.ts',
        'scripts/verify-token-contract.ts',
        // This register module itself, which names the symbols in the
        // prose above. Listed rather than special-cased, because the check
        // found it and a check that found something real should not be
        // taught to look away — and because a `.ts` scanner is exactly the
        // kind of consumer the `.tsx` arm is there to distinguish it from.
        'lib/tailwind-guard/canonical-paint.ts',
      ],
    },
  },
]

/**
 * Violations in the prose register itself. Every arm CHECKS something
 * against the real tree; none of them restates the declaration.
 *
 * An empty register is NOT a violation here, unlike the exception
 * register: zero prose sites is a legitimate state for a tree that has
 * none, whereas zero exceptions means the exception mechanism has no live
 * population to discriminate against.
 */
export function validateProseClassNameRegister(
  register: readonly ProseClassNameSite[] = PROSE_CLASS_NAME_SITES,
  repoRoot: string = process.cwd()
): string[] {
  const violations: string[] = []
  for (const site of register) {
    const where = `${site.file} (${site.token} #${site.occurrence})`
    if (!site.reason.trim()) violations.push(`${where}: missing reason`)
    if (!site.coordinate.trim()) violations.push(`${where}: missing coordinate`)
    if (!site.field.trim()) violations.push(`${where}: missing field`)
    if (site.occurrence < 1) violations.push(`${where}: occurrence must be 1-based`)

    // The declared token must actually occur that many times in the real
    // file — a register entry for a token that is gone is a stale
    // exemption, and a stale exemption is how a real finding disappears.
    let text: string
    try {
      text = readFileSync(path.join(repoRoot, site.file), 'utf8')
    } catch {
      violations.push(`${where}: file does not exist`)
      continue
    }
    const occurrences = text.split(site.token).length - 1
    if (occurrences < site.occurrence) {
      violations.push(`${where}: declares occurrence ${site.occurrence} but the file contains only ${occurrences}`)
    }

    // The rendering proof, CHECKED against the real tree.
    const { exportedSymbols, permittedConsumers } = site.renderingProof
    if (exportedSymbols.length === 0) violations.push(`${where}: rendering proof names no exported symbol`)
    for (const symbol of exportedSymbols) {
      if (!new RegExp(`export\\s+(?:const|function|class)\\s+${symbol}\\b`).test(text)) {
        violations.push(`${where}: ${symbol} is not exported by ${site.file}`)
      }
    }
    for (const consumer of permittedConsumers) {
      if (consumer.endsWith('.tsx')) {
        violations.push(`${where}: permitted consumer ${consumer} is a .tsx module, which could render the field`)
      }
    }
    const actualConsumers: string[] = []
    for (const rel of trackedFiles(repoRoot)) {
      if (!/\.(ts|tsx)$/.test(rel) || rel === site.file) continue
      let consumerText: string
      try {
        consumerText = readFileSync(path.join(repoRoot, rel), 'utf8')
      } catch {
        continue
      }
      if (exportedSymbols.some(s => consumerText.includes(s))) actualConsumers.push(rel)
    }
    const unexpected = actualConsumers.filter(c => !permittedConsumers.includes(c))
    if (unexpected.length > 0) {
      violations.push(
        `${where}: ${exportedSymbols.join('/')} is referenced by ${unexpected.join(', ')}, which the rendering proof does not permit — re-establish whether the field is still data-only`
      )
    }
    const missing = permittedConsumers.filter(c => !actualConsumers.includes(c))
    if (missing.length > 0) {
      violations.push(
        `${where}: the rendering proof names ${missing.join(', ')} as consumers, but no reference was found — the proof is stale and proves nothing`
      )
    }
  }
  return violations
}

/** True iff `finding` is a declared prose class-name site at this
 * occurrence. */
export function proseSiteFor(
  finding: PaintFinding,
  occurrence: number,
  register: readonly ProseClassNameSite[]
): ProseClassNameSite | undefined {
  return register.find(s => s.file === finding.file && s.token === finding.token && s.occurrence === occurrence)
}

// ─── Exceptions ─────────────────────────────────────────────────────────

export const EXCEPTION_CATEGORIES = [
  'fixed-inverse-white-on-brand-gradient',
  'black-media-scrim',
  'content-independent-media-control',
  'fixed-light-print-document',
  'mandated-brand-colour',
] as const
export type ExceptionCategory = (typeof EXCEPTION_CATEGORIES)[number]

/**
 * One reasoned exception.
 *
 * MATCHING IS LINE-INDEPENDENT, by (file, token, occurrence), for the
 * reason `compat-retirement.ts` records: a line-pinned assertion reports a
 * false failure on the next unrelated edit to the same file. `coordinate`
 * is carried because the ruling requires a coordinate, and is DATA for the
 * human reader — no predicate in this module reads it.
 *
 * `scope: 'module'` exists for a surface whose WHOLE declared palette is
 * the exception (the fixed-light print island), where enumerating every
 * occurrence individually would restate a palette already proved
 * elsewhere. A module-scope exception must name the proof that bounds it.
 */
export type PaintException = {
  file: string
  scope: 'site' | 'module'
  /** Exact token for a site exception; null for a module exception. */
  token: string | null
  /** 1-based occurrence of that exact token within the file. */
  occurrence: number | null
  coordinate: string
  category: ExceptionCategory
  reason: string
  owningSurface: string
  /** Proof relevant to THIS category — not a generic assertion. */
  proof: string
  /** Set ONLY when the exception is genuinely temporary. A permanent
   * exception with a fake expiry teaches the reader to extend dates. */
  expires: string | null
  /** For a module-scope exception: the tokens the declared palette
   * permits. Anything outside stays unclassified. */
  permittedTokens?: readonly string[]
}

/**
 * The live exception register.
 *
 * ONE entry. That is deliberate and is the honest state of the measurement
 * rather than a thin register: 42.4 converts nothing, so it has no standing
 * to grant per-site exceptions to paint it has not examined in context. The
 * 42.5–42.11 batches grant theirs as they convert, with the per-site proof
 * their own surface supplies. A blanket `text-white` allowlist is refused
 * outright, and the shape of this type is what refuses it — `token` is one
 * exact token at one occurrence in one file.
 *
 * The one entry is the fixed-light print island, whose palette is already
 * parser-proved occurrence-by-occurrence by `route-drift-guards.ts` and
 * recorded in the route-surface manifest. Its proof is that guard, named.
 */
export const PAINT_EXCEPTIONS: readonly PaintException[] = [
  {
    file: 'app/(artist)/vault/[projectId]/metadata/onesheet/page.tsx',
    scope: 'module',
    token: null,
    occurrence: null,
    coordinate: 'app/(artist)/vault/[projectId]/metadata/onesheet/page.tsx:31 (data-surface-policy declaration)',
    category: 'fixed-light-print-document',
    reason:
      'A one-sheet printed on white paper. bg-white is the page, the single text-white is the inverse "E" explicit badge on bg-neutral-900, and the neutral ramp is rule and ink. Warming this surface would print cream on white.',
    owningSurface: 'vault/[projectId]/metadata/onesheet',
    proof:
      'checkFixedLightPrintIsland in lib/tailwind-guard/route-drift-guards.ts proves, per occurrence: the data-surface-policy="fixed-light-print" declaration exists exactly once; no eleven-key legacy utility; no theme-* role; no d9* key; no raw var(--) consumer; no .fnart-canon/.fnart-legacy marker inside the island; and every utility used is enumerated in the manifest palette. Mutation 5 of 42.4-01 planted bg-card and text-theme-ink-2 and the guard failed, naming line 115.',
    expires: null,
    permittedTokens: [
      'bg-white',
      'text-white',
      'bg-neutral-900',
      'border-neutral-200',
      'border-neutral-300',
      'border-neutral-900',
      'text-neutral-400',
      'text-neutral-500',
      'text-neutral-600',
      'text-neutral-700',
      'text-neutral-800',
      'text-neutral-900',
    ],
  },
]

/** Violations in the exception register itself: a category that is not one
 * of the five, a missing proof, a site exception with no token or
 * occurrence, a module exception with no permitted palette, or an expiry
 * already in the past. */
export function validateExceptionRegister(
  register: readonly PaintException[] = PAINT_EXCEPTIONS,
  today: Date = new Date()
): string[] {
  const violations: string[] = []
  if (register.length === 0) {
    violations.push('EMPTY REGISTER: the exception mechanism has no live population, so nothing proves it discriminates')
  }
  for (const e of register) {
    const where = `${e.file} [${e.category}]`
    if (!(EXCEPTION_CATEGORIES as readonly string[]).includes(e.category)) {
      violations.push(`UNKNOWN CATEGORY: ${where} is not one of the five named categories`)
    }
    if (!e.reason.trim()) violations.push(`NO REASON: ${where}`)
    if (!e.proof.trim()) violations.push(`NO PROOF: ${where}`)
    if (!e.owningSurface.trim()) violations.push(`NO OWNING SURFACE: ${where}`)
    if (!e.coordinate.trim()) violations.push(`NO COORDINATE: ${where}`)
    if (e.scope === 'site' && (!e.token || !e.occurrence)) {
      violations.push(`SITE EXCEPTION WITHOUT A SITE: ${where} must name an exact token and occurrence`)
    }
    if (e.scope === 'module' && (!e.permittedTokens || e.permittedTokens.length === 0)) {
      violations.push(`MODULE EXCEPTION WITHOUT A PALETTE: ${where} must enumerate the tokens it permits`)
    }
    if (e.expires) {
      const when = new Date(e.expires)
      if (Number.isNaN(when.getTime())) violations.push(`UNPARSEABLE EXPIRY: ${where} has expires=${e.expires}`)
      else if (when.getTime() < today.getTime()) violations.push(`EXPIRED EXCEPTION: ${where} expired ${e.expires}`)
    }
  }
  return violations
}

function exceptionFor(
  finding: PaintFinding,
  occurrence: number,
  register: readonly PaintException[]
): PaintException | undefined {
  for (const e of register) {
    if (e.file !== finding.file) continue
    if (e.scope === 'module') {
      const bare = finding.token.replace(new RegExp(`^${VARIANT_CHAIN}`), '').replace(/\/.*$/, '')
      if (e.permittedTokens && e.permittedTokens.includes(bare)) return e
      continue
    }
    if (e.token === finding.token && e.occurrence === occurrence) return e
  }
  return undefined
}

// ─── The V2 predicate ───────────────────────────────────────────────────

export const CLASSIFIED_CLASSIFICATIONS: readonly PaintClassification[] = [
  'canonical-role',
  'canonical-transitional',
  'canonical-variable',
  'keyword',
]

export const UNCLASSIFIED_CLASSIFICATIONS: readonly PaintClassification[] = [
  'raw-family',
  'arbitrary-colour',
  'unknown-variable',
  'config-gradient',
]

// ─── The two WORK partitions (42.4b) ────────────────────────────────────
//
// THESE ARE NOT THE GATE. `CLASSIFIED_` / `UNCLASSIFIED_` above answer the
// GATE question — "does V2 conjunct 2 pass?" The two below answer the
// PLANNING question — "whose work is this, and how much of it is there?"
// Keeping them apart is deliberate, because they disagree on two
// classifications and a single list would have to lie about one of them.
//
// WHERE THEY DISAGREE, named rather than left to be discovered:
//
//   `canonical-transitional` is CLASSIFIED (the gate passes on it: the
//   colour is already canonical) and is ALSO work (the name is not). It
//   therefore appears in neither partition's complement by accident — it
//   has its own partition, so its count can never be added to a semantic
//   total without someone writing the addition down.
//
//   `keyword` is CLASSIFIED (`bg-transparent` paints nothing of its own,
//   so conjunct 2 is satisfied) and is ALSO inside the ruling's semantic
//   scope: the 2026-12-30 ruling states 769 as "743 raw-family, 17
//   keyword, 9 config-gradient". A reader who assumes the predicate's
//   conjunct-2 population IS the semantic scope will be short by exactly
//   the keyword count. Both figures are therefore published side by side
//   wherever the scope is quoted — see `semanticBackfillFindings`
//   (the ruling's basis) against `unclassifiedFindings` (the gate's).

/** Paint that is already the canonical colour under a non-canonical NAME.
 * Mechanical rename work with no rendered change, tracked as its own
 * population so it can neither inflate a semantic estimate nor be claimed
 * as semantic progress. */
export const CANONICAL_BY_RESOLUTION_CLASSIFICATIONS: readonly PaintClassification[] = ['canonical-transitional']

/** Paint whose conversion is a real colour DECISION — the population a
 * semantic backfill phase is sized by. Composition follows the 2026-12-30
 * ruling, `keyword` included; see the note above for why that differs from
 * the gate's conjunct-2 population. */
export const SEMANTIC_BACKFILL_CLASSIFICATIONS: readonly PaintClassification[] = [
  'raw-family',
  'arbitrary-colour',
  'unknown-variable',
  'config-gradient',
  'keyword',
]

export type V2PopulationCounts = Record<PaintClassification, number>

export type CanonicalPaintReport = {
  /** What was scanned, named. */
  surface: string
  modules: string[]
  stylesheets: string[]
  /** Non-vacuity: total literal nodes across scanned modules. */
  literalCount: number
  findings: PaintFinding[]
  blindSpots: PaintBlindSpot[]
  counts: V2PopulationCounts
  /** Conjunct 1. */
  legacyFindings: PaintFinding[]
  /** Conjunct 2, after the exception register is applied. */
  unclassifiedFindings: PaintFinding[]
  /** ALIAS-NORMALISATION work: already the canonical colour, under an
   * older name. Separate from every semantic figure by construction. */
  aliasFindings: PaintFinding[]
  /** SEMANTIC-BACKFILL work: every finding whose conversion is a real
   * colour decision, on the 2026-12-30 ruling's composition. Differs from
   * `unclassifiedFindings` by the `keyword` count, deliberately. */
  semanticBackfillFindings: PaintFinding[]
  exceptedFindings: { finding: PaintFinding; category: ExceptionCategory }[]
  /** Declared prose class-name sites matched in this population — strings
   * that NAME a class in a data field nothing renders. Partitioned out
   * BEFORE conjunct 1 and conjunct 2, so they are neither legacy usages
   * nor unclassified paint, and reported as their own population so the
   * partition is visible rather than a filter. */
  proseFindings: { finding: PaintFinding; site: ProseClassNameSite }[]
  /** Register self-check. */
  registerViolations: string[]
  /** Prose-register self-check, including the rendering proof resolved
   * against the real import graph. */
  proseRegisterViolations: string[]
  /** Refusals that make a zero unreadable. */
  vacuityViolations: string[]
}

export type CanonicalPaintOptions = {
  surface: string
  /** Repo-relative module paths. */
  modules: readonly string[]
  /** Repo-relative stylesheet paths reachable from the surface. */
  stylesheets?: readonly string[]
  repoRoot?: string
  register?: readonly PaintException[]
  proseRegister?: readonly ProseClassNameSite[]
}

export function buildCanonicalPaintReport(options: CanonicalPaintOptions): CanonicalPaintReport {
  const repoRoot = options.repoRoot ?? process.cwd()
  const modules = [...options.modules].sort()
  const stylesheets = [...(options.stylesheets ?? [])].sort()
  const register = options.register ?? PAINT_EXCEPTIONS
  const proseRegister = options.proseRegister ?? PROSE_CLASS_NAME_SITES

  const rawFindings: PaintFinding[] = []
  const blindSpots: PaintBlindSpot[] = []
  const vacuityViolations: string[] = []
  let literalCount = 0

  if (modules.length === 0 && stylesheets.length === 0) {
    vacuityViolations.push(
      `EMPTY POPULATION: surface "${options.surface}" has no modules and no stylesheets to scan; an empty scan satisfies any emptiness claim trivially`
    )
  }

  for (const relPath of modules) {
    const scan = scanModulePaint(path.join(repoRoot, relPath), repoRoot)
    if (relPath.endsWith('.tsx') && scan.literalCount === 0) {
      vacuityViolations.push(`EMPTY CORPUS: ${relPath} is a .tsx module whose literal corpus is empty; the scan of it proves nothing`)
    }
    literalCount += scan.literalCount
    rawFindings.push(...scan.findings)
    blindSpots.push(...scan.blindSpots)
  }
  for (const relPath of stylesheets) {
    rawFindings.push(...scanStylesheetPaint(path.join(repoRoot, relPath), repoRoot))
  }

  // ── Prose partition, BEFORE any count ──
  // A declared prose site is not paint, so it must not reach conjunct 1,
  // conjunct 2, or the classification counts. Occurrence is counted over
  // the raw findings in scan order, which is the same ordering the
  // exception register matches on.
  const proseSeen = new Map<string, number>()
  const proseFindings: { finding: PaintFinding; site: ProseClassNameSite }[] = []
  const paintFindings: PaintFinding[] = []
  for (const f of rawFindings) {
    const key = `${f.file}::${f.token}`
    const occurrence = (proseSeen.get(key) ?? 0) + 1
    proseSeen.set(key, occurrence)
    const site = proseSiteFor(f, occurrence, proseRegister)
    if (site) proseFindings.push({ finding: f, site })
    else paintFindings.push(f)
  }
  const findings = paintFindings

  const counts = Object.fromEntries(
    ([
      'legacy-v1',
      'canonical-role',
      'canonical-transitional',
      'canonical-variable',
      'config-gradient',
      'raw-family',
      'arbitrary-colour',
      'unknown-variable',
      'keyword',
    ] as PaintClassification[]).map(k => [k, 0])
  ) as V2PopulationCounts
  for (const f of findings) counts[f.classification] += 1

  const legacyFindings = findings.filter(f => f.classification === 'legacy-v1')

  const seen = new Map<string, number>()
  const unclassifiedFindings: PaintFinding[] = []
  const exceptedFindings: { finding: PaintFinding; category: ExceptionCategory }[] = []
  for (const f of findings) {
    if (!UNCLASSIFIED_CLASSIFICATIONS.includes(f.classification)) continue
    const key = `${f.file}::${f.token}`
    const occurrence = (seen.get(key) ?? 0) + 1
    seen.set(key, occurrence)
    const hit = exceptionFor(f, occurrence, register)
    if (hit) exceptedFindings.push({ finding: f, category: hit.category })
    else unclassifiedFindings.push(f)
  }

  return {
    surface: options.surface,
    modules,
    stylesheets,
    literalCount,
    findings,
    blindSpots,
    counts,
    legacyFindings,
    unclassifiedFindings,
    aliasFindings: findings.filter(f => CANONICAL_BY_RESOLUTION_CLASSIFICATIONS.includes(f.classification)),
    semanticBackfillFindings: findings.filter(f => SEMANTIC_BACKFILL_CLASSIFICATIONS.includes(f.classification)),
    exceptedFindings,
    proseFindings,
    registerViolations: validateExceptionRegister(register),
    proseRegisterViolations: validateProseClassNameRegister(proseRegister, repoRoot),
    vacuityViolations,
  }
}

/**
 * V2 closure, stated as its two conjuncts and refusing to report a verdict
 * on a vacuous scan.
 *
 * The non-vacuity refusal comes FIRST, deliberately: the repository has
 * shipped four structurally-green controls, every one of which reported an
 * empty intersection over an empty population.
 */
export function canonicalPaintPassed(report: CanonicalPaintReport): boolean {
  if (report.vacuityViolations.length > 0) return false
  if (report.registerViolations.length > 0) return false
  if (report.proseRegisterViolations.length > 0) return false
  if (report.literalCount === 0 && report.stylesheets.length === 0) return false
  // Conjunct 1: the V1 legacy intersection is empty.
  if (report.legacyFindings.length > 0) return false
  // Conjunct 2: every other paint consumer is canonical, excepted, or a
  // violation — and there are no violations.
  if (report.unclassifiedFindings.length > 0) return false
  return true
}

/** A human-readable one-line verdict naming which conjunct failed and why
 * — never a bare boolean in a report. */
export function canonicalPaintVerdict(report: CanonicalPaintReport): string {
  if (report.vacuityViolations.length > 0) return `REFUSED (vacuous): ${report.vacuityViolations[0]}`
  if (report.registerViolations.length > 0) return `REFUSED (register): ${report.registerViolations[0]}`
  if (report.proseRegisterViolations.length > 0) return `REFUSED (prose register): ${report.proseRegisterViolations[0]}`
  if (report.legacyFindings.length > 0) {
    return `V2 FAILS conjunct 1 (V1 legacy intersection non-empty): ${report.legacyFindings.length} legacy usages, first at ${report.legacyFindings[0].file}:${report.legacyFindings[0].line} (${report.legacyFindings[0].token})`
  }
  if (report.unclassifiedFindings.length > 0) {
    const f = report.unclassifiedFindings[0]
    return `V2 FAILS conjunct 2 (unclassified paint): ${report.unclassifiedFindings.length} usages, first at ${f.file}:${f.line} (${f.token})`
  }
  return `V2 PASSES: ${report.literalCount} literals scanned across ${report.modules.length} modules, zero legacy, zero unclassified`
}
