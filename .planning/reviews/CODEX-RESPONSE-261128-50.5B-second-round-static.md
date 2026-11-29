# Codex response — 50.5B second round, static only

**Received:** 2026-11-28 · **Prompt:** `CODEX-PROMPT-261128-50.5B-second-round-static.md` (`b2851e70`)
**Reviewed:** `2fb2ee25`, read-only, worktree clean

**Verdict: STATIC NO-GO.** It kept the caveat I asked it to keep: *"The SQL has never executed. This
review cannot establish deployability, deployment-role correctness, or concurrency safety."* Four
blocking defects, two LOW.

**M2 is a real runtime bug and the most instructive failure of my own testing.** 248 declares
`UNIQUE (storage_bucket, storage_path)` on artifacts. Migration 254's promotion inserts a successor
artifact at **the predecessor's bucket and path** — so **every passing promotion violates that
constraint and rolls back, taking the new review row with it.** A *failed* review commits; a *passed*
one cannot promote anything. My test asserted that the lineage columns were present and the
arithmetic right, which they are: *"The lineage arithmetic itself is correct... Those properties do
not overcome the storage-path conflict."* A text assertion cannot see a constraint violation.

**M1 would have stopped the capture writers on first run.** `SELECT *` needs SELECT on every column,
not the five I granted; and PostgreSQL requires **UPDATE** privilege for `FOR UPDATE`, which the
evidence role has nowhere. Its line about my test is exact: *"The existing static test checks that a
grant string exists; it does not prove that the grant is sufficient for the SQL using it."*

**M3 is the ambiguous-commit family I did not think through.** Three constructible failures, the
worst being: the RPC commits, the response is lost, the caller treats its path as an orphan, enqueue
correctly refuses — **and the caller then deletes the live object anyway**, because I wrote deletion
as the fallback for any enqueue error.

**M4 is a check-before-commit window** in the orphan guard: enqueue can run on another connection
before the capture transaction's artifact row is visible, so the guard passes and a sweeper later
deletes a live object.

**M5: migration 254 has no caller at all**, so its "the caller hashes the captured copy" guarantee is
unproven — a future caller could read the stored digest back out of the artifact and pass it in
without touching Storage. Combined with M2, its disposition is **cut 254 from this slice**.

**On the approval hole, a precise and limited answer:** the separate relation closes the
type-confusion case, but *"that is not a blanket structural proof of approval"* — a future writer
must still select the current `review_playback`, require `quality_review_id` specifically, join that
exact review, and require `verdict='passed'`.

**L2 catches three false claims in my own comments**, including one that is literally wrong: I wrote
that no foreign key reaches an attestation, and `crate_song_artifacts.backfill_attestation_id` is
exactly that.

**Response as received, verbatim, below.**

---

VERDICT — STATIC NO-GO.

The SQL has never executed. This review cannot establish deployability, deployment-role correctness, or concurrency safety. Static inspection found four blocking defects, including one that prevents the capture writers from running and one that makes every successful promotion fail.

No migration was applied, pushed, or deployed. The worktree remained clean at 2fb2ee25.

MEDIUM

M1 — THE WRITER ROLE STILL CANNOT LOCK OR READ sync_listings AS WRITTEN
Disposition: fix-during-execution, before any scratch application.

Migrations 252 and 253 execute:

  SELECT * FROM public.sync_listings ... FOR UPDATE

Migration 248 grants funun_crate_evidence SELECT on only five sync_listings columns. SELECT * requires SELECT on every expanded column. Additionally, PostgreSQL requires UPDATE privilege on at least one column of a table used with FOR UPDATE; the evidence role receives no UPDATE privilege.

Constructible result: either capture RPC reaches this statement under its SECURITY DEFINER owner and fails with insufficient_privilege before capturing anything.

Keep the row lock. Replace SELECT * with the explicit required columns and grant the evidence role the minimum column-level UPDATE privilege needed for locking, such as UPDATE(id), after validating that exact privilege under the real deployment role.

The existing static test checks that a grant string exists; it does not prove that the grant is sufficient for the SQL using it.

M2 — EVERY PASSING PROMOTION IN 254 ROLLS BACK
Disposition: cut migration 254 from this slice unless the owner makes the storage-identity decision now.

Migration 248 declares:

  UNIQUE (storage_bucket, storage_path)

Migration 254's passing path inserts a successor artifact using exactly the predecessor's bucket and path. That insert necessarily violates the unique constraint. Because it occurs in the same transaction, the newly inserted quality review also rolls back.

A failed review can commit. A passed review cannot promote anything.

The lineage arithmetic itself is correct: the successor uses chain_version + 1 and supersedes_version equal to the predecessor's chain_version. The song-row lock also prevents two concurrent promotions from both committing. Those properties do not overcome the storage-path conflict.

The unresolved structural question is whether an artifact version represents:

  a) a distinct stored object, requiring promotion to create a new immutable copy and path; or
  b) a new evidentiary state over the same stored object, requiring the schema to permit carefully constrained same-object successors.

Because 254 has no application caller yet and backfilled songs remain safely draft, the cleanest classification is cut-the-slice: remove 254 from 50.5B and design promotion with the approval work. If 254 remains, this is an owner decision, not a cosmetic constraint change.

M3 — RETRIES CANNOT DISTINGUISH COMMIT, REPLAY, CONFLICT, OR FAILURE
Disposition: fix-during-execution.

The capture RPC returns only a song UUID. The TypeScript caller collapses every RPC error or malformed response into commit_failed and treats its newly uploaded path as an orphan.

Three concrete failures follow:

1. Exact replay leak:
   Attempt A commits path A. Attempt B uploads path B with identical bytes. The RPC returns A's existing song as success. The caller reports path B as its artifact path, but no database row references B and it is never queued or deleted.

2. Lost-response deletion:
   The RPC commits path A, but the response is lost. The caller marks A as an orphan. The enqueue function correctly rejects A because an artifact references it, but enqueueCaptureOrphan treats every enqueue error as permission to delete the object. It therefore deletes the live object that the committed artifact requires.

3. Conflict misclassification:
   Different bytes raise unique_violation, but the caller converts that into the same generic commit_failed 503 response used for transient failures. Retrying cannot cure the immutable conflict.

The backfill script has the same ambiguous-commit defect: any RPC error immediately deletes the uploaded path, even though the transaction may have committed before the response was lost.

Return a structured result containing at least created/replayed/conflict and the authoritative artifact path. Reconcile ambiguous outcomes under the listing lock before cleanup. Never delete an uploaded object solely because an RPC response was lost. Map a definitive different-bytes conflict to a distinguishable 409-class result.

M4 — THE ORPHAN GUARD HAS A CHECK-BEFORE-COMMIT WINDOW
Disposition: fix-during-execution.

The enqueue function checks crate_song_artifacts before inserting the orphan row, but the artifact writer does not perform the reverse check and no deletion-time database guard is present.

Constructible interleaving:

  1. Capture uploads path A and begins its database transaction.
  2. The client times out while that transaction is still running.
  3. Orphan enqueue runs on another connection before the artifact row is visible.
  4. The guard passes and queues A.
  5. The capture transaction commits and makes A live.
  6. A later sweeper deletes the now-live object.

The enqueue-time check is useful but not sufficient. Capture reconciliation, orphan creation, and final deletion need a shared locking/protocol boundary. At minimum the eventual sweeper must recheck the artifact reference immediately before deletion under coordination that prevents a later artifact commit from adopting that path.

M5 — 254's "CALLER HASHES THE CRATE COPY" GUARANTEE HAS NO CALLER
Disposition: another reason to cut 254 from this slice; otherwise fix before enabling it.

No application helper, route, or operator script invokes crate_review_captured_artifact. The only references are the migration, static tests, and comments.

The function accepts a caller-supplied digest and compares it with the recorded digest. It cannot prove that the caller downloaded and hashed the current crate-audio object. A future caller could read the stored digest from crate_song_artifacts, pass it back without reading Storage, and promote an object that had been replaced.

The current test proves only that the SQL does not read tracks.audio_file_url. It does not prove that any caller hashes the captured object.

If 254 remains, add a narrow caller that obtains the current artifact path server-side, downloads that exact crate-audio object, hashes the readback, and supplies no client-controlled digest.

LOW

L1 — THE XOR IS PERMISSIVE FOR NON-PLAYBACK ARTIFACTS
Disposition: fix-during-execution.

The constraint is an implication:

  role <> 'review_playback'
  OR basis-XOR

Therefore every non-review_playback artifact passes regardless of whether quality_review_id, backfill_attestation_id, both, or neither is populated.

Legitimate non-playback artifacts with both basis columns NULL are permitted, but illegitimate basis attachments are also permitted. Tighten the constraint so review_playback requires exactly one basis and every other role requires both basis columns to be NULL, unless the owner deliberately wants review evidence on other roles.

L2 — EVIDENCE COMMENTS STILL MAKE FALSE CLAIMS
Disposition: fix-during-execution.

Migration 253's function COMMENT still says it creates a provenance=backfilled, verdict=unreviewed review row with no reviewer. It now creates a crate_backfill_attestations row and no quality-review row.

Migration 248 repeatedly describes every crate_quality_reviews row as evidence that a human "approved" the bytes, but the table also legitimately stores verdict='failed'. It proves a named human reviewed the bytes; only verdict='passed' proves approval.

The statement that no foreign key reaches an attestation is also literally false: crate_song_artifacts.backfill_attestation_id does. The intended statement is that no quality_review_id can reference an attestation.

APPROVAL-HOLE CONCLUSION

The separate relation closes the specific type-confusion hole: a current backfilled review_playback has backfill_attestation_id populated and quality_review_id NULL, so a writer that follows that artifact's quality_review_id and requires verdict='passed' cannot accidentally accept the attestation.

That is not a blanket structural proof of approval. The future writer must still:

  - select the current review_playback artifact;
  - require quality_review_id, not merely some review for the listing;
  - join that exact review;
  - require verdict='passed'.

The schema does not itself require an artifact's digest and listing to equal those of its referenced review; the sanctioned writers currently enforce that. Future artifact writers must preserve it.

STATIC COVERAGE RESULTS

- ALTER/REVOKE/GRANT/COMMENT function signatures: no mismatch found for 251–254.
- crate_backfill_attestations: included in ownership transfer, browser/service-role revocation, service-role SELECT restoration, RLS enablement, append-only protection, and TRUNCATE protection.
- Non-review_playback artifacts: legitimate basis-free rows are permitted, but the XOR is over-permissive as described above.
- Promotion concurrency: the crate_songs FOR UPDATE lock serializes two promotions. After one successful promotion, a second would see a reviewed current artifact and refuse—once the storage uniqueness defect is resolved.
- Object-change check: the SQL compares the supplied digest correctly, but no implementation currently proves that the supplied digest came from hashing the stored object.
- Identifiers: crate_backfill_attestations, backfill_attestation_id, chain_version, supersedes_version, and crate_review_captured_artifact are internally consistent. The stale 253 COMMENT is the identified exception.

VERIFICATION PERFORMED

- Read-only inspection at 2fb2ee250d13d413bec0906c53663ae66d469ca3.
- Focused Jest verification: 2 suites, 56 tests passed.
- No SQL execution, scratch database, privilege probe, or concurrency test occurred.
- No files changed.

RECOMMENDATION

Do not apply the five-migration set as written.

Fix M1 and the capture/orphan reconciliation defects as execution-task work. Cut migration 254 from 50.5B and carry promotion into the approval slice, unless the owner first decides whether artifact versions may share one stored object. Then run all migrations from a clean baseline under the real deployment role, perform privilege probes as service_role and funun_crate_evidence, and execute the required concurrent capture, orphan, replay, and promotion scenarios.

Until that happens: the SQL has never executed, and static review does not establish that it is safe to apply.
