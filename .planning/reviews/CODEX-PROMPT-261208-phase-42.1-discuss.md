# Codex prompt — Phase 42.1 discussion: four interlocking decisions

**Sent 2026-12-08.** Owner routed the whole discuss-phase to Codex before deciding.
Archived per the standing rule.

---

## The prompt as sent

I am about to plan **Phase 42.1** at Funūn: carry the d9 palette from the Writer's
Room to the rest of the app, and make the tokens themable first because today they
cannot be.

**Four decisions, and they interlock** — deciding one in isolation constrains the
others badly. I want your read on all four together.

**Answer in ONE fenced code block.**

### How this phase came to exist

Phase 42's light-mode gate was asked which accent pair to ship and found that
**neither could ship**. `tailwind.config.ts` holds literal hex; `app/globals.css`
holds `--d9-*` custom properties with a `.light` override; **nothing reads the
variables.** Measured: **1,431** d9 utility usages across **47** files, **0**
`var(--d9-*)` consumers, **0** components applying the `.d9-room` wrapper. The
entire variable block is dead code, dark half included. A text-lock test passed 8/8
over it.

So the token architecture is the prerequisite, and 42-28 (light mode) is deferred
behind it.

### The numbers that shape every question

| | |
|---|---|
| files using OLD tokens app-wide | **197** |
| d9 usages today (Writer's Room only) | 1,431 across 47 files |
| slash-opacity usages to convert | ~356 |
| `ink` | 36 files · `card` 111 · `lav` 99 |
| existing light/dark mechanism in the app | **none** — no `darkMode` config, no `prefers-color-scheme` anywhere |

### The two vocabularies, and a trap in them

```
OLD                                    d9
ink:    #000000  page background       d9bg:   #0e0d0b  page background
card:   #121214  card surface          d9sf:   #1a1815  surface
card2:  #161618  raised surface
lav:    #d4d4d8  secondary text        d9ink:  #ece6da  text
lavdim: #8b8b97  muted text            d9mu:   #8a8273  muted
money:  #F59E0B  earnings  (RETIRED)   d9ac:   #ff9a3c  doing accent
money2: #F4C77B            (RETIRED)   d9ac2:  #3cc8ff  people accent
hair:   rgba(255,255,255,.08)          d9hair: color-mix(... 11% ...)
brandindigo/brandfuchsia (gradients, RETIRED)
```

**`ink` means opposite ends of the stack in the two systems.** Old `ink` is the
**page background** (pure black). `d9ink` is the **text colour** (warm off-white).
Any alias of `ink` → `d9ink` inverts it. The nearest true counterpart of old `ink`
is `d9bg`, and of old `lav` is `d9ink`.

Also note the port changes the page ground from **pure black `#000000`** to **warm
near-black `#0e0d0b`**, app-wide. That is a visible change to every screen, not a
refactor.

One more: the dark chip test found the real collision was **`#F59E0B` at 9.1°**
from the doing accent — that is `money`, already retired. Amber `#fbbf24` at 14.7°
was the safer one and is the chosen warn colour.

### Already locked — not under review

- warn amber `#fbbf24`; **earnings teal `#2dd4bf` for figures, never chips**
- **solid amber = a condition the song found; dashed amber = a mode you turned on**
- gradients retired; `money`/`money2` retired
- when light returns, use **d9's own light pair** `#ff5a36` / `#3b6cff`; a semantic
  accent need not keep one hue across modes, the constant is the **role**
- the typeface is the owner's open design choice, deferred — `d9serif`/`d9sans`
  currently point at CSS variables that do not exist and fall back to the system
  stack in exactly one place

### DECISION 1 — port scope and sequencing

197 files is roughly **five times** the Writer's Room, which took 10 waves and 28
plans. Does 42.1 cover all 197, or land in waves by surface (vault, crate, admin,
settings, buyer)?

If staged: the app runs with **two palettes visible at once** for however long it
takes. Is that acceptable, or does a palette port have to be atomic to avoid
looking broken?

### DECISION 2 — what happens to the old tokens

Three options I can see:

- **Delete** once ported. Honest, but the cutover touches 197 files and a missed
  one is a build error rather than a silent wrong colour. (Arguably a feature.)
- **Alias** `ink` → `d9bg` etc. in `tailwind.config.ts`. One line per token, zero
  file edits, instant app-wide port. But the names then lie — `ink` would resolve
  to a background while `d9ink` is text — and **this repository has shipped four
  structurally-green controls and four label-drift defects in one phase.** An alias
  that inverts a name's meaning looks exactly like the thing that keeps biting us.
- **Coexist** indefinitely, porting opportunistically. Two vocabularies forever.

### DECISION 3 — scoped or app-wide theming

`.d9-room` is applied by zero components. If the palette goes app-wide, is there
still a scoping wrapper, or do the tokens live on `:root`?

This decides whether light mode can ever be **per-surface** or is necessarily
**global**. It also decides whether the dead `.d9-room` block gets deleted or
finally gets applied.

### DECISION 4 — does light mode ship in 42.1

42-28 was deferred behind the token work. Does 42.1 deliver working light mode, or
only make it possible?

The accessibility work attaches to whichever answer: composited WCAG contrast
(alpha-composite the chip recipe's 10% background and 30% border, then compute
relative luminance **after sRGB linearization** — Phase 42's chip tests used
straight-sRGB BT.709 luma, so their numbers are design signals, not WCAG results),
plus the pre-existing `#3cc8ff`/pass-green 0.3-point luminance gap that needs a
non-colour cue.

### What I want from you

1. **All four, as one coherent answer** — they constrain each other and I would
   rather have a shape than four independent rulings.
2. **Is "app-wide palette port" even the right phase boundary?** 197 files for a
   presentational change is large. Is there a smaller phase that delivers most of
   the value — for example the token architecture alone, with the port following
   surface by surface as those surfaces are touched for other reasons?
3. **Name the specific failure mode** each option risks, the way you did for the
   migration work. The aliasing option worries me most and I may be wrong about why.
4. **What must be true before any file is edited**, so the port is verifiable rather
   than eyeballed. Phase 42 learned that a token is not shipped when it is defined,
   only when something reads it and the reading is verified.

I will do the implementation work. I need the shape.
