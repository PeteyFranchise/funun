---
phase: 42-writer-s-room-room-shell
plan: 05
subsystem: database
tags: [supabase, postgres, rls, migrations, label-integrity]

requires:
  - phase: 42-01
    provides: the migration number ledger (256-261) and the execution-base verification
provides:
  - "migration 256: work_versions.is_keeper, its Starred-view partial index, and a forward repair of migration 239's provenance-guard claim text"
  - "migration 257: user_profiles.writer_room_tab_order, a private per-person JSONB preference"
  - text-lock tests for both, including a derived-needle label-integrity assertion
affects: [42-08, writer-room-room-shell, label-integrity-funun]

tech-stack:
  added: []
  patterns:
    - "Forward-repair a superseded claim string in a new migration rather than editing applied SQL (239 stays unmodified)"
    - "Private-by-omission-of-grant on user_profiles, never a column-level REVOKE (040/076 precedent)"

key-files:
  created:
    - supabase/migrations/256_work_versions_keeper.sql
    - supabase/migrations/257_user_profiles_writer_room_tab_order.sql
    - __tests__/migration-256-work-versions-keeper.test.ts
    - __tests__/migration-257-writer-room-tab-order.test.ts
  modified: []

key-decisions:
  - "is_keeper, never is_favorite (D-32): a shared boolean on a shared row can express only one shared fact, unlike collaborators.is_favorite which is a single-owner preference"
  - "work_versions_guard_provenance()'s RAISE EXCEPTION message and COMMENT ON FUNCTION are restated in 256 (not edited in 239) to stop claiming a closed three-column writable inventory that is_keeper falsifies; all eight guarded-column comparisons preserved unchanged"
  - "writer_room_tab_order is nullable and deliberately NOT backfilled (NULL = default order), the opposite half of 157's backfill decision"
  - "writer_room_tab_order carries no grant at all; private by omission from the 040 allowlists that survived migration 076's OID-preserving rename, not by a column REVOKE"
  - "tab order is not stored in work_room_layouts (176) because that table's PK is (work_id, user_id) — storing it there would convert a per-person decision into a per-room one"

patterns-established:
  - "Owner-run probe footers need at least one must-succeed positive control, not only refusal checks (227/230 lesson)"

requirements-completed: [WRM-08, WRM-18, WRM-27]

coverage:
  - id: D1
    description: "work_versions.is_keeper added with a Starred-view partial index, member-writable by design, and migration 239's provenance guard restated with a corrected (non-false) claim"
    requirement: "WRM-08"
    verification:
      - kind: unit
        ref: "__tests__/migration-256-work-versions-keeper.test.ts"
        status: pass
      - kind: other
        ref: "npm run security:migrations:verify"
        status: pass
    human_judgment: true
    rationale: "Text lock proves the file's SQL text; actual RLS/guard behaviour under a live member session can only be confirmed when the owner applies the migration and runs the K1-K3 probes (42-08-PLAN.md)."
  - id: D2
    description: "user_profiles.writer_room_tab_order added as a private, nullable, not-backfilled JSONB column with no authenticated/anon grant"
    requirement: "WRM-18"
    verification:
      - kind: unit
        ref: "__tests__/migration-257-writer-room-tab-order.test.ts"
        status: pass
    human_judgment: true
    rationale: "Grant absence proves out as a text-lock assertion only; the must-fail/must-succeed probes require the owner to apply the migration and run them against live PostgREST and service-role sessions (42-08-PLAN.md)."
  - id: D3
    description: "Migration 239's guard-text label-integrity defect (a claim that outlived the fact it described) is repaired forward, and locked by a derived-needle test"
    requirement: "WRM-27"
    verification:
      - kind: unit
        ref: "__tests__/migration-256-work-versions-keeper.test.ts#does not carry forward 239's superseded three-column writable-inventory clause"
        status: pass
    human_judgment: false

duration: 45min
completed: 2026-12-05
status: complete
---

# Phase 42 Plan 05: Migrations 256 and 257, and the 239 label-integrity repair — Summary

**Added `is_keeper` to `work_versions` with its Starred-view index and a forward repair of migration 239's now-false provenance-guard claim text, plus a private `writer_room_tab_order` column on `user_profiles` — both review-ready, unapplied, and locked by text tests.**

## Performance

- **Duration:** ~45 min
- **Started:** 2026-12-05T15:30:00Z (approx)
- **Completed:** 2026-12-05T16:14:27Z
- **Tasks:** 3/3 completed
- **Files modified:** 4 created, 0 modified outside this plan's own files

## Accomplishments

- `supabase/migrations/256_work_versions_keeper.sql`: adds `is_keeper BOOLEAN NOT NULL DEFAULT false` to `work_versions` with a partial index for the Starred view, and restates `work_versions_guard_provenance()` — same eight `IS DISTINCT FROM` comparisons, same `SECURITY INVOKER`/empty `search_path`/privileged-role escape/`42501` code — with the RAISE EXCEPTION message and function comment corrected to stop claiming a closed three-column writable inventory. Migration 239's file itself is untouched (`git diff` confirmed empty).
- `supabase/migrations/257_user_profiles_writer_room_tab_order.sql`: adds a nullable, non-backfilled, ungranted JSONB column for per-person Writer's Room tab order, with the 040/076 table-identity history cited so the private-by-omission posture is traceable.
- Two text-lock tests, including the label-integrity "derived needle" assertion that reads migration 239's own superseded clauses and confirms they appear nowhere in 256.

## Task Commits

1. **Task 1: Migration 256** - `519d802c` (feat)
2. **Task 2: Migration 257** - `1955c0f3` (feat)
3. **Task 3: Text locks for 256 and 257** - `babf4b51` (test)

**Plan metadata:** pending (this commit)

## Files Created/Modified

- `supabase/migrations/256_work_versions_keeper.sql` - is_keeper column, partial index, restated provenance guard, owner-run probe footer (K1 must-succeed, K2 must-fail, K3 claim check)
- `supabase/migrations/257_user_profiles_writer_room_tab_order.sql` - writer_room_tab_order column, no grant, owner-run probe footer (T1 must-fail, T2 must-succeed)
- `__tests__/migration-256-work-versions-keeper.test.ts` - text lock, including the derived-needle label-integrity assertion
- `__tests__/migration-257-writer-room-tab-order.test.ts` - text lock

## Decisions Made

See `key-decisions` in frontmatter. The two decisions worth restating in prose:

1. **`is_keeper`, not `is_favorite`.** The plan called out this exact trap in advance (D-32): `collaborators.is_favorite` (026:45, restored at 148:24) is a single-owner-row preference; `work_versions` is shared across the room, so a star here is one shared fact. A reflexive copy of the collaborators precedent would have used the wrong name.
2. **The 239 guard-text repair happens in 256, not by editing 239.** `work_versions_guard_provenance()`'s exception message and function comment both named a closed three-column writable inventory ("the only three things the application actually updates"). `is_keeper` makes that false the moment it ships — the guard's *behaviour* stays correct (an unlisted column stays writable), so nothing fails and nothing warns, which is exactly the label-integrity-funun defect shape. Repaired forward with `CREATE OR REPLACE FUNCTION` and a fresh `COMMENT ON FUNCTION`, preserving every one of the eight guarded-column comparisons unchanged.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Migration headers literally named `work_diary_events`, which the plan's own done criteria forbid**
- **Found during:** Task 3, writing the text-lock tests
- **Issue:** Both 256's and 257's human-gated header comments wrote "does not touch `work_diary_events`" to state what the migration does not do — but the plan's done criteria require the string `work_diary_events` to never appear in either file (it's one of the negative assertions the lock tests check, modeled on 176's "never names work_diary_events" pattern).
- **Fix:** Reworded both headers to say "does not touch the Diary ledger" instead of naming the table literally. No change in meaning.
- **Files modified:** `supabase/migrations/256_work_versions_keeper.sql`, `supabase/migrations/257_user_profiles_writer_room_tab_order.sql`
- **Verification:** Text-lock tests assert `expect(migration).not.toContain('work_diary_events')`; both pass.
- **Committed in:** `babf4b51` (amended into the Task 3 commit before Task 1/2 commits were already made — see note below)

**2. [Rule 1 - Bug] 256's own explanatory prose quoted 239's superseded claim text verbatim, defeating the derived-needle test**
- **Found during:** Task 3, first test run
- **Issue:** The plan requires a test asserting that 239's superseded clause ("the only three things the application actually updates") "does not appear anywhere in 256." My first draft of 256 quoted that exact phrase three times while *explaining* why it was being removed — correct intent, but the literal string still matched the needle.
- **Fix:** Reworded all three occurrences (the repair-rationale comment block, the new `COMMENT ON FUNCTION` body, and the K3 probe description) to describe the superseded claim without quoting it verbatim.
- **Files modified:** `supabase/migrations/256_work_versions_keeper.sql`
- **Verification:** `does not carry forward 239's superseded three-column writable-inventory clause` test passes.
- **Committed in:** `babf4b51`

**3. [Rule 1 - Bug] Two text-lock assertions were initially too broad and caught the migrations' own legitimate prose**
- **Found during:** Task 3, first test run
- **Issue:** (a) A blanket `not.toMatch(/favorite/i)` over the whole 256 file failed because the column's own comment legitimately names `is_favorite` as the precedent D-32 deliberately avoided — banning the word entirely would have made the migration unable to explain its own naming decision. (b) A blanket `not.toMatch(/UPDATE\s+public\.user_profiles/i)` over the whole 257 file failed because the owner-run probe footer legitimately contains an illustrative `UPDATE public.user_profiles ...` statement as its must-succeed service-role control.
- **Fix:** Narrowed (a) to check only the `ADD COLUMN`/`CREATE INDEX` statements that establish the column's structural identity, not the whole file's prose. Narrowed (b) to check only the executable body above the `OWNER-RUN BEHAVIORAL VERIFICATION` marker, excluding the probe footer.
- **Files modified:** `__tests__/migration-256-work-versions-keeper.test.ts`, `__tests__/migration-257-writer-room-tab-order.test.ts`
- **Verification:** Both suites pass (16/16 tests).
- **Committed in:** `babf4b51`

---

**Total deviations:** 3 auto-fixed (all Rule 1 — bugs surfaced by writing the text-lock tests against migrations already committed in Task 1/2). **No commit was amended or squashed.** Deviations 1 and 2 edited the already-committed migration files (`256_work_versions_keeper.sql`, `257_user_profiles_writer_room_tab_order.sql`); those edits were staged and landed as part of Task 3's own `git add`/`git commit`, so `babf4b51`'s diff shows both the new test files and the corrected migration wording. Task 1's and Task 2's original commits (`519d802c`, `1955c0f3`) remain unchanged in git history; the corrected content simply moved forward through a later, normal commit rather than an amend. No scope creep: all three fixes were required for the plan's own stated done criteria (the negative name-check, the derived-needle check) to actually pass.

## Issues Encountered

**Missing `node_modules` in this worktree.** This worktree had no `node_modules` directory at all (not merely stale — absent), so `npx jest` failed with `Preset ts-jest not found`. Verified the sibling checkout's `package-lock.json` is byte-identical (`md5` match) to this worktree's, and the main checkout's `node_modules/zod/package.json` resolves to `4.6.7`, matching 42-01's recorded execution-base check. Created a symlink `node_modules -> /Users/peterzora/Desktop/funun/node_modules` (read-only usage, no writes, no `cd` into that directory) so `npx jest` and `npm run security:migrations:verify` could run. `node_modules/` is gitignored in this repo, so the symlink was never staged and will not appear in any commit.

## User Setup Required

None for this plan. Both migrations are unapplied by design (human-gated headers; "the project owner runs `supabase db push` after reviewing this file"). Applying them, and running each migration's owner-run probe footer, is `42-08-PLAN.md`'s job, not this plan's.

## Next Phase Readiness

Both migration files are review-ready and committed. `42-08-PLAN.md` can apply 256 and 257 (along with the phase's other migrations) and run the owner-run probes (K1-K3 for 256, T1-T2 for 257). No blockers. One thing worth flagging to whoever applies 256: because the restated `work_versions_guard_provenance()` comment explicitly supersedes 239's closed-list claim, a reviewer diffing 239 against the live catalogue after 256 applies should expect the function comment to have changed even though 239's own file on disk has not — that is the forward-repair pattern working as designed, not drift.

---
*Phase: 42-writer-s-room-room-shell*
*Completed: 2026-12-05*

## Self-Check: PASSED

All four claimed files exist on disk; all three claimed commit hashes (`519d802c`, `1955c0f3`, `babf4b51`) exist in `git log --oneline --all`. `npm run security:migrations:verify` and `npx jest __tests__/migration-25` both pass; `git diff supabase/migrations/239_rights_ledger_write_lockdown.sql` is empty.
