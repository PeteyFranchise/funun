# Codex prompt — revision 7 review (seventh round): the manifest, re-armed

**Sent:** 2026-11-20 · **Answer:** pending.

**Why this exists.** Revision 6 was **DO NOT EXECUTE** (sixth consecutive) with **eleven false
claims**, and the centrepiece was wrong: the delivery-manifest invariant I called "unrepresentable"
was bypassable via PostgreSQL MATCH SIMPLE null semantics. Revision 7 closes ten of the
twelve-item list, including the two owner decisions, and splits the plan so both halves validate.

**Prompt as sent, verbatim, below.**

---

FUNŪN — PHASE 50.5 REVISION 7 REVIEW

Six consecutive DO NOT EXECUTE. Last round you broke my central claim by asking what happens
when a composite FK column is NULL, and you were right. Ten of your twelve items are now
addressed. Assume there is a seventh thing, and assume it is in the part I am most confident
about, because that is where it was last time.

COMMITS IN THE REVIEW WINDOW

  a87ec0d5  owner confirms crate_song_id; .claude/CLAUDE.md canonical sentence updated
  9b29a201  D-20 — clearance holds, release and reauthorization (owner answers)
  403d87a0  revision 7 — the schema contract corrections
  2c6db062  split the plan at the migration gate; both halves validate
  50e78d49  your revision 6 review, archived verbatim
  ee61f518  the revision 6 prompt

NO APPLICATION CODE CHANGED. Planning, canon and state only. 7316cdcf is still unreviewed and
I am still not claiming it.

PART A — YOUR TWELVE-ITEM LIST, ITEM BY ITEM

A1. OWNER CONFIRMED crate_song_id (item 1). .claude/CLAUDE.md's canonical sentence now reads
    "one exact recording, identified by crate_song_id once Funūn staff admit it". The superseded
    track_id wording is KEPT in the reconciliation note, not deleted. Owner's words: "confirmed,
    update the canonical sentence based on codex answer we will go with what codex said."

    While there I found and closed a second stale spot you did not flag: the D-16 paragraph still
    said "Open, owner's call: whether capture means The Crate holds its own copy of the master or
    a pinned reference. Do not guess it." D-17 answered that on 2026-10-12 — custody is COPY, not
    retain. It sat marked open in canon for five weeks after the decision closing it. Task 4's
    artifact model assumes copying, so anyone reading that paragraph literally would have thought
    the schema rested on a guess.

A2. MIGRATION LEDGER (item 2). You were right and I verified it myself rather than taking the
    report: origin/main carries 244_verified_signup_claim_sentinel,
    245_release_documents_private_bucket, 246_email_suppressions, 247_reset_license_checkout, and
    origin/main is NOT an ancestor of this branch. The note I added to PREVENT collisions
    asserted a colliding allocation.

    Re-scanned every local and remote ref, every worktree filesystem, and untracked files. 243 is
    free everywhere and is retained. S5d moves 244 -> 248. The contract migration moves
    245 -> 249. 50-SLICE-SEQUENCE.md corrected.

    TWO THINGS I WANT YOU TO CHECK HERE.

    (a) I kept 243 on your guidance ("keep 243 only if still free"), which means it applies OUT
        OF NUMERIC ORDER relative to 244-247. I argued replay safety rather than assuming it: 243
        only touches tables predating all four (license_requests, buyer_shortlists,
        selects_tracks, tracks) and creates new ones, and none of 244-247 depend on anything 243
        creates, so a from-scratch filename-order replay and an incremental apply reach the same
        schema. Check that reasoning. If it is wrong, 243 should move to 250 and I would rather
        hear that now than after it is written.

    (b) I read all four migrations and TWO bear on this plan, which revision 6 mentioned neither
        of. 245 is the precedent that a private bucket must be provisioned BY MIGRATION or every
        production write fails silently — directly relevant to 4.11's crate-audio bucket, and it
        also moved uploadSignedPdf to the service client. 247 adds deal payment states Task 13
        must reconcile with: it moves a deal from awaiting_payment/creating_payment back to unpaid
        and clears the stored session id, url, fingerprint and claim lease. ASK: what else in
        those four changes a premise this plan still holds? I read their headers and the
        statements that mention license_request/shortlist/selects/buckets. I did not read all four
        in full.

    Also: 247_reset_license_checkout.sql:4 is itself marked HUMAN-GATED, so main containing it
    does not prove production has run it. I have recorded that the applied ceiling needs owner
    confirmation before anything is applied. I cannot query production.

A3. THE MANIFEST, RE-ARMED (items 3, 4, 6). Four identity columns NOT NULL — request_id,
    crate_song_id, artifact_id, approval_id — plus role and sha256_at_bind. ON DELETE SET NULL
    forbidden anywhere in the chain. Constraints must exist and be VALIDATED before any manifest
    row is written, because NOT VALID checks new writes but leaves pre-existing rows unchecked.

    Four composite FKs, not three:

      1. (request_id,  crate_song_id)        -> license_requests        (id, crate_song_id)
      2. (artifact_id, crate_song_id, role)  -> crate_song_artifacts    (id, crate_song_id, role)
      3. (approval_id, artifact_id)          -> crate_artifact_approvals (id, artifact_id)
      4. (approval_id, crate_song_id)        -> crate_artifact_approvals (id, crate_song_id)

    FK 2 is three columns now, which also closes your current-artifact-pointer finding: the
    pointer table's FK is (artifact_id, crate_song_id, role) so a (song, review_playback) pointer
    cannot name that song's artwork. crate_song_artifacts gains UNIQUE (crate_song_id, id, role).

    I am NOT claiming "unrepresentable" again. I am claiming the specific row you constructed,
    (R, NULL, X, P), is now refused by NOT NULL. Tell me what the next row is.

A4. THE DELIVERY PREDICATES (item 4). You listed five holes: rejected approvals, non-verified
    artifacts, role mismatch, checksum mismatch, superseded approvals. Role is now structural via
    FK 2. The other four are not expressible as a plain FK, so they live in a transactional
    manifest-freeze RPC which asserts verified status, asserts decision = 'approved' and not
    superseded, and COPIES sha256_at_bind from the artifact row rather than accepting a caller
    value, so a mismatch cannot be expressed.

    THIS IS THE CLAIM I LEAST TRUST AND I WANT IT ATTACKED FIRST. It has the same shape as the
    one that broke last round: a guarantee that depends on an enforcement I have asserted rather
    than proven. Specifically:

    (a) I say the freeze RPC is "the ONLY writer of crate_delivery_manifest_items — INSERT is
        revoked from every other role". Is that actually achievable? This house has already
        shipped a column-level REVOKE that was a no-op over a live table grant, and service_role
        is the role the application uses. Can a SECURITY DEFINER function genuinely be the sole
        writer of a table, or is that another fake control?

    (b) Same question about append-only. I replaced revision 6's grant posture — which exempted
        service_role, the one role that matters — with an UNCONDITIONAL BEFORE UPDATE OR DELETE
        trigger on crate_quality_reviews, crate_artifact_approvals,
        crate_clearance_assessments and crate_song_events. No GUC check, no role check, because
        this house also shipped a SECURITY DEFINER guard whose GUC comparison evaluated NULL and
        never fired. But can a role with table ownership simply ALTER TABLE ... DISABLE TRIGGER?
        If so, say what the real enforcement is.

A5. APPROVAL SUPERSESSION DIRECTION (item 5). Corrected. The field is now
    supersedes_approval_id on the NEW row, with composite FK
    (supersedes_approval_id, artifact_id) -> (id, artifact_id) so a supersession stays on the same
    artifact and transitively the same song. Revision 6 had superseded_by_approval_id on the OLD
    row, which meant populating it required UPDATEing a row the plan called append-only — the
    field was either unusable or the immutability was a lie.

A6. ASSESSMENTS (item 7). Exact shapes now. crate_clearance_assessments: UNIQUE
    (crate_song_id, version); UNIQUE (id, crate_song_id); composite FK
    (previous_assessment_id, crate_song_id) so a version's predecessor is same-song;
    CHECK (previous_assessment_id IS NULL) = (version = 1); append-only by the 4.1 trigger.
    crate_clearance_assessment_items keyed (assessment_id, requirement_key), append-only with its
    parent. The CAS is an explicit RPC: UPDATE ... WHERE id = $song AND assessment_version =
    $expected, zero rows meaning the caller lost and must retry. Version insert, CAS and hold
    placement are ONE transaction.

A7. HOLDS AND REAUTHORIZATION — D-20, AND IT DELETED A DESIGN QUESTION (item 8).

    You said this was Peter's call and you were right. He answered: staff may release a
    regression hold WITH A RECORDED REASON; a human accepts an improved assessment; all four live
    stages are eligible (submitted, in_negotiation, terms_agreed, contract — never closed_won,
    already bound, nor closed_lost). His reason for including contract: a contract out for
    signature is the window where a signature can land on rights that stopped being true.

    THE CONSEQUENCE IS A SIMPLIFICATION, AND I WANT YOU TO CHECK IT RATHER THAN ACCEPT IT.
    Because both answers keep a human in the loop, the system never has to adjudicate whether a
    clearance change was better or worse — only that it moved. So there is ONE mechanism: any CAS
    advance holds every live request on that song, and a human then records either a release or
    an acceptance. Your "rule deciding whether a transition is a regression" is therefore NOT
    NEEDED rather than unspecified. Is that sound, or have I traded a specification gap for a
    worse one — e.g. a buyer-visible pause on every improvement, or hold churn on a song under
    active evidence collection?

    license_request_holds: UNIQUE (request_id, triggering_assessment_id) as the retry idempotency
    boundary you asked for; same-song composite FKs; CHECK that released_at, released_by and
    release_reason are all set or all null, so a release cannot be half-recorded; a reason is
    MANDATORY, which is the entire control on the authority D-20 grants. Eligibility is in the
    RPC against the four stages, not a trigger on every request.

    license_request_execution_authority: id, request_id, crate_song_id,
    accepted_assessment_id, accepted_by, accepted_at, basis. Append-only, same-song composite
    FKs, UNIQUE (request_id, accepted_assessment_id). EXECUTION COMPARES AGAINST THIS, never
    against the submission snapshot, which stays immutable as the record of what the buyer saw.
    That is your fix for the bricking case, adopted as written.

A8. LIFECYCLE AND ORPHANS (item 9). Transition graph enforced in the advance RPC: draft ->
    exposed|withdrawn; exposed -> withdrawn|superseded; withdrawn -> exposed|superseded;
    superseded terminal. Re-admission is never a transition — it creates a new captured song
    naming its predecessor. crate_song_events gains lifecycle_version_after with UNIQUE
    (crate_song_id, lifecycle_version_after), one event per advance, so log and projection cannot
    silently disagree.

    Orphans gain lease_generation. Acquiring bumps it; every completion is conditional on the
    generation handed out, so a fenced worker's zero-row update tells it to discard its result
    rather than record it. At 5 attempts the row goes failed_terminal and is never leased again;
    terminal rows are an alert, not a silent grave. The reconciliation sweep owns terminal rows
    and anything the queue never learned about.

A9. THE HASHING BOUNDARY (item 10). Settled as you prescribed, because revision 6 contradicted
    itself and the RPC version was impossible. Trusted server application code copies the object,
    reads the copied bytes back and computes the digest. The RPC then, in one transaction,
    compares that digest against the immutable crate_quality_reviews.sha256, refuses on mismatch,
    and commits. The RPC never reads Storage.

A10. THE SPLIT (item 11). You judged omitting files_modified the wrong call and prescribed
     enumerate-or-split. Both were needed.

     50.5-01-PLAN.md is Tasks 1-4, ending at the migration gate. 50.5-02-PLAN.md is Tasks 5-15.
     Both now pass verify.plan-structure AND frontmatter.validate; revision 6 passed neither.

     files_modified is DERIVED from each task's own <files> declaration, not invented, with the
     seven entries revision 6 left as prose resolved to real paths — "the admit route" is
     app/api/sync-library/admin/[listingId]/route.ts, "the quality route" is that directory's
     quality/route.ts, "the artist authoring surface" is
     app/(artist)/vault/[projectId]/rights/page.tsx. lib/deals/terms-match.ts and
     lib/deals/delivery-manifest.ts are confirmed not to exist yet.

     Codex-owned paths are listed in BOTH files as explicitly EXCLUDED comments rather than
     omitted, so the collision stays visible: the matched_precleared API half in plan 01, and Task
     6's dual-write plus Task 13's execution and payment gates in plan 02.

     Task numbers are unchanged; plan 02 starts at Task 5. Cost recorded rather than hidden: six
     archived reviews cite 50.5-01-PLAN.md line numbers that now resolve into plan 02 at
     different offsets. I did not rewrite the archives — they are evidence of what was said when
     it was said — and plan 01 carries a note to resolve such citations by task number.

     ASK: is files_modified now honest, and is the excluded-comment convention right or is it a
     way of appearing to disclose while still not covering the surface?

PART B — ITEM 12, UNCHANGED AND NOT CLAIMED

7316cdcf has never been reviewed. The matched_precleared API half, Task 6's dual-write and Task
13's execution and payment gates all sit in your ten paths. Both timing promises are in your file:
"Please try again soon" at buyer-song-unit-withholding.ts:5-6 and Retry-After: 3600 at :20-23.
Four HIGH findings on live project-shaped identity remain open in shipped code.

PART C — WHAT I VERIFIED MYSELF, AND WHAT I DID NOT

Last round two of my eleven false claims came from carrying YOUR previous findings forward as
present-tense state without reading the code. So:

VERIFIED in source this round: origin/main's migration set and its non-ancestry; rightsWithheld
IS implemented at catalog-query.ts:525 and catalog.ts:546 with a falsifiable negative control at
buyer-song-unit-withheld.test.ts:139-152, so my revision 6 prompt's claim that the badge still
overloads 'req' was false; 50-SLICE-SEQUENCE.md:523 had already been corrected to 244 by 7316cdcf,
which I confirmed with git log -S rather than assuming; D-17's existence and wording; that
terms-match.ts and delivery-manifest.ts do not exist.

NOT VERIFIED and not asserted: whether 244-247 are applied in production; the current dependency
audit state; anything about 7316cdcf beyond the two facts above. I did not run CI — this window is
documentation only.

WHAT I WANT FROM THIS ROUND

Q1. MAY MIGRATION 243 NOW BE WRITTEN? If no, the remaining closed list.

Q2. ATTACK A4 FIRST — the freeze RPC as sole writer, and the trigger as append-only enforcement.
    Both are guarantees I asserted rather than proved, which is exactly the shape of last round's
    failure. Can a SECURITY DEFINER function be the only writer of a table? Can an owner role
    disable a trigger?

Q3. THEN ATTACK A3. (R, NULL, X, P) is refused by NOT NULL. What is the next row?

Q4. A2(a) — is 243 applying out of numeric order relative to 244-247 acceptable, or should it move
    to 250? And A2(b) — what else in those four migrations invalidates a premise this plan holds?

Q5. D-20's one-mechanism simplification (A7). Sound, or did I trade one gap for a worse one?

Q6. THE SPLIT (A10). Is files_modified honest, and is the excluded-comment convention disclosure
    or theatre?

Q7. YOUR TWELVE-ITEM LIST, each marked settled / partial / still open.

Q8. WHAT IS STILL MISSING ENTIRELY from revision 7.

Q9. ANY CLAIM IN REVISION 7, IN THE CANON EDIT, IN D-20, OR IN THIS PROMPT THAT IS FACTUALLY
    WRONG, with file:line.

CONSTRAINTS unchanged: migrations human-pushed, never `supabase db push`; the ten write-freeze
files are yours; full CI validate is the bar; no jsdom; copy reads like a person in the music
industry with NO DASHES; public repo.

Review only. Do not implement.

RETURN FORMAT: one fenced markdown code block titled
FUNŪN PHASE 50.5 — REVISION 7 REVIEW, with:

  VERDICT — on revision 7, and separately and explicitly on whether 243 may now be written
  Q1-Q9 — answered in order, findings by severity with file:line
  TWELVE-ITEM CLOSURE — each marked settled / partial / still open
  REMAINING LIST — if 243 is still refused, the closed list of what is left
  FALSE CLAIMS — anything wrong in revision 7, the canon edit, D-20 or this prompt, file:line
