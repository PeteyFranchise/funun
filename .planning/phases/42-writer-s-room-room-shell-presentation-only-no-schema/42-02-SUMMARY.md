---
phase: 42-writer-s-room-room-shell
plan: 02
subsystem: ui
tags: [typescript, jest, projection, catalogue, writers-room]

requires:
  - phase: 42-writer-s-room-room-shell
    provides: "describeDiaryEvent() and DiaryEntryView from lib/catalogue/diary.ts (pre-existing, phase 37)"
provides:
  - "lib/catalogue/room-stream.ts — a pure projection unioning work_diary_events, work_room_messages and work_room_tasks into one ordered feed"
  - "isAnchoredDiaryComment() — the named D-02/D-33 exclusion predicate"
  - "resolveD9Accent() — the D-27 semantic accent map (doing/people/muted), additive and parallel to DIARY_KIND_ACCENT"
affects: [42-10, 42-17, "42.1 (retires the parallel d9 accent map)"]

tech-stack:
  added: []
  patterns:
    - "Composition over re-implementation: room-stream.ts imports describeDiaryEvent() rather than duplicating its per-kind switch, inheriting the unknown-kind degrade path for free."
    - "Loose row-shape types (RoomDiaryRowLike/RoomMessageRowLike/RoomTaskRowLike) modelled on DiaryEventRowLike's deliberate looseness, so an unrelated future DB column cannot break the build."
    - "Privacy filters stated as named, doc-commented, exported predicates (isAnchoredDiaryComment) rather than inline conditions, so they survive later tidying."

key-files:
  created:
    - lib/catalogue/room-stream.ts
    - lib/catalogue/room-stream.test.ts
  modified: []

key-decisions:
  - "D-02/D-33 enforced via a named exported predicate (isAnchoredDiaryComment), not an inline filter — tested for all three migration-146 comment operations (opened/resolved/reopened)."
  - "D-20 enforced as a second, defence-in-depth statement in the projection (drop scope != 'room' unconditionally, including for the task's own owner) — migration 259's RLS is the actual guarantee."
  - "D-05 enforced structurally: the module reads created_at only for ordering and never reads any row-mutation timestamp; a test asserts a task with a far-newer mutation timestamp does not move to the top."
  - "D-27's d9 accent map is additive (resolveD9Accent, new D9Accent type) and does not touch DIARY_KIND_ACCENT or diary.ts, per the plan's explicit instruction — the duplication is pointed at Phase 42.1 to retire."

requirements-completed: [WRM-01, WRM-02, WRM-04, WRM-16, WRM-23]

coverage:
  - id: D1
    description: "A diary row of kind 'comment' is dropped for all three migration-146 operations (opened/resolved/reopened); non-comment kinds still project."
    requirement: "WRM-02"
    verification:
      - kind: unit
        ref: "lib/catalogue/room-stream.test.ts#D-02 / D-33 — anchored comments never post"
        status: pass
    human_judgment: false
  - id: D2
    description: "A personal task (scope != 'room') never appears in the stream, including for its own owner; a room-scoped task emits exactly one row."
    requirement: "WRM-16"
    verification:
      - kind: unit
        ref: "lib/catalogue/room-stream.test.ts#D-20 — personal tasks never appear"
        status: pass
    human_judgment: false
  - id: D3
    description: "Ordering is by created_at only; a task/message is announced exactly once regardless of later mutation, and a far-newer mutation timestamp never moves a row to the top."
    requirement: "WRM-04"
    verification:
      - kind: unit
        ref: "lib/catalogue/room-stream.test.ts#D-05 — announce once, ordered by created_at, never updated_at"
        status: pass
    human_judgment: false
  - id: D4
    description: "An unrecognised diary kind degrades to a neutral row instead of throwing, by composing describeDiaryEvent()'s own default branch."
    requirement: "WRM-02"
    verification:
      - kind: unit
        ref: "lib/catalogue/room-stream.test.ts#an unrecognised diary kind degrades to a neutral row instead of throwing"
        status: pass
    human_judgment: false
  - id: D5
    description: "playbackUrl/playbackDurationSeconds on a version diary row pass through unchanged (d9's voice-note bubble pair)."
    requirement: "WRM-23"
    verification:
      - kind: unit
        ref: "lib/catalogue/room-stream.test.ts#a diary row carrying playbackUrl and playbackDurationSeconds passes them through unchanged"
        status: pass
    human_judgment: false
  - id: D6
    description: "D-27's d9 semantic accent split: version->doing, roster/sheet->people, everything else->muted, a viewer's own message->people, and DIARY_KIND_ACCENT is left untouched."
    requirement: "WRM-01"
    verification:
      - kind: unit
        ref: "lib/catalogue/room-stream.test.ts#lib/catalogue/room-stream — D-27 d9 semantic accent"
        status: pass
    human_judgment: false

duration: 35min
completed: 2026-12-05
status: complete
---

# Phase 42 Plan 02: The Stream Projection Summary

**Pure projection unioning `work_diary_events`, `work_room_messages` and `work_room_tasks` into one `created_at`-ordered feed, composing `describeDiaryEvent()` rather than re-implementing its per-kind switch, with D-02/D-20/D-05 each enforced by a named, independently tested rule.**

## Performance

- **Duration:** ~35 min
- **Tasks:** 2 (both `type="auto" tdd="true"`)
- **Files created:** 2

## Accomplishments

- `lib/catalogue/room-stream.ts` — exports `projectRoomStream()`, three loose row-shape types (`RoomDiaryRowLike`, `RoomMessageRowLike`, `RoomTaskRowLike`), the `RoomStreamRow` view type extending `DiaryEntryView`, the named predicate `isAnchoredDiaryComment()`, and the additive d9 accent resolver `resolveD9Accent()`.
- D-02/D-33: a diary row with `kind='comment'` is dropped for all three of migration 146's emitted operations (opened, resolved, reopened) — tested with `it.each`.
- D-20: a task row is dropped unless `scope === 'room'`, unconditionally — tested for a non-owner viewer and for the task's own owner, both producing zero rows.
- D-05: the module never reads any row-mutation timestamp. Tested directly: a task object carrying both a changed `created_at`-independent field and a synthetic far-future mutation-timestamp field still sorts strictly by `created_at`.
- An unrecognised diary kind degrades to a neutral row via `describeDiaryEvent`'s own default branch (`diary.ts:400-408`) — this module contains no per-kind switch of its own (verified by `grep -n 'switch\|case ''' lib/catalogue/room-stream.ts` returning no code match).
- D-27: `resolveD9Accent()` implements the doing/people/muted split additively; `DIARY_KIND_ACCENT` and `lib/catalogue/diary.ts` are byte-unchanged (`git diff lib/catalogue/diary.ts` is empty), with a header comment naming Phase 42.1 as the place this parallel map is retired.

## Task Commits

1. **Task 1 + Task 2 (combined — see Deviations):** `6fca45a6` — `test(42-02): the stream projection - union, filters, ordering, d9 accent`

**Plan metadata:** this commit (docs commit for STATE/ROADMAP) — see below.

## Files Created/Modified

- `lib/catalogue/room-stream.ts` — the projection, row types, exclusion predicate, and d9 accent resolver.
- `lib/catalogue/room-stream.test.ts` — 23 tests covering every bullet in both tasks' `<behavior>` sections.

## Decisions Made

- Built `RoomDiaryRowLike` as an independently-defined type (not an `extends` of `DiaryEventRowLike`) matching the same field shape plus the two optional playback fields, so this module stays decoupled from `diary.ts`'s own type while remaining structurally compatible with `describeDiaryEvent`'s parameter type.
- `resolveD9Accent()` is a function, not a static lookup table, because a message's accent depends on whether the viewer authored it — a static `Record` cannot express that, and the plan's own behaviour list requires it ("a message authored by the viewer maps to the people accent").
- The projection computes each row's `d9Accent` once, at projection time, rather than leaving it to the consuming component to recompute — consistent with the repo's `label-integrity-funun` rule that a derived fact must not be recomputed by a second surface.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Comments mentioning the literal string `updated_at` tripped the plan's own verification grep**
- **Found during:** Task 1 verification (`grep -c 'updated_at' lib/catalogue/room-stream.ts` must return 0)
- **Issue:** the first draft's doc comments explained D-05 using the literal string `updated_at` (e.g. "there is no `updated_at` anywhere in this file"), which satisfied the *intent* but failed the plan's own literal verification command.
- **Fix:** reworded the three comments to describe the column by its role ("the row's own mutation-tracking column") instead of its name, preserving the same explanation without the literal string.
- **Files modified:** `lib/catalogue/room-stream.ts`
- **Verification:** `grep -c 'updated_at' lib/catalogue/room-stream.ts` returns `0`; test suite still passes.
- **Committed in:** `6fca45a6` (same commit — caught before the first commit attempt).

**2. [Environmental — not a code deviation] Both tasks were committed in a single commit, not two**
- **Found during:** attempting the per-task commit protocol.
- **Issue:** this execution ran inside a **shared, non-isolated working tree** that several other Phase 42 plan-executors (42-03, 42-04) were committing into concurrently, in real time, during this session. Twice during this run, a concurrent agent's `git reset`/re-commit cycle (visible in `git reflog`: `reset: moving to HEAD~1` appearing twice) caused a commit that contained this plan's files (`lib/catalogue/room-stream.ts`, `.test.ts`) to become unreachable from any ref — the object was still on disk (confirmed via `git cat-file -t`) but no branch pointed at it. The files themselves were never lost (they remained on disk as untracked changes after the other agent's reset), but the intermediate commit history for this plan's two tasks was destroyed by a process outside this agent's control before a second, final commit could be made.
- **Fix:** re-added and re-committed both files together in one commit (`6fca45a6`) once the working tree stabilized, covering both tasks' full behavior. No code content was lost — the final file content was verified via `git diff` (clean) against the pre-reset version, and all 23 tests pass from the current `HEAD`.
- **Files modified:** none beyond the plan's own two files.
- **Verification:** `git log --oneline --all | grep 6fca45a6` finds the commit; `npx jest lib/catalogue/room-stream.test.ts lib/catalogue/diary.test.ts` passes (45/45) at current `HEAD`.
- **Committed in:** `6fca45a6`.
- **Flagged for the orchestrator:** this phase's plans are apparently being executed by multiple agents against the **same git working directory** rather than isolated worktrees. That is the condition the repo's own standing rule ("Parallel sessions make state stale ... never `git add -A`") warns about, and it caused real, observed history rewrites (two `git reset` events in the reflog, each moving HEAD back one commit from a sibling plan's agent) during this single-plan execution. This plan's output was recovered intact only because the files survived on disk through the resets; a less fortunate timing could have discarded uncommitted work belonging to another plan. Recommend verifying that 42-03 and 42-04 completed with their own commits intact, since the same resets that nearly cost this plan its history could equally have affected theirs.

---

**Total deviations:** 1 auto-fixed (Rule 3, blocking), 1 environmental (shared-worktree git race, not a code defect).
**Impact on plan:** No scope creep. The code itself matches the plan's behavior spec exactly; the only irregularity was in how the commit history came together, not in what was built or tested.

## Issues Encountered

- See Deviation 2 above — a shared, concurrently-written git working directory caused two observed history-rewrite events during this plan's execution. Recommend the orchestrator confirm 42-01, 42-03 and 42-04's histories are intact.

## User Setup Required

None — no external service configuration required.

## Next Phase Readiness

- `lib/catalogue/room-stream.ts` is ready for `42-10-PLAN.md` (the `RoomStream` component and message routes) and `42-17-PLAN.md` (the server-page integration) to consume directly.
- Both downstream plans' context references (`@lib/catalogue/room-stream.ts`) will resolve to the file as specified.
- No blockers specific to this plan's own scope. The git-race issue above is an execution-environment concern, not a code concern, and should be resolved before further concurrent waves run.

---
*Phase: 42-writer-s-room-room-shell*
*Completed: 2026-12-05*
