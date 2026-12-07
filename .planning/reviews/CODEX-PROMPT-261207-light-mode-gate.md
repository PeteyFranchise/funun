# Codex prompt — the D-25 light-mode gate (42-27 Task 2)

**Sent 2026-12-07.** Owner routed the gate decision to Codex. Archived per the
standing rule; response archived alongside.

---

## The prompt as sent

Funūn's Writer's Room (Phase 42) is being re-skinned onto a warm dark palette
borrowed from a design called d9. **Decision D-25 keeps light mode in this phase**,
but the research found light mode *mechanically clean and visually undesigned*, so
it was made a gate: run a chip test, then decide.

The test is now run. **Answer in ONE fenced code block** so I can copy it back.

### The decision

Three options:

1. **Ship light mode with d9's own light accents** — doing `#ff5a36` (red-orange),
   people `#3b6cff` (indigo).
2. **Ship light mode carrying the dark accent pair onto light** — doing `#ff9a3c`,
   people `#3cc8ff`.
3. **Defer light mode** out of Phase 42; ship the room dark only.

The locked dark pair (D-26) is `#ff9a3c` / `#3cc8ff`. d9's light ground is
`#f6f4f0`, surface `#ffffff`, ink `#151515`. **d9's light variant changes both
accent hues, not just the surfaces** — light is not the same tokens flipped.

### The test, and a correction it produced

The chip recipe is the app's real one: border at 30%, background at 10%, text mixed
72% toward the ink. Twelve-up plus an adjacency row, since twelve-up flatters
everything. Method: HSL hue/lightness, BT.709 luma, verified against the dark
test's own published numbers before reuse.

**The gate's stated premise was partly wrong, and the test says so.** `42-27-PLAN.md`
asserted that on `#f6f4f0` "both the luminance gaps and that recipe invert." Raw
swatch hue and luminance are properties of the hex value and **do not move between
grounds** — the 14.7° and 14.4° gaps from the dark test are identical on light.
What actually changes is the **rendered chip text**, because the 72%-toward-ink mix
flips from warm off-white to near-black.

Raw swatches:

| role | hex | hue | lightness | luminance | measured against | gap |
|---|---|---|---|---|---|---|
| dark doing | `#ff9a3c` | 28.9° | 61.8% | 66.2% | — | — |
| warn | `#fbbf24` | 43.3° | 56.3% | 75.5% | dark doing | **14.7°** |
| earnings | `#2dd4bf` | 172.5° | 50.4% | 68.6% | pass | **14.4°** |
| pass | `#34d399` | 158.1° | 51.6% | 67.8% | — | — |
| fail | `#fb7185` | 351.3° | 71.4% | 56.4% | — | — |
| **d9 light doing** | `#ff5a36` | 10.7° | 60.6% | 48.0% | warn | **32.6°** |
| **d9 light people** | `#3b6cff` | 225.0° | 61.6% | 42.4% | pass | **66.9°** |
| **dark people carried** | `#3cc8ff` | 196.9° | 61.8% | 68.3% | pass | **38.8°** |

Rendered chip text, both grounds:

| pair | dark hue gap | light hue gap | dark lum gap | light lum gap | worse on light? |
|---|---|---|---|---|---|
| warn vs dark doing | 13.9° | 13.9° | 6.8 pts | 6.6 pts | No |
| warn vs d9 doing | 31.5° | 32.2° | 19.8 pts | 19.7 pts | No |
| **pass vs dark people `#3cc8ff`** | 40.4° | 38.6° | **0.3 pts** | **0.3 pts** | No, but **near-zero on BOTH** |
| pass vs d9 people `#3b6cff` | 69.5° | 66.6° | 18.2 pts | 18.3 pts | No |
| **pass vs earnings `#2dd4bf`** | 15.0° | 14.0° | **0.6 pts** | **0.6 pts** | No, but **near-zero on BOTH** |

**No pair measures worse on light than on dark.** d9's own light pair measures
better on every axis.

**Explicitly UNVERIFIABLE:** the chip recipe's border (30%) and background (10%)
layers are translucent mixes composited over the surface; the numeric method used
does not measure them, and the test says so rather than inventing a number.

### Context that constrains the answer

- **Earnings teal is for FIGURES, never chips** — the dark test's closing rule,
  because it sits 14.4° from pass with effectively no luminance gap and only size
  keeps them apart. That rule is already binding and is not under review.
- The cyan/pass 0.3-point luminance gap is **pre-existing in shipped dark mode**,
  not introduced by light.
- The research measured **356 slash-opacity usages** — the enumeration behind
  "every hardcoded tint is a bug waiting."
- Light tokens were written **dormant** by an earlier plan specifically so
  deferring unwinds nothing.
- Phase 42 is otherwise near complete; one earlier gate in this phase already
  resulted in a **defer** (the Splits tab), and that was accepted as a valid gate
  outcome rather than a failure.

### The questions

1. **Which option?** The honest tension is identity versus fidelity: d9's light
   pair measures better but gives "people" and "doing" two different colours
   depending on mode, which weakens them as semantic constants. The dark pair keeps
   one identity but is a combination d9 never shipped and measures no better.
2. **Does a semantic accent need to be the same hue across modes to mean one
   thing?** This is the crux and I do not think measurement settles it. Is there a
   recognised principle here, or is it genuinely a taste call?
3. **Does the near-zero pass/cyan luminance gap need fixing before light ships** —
   or is it acceptable to carry a known dark-mode flaw onto a second ground, given
   it is unchanged rather than worsened?
4. **Is the UNVERIFIABLE border/background layer a blocker?** The adjacency row
   exists for a human eye to judge what the numbers cannot. Is "measured where
   measurable, eyeballed where not" an acceptable basis for shipping a palette, or
   does the composited layer need its own method?
5. **If light mode defers**, is there anything that must still land in Phase 42 so a
   later slice stays cheap — beyond the dormant tokens already written?

I will do the implementation work. I need the ruling.
