# Codex response — revision 9 review (ninth round)

**Received:** 2026-11-21 · **Prompt:** `CODEX-PROMPT-261121-phase-50.5-rev9-review.md` (`925522a0`)
**Reviewed:** revision 9, commits `78028f03..1651d854`

**Verdict:** **DO NOT EXECUTE** (ninth consecutive). **248 may not be written.** Eighteen false
claims, most of them mine. Six of the fifteen items settled, seven partial, two still open.

**B2(c) IS CONFIRMED YES — the ownership sequence locks us out of migration 250.** This was the
question I raised myself and feared the answer to. After the transfer and the membership revoke, the
migration identity neither owns the evidence tables nor can necessarily `SET ROLE` to their owner,
and 250 has to alter them. **And the sequence cannot even complete as written:** PostgreSQL requires
the new owner to hold `CREATE` on the containing schema, and revision 9 grants
`funun_evidence_owner` no schema privilege at all. So the `ALTER … OWNER TO` can fail even when the
membership grant succeeds. The fix is a tested re-entry procedure — temporary membership with
`SET TRUE`/`INHERIT FALSE`, `SET LOCAL ROLE`, the reviewed alterations, `RESET ROLE`, revoke, re-probe
— proven through the real linked migration identity, not inferred locally.

**A second structural gap, and it is the same shape as the lock-order miss:** migration 247's
`reset_license_checkout` is a **database function** that updates `license_requests` directly. Plan 03
says "reconcile, do not rewrite" and owns no migration, so **no plan can actually impose the
song-first lock order on it**. 248 must `CREATE OR REPLACE` that function. An application route
cannot bind a database function's lock order.

**Verified in source before archiving, all five mine:**

1. **The MIME list is wrong in four ways, and worse than the review says.** `lib/vault/track-audio.ts:6-16`
   holds **nine** MIME strings — `audio/mpeg`, `audio/mp3`, `audio/wav`, `audio/x-wav`, `audio/mp4`,
   `audio/aac`, `audio/flac`, `audio/ogg`, `audio/webm`. I omitted `audio/mp3`, `audio/ogg` and
   `audio/webm`, and **invented `audio/aiff`, which appears nowhere in the file.** I wrote that list
   under the heading "literal" while adding "re-verify when the migration is written" — the hedge is
   what let me skip verifying it there and then. The 52428800 figure is right.
2. **Two conflicting `license_request_hold_decisions` definitions are both live** — revision 8's
   one-row-per-hold at `50.5-01-PLAN.md:885` and revision 9's header at `:919`. I added the second
   and never deleted the first.
3. **The must-SUCCEED probe still demands three decision rows** (`:1303`), contradicting the
   header-plus-coverage model it sits beneath.
4. **`lib/deals/executed.ts` is not in the freeze list**, so plan 03's claim that every file it owns
   is a write-freeze path is false. I added that file myself.
5. **Plan 02 carries four stale statements** from the split: contract "in 249", "steps 5 to 16",
   migration 250 as its own human gate, and task done-conditions that depend on work now in plan 03.
   Plan 03 still says "seven consecutive reviews".

**Q3 answered better than I asked.** The three CAS pointers are sound and no transaction currently
advances two — but *"zero rows means the caller retries"* is insufficient: a lost CAS must **abort
the whole transaction**, never return normally after evidence was already inserted. That is a real
defect in my wording, not a clarification.

**Q4 — the reference-set comments are rejected as an inventory suppressor.** Acceptable as human
context, invalid as evidence that an undeclared path is harmless, because each one still needs
classifying (read-only precedent, invoked unchanged, modified by another plan, frozen, or an actual
undeclared dependency). They move to a `references` section and `files_modified` stays
machine-readable. I had asked directly whether I was reintroducing the crutch. I was.

**Q8 — the sequencing answer changes the plan of record.** `7316cdcf` gets its **own focused review
before 248 is authorized or written**, because the plans treat it as already built and writing the
migration first would make the author depend on unreviewed implementation. Then the handback is
recorded explicitly, then the remaining planning defects, then one final executable-contract review,
and only a clean result authorizes 248.

**Encoding note:** title arrived with UTF-8 mojibake (`FUN≈™N`), normalized. No other content altered.

**Response as received, verbatim, below.**

---

# FUNŪN PHASE 50.5 — REVISION 9 REVIEW

## VERDICT

**Revision 9: DO NOT EXECUTE.**

The four-plan dependency correction is real and substantially better. Revision 9 also correctly replaces the manifest partial index, removes `item_count`, weakens the immutability claim, adds the manifest header, and specifies several previously missing evidence records.

**Migration 248 may not yet be written.**

The refusal is based on remaining executable-contract defects, not presentation:

1. The ownership sequence cannot complete as written because `funun_evidence_owner` is never granted `CREATE` on `public`.
2. The ownership sequence does not provide a safe, tested re-entry procedure for migration 250.
3. The checkout-reset transaction is declared subject to the global lock order but no plan owns the database-function change needed to make that true.
4. The hold schema contains two conflicting decision-table definitions and an obsolete three-decision-row success probe.
5. New evidence tables are omitted from the append-only and privilege boundary.
6. Several same-request relationships remain asserted rather than structurally enforced.
7. The storage MIME transcription is factually wrong.
8. Active cross-plan completion claims remain stale or premature.
9. The production migration ceiling is still unverified.

## OWNERSHIP

### B2(a): Can the migration role grant the owner role to itself?

`GRANT funun_evidence_owner TO CURRENT_USER` is valid PostgreSQL syntax. It is not sufficient proof that it will work through Supabase's linked migration identity.

The executing session must have authority to administer the newly created role. The membership must include permission to `SET ROLE`, because PostgreSQL requires the current migration identity to be able to assume the proposed owner before transferring ownership.

More importantly, PostgreSQL also requires the new owner to have `CREATE` on the containing schema. Revision 9 grants no schema privilege to `funun_evidence_owner`. Therefore the `ALTER TABLE ... OWNER TO funun_evidence_owner` sequence can fail even if the membership grant succeeds.

Evidence:

1. `.planning/phases/50.5-buyer-song-unit/50.5-01-PLAN.md:1181-1199`
2. [PostgreSQL ALTER TABLE ownership requirements](https://www.postgresql.org/docs/current/sql-altertable.html)
3. [PostgreSQL role membership and SET ROLE](https://www.postgresql.org/docs/current/sql-grant.html)

The plan must name and probe both `SESSION_USER` and `CURRENT_USER` through the real linked migration path. It should not assume either is `postgres`. Use the actual verified migration identity, grant the owner role temporary `CREATE` on `public`, grant membership with explicit `SET TRUE` and `INHERIT FALSE`, transfer every object, then revoke temporary membership and schema creation rights.

### B2(b): Does revoking `CREATE` from `service_role` break the application?

Ordinary Next.js and Supabase runtime operations do not require schema `CREATE`. Reads, writes, RPC execution, Storage access, and normal service-role administration use separate privileges.

The revocation can break code that dynamically creates public-schema objects. No such behavior should exist in an application runtime, but Revision 9 has not established that by inspection or a privilege probe.

The revocation is reasonable only after:

1. Inspecting current schema grants.
2. Confirming no runtime path issues DDL.
3. Running required application and RPC controls after the revocation.
4. Confirming migration tooling does not execute as `service_role`.

The plan currently asserts safety without those checks at `50.5-01-PLAN.md:1197-1224`.

### B2(c): Does the sequence lock migration 250 out?

**Yes, as written.**

After ownership transfers and membership is revoked, the migration identity no longer owns the evidence tables and cannot necessarily `SET ROLE` to their owner. PostgreSQL requires table ownership for the alterations migration 250 must perform.

Revision 9 provides no migration-250 reacquisition sequence. Plan 04 merely says to write and apply 250 after its gates at `50.5-04-PLAN.md:79-130`.

Migration 250 needs an explicit procedure that is tested through the real migration identity:

1. Assert the session identity and its authority to administer `funun_evidence_owner`.
2. Temporarily grant membership with `SET TRUE` and `INHERIT FALSE`.
3. `SET LOCAL ROLE funun_evidence_owner`.
4. Perform only the reviewed contract alterations.
5. `RESET ROLE`.
6. Revoke membership again.
7. Re-run ownership, membership, DML, DDL, and must-succeed RPC probes.

If the hosted migration identity cannot perform that sequence, the owner model must be redesigned before 248 is written.

## Q1. MAY MIGRATION 248 NOW BE WRITTEN?

**No.**

High-severity blockers remain in ownership, lock-order implementation, hold evidence, same-request integrity, and append-only coverage. The closed remaining list appears below.

## Q2. OWNERSHIP SEQUENCE

Answered first under **OWNERSHIP**.

Finding severity: **HIGH**.

The immediate failure is the missing `CREATE ON SCHEMA public` grant for the proposed owner. The later failure is the absent migration-250 re-entry sequence. Both must be proven through the linked human migration path rather than inferred locally.

## Q3. THREE CAS POINTERS UNDER ONE LOCK ORDER

**The three-pointer model is sound in principle. It does not presently require one transaction to advance two pointers.**

1. Assessment advance changes only `crate_songs.current_assessment_id`.
2. Approval advance changes only `crate_song_current_approvals`.
3. Manifest freeze reads the approval pointer and changes only `crate_request_current_manifests`.
4. Hold decision advances no pointer. It inserts the decision, coverage, and authority records.

There is therefore no current transaction that can win one CAS and lose another.

The remaining requirement is transactional failure semantics. "Zero rows means another writer won; the caller retries" is insufficient if the function inserted evidence before discovering the lost CAS. A zero-row CAS must raise an exception or otherwise abort the complete transaction. It must never return normally and commit an orphan candidate row.

Evidence: `50.5-01-PLAN.md:837-846`.

Any future operation that advances two pointers must perform both inside one database transaction and abort the whole transaction when either CAS loses.

The global lock order is still **partial**:

1. The plan says all seven transactions follow it at `50.5-01-PLAN.md:696-738`.
2. Migration 247's existing checkout-reset function directly updates `license_requests`.
3. Plan 03 says "reconcile, do not rewrite" at `50.5-03-PLAN.md:165-169`.
4. Plan 03 owns no migration capable of replacing the function.

Migration 248 must explicitly `CREATE OR REPLACE` the reset function so it resolves the song, locks the song first, then re-reads and locks the request. Plan 03 may update callers and tests, but it cannot impose database lock ordering on an unchanged database function.

The concurrency claim also overstates its proof. The plan requires a test for each relevant transaction pairing at `50.5-01-PLAN.md:736-738`, while its final verification lists only four pairings at `50.5-01-PLAN.md:1300`.

## Q4. REFERENCE-SET COMMENTS

**The comments are acceptable as human context but invalid as an inventory suppression mechanism.**

A path can appear in a separate reference section without becoming plan-owned. However, the validator must not treat "REFERENCED, NOT MODIFIED" as automatic evidence that an undeclared path is harmless.

Each referenced path still needs semantic classification:

1. Read-only precedent or evidence.
2. Invoked unchanged during verification.
3. Modified by another named plan.
4. Frozen and blocked.
5. An actual undeclared implementation dependency.

The current wording says the comments exist so the inventory does not identify those paths as omissions. That repeats the earlier methodological problem.

Evidence:

1. `50.5-01-PLAN.md:31-39`
2. `50.5-04-PLAN.md:19-25`

Move these paths to an explicit `references` or context section. Keep `files_modified` machine-readable and limited to actual expected changes.

## Q5. CROSS-PLAN ZERO-READER CHECK

**Yes, it is coherent and belongs in plan 04 as the final contract gate.**

Plans 02 and 03 own removal of their readers. Plan 04 must independently prove that every reader and writer is gone immediately before migration 250 drops anything.

The current specification is still incomplete:

1. It enumerates seven readers but does not enumerate the complete writer set.
2. It does not name the exact command or checker implementation.
3. Plan 04 says to rerun the preflight, but `scripts/preflight-buyer-song-unit.mjs` is owned by plan 01, not plan 04.
4. The checker must fail on executable references, generated SQL, tests that represent live behavior, and dynamic query construction, not merely literal text hits.

Evidence: `50.5-04-PLAN.md:79-105`.

## Q6. FIFTEEN ITEMS

See **FIFTEEN-ITEM CLOSURE** below.

Result: six settled, seven partial, two still open.

## Q7. WHAT IS STILL MISSING ENTIRELY?

### HIGH

1. **A migration-250 owner re-entry contract.** No plan explains how the migration identity regains the ability to alter objects owned by `funun_evidence_owner`.

2. **A database owner for checkout-reset lock-order compliance.** The existing migration-247 function must be replaced by a migration. Plan 03 cannot correct it solely through application routes.

3. **Structural same-request hold coverage.** The coverage table has only `(decision_id, hold_id)`. Nothing stated at `50.5-01-PLAN.md:919-927` proves that the decision and covered hold belong to the same request or song.

4. **Structural contract-to-manifest request identity.** `crate_contract_snapshots` independently constrains request, song, manifest, and assessment at `50.5-01-PLAN.md:1122-1136`, but those constraints still permit a snapshot for request A to name request B's manifest when both requests concern the same song. The snapshot needs a composite FK to a manifest key containing `manifest_id`, `request_id`, and `crate_song_id`.

5. **Complete append-only coverage.** `license_request_hold_decision_holds` and `crate_contract_snapshots` are evidence records, but neither appears in the "complete set" at `50.5-01-PLAN.md:1227-1232`. The list is no longer ten tables.

### MEDIUM

6. **Minimum valid assessment version.** The adjacency checks allow structurally valid nonpositive chains unless `version >= 1` is constrained. Evidence: `50.5-01-PLAN.md:781-820`.

7. **Non-null assessment item conclusions.** `applicability` and `state` are not declared `NOT NULL`, so an item can exist without saying whether it applies or whether it is satisfied. Evidence: `50.5-01-PLAN.md:794-798`.

8. **Signed-read authorization rules.** The plan names a route and TTL but does not define which buyers, artists, or staff may sign review playback, artwork, and delivery masters. A single artifact endpoint needs role-specific authorization before signing.

## Q8. SEQUENCING 7316cdcf AND HANDBACK

`7316cdcf` should receive its own focused implementation review **before migration 248 is authorized or written**.

It changes the baseline that the planning documents treat as already built. Writing 248 first would make the migration author rely on unreviewed implementation and could force the schema to accommodate defects discovered afterward.

Safe sequence:

1. Review commit `7316cdcf` against the findings it claims to close.
2. Record accepted findings, unresolved defects, and affected plan assumptions.
3. Record the write-freeze handback explicitly.
4. Correct Revision 9's remaining planning blockers.
5. Re-review the final executable contract.
6. Author migration 248.
7. Human review and linked migration-ceiling confirmation.
8. Human application of 248.
9. Plans 02 and 03.
10. Plan 04 and migration 250.

The handback is mandatory before plan 03, not merely before its final verification.

## Q9. FACTUALLY WRONG CLAIMS

1. **"All fifteen items have been addressed."** False. Ownership, reset-function locking, append-only coverage, and exact same-request constraints remain open.

2. **"The ownership sequence is complete."** False. The proposed owner lacks required schema `CREATE`, and migration 250 has no re-entry procedure.
   `50.5-01-PLAN.md:1174-1200`

3. **"All seven transactions are bound by the lock order."** False as an executable plan. The checkout-reset database function is not owned by a migration change.
   `50.5-01-PLAN.md:720-738`
   `50.5-03-PLAN.md:165-169`

4. **"Two-session concurrency tests are required per pair."** The requirement is written, but the actual verification enumerates only four pairings.
   `50.5-01-PLAN.md:736-738`
   `50.5-01-PLAN.md:1300`

5. **"Cumulative acceptance is now header plus coverage."** The new definition exists, but the obsolete one-row-per-hold decision definition remains active immediately above it.
   `50.5-01-PLAN.md:885-894`
   `50.5-01-PLAN.md:917-927`

6. **"One human act produces coverage rows."** The final success probe still requires three decision rows.
   `50.5-01-PLAN.md:1303`

7. **"The append-only set is complete."** False. Coverage rows and contract snapshots are omitted.
   `50.5-01-PLAN.md:1227-1232`

8. **"The seven Vault MIME types" are transcribed literally.** False. The source accepts nine MIME strings and seven normalized extensions. It contains `audio/mp3`, `audio/ogg`, and `audio/webm`; it does not contain `audio/aiff`.
   `50.5-01-PLAN.md:1253-1260`
   `lib/vault/track-audio.ts:6-25`

9. **"Tasks 5 to 15 are in plan 02."** False after the four-plan split.
   `50.5-01-PLAN.md:91-104`

10. **"Plan 02 contracts the old columns away in 249."** False. Contract is migration 250 in plan 04.
    `50.5-02-PLAN.md:135-138`

11. **"Plan 02 executes steps 5 to 16."** False after Tasks 15 through 18 moved to plans 04 and 03.
    `50.5-02-PLAN.md:497-500`

12. **"Migration 250 is a second human gate" in plan 02.** False location and stale sequencing. It belongs to plan 04.
    `50.5-02-PLAN.md:513-520`

13. **Task 6's done condition says dual-write is live.** Task 6 explicitly moved the dual-write writers to plan 03, so plan 02 cannot truthfully complete that condition.
    `50.5-02-PLAN.md:208-225`

14. **Task 13 says execution and payment are blocked and that nothing executes without a verified manifest.** Those gates live in plan 03 and cannot be a plan-02 completion condition.
    `50.5-02-PLAN.md:441-473`

15. **"Every file here is one of the ten write-freeze paths."** False. `lib/deals/executed.ts` and the new manifest-gate test are not among the original frozen paths. The later "or a test" wording is closer but still does not cover the nonfrozen library file.
    `50.5-03-PLAN.md:13-32`
    `50.5-03-PLAN.md:54-63`

16. **"Seven consecutive reviews" remain current.** Revision 9 follows eight refused revisions.
    `50.5-03-PLAN.md:34-38`
    `50.5-03-PLAN.md:65-68`

17. **"HEAD has moved ... to 1651d854."** The Revision 9 planning tip is `1651d854`, but repository HEAD at review time is `925522a0ab5133eeeab763630b0c3bedd45cbe4b`, the later prompt/archive commit.

18. **"No application code changed."** True for committed Revision 9 range `78028f03..1651d854`. It is not a statement that the working tree is clean; unrelated and frozen-path changes remain present outside that committed range.

## FIFTEEN-ITEM CLOSURE

1. **Production migration ceiling: STILL OPEN.** The owner-run linked result remains unrecorded.

2. **Custom-owner transfer SQL: PARTIAL.** Concrete SQL exists, but it omits the owner's schema privilege and later migration re-entry.

3. **Honest application threat boundary: SETTLED.** The weaker claim is accurate.

4. **Manifest current pointer: SETTLED in design.** The CAS projection replaces the impossible partial index.

5. **Manifest header and item constraints: PARTIAL.** The core header is much stronger, but cross-record request identity remains incomplete.

6. **Mandatory evidence attribution: SETTLED for the three records explicitly requested.** Quality review, approval, and authority attribution are specified as mandatory.

7. **Assessment adjacency: PARTIAL.** The predecessor triple is sound, but a `version >= 1` constraint and non-null assessment-item conclusions are missing.

8. **Cumulative hold acceptance: PARTIAL.** Header plus coverage is correct, but stale conflicting schema and probes remain, and same-request coverage is not structural.

9. **Global lock order: PARTIAL.** The order is stated; checkout reset has no executable migration owner, and required pair testing is incomplete.

10. **Contract ordering after handback and dual-write: SETTLED.** Plan 04 is correctly last.

11. **Complete `files_modified` declarations: PARTIAL.** The four-plan inventory is improved, but comments are being used as suppression and some cross-plan completion ownership remains inaccurate.

12. **Exact storage contract: PARTIAL.** Size, TTL, route, and path are specified; MIME types and route authorization are not correct or complete.

13. **Contract snapshot: PARTIAL.** The record is specified, but same-request manifest binding and append-only coverage are incomplete.

14. **Stale migration and revision text: STILL OPEN.** Multiple active statements still describe the old split, migration 249, and obsolete task ownership.

15. **Genuinely new revision and validators: SETTLED.** Revision 9 is a real planning delta, and all four structural/frontmatter validators pass.

## REMAINING LIST

1. Record the owner-run linked production migration ceiling.

2. Correct the ownership sequence with verified migration identity, temporary schema `CREATE`, explicit `SET ROLE` capability, exhaustive transfers, and cleanup probes.

3. Specify and test the migration-250 owner re-entry sequence.

4. Make migration 248 replace `reset_license_checkout` so it follows the song-first lock order.

5. Require CAS loss to abort the complete database transaction and expand concurrency coverage to every relevant pairing.

6. Delete the obsolete hold-decision schema and three-decision-row probe.

7. Add structural same-request and same-song constraints for hold coverage, execution authority, and contract-to-manifest binding.

8. Add every evidence table, including coverage and contract snapshots, to append-only triggers, ownership transfers, revokes, and probes.

9. Add `version >= 1` and make assessment-item applicability and state non-null.

10. Correct the `crate-audio` MIME list from source and define artifact-role authorization for signed reads.

11. Give the zero-reader and zero-writer gate an exact checker, command, complete reader set, and complete writer set.

12. Remove stale split, migration, task-completion, and review-count text.

13. Review `7316cdcf` and record the write-freeze handback.

## SEQUENCING

The next round should review `7316cdcf`, not author migration 248.

After that review, record the handback decision explicitly. Then correct the remaining plan defects and perform one final executable-contract review. Only a clean result from that sequence should authorize writing migration 248.

## FALSE CLAIMS

The complete false-claim list is in Q9. The release-significant ones are:

1. The ownership sequence is complete.
2. All seven transactions are executable under one lock order.
3. The append-only set is complete.
4. The storage MIME list matches the Vault source.
5. All fifteen Revision 8 items are closed.
6. Active plan text has been fully swept.
7. Current repository HEAD is `1651d854`.

**Final decision: Revision 9 remains DO NOT EXECUTE. Migration 248 may not be written.**
