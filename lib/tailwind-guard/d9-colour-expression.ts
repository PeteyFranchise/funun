// ─── d9 colour expression extraction (42.1-03) — pure, no jsdom ─────────
// Split out of `d9-colour-resolve.ts` so this half — regex extraction and
// tuple comparison over a compiled CSS STRING, never a resolved computed
// style — can be imported by an ordinary Jest test. `d9-colour-resolve.ts`
// (which imports `computed-style.ts`, and therefore jsdom, at its top)
// re-exports from here rather than duplicating; nothing here imports
// anything jsdom-touching, directly or transitively.

import { cssClassSelector } from './compiled-selectors'

export type ColourTuple = { r: number; g: number; b: number; a: number }

const RGB_PATTERN = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+)\s*)?\)$/

/** Parses a normalised `rgb()`/`rgba()` string into integer channels and a
 * four-decimal alpha. Returns `null` for anything else — callers decide
 * what a `null` resolution means for their own assertion. */
export function parseColourTuple(computed: string): ColourTuple | null {
  const m = computed.match(RGB_PATTERN)
  if (!m) return null
  return {
    r: Math.round(Number(m[1])),
    g: Math.round(Number(m[2])),
    b: Math.round(Number(m[3])),
    a: m[4] === undefined ? 1 : Number(Number(m[4]).toFixed(4)),
  }
}

/** Channels compared as integers 0-255, alpha compared to four decimal
 * places — the tolerance this plan states explicitly rather than leaving
 * to judgement. */
export function tuplesEqual(a: ColourTuple | null, b: ColourTuple | null): boolean {
  if (a === null || b === null) return a === b
  return a.r === b.r && a.g === b.g && a.b === b.b && Math.abs(a.a - b.a) < 0.00005
}

const COLOUR_DECLARATION_PATTERN =
  /(?:background-color|(?<!text-)color|border(?:-(?:top|right|bottom|left))?-color|accent-color|text-decoration-color|--tw-ring-color)\s*:\s*([^;]+);/

function escapeForRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/**
 * Finds the compiled rule for `className` in `compiledCss` and returns the
 * verbatim colour value expression it declares (never retyped). Returns
 * `null` if the class did not emit a rule at all.
 */
export function extractColourExpression(compiledCss: string, className: string): string | null {
  const selector = cssClassSelector(className)
  const ruleRe = new RegExp(escapeForRegex(selector) + '\\s*\\{([^}]*)\\}')
  const m = compiledCss.match(ruleRe)
  if (!m) return null
  const decl = m[1].match(COLOUR_DECLARATION_PATTERN)
  if (!decl) return null
  return decl[1].trim()
}

/** True if `expression` contains a literal colour (a `#rrggbb` hex, or a
 * bare `rgb(...)`/`rgba(...)` NOT wrapped around a `var(...)` reference) —
 * i.e. a colour that did not arrive through a canonical channel-triplet
 * variable. `color-mix(...)` counts as literal too: it is a literal
 * expression, not a variable reference, regardless of whether its operand
 * happens to be a hex. */
export function isLiteralColour(expression: string): boolean {
  if (expression.includes('var(')) return false
  return /#[0-9a-fA-F]{3,8}\b/.test(expression) || /\brgba?\(/.test(expression) || expression.includes('color-mix(')
}

/** Every `--<name>` custom property referenced inside `expression`, so a
 * caller can assert each one is declared somewhere a cascade would resolve
 * it from (the typo guard). */
export function referencedCustomProperties(expression: string): string[] {
  const out: string[] = []
  const re = /var\(\s*(--[a-zA-Z0-9-]+)/g
  let m: RegExpExecArray | null
  while ((m = re.exec(expression)) !== null) out.push(m[1])
  return out
}
