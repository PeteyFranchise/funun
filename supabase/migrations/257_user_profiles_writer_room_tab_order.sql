-- ============================================================
-- Funūn — Writer's Room room shell
-- Migration 257: writer_room_tab_order on user_profiles.
--
-- HUMAN-GATED. Do not apply from an agent. The project owner runs
-- `supabase db push` after reviewing this file.
--
-- This migration adds one private, server-owned presentation column. It
-- does not touch work_diary_events, adds no trigger, and changes nothing
-- about which tabs exist, which a person may open, room access, or
-- anything a tab contains.
-- ============================================================

-- ─── Table identity note, because the history here is easy to get wrong ──
--
-- There is exactly one profile table today: public.user_profiles, formerly
-- artist_profiles. 026:15 created a DIFFERENT table also named
-- user_profiles; 053:6 restored it; 073:38 dropped that one with CASCADE;
-- 076:86 renamed artist_profiles to user_profiles OID-PRESERVING, so per
-- 076:15-19 the RLS policies, triggers, FKs, indexes, AND THE TABLE'S OWN
-- GRANTS all followed the rename automatically; 077:39 dropped the
-- compatibility view 076 stood up during the deploy gap. The table this
-- migration alters is the one produced by that rename, not either of the
-- two earlier same-named tables.
--
-- That rename is exactly why a new column here is private by default in
-- the way the 230/231/235 post-mortems insist on. 040:83 revoked
-- table-level SELECT on (then) artist_profiles and re-granted an explicit
-- 28-column allowlist; 040:113 did the same for UPDATE with a 17-column
-- allowlist. Both statements name artist_profiles and survived 076's
-- rename by OID, because a table-level REVOKE/GRANT is a property of the
-- table (the OID), not of its name. So a column added after 040 is PRIVATE
-- BY OMISSION OF A GRANT -- it was never added to either allowlist -- and
-- NOT by any column-level REVOKE, which would be a no-op over the ambient
-- ...TO authenticated table grant Supabase sets up by default (239:66-84;
-- 082:29 records the same fact for a later column and reads like an error
-- until the 040/076 history above is known).
ALTER TABLE public.user_profiles
  ADD COLUMN IF NOT EXISTS writer_room_tab_order JSONB;

-- Deliberately NOT backfilled. NULL means "use the default tab order".
-- This is the opposite half of 157:7's first_sign_in_completed_at, which
-- WAS backfilled (157:10-13) because NULL there means "show the welcome"
-- -- a brand-new default that must not retroactively apply to existing
-- accounts. Here the default order IS the correct behaviour for every
-- account, old or new, until a person actively reorders their own tabs, so
-- there is nothing to protect existing rows from and no backfill to run.
-- Stated explicitly so the next person adding a column to this table does
-- not copy the wrong half of the 157 precedent.
--
-- Not added to any grant allowlist (040's or any later one). Read and
-- written only by server code after verifying the session, the same
-- posture 157:19-20 and 158:7 both state for their own private columns.
COMMENT ON COLUMN public.user_profiles.writer_room_tab_order IS
  'Private, server-owned presentation preference (D-22): this person''s preferred Writer''s Room tab order, the same on every device and in every room. Presentation only -- never changes which tabs exist, which tabs a person may open, room access, or anything a tab contains. NULL means the default order; deliberately NOT backfilled, unlike first_sign_in_completed_at (157), because the default order is already correct behaviour for every existing account. Carries no authenticated or anon column grant: private by omission from the 040 allowlists that survived migration 076''s OID-preserving rename, not by any column-level REVOKE (which would be a no-op over an ambient table grant). Deliberately not stored in work_room_layouts (176): that table''s primary key is (work_id, user_id) (176:12-17), so a row there is scoped per work, and storing tab order there would silently convert this person''s one cross-room preference into a separate decision per room, which D-22 rejects. 176''s own comment (176:50-51) fences that table as private per-user Writer''s Room presentation state, never authoritative for lyrics, versions, Diary evidence, room access or ownership -- the same fence applies to this column.';

NOTIFY pgrst, 'reload schema';

-- ─── OWNER-RUN BEHAVIORAL VERIFICATION ────────────────────────────────────
--
-- Ask whether the privilege is GONE, not whether the statement ran.
--
--   select grantee, privilege_type from information_schema.role_column_grants
--    where table_schema = 'public'
--      and table_name = 'user_profiles'
--      and column_name = 'writer_room_tab_order';
--
-- Expected: zero rows. No authenticated or anon grant exists for this
-- column at any privilege level.
--
-- Then, inside a rolled-back transaction:
--
--   T1  MUST FAIL 42501 -- as authenticated (own row):
--       SELECT writer_room_tab_order FROM public.user_profiles
--       WHERE id = auth.uid();
--
--   T2  MUST SUCCEED -- as service_role, bypassing RLS and column grants
--       entirely:
--       UPDATE public.user_profiles
--       SET writer_room_tab_order = '["lyrics","versions","diary"]'::jsonb
--       WHERE id = '<a real user id>'
--       RETURNING writer_room_tab_order;
--
--       Confirm the write lands and reads back unchanged. T2 is not
--       optional: 42-RESEARCH.md Pitfall 10 and this repo's own
--       structural-checks lesson are that four controls once shipped green
--       while enforcing nothing, because every probe asked only whether a
--       refusal happened and none confirmed the intended path still works.
