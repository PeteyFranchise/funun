-- ============================================================
-- D-21 — inventory of the split_sheet_attachments rows that name no song
--
-- OWNER-RUN, READ-ONLY. Every statement here is a SELECT. Nothing in this
-- file writes, and nothing in it should be turned into a backfill: the
-- schema cannot distinguish an explicit "covers the whole release" choice
-- from an attachment whose track was deleted, so a migration could only
-- turn a guess into a record. See
-- .planning/deliberations/2026-11-29-split-sheets-name-their-songs.md and
-- the classification plan next to this file.
--
-- Run it against production as the owner, in the SQL editor. Query 1 says
-- how big the problem is. Query 2 is the per-row dossier to classify from.
-- Query 3 shows what else each affected sheet already names. Query 4 is
-- the gate to re-run after classification, before VALIDATE CONSTRAINT.
-- ============================================================


-- ─── Query 1. Scale ─────────────────────────────────────────────────────
-- Run this first. If null_attachment_rows is 0, the live path is already
-- the only thing that needed closing and classification is a no-op.
SELECT
  COUNT(*)                                        AS null_attachment_rows,
  COUNT(DISTINCT sa.split_sheet_id)               AS sheets_affected,
  COUNT(DISTINCT sa.vault_project_id)             AS projects_affected,
  COUNT(DISTINCT vp.user_id)                      AS artists_affected,
  COUNT(*) FILTER (WHERE ss.status = 'executed')  AS rows_on_executed_sheets,
  MIN(sa.attached_at)                             AS earliest_attached_at,
  MAX(sa.attached_at)                             AS latest_attached_at
FROM public.split_sheet_attachments sa
JOIN public.split_sheets  ss ON ss.id = sa.split_sheet_id
JOIN public.vault_projects vp ON vp.id = sa.vault_project_id
WHERE sa.track_id IS NULL;


-- ─── Query 2. The per-row dossier ───────────────────────────────────────
-- One row per unnamed attachment, with every signal the database actually
-- holds, plus a SUGGESTED bucket.
--
-- READ `suggested_bucket` AS A SORT ORDER, NOT AS AN ANSWER. It is derived
-- from the same kind of fuzzy title matching the UI already does
-- (AttachSheetPanel.tsx:152-155), and the decision record names that guess
-- as the defect. For anything that is not SINGLE_TRACK_PROJECT or
-- PROJECT_HAS_NO_TRACKS, the deciding evidence is the signed document
-- itself, not this column.
WITH null_rows AS (
  SELECT
    sa.id              AS attachment_id,
    sa.split_sheet_id,
    sa.vault_project_id,
    sa.attached_at,
    sa.attached_by,
    ss.song_name       AS sheet_song_name,
    ss.status          AS sheet_status,
    ss.source          AS sheet_source,
    ss.track_id        AS sheet_own_track_id,
    ss.vault_project_id AS sheet_origin_project_id,
    vp.title           AS project_title,
    vp.type            AS project_type,
    vp.user_id         AS artist_user_id
  FROM public.split_sheet_attachments sa
  JOIN public.split_sheets   ss ON ss.id = sa.split_sheet_id
  JOIN public.vault_projects vp ON vp.id = sa.vault_project_id
  WHERE sa.track_id IS NULL
),
-- Normalised title comparison, matching how a human reads two titles as
-- "the same song": case and punctuation folded away.
project_tracks AS (
  SELECT
    n.attachment_id,
    t.id    AS track_id,
    t.title AS track_title,
    lower(regexp_replace(COALESCE(t.title, ''), '[^a-zA-Z0-9]+', '', 'g')) AS norm_track_title,
    lower(regexp_replace(COALESCE(n.sheet_song_name, ''), '[^a-zA-Z0-9]+', '', 'g')) AS norm_sheet_title
  FROM null_rows n
  JOIN public.tracks t ON t.project_id = n.vault_project_id
),
signals AS (
  SELECT
    n.attachment_id,
    (SELECT COUNT(*) FROM project_tracks pt WHERE pt.attachment_id = n.attachment_id)
      AS tracks_in_project,
    (SELECT COUNT(*) FROM project_tracks pt
      WHERE pt.attachment_id = n.attachment_id
        AND pt.norm_track_title = pt.norm_sheet_title AND pt.norm_sheet_title <> '')
      AS exact_title_matches,
    (SELECT string_agg(pt.track_title, ' | ' ORDER BY pt.track_title)
       FROM project_tracks pt WHERE pt.attachment_id = n.attachment_id)
      AS project_track_titles,
    (SELECT string_agg(pt.track_id::text, ' | ' ORDER BY pt.track_title)
       FROM project_tracks pt
      WHERE pt.attachment_id = n.attachment_id
        AND pt.norm_track_title = pt.norm_sheet_title AND pt.norm_sheet_title <> '')
      AS exact_match_track_ids,
    -- Does the SHEET still name a song, even though this attachment does
    -- not, and is that song on THIS project? split_sheets.track_id is also
    -- ON DELETE SET NULL, so a non-null value means the track still exists.
    EXISTS (
      SELECT 1 FROM public.tracks t
      WHERE t.id = n.sheet_own_track_id AND t.project_id = n.vault_project_id
    ) AS sheet_own_track_is_on_this_project,
    -- Does this sheet ALREADY name songs through other attachment rows? If
    -- so, this null row may simply be a duplicate of a resolved
    -- relationship, and detaching it loses nothing.
    (SELECT COUNT(*) FROM public.split_sheet_attachments other
      WHERE other.split_sheet_id = n.split_sheet_id AND other.track_id IS NOT NULL)
      AS other_named_attachments_for_this_sheet
  FROM null_rows n
)
SELECT
  n.attachment_id,
  n.artist_user_id,
  n.project_title,
  n.project_type,
  n.sheet_song_name,
  n.sheet_status,
  n.sheet_source,
  n.attached_at,
  s.tracks_in_project,
  s.project_track_titles,
  s.exact_title_matches,
  s.exact_match_track_ids,
  s.sheet_own_track_is_on_this_project,
  n.sheet_own_track_id,
  s.other_named_attachments_for_this_sheet,
  CASE
    -- Nothing on the release to name. Resolve by detaching, or by adding the
    -- song and attaching to it.
    WHEN s.tracks_in_project = 0 THEN 'PROJECT_HAS_NO_TRACKS'
    -- The sheet itself still names a song on this very project. The
    -- attachment is the stale half of an already-answered question.
    WHEN s.sheet_own_track_is_on_this_project THEN 'SHEET_ALREADY_NAMES_ITS_SONG'
    -- One song on the release, so "the whole release" and "that song" were
    -- always the same statement. Unambiguous.
    WHEN s.tracks_in_project = 1 THEN 'SINGLE_TRACK_PROJECT'
    -- The sheet already names songs elsewhere; check whether this row adds
    -- anything before deciding.
    WHEN s.other_named_attachments_for_this_sheet > 0 THEN 'SHEET_NAMES_SONGS_ELSEWHERE'
    -- Exactly one title matches the sheet's song name. A strong hint and
    -- nothing more: confirm against the document.
    WHEN s.exact_title_matches = 1 THEN 'ONE_TITLE_MATCH_CONFIRM_AGAINST_PDF'
    -- Multiple songs, no decisive signal. Read the signed document.
    ELSE 'AMBIGUOUS_READ_THE_DOCUMENT'
  END AS suggested_bucket
FROM null_rows n
JOIN signals s ON s.attachment_id = n.attachment_id
ORDER BY
  -- Executed sheets first: those are the ones that decide who gets paid.
  (n.sheet_status = 'executed') DESC,
  n.artist_user_id,
  n.attached_at;


-- ─── Query 3. What each affected sheet already names ────────────────────
-- Context for the SHEET_NAMES_SONGS_ELSEWHERE and single-and-album cases: a
-- sheet legitimately covering several songs should have one named row per
-- song, and this shows which it has.
SELECT
  ss.id          AS split_sheet_id,
  ss.song_name,
  ss.status,
  sa.id          AS attachment_id,
  vp.title       AS project_title,
  t.title        AS named_track_title,
  sa.track_id,
  sa.attached_at
FROM public.split_sheets ss
JOIN public.split_sheet_attachments sa ON sa.split_sheet_id = ss.id
JOIN public.vault_projects vp ON vp.id = sa.vault_project_id
LEFT JOIN public.tracks t ON t.id = sa.track_id
WHERE ss.id IN (
  SELECT split_sheet_id FROM public.split_sheet_attachments WHERE track_id IS NULL
)
ORDER BY ss.id, (sa.track_id IS NULL) DESC, sa.attached_at;


-- ─── Query 4. The gate, with a positive control ─────────────────────────
-- Re-run after classification. remaining_nulls must be 0 before anyone runs
--
--   ALTER TABLE public.split_sheet_attachments
--     VALIDATE CONSTRAINT split_sheet_attachments_names_its_song;
--
-- total_attachments is the positive control, and it is not decoration. A
-- query that counts zero because it is pointed at the wrong table, the
-- wrong schema, or an empty result set looks exactly like success. A
-- nonzero total_attachments alongside a zero remaining_nulls is the only
-- combination that means what it says.
SELECT
  COUNT(*)                                        AS total_attachments,
  COUNT(*) FILTER (WHERE track_id IS NULL)        AS remaining_nulls,
  COUNT(*) FILTER (WHERE track_id IS NOT NULL)    AS named_attachments
FROM public.split_sheet_attachments;


-- ─── Query 5. Confirm the two migration-255 constraints are actually live ─
-- Names, actions and validation state, read from the catalog rather than
-- inferred from the fact that the migration ran without error.
--   split_sheet_attachments_names_its_song : contype 'c', convalidated FALSE
--     (false is CORRECT until query 4 reads zero)
--   split_sheet_attachments_track_id_fkey  : contype 'f', confdeltype 'a'
--     ('a' = NO ACTION; 'n' would mean SET NULL is still installed, 'r'
--      RESTRICT), condeferrable TRUE, condeferred TRUE
SELECT
  c.conname,
  c.contype,
  c.convalidated,
  c.condeferrable,
  c.condeferred,
  c.confdeltype,
  pg_get_constraintdef(c.oid) AS definition
FROM pg_constraint c
WHERE c.conrelid = 'public.split_sheet_attachments'::regclass
ORDER BY c.contype, c.conname;
