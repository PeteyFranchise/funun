---
phase: 42-writer-s-room-room-shell
plan: 19
subsystem: catalogue / split-sheets rights review
tags: [rights-read, splits, D-31, gate]
dependency-graph:
  requires: [lib/catalogue/splits.ts, lib/split-sheets/lifecycle.ts, lib/split-sheets/approval.ts, lib/catalogue/splits-io.ts]
  provides: [42-SPLITS-RIGHTS-READ.md]
  affects: [42-20-PLAN.md]
tech-stack:
  added: []
  patterns: []
key-files:
  created:
    - .planning/phases/42-writer-s-room-room-shell-presentation-only-no-schema/42-SPLITS-RIGHTS-READ.md
  modified: []
decisions: []
metrics:
  duration: n/a (documentation plan, Task 1 only)
  completed: 2026-12-07
status: complete
---

# Phase 42 Plan 19: Splits rights read Summary

**One-liner:** Wrote the owner-gated rights read D-31 requires before any Splits tab code is
written; Task 2 (the owner's approve/amend/defer decision) is explicitly NOT part of this
execution and awaits the owner.

## What this plan did

**Task 1 only.** Wrote
`.planning/phases/42-writer-s-room-room-shell-presentation-only-no-schema/42-SPLITS-RIGHTS-READ.md`,
answering all seven questions the plan specifies, each claim carrying a `file:line` citation
against source read for this document. Every citation was re-opened and verified correct before
this commit (see the document's own self-check, below).

**Task 2 is the owner's decision and was not attempted.** Per the governing prompt: "Task 2 is the
owner's decision and is NOT yours — do not approve, amend or refuse anything." No Splits component,
route, test, or migration was written or modified. `42-20-PLAN.md` remains blocked on the owner's
verdict.

## The central finding

A split-sheet view already exists inside the Writer's Room, today: `WorkRoster.tsx`'s "Split
sheet" section (`WorkRoster.tsx:507-530`) already renders writer names and DDEX/PRO designations
with no percentage, already separates membership from ownership with its own plain-words sentence,
and is already mounted in the room (`WorkPage.tsx:1767-1778`). The rights read's real question
became: what, if anything, does a seventh tab add over that section, and can it add that safely.

A second, more consequential finding: `loadWorkSplits()` (`lib/catalogue/splits-io.ts:60-64`) — the
one accessor this phase's catalogue code has for `split_sheets` — only ever returns a sheet when
its status is `draft` or `countered`. A song whose sheet has been sent for approval, approved,
is awaiting signature, or is fully executed reads back as `splitsStatus = 'none'`
(`app/(artist)/vault/works/[workId]/page.tsx:966`, a documented pre-existing limitation, not
introduced by this plan). The rights read treats this as a label-integrity finding under the
project's own skill: a "Splits: none" chip on an executed sheet asserts the opposite of the truth,
in the direction that costs the most. The document concludes a Splits tab must not surface this
status word unmodified, and that widening the read to see the full lifecycle is a data-access
change this document flags but does not authorize.

The document closes with a ships-with / does-not / must-never list and an explicit "What the owner
is being asked to approve" section with five concrete items, including the legitimate option to
defer the tab entirely — the research's original recommendation.

## Self-check

- `FOUND: .planning/phases/42-writer-s-room-room-shell-presentation-only-no-schema/42-SPLITS-RIGHTS-READ.md`
- Every `file:line` citation in the document was re-opened against source in this worktree
  immediately before this commit and matches the quoted/paraphrased content exactly. One citation
  (`WorkPage.tsx:1513-1514`, inherited from the plan's own objective text) was found stale against
  current source and is explicitly flagged as stale in the document itself, with the correct
  current location (`WorkPage.tsx:1600-1603`) given alongside it — not silently corrected or
  silently repeated.
- One citation from the plan's objective text (`private/bench/index.html:1877`) could not be
  verified in this worktree — the bench is gitignored and not checked out here — and is not
  repeated as a verified claim anywhere in the rights read.

## Deviations from Plan

None. Task 1 executed as specified: a document, no code, all seven questions answered, closing
list present, and the owner's Task 2 decision left untouched.

## Known Stubs

None — this plan produces no UI or code.

## Threat Flags

None — no new surface was introduced; the document is itself the required mitigation for
`T-42-98` through `T-42-101` (this phase's threat register), satisfied by the read existing and
awaiting approval.

## Self-Check: PASSED
