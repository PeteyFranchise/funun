---
created: 2026-12-10T00:00:00Z
title: Every status chip's fill and line ratio is below WCAG's non-text minimum
area: design/contrast
files:
  - .planning/baselines/status-contrast.json
  - components/admin/console-theme.ts
  - components/buyer/fnbl-theme.ts
  - app/globals.css
---

## Status (2026-12-10) — measured during 42.1-04 (Wave 3), NOT fixed here

`scripts/generate-status-contrast-baseline.ts` composited every status role's translucent
fill and line over its real resolved panel, across all five measured surfaces (admin dark,
admin light, buyer light, buyer dark, and the canonical root triplets 42.2's port will use),
then measured WCAG relative luminance over linearised sRGB. Every single row's
`fillVsPanel` and both `lineOutsideVsPanel` / `lineInsideVsFill` ratios are **below** WCAG's
published 3:1 non-text minimum — the foreground-vs-fill TEXT ratio is the only one that
clears its minimum (4.5:1) on every row.

Representative numbers (admin dark, pass role — the exact figures named ahead of this plan
being written, now confirmed measured rather than assumed):

| layer | ratio | WCAG minimum | verdict |
|---|---|---|---|
| fill vs panel | 1.202 : 1 | 3 : 1 (non-text) | below-minimum |
| line (outside) vs panel | 1.914 : 1 | 3 : 1 (non-text) | below-minimum |
| line (inside) vs fill | 1.960 : 1 | 3 : 1 (non-text) | below-minimum |
| foreground vs fill | 8.100 : 1 | 4.5 : 1 (text) | pass |

The full 15-row table (3 roles x 5 surfaces) is committed at
`.planning/baselines/status-contrast.json`.

## Why not fixed here

This plan (`42.1-04`) measures; it does not recolour. `42.1-TOKEN-CONTRACT.md`'s own rule
holds: no contrast ratio is claimed or corrected for any `-bg`/`-line` value in 42.1, and
recolouring the status triad is explicitly fenced to Phase 42.2 ("owner decision: these
bars are provisional and expected to move with beta usage" — `project_gates_are_provisional`
memory). The fill/line alphas (0.11 / 0.1 / 0.3) are shared across admin, buyer and the new
canonical contract, so a fix here is a design decision about a shared constant, not a
one-file patch.

## What a fix would need to decide

- Raise the fill alpha (currently 10-11%) and/or the line alpha (currently 30%) until the
  non-text 3:1 minimum is met against each surface's real panel — but panels differ across
  the five surfaces (from near-black `#121214`/`#161618`/`#1a1815` to near-white
  `#F1EDFE`), so one alpha will not clear the bar on every surface at once.
- Or move the non-text minimum's role: WCAG's 3:1 is for "graphical objects and user
  interface components" that convey information required to use the interface — a status
  chip's BORDER may or may not count as load-bearing depending on whether the fill/icon/text
  already carries the state (which, per the accent-cue finding filed alongside this one,
  it currently does for every production site that pairs it with another status colour).
- Either way, this needs a rendered bench comparison (the method this phase's other colour
  decisions used — the warm bench test, the light-chip test), not a numbers-only patch.
