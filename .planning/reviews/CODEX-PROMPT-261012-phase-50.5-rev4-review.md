# Codex prompt — revision 4 review (fourth round)

**Sent:** 2026-10-12 · **Answer received** — verdict **DO NOT EXECUTE**, with an authorised executable subset (Tasks 1, 2, 3). See the RESPONSE file.

**Why this exists.** Revisions 1, 2 and 3 all came back DO NOT EXECUTE, each finding a real
blocker including the conflation surviving inside its own fix three times running. Revision 4
(`71442135`) rewrites the plan around `crate_songs.id` as the commercial identity and implements
D-18. Fourth adversarial pass before anything is built.

**New since the last review:** owner adopted **D-17 Copy** and **D-18 capture scope**. Revision 4
is 15 tasks, 16 dark launches, two migrations (expand 243, contract 245).

**Prompt as sent, verbatim, below.**

---

FUNŪN — PHASE 50.5 REVISION 4 REVIEW

Revision 4 is committed at 71442135. You returned DO NOT EXECUTE on revisions 1, 2 and 3.
Assume there is a fourth thing and find it.

WHAT THE OWNER DECIDED SINCE YOUR LAST REVIEW

  D-17 — audio custody is Copy. Adopted, with your counsel caveat carried forward.
  D-18 — capture = one required review_playback artifact at admission; master and instrumental
         copied as CANDIDATES where they exist; stems NOT captured at admission; artifacts a
         deal promises captured and verified BEFORE execution; the licence freezes a delivery
         manifest of exact artifact ids and checksums.

Both are recorded in .planning/deliberations/2026-10-11-the-crate-is-per-song-not-per-project.md.

WHAT I CHANGED, AND WHAT I AM CLAIMING

1. crate_songs.id is the commercial identity. source_track_id and source_project_id are
   nullable provenance, explicitly barred from being the identity or a cascade owner. Every
   buyer and deal record references crate_song_id.

2. 243 is described as BACKWARD COMPATIBLE, not additive. Every new commercial reference is
   nullable. project_license_terms and license_request_tracks survive 243 and are dropped in 245
   only after an automated zero-reader, zero-writer check — because guarding a reader is not
   removing it.

3. The artifact table is one-to-many with a role COLUMN, not a database enum. stems_archive
   exists in 243 even though stems delivery is deferred, so adding stems later is a feature and
   not a migration.

4. Admission is an idempotent storage-and-database saga: copy to a unique immutable Crate path
   with an idempotency key, read back and verify size, type and SHA-256, commit captured song,
   artifacts, initial assessment, admission audit and listing transition in one RPC, expose only
   after the transaction succeeds, queue orphan cleanup on storage-success-DB-failure, plus an
   orphan reaper and integrity audit. Capture reads the BYTES because size is client-reported
   today (stems/route.ts:45).

5. Assessments are immutable versions with previous_assessment_id and a current_assessment_id
   pointer advanced by compare-and-set. Regression is specified per your A5: next read shows
   Clearance required, history preserved, active requests enter clearance hold, execution and
   delivery blocked without reauthorization, an executed licence is never silently rewritten, a
   cached Rights ready does not survive.

6. I inverted the must-fail probe you corrected. Two different buyers requesting the SAME
   captured song must both SUCCEED. What must fail is two songs in ONE request.

7. Task 8 is no longer called pure logic, and rollback is qualified: captured artifacts,
   assessment versions and request snapshots are durable data that survives a code revert.

8. Sixteen dark launches, with your four atomic units named explicitly.

9. OUT OF SCOPE, deliberately: lib/eligibility/direct-overlay.ts (your V1 rank 7) because it is
   partnership eligibility and not The Crate, tracked as a separate task; and V1 ranks 9-15 as
   Vault-side vocabulary.

10. I carried your PROTECTIVE finding into the plan where it cannot be missed: lib/vault/
    readiness.ts is correct about releases, isolate its callers, do not rename it song-shaped.

WHAT I WANT FROM YOU

A1. IS THERE AN EIGHTH CONFLATION? Three revisions running it survived inside its own fix:
    shortlists, then the request, then the identity. Where would it hide now? My candidates: the
    GRAIN of the captured song itself (what if one admission should produce more than one
    captured song, or two admissions the same one); the artifact roles (is artwork really a
    per-song artifact when the source is a project asset with no track_id); the delivery manifest
    (does it name the captured song or something coarser); and the assessment's applicability
    rule, which is where I would put my own money.

A2. DID I IMPLEMENT YOUR CORRECTIONS FAITHFULLY, or only adopt their vocabulary? Check items 1
    through 8 above against what the plan actually says. I have a record of restating a
    correction while leaving the defect in place.

A3. WALK THE OWNER'S NINE BULLETS yourself against revision 4. You marked all nine PARTIAL last
    time. Which are now fully closed, which are still partial, and which are worse than before.
    Do not take my task list as evidence that a bullet is covered.

A4. IS THE 16-STEP ROLLOUT RIGHT? Specifically: step 9 pairs the buyer row with captured playback
    as one enablement because they must name the same artifact. Is that the right boundary, and
    is any OTHER pair in my list wrongly split or wrongly joined? Is step 13 — requests, deals,
    contracts, execution and the manifest — still too big?

A5. IS D-18 IMPLEMENTED CORRECTLY? In particular: is "candidate" a strong enough status to stop a
    captured master being delivered without staff verifying it is the same mix as the reviewed
    file? And is anything about stems MISSING from 243 that would force a second migration when
    stems delivery is eventually built? You listed eight conditions for safe deferral; say which
    of the eight revision 4 actually satisfies.

A6. ARE MY OUT-OF-SCOPE CALLS DEFENSIBLE? direct-overlay has commercial consequences and I have
    pushed it to a separate task. V1 ranks 9-15 are deferred. Is anything in those groups
    actually load-bearing for 50.5, such that deferring it leaves this phase incoherent?

A7. WHAT IS STILL MISSING ENTIRELY? Not wrong — absent. The last three reviews each found
    something the plan never mentioned: the request table, playback, the captured identity.

A8. ANY CLAIM IN REVISION 4 THAT IS FACTUALLY WRONG, with file:line. My running total in this
    phase is fifteen.

A9. IF IT IS STILL NOT EXECUTABLE, NAME THE SMALLEST SUBSET THAT IS. Four revisions in, nothing
    has shipped from this phase except withholding, and the owner has been carrying every round.
    If the whole plan cannot start, say which tasks could start today behind the write freeze
    without risking a wrong migration or a wrong deploy — or say plainly that none can and why.

CONSTRAINTS unchanged: migrations human-pushed, never `supabase db push`; the ten write-freeze
files are yours until handback — tell me if that handback has happened; full CI validate; no
jsdom; copy reads like a person in the music industry with NO DASHES; public repo.

Review and design only. Do not implement.

RETURN FORMAT: one fenced markdown code block titled
FUNŪN PHASE 50.5 — REVISION 4 REVIEW, with:

  VERDICT — EXECUTABLE / EXECUTABLE WITH CHANGES / DO NOT EXECUTE
  A1-A9 — answered in order, findings by severity with file:line
  NINE BULLETS — your own walk, each marked closed / partial / not covered
  EXECUTABLE SUBSET — what can start today, or why nothing can
  FALSE CLAIMS — anything wrong in revision 4 or in this prompt, file:line
