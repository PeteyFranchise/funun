# Codex response — the D-25 light-mode gate: DEFER, dark-only

**Received 2026-12-07.** Pair to `CODEX-PROMPT-261207-light-mode-gate.md`.

**Verdict: OPTION 3 — defer light mode, ship the Writer's Room dark-only.
Plan 42-28 is NO-GO.**

**The ruling turns on a finding nobody in this phase had made, and it is not about
accents at all.** The prompt asked which accent pair to ship. Codex answered that
neither could have shipped, because the repository is not wired to apply either.

---

## The decisive finding, verified independently and found to be UNDERSTATED

Codex: *"`.d9-room.light` changes CSS custom properties such as `--d9-bg` and
`--d9-ac`, but the Writer's Room primarily renders Tailwind utilities backed by
literal values in `tailwind.config.ts`... changing `--d9-*` on a wrapper does not
change them."*

Two parallel, disconnected systems:

| system | location | nature |
|---|---|---|
| Tailwind tokens | `tailwind.config.ts:43-49` | **literal hex** — `d9bg: '#0e0d0b'`, `d9ac: '#ff9a3c'`, … compiled at build time |
| CSS custom properties | `app/globals.css:73-124` | `--d9-*`, with a `.d9-room.light` override at `:116` |

`bg-d9sf` compiles to `background-color: #1a1815`. It never reads `--d9-sf`.

**My own measurement, which goes further than the ruling:**

| measure | result |
|---|---|
| d9 Tailwind utility usages | **1,432** across **47 files** (Codex estimated ~1,440 / 47 — essentially exact) |
| consumers of `var(--d9-*)` outside `globals.css` | **0** |
| components applying the `.d9-room` wrapper class | **0** |

So it is not merely that `.light` fails to retheme Tailwind utilities. **The entire
`--d9-*` custom-property block is dead code — the dark half included.** Nothing
reads the variables and nothing applies the wrapper that would scope them.
Activating light mode would have changed **nothing**, not "some things."

**A fourth structurally-green check.** The light-mode text-lock test passes 8/8 and
says in its own text that it does not prove browser rendering. It reads source for
the presence of a `.light` block. The block exists. The block does nothing. This
joins migrations 227, 230 and 233 in this repository's record of controls that
printed green while enforcing nothing.

**"The mechanism is clean" was a false claim**, carried in `42-RESEARCH.md` and
`42-28-PLAN.md`. The narrow part is true — `color-scheme` does switch
browser-native controls — and the inference drawn from it was wrong.

---

## The ruling's other answers, recorded so they are not re-derived

**On accents, once the architecture exists:** use **d9's own light pair**, doing
`#ff5a36` and people `#3b6cff`. *"Do not invent a carried-dark light palette merely
to keep identical hex values across themes."*

**On semantic constancy (the question I thought was the crux):** a semantic accent
does **not** need the same hue across modes. The constant is the **role**, not the
hex. Preserve the role-to-token mapping, labels, placement, interaction behaviour,
and non-colour indicators. There is no WCAG requirement that a role keep one hue;
WCAG requires that colour not be the **only** carrier of information.

**On the near-zero pass/cyan luminance gap:** not automatically a blocker. It
becomes one if users must distinguish "people" from "pass" **by colour alone**.
Before either theme ships, confirm pass chips carry text or another non-colour cue,
people elements have their own text/icon/shape/context, text meets 4.5:1 (3:1 for
qualifying large text), and state boundaries meet 3:1 non-text contrast.

**A methodological correction worth keeping:** the chip test used straight-sRGB
BT.709 luma. **WCAG contrast uses relative luminance after sRGB linearization.**
The 0.3-point figure is a real design risk but is *not* a WCAG contrast result.

**On the UNVERIFIABLE translucent layers:** they are **not** unverifiable — they are
calculable. Alpha-composite the 10% background over its real surface and the 30%
border over adjacent colours, then compute WCAG relative luminance from the
resulting RGB. Human review stays appropriate for aesthetics and adjacency, but is
**not sufficient evidence for an accessibility contrast claim**. This would have
been a blocker for shipping light as accessibility-verified; it is not today's
reason to defer, because the token wiring blocks activation first.

**Also independently reached:** Codex flagged the same false "the gaps invert"
sentence that 42-27's own test had already corrected. Two independent passes, same
correction.

## What must NOT be built (Plan 42-28 stays unexecuted)

No light-mode toggle · no appearance-preference API route · no preference storage in
`writer_room_tab_order` · no light-mode shell · no active `.light` application.

## The prerequisite for any future light slice

Convert the d9 colours to an opacity-compatible variable form —
`d9ac: 'rgb(var(--d9-ac) / <alpha-value>)'` with **channel-triplet** custom
properties rather than hex-valued ones — covering all d9 utilities **and** their
slash-opacity variants. Verify generated CSS and rendered browser output, not
source-text presence. Add an assertion proving representative utilities resolve
**differently** under dark and light wrappers.

Keep the dormant light values, but label them **reference/provisional, not
activatable** until that conversion lands.

## Gates

| gate | decision |
|---|---|
| 42-27 evidence | CONDITIONAL GO — correct the "inversion" explanation, record the defer |
| 42-28 implementation | **NO-GO** |
| Light-mode production release | **NO-GO** |
| Dark-only Phase 42 closeout | CONDITIONAL GO once defer + architecture dependency are recorded |
| Database migration | none required |
