// ─── Provisional artist-light palette — the record that survived the
//     cleanup chunk (42.1-04, Task 1, D-9/D-10; deletion landed 42.1-06) ──
//
// WHAT THIS MODULE IS: the only durable record of the provisional artist-
// light palette, now that `app/globals.css`'s `.d9-room` / `.d9-room.light`
// blocks are gone. The gate ruling that governs this phase
// (`CODEX-RESPONSE-261208-...`) is explicit that a provisional value must
// not keep living ONLY in the shipped stylesheet — it has to be committed
// somewhere the deletion cannot silently take with it. Because this module
// existed BEFORE the deletion (42.1-04, ahead of 42.1-06's D-8 cleanup), the
// light half of D-9's seam (the proof that the SAME consumer can carry two
// palettes) was not lost the day `.d9-room` went — it is the citations below
// that moved, not the values.
//
// UPDATED 2026-12-10 (42.1-06): `app/globals.css`'s `.d9-room.light` block,
// the source this module originally converted these six values FROM, is
// deleted (D-8 — zero consumers, re-measured at deletion time). This
// module's own `PROVISIONAL_LIGHT_TRIPLETS` is now the SOLE declaration
// site. `LIGHT_SEAM_SOURCE_LINES` below used to cite `app/globals.css:220-225`;
// those lines no longer exist, so the citation now points at this file's
// own declaration instead of a source that has been deleted — citing a
// deleted line would be exactly the stale-comment problem this phase's own
// standing rule exists to catch. `42.1-TOKEN-CONTRACT.md` §6 carries the
// same six colour values plus three more this module does not track (the
// hairline, and the two waveform-alpha roles) as the source-adjacent
// planning record; this module remains the machine-checked one.
//
// PROVISIONAL, NOT DECIDED: every light value below was converted, not
// re-picked, from the (now-deleted) `.d9-room.light` block — the same
// values the light-mode gate (`42-LIGHT-CHIP-TEST.md`) called "reference"
// and "PROVISIONAL." The owner's choice between d9's own light accent pair
// (`#ff5a36` / `#3b6cff`, carried below) and carrying the DARK accent pair
// (`#ff9a3c` / `#3cc8ff`) onto a light ground is still OPEN — see
// `42-LIGHT-CHIP-TEST.md`'s "Recommendation" section and
// `42.1-CONTEXT.md`'s `carried_forward` block. Nothing in this module, and
// nothing in this plan, decides that choice. This module is a TEST FIXTURE
// for the seam, not a production toggle: no component applies it, and D-10
// forbids 42.1 from claiming to enable artist light mode.
//
// THIS MODULE IS NOW THE ONLY PLACE these six provisional values are
// declared as live, machine-checked data (42.1-TOKEN-CONTRACT.md §6 is a
// prose record of the same values, not a declaration a test enumerates).
// That is what the reachability arm in `__tests__/token-seam.test.ts`
// checks — a second declaration site reappearing is a finding, not a
// widening of the set.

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

/** The six provisional LIGHT channel triplets, converted from the (now
 * deleted) `.d9-room.light` block's hex literals when this module was
 * written. Each row's comment states the hex it was converted from — the
 * line citation moved to `LIGHT_SEAM_SOURCE_LINES` below, which now points
 * at this declaration rather than the deleted source (42.1-06). */
export const PROVISIONAL_LIGHT_TRIPLETS: Record<LightSeamRole, string> = {
  // The six comments below deliberately do NOT spell out the deleted
  // custom-property names as literal `--d9-x:` text — this repository's
  // own doctrine (palette-single-source.test.ts) treats a comment naming a
  // retired value as a stale claim the same gate should catch, and this
  // module's reachability test (__tests__/d9-dead-ownership-removed.test.ts,
  // 42.1-06) asserts those eleven property names have zero consumers
  // anywhere under app/, components/ or lib/ — this file included.
  ground: '246 244 240', // ground role, hex #f6f4f0 (was app/globals.css:220, deleted 42.1-06)
  panel: '255 255 255', // panel role, hex #ffffff (was app/globals.css:221, deleted 42.1-06)
  ink: '21 21 21', // ink role, hex #151515 (was app/globals.css:222, deleted 42.1-06)
  'ink-2': '138 135 128', // ink-2 role, hex #8a8780 (was app/globals.css:223, deleted 42.1-06)
  doing: '255 90 54', // doing role, hex #ff5a36 (was app/globals.css:224, deleted 42.1-06)
  people: '59 108 255', // people role, hex #3b6cff (was app/globals.css:225, deleted 42.1-06)
}

/** The source citations the module header promises for every row above —
 * exported so a test can assert each provisional value actually carries a
 * cited line, rather than trusting the comment prose. UPDATED 42.1-06: the
 * original citation (`app/globals.css:220-225`) pointed at the
 * `.d9-room.light` block this module converted its values from; that block
 * is deleted (D-8), so citing those line numbers would now be a stale claim
 * about a file that no longer has them. Every row below cites THIS file's
 * own `PROVISIONAL_LIGHT_TRIPLETS` declaration instead — the one place
 * these six values live now. */
export const LIGHT_SEAM_SOURCE_LINES: Record<LightSeamRole, string> = {
  ground: 'lib/tailwind-guard/provisional-light.ts:70',
  panel: 'lib/tailwind-guard/provisional-light.ts:71',
  ink: 'lib/tailwind-guard/provisional-light.ts:72',
  'ink-2': 'lib/tailwind-guard/provisional-light.ts:73',
  doing: 'lib/tailwind-guard/provisional-light.ts:74',
  people: 'lib/tailwind-guard/provisional-light.ts:75',
}

/** The exact path(s) permitted to declare these provisional light values.
 * `__tests__/token-seam.test.ts`'s reachability arm asserts the real,
 * grep-discovered declaring-path set equals this exactly. UPDATED 42.1-06:
 * `app/globals.css` dropped off this list the day its `.d9-room.light`
 * block was deleted — this module is now the sole declaration site. A
 * second site reappearing (in globals.css or anywhere else) is a finding,
 * not a quiet widening of this list. */
export const LIGHT_SEAM_DECLARING_PATHS: readonly string[] = ['lib/tailwind-guard/provisional-light.ts']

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
