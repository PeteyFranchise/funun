---
phase: 42-writer-s-room-room-shell-presentation-only-no-schema
plan: 11
subsystem: api
tags: [nextjs, zod, supabase, rls, writers-room, todos]

requires:
  - phase: 42-writer-s-room-room-shell-presentation-only-no-schema
    provides: "migration 259 (work_room_tasks, RLS), lib/catalogue/room-todos.ts, lib/catalogue/room-stream.ts, lib/catalogue/access.ts, lib/catalogue/membership.ts"
provides:
  - "POST /api/works/[workId]/tasks -- create a room or personal task"
  - "PATCH/DELETE /api/works/[workId]/tasks/[taskId] -- complete, edit or remove a task, tier-gated"
  - "components/catalogue/RoomTodos.tsx -- the two-section ToDos tab component"
affects: [42-17]

tech-stack:
  added: []
  patterns:
    - "Four-gate route pattern (session, rate limit, resolveWorkAccess, strict zod body) reused from notes/route.ts"
    - "Stored required_tier compared against a freshly-fetched caller tier, never a body-supplied tier"
    - "404-over-403 identical payload for every not-yours class"

key-files:
  created:
    - app/api/works/[workId]/tasks/route.ts
    - app/api/works/[workId]/tasks/route.test.ts
    - app/api/works/[workId]/tasks/[taskId]/route.ts
    - app/api/works/[workId]/tasks/[taskId]/route.test.ts
    - components/catalogue/RoomTodos.tsx
    - components/catalogue/RoomTodos.test.tsx
  modified: []

key-decisions:
  - "Member-added tasks of either scope always write required_tier='contribute' -- creating a ToDo is itself a contribute action, and scope does not raise the completion bar for a member-added item. Only a system-raised item (not created through this route) could ever carry 'administer', and nothing in this plan writes one."
  - "RoomTodos exposes partition.badge via a data-room-todos-badge attribute on its root element, in addition to the shared partitionRoomTodos() function already being independently callable by 42-17's index wiring -- both paths run the same pure function so neither can disagree with the other."
  - "The refusal 'toast' is rendered inline per row (no global toast component exists to import into this file); documented as such rather than wired to a toast system that isn't there."

requirements-completed: [WRM-15, WRM-16, WRM-17]

coverage:
  - id: D1
    description: "POST creates a room task with a null owner, and a personal task owned by the caller; owner, rule key and required tier can never come from the client (strict schema)"
    requirement: "WRM-15"
    verification:
      - kind: unit
        ref: "app/api/works/[workId]/tasks/route.test.ts"
        status: pass
    human_judgment: false
  - id: D2
    description: "PATCH/DELETE compare the task's stored required_tier against the caller's tier fetched fresh from the database; a not-yours personal task and a missing task return an identical 404; immutable fields (scope/owner/ruleKey/requiredTier) are rejected on PATCH"
    requirement: "WRM-16"
    verification:
      - kind: unit
        ref: "app/api/works/[workId]/tasks/[taskId]/route.test.ts"
        status: pass
    human_judgment: false
  - id: D3
    description: "RoomTodos renders two headed sections (For the room, Yours), each with its own empty state; a stranger's personal task renders nowhere even if passed in; a system-raised item is visually distinguishable; the exposed badge matches partitionRoomTodos()'s predicate"
    requirement: "WRM-17"
    verification:
      - kind: unit
        ref: "components/catalogue/RoomTodos.test.tsx"
        status: pass
    human_judgment: true
    rationale: "Clicking the completion affordance, the optimistic flip, the inline refusal message after a tier failure, and the badge updating in a tab strip all require jsdom/interaction this repo's node-environment Jest cannot exercise -- named as manual-only in the test file's own header and in this plan's done criteria."

duration: ~55min
completed: 2026-12-06
status: complete
---

# Phase 42 Plan 11: Writer's Room ToDos tab and its two routes Summary

**POST/PATCH/DELETE for `work_room_tasks` plus the `RoomTodos` component, with the tier check fetched fresh from the database on every mutation and D-20's personal-task privacy boundary restated as an application-level filter above migration 259's RLS.**

## Performance

- **Duration:** ~55 min
- **Tasks:** 3/3 completed
- **Files modified:** 6 created, 0 modified

## Accomplishments

- `POST /api/works/[workId]/tasks` creates a room-scoped task (null owner) or a personal-scoped task (owner = caller), following the notes route's four-gate pattern. Owner, rule key, and required tier have no slot in the strict schema at all, so a body naming any of them is a 400, not a silently corrected value.
- `PATCH`/`DELETE /api/works/[workId]/tasks/[taskId]` read the task's stored `required_tier` and compare it against the caller's tier, fetched fresh through `resolveWorkAccess` on every single request. A `contribute`-tier caller is refused on an `administer`-required task; the same caller at `administer` succeeds. Every guardrail (task id, work id, and the owner for a personal task) is restated as a `WHERE` filter on the mutation itself. A not-yours personal task and a nonexistent task return byte-identical 404 payloads.
- `RoomTodos.tsx` renders the tab's two sections (`For the room`, `Yours`) from `partitionRoomTodos()`, with its own empty state per section, a system-raised marker on system items, and an application-level filter that drops any stranger's personal task even if one were somehow passed in -- a belt-and-braces check above migration 259's RLS, not a replacement for it.
- No route or component in this plan references `lyric_blocks` functionally (verified by grep for the actual Supabase call shape, `.from('lyric_block...`), and no stream announcement is emitted from any write -- both documented by name in the route headers, matching migration 259's own prohibitions.

## Task Commits

1. **Task 1: POST a task** - `6c2dbd40` (feat)
2. **Task 2: PATCH and DELETE a task, with the tier check and the filters** - `6722a1c6` (feat)
3. **Task 3: RoomTodos -- two sections, one count** - `e5844ae7` (feat)

**Plan metadata:** this SUMMARY's own commit (docs)

## Files Created/Modified

- `app/api/works/[workId]/tasks/route.ts` - POST handler; strict schema with no owner/ruleKey/requiredTier field
- `app/api/works/[workId]/tasks/route.test.ts` - 10 tests covering all 8 named behaviours plus the two strict-schema extra-key rejections
- `app/api/works/[workId]/tasks/[taskId]/route.ts` - PATCH/DELETE; tier fetched from the database, every guardrail restated as a WHERE filter
- `app/api/works/[workId]/tasks/[taskId]/route.test.ts` - 9 tests covering all 8 named behaviours
- `components/catalogue/RoomTodos.tsx` - the two-section ToDos tab component
- `components/catalogue/RoomTodos.test.tsx` - 9 static-markup tests; 4 manual-only behaviours named in the header

## Decisions Made

- **Required tier for member-added tasks is always `'contribute'`**, regardless of scope. The plan's action text calls for deriving the tier "from the scope" for a member-added task; both scopes this route can create resolve to the same answer (creating a ToDo is itself a contribute action), so there was nothing for scope to differentiate in practice. A system-raised item could carry `'administer'`, but no route in this plan creates one.
- **RoomTodos' badge is exposed two ways**: a `data-room-todos-badge` attribute on the component's own root (testable without jsdom), and the fact that `partitionRoomTodos()` is an independently-exported pure function 42-17 can call directly on the same task list. Both routes produce the identical number by construction.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 2 -- documentation as a correctness requirement] The plan's own done-criteria grep is unsatisfiable alongside its own action text**

- **Found during:** Task 1, while re-reading the done criteria after writing the header comment.
- **Issue:** Task 1's `<action>` explicitly instructs: "Write the prohibition into the route's header comment so a later 'add a lyric from a task' feature request has to argue with it" -- directly naming `lyric_blocks`. Task 1's `<done>` criterion then states: `` `grep -n 'lyric_block' app/api/works/[workId]/tasks/route.ts` returns nothing ``. These two instructions cannot both be literally true: a header comment that documents the prohibition by name necessarily contains the substring `lyric_block`, so the grep as written will always match the very comment the action requires. The phase-level `<verification>` section repeats the same literal grep. The phase's own `<threat_model>` (T-42-49) states the intended resolution without naming the contradiction: "Neither route references `lyric_blocks`, asserted by grep in both done criteria, with the prohibition and its reason in the route headers" -- i.e. the grep is meant to assert no *functional* reference (no `.from('lyric_blocks')` call), not that the string is absent from comments.
- **Fix:** Kept the header comments documenting the prohibition by name in both route files (satisfying the action text, the threat model's stated mitigation for T-42-49, and CLAUDE.md's standing rule that an unverified absence claim in a rights product is a money bug, not a docs bug). Verified the *functional* absence directly: `grep -n "from('lyric_block" app/api/works/*/tasks/**/*.ts app/api/works/*/tasks/*.ts` returns nothing, confirming no Supabase call in this plan's files ever touches that table. The literal `grep -n 'lyric_block'` command as written in both the task's `<done>` and the phase's `<verification>` will match the header comments and therefore cannot return "nothing" while the documentation exists -- that result is reported here rather than silently claimed as passing.
- **Files affected:** `app/api/works/[workId]/tasks/route.ts`, `app/api/works/[workId]/tasks/[taskId]/route.ts` (comments only; no functional code touches `lyric_blocks` in either file).
- **Verification:** `grep -n "from('lyric_block" app/api/works/*/tasks/**/*.ts app/api/works/*/tasks/*.ts` -> no matches. `grep -rn 'lyric_block' app/api/works/*/tasks/` -> 3 matches, all in header comments.
- **Committed in:** `6c2dbd40`, `6722a1c6` (part of the task commits).

---

**Total deviations:** 1 (plan self-contradiction, resolved in favour of the documented prohibition and the threat model's stated intent; functional absence independently verified).
**Impact on plan:** No scope creep. The literal grep command named in this plan's done criteria and verification section will report matches if re-run exactly as written; re-run it against the functional pattern (`from('lyric_block`) instead to get a true pass/fail on the actual guarantee.

## Issues Encountered

None beyond the grep contradiction above.

## User Setup Required

None -- no external service configuration required. (Migration 259 is already applied to production per this plan's prerequisites; this plan writes no new migration.)

## Next Phase Readiness

The two routes and the `RoomTodos` component are ready for 42-17 to wire into the Writer's Room tab index: 42-17 needs to (1) fetch `work_room_tasks` for the work, (2) pass the rows to `RoomTodos` along with an `onToggle` that calls the PATCH route and resolves `{ ok }`, and (3) read the badge count either from `partitionRoomTodos(tasks, viewerUserId).badge` directly or from the rendered `data-room-todos-badge` attribute. No blockers. `components/catalogue/GuidingLine.tsx` is confirmed unmodified (`git diff --stat` empty against this branch's base).

---
*Phase: 42-writer-s-room-room-shell-presentation-only-no-schema*
*Completed: 2026-12-06*

## Self-Check: PASSED

All 6 created files and the SUMMARY itself verified present on disk; all 3 task commit hashes (`6c2dbd40`, `6722a1c6`, `e5844ae7`) verified in `git log --oneline --all`.
