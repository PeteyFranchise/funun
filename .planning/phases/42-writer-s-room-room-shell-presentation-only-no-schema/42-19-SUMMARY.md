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

---

## TASK 2 — CHECKPOINT VERDICT: **DEFER** (2026-12-07)

Owner routed the D-31 gate to Codex. Ruling archived as
`CODEX-{PROMPT,RESPONSE}-261207-splits-tab-rights-gate.md`.

**The Splits tab is deferred out of Phase 42. Plan 42-20 does not execute.**

Codex's own framing, which matters for the record: *"The rights review was a real
gate, so 'defer' is a valid outcome — not a failure to honor D-31."* Research
originally recommended no Splits tab; D-31 overruled that **conditional on this
review**; the review was performed and its finding supports the original
recommendation. The condition was honoured, not bypassed.

Grounds: a thin tab duplicates `WorkRoster.tsx:507-530`'s existing Split sheet
section while inheriting incomplete data, and the one thing it could uniquely add —
accurate full-lifecycle status — needs a new rights-sensitive read model, which is
not presentation-only work.

## THE GATE FOUND A LIVE MONEY DEFECT, AND IT IS NOT THE HEADER CHIP

The rights read found that the header can say `Splits: none` on a signed song. The
Codex review found the same narrow read also falsifies **WorkRoster membership and
the GuidingLine nudge**, which is materially worse. Every link verified against
source:

| link | evidence |
|---|---|
| narrow filter | `lib/catalogue/splits-io.ts:64` — `.in('status', LIVING_DRAFT_STATUSES)` |
| the constant | `lib/split-sheets/lifecycle.ts:49` — `['draft','countered']` |
| **absence becomes emptiness** | `app/(artist)/vault/works/[workId]/page.tsx:485-486` — `splitsSheet?.parties.map(...) ?? []` |
| empty list feeds the nudge | same file `:813` |
| **empty means EVERYONE is missing** | `lib/catalogue/splits.ts:228-230` — `!parties.some(...)` is unconditionally true against an empty array |

**Consequence:** on a song whose split sheet is **executed**, the product tells the
songwriter their co-writers are missing from it, offers an action to add them, the
promotion route then refuses because no living draft exists — and the false prompt
burns the once-per-contributor nudge cadence, which can suppress a later legitimate
one.

`?? []` is the whole defect: an absence coerced into a value. Same shape as
migration 233's NULL-disarmed guard and migration 174's helpers answering "no" to
every cross-user question. The code runs cleanly and the answer is wrong.

## NOT FIXED HERE — deliberately

Codex's remediation guidance, recorded so it is not re-derived:

- **Do NOT widen `loadWorkSplits()`.** It is a living-draft accessor used by
  writer-promotion and membership **write** paths; widening changes every caller's
  contract. Add a **sibling read-only accessor**.
- It must distinguish: no linked sheet · a living draft with authoritative parties ·
  a non-living sheet whose status is known · party details unavailable to this
  viewer · a query failure. Typed status, never a loose string. Fail closed.
  **Never turn an error or restricted result into `none`.**
- **`work_id` is indexed but NOT unique** — a work may hold an executed original
  plus a newer amendment draft, and one scalar "latest status" erases a truth.
- **Frozen-sheet party identities need their own rights decision.** Migration 137
  authorized the work-member service read for the living draft only.
- Honest labels with today's accessor: `Working split sheet: Draft`. When null,
  **omit the chip**. Never `Splits: none`, `No sheet yet`, `Draft`, or `No writers
  on the sheet`.
- Nudge cadence detail: third-party prompts fire once per contributor per work; the
  owner's first-person "add yourself" prompt is **intentionally exempt** and
  persists until resolved or dismissed.

**Phase 42 closeout is NO-GO** until this is resolved or explicitly owner-accepted.
