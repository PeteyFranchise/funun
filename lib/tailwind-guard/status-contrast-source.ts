// ─── Status-chip contrast inputs, read from the real theme sources ─────
// (42.1-08, gap closure — see 42.1-VERIFICATION.md gaps[0])
//
// WHAT THIS MODULE PROVES: the fg/fill/line hex and panel values that feed
// `scripts/generate-status-contrast-baseline.ts` are PARSED from the three
// real theme sources (`components/admin/console-theme.ts`'s
// `ADMIN_CONSOLE_CSS`, `components/buyer/fnbl-theme.ts`'s `FNBL_CSS`, and
// `app/globals.css`'s two `:root` rules), never hand-typed. The old
// generator hard-coded every one of these as a literal string "read by
// hand... not re-derived" (its own header comment) — the exact shape this
// plan's own CLAUDE.md names as a comment-is-not-a-read trap. Mutating a
// live source now produces a DIFFERENT value here, which
// `__tests__/status-contrast-source.test.ts` diffs against the committed
// baseline.
//
// WHY THIS IS JEST-SAFE (not `scripts/verify-token-contract.ts`): this
// module parses CSS TEXT — the same two theme constants
// `lib/tailwind-guard/token-scope.ts` and `route-policies.ts` already
// import directly into Jest-loaded test files — and resolves `var()`
// indirection by string lookup, never by opening a jsdom document or
// importing `computed-style.ts`/`d9-colour-resolve.ts`. The DOM-need line
// this phase already drew (see those two modules' own headers) puts
// text-parsing on the Jest side of it.
//
// FAIL-LOUD CONTRACT: every resolution function here throws on an
// unresolvable reference. There is no fallback value and no silent skip —
// a reference this module cannot resolve is a bug in this module or a
// structural change to the theme sources, and either way the right
// behaviour is to stop, not to guess.

import { readFileSync } from 'node:fs'
import path from 'node:path'
import { hexToRgb, parseComputedColor, type RGB } from './contrast'
import { FNBL_CSS } from '../../components/buyer/fnbl-theme'
import { ADMIN_CONSOLE_CSS } from '../../components/admin/console-theme'

export type Role = 'pass' | 'warn' | 'danger'
export type Surface = 'admin-dark' | 'admin-light' | 'buyer-light' | 'buyer-dark' | 'canonical'

export type StatusTriplet = {
  fg: RGB
  fill: RGB
  fillAlpha: number
  line: RGB
  lineAlpha: number
}

export type SurfaceInputs = { panel: RGB; roles: Record<Role, StatusTriplet> }

// ─── Rule-body extraction ────────────────────────────────────────────────

/**
 * Extracts the interior of the FIRST top-level CSS rule whose selector
 * text exactly matches `selectorLiteral` (no regex metacharacters — the
 * five blocks this module reads never need one). None of the blocks this
 * module reads contain a nested `{`/`}` inside a property value, so a
 * search to the next `}` is exact. Throws rather than returning an empty
 * string on no match — an absent selector is a structural change to the
 * source this module must not silently tolerate.
 */
function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/** Matches `selectorLiteral` followed by optional whitespace then `{` —
 * `app/globals.css`'s `:root {` (space before the brace) and the theme
 * modules' `.fncon{` (no space) are both exact matches for the same
 * selector text under this rule, never two different selectors. */
function selectorOpenPattern(selectorLiteral: string): RegExp {
  return new RegExp(`${escapeRegExp(selectorLiteral)}\\s*\\{`, 'g')
}

export function extractRuleBody(css: string, selectorLiteral: string): string {
  const re = selectorOpenPattern(selectorLiteral)
  const m = re.exec(css)
  if (!m) {
    throw new Error(`status-contrast-source: selector ${JSON.stringify(selectorLiteral)} not found in the given CSS`)
  }
  const bodyStart = m.index + m[0].length
  const end = css.indexOf('}', bodyStart)
  if (end === -1) {
    throw new Error(`status-contrast-source: unterminated rule body for selector ${JSON.stringify(selectorLiteral)}`)
  }
  return css.slice(bodyStart, end)
}

/**
 * Extracts the interior of EVERY top-level rule whose selector exactly
 * matches `selectorLiteral` — `app/globals.css` declares `:root` twice,
 * and both blocks' declarations are addressable by this module.
 */
export function extractAllRuleBodies(css: string, selectorLiteral: string): string[] {
  const re = selectorOpenPattern(selectorLiteral)
  const bodies: string[] = []
  let m: RegExpExecArray | null
  while ((m = re.exec(css)) !== null) {
    const bodyStart = m.index + m[0].length
    const end = css.indexOf('}', bodyStart)
    if (end === -1) {
      throw new Error(`status-contrast-source: unterminated rule body for selector ${JSON.stringify(selectorLiteral)}`)
    }
    bodies.push(css.slice(bodyStart, end))
    re.lastIndex = end + 1
  }
  if (bodies.length === 0) {
    throw new Error(`status-contrast-source: selector ${JSON.stringify(selectorLiteral)} not found in the given CSS`)
  }
  return bodies
}

/** Strips `/* ... *\/` CSS comments. `app/globals.css`'s `:root` blocks
 * carry real multi-line comments (with colons inside them, e.g. a
 * `file.ts:25` citation) that would otherwise be misread as declarations
 * by the naive `split(';')` below. The theme modules' single-line
 * template strings never contain a comment inside the CSS text itself, so
 * this is a no-op for them. */
function stripCssComments(text: string): string {
  return text.replace(/\/\*[\s\S]*?\*\//g, '')
}

/**
 * Parses a flat `--name:value;` declaration block into a lookup map. Only
 * custom-property declarations (`--`-prefixed names) are kept — ordinary
 * properties in the same block (`background:var(--ground);`) are parsed
 * but irrelevant to every caller here and simply never looked up.
 */
export function parseDeclarations(rawBody: string): Map<string, string> {
  const body = stripCssComments(rawBody)
  const map = new Map<string, string>()
  for (const decl of body.split(';')) {
    const colonIdx = decl.indexOf(':')
    if (colonIdx === -1) continue
    const name = decl.slice(0, colonIdx).trim()
    const value = decl.slice(colonIdx + 1).trim()
    if (!name) continue
    map.set(name, value)
  }
  return map
}

// ─── globals.css root lookup ─────────────────────────────────────────────

function readGlobalsCss(): string {
  return readFileSync(path.join(process.cwd(), 'app/globals.css'), 'utf8')
}

/** Both `:root` blocks' declarations, merged into one lookup map. The two
 * blocks declare disjoint name sets in today's source (confirmed by
 * `__tests__/d9-token-scope.test.ts` holding the second block as a
 * byte-identical string) — a future collision is not silently resolved by
 * "last write wins"; it throws, because a real collision would mean this
 * module's assumption about the file's shape no longer holds. */
export function globalsCssDeclarations(cssOverride?: string): Map<string, string> {
  const css = cssOverride ?? readGlobalsCss()
  const bodies = extractAllRuleBodies(css, ':root')
  const merged = new Map<string, string>()
  for (const body of bodies) {
    for (const [name, value] of parseDeclarations(body)) {
      if (merged.has(name) && merged.get(name) !== value) {
        throw new Error(
          `status-contrast-source: ${JSON.stringify(name)} is declared with two different values across app/globals.css's :root blocks — refusing to silently pick one`
        )
      }
      merged.set(name, value)
    }
  }
  return merged
}

// ─── var()/rgb()/triplet/hex resolution ──────────────────────────────────

function lookupVar(name: string, lookups: Map<string, string>[]): string {
  for (const lookup of lookups) {
    if (lookup.has(name)) return lookup.get(name)!
  }
  throw new Error(
    `status-contrast-source: could not resolve ${JSON.stringify(name)} in any known declaration source — failing loudly rather than skipping this row`
  )
}

function tripletToRgb(value: string): RGB {
  const m = value.trim().match(/^(\d+)\s+(\d+)\s+(\d+)$/)
  if (!m) {
    throw new Error(`status-contrast-source: expected a space-separated RGB triplet, got ${JSON.stringify(value)}`)
  }
  return { r: Number(m[1]), g: Number(m[2]), b: Number(m[3]) }
}

/**
 * Resolves a single declaration VALUE (not yet a colour) to its final
 * `{rgb, alpha}`, recursively following `var(--x)` indirection and the
 * `rgb(var(--x) / alpha)` composite form the canonical `:root` block's
 * derived whole-colour declarations use. Every branch that cannot make
 * sense of its input throws — there is no catch-all "return transparent"
 * branch, which is exactly the trap `probeHexSentinelIsInvalid` (a
 * DIFFERENT, deliberate module) documents as a jsdom behaviour this module
 * must never imitate as a silent default.
 */
export function resolveColorValue(rawValue: string, lookups: Map<string, string>[], depth = 0): { rgb: RGB; alpha: number } {
  if (depth > 8) {
    throw new Error(`status-contrast-source: var() indirection exceeded depth 8 resolving ${JSON.stringify(rawValue)} — likely a cycle`)
  }
  const value = rawValue.trim()

  // Plain indirection: var(--x)
  const varMatch = value.match(/^var\(\s*(--[\w-]+)\s*\)$/)
  if (varMatch) {
    return resolveColorValue(lookupVar(varMatch[1], lookups), lookups, depth + 1)
  }

  // rgb(var(--x) / alpha) or rgb(var(--x) / var(--y)) — the canonical
  // :root block's derived whole-colour form (e.g. `--success-bg`).
  const rgbVarSlash = value.match(/^rgba?\(\s*var\(\s*(--[\w-]+)\s*\)\s*\/\s*([\d.]+|var\(\s*--[\w-]+\s*\))\s*\)$/)
  if (rgbVarSlash) {
    const tripletRaw = lookupVar(rgbVarSlash[1], lookups)
    const rgb = tripletToRgb(tripletRaw)
    let alphaRaw = rgbVarSlash[2]
    const alphaVarMatch = alphaRaw.match(/^var\(\s*(--[\w-]+)\s*\)$/)
    if (alphaVarMatch) alphaRaw = lookupVar(alphaVarMatch[1], lookups)
    const alpha = Number(alphaRaw)
    if (!Number.isFinite(alpha)) {
      throw new Error(`status-contrast-source: unresolvable alpha in ${JSON.stringify(rawValue)}`)
    }
    return { rgb, alpha }
  }

  // A bare space-separated channel triplet: "26 24 21"
  if (/^\d+\s+\d+\s+\d+$/.test(value)) {
    return { rgb: tripletToRgb(value), alpha: 1 }
  }

  // A 6-digit hex literal — always opaque in this contract's usage.
  if (/^#[0-9a-fA-F]{6}$/.test(value)) {
    return { rgb: hexToRgb(value), alpha: 1 }
  }

  // A literal rgb()/rgba() with numeric channels (e.g. `rgba(52,211,153,.11)`).
  if (/^rgba?\(/.test(value)) {
    const parsed = parseComputedColor(value)
    return { rgb: parsed.rgb, alpha: parsed.alpha }
  }

  throw new Error(
    `status-contrast-source: unrecognised colour value ${JSON.stringify(rawValue)} — refusing to default rather than resolve`
  )
}

/** Resolves one named custom property out of `declarations`, through
 * `lookups` for any `var()` indirection it needs. Throws if the name is
 * not declared in `declarations` at all (a missing fg/fill/line property
 * is a structural change to the source this module must not paper over). */
function resolveNamed(declarations: Map<string, string>, name: string, lookups: Map<string, string>[]): { rgb: RGB; alpha: number } {
  if (!declarations.has(name)) {
    throw new Error(`status-contrast-source: ${JSON.stringify(name)} is not declared in the rule body this module was handed`)
  }
  return resolveColorValue(declarations.get(name)!, lookups, 0)
}

// ─── Surface derivation ──────────────────────────────────────────────────

type RoleKeys = { fg: string; fill: string; line: string }
const ROLE_KEYS: Record<Surface, Record<Role, RoleKeys>> = {
  'admin-dark': {
    pass: { fg: '--green-fg', fill: '--green-bg', line: '--green-line' },
    warn: { fg: '--amber-fg', fill: '--amber-bg', line: '--amber-line' },
    danger: { fg: '--rose-fg', fill: '--rose-bg', line: '--rose-line' },
  },
  'admin-light': {
    pass: { fg: '--green-fg', fill: '--green-bg', line: '--green-line' },
    warn: { fg: '--amber-fg', fill: '--amber-bg', line: '--amber-line' },
    danger: { fg: '--rose-fg', fill: '--rose-bg', line: '--rose-line' },
  },
  'buyer-light': {
    pass: { fg: '--ok-fg', fill: '--ok-bg', line: '--ok-line' },
    warn: { fg: '--part-fg', fill: '--part-bg', line: '--part-line' },
    danger: { fg: '--req-fg', fill: '--req-bg', line: '--req-line' },
  },
  'buyer-dark': {
    pass: { fg: '--ok-fg', fill: '--ok-bg', line: '--ok-line' },
    warn: { fg: '--part-fg', fill: '--part-bg', line: '--part-line' },
    danger: { fg: '--req-fg', fill: '--req-bg', line: '--req-line' },
  },
  canonical: {
    pass: { fg: '--success-fg', fill: '--success-bg', line: '--success-line' },
    warn: { fg: '--warning-fg', fill: '--warning-bg', line: '--warning-line' },
    danger: { fg: '--danger-fg', fill: '--danger-bg', line: '--danger-line' },
  },
}

function deriveRoles(declarations: Map<string, string>, surface: Surface, lookups: Map<string, string>[]): Record<Role, StatusTriplet> {
  const keys = ROLE_KEYS[surface]
  const roles = {} as Record<Role, StatusTriplet>
  for (const role of Object.keys(keys) as Role[]) {
    const { fg, fill, line } = keys[role]
    const fgResolved = resolveNamed(declarations, fg, lookups)
    const fillResolved = resolveNamed(declarations, fill, lookups)
    const lineResolved = resolveNamed(declarations, line, lookups)
    roles[role] = {
      fg: fgResolved.rgb,
      fill: fillResolved.rgb,
      fillAlpha: fillResolved.alpha,
      line: lineResolved.rgb,
      lineAlpha: lineResolved.alpha,
    }
  }
  return roles
}

export type StatusContrastSourceOverrides = {
  adminConsoleCss?: string
  fnblCss?: string
  globalsCss?: string
}

/**
 * Derives every surface's panel + three status triplets by PARSING the
 * real theme sources — `ADMIN_CONSOLE_CSS`, `FNBL_CSS`, and
 * `app/globals.css`'s two `:root` blocks — rather than retyping their
 * values. Accepts overrides so a must-fail-partner test can hand it a
 * synthetic CSS string without touching a real file on disk.
 */
export function deriveStatusContrastInputs(overrides: StatusContrastSourceOverrides = {}): Record<Surface, SurfaceInputs> {
  const adminCss = overrides.adminConsoleCss ?? ADMIN_CONSOLE_CSS
  const fnblCss = overrides.fnblCss ?? FNBL_CSS
  const rootLookup = globalsCssDeclarations(overrides.globalsCss)

  const adminDarkBody = extractRuleBody(adminCss, '.fncon')
  const adminLightBody = extractRuleBody(adminCss, '.fncon[data-theme="light"]')
  const buyerLightBody = extractRuleBody(fnblCss, '.fnbl')
  const buyerDarkBody = extractRuleBody(fnblCss, '.fnbl[data-theme="dark"]')

  const adminDarkDecls = parseDeclarations(adminDarkBody)
  const adminLightDecls = parseDeclarations(adminLightBody)
  const buyerLightDecls = parseDeclarations(buyerLightBody)
  const buyerDarkDecls = parseDeclarations(buyerDarkBody)

  // Light/dark overrides may read the base rule's own OTHER declarations
  // (none do today for the properties this module needs, but the lookup
  // chain is built defensively rather than assuming) ahead of root.
  const adminLookups = [adminDarkDecls, rootLookup]
  const buyerLookups = [buyerDarkDecls, rootLookup]

  const adminDarkPanel = resolveNamed(adminDarkDecls, '--panel', [rootLookup]).rgb
  const adminLightPanel = resolveNamed(adminLightDecls, '--panel', [adminLightDecls]).rgb
  const buyerLightPanel = resolveNamed(buyerLightDecls, '--wash', [buyerLightDecls]).rgb
  const buyerDarkPanel = resolveNamed(buyerDarkDecls, '--wash', [rootLookup]).rgb
  const canonicalPanel = tripletToRgb(lookupVar('--panel-rgb', [rootLookup]))

  return {
    'admin-dark': { panel: adminDarkPanel, roles: deriveRoles(adminDarkDecls, 'admin-dark', adminLookups) },
    'admin-light': { panel: adminLightPanel, roles: deriveRoles(adminLightDecls, 'admin-light', [adminLightDecls, rootLookup]) },
    'buyer-light': { panel: buyerLightPanel, roles: deriveRoles(buyerLightDecls, 'buyer-light', [buyerLightDecls, rootLookup]) },
    'buyer-dark': { panel: buyerDarkPanel, roles: deriveRoles(buyerDarkDecls, 'buyer-dark', buyerLookups) },
    canonical: { panel: canonicalPanel, roles: deriveRoles(rootLookup, 'canonical', [rootLookup]) },
  }
}
