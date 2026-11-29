# Codex response — adversarial review of migrations 248, 251, 252, 253

**Received:** 2026-11-28 · **Prompt:** `CODEX-PROMPT-261128-migrations-251-253-adversarial-review.md` (`731fc4b9`)
**Reviewed:** `feat/50.5B-crate-song-expand` @ `acc181a1` · worktree clean

**Verdict: NO-GO to apply the set.** Zero critical, **seven MEDIUM**, one LOW, one owner decision.

**The finding that indicts my own prose is M4.** I wrote, in the migration comments, that ordinary
application code "cannot forge or erase evidence." Direct table writes are blocked — that part is
true — but `EXECUTE` is granted to `service_role`, and the definer RPCs accept caller-supplied
`reviewer_id`, `captured_by`, `source_track_id`, `source_project_id`, `payee_user_id`, bucket, path,
size and MIME. **The RPC is itself a forgery interface for any erroneous or compromised service-role
caller.** That is the label-integrity pattern this project has a skill for, committed in my own
comments while fixing the same class of defect elsewhere.

**M1 is the one that would have failed on first contact with the database.** 248 grants
`funun_crate_evidence` to `CURRENT_USER`, transfers ownership, then revokes the membership — and
251, 252 and 253 then run `ALTER FUNCTION ... OWNER TO` **without reacquiring it**. PostgreSQL
requires the executor to be able to `SET ROLE` to the new owner, so a hosted runner stops at the
first transfer. And even if it succeeds, 251 and 253 execute as a `NOINHERIT` role that was never
granted `SELECT` on `sync_listings`, so the RPCs fail at runtime with permission denied.

**M2 and M3 are concurrency defects I asked about and guessed wrong on.** Two concurrent admissions
upload to the same deterministic path with `upsert: true`; the loser's UNIQUE violation surfaces as a
generic `commit_failed`, and the caller then enqueues as an orphan **the very path holding the
winner's live `review_playback`** — so the cleanup worker can delete the winning song's required
artifact. Separately, the RPC validates the specific review row it was handed rather than the
current one, so a passing review superseded by a later failure still authorises capture; and the
idempotent early return fires **before** any validation, so a retry can admit on stale captured bytes.

**M6 and M7 are backfill honesty defects beyond the one I already fixed.** The upload route does not
prohibit replacing audio on an admitted listing, so backfill can bind *today's* bytes to an old
admission — `status = 'admitted'` does not prove the current object is the recording that was
admitted. And the script passes `artist_user_id` as `p_captured_by`, so an append-only row records
the artist as having performed a migration an operator ran.

**What held:** no hallucinated identifier in any reviewed file — `user_profiles.artist_name`,
`tracks.audio_file_url`, every `sync_listings` and `crate_*` column, and every function signature
matching its `ALTER`/`REVOKE`/`GRANT`. `SECURITY DEFINER` hygiene passes, including `pg_temp` last.

**Still unexecuted by anyone**, and the review says so plainly: no psql, Docker or Podman on either
side. It also notes `security:migrations:verify` covers migrations 214-218 only, so it says nothing
about these.

**Response as received, verbatim, below.**

---

FUN≈™N — ADVERSARIAL REVIEW OF MIGRATIONS 248, 251, 252 AND 253

VERDICT — NO-GO to apply the set.

Branch: feat/50.5B-crate-song-expand
Commit: acc181a1f3eaf858356885ad9c433ee7ccaad963
Worktree: /private/tmp/funun-505b
Worktree state: clean

CRITICAL

No Critical findings.

MEDIUM

M1 — The writer migrations may fail ownership transfer, and two writers lack required runtime privileges

Files:
- supabase/migrations/251_crate_quality_review_writer.sql:65,85-87
- supabase/migrations/252_crate_capture_writer.sql:135-137,177
- supabase/migrations/253_crate_backfill_writer.sql:60,112-114
- supabase/migrations/248_crate_song_expand.sql:1139-1162

Scenario:
248 temporarily grants funun_crate_evidence to CURRENT_USER, transfers ownership, and then revokes that membership. Migrations 251-253 subsequently create functions and run ALTER FUNCTION ... OWNER TO funun_crate_evidence without reacquiring membership. PostgreSQL requires the executor to be able to SET ROLE to the new owner. A hosted migration runner without true superuser bypass therefore stops at the first ownership transfer.

Even if ownership transfer succeeds through elevated deployment credentials, 251 and 253 subsequently execute as funun_crate_evidence and SELECT public.sync_listings. Nothing grants that NOINHERIT role SELECT on the legacy table, so those RPCs can fail at runtime with permission denied.

PostgreSQL rule:
https://www.postgresql.org/docs/current/sql-alterfunction.html

Minimal fix:
- In each writer migration, temporarily GRANT funun_crate_evidence TO CURRENT_USER before ownership transfer and REVOKE it before COMMIT, matching 248.
- Grant funun_crate_evidence only the explicit legacy-table columns its functions must read.
- Add a scratch-database test that runs the migrations under the actual hosted migration role and invokes every RPC once.

M2 — Concurrent captures can queue or overwrite the winning song's live artifact

Files:
- lib/sync-library/crate-capture.ts:36-39,89-127
- supabase/migrations/252_crate_capture_writer.sql:51-58,100-125
- app/api/sync-library/admin/[listingId]/route.ts:415-427

Scenario:
A and B admit the same listing concurrently. Both upload with upsert=true to the same deterministic path.

A commits crate_songs and the artifact. B reaches the UNIQUE source_listing_id constraint after its initial "existing" read and receives an unhandled exception. The caller classifies that as commit_failed and queues B's path as an orphan. That path is also A's recorded live artifact.

A cleanup worker may therefore delete the winning song's required review_playback. If A and B used different review generations, B can also overwrite the object after A hashes it, leaving A's immutable database digest describing bytes no longer stored at that path.

Minimal fix:
- Use a unique, non-upsert destination path per capture attempt.
- Claim the listing through a durable database capture-intent/lease before copying.
- Return a structured exact-replay/conflict result instead of allowing UNIQUE violations to become generic commit failures.
- Before deleting an orphan, prove no crate_song_artifacts row references that bucket/path.
- Add deterministic A/B concurrency tests.

M3 — The RPC can authorize against a stale review, and its idempotent return bypasses all validation

Files:
- lib/sync-library/crate-capture.ts:72-83
- supabase/migrations/252_crate_capture_writer.sql:55-98
- app/api/sync-library/admin/[listingId]/route.ts:394-469

Scenario A:
A reads passing review R1. B then records failed review R2. A calls the RPC with R1. The RPC validates only that specifically supplied row, not that it remains the latest review, and commits the capture despite the newer failure.

Scenario B:
Capture commits, but the later sync_listings compare-and-set fails or the request dies before that update. On retry, the RPC finds the existing crate song and returns at line 57 before checking the review, digest, provenance, path, or listing state. The retry can then admit using stale captured bytes.

Minimal fix:
- Lock the sync_listings row first.
- Select and validate the current review inside the RPC using an unambiguous monotonic review version.
- Do not return an existing song until it is proven to be an exact replay of the requested review and artifact.
- Prefer one transactional database RPC that performs the capture inserts and the pending_admit → admitted compare-and-set together.
- Make the quality writer participate in the same listing lock order.

M4 — The "narrow" writers trust caller-supplied identity and authority facts

Files:
- supabase/migrations/251_crate_quality_review_writer.sql:24-77
- supabase/migrations/252_crate_capture_writer.sql:25-38,60-129
- supabase/migrations/253_crate_backfill_writer.sql:24-38,60-106

Scenario:
EXECUTE is granted to service_role, which is shared by application code. A service-role caller may:
- name any auth user as reviewer_id or captured_by;
- capture a normal-path listing without proving it is pending_admit;
- supply source_track_id, source_project_id and payee_user_id unrelated to the listing;
- supply arbitrary destination bucket/path, size and MIME type;
- invoke backfill with fabricated descriptive snapshots.

The reviewed application routes currently pass database-derived values, but the database boundary itself does not enforce them. The comments' claim that ordinary application code cannot forge evidence is therefore too strong: direct table writes are blocked, but the definer RPC remains a forgery interface for any erroneous or compromised service-role caller.

Minimal fix:
- Derive listing, track, project and payee identity inside the RPC.
- Validate the listing state under lock.
- Restrict bucket/path shape and compare size/MIME/source facts with the review.
- Validate reviewer/capture actor authority, or explicitly document service_role as the trusted attester and narrow which server component possesses the key.

M5 — Orphan recording is best-effort and the requeue transition is incomplete

Files:
- lib/sync-library/crate-capture.ts:133-141
- app/api/sync-library/admin/[listingId]/route.ts:425-427
- scripts/crate-backfill.mjs:58-85
- supabase/migrations/252_crate_capture_writer.sql:155-174

Scenario:
enqueueCaptureOrphan ignores the RPC's error result, so the route can return after losing the only cleanup record. The backfill script leaves unqueued objects when readback or the database RPC fails.

For an existing queue row, ON CONFLICT revives only state='deleted'. A reused path whose old row is failed_terminal remains permanently terminal. A revived deleted row also retains attempts, lease fields and last_error, which can immediately return it to terminal handling or preserve stale lease state.

Minimal fix:
- Check and propagate the enqueue RPC result.
- If durable enqueue fails, attempt immediate deletion and emit an operationally visible failure if deletion also fails.
- Use the same compensation path in the backfill script.
- On a new incarnation of an old path, reset state, attempts, lease fields, last_error and enqueue time while preserving fencing safety.
- Requeue failed_terminal when a new object incarnation exists.

M6 — Backfill can bind post-admission bytes to an old admission

Files:
- scripts/crate-backfill.mjs:27-83
- supabase/migrations/253_crate_backfill_writer.sql:52-106
- app/api/vault/[projectId]/tracks/[trackId]/audio/route.ts:60-124

Scenario:
A listing is admitted for audio A. The artist later replaces tracks.audio_file_url with B; the upload route does not prohibit replacement on an admitted listing. Backfill then copies current object B and uses the old admitted listing as B's catalogue provenance.

The backfilled/unreviewed marker honestly says nobody reviewed B, but it does not prove B is the recording that was admitted. status='admitted' alone therefore does not prevent a materially different recording from inheriting an old admission.

Withdrawn listings themselves are excluded. A re-admission normally creates a new listing, so that specific case is not the hole; mutation of the admitted listing's live track pointer is.

Minimal fix:
- Keep every backfilled artifact non-exposable and non-licensable until staff performs a fresh byte-tied review.
- Record that review as a reviewed successor before lifecycle advancement.
- Alternatively require an explicit staff backfill attestation that the current object is the intended legacy recording.
- Do not describe backfill as reconstructing admission-time bytes.

M7 — Backfill falsely records the artist as the capture actor

File:
- scripts/crate-backfill.mjs:80-83
- supabase/migrations/253_crate_backfill_writer.sql:103-106

Scenario:
The script passes listing.artist_user_id as p_captured_by. The resulting immutable crate_song and captured_by_backfill event say the artist performed the migration even though a repository operator ran it.

Minimal fix:
Require an explicit operator/system actor for --apply and record the artist only as payee/owner. If automated system acts need a separate authority kind, make that owner decision before producing append-only rows.

LOW

L1 — Migration 248 still records the retired "250 contract" chronology

File:
- supabase/migrations/248_crate_song_expand.sql:1164-1169

The comment still says the umbrella declares "248 expand and 250 contract." The settled rule is now that the contract number is allocated last, above every expand. No migration 250 exists in this branch.

Minimal fix:
Update the comment to say the contract number is intentionally unallocated until all expands are numbered.

OWNER DECISION — BACKFILLED ROW TOPOLOGY

The separate backfilled provenance is more honest than manufacturing a reviewed row, and the current normal capture RPC explicitly rejects it. The remaining design hazard is that an unreviewed backfill still lives in crate_quality_reviews, is referenced through quality_review_id, and produces an artifact with status='verified'. A later slice can accidentally treat "has a quality_review_id" or "artifact verified" as human approval.

Recommendation:
Keep the honest distinction, but make misuse structurally difficult. Prefer a separate capture/backfill attestation relation, or an explicit artifact review state that cannot satisfy the future approval/freeze eligibility relation. If the overloaded table remains, the owner must explicitly accept that every future consumer must filter provenance='reviewed' AND verdict='passed'; a mere foreign key to crate_quality_reviews will not prove approval.

This is an owner decision before 248 is applied, not an invitation to an unlimited revision loop.

SECURITY DEFINER HYGIENE

- Functions are created and grants changed inside transactions.
- PUBLIC, anon and authenticated EXECUTE are revoked; service_role alone receives EXECUTE.
- Tables are schema-qualified.
- pg_temp is last in search_path, matching PostgreSQL's documented SECURITY DEFINER pattern.
- No confirmed search_path exploit was found in these functions.
- The larger problem is authority validation and missing owner privileges, not the search_path spelling.

IDENTIFIER CHECK

Confirmed present and correctly named:
- public.user_profiles.artist_name
- public.tracks.audio_file_url
- sync_listings.id/status/track_id/vault_project_id/artist_user_id
- all crate_quality_reviews columns used by 251 and 253
- all crate_song/artifact/current-pointer/event columns used by 252 and 253
- all function signatures match their ALTER/REVOKE/GRANT signatures

No hallucinated identifier was found in the reviewed files.

DESIGN ANSWERS TO THE PROMPT

1. Can capture commit bytes a human never approved?
Yes. The current application hashes the read-back copy correctly, but the RPC trusts the service-role caller's digest and does not ensure the supplied review is still current. The quality route also hashes at verdict submission, not the exact playback session the reviewer heard.

2. Second review between read and RPC?
Unsafe. A newer failed row does not invalidate the specifically supplied older passing row inside the RPC.

3. Concurrent admissions?
Unsafe. The UNIQUE constraint produces an unhandled loser, not a clean idempotent result, and the shared path turns that loser into a threat to the winner's artifact.

4. Can the saga directly admit without a database artifact row?
The intended order prevents that direct database state. However, the orphan race can later delete the stored object, and capture/status split transactions can leave stale captures that a retry admits without revalidation.

5. Backfill scope?
Withdrawn rows are excluded and re-admission uses a new listing. Post-admission replacement of the track object is not excluded, so current bytes can inherit an old admission.

6. Orphan path?
There are confirmed unqueued failure paths, incomplete requeue semantics, and a concurrency path that can queue a live artifact.

7. Identifiers?
Checked; no false identifier found.

VERIFICATION

PASS — targeted Jest:
7 suites, 90 tests, 0 failures.

PASS — npm run typecheck:strict.

PASS, but not relevant to 248/251/252/253 — npm run security:migrations:verify.
That script verifies migrations 214–218 only.

NOT RUN — migration execution.
No psql, Docker or Podman is installed in this environment. The migrations remain unexecuted here. Static SQL parsing cannot prove ownership transfer, grants, locks, or runtime definer privileges.

SECOND-ROUND BAR

After remediation, one final review should verify:
- actual scratch execution of 248, 251, 252 and 253 under the deployment role;
- positive and negative privilege probes;
- concurrent capture and exact-retry behavior;
- latest-review invalidation;
- capture/status atomicity;
- live-artifact protection in orphan cleanup;
- backfill actor and post-admission replacement handling.

Until those findings are fixed and that execution evidence exists: NO-GO.
