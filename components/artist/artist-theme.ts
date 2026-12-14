// ─── ARTIST_PALETTE_CSS — the two artist palette policies (42.2-01) ────────
//
// WHAT THIS IS: one module, two scoped CSS rules, applied NOWHERE yet. This
// plan (Wave 0 of the ruling at
// `.planning/reviews/CODEX-RESPONSE-261211-phase-42.2-scope.md`) defines the
// mechanism only — `lib/tailwind-guard/route-policies.ts` and
// `lib/tailwind-guard/token-scope.ts` register both rules so they are
// provable, and nothing under `app/` or `components/` references either
// wrapper class. A later plan applies `.fnart-legacy` and `.fnart-canon`
// atomically to the Writer's Room content subtree (D-1).
//
// `.fnart-legacy` is D-6's faithful semantic snapshot of the artist shell's
// CURRENT rendered colours, under the canonical role names, so an unported
// caller sitting under this wrapper keeps rendering exactly what it renders
// today. `.fnart-canon` restores the real canonical contract app/globals.css
// already declares, so a ported caller sitting under this wrapper renders
// the warm design. Two honest names (provenance, not a hue word and not a
// design-version name, per 42.1-TOKEN-CONTRACT.md §1): `legacy` genuinely
// carries today's values, `canon` genuinely carries the canonical contract's
// values — enforced by `__tests__/artist-palette-policy.test.ts`, which
// compares both rules against their cited sources rather than trusting the
// names.
//
// SHAPE: a module-level template literal with NO interpolation, matching
// `components/admin/console-theme.ts` and `components/buyer/fnbl-theme.ts`
// exactly (T-42.2-01). The VALUES below are independently re-derived from
// the imported `tailwind.config.ts` object (for `.fnart-legacy`) and from
// `app/globals.css`'s second `:root` rule (for `.fnart-canon`) in
// `ARTIST_LEGACY_VALUES` below and in the test file — if this literal string
// ever drifts from either source, a named check fails rather than silently
// forking the palette.
//
// CASCADE MECHANICS (see 42.2-01-PLAN.md's `<cascade_mechanics>`, probed in
// this repository's own jsdom 2026-12-11): a custom property's `var()`
// substitution happens at computed-value time ON THE ELEMENT CARRYING THE
// DECLARATION. Every masked role except `border` therefore gets BOTH forms
// declared here — the `-rgb` channel (which `theme-*`/`d9*` Tailwind
// utilities read) AND the derived whole colour (which a raw `var(--role)`
// consumer reads). A channel-only override does not move a raw consumer; it
// leaves it reading root's value, which is why both shipped policies
// (`.fncon`, `.fnbl`) already override whole-colour names and why this
// module follows the same shape.
//
// `--border` ITSELF IS NEVER DECLARED AS A WHOLE COLOUR, under either rule.
// Root's `--border` (app/globals.css:24) is a LITERAL `rgba(255,255,255,0.08)`,
// not derived from `--border-rgb` — repointing it is out of scope (D-8;
// 42.1-TOKEN-CONTRACT.md §3; 535 raw consumers). Only the channel is
// declared, and the new `theme-border` Tailwind bridge key
// (`tailwind.config.ts`) is its only reader after this plan — verified:
// `--border-rgb` occurs exactly once across app/, components/, lib/,
// scripts/ and tailwind.config.ts today (its own declaration at
// app/globals.css:78), so nothing existing can be moved by this change.
//
// `.fnart-canon`'s `--border-rgb` is the ONE DELIBERATE EXCEPTION to "every
// canon value equals app/globals.css's second :root declaration for that
// role." Root's own `--border-rgb` is white (255 255 255, channel of the
// existing `--border`). But `theme-border` must equal `d9hair`
// (`rgb(var(--ink-rgb) / 0.11)`, cream `236 230 218` at .11) so the room
// renders ONE hairline, not a cream one from d9 and a white one from the
// bridge — an error this plan's own research draft made once and corrected.
// So `.fnart-canon` sets `--border-rgb` to the SAME cream triplet as its own
// `--ink-rgb` and sets `--border-a: 0.11`, making `theme-border` read
// `rgb(236 230 218 / 0.11)` — byte-for-byte `d9hair`. `.fnart-legacy` sets no
// `--border-a`, so `theme-border` falls through to the key's own `0.08`
// default, matching `hair` exactly. This exception is asserted by name in
// the test file and in Group J of scripts/verify-token-contract.ts, not
// merely asserted away.
//
// NO ACCENT AND NO STATUS ROLE in EITHER policy. D-6 is explicit: "Semantic
// accents and status roles retain their current resolved values unless research
// finds a genuine legacy artist authority for them. Do not invent mappings
// merely to fill the table." Its "at minimum, preserve" list is exactly the
// eight STRUCTURAL roles declared below. Accents are absent on purpose, so the
// accent channels fall through to the canonical `:root` values
// (`app/globals.css:55-56`) under both policies.
//
// CORRECTED 2026-12-14. An earlier version of this module declared the accent
// channels as brandindigo in `.fnart-legacy`, reasoning that O-1's fan-out made
// brandindigo their legacy source. That INVERTED O-1's direction: O-1 rules that
// nine brandindigo usages BECOME doing/people consumers; it does not make
// brandindigo an authority OVER those roles. Those channels are the room's live
// canonical accent system, read by the `d9ac`/`d9ac2` bridge keys
// (`tailwind.config.ts:91-92`) since Phase 42.1 -- 151 usages across 24 files in
// `components/catalogue/` alone: record buttons, played waveform bars,
// collaborator avatars, Listening labels. Declaring brandindigo here made every
// one of them resolve periwinkle instead of orange and blue, because
// `.fnart-canon` does not declare the accents either, so the room inherited the
// ancestor override rather than falling back to root.
//
// Caught by wave 1's executor, which stopped rather than proceeding, and
// MEASURED with a Group J2 diagnostic rather than reasoned about. One grep for
// `d9ac` would have shown 151 consumers before any value was written.
//
// MEASURED, DATED, NOT FROZEN: zero d9/`theme-*` colour-utility usages exist
// outside the Writer's Room's reachable module set today (measured
// 2026-12-11, re-measured at execution 2026-12-14: 33 reachable files, 0
// outside, by `git ls-files` over tracked, non-test files under app/ and
// components/). So the accent and status roles this policy does NOT declare
// have no out-of-room reader to preserve YET. That stops holding the moment
// a later plan gives an out-of-room caller a `theme-*`/`d9*` consumer — this
// sentence states the substance, not a number that would go stale.
//
// D-14 (ruled 2026-12-14, `.planning/reviews/CODEX-RESPONSE-261214-shared-
// component-accent-conflict.md`): a WAVE 1 MECHANISM AMENDMENT, landed
// before Wave 2 converts anything. The neighbouring accent correction above
// is not the only unresolved accent question this phase has. Four shared
// components straddle BOTH policies at once — one unported caller sits
// under `.fnart-legacy` (or under no policy at all) while another, ported,
// caller sits under `.fnart-canon` — and three of them render
// `brandindigo`. D-6's "unported callers render identically" and the
// closure gate's "every room consumer is canonical" cannot both hold for
// the SAME component with NO prop telling it which policy applies. The
// resolution is a BOUNDED, NAMED, TEMPORARY compatibility seam:
// `--artist-compat-doing-rgb` / `--artist-compat-people-rgb`. The two
// policy blocks below are the ONLY place either channel is ever declared
// — `.fnart-legacy` sets the LITERAL historical brandindigo triplet
// (129 140 248); `.fnart-canon` sets a VAR REFERENCE to this plan's own
// real `--doing-rgb`/`--people-rgb` channels (not a copied literal), so it
// tracks the canonical role rather than forking from it the moment either
// moves. The CANONICAL FALLBACK for every other caller (no policy at all,
// or a policy whose declaration was removed) lives in `tailwind.config.ts`'s
// Tailwind key itself, as a two-argument `var(--artist-compat-doing-rgb,
// var(--doing-rgb))` fallback — the same shape `theme-border`'s
// `var(--border-a, 0.08)` already proves compiles and resolves correctly.
// This is DELIBERATELY not a third `:root` declaration: a root-level var
// reference to `--doing-rgb`/`--people-rgb` would itself be an ALIAS, which
// `__tests__/token-inventory-classify.test.ts` asserts root channel
// definitions never are. Putting the fallback in the Tailwind key instead
// of at `:root` is what makes the must-fail proofs in Group J3 of
// `scripts/verify-token-contract.ts` meaningful rather than vacuous: strip
// `.fnart-legacy`'s override and the unported arm falls through to the
// Tailwind key's own fallback (canonical, a named failure), not to
// nothing. Neither property is ever named a canonical role and neither is
// ever named brandindigo.
//
// This keeps the accent-inversion defect from repeating for a different
// reason than the one above: the 151 `d9ac`/`d9ac2` consumers keep reading
// `--doing-rgb`/`--people-rgb` directly, and NEITHER artist policy
// redeclares those two names — only the NEW, differently-named compat
// channels are declared here, so nothing that already reads the real
// accent names is touched.
//
// THE NAMED SIX-USAGE, THREE-COMPONENT INVENTORY this pair exists to cover
// — `CollaboratorPicker.tsx`, `CollaboratorForm.tsx`,
// `CollaboratorIdentityLabel.tsx`, plus the three ROOM-ONLY usages that
// convert directly to `theme-doing`/`theme-people` with no adapter — is
// recorded as data in `lib/tailwind-guard/artist-compat-inventory.ts`, not
// re-typed here. CONVERT NO COMPONENT in this amendment: zero source files
// outside this module, `tailwind.config.ts` and the inventory/test files
// reference `artist-compat-doing`/`artist-compat-people` today. Wave 2
// converts the three named components to consume these keys; the three
// room-only usages convert directly to the canonical keys, never through
// this seam (no cross-policy caller to prove for them — Rule 5: no
// compatibility key without a proven cross-policy caller).
//
// RETIREMENT: this pair may exist only while the inventory holds at least
// one entry with both a canonical-policy caller and a legacy-policy
// caller. When every reachable artist caller of a named component is
// canonical, Wave N+1 swaps `artist-compat-doing`/`artist-compat-people`
// for `theme-doing`/`theme-people` at every call site, deletes both
// channels below, deletes the two Tailwind keys, and the inventory count
// must reach zero. `lib/tailwind-guard/artist-compat-inventory.ts` exports
// the predicate that checks this, rather than leaving it as prose only.

import tailwindConfig from '../../tailwind.config'

type TailwindColors = Record<string, string>

function colorsOf(config: typeof tailwindConfig): TailwindColors {
  return (config.theme?.extend?.colors ?? {}) as TailwindColors
}

/** `#rrggbb` -> `"r g b"` channel triplet. Throws rather than returning a
 * silently-wrong triplet for anything else — a parse failure here must be
 * loud, not a clean-looking wrong answer. */
function hexToTriplet(hex: string): string {
  const m = hex.match(/^#([0-9a-fA-F]{6})$/)
  if (!m) throw new Error(`hexToTriplet: "${hex}" is not a #rrggbb literal`)
  const r = parseInt(m[1].slice(0, 2), 16)
  const g = parseInt(m[1].slice(2, 4), 16)
  const b = parseInt(m[1].slice(4, 6), 16)
  return `${r} ${g} ${b}`
}

/** `rgba(r,g,b,a)` -> `"r g b"` channel triplet (alpha discarded — the whole
 * point of a channel-triplet form is that alpha is applied separately). */
function rgbaToTriplet(rgba: string): string {
  const m = rgba.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/)
  if (!m) throw new Error(`rgbaToTriplet: "${rgba}" is not an rgba()/rgb() literal`)
  return `${m[1]} ${m[2]} ${m[3]}`
}

/**
 * D-6's eight legacy role values, re-derived from the imported
 * `tailwind.config.ts` object rather than typed as a fresh literal, so a
 * future edit to a legacy Tailwind key is caught here rather than silently
 * diverging from `.fnart-legacy`'s hardcoded CSS string below. The two
 * roles with no config-key source (`ground`'s own page background and
 * `ink`'s own primary text) are the artist shell's OWN two utility classes
 * (`bg-ink text-white`, app/(artist)/layout.tsx:138) — `ink`→`#000000` is a
 * config colour (ground), but `text-white` is Tailwind's built-in white,
 * which this config never names, so that one triplet is a literal with its
 * source stated in the comment rather than re-derived.
 */
export function deriveArtistLegacyValues(colors: TailwindColors): Record<string, { rgb: string; source: string }> {
  return {
    ground: { rgb: hexToTriplet(colors.ink), source: "bg-ink (app/(artist)/layout.tsx:138) -> tailwind.config.ts ink" },
    panel: { rgb: hexToTriplet(colors.card), source: 'tailwind.config.ts card' },
    'panel-2': { rgb: hexToTriplet(colors.card2), source: 'tailwind.config.ts card2' },
    ink: { rgb: '255 255 255', source: "text-white (app/(artist)/layout.tsx:138) -- Tailwind's built-in white, not a config key" },
    'ink-2': { rgb: hexToTriplet(colors.lav), source: 'tailwind.config.ts lav' },
    'ink-3': { rgb: hexToTriplet(colors.lavdim), source: 'tailwind.config.ts lavdim' },
    border: { rgb: rgbaToTriplet(colors.hair), source: 'channel of tailwind.config.ts hair' },
    'border-2': { rgb: rgbaToTriplet(colors.hairstrong), source: 'channel of tailwind.config.ts hairstrong' },
  }
}

/** The computed table, built from the real imported config at module load —
 * exported so a test can assert the hardcoded CSS string below agrees with
 * it, role by role, rather than trusting the two to stay in sync by hand. */
export const ARTIST_LEGACY_VALUES = deriveArtistLegacyValues(colorsOf(tailwindConfig))

/**
 * D-14's compat seam: the HISTORICAL `brandindigo` triplet both compat
 * channels carry under `.fnart-legacy`, re-derived from the real imported
 * `tailwind.config.ts` colour rather than typed as a fresh literal — same
 * discipline as `ARTIST_LEGACY_VALUES` above, for the same reason: a future
 * edit to `brandindigo` is caught here rather than silently diverging from
 * the hardcoded CSS string below. This is NOT one of D-6's eight structural
 * roles and is not added to `deriveArtistLegacyValues` — it has its own
 * provenance (O-1's `brandindigo`, not a legacy structural key) and its own
 * retirement condition (D-14), not D-6's.
 */
export const ARTIST_COMPAT_LEGACY_RGB = hexToTriplet(colorsOf(tailwindConfig).brandindigo)

export const ARTIST_PALETTE_CSS = `
.fnart-legacy{--ground-rgb:0 0 0;--panel-rgb:18 18 20;--panel-2-rgb:22 22 24;--ink-rgb:255 255 255;--ink-2-rgb:212 212 216;--ink-3-rgb:139 139 151;--border-rgb:255 255 255;--border-2-rgb:255 255 255;--artist-compat-doing-rgb:${ARTIST_COMPAT_LEGACY_RGB};--artist-compat-people-rgb:${ARTIST_COMPAT_LEGACY_RGB};--ground:rgb(var(--ground-rgb) / 1);--panel:rgb(var(--panel-rgb) / 1);--panel-2:rgb(var(--panel-2-rgb) / 1);--ink:rgb(var(--ink-rgb) / 1);--ink-2:rgb(var(--ink-2-rgb) / 1);--ink-3:rgb(var(--ink-3-rgb) / 1);--border-2:rgb(var(--border-2-rgb) / 0.16);}
.fnart-canon{--ground-rgb:14 13 11;--panel-rgb:26 24 21;--panel-2-rgb:39 36 33;--ink-rgb:236 230 218;--ink-2-rgb:138 130 115;--ink-3-rgb:137 129 114;--border-rgb:236 230 218;--border-a:0.11;--border-2-rgb:236 230 218;--artist-compat-doing-rgb:var(--doing-rgb);--artist-compat-people-rgb:var(--people-rgb);--ground:rgb(var(--ground-rgb) / 1);--panel:rgb(var(--panel-rgb) / 1);--panel-2:rgb(var(--panel-2-rgb) / 1);--ink:rgb(var(--ink-rgb) / 1);--ink-2:rgb(var(--ink-2-rgb) / 1);--ink-3:rgb(var(--ink-3-rgb) / 1);--border-2:rgb(var(--border-2-rgb) / 0.16);}
`
