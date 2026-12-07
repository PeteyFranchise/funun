# 42-06 — room messages and room tasks

**Written retroactively 2026-12-07.** The plan executed on 2026-12-05 and merged at
`d44b471d`, but no summary was written at the time. Reconstructed from the commits
and from the applied schema, and marked as such rather than presented as a
contemporaneous record.

## What shipped

| commit | what |
|---|---|
| `e5eef381` | `supabase/migrations/258_work_room_messages.sql` — the room chat table, 153 lines |
| `41e1662c` | `supabase/migrations/259_work_room_tasks.sql` — the room ToDos table, 184 lines |
| `db365ff9` | text locks for both, 130 lines |
| `d44b471d` | merge into `phase-42-execution` |

Four files, 467 lines. No application code — this plan is schema only.

## Both are APPLIED and behaviourally verified

Applied by the owner on 2026-12-06 as part of the 256-261 push, and probed against
the live database in 42-08 rather than read off the files:

- **RLS is on** for both tables, with exactly one policy each.
- **D-20 is enforced in the database, not just the UI.** `work_room_tasks_select`
  branches on `scope`, names the personal branch, and ties it to `auth.uid()`. This
  was checked specifically because "only you can see this" is a claim the schema has
  to back: a personal task must never reach the room stream or another member's
  view. The probe returned `pass_branches_on_scope`, `pass_names_personal_branch`,
  `pass_checks_the_viewer` and `pass_personal_tied_to_viewer`, all true.

## What depends on this, and what it enabled

`lib/catalogue/room-stream.ts` unions three sources — the diary, `work_room_messages`
and `work_room_tasks` — into one ordered feed. Both tables added here are two of
those three. The projection drops every task row whose `scope` is not `'room'`
unconditionally, so D-20 is enforced twice: once in RLS and once in the pure module.

42-10 built the message routes and `RoomStream`; 42-11 built the task routes and
`RoomTodos`. Both landed green in Wave 4.

## Why this summary was missing

No single cause worth recording — the plan merged during Wave 2 alongside three
siblings, and the gap was not noticed until a closeout audit on 2026-12-07 counted
summaries against plans. Worth noting only because **23 of 28 plans had summaries
and nobody checked the count until the end.** A phase that tracks completion by
per-plan summary should verify the count at each wave merge, not once at closeout.

`gsd-tools query requirements.mark-complete` returns `not_found` for every WRM id
(open item 3) and `state.advance-plan` errors on this STATE.md (open item 4), so
per-plan completion for Phase 42 is readable only from these summary files. That
makes a missing one a real gap in the record rather than a formality.
