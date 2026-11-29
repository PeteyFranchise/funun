# Codex prompt — adversarial review of migration 248 (Phase 50.5B)

**Sent:** 2026-11-25 · **Branch:** `feat/50.5B-crate-song-expand` · **Commit:** `21631235`
**File under review:** `supabase/migrations/248_crate_song_expand.sql` (806 lines, 19 tables)
**Local worktree, if you prefer it to a fetch:** `/private/tmp/funun-505b`

---

Adversarial review of an UNAPPLIED PostgreSQL migration. Treat this as a review handoff: it
authorizes no implementation, no migration, no apply, no push, no deployment, no external state
change. The owner applies migrations by hand; nothing here may run `supabase db push`.

## What it is

Migration 248 is the single EXPAND migration for Phase 50.5 slices B through E. It gives The Crate
its own record instead of dereferencing the artist's live Sound Vault rows at read time. Today
`sync_listings` (`096_sync_library.sql:29-52`) stores a status and eight timestamps and no song
content, and it cascades from both `vault_projects` and `tracks`, so deleting a vault folder takes
the listing with it.

This umbrella has exactly two migrations: **248 expand** and **250 contract**. 243 is abandoned.
244 to 247 are applied in production as of 2026-11-25, verified by `supabase migration list --linked`
(242 rows, all applied, none authored-but-pending). 249 belongs to a different slice (`50-07-PLAN.md`,
S5d) and is **not** part of this phase — an earlier version of my own decomposition said it was, and
that was wrong.

The schema contract it implements is `50.5-01-PLAN.md` §4.1 to §4.13.

## What I verified, so you do not repeat it

- Parses with Postgres's own grammar via `libpg-query`: **106 top-level statements**.
- An AST walk confirms **every in-migration composite FK target has a matching UNIQUE or PK**. This
  is the error class that produces *"there is no unique constraint matching given keys"* on apply.
- External targets checked by hand on `main`: `tracks.project_id` exists and is NOT NULL,
  `vault_documents.id`, `license_requests.id` (UUID PK), and `uuid_generate_v4` already used by 096.
- `typecheck:strict`, `lint` at zero warnings, full suite 696 suites / 8945 tests.
- The bucket MIME test is mutation-verified: adding `audio/aiff`, removing `audio/flac`, or doubling
  the size limit each fail it.

## What I could NOT verify, and will not claim

**There is no Postgres and no Docker on this machine. The SQL has never executed.** Syntax and FK
target structure are checked; semantic correctness against real data and real role grants is not.
If you have a way to execute it against a scratch database, that is worth more than everything above.

## Attack these specifically

1. **MATCH SIMPLE.** Every identity column in a composite FK is declared NOT NULL and no FK in the
   identity chain uses `ON DELETE SET NULL`. An earlier revision claimed cross-song attachment was
   "unrepresentable" with only `approval_id` NOT NULL, which was false, because MATCH SIMPLE skips a
   composite FK entirely when any column is NULL. **Find a row that still attaches one song's
   artifact, approval, manifest or assessment to another song's request.** Construct the INSERT.
2. **Append-only.** `crate_append_only()` raises unconditionally — no GUC, no role test — because a
   `service_role` exemption would exempt the privileged application itself, and migration 233 shipped
   a `SECURITY DEFINER` guard whose GUC comparison evaluated NULL and never fired. **Find a write
   path that still mutates an evidence row**, including via a cascade, a rule, or a table I forgot to
   trigger. Twelve tables carry the trigger; nineteen exist. Is every table that should be
   append-only actually covered, and is any covered that must be mutable?
3. **Supersession chains.** `crate_artifact_approvals` and `crate_delivery_manifests` each carry
   `UNIQUE (supersedes_*)` for a linear head plus a same-parent composite FK. **Can the chain still
   fork, cycle, or orphan its head?** Note `CHECK (x <> id)` blocks only self-reference.
4. **Assessment ancestry.** `(previous_assessment_id, crate_song_id, previous_version)` →
   `(id, crate_song_id, version)` plus `CHECK (previous_version = version - 1)` is meant to make
   malformed ancestry unrepresentable rather than RPC-rejected. **Break it.**
5. **The role-carrying pointer.** `crate_song_current_artifacts` references
   `(artifact_id, crate_song_id, role)`. A two-column version would let a `review_playback` pointer
   name that song's `artwork`. **Is three enough?**
6. **Idempotency.** `crate_songs.source_listing_id` is nullable UNIQUE as the admission boundary,
   because `sync_listings_active_track_uniq` (`096:63-65`) is partial and one track accumulates
   listings. **Can a retried capture still mint two captured songs?**
7. **Order of operations.** It is one transaction. `crate_songs.current_assessment_id` gets its
   composite FK by `ALTER` after `crate_clearance_assessments` exists. **Is anything else
   forward-referenced, and does the ALTER on `license_requests` adding
   `UNIQUE (id, crate_song_id)` behave on a table with existing rows where the new column is NULL?**
8. **Things I may have invented.** I have asserted non-existent identifiers three times in this
   project, including an `audio/aiff` MIME type and a re-export that did not exist. **Check every
   column, table and function this migration references against the real schema.**
9. **What should NOT be here.** The migration creates manifests, contracts and holds that slices D
   and E consume and B never reads. Is that right, given there is no second expand migration, or
   should some of it wait for 250?

## How to answer

One fenced code block, plain text, no preamble outside it. Lead with a verdict (GO / NO-GO to apply),
then findings ordered by severity, each with the exact file line, the concrete failing scenario, and
the minimal fix. If a finding is theoretical rather than constructible, say so — I would rather have
five real defects than twenty hedged ones.
