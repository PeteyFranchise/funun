# Codex response — adversarial review of migration 248

**Received:** 2026-11-25 · **Prompt:** `CODEX-PROMPT-261125-migration-248-adversarial-review.md` (`b0cd9d3f`)
**Reviewed:** `feat/50.5B-crate-song-expand` @ `21631235`, all 806 lines, 19 tables, 12 triggers

**Verdict: NO-GO TO APPLY.** Zero critical, **eight MEDIUM**, all constructible. M1 through M5 must be
fixed before applying; M6 through M8 should also be fixed in 248 because there is no later expand
migration in which to repair them safely.

**The one that matters most is M1, and it is a whole missing section rather than a slip.** I
implemented §4.1 through §4.11 and §4.13 and silently skipped **§4.12, WHO MAY WRITE**. So the
migration revokes from `PUBLIC`, `anon` and `authenticated` but never from `service_role` — the role
the privileged application already uses — and creates neither the `NOLOGIN` evidence owner nor the
narrow `SECURITY DEFINER` writers. Worse, **`TRUNCATE` does not fire row-level triggers**, so
`TRUNCATE public.crate_quality_reviews CASCADE` erases the evidence every append-only claim rests on.
My own commit message asserted the guard "raises unconditionally"; that is true of UPDATE and DELETE
and false of TRUNCATE. This repository has shipped exactly this class of defect before: a column
`REVOKE` that was a no-op over a live table grant.

**Five findings are missing composite bindings I failed to carry through** — the submission-snapshot
assessment (M2), the contract snapshot's manifest (M3, no FK at all), hold coverage and execution
authority across requests (M4), a manifest item naming a different request from its header (M5), and
artifact supersession across songs (M6, which contradicts §4.3 explicitly).

**M7 is a cycle, not a fork.** `UNIQUE (supersedes_*)` stops two rows superseding one predecessor; it
does not stop `P1 supersedes P2` and `P2 supersedes P1` inserted in one statement, because
non-deferrable FKs are checked at statement completion when both rows exist. The approval table is
also missing the self-reference CHECK I gave the manifests.

**M8 is a column the contract requires and I did not add:** `crate_songs.assessment_version`, without
which §4.6's compare-and-set cannot be implemented in a later slice — and there is no later expand
migration to add it in.

**What held up:** the core manifest artifact/approval same-song loop, assessment ancestry (no
violating row constructible), the three-column role pointer, the `source_listing_id` idempotency
boundary, order of operations, and every external identifier including the nine audio MIME types.
Item 9 was answered: these tables **belong** in 248 — *"the problem is not that these tables arrived
early; it is that their required constraints and write boundary did not arrive with them."*

**Runtime limitation, same as mine:** no psql, PostgreSQL, Docker or Podman. **The SQL has still
never been executed by anyone.**

**Response as received, verbatim, below.**

---

NO-GO TO APPLY

CRITICAL

None confirmed.

MEDIUM

M1 — The required evidence-owner and sole-writer boundary is absent
File: supabase/migrations/248_crate_song_expand.sql:45-58, 590-622, 764-802

Scenario:
Supabase grants service_role direct privileges on new public tables by default, as this repository already documents in migration 197:787-790. Migration 248 revokes from PUBLIC, anon and authenticated, but never service_role. It creates neither funun_evidence_owner nor the required narrow SECURITY DEFINER writers.

Therefore service_role can directly insert a manifest item using a rejected approval, pending artifact or caller-invented sha256_at_bind. It can also bypass every row-level append-only trigger with:

  TRUNCATE public.crate_quality_reviews CASCADE;

The triggers cover UPDATE and DELETE only; PostgreSQL does not fire them for TRUNCATE.

Impact:
Ordinary privileged application code can forge or erase the evidence the schema claims is frozen. The admission checksum comparison, delivery predicates, lifecycle/event atomicity and CAS-only pointer updates are not enforced.

Minimal fix:
Implement §4.12 before application:
- create the NOLOGIN/NOINHERIT evidence owner and transfer ownership;
- explicitly revoke INSERT, UPDATE, DELETE and TRUNCATE from service_role;
- add the intended narrow SECURITY DEFINER RPCs with fixed search_path;
- grant only RPC execution;
- add BEFORE TRUNCATE statement triggers or prove the privilege removal and ownership boundary with production probes.

M2 — A request can snapshot another song's assessment
File: supabase/migrations/248_crate_song_expand.sql:404-416

Scenario:
Given request R for crate song A and assessment B1 belonging to song B:

  UPDATE public.license_requests
     SET crate_song_id = :song_a,
         clearance_assessment_id_at_submission = :assessment_b1
   WHERE id = :request_r;

Both independent foreign keys pass. Nothing relates the assessment to crate_song_id.

Impact:
The immutable record of what clearance state a buyer saw can identify another song.

Minimal fix:
Add a composite FK:

  (clearance_assessment_id_at_submission, crate_song_id)
    -> crate_clearance_assessments(id, crate_song_id)

The nullable expand columns remain backward-compatible under MATCH SIMPLE when both are NULL.

M3 — Contract snapshots do not reference a real or matching manifest
File: supabase/migrations/248_crate_song_expand.sql:653-674

Scenario:
Insert a snapshot for request/song A while setting manifest_id to song B's manifest—or to a random UUID. request_id and accepted_assessment_id are constrained to song A, but manifest_id has no FK at all.

Impact:
A signed-contract snapshot can claim terms and artifacts from a different request or a nonexistent manifest.

Minimal fix:
Add both:

  (manifest_id, crate_song_id)
    -> crate_delivery_manifests(id, crate_song_id)

  (manifest_id, request_id)
    -> crate_delivery_manifests(id, request_id)

M4 — Hold coverage and execution authority can cross requests
File: supabase/migrations/248_crate_song_expand.sql:465-529

Scenario:
- Create decision DA for request/song A.
- Create hold HB for request/song B.
- Insert (DA, HB) into license_request_hold_decision_holds.

Both simple FKs pass, and UNIQUE(hold_id) then makes B's hold appear permanently decided by A's decision.

Similarly, an execution-authority row for request A can use decision_id from request B, or NULL, because decision_id is a nullable single-column FK.

The authority table also omits the contract-required basis and UNIQUE(request_id, accepted_assessment_id).

Impact:
The audit record can attribute release or execution authority to the wrong human act and wrong request.

Minimal fix:
Carry request_id and crate_song_id through the coverage row and use composite FKs to both the decision and hold. Make authority.decision_id NOT NULL and bind it to the same request/song with a composite FK. Add the required basis and uniqueness constraint.

M5 — A manifest item can name a different request from its header
File: supabase/migrations/248_crate_song_expand.sql:590-618

Scenario:
For the same captured song S, create requests RA and RB and manifest MA for RA. This row passes:

  manifest_id   = MA
  request_id    = RB
  crate_song_id = S

The header FK proves MA belongs to S; the request FK proves RB belongs to S. No constraint proves MA belongs to RB.

Impact:
Manifest items can be attributed to the wrong buyer request whenever two buyers request the same song.

Minimal fix:
Add:

  (manifest_id, request_id)
    -> crate_delivery_manifests(id, request_id)

M6 — Artifact supersession can cross songs
File: supabase/migrations/248_crate_song_expand.sql:166-200

Scenario:
Insert an artifact for song B with supersedes_artifact_id naming an artifact belonging to song A. The current FK checks only the artifact ID and passes.

This directly contradicts §4.3's required same-song supersession.

Minimal fix:
Replace the simple FK with:

  (supersedes_artifact_id, crate_song_id)
    -> crate_song_artifacts(id, crate_song_id)

M7 — Approval and manifest supersession chains can cycle
File: supabase/migrations/248_crate_song_expand.sql:237-272, 551-581

Scenario:
The approval table does not contain the self-reference CHECK described in the handoff. An approval can name itself as supersedes_approval_id.

Both approvals and manifests can also form a two-row cycle in one multi-row INSERT:

  P1 supersedes P2
  P2 supersedes P1

or:

  M1 supersedes M2
  M2 supersedes M1

PostgreSQL checks these non-deferrable FKs at statement completion, when both rows exist. UNIQUE(supersedes_*) prevents forks, but not cycles.

Minimal fix:
Add the missing approval self-check, then enforce acyclic ancestry through a monotonic version/adjacency model or a narrowly controlled writer that rejects forward references and cycles. For manifests, version is already present and can carry predecessor-version adjacency.

M8 — The assessment CAS column required by the schema contract is missing
File: supabase/migrations/248_crate_song_expand.sql:102-148, 312-372

Scenario:
crate_songs has lifecycle_version and current_assessment_id, but no assessment_version. The §4.6 CAS operation cannot be implemented as specified:

  UPDATE crate_songs
     SET current_assessment_id = :new,
         assessment_version = :expected + 1
   WHERE id = :song
     AND assessment_version = :expected;

There is no later expand migration in the declared sequence.

Impact:
The next slice must either invent a different concurrency contract or alter production schema outside the approved 248/250 plan.

Minimal fix:
Add assessment_version INT NOT NULL DEFAULT 0 to crate_songs before applying 248.

LOW

None confirmed beyond the medium findings above.

REQUESTED ATTACK RESULTS

1. MATCH SIMPLE:
Broken at license_requests.clearance_assessment_id_at_submission. Contract snapshots also permit a foreign or nonexistent manifest. The core manifest artifact/approval same-song loop itself is closed.

2. Append-only:
The twelve chosen row-level trigger targets are reasonable; no obviously mutable projection table was incorrectly covered. However, service_role retains direct privileges and TRUNCATE bypasses every trigger, so the overall guarantee fails.

3. Supersession:
UNIQUE(supersedes_*) prevents forks. Approval self-cycles and multi-row approval/manifest cycles remain possible. Manifest orphaning by DELETE is blocked by RESTRICT plus its trigger.

4. Assessment ancestry:
The three-column FK, origin-shape check, version adjacency and per-song version uniqueness resist cross-song, skipped-version, forked-version and cyclic ancestry. I did not construct a violating assessment row.

5. Role-carrying pointer:
The three-column FK is sufficient. A review_playback pointer cannot name artwork while retaining that pointer role.

6. Idempotency:
A non-null source_listing_id is a sound retry boundary; concurrent retries for the same listing cannot both commit. The remaining exposure is the missing sole-writer admission boundary: direct callers can insert multiple rows with source_listing_id NULL.

7. Order of operations:
No unhandled forward reference found. Adding UNIQUE(id, crate_song_id) to license_requests succeeds with existing NULL crate_song_id values because id is already unique and PostgreSQL permits multiple NULLs. The tracks pair is likewise unique because tracks.id is already a PK.

8. Invented identifiers:
All external relations and referenced columns inspected exist: sync_listings.id, tracks.id/project_id, vault_projects.id, license_requests.id, buyer_shortlists, selects_tracks, vault_documents.id and the storage bucket columns. uuid_generate_v4 is already used in deployed migrations. The current nine audio MIME types match track-audio.ts; audio/aiff is correctly absent.

The invented/missing pieces are instead contractual: assessment_version, the evidence-owner role, the sole-writer RPCs, authority basis/uniqueness and several composite bindings.

9. What should be in 248:
The manifests, holds, authority and contract snapshot tables belong in 248. With only expand 248 and contract 250, postponing them to 250 would mix new consumer schema into the contraction migration. The problem is not that these tables arrived early; it is that their required constraints and write boundary did not arrive with them.

COVERAGE AND LIMITATIONS

Reviewed:
- branch feat/50.5B-crate-song-expand
- commit 21631235f70b1eaa8062a0c1c7f532fbbfe9575b
- all 806 migration lines
- all 19 new tables and 12 append-only triggers
- external schema definitions and repository privilege precedent
- schema contract §4.1–§4.13
- branch-only MIME/role source and test

Preserved:
- worktree remained clean and unchanged
- no migration, push, deployment or external mutation was performed

Runtime limitation:
No psql, PostgreSQL server, Docker or Podman is installed. The SQL was not executed. I did not repeat the already-reported parser, typecheck, lint or Jest runs.

HISTORY

No repository evidence contradicts the corrected 248-expand / 250-contract allocation or the statement that 249 belongs to another slice. The production "244–247 applied" claim remains owner-supplied because this review did not contact the linked project.

FINAL VERDICT

NO-GO. At minimum M1 through M5 must be corrected before migration 248 is applied. M6 through M8 should also be fixed in 248 because there is no later expand migration in which to repair them safely.
