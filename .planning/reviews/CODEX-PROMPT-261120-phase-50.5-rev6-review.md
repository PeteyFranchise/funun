# Codex prompt — revision 6 review (sixth round): is the 243 contract writable yet?

**Sent:** 2026-11-20 · **Answer:** pending.

**Why this exists.** Revisions 1-5 all returned DO NOT EXECUTE. Revision 5 produced the phase's
first GO (Task 3 only) and answered *"may migration 243 now be written?"* with **NO — the number is
free, the contract is not**, listing eleven schema decisions to settle first (C2). Revision 6
settles all eleven and fixes the Task 5/7 ordering defect. This round asks one primary question:
**is the contract now writable?**

**New since the last review:** plan revision 6 (`10fefc4f`), the migration allocation note, and a
STATE.md correction. **No application code changed in this window** — the only code-adjacent commits
are an unrelated local-dev CSP fix. Task 2's post-review completion (`7316cdcf`) was never reviewed
and is explicitly not claimed as done.

**Prompt as sent, verbatim, below.**

---

FUNŪN — PHASE 50.5 REVISION 6 REVIEW

You have returned DO NOT EXECUTE five times. Revision 5 gave one GO, Task 3, and refused 243
on the grounds that the contract was not complete enough to write safely. You listed eleven
decisions under C2. Revision 6 makes all eleven. Assume there is a sixth thing.

COMMITS IN THE REVIEW WINDOW

  10fefc4f  revision 6 — Task 4 as a database contract, ordering fixed, Task 2 corrected
            (also: the 243/244/245 allocation note in 50-SLICE-SEQUENCE.md)
  8f619660  STATE.md corrected — its pointer still read Phase 31.2 and its stopped_at still
            described the revision 2 review

NO APPLICATION CODE CHANGED IN THIS WINDOW. 7316cdcf (Task 2 completion, written after your
revision 5 review in response to its findings) has never been reviewed. I am not claiming it is
done. If you want it in scope, say so and I will send it as its own round.

PART A — THE ELEVEN C2 DECISIONS, AND WHAT I DECIDED

A1. QUALITY REVIEW GOT A TABLE. crate_quality_reviews: listing_id, source_bucket, source_path,
    server-computed sha256, server-read size_bytes, mime_type, reviewer_id, reviewed_at,
    verdict, notes. Append-only, service_role only, corrections arrive as a new row.
    crate_song_artifacts.quality_review_id is NOT NULL for role review_playback, and the
    admission RPC recomputes the checksum from the copied bytes and refuses on mismatch.

A2. PREDECESSOR ADDED. nullable FK crate_songs.predecessor_crate_song_id, ON DELETE RESTRICT,
    CHECK (predecessor <> id), deliberately NOT unique. You framed this as conditional — "if
    D-19's predecessor relationship is meant to be available". I read D-19 as unconditional:
    "Re-admission creates a NEW captured song which may name its predecessor explicitly." If
    that reading is wrong, say so.

A3. COMPOSITE KEYS, EXACT SHAPES. crate_song_artifacts gets UNIQUE (crate_song_id, id).
    license_requests gets UNIQUE (crate_song_id, id). crate_delivery_manifest_items carries ONE
    crate_song_id column under three composite FKs:

      (request_id,  crate_song_id) -> license_requests      (id, crate_song_id)
      (artifact_id, crate_song_id) -> crate_song_artifacts  (id, crate_song_id)
      (approval_id, artifact_id)   -> crate_artifact_approvals (id, artifact_id)

    Supersession: (supersedes_artifact_id, crate_song_id) -> the artifact pair.
    Approval-against: (approval_against_artifact_id, crate_song_id) -> the artifact pair.

    MY CLAIM, WHICH IS THE ONE I MOST WANT ATTACKED: a manifest naming a foreign song's
    artifact is now UNREPRESENTABLE rather than merely checked, because all three FKs share the
    single crate_song_id column. Is that actually true, or is there a path I have not seen?

A4. APPROVALS MOVED OFF THE ARTIFACT. crate_artifact_approvals is append-only: crate_song_id,
    artifact_id, decision (approved|rejected), approved_by, approved_at,
    approval_against_artifact_id, basis NOT NULL, superseded_by_approval_id. Manifest items
    carry approval_id NOT NULL and cite the approval, not a status column. Revision 5 had the
    approval dimension as mutable columns on the artifact, which means a manifest's "approved"
    could be flipped after the licence bound. UNIQUE (id, crate_song_id) and UNIQUE
    (id, artifact_id) so the manifest can prove the approval is the approval OF the artifact it
    is attaching.

A5. LIFECYCLE PROJECTION. crate_song_events stays the append-only history. Added to crate_songs:
    lifecycle_state (draft|exposed|withdrawn|superseded) and lifecycle_version int, advanced by
    compare-and-set in the same transaction as the event insert. Task 8 reads lifecycle_state and
    never joins over the event log.

A6. HOLD MODEL — I TOOK BOTH HALVES. You said either the assessment CAS places the hold or
    execution rechecks in the same transaction, and that doing neither is the defect. I adopted
    your recommendation (CAS places the hold, via a license_request_holds table naming the
    regressing assessment) AND kept the execution-time recheck, on the reasoning that a hold is
    a workflow fact a human can release, so execution must still refuse on its own evidence.
    Request stages (081:85-93) gain no new enum value. Tell me if belt-and-braces here is
    actually a liability rather than a safety margin.

A7. PER-ROLE CURRENT-ARTIFACT POINTER. crate_song_current_artifacts, composite PK
    (crate_song_id, role), artifact_id, composite FK (artifact_id, crate_song_id). Rows, not
    columns, so a new role needs no migration — a column per role would contradict A9.

A8. ORPHAN CLEANUP — DECIDED AS A QUEUE. crate_capture_orphans: storage_bucket, storage_path,
    enqueued_at, lease_owner, lease_expires_at, attempts, state
    (pending|leased|deleted|failed_terminal), last_error, UNIQUE (storage_bucket, storage_path)
    as the idempotency boundary. The periodic private-bucket reconciliation sweep is the
    BACKSTOP, not the mechanism, because a queue entry can itself be lost.

A9. ARTIFACT ROLES — DECIDED AS OPEN TEXT PLUS A SERVICE ALLOWLIST. One exported const in
    lib/sync-library/crate-artifact.ts. No enum, no CHECK, because a CHECK still needs a
    migration to extend, which is the whole point of D-18's role model.

A10. ORDERING FIXED IN BOTH PLACES. The assessment schema and its CAS boundary are now inside
     migration 243 (Task 4 section 4.6), and the application-side assessment authority ships at
     rollout step 5, BEFORE admission capture. Revision 5 told the executor in Task 5 that
     Task 7's CAS primitive must already exist and then listed admission at step 5 and
     assessment versioning at step 7. Tasks are NOT renumbered — this plan and the Phase 50
     slice sequence both name them by number, and renumbering to satisfy a table is the more
     dangerous edit. So step order deliberately differs from task order at steps 5-7, stated
     as such in the rollout.

A11. S5d REFERENCE. Already corrected to 244 before this revision, by whoever shipped 7316cdcf
     — so your [MEDIUM] on it was accurate when written and is now stale in that respect. What
     was still open is the class of thing you actually asked for: the generic "Migration 243+"
     floors throughout 50-SLICE-SEQUENCE.md, written before 243/244/245 were allocated, which
     could still be read as a claim on 243. Added an allocation note saying 243 and 245 are
     Phase 50.5, 244 is S5d, and a new slice takes 246 or higher.

PART B — TWO GATES I DID NOT CLOSE, AND WILL NOT PRETEND TO

B1. app/api/admin/deals/route.ts IS FROZEN AND IS THE FIX SITE FOR ONE OF YOUR HIGH FINDINGS.
    You asked for project-derived matched_precleared to be removed from the staff queue AND its
    API (:43-112). C8 says the handback has not happened and "Claude must not edit them", and
    that file is one of the ten. I split the surface: DealsQueue.tsx is editable and must lose
    the filter and the badge; the API half is recorded in the plan as BLOCKED ON HANDBACK.

    I want you to judge whether that split is legitimate or whether I am using your own freeze
    as cover for an incomplete fix. If it is cover, say so plainly.

B2. THE CANONICAL track_id WORDING IS STILL OWNER-GATED. .claude/CLAUDE.md:476 still asks Peter
    to confirm that the commercial identity is crate_song_id after admission. The whole of
    Task 4 rests on that reading. I did not touch his text. My position is that 243 should not
    be written while the canonical sentence contradicts the schema, even if you clear everything
    else. Do you agree, or is that over-caution?

PART C — WHAT I AM NOT CLAIMING

C-a. Task 2 is not done. 7316cdcf is unreviewed and revision 6 does not treat it as complete.
     The six surfaces you proved still live are now in the plan with evidence and per-surface
     falsifiable controls, but they are PLANNED, not built.

C-b. The buyer badge still overloads rights: 'req' in shipped code. Revision 6 specifies a
     distinct withheld state; nothing implements it yet.

C-c. The plan FAILS gsd-tools verify.plan-structure — missing frontmatter field files_modified.
     This is pre-existing: I ran the committed revision 5 through the same validator and got the
     identical single error. I deliberately did not fix it, because files_modified drives
     worktree conflict detection and a partial list for a 15-task plan spanning the buyer, staff
     and migration surfaces would be an incomplete list under a name claiming completeness —
     the label-integrity defect class this project has shipped to production twice. Tell me if
     leaving it absent is the wrong call.

C-d. I have NOT re-verified the dependency audit state today. As of your revision 5 review it
     was: six advisories failed by audit:gate, all high or critical, plus direct npm audit
     reporting nine vulnerabilities including DOMPurify, fast-uri and KaTeX. No dependency file
     has changed since b6c22f83. I am not asserting a current count. It is separate work and a
     red pipeline is not a verdict on this phase.

C-e. I am not asserting a running false-claim total. Revision 5's prompt said twenty-four and
     you then found seven more in revision 5 and that prompt. Count it yourself if it is useful.

WHAT I WANT FROM THIS ROUND

Q1. MAY MIGRATION 243 NOW BE WRITTEN? This is the primary question. If no, I want the remaining
    items as a closed list, the way C2 was — not a direction.

Q2. IS TASK 4 AN IMPLEMENTABLE DATABASE CONTRACT? Walk A1-A9. For each: is the shape right, and
    could a migration author build it without inventing rights, lifecycle or concurrency
    semantics? Your C3 table used Partial / Missing. Use the same form.

Q3. THE FOUR DECISIONS I MADE THAT YOU LEFT OPEN — A2 predecessor, A6 both-halves hold, A8 queue
    over sweep, A9 open text over registry. Each one: correct, defensible, or wrong. And
    separately: did I decide anything that was Peter's to decide rather than mine?

Q4. ATTACK A3. Is cross-song manifest attachment genuinely unrepresentable under those three
    composite FKs, or is there a path through nullable columns, a deferred constraint, an
    ON DELETE SET NULL, or the backfill window where it is still reachable?

Q5. DOES FOLDING ASSESSMENT CAS INTO 243 CREATE A NEW PROBLEM? A10 moves the primitive into the
    migration. I think that removes the ordering trap. Does it introduce a dependency that makes
    243 harder to apply, or make step 5 a bigger first enablement than it looks?

Q6. B1 AND B2 — judge both, as asked above.

Q7. WHAT IS STILL MISSING ENTIRELY from revision 6. Each of your five reviews has found something
    the plan never mentioned. Your C6 list had eight items; I believe revision 6 closes 1, 2, 3,
    4, 6 (specified, not built), 8. That leaves 5 (Task 2 coverage, built) and 7 (owner
    confirmation). Check that arithmetic.

Q8. ANY CLAIM IN REVISION 6 OR IN THIS PROMPT THAT IS FACTUALLY WRONG, with file:line.

Q9. HAS THE WRITE-FREEZE HANDBACK HAPPENED? And the string "Please try again soon" at
    lib/deals/buyer-song-unit-withholding.ts:5-6, which you flagged as a timing promise in your
    own file, is still yours to correct.

CONSTRAINTS unchanged: migrations human-pushed, never `supabase db push`; the ten write-freeze
files are yours; full CI validate is the bar; no jsdom; copy reads like a person in the music
industry with NO DASHES; public repo.

Review only. Do not implement.

RETURN FORMAT: one fenced markdown code block titled
FUNŪN PHASE 50.5 — REVISION 6 REVIEW, with:

  VERDICT — on revision 6, and separately and explicitly on whether 243 may now be written
  Q1-Q9 — answered in order, findings by severity with file:line
  C2 CLOSURE — your eleven items, each marked settled / partial / still open
  REMAINING LIST — if 243 is still refused, the closed list of what is left
  FALSE CLAIMS — anything wrong in revision 6 or this prompt, file:line
