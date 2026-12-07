---
phase: 42-writer-s-room-room-shell
plan: 27
subsystem: design-system
tags: [light-mode, chip-recipe, gate, bench-test]
dependency-graph:
  requires: ["42-17"]
  provides: ["42-LIGHT-CHIP-TEST.md measurements"]
  affects: ["42-28-PLAN.md (light mode implementation, blocked on Task 2)"]
tech-stack:
  added: []
  patterns: ["HSL hue/lightness + BT.709 luma (non-gamma) luminance measurement, reused from the 2026-12-05 warm test"]
key-files:
  created:
    - .planning/phases/42-writer-s-room-room-shell-presentation-only-no-schema/42-LIGHT-CHIP-TEST.md
    - private/bench/light-test/index.html (gitignored, not committed)
  modified: []
decisions:
  - "Task 1 only: ran and measured the light-ground chip test. Task 2 (does light mode ship, and with which accent pair) is the owner's decision and was NOT made by this run."
metrics:
  duration: "~35 minutes"
  completed: "2026-12-07"
status: complete
---

# Phase 42 Plan 27: Light-ground chip test Summary

Built and measured the light-ground counterpart of the 2026-12-05 warm test. Task 1 only — Task 2
(the ship/accent-pair decision) is explicitly left to the owner and was not decided here.

## What was built

**Bench page:** `/Users/peterzora/Desktop/funun/.claude/worktrees/exec-42-27/private/bench/light-test/index.html`
(gitignored under `private/`, not committed — serve it directly from that path, or copy it into the
main checkout at `private/bench/light-test/index.html` and serve with e.g.
`python3 -m http.server` from that directory). Rendered, on `#f6f4f0`, at the app's real chip recipe
(border/30%, background/10%, text mixed 72% toward the ink):

- the status triad (pass emerald, fail rose, warn amber `#fbbf24`)
- earnings teal `#2dd4bf` as a figure only, never a chip
- both candidate accent pairs: d9's light pair (`#ff5a36` / `#3b6cff`) and the dark pair carried onto
  light (`#ff9a3c` / `#3cc8ff`)
- twelve-up grids for both candidate pairs, plus five adjacency rows (warn vs each doing accent,
  pass vs each people accent, pass vs the earnings figure)

Verified served over HTTP (`python3 -m http.server`, confirmed `200` + intact markup) rather than
opened as a `data:` URL, and verified well-formed (balanced `<div>`/`<table>` tags).

**Measurement document:**
`.planning/phases/42-writer-s-room-room-shell-presentation-only-no-schema/42-LIGHT-CHIP-TEST.md`.

## What it found

- **Raw hue/lightness/luminance gaps between fixed hex values do not change with the ground** —
  they're intrinsic to the swatch. The 14.7° warn/doing and 14.4° earnings/pass gaps from the
  2026-12-05 dark test are identical numbers on light. This narrows the research's premise that
  "the luminance gaps ... invert" on light.
- What **does** change with the ground is the rendered chip **text**, because it's mixed 72% toward
  `--ink`, and `--ink` flips from warm off-white (dark) to near-black (light). Measured that
  post-mix, on both grounds: **no pair in this test separated worse on light than its dark
  counterpart.**
- **d9's own light accent pair measured better on every axis run**: wider hue gaps from both warn
  and pass, and no near-zero luminance pairing. The dark pair's people accent (`#3cc8ff`, cyan)
  sits at an effectively zero luminance gap from pass green (0.3–0.5 points) — a pre-existing risk
  inherited unchanged from the dark pair, not a new light-specific problem.
- The chip recipe's border/background layers (color-mixed against `transparent`, composited over the
  surface rather than the ink) are flagged **UNVERIFIABLE by the numeric method used** — compositing
  a translucent mix over an opaque surface isn't the same math as mixing two opaque colors, and this
  test didn't run that compositing math. The bench page's rendered twelve-up/adjacency sections are
  the correct check for that layer; the document says so explicitly rather than folding an
  unverified number into the table.

## Recommendation (advisory only)

d9's own light pair measures better than carrying the dark pair onto light, at the cost of two
accent identities across modes (indigo-for-people on light vs cyan-for-people on dark). The "ship
dark, defer light" option costs nothing structurally — the dormant light token block in
`app/globals.css` is untouched either way. Full reasoning and the "what the owner is being asked to
decide" section are in `42-LIGHT-CHIP-TEST.md`.

## Task 2 — NOT decided

Task 2 of `42-27-PLAN.md` (`checkpoint:decision`, gate="blocking") is the owner's call: does the
Writer's Room ship light mode, and if so with which accent pair. This run did not select an option.
`42-28-PLAN.md` (the implementation plan) is blocked on that verdict.

## Deviations from Plan

None — Task 1 executed as written. No application code was touched; only the bench page (gitignored)
and the two `.md` artifacts this plan specifies.

## Self-Check: PASSED

- `.planning/phases/42-writer-s-room-room-shell-presentation-only-no-schema/42-LIGHT-CHIP-TEST.md` — FOUND
- `private/bench/light-test/index.html` — FOUND (gitignored, confirmed via `git check-ignore -v`)
- Bench page served over HTTP and returned `200` with intact markup — confirmed
- Bench page HTML balanced (`<div>` open/close count equal, `<table>` open/close count equal) — confirmed
- No application code files modified — confirmed (`git status --short` shows only the two `.md` files
  under the phase directory)

---

## TASK 2 — CHECKPOINT VERDICT: **DEFER-LIGHT / DARK-ONLY** (2026-12-07)

Owner routed the D-25 gate to Codex. Ruling archived as
`CODEX-{PROMPT,RESPONSE}-261207-light-mode-gate.md`. **Plan 42-28 is NO-GO.**

**The gate was asked which accent pair to ship and answered that neither could
have shipped.** The accent question was never the blocker.

### The repository cannot apply either light palette

| system | location | nature |
|---|---|---|
| Tailwind tokens | `tailwind.config.ts:43-49` | **literal hex** — compiled at build time |
| CSS custom properties | `app/globals.css:73-124` | `--d9-*`, with `.d9-room.light` at `:116` |

`bg-d9sf` compiles to `background-color: #1a1815` and never reads `--d9-sf`.

**Measured independently, and worse than the ruling states:**

| measure | result |
|---|---|
| d9 Tailwind utility usages | **1,432** across **47 files** |
| consumers of `var(--d9-*)` outside `globals.css` | **0** |
| components applying the `.d9-room` wrapper | **0** |

**The entire `--d9-*` block is dead code, dark half included.** Nothing reads the
variables; nothing applies the wrapper. Light mode would have changed nothing at
all — not "partially."

### A fourth structurally-green check

The light-mode text-lock passes **8/8** and says in its own text that it does not
prove browser rendering. It asserts a `.light` block exists. It does. It does
nothing. This joins migrations 227, 230 and 233 in the repository's record of
controls that printed green while enforcing nothing.

**"The mechanism is clean" was false** where it mattered, in `42-RESEARCH.md` and
`42-28-PLAN.md`. The narrow claim — `color-scheme` switches browser-native
controls — is true. The inference drawn from it was not.

### Task 1's own correction, independently confirmed

42-27 Task 1 corrected the plan's premise that the gaps "invert" on light ground:
raw hue and luminance are properties of the hex and do not move between grounds;
what changes is the rendered text, because the 72%-toward-ink mix flips. Codex
reached the same correction independently.

**One methodological caveat on Task 1's numbers:** they use straight-sRGB BT.709
luma. **WCAG contrast uses relative luminance after sRGB linearization.** The
0.3-point pass/cyan figure is a real design risk but is **not** a WCAG result.

**And the "UNVERIFIABLE" translucent layers are not unverifiable** — alpha-composite
the 10% background over its surface and the 30% border over adjacent colours, then
compute WCAG relative luminance. Human review covers aesthetics and adjacency; it
is not sufficient for an accessibility claim.

### Carried forward, not re-derived

- **When light returns, use d9's own light pair** — doing `#ff5a36`, people
  `#3b6cff`. Do not invent a carried-dark palette to keep hexes identical.
- **A semantic accent need not keep one hue across modes.** The constant is the
  ROLE. WCAG requires only that colour not be the sole carrier of information.
- **Prerequisite for any light slice:** convert d9 colours to
  `rgb(var(--d9-ac) / <alpha-value>)` with channel-triplet custom properties, cover
  every utility AND its slash-opacity variants, and assert that representative
  utilities resolve **differently** under dark and light wrappers.
- **Keep the dormant light values, relabelled reference/provisional — NOT
  activatable** until that conversion lands.
