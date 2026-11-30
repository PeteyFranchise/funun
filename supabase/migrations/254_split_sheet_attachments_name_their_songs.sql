-- 254_split_sheet_attachments_name_their_songs.sql
--
-- RENUMBERED 254 (was drafted as 255). This branch landed first against
-- origin/main (ceiling 253 at merge time), and 50.5C2-DECOMPOSITION.md had
-- reserved 254 for C2a and 255 for C2b — reservations the doc itself says
-- are never binding ahead of merge time. C2a/C2b/C2c shift to 255/256/257
-- accordingly; see that doc's note at the same table.
--
-- OWNER DECISION D-21 (2026-11-29) — "a split sheet names its songs".
-- .planning/deliberations/2026-11-29-split-sheets-name-their-songs.md
--
-- HUMAN-GATED. Never `supabase db push` from an agent session.
-- DEPENDS ON 067, which created split_sheet_attachments and both of the
-- constraints this migration replaces.
--
-- THE DECISION. A split sheet must resolve to one or more SPECIFICALLY NAMED
-- songs. Sharing a release project never makes a sheet evidence for every song
-- in it; a genuine multi-song agreement enumerates the songs it covers. A null
-- split_sheet_attachments.track_id is NOT shorthand for "the whole project".
-- This supersedes 067:26-30, which called a project-level sheet "a genuine,
-- explicitly-marked exception", and 17-DUAL-ENTRY-DESIGN.md:56, which called it
-- "the exception ..., not the default".
--
-- One signed artifact MAY still name several songs — the same composition
-- released as a single and again on an album is the ordinary case, and the join
-- table already handles it with one row per song. What is retired is the
-- inference from project membership, not multi-song coverage.
--
-- WHY THIS WAS URGENT RATHER THAN TIDY. The exception was not residue, it was
-- the DEFAULT: both attach surfaces initialised to "this covers the whole
-- release" (AttachSheetPanel.tsx:50, LinkSplitSheet.tsx:59), so an artist who
-- did not choose got the shape this decision retires. One column was then read
-- three incompatible ways — lib/contracts/locker-attention.ts as covering EVERY
-- track in the project, 068:99-109 as documenting NO individual song, and
-- lib/sync-library/clearance-assessment.ts as not applicable. D-21 makes the
-- last two correct. Phase 50.5 clearance cannot be activated until the live
-- null-creation path is closed, because the default path keeps manufacturing
-- records the clearance authority will refuse.
--
-- WHAT THIS MIGRATION DELIBERATELY DOES NOT DO. It does not touch the null rows
-- that already exist, and no migration should. The schema cannot distinguish an
-- explicit whole-release selection from an attachment whose track was deleted —
-- the UI guesses between them by fuzzy title match
-- (AttachSheetPanel.tsx:152-155) — so a backfill could only turn that guess
-- into a record. Classification is a hand task over the inventory in
-- .planning/quick/261129-d21-split-sheet-null-attachments/.

BEGIN;

-- ─── (a) The database refuses a NEW unnamed song ─────────────────────────
-- NOT VALID is the mechanism here, not a shortcut around one. A NOT VALID
-- CHECK IS enforced against every subsequent INSERT and UPDATE; what it skips
-- is the one-time scan of rows that already exist. A plain CHECK would abort
-- this migration on the first legacy null, and the only way to make it apply
-- would be to invent a track_id for rows whose song nobody knows.
--
-- Enforcement reaches every role, service_role included: a CHECK is not a
-- privilege and cannot be bypassed by the service key the attach route writes
-- with. That is the difference between this and 067's REVOKE, which only ever
-- governed who may write the table at all.
--
-- The UPDATE half is deliberate. A legacy null row cannot be edited in place
-- without naming its song, but it can still be DELETEd — CHECK constraints do
-- not apply to deletes — which is what the existing detach route does and what
-- the classification plan needs. There is no UPDATE path on this table
-- anywhere in the application (attach inserts, detach deletes, migrations 068
-- and 070 only read it), so this costs no live behaviour.
--
-- Do NOT "finish the job" with VALIDATE CONSTRAINT until every legacy null row
-- has been classified and resolved. Validating early fails, and that failure is
-- the correct answer rather than a defect in the constraint.
ALTER TABLE public.split_sheet_attachments
  DROP CONSTRAINT IF EXISTS split_sheet_attachments_names_its_song;

ALTER TABLE public.split_sheet_attachments
  ADD CONSTRAINT split_sheet_attachments_names_its_song
  CHECK (track_id IS NOT NULL) NOT VALID;

-- ─── (b) A deleted track no longer silently demotes the agreement ────────
-- 067:85-92 chose ON DELETE SET NULL, and the rationale at 067:65-83 is still
-- right: "deleting a track must never delete the legal record of who wrote it."
-- What was wrong was the ACTION, not the goal. SET NULL collapsed two different
-- facts into one indistinguishable shape — *the artist chose whole release* and
-- *the artist chose one song which was later deleted* — with no former track
-- id, no timestamp and no reason. For a document that decides who gets paid,
-- that is a guess in the shape of a record.
--
-- The replacement refuses the delete instead of rewriting the evidence, which
-- preserves 067's intent exactly: the agreement stays in the Contract Locker
-- untouched. The user-facing path is to detach first (POST
-- /api/split-sheets/[id]/detach, a DELETE of the attachment row, which neither
-- constraint in this migration affects) and then delete the track. Because the
-- row is never silently changed, no immutable former_track_id column is needed
-- — that fallback only applies if deletion has to stay possible, and here it
-- does not.
--
-- NO ACTION DEFERRABLE INITIALLY DEFERRED, **NOT RESTRICT**. This is the one
-- line in the migration a future reader is most likely to "simplify" and break,
-- so: RESTRICT is not deferrable. It raises the moment its trigger fires, even
-- when the referencing row is being deleted by another cascade in the SAME
-- statement. `DELETE FROM vault_projects` is exactly that statement —
-- tracks.project_id is ON DELETE CASCADE (001:117) and
-- split_sheet_attachments.vault_project_id is ON DELETE CASCADE (067:88), so
-- deleting a project removes both the tracks and the attachments naming them.
-- Under RESTRICT, whether that succeeds would depend on the order two RI
-- triggers happen to fire, which is not a property to stake project deletion
-- on. Deferring the check to COMMIT removes the ordering question entirely: by
-- then the attachment rows are already gone, so project deletion still works,
-- while a bare track delete still has a live attachment naming it and is
-- refused.
DO $$
DECLARE
  fk_name TEXT;
BEGIN
  SELECT c.conname INTO fk_name
  FROM pg_constraint c
  JOIN pg_attribute a
    ON a.attrelid = c.conrelid
   AND a.attnum = ANY (c.conkey)
  WHERE c.conrelid   = 'public.split_sheet_attachments'::regclass
    AND c.contype    = 'f'
    AND c.confrelid  = 'public.tracks'::regclass
    AND a.attname    = 'track_id'
    AND array_length(c.conkey, 1) = 1;

  -- Fail loud rather than skip. A silently-absent foreign key would leave
  -- ON DELETE SET NULL in place while this migration reported success, which
  -- is the exact failure mode of a structural check that passes without
  -- exercising what it claims to cover.
  IF fk_name IS NULL THEN
    RAISE EXCEPTION
      'D-21/254: found no single-column foreign key on split_sheet_attachments.track_id referencing tracks. Refusing to proceed: skipping would leave 067''s ON DELETE SET NULL in force.';
  END IF;

  EXECUTE format('ALTER TABLE public.split_sheet_attachments DROP CONSTRAINT %I', fk_name);
END $$;

ALTER TABLE public.split_sheet_attachments
  ADD CONSTRAINT split_sheet_attachments_track_id_fkey
  FOREIGN KEY (track_id) REFERENCES public.tracks (id)
  ON DELETE NO ACTION
  DEFERRABLE INITIALLY DEFERRED;

-- ─── (c) Say it in the database, where the next reader will be ───────────
-- Three modules disagreed about this column for as long as it existed, and the
-- doctrine lived only in migration prose and a planning document. A COMMENT is
-- the one place a reader inspecting the live schema cannot miss it.
COMMENT ON CONSTRAINT split_sheet_attachments_names_its_song
  ON public.split_sheet_attachments IS
  'D-21 (2026-11-29): a split sheet must resolve to one or more specifically named songs, so every NEW attachment names a track. NOT VALID on purpose: enforced for every insert and update, with existing null rows deliberately unvalidated because the schema cannot tell an explicit whole-release choice from an attachment whose track was deleted. Do not run VALIDATE CONSTRAINT until those rows are classified by hand.';

COMMENT ON CONSTRAINT split_sheet_attachments_track_id_fkey
  ON public.split_sheet_attachments IS
  'Deferred NO ACTION, replacing 067''s ON DELETE SET NULL (D-21). Deleting a track is refused while an attachment names it, rather than blanking the reference and leaving an agreement that documents no song. Detach first, then delete. Deferred rather than RESTRICT so that deleting a vault_project, which cascades away its tracks AND its attachments in one statement, still works regardless of referential-integrity trigger order.';

COMMENT ON COLUMN public.split_sheet_attachments.track_id IS
  'The specifically named song this split sheet covers. Never null for a row created after D-21 (2026-11-29). A null is a legacy row from the retired "covers the whole release" default and is evidence about NO song: migration 068''s coverage SQL, lib/sync-library/clearance-assessment.ts and lib/contracts/locker-attention.ts all read it that way. One sheet covering several songs gets one row per song.';

-- ─── (d) 067's null-permitting unique index stays, for now ───────────────
-- 067:109-112 created idx_split_sheet_attachments_unique_project_only, a
-- partial unique index WHERE track_id IS NULL, and its existence reads as
-- "nulls are a supported shape". After (a) they are not, for anything new. It
-- is deliberately NOT dropped here: it is the only thing still keeping the
-- legacy null rows unique per (sheet, project) while they await
-- classification, so dropping it would trade a real guarantee over real rows
-- for tidiness. Drop it in the follow-up that resolves the last null row, in
-- the same change that runs VALIDATE CONSTRAINT.

COMMIT;

NOTIFY pgrst, 'reload schema';
