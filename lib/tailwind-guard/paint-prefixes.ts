// ─── The ONE paint-prefix enumeration (42.4-03) ─────────────────────────
//
// WHY THIS MODULE EXISTS AT ALL: for 42.1 through 42.3 there were two
// different answers to "which utility prefixes can carry paint". V1's
// legacy predicate (`findLegacyUsages` in `surface-closure.ts`) used seven
// — `bg text border outline accent decoration ring` — and V2's canonical-
// paint scanner (`canonical-paint.ts`) used the full set below. The
// consequence was not a stylistic inconsistency: it was a PREDICATE BUG.
// `findLegacyUsages` claimed to find the eleven `LEGACY_VOCABULARY` keys
// and silently could not see them in any other utility position:
//
//     "bg-lav"                           -> lav          (seen)
//     "from-brandindigo to-brandfuchsia"  -> NOTHING
//     "placeholder-lavdim"                -> NOTHING
//     "stroke-lav"                        -> NOTHING
//     "divide-hair"                       -> NOTHING
//
// Every V1 gate, census and closure claim in 42.1 through 42.3 rested on
// that predicate, and 26 real legacy-key usages in the artist union sat in
// prefixes it does not cover — twelve of them the legacy brand gradient
// written as `from-`/`to-` stops. No V1 gate had ever seen one.
//
// THE REPAIR IS A PREFIX WIDENING, NOT A VOCABULARY EXPANSION.
// `LEGACY_VOCABULARY` keeps its eleven keys and its historical meaning.
// What changes is that the matcher now recognises those keys in every
// valid Tailwind paint position, which is what it always claimed to do.
//
// SO THE ENUMERATION LIVES HERE, ONCE, AS A LEAF. `canonical-paint.ts`
// imports `blankCommentsPreservingPositions` from `surface-closure.ts`,
// so `surface-closure.ts` cannot import the enumeration back from
// `canonical-paint.ts` without a cycle. A leaf module with no imports of
// its own is the only shape that lets BOTH predicates read the same
// constant. `canonical-paint.ts` re-exports it so its own importers are
// unaffected; there is still exactly one definition.
//
// KNOWN REMAINING COPY, named rather than left to be discovered:
// `lib/tailwind-guard/route-drift-guards.ts` declares a module-private
// prefix group of its own (sixteen alternatives, lacking `ring-offset` and
// the directional border sides). It scans RAW PALETTE FAMILIES, not the
// legacy vocabulary, so it is not a second meaning of "legacy" and is left
// alone deliberately: unifying it would widen a shipped guard's population
// — including the fixed-light print island's arm — which is conversion
// work 42.4 has no standing to do. Recorded here so the next reader finds
// it by reading rather than by a surprise.

/**
 * Utility prefixes that paint, as one regex alternation.
 *
 * `border` carries its optional side suffix (`border-t`, `border-x`,
 * `border-s`, ...) so a directional colour utility cannot slip the net by
 * being spelled `border-b-white` or `border-b-hair`. The group is greedy
 * and the hyphen after it is required, so `border-brandindigo` still
 * matches: the engine tries `border-b`, fails on the following `r`, and
 * backtracks to the bare `border`.
 *
 * Callers that need the bare alternatives rather than the group use
 * `PAINT_PREFIX_GROUP.slice(3, -1).split('|')`, the idiom already in
 * `canonical-paint.ts`.
 */
export const PAINT_PREFIX_GROUP =
  '(?:bg|text|border(?:-[trblxyse])?|ring-offset|ring|divide|from|via|to|placeholder|decoration|outline|accent|caret|fill|stroke|shadow)'

/**
 * The seven prefixes V1's `findLegacyUsages` recognised from 42.1 until
 * the 42.4 repair, kept ONLY so the historical figures in
 * `scripts/verify-v1-artist-census.ts` and in the committed 42.1–42.3
 * artifacts can be named for what they are — "measured with the narrow
 * matcher" — rather than quietly restated.
 *
 * NOTHING MATCHES WITH THIS. It is not wired into any predicate, and a
 * test asserts that `surface-closure.ts` builds its regex from
 * `PAINT_PREFIX_GROUP` and from nothing else. If you are reaching for it
 * to measure something, you want `PAINT_PREFIX_GROUP`.
 */
export const HISTORICAL_NARROW_PREFIXES = [
  'bg',
  'text',
  'border',
  'outline',
  'accent',
  'decoration',
  'ring',
] as const
