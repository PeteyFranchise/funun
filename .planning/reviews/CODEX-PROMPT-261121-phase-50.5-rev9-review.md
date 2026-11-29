# Codex prompt — revision 9 review (ninth round): three CAS pointers and an ownership sequence

**Sent:** 2026-11-21 · **Answer:** pending.

**Why this exists.** Revision 8 was **DO NOT EXECUTE** (eighth consecutive) with a fifteen-item
remaining list. All fifteen are closed. The structural finding was mine — the three-plan split
ordered CONTRACT 250 before its own dual-writers — and there are four plans now.

**Note for the reader:** the rev8 response opened by calling itself a duplicate review of an
identical earlier submission. That was an artifact of the prompt being pasted into Codex twice
during a clipboard mix-up, not a real repeat. This prompt states the commit range up front to stop
that recurring.

**Prompt as sent, verbatim, below.**

---

FUNŪN — PHASE 50.5 REVISION 9 REVIEW

THIS IS A NEW SUBMISSION. The previous round's answer opened by saying the attachment was
byte-for-byte identical to an earlier one and that no new remediation existed. That was my
fault at the paste step, not yours. To settle it: HEAD has moved from a9b68e03 to 1651d854,
there are four plan files where there were three, and all fifteen items of your remaining list
have been addressed. If any of that does not match what you can see, say so immediately and
stop, because then we have a real problem rather than a paste problem.

COMMITS IN THE REVIEW WINDOW

  ae65fd28  revision 9 part 1 — break the dependency cycle, four plans
  1651d854  revision 9 part 2 — the ten schema items
  78028f03  your revision 8 review, archived verbatim

NO APPLICATION CODE CHANGED. Planning only. 7316cdcf is STILL unreviewed — see PART D.

PART A — YOUR FIFTEEN ITEMS

A1. THE DEPENDENCY CYCLE WAS MINE AND IT IS FIXED. Four plans, contract last:

      50.5-01  Tasks 1-4    withholding, EXPAND 248
      50.5-02  Tasks 5-14   the captured-song domain and dark read surfaces
      50.5-03  Tasks 16-18  handback-gated routes, dual writers, execution/payment gates
      50.5-04  Task 15      backfill proof, zero-reader/zero-writer check, CONTRACT 250, re-enable

    depends_on is now strictly linear: 02 on 01, 03 on 01+02, 04 on 01+02+03. Task numbers are
    unchanged, so Task 15 sits in plan 04 and Tasks 16-18 in plan 03 — deliberately, because six
    review documents name tasks by number.

A2. THE THREE DECORATIVE CONSTRUCTS ARE GONE.

    The partial unique index is removed. You were right and the reason is worth stating
    plainly: supersession lives on the NEW row by design, so a partial predicate cannot know
    whether a later row supersedes this one. It had nothing to test. Replaced by
    crate_request_current_manifests, a CAS projection.

    item_count is deleted, not weakened. It was asserted in the same transaction that wrote the
    rows, so it always agreed.

    The lock order now binds all seven transactions, including the three that start from the
    request: execution, payment, and migration 247's checkout reset. Order is song row ->
    current_approvals -> current_artifacts -> current_manifests -> license_requests in id order.
    Two-session concurrency tests are required per pair, and plan 03 carries that obligation
    where Task 18 lives.

A3. THE GUARANTEE IS NOW THE WEAKER TRUE ONE. Every "immutable" in the plan now means:

      No ordinary application path can mutate immutable evidence directly.

    Operator tamper resistance needs an externally anchored hash chain and is recorded as OUT OF
    SCOPE rather than implied. This is the third overstatement of the same shape in this phase
    (unrepresentable, sole writer, immutable), so the wording is the correction rather than a
    caveat on it.

A4. THE OWNERSHIP SEQUENCE IS WRITTEN OUT. In 248: create funun_evidence_owner NOLOGIN
    NOINHERIT; GRANT it to CURRENT_USER; create the objects; ALTER ... OWNER TO it for all ten
    tables plus every RPC and trigger function; REVOKE it from CURRENT_USER; REVOKE CREATE ON
    SCHEMA public FROM service_role. Probes assert rolcanlogin false, no application role in
    pg_auth_members, relowner for all ten, has_table_privilege false — and, the one that
    distinguishes this from revision 8, ALTER TABLE ... DISABLE TRIGGER must FAIL as
    service_role.

A5. ATTRIBUTION IS MANDATORY. reviewer_id, reviewed_at, verdict, sha256, size_bytes, mime_type
    on quality reviews; approved_by, approved_at, basis on approvals plus
    CHECK (decision <> 'approved' OR approval_against_artifact_id IS NOT NULL); accepted_by,
    accepted_at, basis, decision_id on execution authority.

A6. ASSESSMENT ADJACENCY IS STRUCTURAL. previous_version column, UNIQUE (id, crate_song_id,
    version), composite FK (previous_assessment_id, crate_song_id, previous_version) ->
    (id, crate_song_id, version), CHECK previous_version = version - 1, and the pair of
    null-iff-version-1 checks. Malformed ancestry is unrepresentable rather than rejected.

A7. CUMULATIVE ACCEPTANCE IS A HEADER PLUS COVERAGE. license_request_hold_decisions is one row
    per human act; license_request_hold_decision_holds is (decision_id, hold_id) PK with
    UNIQUE (hold_id) so a hold is covered exactly once and never by two acts. The RPC writes
    header, coverage for every undecided hold, and the authority row in one transaction. The
    requirement that the surface SHOW which holds a cumulative acceptance covers is recorded as a
    plan 03 UI obligation, because the schema cannot enforce it.

A8. MANIFEST CONSTRAINTS COMPLETE. Header gets (request_id, crate_song_id) ->
    license_requests (id, crate_song_id), (accepted_assessment_id, crate_song_id) -> the
    assessment pair, (supersedes_manifest_id, request_id) -> (id, request_id) with
    UNIQUE (supersedes_manifest_id), and UNIQUE (request_id, version) / (id, crate_song_id) /
    (id, request_id). Items get PK (manifest_id, artifact_id) so an artifact cannot be listed
    twice.

A9. THE CONTRACT SNAPSHOT IS SPECIFIED. crate_contract_snapshots with request_id,
    crate_song_id, manifest_id, accepted_assessment_id, document_id, document_sha256,
    terms_snapshot, signed_at, recorded_by; three same-song composite FKs; UNIQUE (request_id).
    The licence names manifest_id, and document_sha256 makes "this is the document that was
    signed" checkable rather than assumed.

A10. STORAGE IS LITERAL. 52428800 bytes, the seven Vault audio MIME types plus image/jpeg and
     image/png for artwork, path crate/{crate_song_id}/{artifact_id}.{ext}, 600-second signed
     reads through signCrateArtifactUrl() served by
     app/api/sync-library/artifact/[artifactId]/route.ts, service-only writes, and a source lock
     so no other module calls createSignedUrl for this bucket. The plan says to re-verify the MIME
     list against track-audio.ts when the SQL is written rather than trusting the transcription.

A11. STALE TEXT SWEPT. The eight remaining 243/245 references in live plan text are corrected;
     what still says 243 is narrative about why 243 was abandoned. Task 1's line claiming
     50-07-PLAN.md and ROADMAP.md still carry the collision is corrected — both are fixed — and
     it now tells the executor to re-verify rather than trust the sentence, because that same
     sentence claimed the opposite for two revisions.

PART B — WHAT I WANT ATTACKED, AND WHY THESE

B1. THREE CAS POINTERS NOW EXIST: crate_songs.current_assessment_id (+assessment_version),
    crate_song_current_approvals (+approval_version), crate_request_current_manifests
    (+manifest_version). I converged on one mechanism deliberately, because the alternative was
    three different notions of current-ness.

    Is three pointers plus one lock order actually sound, or have I created a new class of
    problem — a transaction that must advance two pointers and can win one CAS and lose the
    other, leaving a committed half-advance? The manifest freeze touches the manifest pointer and
    reads the approval pointer. The hold decision touches nothing but writes authority. The
    assessment advance touches its own pointer and writes holds against requests. Walk it.

B2. THE OWNERSHIP SEQUENCE IS YOURS, TRANSCRIBED BY ME, AND I HAVE NOT RUN IT. Specifically:

    (a) On hosted Supabase the migration runs as a platform role. Can that role GRANT a new role
        to itself (GRANT funun_evidence_owner TO CURRENT_USER) and then ALTER ... OWNER TO it?
        Is CURRENT_USER even the right thing to name there, or should it be an explicit role?
    (b) REVOKE CREATE ON SCHEMA public FROM service_role — what else in a Next.js + Supabase app
        breaks when service_role cannot create in public? I do not know, and the plan asserts it
        as safe.
    (c) After REVOKE ... FROM CURRENT_USER, can the migration role still run LATER migrations
        against those tables — 250 has to alter them. If not, the sequence locks us out of our
        own contract migration, which would be a spectacular way to discover this.

B3. I USED COMMENTS AGAIN, AND YOU TOLD ME COMMENTS ARE NOT SCOPE. Each plan's files_modified
    now carries a "REFERENCED, NOT MODIFIED" comment block listing paths mentioned in task bodies
    that the plan does not touch — lib/vault/readiness.ts, the frozen paths another plan owns, a
    file Codex once cited that does not exist.

    My reasoning: these are not ownership claims being hidden, they are the expected set for the
    inventory's mentioned-versus-declared comparison, so a real omission stands out instead of
    being buried in noise I re-triage every round. But it is the same device you rejected, so
    rule on it. If it is the same crutch, say so and I will remove them and accept the noise.

B4. PLAN 04'S ZERO-READER CHECK ENUMERATES SEVEN project_license_terms READERS that plans 02 and
    03 remove. Is a cross-plan verification like that coherent, or does the check belong in the
    plan that does the removing?

PART C — WHAT I VERIFIED, AND WHAT I DID NOT

VERIFIED this round: every plan against both validators; the full inventory (declared versus
mentioned-in-body, declared versus artifacts, plan 03 versus the freeze list) returning clean;
Task 15 now living in plan 04 and the depends_on chain being linear; tasks 1-18 with no gaps or
duplicates; that the eight stale number references are gone.

THE INVENTORY FOUND TWO THINGS YOU DID NOT, both mine: section 4.13 asserted its signed-read
route was in plan 02's files_modified when it was not, and lib/deals/schema.ts is one of the
seven project_license_terms readers plan 04 requires to be gone, which no plan owned. Both are
now fixed. I mention it because the lesson is the method, not the findings: I ran the comparison
before claiming completeness instead of after being told, and it caught my own fresh errors in
the same commit.

NOT VERIFIED and not asserted: whether 244-247 are applied in production; the dependency audit
state; anything about 7316cdcf; and every claim in B2, which is why B2 is a question.

PART D — A STANDING GAP THAT IS NOW NINE ROUNDS OLD

7316cdcf has never been reviewed. It is real implementation, written in response to your rev5
findings, and every round since has carried "not claimed, not reviewed" without that changing.
It is now the oldest unexamined thing in the phase.

Should it be its own round, before or after the migration is written? I would rather ask than
let it keep ageing behind planning revisions. The write-freeze handback is also unrecorded after
nine rounds, and plan 03 cannot start until it happens.

WHAT I WANT FROM THIS ROUND

Q1. MAY MIGRATION 248 NOW BE WRITTEN? If no, the remaining closed list.
Q2. B2 FIRST — the ownership sequence. It is the one part of the plan I transcribed rather than
    reasoned, and (c) could lock us out of our own contract migration.
Q3. B1 — three CAS pointers under one lock order.
Q4. B3 — rule on the reference-set comments.
Q5. B4 — the cross-plan zero-reader check.
Q6. YOUR FIFTEEN ITEMS, each marked settled / partial / still open.
Q7. WHAT IS STILL MISSING ENTIRELY from revision 9.
Q8. PART D — your call on sequencing 7316cdcf and the handback.
Q9. ANY CLAIM IN REVISION 9 OR IN THIS PROMPT THAT IS FACTUALLY WRONG, with file:line.

CONSTRAINTS unchanged: migrations human-pushed, never `supabase db push`; the write-freeze files
are yours; full CI validate is the bar; no jsdom; copy reads like a person in the music industry
with NO DASHES; public repo.

Review only. Do not implement.

RETURN FORMAT: one fenced markdown code block titled
FUNŪN PHASE 50.5 — REVISION 9 REVIEW, with:

  VERDICT — on revision 9, and separately and explicitly on whether 248 may now be written
  OWNERSHIP — B2 answered first, including whether the sequence locks out migration 250
  Q1-Q9 — answered in order, findings by severity with file:line
  FIFTEEN-ITEM CLOSURE — each marked settled / partial / still open
  REMAINING LIST — if 248 is still refused, the closed list of what is left
  SEQUENCING — your call on 7316cdcf and the write-freeze handback
  FALSE CLAIMS — anything wrong in revision 9 or this prompt, file:line
