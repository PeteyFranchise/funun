# Codex prompt — adversarial review of migrations 251, 252 and 253 (Phase 50.5B)

**Sent:** 2026-11-28 · **Branch:** `feat/50.5B-crate-song-expand` · **Commit:** `acc181a1`
**Under review:** the three narrow writers and the application code that calls them
**Local worktree:** `/private/tmp/funun-505b`

---

Adversarial review of UNAPPLIED migrations and their callers. Review only: no apply, no push, no
deployment, no `supabase db push`, no external state change.

## What these are

Your remediation check surfaced the writer-migration question; the owner took your recommendation on
2026-11-27 — **additional expand migrations are allowed, the contract migration is numbered last**.
These are the first three writers under that rule.

| file | what it adds |
|---|---|
| `251_crate_quality_review_writer.sql` | `crate_record_quality_review(...)` — the only write path into `crate_quality_reviews` |
| `252_crate_capture_writer.sql` | `crate_capture_admitted_song(...)` — compares the caller's digest against the review and refuses on mismatch; plus `crate_enqueue_capture_orphan(...)` |
| `253_crate_backfill_writer.sql` | `crate_backfill_capture_song(...)` — captures songs admitted before byte-tied review existed |

Callers: `lib/sync-library/crate-byte-tied-review.ts`, `lib/sync-library/crate-capture.ts`,
`lib/sync-library/crate-identity-equivalence.ts`, the two staff routes under
`app/api/sync-library/admin/[listingId]/`, and two scripts.

## 248 CHANGED SINCE YOUR LAST REVIEW — re-read it

It is still unapplied, so B4's honesty problem was fixed in place rather than bolted on:

- `crate_quality_reviews.provenance` (`reviewed` | `backfilled`), NOT NULL, default `reviewed`
- `reviewer_id` is now **nullable**, tied by `CHECK ((provenance = 'reviewed') = (reviewer_id IS NOT NULL))`
- `verdict` gains `unreviewed`, tied by `CHECK ((verdict = 'unreviewed') = (provenance = 'backfilled'))`
- plus your round-two fixes: `REVOKE ALL` then `GRANT SELECT`, `REVOKE CREATE ON SCHEMA public`,
  role hardening, the membership assertion, ownership last, `UNIQUE (artifact_id, chain_version)`,
  and the owner's linear-lineage decision on `crate_song_artifacts`

**Why provenance exists:** songs already admitted have no byte-tied review. Capturing them through
the normal path would require inventing a `reviewed` row naming the original staff member, asserting
they approved bytes they never heard — the forgery the table exists to prevent. **Attack this
design, not just its implementation.** Is a separate row kind the right answer, or does it create a
second-class record that later slices will mishandle?

## Attack these specifically

1. **The digest comparison is the whole slice.** `crate_capture_admitted_song` refuses when the
   caller's sha256 differs from `crate_quality_reviews.sha256`. **Can a capture still commit bytes a
   human never approved?** Consider: a second review row arriving between the caller's read and the
   RPC; the caller passing a digest of different bytes than it uploaded; a `failed` or `backfilled`
   review; a review belonging to another listing.
2. **`SECURITY DEFINER` hygiene.** All five functions run as `funun_crate_evidence` with
   `SET search_path = public, pg_temp`. Is that the right search_path, are the `REVOKE`/`GRANT`
   pairs complete, and can any argument make one of them do something its caller should not be able
   to do? Note they are granted to `service_role`, which is reachable from application code.
3. **Idempotency under concurrency.** Both capture functions read `crate_songs` by
   `source_listing_id` and return early if found. **Two concurrent admissions of the same listing:**
   does the UNIQUE constraint turn the race into a clean loser, or an unhandled exception that loses
   the uploaded copy? Should these take a lock first, per §4.4b's global order?
4. **The saga's ordering.** `lib/sync-library/crate-capture.ts` copies, reads the copy back, hashes
   the copy, then commits; the admit route runs it BEFORE the status flip so a failure refuses the
   admission. **Is there a sequence that leaves an admitted song with no artifact**, which is the
   outcome §4.10 says must never happen?
5. **Backfill scope.** `crate_backfill_capture_song` requires `status = 'admitted'`. Can it still
   fabricate a catalogue entry — for a withdrawn-then-readmitted listing, or one whose track has
   since changed?
6. **The orphan path.** A failed capture enqueues the copied object. Are there failure paths that
   leave a file with no queue row, and does `crate_enqueue_capture_orphan`'s `ON CONFLICT` handling
   of a previously `deleted` row do the right thing?
7. **Identifiers.** I have asserted non-existent ones four times in this project; typecheck caught
   the latest (`project.primary_artist`). **Check every column and function these migrations and
   callers reference against the real schema**, including `user_profiles.artist_name`,
   `tracks.audio_file_url`, and the `crate_quality_reviews` column list in 251 and 253.

## What is verified, and what is not

Verified: all four migrations parse under Postgres's own grammar via `libpg-query`; every
in-migration composite FK target has a matching UNIQUE/PK; `typecheck:strict`, `lint`, and **701
suites / 9008 tests**; 16 mutations across the slice, all caught, including narrowing the darkness
test's search space.

**Not verified, by anyone: none of 248, 251, 252 or 253 has ever executed.** No psql, PostgreSQL,
Docker or Podman here, and per your last review, none on your side either. If you can run them
against a scratch database, that outranks every static check in this prompt — especially the
ownership transfer and the `REVOKE`s, which are asserted rather than demonstrated.

## How to answer

One fenced code block, plain text. Lead with a verdict for the SET: **GO** or **NO-GO** to apply 248
through 253. Then findings by severity with file, line, the constructible scenario and the minimal
fix. Criterion 7 applies: this is round one for 251-253, so a second round verifies; anything
structural beyond that should be classified as cut-the-slice, owner-decision, or fix-during-execution
rather than becoming another revision.
