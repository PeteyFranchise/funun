# Codex prompt — 50.5B second round, STATIC ONLY (the execution bar cannot be met)

**Sent:** 2026-11-28 · **Branch:** `feat/50.5B-crate-song-expand` · **Commit:** `2fb2ee25`
**Previous:** `CODEX-RESPONSE-261128-migrations-251-253` (NO-GO, seven MEDIUM) and
`CODEX-RESPONSE-261128-backfill-topology-and-exposure` (both decisions, option 1)
**Worktree:** `/private/tmp/funun-505b`

---

Review only: no apply, no push, no deployment, no `supabase db push`, no external state change.

## Read this first: the bar you set cannot be met here

Your second-round bar required **actual scratch execution under the deployment role**, privilege
probes, and concurrency tests. **Neither machine has psql, PostgreSQL, Docker or Podman**, and the
owner has not provisioned a scratch database. So this round is explicitly **static only**, and
whatever it concludes, *"the SQL has never executed"* remains true and must stay in the verdict.

**Do not soften that.** If your answer is "no further static finding, and still NO-GO until it
runs", say exactly that — it is the most useful thing you can return, and the owner needs the
distinction between *"we found nothing else by reading"* and *"this is safe to apply"*.

## What changed since the seven-MEDIUM review

| finding | fix |
|---|---|
| **M1** | each writer migration takes `GRANT funun_crate_evidence TO CURRENT_USER` and releases it before `COMMIT`; 248 grants the `NOINHERIT` role column-level `SELECT` on `sync_listings`, `tracks`, `user_profiles` |
| **M2** | per-attempt destination paths with `upsert: false`, **and** `crate_enqueue_capture_orphan` refuses any path a `crate_song_artifacts` row references |
| **M3** | capture locks the listing `FOR UPDATE` first, selects the **current** review itself (no `p_quality_review_id` argument), requires `pending_admit`, and idempotency is **exact replay** — an existing capture with different bytes raises `unique_violation` instead of returning |
| **M4** | both capture functions derive track, project, payee, title and artist from the locked listing; the caller sends only the digest and the acting staff id; the overclaiming comments are corrected |
| **M5** | enqueue result propagated, object deleted when the record cannot be written, staff-audit line when both fail; a reused orphan path fully resets except `lease_generation`, which only increases |
| **M7** | the database refuses a backfill whose operator is the artist; the script requires `CRATE_BACKFILL_OPERATOR_ID` with `--apply` |
| **L1** | the retired 250 chronology corrected |

**Owner decisions, both your recommendation:**

- **`crate_backfill_attestations` is a separate append-only relation.** `crate_quality_reviews` is
  back to `reviewer_id NOT NULL`, verdicts `passed`/`failed`, no `provenance`, no `unreviewed`. A
  `review_playback` artifact carries **exactly one** of `quality_review_id` or
  `backfill_attestation_id`, by XOR CHECK.
- **Backfilled songs stay `draft` and reach no buyer.** New **migration 254**
  (`crate_review_captured_artifact`) is the promotion path and encodes your warning: the caller
  hashes the **crate-audio copy**, the function refuses unless it still equals the artifact's
  recorded `sha256`, and it never reads `tracks.audio_file_url` — asserted against code, not
  comments. Promotion is append-only: the attestation survives, the review is a new row, and the
  reviewed artifact is a new version superseding the attested one through the lineage chain.

## Attack these specifically

1. **Did any fix break something that worked?** 248 gained a table (20 now, 13 append-only), lost
   `provenance`, and changed the artifact basis to an XOR. 252 and 253 changed signatures. Is every
   `ALTER`/`REVOKE`/`GRANT`/`COMMENT` signature still matched, is every new table owned, revoked,
   RLS-enabled and (where evidence) truncate-guarded, and does the XOR permit every legitimate row
   it must — including non-`review_playback` artifacts?
2. **The promotion path (254) is new and unreviewed.** It writes a review, a successor artifact and
   a pointer update in one transaction, and it UPDATEs `crate_song_current_artifacts`, which is one
   of the deliberately mutable tables. Is the lineage arithmetic right (`chain_version + 1`,
   `supersedes_version = chain_version`)? Can two concurrent promotions of one song both commit? Can
   a promotion run against a song whose current artifact is already reviewed, or whose object
   changed?
3. **M3's exact-replay idempotency.** A retry now raises `unique_violation` when bytes differ. Is
   that the right failure, and does the caller handle it distinguishably from a genuine conflict?
4. **M2's orphan guard.** It refuses paths referenced by `crate_song_artifacts`. Is there a window
   where a path is uploaded, enqueued, and only then referenced — so the guard passes and the sweep
   still deletes a live object?
5. **Whether the XOR actually closes the approval hole.** The point of the separate relation is that
   a 50.5C approval writer requiring a passed quality review cannot reach an attestation. **Is that
   true structurally**, or can a future writer still join its way to a false approval?
6. **Identifiers again**, including the new ones: `crate_backfill_attestations`,
   `backfill_attestation_id`, `chain_version`, `supersedes_version`,
   `crate_review_captured_artifact`.

## Verified here

All five migrations parse under Postgres's own grammar via `libpg-query` (248: 198 statements; 251:
10; 252: 15; 253: 10; 254: 10). Every in-migration composite FK target has a matching UNIQUE/PK.
`typecheck:strict`, `lint` at zero warnings, **701 suites / 9029 tests**. Mutations across the slice
all caught, including one that narrowed the darkness test's search space.

Three of my own new assertions initially failed by matching **comments instead of code** — the words
`provenance` and `audio_file_url` survive in prose explaining why they are absent from the schema.
Those assertions now strip comment lines. Worth knowing, because it is the kind of thing that makes
a green test meaningless.

## How to answer

One fenced code block. Lead with the verdict and keep the execution caveat in it. Then any new
findings by severity with the constructible scenario. Criterion 7: if something structural appears,
classify it as cut-the-slice, owner-decision, or fix-during-execution rather than opening another
revision cycle.
