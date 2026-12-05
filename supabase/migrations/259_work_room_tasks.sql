-- ============================================================
-- Funūn — Writer's Room ToDos
-- Migration 259: public.work_room_tasks — room and personal tasks (D-18).
--
-- HUMAN-GATED. Do not apply from an agent. The project owner runs
-- `supabase db push` after reviewing this file. Nothing in this migration
-- is applied by this plan — see 42-08-PLAN.md for live establishment.
--
-- ─── WHY song_passport_tasks (151:283-306) WAS NOT REUSED ────────────────
-- Three reasons, recorded here so nobody re-litigates it:
--   1. 151:560 revokes SELECT on song_passport_tasks from authenticated
--      outright, and 151:550 revokes the write verbs too; 151:535-536
--      states "All writes and all evidence/task reads are server-mediated."
--      This phase needs ToDos readable directly by RLS (the room tab and
--      the badge read them without a server round trip per paint), which
--      that table's posture forecloses.
--   2. 151's own COMMENT ON TABLE song_passports says there are "no
--      artist-facing runtime reads or writes until the disabled feature
--      boundary is deliberately enabled" — this table is dormant by
--      design, not a live surface this phase can attach to.
--   3. A song_passport_tasks row requires a song_passport_id, and a
--      passport row must exist at all for one to be created — a work
--      without a passport would have no ToDos, which is not this phase's
--      model (every work gets a room, every room gets ToDos).
-- Only the COLUMN SHAPE is taken from song_passport_tasks (id, work_id,
-- title, status, created_by, assigned_user_id, due_at, completed_at,
-- rule_key, created_at, updated_at) — nothing else.
--
-- ─── THE TWO COLUMNS song_passport_tasks DID NOT NEED (D-19 / D-20) ──────
-- `scope` and `owner_user_id`, paired by a CHECK, are what make "only you
-- can see this" true at the RLS tier rather than in a projection. A
-- nullable owner on a personal task would make that promise unprovable —
-- the exact defect shape the label-integrity-funun skill names: a name
-- (here, "personal") that asserts more than the data actually checks.
--
-- `required_tier` stores the completion-permission answer (D-19's
-- re-scope rule: "completion should follow the permission that governs
-- the underlying action, not the tab"). For a system-raised item (keyed
-- by rule_key) that tier is derived once and stored on the row; the route
-- still fetches the caller's ACTUAL tier from the database on every write
-- — lib/catalogue/access.ts:17-20's standing rule that no route may read
-- a tier from a request body, a query parameter or a header. Storing
-- required_tier on the row is what makes the completion route checkable;
-- it is not itself the authorization.
--
-- ─── NO TRIGGER OF ANY KIND (D-05 / the money bug) ───────────────────────
-- Three structural guarantees, stated here rather than left to discipline:
--
-- 1. NO DIARY TRIGGER, NO ANNOUNCEMENT ROW. The stream derives a task's
--    announcement from the task row itself, keyed on created_at
--    (lib/catalogue/room-stream.ts) — because no announcement row is ever
--    stored, a status change cannot produce a second one. A future
--    `AFTER UPDATE` trigger that announced a status change MUST NOT be
--    added to this table. The reason is the NUDGE-CADENCE RULE, which
--    fires the splits nudge once per new contributor per song, never per
--    edit — a feed that re-announced a task whenever its condition was
--    re-evaluated would re-nag exactly what that rule silenced, in the
--    most visible place in the product.
--
-- 2. TASK STATUS IS OPERATIONAL ONLY, adapted from song_passport_tasks'
--    own table comment (151:308-309): it MUST NOT drive readiness.
--    Readiness changes only when the underlying fact, evidence or
--    approval reaches its qualifying state. This is the structural answer
--    to "does completing a ToDo change anything about the song's rights?"
--    — no.
--
-- 3. A TASK MAY NEVER CREATE A LYRIC BLOCK. `lyric_blocks.author_user_id`
--    is documented in migration 135 (135:201-202) as "the ✍ writer badge
--    ... the fact that MOVES SPLITS", set from the authenticated caller
--    on every insert. In a rights product, a ToDos tab or a stream row
--    minting authorship from a surface that has no business doing so is
--    a money bug, not a docs bug. This table has no trigger that could do
--    that, and no route in this phase touches lyric_blocks.
--
-- A fourth note, structural rather than disciplinary: this table is
-- room-scoped and does NOT follow graduation. `works.graduated_project_id`
-- is owner-only-guarded by migration 172; a task cascading on work_id
-- dies with the work. That is the right default and is stated here rather
-- than discovered later.
--
-- `updated_at` is maintained by the route, not by a trigger — the absence
-- of ANY trigger-based update mechanism is what lets the text lock in
-- __tests__/migration-259-work-room-tasks.test.ts assert the update-
-- trigger form is absent without ambiguity.
-- ============================================================

CREATE TABLE public.work_room_tasks (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  work_id           UUID NOT NULL REFERENCES public.works(id) ON DELETE CASCADE,
  title             TEXT NOT NULL CHECK (char_length(btrim(title)) > 0),
  status            TEXT NOT NULL DEFAULT 'open'
                    CHECK (status IN ('open', 'completed')),
  scope             TEXT NOT NULL CHECK (scope IN ('room', 'personal')),
  owner_user_id     UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  required_tier     TEXT NOT NULL DEFAULT 'contribute'
                    CHECK (required_tier IN ('contribute', 'administer')),
  rule_key          TEXT,
  assigned_user_id  UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_by        UUID NOT NULL REFERENCES auth.users(id),
  due_at            TIMESTAMPTZ,
  completed_at      TIMESTAMPTZ,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- D-20: a personal task MUST name its one owner; a room task names none.
  -- This pairing is what makes "only you can see this" provable rather
  -- than merely conventional.
  CONSTRAINT work_room_tasks_scope_owner_chk CHECK (
    (scope = 'personal' AND owner_user_id IS NOT NULL)
    OR (scope = 'room' AND owner_user_id IS NULL)
  ),
  CONSTRAINT work_room_tasks_completed_chk CHECK (
    (status = 'completed' AND completed_at IS NOT NULL)
    OR (status <> 'completed' AND completed_at IS NULL)
  )
);

COMMENT ON TABLE public.work_room_tasks IS
  'The Writer''s Room ToDos (D-18), room- or personal-scoped. Task status is operational only and MUST NOT drive readiness — readiness changes only when the underlying fact, evidence or approval reaches its qualifying state (adapted from song_passport_tasks, 151:308-309). No diary trigger and no announcement row exist on this table: the stream derives a task''s announcement from the row itself (room-stream.ts), so a status change cannot re-announce. A future AFTER UPDATE announcement trigger must never be added here — it would re-nag the splits nudge''s once-per-contributor cadence. This table carries no trigger of any kind. A task may never create a lyric_block: lyric_blocks.author_user_id (migration 135) is the fact that moves splits, and no route in this phase writes to lyric_blocks from a ToDos surface. This table is room-scoped and does not follow graduation — it cascades on work_id and dies with the work.';

-- The stream and the room section's keyset.
CREATE INDEX idx_work_room_tasks_work_created
  ON public.work_room_tasks (work_id, created_at DESC);

-- The viewer's own "Yours" section — personal rows only.
CREATE INDEX idx_work_room_tasks_owner_created
  ON public.work_room_tasks (owner_user_id, created_at DESC)
  WHERE scope = 'personal';

ALTER TABLE public.work_room_tasks ENABLE ROW LEVEL SECURITY;

-- D-20 lives here, not in a projection. A policy is a guarantee; a filter
-- in application code is a convention. The ToDos badge's honest predicate
-- (lib/catalogue/room-todos.ts) depends on this being true at the RLS
-- tier: a personal row is unreachable by anyone but its owner no matter
-- what any projection does.
CREATE POLICY work_room_tasks_select
ON public.work_room_tasks
FOR SELECT TO authenticated
USING (
  (
    scope = 'room'
    AND (
      public.is_work_owner(work_id, auth.uid())
      OR public.work_member_tier(work_id, auth.uid()) IS NOT NULL
    )
  )
  OR (
    scope = 'personal'
    AND owner_user_id = auth.uid()
  )
);

-- No INSERT, UPDATE or DELETE policy for authenticated: writes go through
-- the service role after the route resolves access, so every guardrail
-- above is restated as a WHERE filter in that route. Table-level REVOKE
-- precedes the column-scoped GRANT, the ordering the 231 post-mortem
-- makes load-bearing.
REVOKE ALL ON TABLE public.work_room_tasks FROM PUBLIC, anon, authenticated;
GRANT SELECT (
  id, work_id, title, status, scope, owner_user_id, required_tier,
  rule_key, assigned_user_id, created_by, due_at, completed_at,
  created_at, updated_at
) ON public.work_room_tasks TO authenticated;

NOTIFY pgrst, 'reload schema';

-- ─── OWNER-RUN BEHAVIORAL VERIFICATION ────────────────────────────────────
--
-- Paired must-fail / must-succeed probes on the personal-task boundary
-- (T-42-19), plus the write-surface probes.
--
--   P1  MUST FAIL     -- a member of the work who is NOT the owner of a
--                         given personal task attempts to SELECT that
--                         task and sees zero rows.
--   P2  MUST SUCCEED  -- the owner of that same personal task SELECTs it
--                         and sees exactly one row. (The positive control
--                         for P1: without it, P1 could "pass" against a
--                         table nobody can read at all.)
--   P3  MUST FAIL      -- an authenticated session attempts a direct
--                         PostgREST INSERT into work_room_tasks and is
--                         refused.
--   P4  MUST SUCCEED   -- a service-role INSERT of a room-scoped task
--                         (scope = 'room', owner_user_id NULL) is
--                         accepted.
