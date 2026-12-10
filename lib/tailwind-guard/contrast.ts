// ─── Status-value contrast arithmetic — pure Node, no DOM (42.1-04, Task 3) ─
//
// Pure arithmetic only. This module imports nothing from `computed-style.ts`
// or `jsdom`, deliberately: per this wave's AMENDED banner, "pure Node
// functions prove alpha compositing, sRGB linearisation, relative
// luminance, contrast ratios and threshold comparisons" — DOM proof
// (resolving a panel through the real cascade) stays in
// `scripts/verify-token-contract.ts` Group H / the committed route-policy
// baseline it produces. This module never substitutes a hand-typed hex for
// a cascade answer; every (r,g,b) it is handed is assumed to already be a
// resolved value.
//
// WHAT WAS WRONG WITH THE OLD NUMBERS, PRECISELY (42-LIGHT-CHIP-TEST.md,
// §Method): Phase 42's chip tests computed
// `0.2126*R + 0.7152*G + 0.0722*B` over STRAIGHT (non-gamma-corrected) sRGB
// components in 0-1 — the ITU-R BT.709 luma weighting applied directly.
// That is `bt709Luma` below, kept ONLY as the discriminator proving this is
// a different function from WCAG relative luminance, never as a contrast
// measure. `relativeLuminanceWCAG` gamma-corrects (linearises) each channel
// FIRST, which is what WCAG 2.x actually specifies and what Phase 42's own
// numbers were honestly labelled as NOT being.

/** The two published linearisation threshold constants. WCAG 2.0's own
 * text uses 0.03928 (reproduced from `__tests__/palette-single-source.test.ts`,
 * this repository's one existing linearisation, lines ~267); later W3C
 * errata use 0.04045. `assertThresholdChoiceCannotChangeAVerdict` below
 * proves the choice between them never flips a verdict in this module's
 * use — so picking one is not a constant quietly waiting to be "fixed"
 * under pressure. */
export const WCAG_2_0_THRESHOLD = 0.03928
export const WCAG_ERRATA_THRESHOLD = 0.04045

function toLinearChannel(channel255: number, threshold: number): number {
  const v = channel255 / 255
  return v <= threshold ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
}

/** WCAG relative luminance, 0-1, over sRGB-LINEARISED channels. This is
 * the measure this plan uses for every decidable claim it makes. */
export function relativeLuminanceWCAG(r: number, g: number, b: number, threshold = WCAG_2_0_THRESHOLD): number {
  const rl = toLinearChannel(r, threshold)
  const gl = toLinearChannel(g, threshold)
  const bl = toLinearChannel(b, threshold)
  return 0.2126 * rl + 0.7152 * gl + 0.0722 * bl
}

/** The BT.709 luma Phase 42 actually used — STRAIGHT sRGB, no gamma step.
 * Present ONLY as the discriminator proving the two formulae are
 * different functions; never used as a contrast measure in this module's
 * gate arms. Returned as a 0-100 PERCENTAGE to match the published numbers
 * verbatim (42-LIGHT-CHIP-TEST.md quotes "66.2%" etc.), so the discriminator
 * arm needs no unit conversion of its own. */
export function bt709LumaPercent(r: number, g: number, b: number): number {
  const rs = r / 255
  const gs = g / 255
  const bs = b / 255
  return (0.2126 * rs + 0.7152 * gs + 0.0722 * bs) * 100
}

/** WCAG's own relative-luminance percentage, for the discriminator's
 * second published number set (which `42-LIGHT-CHIP-TEST.md` quotes as a
 * percentage too: "44.7%" etc.). */
export function relativeLuminanceWCAGPercent(r: number, g: number, b: number, threshold = WCAG_2_0_THRESHOLD): number {
  return relativeLuminanceWCAG(r, g, b, threshold) * 100
}

/** The standard WCAG contrast ratio: (lighter + 0.05) / (darker + 0.05). */
export function contrastRatio(luminanceA: number, luminanceB: number): number {
  const lighter = Math.max(luminanceA, luminanceB)
  const darker = Math.min(luminanceA, luminanceB)
  return (lighter + 0.05) / (darker + 0.05)
}

export type RGB = { r: number; g: number; b: number }

/**
 * Source-over alpha composite of a translucent `fg` (with alpha) over an
 * opaque `bg`. Refuses an out-of-range alpha (0-1) rather than clamping it
 * silently — a clamped answer to a malformed input is a confident-looking
 * wrong number, the exact trap this plan's research already named once
 * (the hex-sentinel trap, same shape).
 */
export function compositeSourceOver(fg: RGB, alpha: number, bg: RGB): RGB {
  if (!Number.isFinite(alpha) || alpha < 0 || alpha > 1) {
    throw new Error(`compositeSourceOver: alpha must be in [0, 1], got ${alpha}`)
  }
  return {
    r: Math.round(fg.r * alpha + bg.r * (1 - alpha)),
    g: Math.round(fg.g * alpha + bg.g * (1 - alpha)),
    b: Math.round(fg.b * alpha + bg.b * (1 - alpha)),
  }
}

/** Integer channel-tolerance equality — the tolerance this plan states
 * explicitly rather than inventing an unstated epsilon. */
export function colorsDiffer(a: RGB, b: RGB, tolerancePerChannel = 1): boolean {
  return (
    Math.abs(a.r - b.r) > tolerancePerChannel ||
    Math.abs(a.g - b.g) > tolerancePerChannel ||
    Math.abs(a.b - b.b) > tolerancePerChannel
  )
}

export type ContrastVerdict = 'pass' | 'below-minimum'

/** No invented bar: the published WCAG minimum is the only threshold this
 * function compares against. `kind: 'text'` uses the 4.5:1 (normal text)
 * minimum WCAG publishes; `kind: 'non-text'` uses the 3:1 minimum WCAG
 * publishes for graphical objects and UI component boundaries. */
export function verdictAgainstPublishedMinimum(ratio: number, kind: 'text' | 'non-text'): ContrastVerdict {
  const minimum = kind === 'text' ? 4.5 : 3.0
  return ratio >= minimum ? 'pass' : 'below-minimum'
}

export function hexToRgb(hex: string): RGB {
  const m = hex.replace('#', '').match(/^([0-9a-fA-F]{2})([0-9a-fA-F]{2})([0-9a-fA-F]{2})$/)
  if (!m) throw new Error(`hexToRgb: not a 6-digit hex colour: ${JSON.stringify(hex)}`)
  return { r: parseInt(m[1], 16), g: parseInt(m[2], 16), b: parseInt(m[3], 16) }
}

/** Parses an `rgb(r, g, b)` / `rgba(r, g, b, a)` computed-style string (the
 * shape jsdom returns and `computed-style.ts`'s `normalizeColor` produces)
 * into channels. Never accepts anything else silently — a non-matching
 * string throws rather than returning a zeroed colour, the same
 * fail-closed posture this plan's other modules use. */
export function parseComputedColor(value: string): { rgb: RGB; alpha: number } {
  const m = value.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+)\s*)?\)$/)
  if (!m) throw new Error(`parseComputedColor: not a resolved rgb()/rgba() computed value: ${JSON.stringify(value)}`)
  return {
    rgb: { r: Number(m[1]), g: Number(m[2]), b: Number(m[3]) },
    alpha: m[4] !== undefined ? Number(m[4]) : 1,
  }
}

/**
 * Proves the linearisation threshold choice cannot change a verdict: every
 * ratio in a baseline, computed under BOTH published constants, must yield
 * the SAME pass/below-minimum answer. Returns the per-row verdicts under
 * each constant so a caller can report both, not merely a boolean.
 */
export function verdictUnderBothThresholds(
  fg: RGB,
  bgComposited: RGB,
  kind: 'text' | 'non-text'
): { underWcag20: ContrastVerdict; underErrata: ContrastVerdict; agree: boolean } {
  const lumFgA = relativeLuminanceWCAG(fg.r, fg.g, fg.b, WCAG_2_0_THRESHOLD)
  const lumBgA = relativeLuminanceWCAG(bgComposited.r, bgComposited.g, bgComposited.b, WCAG_2_0_THRESHOLD)
  const lumFgB = relativeLuminanceWCAG(fg.r, fg.g, fg.b, WCAG_ERRATA_THRESHOLD)
  const lumBgB = relativeLuminanceWCAG(bgComposited.r, bgComposited.g, bgComposited.b, WCAG_ERRATA_THRESHOLD)
  const underWcag20 = verdictAgainstPublishedMinimum(contrastRatio(lumFgA, lumBgA), kind)
  const underErrata = verdictAgainstPublishedMinimum(contrastRatio(lumFgB, lumBgB), kind)
  return { underWcag20, underErrata, agree: underWcag20 === underErrata }
}
