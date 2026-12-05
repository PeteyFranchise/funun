---
date: 2026-11-29
decision: D-21
status: RUN 2026-12-05 -- migration 254 applied; classification was a NO-OP (zero null rows). Step 7 follow-up (VALIDATE CONSTRAINT, drop the index) remains, and needs total_attachments > 0 measured first.
area: rights-evidence-scope
blocks: Phase 50.5 clearance activation
---

# D-21 — classifying the split-sheet attachments that name no song

## What this is

Migration 254 and the two attach surfaces close the path that *creates*
`split_sheet_attachments` rows with a null `track_id`. They do nothing about the
rows that already exist, and nothing should: **the schema cannot tell an explicit
"covers the whole release" selection from an attachment whose track was deleted.**
Both arrive as the same null. The UI currently guesses between them by fuzzy title
match (`components/split-sheets/AttachSheetPanel.tsx:152-155`), and that guess is
the defect D-21 names, not a tool to build a migration on.

So this is a hand task over an inventory, not a backfill. Run
`D-21-NULL-ATTACHMENT-INVENTORY.sql` (read-only, every statement a SELECT) and work
Query 2's rows.

## Why it blocks clearance activation

Phase 50.5 clearance resolves split-sheet evidence only through a non-null
`split_sheet_attachments.track_id` (`lib/sync-library/clearance-assessment.ts:97-115`).
A null row is `not_applicable`: the authority refuses it. Until these rows are
resolved, the songs they were meant to cover look undocumented to clearance, which is
the honest reading but not a finished state. Migration 254 may apply before this
work; clearance must not be switched on until Query 4 reads zero.

## The buckets, in the order the inventory sorts them

`suggested_bucket` is a **sort order, not an answer.** Only the first three are
decidable from the database alone.

| bucket | what the data says | resolution |
|---|---|---|
| `PROJECT_HAS_NO_TRACKS` | the release has no songs, so the row can name none | detach the row. If the release is real and the songs are coming, re-attach per song once they exist. |
| `SHEET_ALREADY_NAMES_ITS_SONG` | `split_sheets.track_id` points at a live track on this same project | the named relationship already exists or is one attach away. Attach sheet → that song, then detach the null row. |
| `SINGLE_TRACK_PROJECT` | exactly one song on the release | "the whole release" and "that song" were always the same sentence. Attach sheet → that song, then detach the null row. |
| `SHEET_NAMES_SONGS_ELSEWHERE` | this sheet already has named rows (Query 3 shows which) | check whether the null row adds a song those rows miss. Usually it does not, and detaching loses nothing. |
| `ONE_TITLE_MATCH_CONFIRM_AGAINST_PDF` | one track title matches the sheet's song name | a hint. **Open the signed document and confirm** before attaching. A title match is what the old UI guessed from. |
| `AMBIGUOUS_READ_THE_DOCUMENT` | several songs, no decisive signal | read the signed PDF. It enumerates its songs, or it does not cover them. |

## How to resolve a row, whichever bucket it lands in

Use the product, not SQL. Both paths already exist and both now require a named song:

1. **Attach the sheet to each song it actually covers.** Contract Locker → the sheet →
   Attach, or the project's Vault page → Link an existing split sheet. One row per song;
   a sheet covering three songs gets three rows.
2. **Then detach the null row.** The Detach control on either surface. Detach is a DELETE
   of the attachment row, which migration 254's CHECK does not block, and it never touches
   the sheet itself: the document stays in the Locker exactly as before.

Order matters. Attach the named rows **first**, so the songs are never momentarily
uncovered.

If a sheet genuinely covers nothing on that release, detach and stop. An unattached
executed sheet is a valid, permanent state, and the Locker already says so rather than
warning about it.

## What NOT to do

- **Do not write a migration that assigns track ids.** That is the guess, promoted to a
  record, in a product where the record decides who gets paid.
- **Do not run `VALIDATE CONSTRAINT split_sheet_attachments_names_its_song`** until
  Query 4 reads `remaining_nulls = 0` with a nonzero `total_attachments`. Validating early
  fails, and that failure is the constraint working.
- **Do not drop `idx_split_sheet_attachments_unique_project_only`** yet. It is the only
  remaining uniqueness guarantee over these rows. It goes in the same follow-up as
  `VALIDATE CONSTRAINT`.
- **Do not delete tracks to make a row go away.** Migration 254 refuses that now
  (deferred `NO ACTION`), which is the point.

## Order of operations

1. Apply migration 254 by hand. It may apply dark; it changes no live behaviour by itself
   beyond refusing a new null.
2. Run Query 5. Confirm `convalidated = false` (correct, for now) and
   `confdeltype = 'a'` on the foreign key. If `confdeltype` still reads `'n'`, 067's
   `ON DELETE SET NULL` is still installed and the migration did not do what it says.
3. Run Query 1. If `null_attachment_rows = 0`, skip to step 6.
4. Run Query 2 and Query 3. Classify and resolve each row through the product.
5. Run Query 4. Require `remaining_nulls = 0` **and** `total_attachments > 0`.
6. Activate Phase 50.5 clearance.
7. Follow-up change: `VALIDATE CONSTRAINT`, and drop
   `idx_split_sheet_attachments_unique_project_only`.

## Known residue, deliberately not in this change

- **`split_sheets.track_id` is still `ON DELETE SET NULL`** (`supabase/migrations/067:46`).
  Migration 254 changed the *attachment* foreign key, which is what D-21's work list names.
  The origin column can still be blanked by a track deletion, though only for a track no
  attachment names, since those deletions are now refused. The demotion direction is
  fail-closed (a sheet stops covering a song, rather than starting to), so it manufactures
  no evidence. Changing it needs its own decision about what the user-facing path is when a
  sheet's origin track is deleted.
- **`app/api/vault/[projectId]/tracks/[trackId]/route.ts:170-182`** treats a sheet with a
  null `split_sheets.track_id` as this track's sheet when the project has exactly one track,
  for the purpose of refreshing composer roles, PRO and IPI on already-matched parties. It
  creates no evidence, invents no party and moves no splits, and the one-track guard is the
  same reasoning as the `SINGLE_TRACK_PROJECT` bucket above. Left alone because it is
  composer sync rather than evidence scope, and because changing it would alter Phase 21
  sheet-project sync behaviour outside this decision's scope.
