# The light-ground chip test

**Task 1 of `42-27-PLAN.md`.** Measures what `42-RESEARCH.md` Q4 flagged undesigned: the status
triad, the earnings figure, and both candidate accent pairs, rendered at the app's real chip recipe
on `#f6f4f0` instead of the `#0e0d0b` the 2026-12-05 warm test used. Task 2, in the same plan, is the
decision this document feeds — it is not decided here.

**Bench page:** `private/bench/light-test/index.html` (gitignored, not committed). Built as a sibling
of the dark test at `private/bench/warm-test/index.html`, borrowing its method: twelve-up plus an
adjacency row, at the app's real chip recipe (border at 30%, background at 10%, text mixed 72%
toward the ink). Served over HTTP during verification (`python3 -m http.server`, confirmed `200` and
intact markup) — a `data:` URL has no base and breaks relative assets, which is a recorded lesson in
this project rather than a hypothetical.

**Reference for the dark numbers quoted throughout:**
`.planning/deliberations/2026-12-05-d9-becomes-the-app-palette.md` ("BENCH TEST RUN, and the warm
values picked"), and the dark test page itself at `private/bench/warm-test/index.html`.

---

## Method, stated so it is reproducible

- **Hue and lightness**: standard HSL conversion from the hex RGB.
- **Luminance**: `(0.2126·R + 0.7152·G + 0.0722·B) × 100`, on straight (non gamma-corrected) sRGB
  components in the 0–1 range. This is not WCAG relative luminance (which gamma-corrects each
  channel before weighting) — it is the plain ITU-R BT.709 luma weighting applied directly to sRGB.
  **Verified**: this formula reproduces the 2026-12-05 warm test's own five published numbers
  exactly (playback 66.2%, `money` 65.1%, warn 75.5%, earnings 68.6%, pass 67.8%) — the WCAG
  relative-luminance formula does not (it gives 44.7%, 43.9%, 57.9%, 51.4%, 49.6% for the same
  values). The warm test did not state its formula; this was determined by testing both formulas
  against its published numbers and keeping the one that matches, so the same method is reused here
  rather than a different luminance standard being substituted silently.
- **Gap**: absolute hue difference in degrees, used by the warm test as the primary separation
  measure (it called out the 14.7° warn/doing gap and the 14.4° earnings/pass gap by this method).
- All computation ran in a throwaway Node script against the literal hex values quoted below — not
  eyeballed, not estimated.

---

## Finding 1 — the raw-swatch hue/lightness/luminance gaps do not move between grounds

This needs stating plainly because it runs against the research's own premise. Hue, lightness and
this luminance formula are properties of a flat hex value — they do not depend on what sits behind
it. The 14.7° warn-vs-playback gap and the 14.4° earnings-vs-pass gap are **identical numbers**
whether the swatch is measured against `#0e0d0b` or `#f6f4f0`, because the input hex did not change.

| role | hex | hue | lightness | luminance | measured against | gap |
|---|---|---|---|---|---|---|
| playback / dark doing `--ac` | `#ff9a3c` | 28.9° | 61.8% | 66.2% | — | — |
| warn | `#fbbf24` | 43.3° | 56.3% | 75.5% | dark doing `#ff9a3c` | **14.7°** |
| earnings | `#2dd4bf` | 172.5° | 50.4% | 68.6% | pass `#34d399` | **14.4°** |
| pass | `#34d399` | 158.1° | 51.6% | 67.8% | — | — |
| fail | `#fb7185` | 351.3° | 71.4% | 56.4% | — | — |
| **d9 light doing** | `#ff5a36` | 10.7° | 60.6% | 48.0% | warn `#fbbf24` | **32.6°** |
| **d9 light people** | `#3b6cff` | 225.0° | 61.6% | 42.4% | pass `#34d399` | **66.9°** |
| **dark people, carried** | `#3cc8ff` | 196.9° | 61.8% | 68.3% | pass `#34d399` | **38.8°** |
| dark people vs pass — **luminance** | `#3cc8ff` | 196.9° | 61.8% | 68.3% | pass luminance 67.8% | **0.5 pts** |

The first five rows reproduce the 2026-12-05 warm test exactly, confirming the formula. The four
below are new to this test.

**By hue alone, nothing here is worse on light.** d9's own light pair separates from the status
triad by a wider margin than the dark pair does: 32.6° (d9 doing vs warn) against 14.7° (dark doing
vs warn), and 66.9° (d9 people vs pass) against 38.8° (dark people vs pass). If the question were
"which pair separates better by hue," d9's own pair wins outright.

**The one flag at this layer:** the dark people accent (`#3cc8ff`, cyan) carried onto light sits at
an effectively zero luminance gap from pass green — 0.5 points, in the same shape as the dark test's
own "teal against pass" watch item (which found 0.8 points on dark). This is not a light-specific
problem; it is intrinsic to the pair, so it would be exactly as true on `#0e0d0b` as on `#f6f4f0`.
Carrying the dark pair onto light does not fix it and does not worsen it — it inherits it unchanged.

---

## Finding 2 — what actually changes with the ground: the rendered chip text

The raw-swatch numbers above are ground-invariant because they never touch `--ink`. The chip
recipe's **text** colour does: `color-mix(in srgb, var(--c) 72%, var(--ink))`, and `--ink` is the one
value that flips between grounds — `#ece6da` (warm off-white) on dark, `#151515` (near-black) on
light. This is the part of the recipe the research meant by "the chip recipe inverts," and it is
measured here rather than assumed.

Method: mixed each candidate 72% toward each ground's `--ink` (straight sRGB interpolation, matching
CSS `color-mix(in srgb, …)`), then ran the same hue/luminance measurement on the **mixed** result.

| pair | dark-ground rendered hue gap | light-ground rendered hue gap | dark-ground rendered lum gap | light-ground rendered lum gap | worse on light? |
|---|---|---|---|---|---|
| warn vs dark doing (`#ff9a3c`) | 13.9° | 13.9° | 6.8 pts | 6.6 pts | No — flat |
| warn vs d9 doing (`#ff5a36`) | 31.5° | 32.2° | 19.8 pts | 19.7 pts | No — flat, marginally better |
| **pass vs dark people (`#3cc8ff`)** | 40.4° | 38.6° | **0.3 pts** | **0.3 pts** | No, but **near-zero on both grounds** |
| pass vs d9 people (`#3b6cff`) | 69.5° | 66.6° | 18.2 pts | 18.3 pts | No — flat |
| **pass vs earnings (`#2dd4bf`)** | 15.0° | 14.0° | **0.6 pts** | **0.6 pts** | No, but **near-zero on both grounds**, matching the dark test's own watch item |

**No pair in this test measures worse on light than its dark counterpart.** The 72%-toward-ink mix
preserves relative hue and luminance distance even though it flips absolute brightness — chip text
gets lighter on dark (mixing toward a light ink) and darker on light (mixing toward a near-black
ink), but the *relative* separation between two candidates survives the flip almost exactly. This
directly narrows the research's "both the luminance gaps and the chip recipe invert" claim: the gaps
measured here did not invert, they held.

What the chip recipe's border and background layers do change with the ground in a way this
luminance-only method does not capture: `background: color-mix(in srgb, var(--c) 10%, transparent)`
and `border: color-mix(in srgb, var(--c) 30%, transparent)` render against whichever surface sits
underneath — `#ffffff` on light, `#1a1815` on dark — so the *effective* rendered tint (not just the
text) differs by ground even though this is not a luminance-gap problem between two candidates. This
is a visual-judgment matter the bench page's twelve-up and adjacency sections render directly; it is
flagged here as **UNVERIFIABLE by the numeric method** rather than silently folded into the hue/lum
table above, because color-mix against `transparent` composited over an opaque surface is not the
same calculation as mixing two opaque colours, and doing it properly would require compositing math
this test did not run. Reviewing the rendered page directly is the correct check for that layer.

---

## Earnings: figure, never a chip — unchanged, reproduced rather than re-argued

The dark test's closing rule holds exactly as stated, because it is a property of the hex pair, not
the ground: earnings teal (`#2dd4bf`) sits 14.4° from pass emerald with an effectively zero
luminance gap (0.6–0.8 points depending on which layer is measured), and only size keeps them apart.
The bench page renders earnings only as a figure (`$12,480.22`, 32px) and in a figure row
(`$7,210.04`, 13px) next to status chips — never as a chip itself, matching Task 1's instruction.

---

## Recommendation

**d9's own light accent pair (`#ff5a36` doing, `#3b6cff` people) measures better on every axis this
test ran:**

- Wider hue separation from warn (32.6° vs 14.7° for the dark pair) and from pass (66.9° vs 38.8°
  for the dark pair).
- No near-zero luminance pairing — the dark pair's people accent sits at a 0.3–0.5 point luminance
  gap from pass on both grounds; d9's people accent sits at 18+ points.
- It is also the pair d9 actually shipped and that this test's numbers were taken against, so there
  is no invented-combination risk.

The cost is the one the owner already named in the plan's own options: **two accent identities**,
indigo-for-people on light versus cyan-for-people on dark, which weakens the accent as a single
semantic signal across modes. That cost is real and this test does not resolve it — it is a product
decision, not a measurement.

Carrying the dark pair onto light is not disqualified by any number here — nothing measured worse
than its dark counterpart — but it is also not supported by better numbers; it is a one-identity
preference carried at the cost of the pre-existing near-zero cyan/pass luminance risk, now shipping
on a second ground.

**The third option — ship dark, defer light — costs nothing structurally**, per the plan's own
framing: the dormant light token block in `app/globals.css` is untouched either way, and the room has
never been drawn in light, so no visual work is being abandoned by waiting.

This recommendation is advisory. **The decision belongs to Task 2 of `42-27-PLAN.md`.**

---

## What the owner is being asked to decide

Three options, named exactly as `42-27-PLAN.md`'s Task 2 presents them, with this test's evidence
against each:

1. **Ship light mode with d9's own light accents (`ship-d9-light`).** Best-measured option in this
   test — widest hue gaps, no near-zero luminance pairing, true to d9's shipped stylesheet. Risk:
   two accent identities (indigo on light, cyan on dark) for the same semantic role, which weakens
   "people" and "doing" as colours that mean one thing regardless of mode.

2. **Ship light mode, carrying the dark pair onto light (`ship-dark-accents`).** Keeps one accent
   identity across modes. Risk: nothing measured worse than dark here, but nothing measured better
   either, and it carries the pre-existing cyan/pass near-zero-luminance risk onto a second ground
   unresolved. It is also an invented combination d9 never shipped.

3. **Ship the room dark; defer light mode (`defer-light`).** Removes the one undesigned surface in
   the phase. Costs nothing structurally — the token block stays, a later slice is cheap. Reverses
   D-25's inclusion of light mode in this phase; the third visual state the owner accepted as a
   transition does not arrive in Phase 42.

Read this document's tables before selecting. No recommendation above overrides the owner's call on
the identity-versus-fidelity tradeoff in options 1 and 2 — that tradeoff is a product decision this
test cannot measure its way out of.
