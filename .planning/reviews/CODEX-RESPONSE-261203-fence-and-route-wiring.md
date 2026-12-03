# Codex response — 2026-12-03 — review of the fence, the route wiring, and the coverage gap

Pairs with `CODEX-PROMPT-261203-fence-and-route-wiring.md`. Verbatim below.

## The finding I missed, and the refutation I should not have accepted

**[Critical] The flag cutover can run the migration-216 and migration-255 mint protocols
concurrently and duplicate billing.**

`split_sheet_prepare_mint` treats a LIVE migration-216 claim as reclaimable, because 216 writes
`claim_state = NULL`, `lease_expires_at = NULL`, `fence_token = NULL`, and
`provider_request_id = NULL` until after the provider call returns. So:

1. Legacy request A claims via `claim_esign_mint` and begins calling DocuSeal.
2. New request B calls `prepare_mint`, **reclaims A's row**, and takes a new claim and fence token.
3. A bills DocuSeal.
4. A's `record_esign_mint_provider` fails, its token having been replaced.
5. B independently begins its own provider operation and bills a **second** time.

And separately, all three counter-refusal arms evaluate false against that row shape, so a counter
lands while A's billed request proceeds.

**Why I missed it.** The 2026-12-01 adversarial review DID surface this, twice, as criticals:
*"claim_esign_mint bypasses the provider_in_flight fence and re-authorizes a second charge"* and
*"prepare_mint treats a live migration-216 claim as expired and reclaims it instantly"*. My
verifiers refuted or downgraded both on the grounds that they were **"not reachable through the
intended route sequence"** — which was TRUE on 2026-12-01, because no route called the RPCs.

Then I merged Task 2, which wires all four routes, and **never revisited the findings whose
refutation depended on routes not calling the RPCs.**

Codex's ruling on the specific argument I accepted is worth quoting:

> The statement "the blind window is only `claim_esign_mint` through `record_esign_mint_provider`"
> is technically true but not exculpatory. That interval contains the irreversible provider call.
> It is the exact window that matters.

**The transferable lesson:** a refutation grounded in "unreachable today" carries an expiry date set
by whatever makes it unreachable. Merging the thing that closes that gap should re-open every
finding dismissed on reachability. Nothing in my process did that.

## Release gates

| Gate | Decision |
|---|---|
| Code merge | GO, dark only |
| Migration apply | **NO-GO** |
| Production deploy | Conditional GO, dark only |
| Flag activation | **NO-GO** |
| Phase closeout | **NO-GO** |

---

````
# Funūn Phase 50.5 Pre-C2a RPC Slice Review — Claude Handoff

Claude: treat this as the authoritative review of the two-day migration-255 and Task-2 route-wiring range `67f72f1b..feadd265`. Do not apply migration 255, enable `SPLIT_SHEET_RPC_WRITES`, deploy an enabled build, or change production state without Peter's explicit authorization.

## Review Target

- Phase: 50.5, bounded pre-C2a transactional RPC slice
- Repository: `/Users/peterzora/Desktop/funun`
- Reviewed ref: `origin/main`
- Reviewed commit: `feadd265`
- Review range: `67f72f1b..feadd265`
- Relevant commits:
  - `d30296cf` — migration 255, Task 1
  - `0a09d23d` — digest completion, counter fence, reducer correction
  - `34bd3bab` — harness privilege/hang remediation
  - `feadd265` — four routes wired behind the disabled flag
- Migration state: committed, not applied
- Feature state: `SPLIT_SHEET_RPC_WRITES = false`
- Existing unrelated worktree changes were preserved.
- Review method: read-only inspection of `origin/main`; no checkout, migration apply, provider call, or production mutation.

## Confirmed Findings

### Critical

#### [Critical] The flag cutover can run migration-216 and migration-255 mint protocols concurrently and duplicate billing

- Confidence: High
- Evidence:
  - `supabase/migrations/216_atomic_esign_mint_claims.sql:76-101`
  - `supabase/migrations/255_pre_c2a_split_sheet_transactional_rpcs.sql:182-193`
  - `supabase/migrations/255_pre_c2a_split_sheet_transactional_rpcs.sql:211-244`
  - `supabase/migrations/255_pre_c2a_split_sheet_transactional_rpcs.sql:392-442`
  - `supabase/migrations/255_pre_c2a_split_sheet_transactional_rpcs.sql:984-1043`
  - `app/api/split-sheets/[id]/mint-envelope/route.ts:395-466`
  - `app/api/split-sheets/[id]/mint-envelope/route.ts:907-1184`
  - `lib/split-sheets/rpc-writes-flag.ts:19`
- Violates: the durable provider-fence invariant and the requirement that a superseded minter cannot reach a charge-capable call.
- Problem: migration 216 creates split-sheet claim rows with:
  - `claim_state = NULL`
  - `lease_expires_at = NULL`
  - `fence_token = NULL`
  - `provider_request_id = NULL` until after the provider call returns

  All three new counter-refusal arms therefore evaluate false during the legacy claim-to-provider-record window.

  More seriously, `split_sheet_prepare_mint` treats this active legacy row as reclaimable because:
  - provider ID is still NULL
  - claim state is not `provider_in_flight`
  - lease expiry is NULL and therefore not live

- Concrete failure sequence:

  1. Request A starts on the flag-off legacy route.
  2. A renders the PDF.
  3. A calls migration 216's `claim_esign_mint`, creating a NULL-state claim.
  4. The enabled deployment becomes active, or another request reaches the new branch.
  5. Request B calls `split_sheet_prepare_mint`.
  6. B reclaims A's row, replaces its claim token, and receives a new fence token.
  7. A calls DocuSeal and incurs the provider charge.
  8. A's `record_esign_mint_provider` fails because its claim token was replaced.
  9. B can independently begin its provider operation and incur a second charge.

  A second failure is also possible:

  1. Legacy A has claimed and is calling the provider.
  2. New-path B counters.
  3. Arm 1 is false because `claim_state` is NULL.
  4. Arm 2 is false because the provider ID has not been recorded yet.
  5. Arm 3 is false because `lease_expires_at` is NULL.
  6. The counter lands while A's billed request proceeds.

- Impact:
  - Duplicate provider charging
  - Provider objects with no recoverable local identifier
  - A signature request sent over a formal counter
  - Reintroduction of the exact rights-integrity defect the fence was built to prevent
- Important ruling on the earlier verifier argument:

  The statement "the blind window is only `claim_esign_mint` through `record_esign_mint_provider`" is technically true but not exculpatory. That interval contains the irreversible provider call. It is the exact window that matters.

  Arm 2 protects only after the provider ID has been safely recorded. It does nothing while the provider call is in flight.

- Fix:
  - Do not edit checksum-pinned migration 216.
  - Amend unapplied migration 255 to define an explicit compatibility protocol for migration-216 split-sheet claims.
  - Do not allow `split_sheet_prepare_mint` to automatically reclaim a legacy NULL-state claim.
  - Existing NULL-state split-sheet claims at cutover must be classified as `legacy_unknown` or equivalent and require reconciliation before reclaim.
  - Re-declare `claim_esign_mint` from migration 255 so new legacy split-sheet claims created during the dark period receive a conservative state that the new counter and prepare functions honor.
  - Because the legacy route calls `claim_esign_mint` immediately before the provider operation, treating such a claim as potentially provider-in-flight is safer than treating it as an expired preparation.
  - Add an activation drain or maintenance boundary so no legacy approve/counter or mint request remains in flight when the flag flips.
  - A database-enforced compatibility guard is preferable to relying solely on deployment timing.
- Required regression tests:
  1. Legacy claim exists, provider not recorded, new prepare must not reclaim it.
  2. Legacy provider call is in flight, new counter must not land.
  3. Legacy provider call is in flight, new mint must not start.
  4. New provider fence exists, a legacy counter writer must not bypass it during rollout.
  5. Flag rollback after a new claim exists must fail safely.
  6. Existing NULL-state claim inventory must require reconciliation, not automatic reclaim.
- Release implication:
  - Migration apply: NO-GO
  - Flag activation: NO-GO
  - Dark code may remain merged because the false branch is still active.

### High

#### [High] The verification harness leaves 32 of 48 refusal sites mutation-uncovered

- Confidence: High
- Evidence: `.planning/reviews/MEASUREMENT-261203-h2-escaped-mutants.md`
- Violates: the phase's claim that consequential transactional guards are execution-verified.
- Measured result:
  - 48 refusal mutations
  - 16 caught
  - 32 escaped
- Escaped by function:
  - `split_sheet_prepare_mint`: 10
  - `split_sheet_begin_provider_mint`: 6
  - `split_sheet_finalize_void`: 5
  - `split_sheet_approve_or_counter`: 5
  - `split_sheet_send_for_approval`: 4
  - `split_sheet_finalize_mint`: 2
- Why this matters:
  - `split_sheet_begin_provider_mint` is the charge-prevention boundary.
  - Six of its eight refusal mutations escaped.
  - A later edit could delete authorization, claim binding, fence, digest, or signer guards while the harness remains green.
- Fix:
  - The goal should be that every reachable refusal mutation is caught.
  - One test may cover multiple guards, but every guard must be mutated separately and produce a named failure.
  - A guard may be exempted only if it is proven unreachable by a database constraint or invariant and that proof is recorded.
- Must be covered before production activation:
  1. Mixed migration-216/migration-255 claim behavior
  2. Every `begin_provider_mint` refusal
  3. Prepare authorization, lifecycle, objection, signer snapshot, existing envelope, busy, and both reconciliation branches
  4. All three counter-fence arms independently
  5. Send-for-approval's mint fence, stale status, and total validation
  6. Finalize claim binding, objection, digest, signer set, and executed-state refusal
  7. Void authorization, completed-envelope refusal, envelope CAS, and sheet CAS
- Lower-priority but still required before phase closeout:
  - Repeated `not_found` branches
  - Token-expiry response branches
  - Defensive zero-row outcomes

  These do not need to delay writing the critical transition tests, but they should not be called verified while their mutations escape.
- Release implication:
  - The harness's current green result is insufficient evidence for migration apply or flag activation.

### Medium

#### [Medium] `all_approved_at` remains contradictory after counters and approval-cycle resets

- Confidence: High
- Evidence:
  - `supabase/migrations/255_pre_c2a_split_sheet_transactional_rpcs.sql:505-517`
  - `supabase/migrations/255_pre_c2a_split_sheet_transactional_rpcs.sql:529-538`
  - `supabase/migrations/255_pre_c2a_split_sheet_transactional_rpcs.sql:699-705`
  - `supabase/migrations/237_split_sheets_executed_immutability.sql:85-86`
- Violates: the recorded invariant that `all_approved_at` means every party approved.
- Scenario:
  1. All parties approve and `all_approved_at` is set.
  2. A party later counters, or send-for-approval begins a new approval cycle.
  3. Status and party decisions change.
  4. `all_approved_at` remains populated.

  The row can therefore say:
  - `status = 'countered'`
  - a party is `countered`
  - `all_approved_at` still asserts consensus
- Ruling: this is a correctness problem, not merely cosmetic.

  It does not directly disarm the provider fence because the fence checks current status and party rows. It does, however, leave contradictory rights evidence for future consumers, reports, audits, and C2a-derived behavior.
- Fix:
  - On counter: clear `all_approved_at`.
  - On a new approval cycle: clear `all_approved_at`.
  - In the approval reducer: set it only on the all-approved branch and clear it on countered or pending branches.
  - Define the void reducer's intended treatment explicitly.
  - Backfill stale rows before downstream code begins treating the timestamp as authoritative.
- Regression tests:
  - Approved to countered clears the timestamp.
  - Approved to new pending cycle clears it.
  - Sibling approval while another party is countered leaves status countered and timestamp NULL.
  - Fast-lane mint sets the timestamp only where signature-as-approval is intended.

#### [Medium] Provider spend accounting contradicts the reviewed billing boundary

- Confidence: Medium-high
- Evidence:
  - `app/api/split-sheets/[id]/mint-envelope/route.ts:418-466`
  - `app/api/split-sheets/[id]/mint-envelope/route.ts:479-480`
  - `app/(admin)/admin/esign-usage/page.tsx:54-56`
  - migration 255 and Task-2 comments repeatedly identify `createRequest` as charge-capable
- Problem:
  - The reviewed money-path model says spend is committed when the provider request is sent.
  - The legacy route comment says the envelope remains "unbilled until completion."
  - Internal usage reporting counts completed local envelopes.
  - A billed provider object that becomes an orphan or remains pending may therefore be absent from internal spend estimates.
- Impact:
  - Underreported provider spend
  - Reconciliation queues without an accurate financial total
  - Difficulty detecting duplicate or orphan charges
- Fix:
  - Confirm the provider's actual charge event with the account's billing model.
  - If send/createRequest commits spend, persist `provider_charge_committed_at` or equivalent immediately after the successful provider response.
  - Count provider-created attempts separately from completed documents.
  - Do not overload document completion as billing evidence.
- Regression test:
  - A provider-created but locally unfinalized request must appear in the reconciliation and spend inventory.

### Low

#### [Low] Finalization does not enforce that the provider fence was entered

- Confidence: High
- Evidence: `supabase/migrations/255_pre_c2a_split_sheet_transactional_rpcs.sql:1395-1514`
- Problem:
  - `split_sheet_finalize_mint` verifies claim token, provider ID, objections, digest, and signers.
  - It does not require `v_claim.claim_state = 'provider_in_flight'`.
- Current reachability:
  - The new route calls `begin_provider_mint` correctly.
  - Route tests pin that call.
  - The RPC itself nevertheless permits a future service-role caller to prepare, call the provider, record its ID, and finalize without ever establishing the durable fence.
- Fix:
  - Require the expected claim state during finalize.
  - Consider requiring it in `record_esign_mint_provider` for split-sheet claims as well, while preserving explicit compatibility behavior for legacy claims.
- Regression test:
  - Prepared claim plus recorded provider ID, without begin-provider transition, must not finalize.

#### [Low] The phase plan and state still say Task 2 has not started

- Confidence: High
- Evidence:
  - `.planning/phases/50.5-buyer-song-unit/50.5-PRE-C2A-RPC-PLAN.md:6`
  - `.planning/phases/50.5-buyer-song-unit/50.5-PRE-C2A-RPC-PLAN.md:16-24`
  - `.planning/STATE.md` still identifies Task 2 as the next work
- Problem:
  - Task 2 is merged at `feadd265`, but the authoritative planning records still say no route calls the RPCs.
- Impact:
  - A future executor can repeat work, misunderstand activation state, or rely on a false transition assumption.
- Fix:
  - Reconcile the plan and state only after the blockers above are recorded accurately.
  - Do not mark the slice complete while mutation and rollout gaps remain.

## Answers To The Seven Questions

### 1. Is the fence placement right?

Yes, for the pure migration-255 path.

The placement after local rendering and immediately before `createRequest` is preferable to fencing before render:

- Rendering is local and free.
- A render failure needs no provider reconciliation.
- A counter during rendering is blocked only while the preparation lease is live.
- If the lease expires and a counter lands, `begin_provider_mint` must refuse before billing.
- At the provider boundary, the counter and begin RPC serialize through the sheet lock:
  - Counter wins: begin refuses.
  - Begin wins: claim becomes provider-in-flight and the counter refuses.

Fencing before render would block collaborators longer and convert ordinary local render failures into provider-fence reconciliation cases without improving charge safety.

The unacceptable window is not between render and begin in the new protocol. It is mixed-protocol coexistence with migration-216 claims or legacy direct counter writes.

### 2. Is the Arm-2 reasoning sound?

Only narrowly.

It is true that migration 216 eventually writes `provider_request_id`, and Arm 2 then refuses counters.

It is also true that the blind interval is specifically:

`claim_esign_mint` → provider call → `record_esign_mint_provider`

But that is the entire irreversible interval. The provider charge occurs inside it.

After every request is guaranteed to use the new protocol and all old claims are drained, Arm 1 protects the provider call and Arm 2 protects the recorded-provider recovery state.

During flag transition, rollback, or an in-flight legacy request, Arm 2 is too late.

### 3. Can all three arms be false while a charge-capable call is in flight?

Yes.

Reachable row shape from migration 216:

- `instrument_kind = 'split_sheet'`
- `claim_state IS NULL`
- `lease_expires_at IS NULL`
- `provider_request_id IS NULL`
- legacy route is currently calling DocuSeal

Arm results:

- Arm 1: false
- Arm 2: false
- Arm 3: false

This is reachable while the flag is false and during an old request that remains in flight across activation.

A new prepared claim with an expired lease and no provider-start transition also makes all three arms false, but that shape is intentionally counterable because the old minter is fenced out by `begin_provider_mint`. The distinction fails for migration-216 claims because those minters do not possess or honor the new fence.

### 4. How should the 32 escaped mutants be prioritized?

Do not equate every escaped mutant with a runtime defect. But for this migration, "every reachable refusal mutant is caught" is the correct completion goal.

Priority order:

1. Mixed-protocol and duplicate-charge interleavings
2. Every begin-provider guard
3. Counter fence arms independently
4. Prepare's authorization, lifecycle, existing/busy/reconcile, digest, and signer guards
5. Finalize's objection, claim, digest, signer, lifecycle, and state guards
6. Void's authorization, completed-envelope, and CAS guards
7. Repeated not-found and minor response-shape guards

Do not write 32 superficial outcome-string assertions. Each test must assert the protected state and side effects:

- No provider call
- No envelope insert
- No sheet freeze
- No counter mutation
- Claim/provider identifiers preserved
- No duplicate claim or charge
- Correct SQLSTATE where applicable

### 5. Is the reducer precedence complete, and is stale `all_approved_at` cosmetic?

The precedence is complete for deriving sheet status from party decisions:

1. countered if any party is countered
2. approved if all parties are approved
3. pending_approval otherwise

But status alone is not the complete invariant. `all_approved_at` must move with it.

A countered sheet retaining `all_approved_at` is contradictory rights data. It is not currently the fence authority, so it does not directly reopen the provider race. It is still a correctness defect and should be repaired before C2a or another evidence consumer starts trusting it.

Also settle the void reducer. Today void can return a fully approved party set to pending_approval. If that is intentional, reset the party decision evidence consistently. If it is not intentional, the void reducer should use the same three-branch authority.

### 6. Is shipping dark correct, and what can go wrong with one flag?

Shipping the route code dark was the correct merge strategy because calling unapplied RPCs would create a guaranteed outage.

One shared flag is also better than four independent flags because the four routes form one protocol.

The remaining risks are:

- In-flight requests from the old deployment
- Rollback to a flag-off build after new claims exist
- Existing migration-216 claim rows at activation
- A code deployment and migration apply occurring in the wrong order
- Future conversion of the constant into per-instance environment configuration, creating temporary route disagreement

Required activation discipline:

1. Fix migration-216 compatibility in migration 255.
2. Apply migration 255.
3. Inventory and reconcile existing split-sheet claims.
4. Prevent new legacy mint/counter requests during the cutover drain.
5. Wait for old requests to finish.
6. Verify zero unsafe legacy claims remain.
7. Activate all four routes together.
8. Run smoke probes.
9. Keep rollback compatible with new claim rows, or make rollback refuse safely rather than resuming the legacy protocol.

Dark deployment is GO. Flag activation is NO-GO today.

### 7. What else was missed?

The most important missed item is the mixed-protocol cutover described above.

Additional items:

- Finalize does not require `provider_in_flight`, so the durable fence remains partly a route convention.
- The source contains contradictory billing doctrine: "charged on createRequest" versus "unbilled until completion."
- `all_approved_at` contradicts current approval state after resets.
- The void reducer may demote a fully approved party set without resetting its party evidence.
- There is no integrated test that runs the actual route against PostgreSQL RPCs and a fake provider while switching protocol versions.
- The phase plan and state are stale after Task 2 merged.
- `begin_provider_mint` returns `ok` for idempotent re-entry before repeating objection, digest, and signer checks. The present route does not appear to reuse the same claim credentials across separate requests, so this is not confirmed as a live duplicate-call bug, but it deserves a targeted retry test before activation.

## Coverage Matrix

| Requirement / decision | Status | Evidence | Gap |
| --- | --- | --- | --- |
| Prepare before rendering | Implemented and verified | `mint-envelope/route.ts:907-1055` | Route source order and tests exist |
| Render from post-prepare re-read | Implemented and verified | `mint-envelope/route.ts:1001-1055` | Source mutation reported caught |
| Fence immediately before provider call | Implemented and verified for new protocol | `mint-envelope/route.ts:1065-1130` | Mixed legacy protocol remains unsafe |
| Approvals always land during mint | Implemented and verified | migration 255 counter-only gate; supplied PostgreSQL result | Owner decision |
| Counters refused while prepared lease is live | Implemented and verified | migration 255 Arm 3; supplied behavioral check | Legacy NULL lease bypasses it |
| Counters refused while provider is in flight | Implemented and verified for new claims | migration 255 Arm 1; forced-expiry test | Legacy NULL state bypasses it |
| Provider-recorded claims block counters | Implemented but incompletely protective | migration 255 Arm 2 | Fires only after provider response is recorded |
| Countered status outranks sibling approval | Implemented and verified | migration 255:482-509 | Timestamp invariant remains stale |
| Finalize refuses active objections | Implemented and verified | migration 255:1423-1449 | Must also require provider-fence state |
| All RPC outcomes fail closed in routes | Implemented and route-tested | Task-2 route switches | Tests mock RPC boundaries |
| Legacy path preserved with flag false | Implemented and verified by committed hashes | Task-2 tests | Preservation also preserves known legacy race |
| Safe migration-216 to migration-255 cutover | Missing | migration 255:182-193 acknowledges NULL rows | Critical blocker |
| Every consequential refusal mutation caught | Partially implemented | 16 of 48 caught | 32 escape |
| `all_approved_at` consistent with decisions | Missing | counter/reset paths retain timestamp | Correctness blocker before evidence use |
| Durable orphan reconciliation | Intentionally deferred | migration header, Task 3 | Must remain visible before activation |
| Plan and state reconciled | Missing | plan still says Task 2 not started | Documentation drift |

## Needs Verification

- Confirm the exact DocuSeal billing event from the account's real commercial terms. If send/createRequest commits spend, current completed-only accounting is incorrect.
- Test `begin_provider_mint` idempotent re-entry under an ambiguous RPC response and verify it cannot lead to two provider calls.
- Decide whether a voided envelope should return a fully approved sheet to `approved` or deliberately restart approval. Make sheet status, party statuses, timestamps, and counter proposals consistent with that decision.
- Run a real mixed-version cutover test with one legacy request held in flight while the new flag becomes active.

## Deferred Human UAT

- Countering collaborator receives a clear "mint in progress" response during provider execution.
- Approval still succeeds during a live mint.
- Initiator sees an objection rather than an apparent pending-signature state.
- Reconciliation/operator experience for an unknown provider result.
- Flag rollback behavior after new-protocol claims exist.

## Accepted Risks And Owner Decisions

- Approvals always land during a mint because they are additive assent and do not change the PDF terms.
- Counters do not land after the durable provider fence wins the database ordering race.
- Provider-in-flight claims remain latched until reconciliation when the provider result is uncertain.
- Rendering occurs before the provider fence because it is local and free.
- Durable notification delivery remains outside this slice.
- The migration and RPC path remain disabled until owner-controlled activation.

## Verification Evidence

| Command or evidence source | Result | Notes |
| --- | --- | --- |
| Supplied PostgreSQL 17 fence checks | PASS for seven targeted behaviors | Accepted as execution evidence; not rerun |
| Supplied 48-site mutation census | 16 caught, 32 escaped | Demonstrates incomplete refusal coverage |
| `git show`/`git grep`/`git blame` over `origin/main` | PASS | Traced migrations 216/255, all four routes, flag, plans, tests, and review records |
| `git diff --check 67f72f1b..origin/main` | FAIL | Trailing whitespace is in archived `.planning/reviews/CODEX-PROMPT-261130-rpc-code-review.md`; not in the reviewed runtime implementation |
| Task-2 commit-reported CI | Reported PASS | 714 suites / 9276 tests, strict typecheck, lint, migration verifier, audit gate; not independently rerun in this review |
| Live database or provider tests | SKIPPED | Review was read-only and production mutation was not authorized |
| Migration apply | SKIPPED | Migration is explicitly owner-gated |
| Target-ref Jest/typecheck from current worktree | SKIPPED | Current checkout is a different dirty branch; switching or rewriting user state was not authorized |

## Release Gates

| Gate | Decision | Blocking condition or required evidence |
| --- | --- | --- |
| Code merge | GO, DARK ONLY | The merged code can remain while the flag is false |
| Migration apply | NO-GO | Fix mixed migration-216/255 claims and add cutover tests first |
| Production deploy | CONDITIONAL GO | Dark deployment only; enabled deployment is NO-GO |
| Flag activation | NO-GO | Critical mixed-protocol duplicate-charge path remains |
| Phase closeout | NO-GO | Critical cutover issue, 32 escaped mutants, stale timestamp invariant, and deferred reconciliation remain |

## Exact Next Actions For Claude

1. Amend unapplied migration 255 to make migration-216 split-sheet claims explicitly compatible with the new state machine. Do not edit checksum-pinned migration 216.
2. Add mixed-protocol PostgreSQL tests:
   - old claim versus new prepare
   - old mint versus new counter
   - new mint versus legacy counter
   - activation rollback
   - existing NULL-state claim reconciliation
3. Require `provider_in_flight` or an explicitly compatible legacy state before new-path finalization.
4. Correct `all_approved_at` on counter, resend, reducer fallback, and any chosen void/reset transition; add a safe stale-row repair.
5. Expand mutation coverage in risk order, beginning with all begin-provider and mixed-protocol guards.
6. Reconcile billing doctrine and internal spend accounting with the actual DocuSeal charge event.
7. Update the phase plan and state to record that Task 2 merged dark, the migration remains unapplied, and activation is blocked.
8. Re-run the complete PostgreSQL harness, all individual refusal mutations, route tests, strict typecheck, lint, migration verification, audit gate, and a mixed-version cutover simulation.
9. Return to Peter for a new migration-apply and activation ruling. Do not apply or enable automatically.

## Authority Boundary

This handoff is a review report, not authorization to edit production data, apply migration 255, enable the RPC flag, deploy an enabled build, commit, push, or expand phase scope. Wait for Peter's explicit instruction.
````
