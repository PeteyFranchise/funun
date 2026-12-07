-- ============================================================
-- Funūn — Writer's Room room shell
-- Migration 256: is_keeper on work_versions, its partial index, and a
--                forward repair of migration 239's provenance-guard text.
--
-- HUMAN-GATED. Do not apply from an agent. The project owner runs
-- `supabase db push` after reviewing this file.
--
-- This migration adds one shared boolean to work_versions and restates
-- (does not alter the behaviour of) migration 239's provenance guard so
-- its claim text stops describing a writable-column inventory that this
-- new column falsifies. It does not touch the Diary ledger, does not add
-- any trigger of its own, and does not change who may read a take.
-- ============================================================

-- ═══ (1) is_keeper — a shared "do not lose this" flag ═════════════════════
--
-- D-10 wants a flag any work member can use to mark a take worth keeping,
-- shared across the room because a boolean on a shared row can express only
-- one shared fact — there is no per-viewer half here the way there is for
-- `work_room_layouts` (176). D-32 settles the name: `is_keeper`, never
-- `is_favorite`. `collaborators.is_favorite` (026:45, restored defensively
-- at 148:24 after 026's ALTER failed to land in some environments) is the
-- column-shape precedent for "boolean, NOT NULL, default false, IF NOT
-- EXISTS" — but `is_favorite` names a personal preference on a
-- single-owner row. work_versions is shared across every member of the
-- room, so a star here is a shared fact, not any one person's favorite,
-- and the column must not borrow that name.
--
-- This is not readiness, not rights, not the working take. Setting or
-- clearing it changes nothing about the song's ownership, Diary evidence,
-- or recording provenance below.
--
-- Write-surface fact (state this so a reviewer does not go looking for a
-- route or a policy that does not exist): work_versions has NO table-level
-- REVOKE and NO column allowlist. 239:198-207 created
-- work_versions_update_owner_or_member with an owner-or-member condition in
-- both USING and WITH CHECK, so any work member can already UPDATE this
-- table through direct PostgREST. A new column is therefore member-writable
-- the moment it exists — exactly what D-10 asks for here.
--
-- The inverse rule matters more, because it is the dangerous half: for
-- EVERY OTHER column on this table, member-writability is NOT intended.
-- The correct protection for a future sensitive column is a trigger guard
-- in this file's own pattern (and 239's), never a column-level REVOKE —
-- 239:66-84 records that migration 230's column-level REVOKE over an
-- ambient table grant was a silent no-op, not a protection.
ALTER TABLE public.work_versions
  ADD COLUMN IF NOT EXISTS is_keeper BOOLEAN NOT NULL DEFAULT false;

-- Mirrors 163:10-12's active-take index shape. Serves D-11's Starred view
-- directly: keepers that have not been archived, newest first.
CREATE INDEX IF NOT EXISTS idx_work_versions_keeper
  ON public.work_versions (work_id, created_at DESC)
  WHERE is_keeper AND archived_at IS NULL;

COMMENT ON COLUMN public.work_versions.is_keeper IS
  'Shared "do not lose this" flag on a take (D-10), independent of which take is the current working take. Shared across every member of the room, not a per-viewer preference -- a boolean on a shared row can only express one shared fact, which is why this is not named is_favorite (D-32; collaborators.is_favorite at 026:45/148:24 is a single-owner-row precedent and does not apply here). It is not readiness, not rights, not the working take; completing nothing about it changes anything about the song''s ownership. Member-writable through PostgREST by design: work_versions carries no table-level REVOKE and no column allowlist, and 239''s work_versions_update_owner_or_member policy already admits any work member in both USING and WITH CHECK. The inverse rule: for any OTHER column on this table, member-writability is NOT intended, and the correct protection is a trigger guard following work_versions_guard_provenance() below, never a column-level REVOKE -- 239:66-84 records that a column REVOKE over an ambient table grant is a silent no-op.';

-- ═══ (2) repair of migration 239's provenance-guard claim text ════════════
--
-- public.work_versions_guard_provenance() is a BEFORE UPDATE guard created
-- at 239:209-234. Two of its strings assert a closed inventory of what the
-- application writes on this table:
--
--   * the RAISE EXCEPTION message (239:229) closes by naming label, peaks
--     and the archive toggle as what remains writable
--   * the COMMENT ON FUNCTION (239:236-237) closes by calling those same
--     three columns a closed inventory of what the application updates
--
-- is_keeper makes both statements false the moment it ships: it is a fourth
-- thing the application now writes, and it is deliberately NOT one of the
-- eight columns this guard's IF condition protects. The guard's BEHAVIOUR
-- stays exactly correct -- an unlisted column stays writable, which is what
-- is_keeper needs -- so nothing fails and nothing warns, and the next
-- reader inherits a false inventory of the writable surface from a comment
-- that still looks authoritative. That is the label-integrity-funun defect
-- shape precisely: a claim nobody re-checked, still printing.
--
-- Repaired FORWARD, in this file, not by editing migration 239's applied
-- SQL -- editing applied history is how a ledger stops describing the
-- database. Every behavioural detail of 239:209-234 is preserved exactly:
-- SECURITY INVOKER, the empty search_path, the privileged-role escape for a
-- null role or service_role, all eight IS DISTINCT FROM comparisons in the
-- same order, and the 42501 error code. The ONLY change from 239's version
-- is the closing clause of the exception message and a fresh function
-- comment that states this is an amendment and points back at 239 as the
-- origin.
CREATE OR REPLACE FUNCTION public.work_versions_guard_provenance()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_role TEXT := (SELECT auth.role());
  v_privileged BOOLEAN := v_role IS NULL OR v_role = 'service_role';
  v_changing BOOLEAN :=
       NEW.user_id          IS DISTINCT FROM OLD.user_id
    OR NEW.source           IS DISTINCT FROM OLD.source
    OR NEW.audio_path       IS DISTINCT FROM OLD.audio_path
    OR NEW.audio_ext        IS DISTINCT FROM OLD.audio_ext
    OR NEW.audio_size       IS DISTINCT FROM OLD.audio_size
    OR NEW.duration_seconds IS DISTINCT FROM OLD.duration_seconds
    OR NEW.performers       IS DISTINCT FROM OLD.performers
    OR NEW.work_id          IS DISTINCT FROM OLD.work_id;
BEGIN
  IF v_changing AND NOT v_privileged THEN
    RAISE EXCEPTION 'work_versions recording provenance (user_id, source, audio_path, audio_ext, audio_size, duration_seconds, performers, work_id) is fixed at creation and cannot be rewritten by a client; this guard does not enumerate every other writable column on this table -- see migration 256 for the current writable-surface note'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

COMMENT ON FUNCTION public.work_versions_guard_provenance() IS
  'BEFORE UPDATE guard on public.work_versions (migration 239, amended by migration 256). This table is the human-take registry the AI-disclosure "when in doubt" rule depends on to prove a take predates a tool, so its provenance must be fixed at creation. Rejects any client change to user_id, source, audio_path, audio_ext, audio_size, duration_seconds, performers or work_id. 239''s original comment named label, peaks and archived_at/archived_by as a closed, exhaustive list of what the application writes on this table -- migration 256 added a fourth writable column (is_keeper), so that closed-list claim is no longer accurate and is removed here rather than left to print a false claim. This guard''s job is narrower than a full writable-column inventory: it protects exactly the eight columns named above and says nothing about what else is writable. See migration 256 for the current writable-surface note on this table.';

REVOKE EXECUTE ON FUNCTION public.work_versions_guard_provenance() FROM PUBLIC, anon, authenticated;

NOTIFY pgrst, 'reload schema';

-- ─── OWNER-RUN BEHAVIORAL VERIFICATION ────────────────────────────────────
--
-- Ask whether the privilege or the claim is GONE, not whether the statement
-- ran. Migrations 227 and 230 are the two recorded cases where "the code
-- ran" and "the answer is right" came apart.
--
-- Inside a rolled-back transaction, as an authenticated work member on a
-- take in their own room:
--
--   K1  MUST SUCCEED -- UPDATE work_versions SET is_keeper = true WHERE
--       id = <a take in a room this member belongs to>; confirm the row
--       reflects the new value.
--
--   K2  MUST FAIL 42501 -- on the SAME row, UPDATE work_versions
--       SET audio_path = 'tampered' WHERE id = <that take>; confirm the
--       guard still rejects a change to any of the eight provenance
--       columns, unaffected by K1 having just succeeded in the same
--       session.
--
--   K3  claim check, not a privilege check -- read the live comment back
--       out of the catalogue:
--
--         SELECT obj_description('public.work_versions_guard_provenance()'::regprocedure)
--
--       Confirm the text returned does NOT contain the superseded closed-
--       list claim naming label/peaks/the archive toggle as the only
--       writable columns, and DOES reference migration 256 and is_keeper.
