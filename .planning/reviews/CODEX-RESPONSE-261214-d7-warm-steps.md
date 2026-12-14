# Codex response — D-7 DECIDED: the three warm steps, with values

**Received 2026-12-14.** Paired with `CODEX-PROMPT-261214-d7-warm-steps.md`.
Owner deferred this decision to Codex. Recorded as **D-7 DECIDED** in `42.2-CONTEXT.md`.

## The values

```
--panel-2-rgb:  39 36 33;      /* #272421 — warm raised surface */
--ink-3-rgb:    137 129 114;   /* #898172 — warm tertiary text, min 4.5:1 vs room panel */
--border-2-rgb: 236 230 218;   /* cream, fixed .16 — emphasis boundary */
```

`theme-border` stays **cream at `.11`**. So the boundary pair is **cream `.11` quiet,
cream `.16` emphasis** — one hue authority, two strengths, no cream-versus-white seam.

## Every ratio verified independently, and one is tighter than stated

| claim | ruled | computed |
|---|---|---|
| `panel-2` vs panel | ~1.15:1 | **1.15:1** |
| `panel-2` vs ground | ~1.26:1 | **1.26:1** |
| `ink-3` vs panel | ~4.60:1 | **4.59:1** |
| `ink-3` vs ground | ~5:1 | **5.04:1** |
| `ink-2` vs panel | ~4.66:1 | **4.66:1** |

**The load-bearing claim is arithmetic, not judgment.** The ruling says *"there is no room
for a dramatically darker third text step while retaining 4.5:1."* Computed: the absolute
floor is about `(136,128,113)` at **4.53:1**, so `ink-3` sits **one channel step** from it.
The shallow step below `ink-2` is honest rather than a compromise — and `ink-3`'s own
4.59:1 is only 0.09 above its stated minimum, so that minimum is nearly binding.

## Q1 — the six boundaries are supplemental; 3:1 does not apply

WCAG 1.4.11 applies when a boundary is **necessary to identify** a component, state or
graphical object — *"not merely because a token is named 'emphasis border.'"*

The per-usage test to record beside the inventory:

> If removing the border makes the component or its state impossible to identify or
> understand, the required indicator must reach 3:1 against adjacent colours. If text,
> fill, shape, iconography or another cue already identifies the component and the border
> only reinforces separation, the border is supplemental and has no independent 3:1
> requirement.

All six planned room uses are supplemental: the `CopyLyricMenu` trigger (label plus tinted
fill), the `MicroReactionBar` unselected chip (text, emoji, geometry — selection uses a
separate people fill and stronger border), the React button (explicit action label), both
`TakeMarkerExport` pills (text and grouping), and the `CollaboratorPicker` panel (fill,
position, shadow).

**Do not claim that `border-2` itself meets 3:1.** Forward rule: it must never become the
sole focus, selection, validation or status indicator — a usage needing 3:1 uses a
semantic `doing`/`people`/status indicator at measured strength with any required
non-colour cue. *"Do not raise the global decorative border merely to cover a future
misuse."*

**42.1's chip precedent does not transfer.** Those boundaries communicated **state**;
these six reinforce already-identifiable controls and groups.

## Q2 — keep both alphas; my doubling instinct was wrong

**Do not move `border-2` to `.33`/`.37`**, which *"would turn every supporting boundary
into a high-contrast outline to satisfy a requirement none of the six current uses
carries."* And do not raise `theme-border` proportionally: quiet and emphasis are related
**by hierarchy, not by a required mathematical ratio.** The pair is deliberately subtle,
and its contract must say *"supporting boundary,"* not *"accessible state indicator."*

## Q3 — panel-2 lifts, because the carry contradicted its own role

`39 36 33` is the warm panel mixed ~6% toward canonical cream ink. **The direction is
intentionally lighter**: on a dark surface "raised" means a small lift, not another
near-black. The inherited `22 22 24` is both **cooler and darker** than panel and therefore
contradicts the role it exists to serve. Wave 3 confirms adjacent `panel`/`panel-2` regions
are distinguishable at normal brightness; no WCAG ratio applies, since it is neither an
essential boundary nor text.

## Q4 — ink-3 goes warm but stays a shallow step, stated honestly

4.5:1 is the minimum because the consumers are small text: timestamps, group eyebrows,
descriptions, status copy, tertiary affordance labels. The narrow separation is
**intentional and constrained** — if the rendered room needs a wider hierarchy, a later
decision must **lift `ink-2` and re-space the pair together**. *"Do not darken `ink-3`
below 4.5:1 to manufacture separation."* This removes the cool lavender hue and states the
constraint rather than pretending the palette supports three widely spaced accessible
greys.

## Q5 — decide now, validate visually; NOT decided-by-deferral

Record all three as **decided**. The values are inert today, so they can be established
without moving a rendered consumer prematurely; wave 2's first conversions get real
expected tuples; computed checks assert the intended contract from their first commit; and
*"briefly shipping cool carries into the warm room would add a known inconsistency only to
remove it later."*

Wave 3 stays a real human checkpoint validating four statements: `panel-2` reads as a
subtle raised surface beside `panel` · `ink-3` stays readable and subordinate to `ink-2` ·
quiet and emphasis borders read as one cream family at two strengths · none of the six
boundaries is relied on as the sole component or state indicator. If visual evidence
disproves one, adjust that value **and its computed expectation in the same correction** —
*"That is validation of a decision, not decided-by-deferral."*

## Provenance — replace all three carry records

- **panel-2** — decided in Phase 42.2 D-7; warm raised surface; `39 36 33`
- **ink-3** — decided in Phase 42.2 D-7; warm tertiary text; `137 129 114`; minimum 4.5:1
  against the room panel
- **border-2** — decided in Phase 42.2 D-7; cream emphasis boundary paired with
  `theme-border`; `236 230 218` at `.16`; **supplemental boundary, not a 3:1 state
  indicator**

The legacy artist policy keeps its cited cool values unchanged. `Topbar` and all unported
callers are unaffected. No typeface work and no user-facing copy follows.
