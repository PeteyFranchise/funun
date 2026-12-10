// ─── Provisional artist-light palette — the record that survives the cleanup
//     chunk (42.1-04, Task 1, D-9/D-10) ───────────────────────────────────
//
// WHAT THIS MODULE IS: the only durable record of the provisional artist-
// light palette once `app/globals.css`'s `.d9-room` / `.d9-room.light`
// blocks are deleted by a later cleanup chunk. The gate ruling that governs
// this phase (`CODEX-RESPONSE-261208-...`) is explicit that a provisional
// value must not keep living ONLY in the shipped stylesheet — it has to be
// committed somewhere the deletion cannot silently take with it. If this
// module did not exist, the light half of D-9's seam (the proof that the
// SAME consumer can carry two palettes) would be deleted the day `.d9-room`
// is, and 42.3 would start its light-mode activation work from a hole.
//
// PROVISIONAL, NOT DECIDED: every light value below is converted, not
// re-picked, from the dormant `.d9-room.light` block already committed at
// `app/globals.css:218-229` — the same values the light-mode gate
// (`42-LIGHT-CHIP-TEST.md`) called "reference" and "PROVISIONAL." The
// owner's choice between d9's own light accent pair (`#ff5a36` / `#3b6cff`,
// carried below) and carrying the DARK accent pair (`#ff9a3c` / `#3cc8ff`)
// onto a light ground is still OPEN — see `42-LIGHT-CHIP-TEST.md`'s
// "Recommendation" section and `42.1-CONTEXT.md`'s `carried_forward` block.
// Nothing in this module, and nothing in this plan, decides that choice.
// This module is a TEST FIXTURE for the seam, not a production toggle: no
// component applies it, and D-10 forbids 42.1 from claiming to enable
// artist light mode.
//
// THIS MODULE AND `app/globals.css`'s DORMANT BLOCK ARE THE ONLY TWO PLACES
// these six provisional values are declared. That is what the reachability
// arm in `__tests__/token-seam.test.ts` checks — a third declaration site
// is a finding, not a widening of the set.

export type LightSeamRole = 'ground' | 'panel' | 'ink' | 'ink-2' | 'doing' | 'people'

export const LIGHT_SEAM_ROLES: readonly LightSeamRole[] = ['ground', 'panel', 'ink', 'ink-2', 'doing', 'people']

/** The canonical DARK channel triplets for the six light-seam roles, lifted
 * verbatim from `app/globals.css`'s second `:root` rule (42.1-02) rather
 * than retyped from a different source, so the two halves of the seam's
 * comparison cannot drift apart. Cited lines: `app/globals.css:51-56`. */
export const CANONICAL_DARK_TRIPLETS: Record<LightSeamRole, string> = {
  ground: '14 13 11', // app/globals.css:51 --ground-rgb
  panel: '26 24 21', // app/globals.css:52 --panel-rgb
  ink: '236 230 218', // app/globals.css:53 --ink-rgb
  'ink-2': '138 130 115', // app/globals.css:54 --ink-2-rgb
  doing: '255 154 60', // app/globals.css:55 --doing-rgb
  people: '60 200 255', // app/globals.css:56 --people-rgb
}

/** The six provisional LIGHT channel triplets, converted from the dormant
 * `.d9-room.light` block's hex literals. Each row cites the exact source
 * line it was converted from — convert, never re-pick. */
export const PROVISIONAL_LIGHT_TRIPLETS: Record<LightSeamRole, string> = {
  ground: '246 244 240', // app/globals.css:220 --d9-bg: #f6f4f0
  panel: '255 255 255', // app/globals.css:221 --d9-sf: #ffffff
  ink: '21 21 21', // app/globals.css:222 --d9-ink: #151515
  'ink-2': '138 135 128', // app/globals.css:223 --d9-mu: #8a8780
  doing: '255 90 54', // app/globals.css:224 --d9-ac: #ff5a36
  people: '59 108 255', // app/globals.css:225 --d9-ac2: #3b6cff
}

/** The source citations the module header promises for every row above —
 * exported so a test can assert each provisional value actually carries a
 * cited line, rather than trusting the comment prose. */
export const LIGHT_SEAM_SOURCE_LINES: Record<LightSeamRole, string> = {
  ground: 'app/globals.css:220',
  panel: 'app/globals.css:221',
  ink: 'app/globals.css:222',
  'ink-2': 'app/globals.css:223',
  doing: 'app/globals.css:224',
  people: 'app/globals.css:225',
}

/** The exact two paths permitted to declare these provisional light values.
 * `__tests__/token-seam.test.ts`'s reachability arm asserts the real,
 * grep-discovered declaring-path set equals this exactly — a third site is
 * a finding, not a quiet widening of this list. */
export const LIGHT_SEAM_DECLARING_PATHS: readonly string[] = [
  'app/globals.css',
  'lib/tailwind-guard/provisional-light.ts',
]

/** A role's channel triplet must be exactly three integers in 0-255,
 * space-separated. Anything else is a parse failure, not a string that
 * happens not to resolve. */
const TRIPLET_PATTERN = /^(\d{1,3}) (\d{1,3}) (\d{1,3})$/

function parseTriplet(role: string, kind: 'dark' | 'light', value: string): [number, number, number] {
  const m = value.match(TRIPLET_PATTERN)
  if (!m) {
    throw new Error(
      `provisional-light: ${kind} triplet for role "${role}" does not parse as "R G B" (0-255 each): ${JSON.stringify(value)}`
    )
  }
  const [r, g, b] = [Number(m[1]), Number(m[2]), Number(m[3])]
  for (const [name, n] of [['R', r], ['G', g], ['B', b]] as const) {
    if (n < 0 || n > 255) {
      throw new Error(`provisional-light: ${kind} triplet for role "${role}" has channel ${name}=${n} outside 0-255`)
    }
  }
  return [r, g, b]
}

export type LightSeamPair = { role: LightSeamRole; dark: [number, number, number]; light: [number, number, number] }

/**
 * Fails closed in the two ways this module could pass over nothing: a role
 * present in the dark set and absent from the light set throws (not a
 * silently shorter set), and a value that doesn't parse as a 0-255 triplet
 * throws (not a string nobody resolved). Returns the parsed pairs so a
 * caller — the seam test, or a future 42.3 reader — gets validated data
 * rather than re-parsing the raw strings itself.
 */
export function validateLightSeamPalette(): LightSeamPair[] {
  const pairs: LightSeamPair[] = []
  for (const role of LIGHT_SEAM_ROLES) {
    const darkRaw = CANONICAL_DARK_TRIPLETS[role]
    const lightRaw = PROVISIONAL_LIGHT_TRIPLETS[role]
    if (darkRaw === undefined) {
      throw new Error(`provisional-light: role "${role}" is in LIGHT_SEAM_ROLES but has no dark triplet`)
    }
    if (lightRaw === undefined) {
      throw new Error(`provisional-light: role "${role}" has a dark triplet but no light counterpart — refusing to return a short set`)
    }
    const dark = parseTriplet(role, 'dark', darkRaw)
    const light = parseTriplet(role, 'light', lightRaw)
    pairs.push({ role, dark, light })
  }
  return pairs
}

/** Builds the inline-style override string for the light half of the seam:
 * every canonical `--<role>-rgb` custom property re-declared on an
 * ancestor element, applied as an INLINE style in the test document — never
 * by editing `app/globals.css`, never by adding a class to the compiled
 * artifact. The compiled stylesheet under test stays the real one,
 * unmodified. */
export function lightOverrideStyleAttr(): string {
  const pairs = validateLightSeamPalette()
  return pairs.map(p => `--${p.role}-rgb: ${PROVISIONAL_LIGHT_TRIPLETS[p.role]}`).join('; ')
}

/** The same six values written as hex literals instead of channel triplets
 * — D-9's documented trap, kept here so the seam test can prove a hex
 * override is silently invalid rather than a near-miss pass. */
export function hexOverrideStyleAttr(): string {
  const hexByRole: Record<LightSeamRole, string> = {
    ground: '#f6f4f0',
    panel: '#ffffff',
    ink: '#151515',
    'ink-2': '#8a8780',
    doing: '#ff5a36',
    people: '#3b6cff',
  }
  return LIGHT_SEAM_ROLES.map(role => `--${role}-rgb: ${hexByRole[role]}`).join('; ')
}
