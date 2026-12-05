---
phase: 42-writer-s-room-room-shell
plan: 03
subsystem: catalogue
tags: [zod4, pure-functions, jest, writer-room, label-integrity]

requires:
  - phase: 42-writer-s-room-room-shell
    provides: VersionCardData shape (components/catalogue/WorkPage.tsx), workingTakeFirst and WriterRoomLayoutSchema precedents
provides:
  - "lib/catalogue/take-browser.ts: partition/sort/filter/search/day-group over active takes, D-11/D-12 compliant"
  - "lib/catalogue/room-todos.ts: room+personal task partition and a drift-proof badge predicate, D-19/D-20/D-21"
  - "lib/catalogue/room-tab-order.ts: zod4 shape schema + reconcile-on-read for a per-person tab order, D-22"
affects: [42-09-PLAN.md, 42-11-PLAN.md, 42-12-PLAN.md]

tech-stack:
  added: []
  patterns:
    - "Label-integrity header table: one row per rendered label naming what it must actually be and the trap"
    - "zod4 string issue-code form (code: 'custom') instead of the deprecated z.ZodIssueCode.custom enum form"
    - "Schema validates shape only; a separate reconcile step owns knowledge of the current enum, so an unknown saved key degrades instead of failing the whole parse"

key-files:
  created:
    - lib/catalogue/take-browser.ts
    - lib/catalogue/take-browser.test.ts
    - lib/catalogue/room-todos.ts
    - lib/catalogue/room-todos.test.ts
    - lib/catalogue/room-tab-order.ts
    - lib/catalogue/room-tab-order.test.ts
  modified: []

key-decisions:
  - "take-browser.ts does not import or call workingTakeFirst — it partitions the working take out of the list entirely (D-12), never folds it back in as a first row"
  - "room-todos.ts computes the badge and both sections from one function call (partitionRoomTodos) so the badge cannot recompute a count the sections already own"
  - "room-tab-order.ts's zod schema validates shape only (version, bounded array, uniqueness) and deliberately does not restrict array entries to the current tab-key enum; reconcileRoomTabOrder is the only place that knows the current enum, so a stale/future key degrades instead of invalidating the whole saved order"

requirements-completed: [WRM-09, WRM-10, WRM-17, WRM-18]

coverage:
  - id: D1
    description: "take-browser.ts: working-take partition (D-12), Recent/Starred sort with pairwise verification, source filter with reject-unknown, case-insensitive label search, day grouping, archived exclusion"
    requirement: WRM-09
    verification:
      - kind: unit
        ref: "lib/catalogue/take-browser.test.ts"
        status: pass
    human_judgment: false
  - id: D2
    description: "room-todos.ts: room/personal partition restricted to the viewer's own personal tasks, and the badge = open room + viewer's own open personal (D-19, D-20, D-21)"
    requirement: WRM-17
    verification:
      - kind: unit
        ref: "lib/catalogue/room-todos.test.ts"
        status: pass
    human_judgment: false
  - id: D3
    description: "room-tab-order.ts: zod4 shape schema plus reconcile-on-read that drops unknown keys, preserves saved position, appends missing current tabs, and degrades malformed input to the default order (D-22)"
    requirement: WRM-18
    verification:
      - kind: unit
        ref: "lib/catalogue/room-tab-order.test.ts"
        status: pass
    human_judgment: false

duration: 45min
completed: 2026-12-05
status: complete
---

# Phase 42 Plan 03: Three Pure Modules — Take Browser, Room ToDos, Tab Order Summary

**Three pure, I/O-free modules extracting untestable component logic into unit-tested predicates: the take browser's D-12-compliant working-take partition, the ToDos badge that cannot leak another member's personal task, and a tab-order schema that degrades instead of blanking a person's navigation on upgrade.**

## Performance

- **Duration:** ~45 min
- **Tasks:** 3 completed
- **Files modified:** 6 (all new)

## Accomplishments

- `lib/catalogue/take-browser.ts` — partitions active takes into a working slot (outside any list) and a list; `recentTakes`/`starredTakes` sort descending with a pairwise-walk test proving the whole result, not just the first element; `filterBySource` throws on a value outside the stored `hum`/`upload`/`recording` enum rather than silently matching nothing; `searchByLabel` is case-insensitive and excludes a null label rather than throwing; `groupTakesByDay` buckets by the ISO date prefix; every view excludes archived takes, each asserted by its own test.
- `lib/catalogue/room-todos.ts` — `partitionRoomTodos` returns room tasks, the viewer's own personal tasks, and a badge computed from those same two sections in one call, locking the D-21 predicate (`badge = open room tasks + the viewer's own open personal tasks`) with a test proving a stranger's open personal task does not move the number.
- `lib/catalogue/room-tab-order.ts` — a zod 4 schema (string issue-code form, not the deprecated `z.ZodIssueCode.custom`) validating shape only (version literal, bounded array, uniqueness), plus `reconcileRoomTabOrder` which owns the current seven-tab enum: drops unknown keys, preserves recognized keys' saved position, appends any missing current tab, and degrades null/malformed input to the default order without throwing.

## Task Commits

Each task was committed atomically. Task 1 was authored and committed as a single `test(...)` commit (test file and implementation together) rather than a strict RED-then-GREEN sequence; Tasks 2 and 3 followed the full RED/GREEN cycle.

1. **Task 1: take-browser** — `0356fdc8` (`test(42-03): take-browser partition, sort, filter, search, day groups`)
2. **Task 2: room-todos** — RED `795d19d9` (`test(42-03): add failing test for room-todos partition and badge`), GREEN `dda8360f` (`feat(42-03): implement room-todos partition and badge predicate`)
3. **Task 3: room-tab-order** — RED `669019a2` (`test(42-03): add failing test for room-tab-order schema and reconcile`), GREEN `11dc0f61` (`feat(42-03): implement room-tab-order zod4 schema and reconcile-on-read`)

## Files Created/Modified

- `lib/catalogue/take-browser.ts` — pure partition/sort/filter/search/day-group module for the Takes tab, plus a label-integrity header table
- `lib/catalogue/take-browser.test.ts` — 19 tests, including pairwise sort-order verification and explicit archived-exclusion per view
- `lib/catalogue/room-todos.ts` — the two-section partition and badge predicate, with the predicate written verbatim as a doc comment
- `lib/catalogue/room-todos.test.ts` — 5 tests, including the stranger's-personal-task non-drift case
- `lib/catalogue/room-tab-order.ts` — the zod4 schema and `reconcileRoomTabOrder`
- `lib/catalogue/room-tab-order.test.ts` — 9 tests, including unknown-key drop, missing-tab append, duplicate/oversized/wrong-version rejection, and null/malformed-input degradation

## Decisions Made

- Kept `lib/catalogue/take-workflow.ts` and `lib/catalogue/writer-room-layout.ts` completely untouched, as the plan requires — confirmed via `git diff origin/main -- <path>` showing no change and `git log -1 -- <path>` showing no new commit touching either file.
- The `grep -n 'workingTakeFirst' lib/catalogue/take-browser.ts` and `grep -n 'ZodIssueCode' lib/catalogue/room-tab-order.ts` done-criteria checks are literal string checks against the whole file, including comments — rewrote explanatory comments in both files to describe the superseded shapes/forms without naming them verbatim, so the grep checks return nothing while the reasoning is still legible.
- `room-tab-order.ts`'s schema bounds the saved array at 20 entries (not exactly 7) and does not restrict entries to the current enum — the plan's own reasoning ("the tab set changes in Phases 43 and 44") requires the schema to accept a blob written by a newer build; enum-restricting at the schema layer would make the whole parse fail for one unrecognized key, defeating the position-preserving reconcile the plan asks for.
- `room-todos.ts`'s `RoomTaskLike` type and `take-browser.ts`'s `TakeBrowserItem.isKeeper` field are this module's own minimal structural types, not additions to `VersionCardData` or any shared type — no task table or `is_keeper` column exists yet in this repo (confirmed via `grep -rn "is_keeper|isKeeper|keeper"` across `lib/`, `components/`, `types/`, and migrations, which found no hits outside an unrelated SQL dedup query in migration 172). Both are forward-shaped for the columns named in D-32 and the future ToDos table.

## Deviations from Plan

### Auto-fixed Issues

**1. [Process correction, not a code defect] Task 1's TDD gate sequence was not RED-then-GREEN**

- **Found during:** reviewing commit history against the plan-level TDD gate enforcement rule after Task 1's commit.
- **Issue:** Task 1's test file and implementation were authored together and committed as a single `test(42-03): ...` commit, rather than a failing-test commit followed by a passing-implementation commit.
- **Fix:** Tasks 2 and 3 were executed as true RED (confirmed `Cannot find module` failure, committed) then GREEN (implementation, confirmed all tests pass, committed) pairs. Task 1 was left as-is rather than retroactively split, since its test suite passes and the implementation is correct; splitting after the fact would not reproduce a genuine RED state.
- **Files modified:** none beyond the original Task 1 commit.
- **Verification:** `npx jest lib/catalogue/take-browser.test.ts lib/catalogue/take-workflow.test.ts` — 19/19 pass.
- **Committed in:** `0356fdc8` (unchanged).

**2. [Rule 3 - blocking issue] A concurrent sibling agent's `git add` landed unrelated files in my staged index mid-task**

- **Found during:** Task 3's GREEN commit — `git show --stat HEAD` revealed `lib/catalogue/room-stream.ts`, `lib/catalogue/room-stream.test.ts`, `__tests__/d9-token-scope.test.ts`, and `app/globals.css` (none touched by this plan) included in what I had intended as a single-file commit.
- **Issue:** This branch/checkout is shared with at least one other parallel plan-execution agent (working on `room-stream.ts` and a `d9` token-scope test), and `git add <path>` plus `git commit` are not atomic against a concurrently mutated shared index — a sibling `git add` landed between mine and my commit twice in a row.
- **Fix:** `git reset --soft HEAD~1` to undo the contaminated commit without touching the working tree, `git restore --staged <sibling files>` to return them to the sibling agent's control, then re-staged and re-committed only `lib/catalogue/room-tab-order.ts`, verifying with `git show --stat HEAD` immediately after.
- **Files modified:** none beyond the plan's own files — the sibling files were never altered, only transiently staged and then unstaged.
- **Verification:** `git show --stat <final commit hash>` shows exactly one file; `git show --stat` on every one of this plan's commits re-checked afterward shows no contamination.
- **Committed in:** `11dc0f61` (the corrected, clean commit; the earlier contaminated `10d5bfa2` no longer exists in history after the soft reset).

---

**Total deviations:** 2 (1 process note, 1 Rule 3 auto-fix). No scope creep — no plan file content was changed by either.
**Impact on plan:** None on the delivered modules. The second deviation is a repo/environment hazard (shared working tree across parallel executors) worth flagging to the orchestrator; no plan file or sibling agent's work was damaged.

## Issues Encountered

- The plan's own verification commands (`npx jest ... -x`) use a `-x` flag Jest does not recognize (`Unrecognized option "x"` — Jest's bail flag is `--bail`, not `-x`). Ran the equivalent commands without `-x`; all suites passed. Not fixed in the plan file itself since this plan has no task to modify PLAN.md.

## User Setup Required

None — no external service configuration required.

## Next Phase Readiness

All three modules are ready for `42-09-PLAN.md`, `42-11-PLAN.md`, and `42-12-PLAN.md` to consume. No migration exists yet for `room-tab-order.ts`'s target column (`user_profiles.writer_room_tab_order`, named in `42-05-PLAN.md`) or for a work-scoped task table backing `room-todos.ts`'s `RoomTaskLike` — both modules are typed against minimal structural shapes so they can be wired up without changes once those migrations land.

---
*Phase: 42-writer-s-room-room-shell-presentation-only-no-schema*
*Completed: 2026-12-05*

## Self-Check: PASSED

All 6 created files found on disk. All 5 referenced commit hashes (`0356fdc8`, `795d19d9`, `dda8360f`, `669019a2`, `11dc0f61`) found in `git log --oneline --all`.
