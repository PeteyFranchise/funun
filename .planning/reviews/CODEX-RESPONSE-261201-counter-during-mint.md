# Codex response — 2026-12-01 — may a counter land while a mint is in flight?

Pairs with `CODEX-PROMPT-261201-counter-during-mint.md`. Verbatim.

**Ruling: (D)** — option (B)'s counter-only policy and real lease expiry, PLUS a durable
provider-operation fence. Severity Critical, confidence High.

**Two claims of mine it corrected, both verified against a real PostgreSQL 17 instance afterwards:**

1. My assurance that `finalize_mint` would make the mint yield via `snapshot_stale` was false. The
   digest covers document facts; a counter writes `counter_proposal` and `approval_status`.
2. **A defect neither of us had named:** `approve_or_counter`'s status reducer is
   `CASE WHEN v_all_approved THEN 'approved' ELSE 'pending_approval' END`, with no `countered`
   branch. So an approval by one party ERASES a sibling's objection at sheet level. Measured:

        A counters 40%  -> sheet=countered
        B approves      -> sheet=pending_approval
        party A is still: approval_status=countered counter_proposal=40.000

   Sheet status precedence must be: `countered` if any party countered, else `approved` if all
   approved, else `pending_approval`.

It also noted, correctly, that the inspectable branch still carries the original all-action refusal
at 255:302-320, because the removal was reverted pending this ruling.

---

````
RULING — MONEY-PATH ORDERING FOR MID-MINT COUNTERS

Decision: Choose (D).

Use (B)'s counter-only policy and real lease expiry, but add a durable provider-operation fence. Option (B) by itself still has an expiry race and therefore does not fully protect the billing boundary.

Severity: Critical
Confidence: High
Category: Rights integrity, billing, concurrency

Why

A counter is not merely another database edit. It is a formal objection to the ownership terms being offered for signature.

Once a counter has landed, billing and sending a signature request for the disputed terms is not legitimate. Changing the sheet to esign_pending afterward compounds the problem, but that status overwrite is not the original defect.

The measured outcome proves the failure:

- The collaborator formally proposes 40%.
- DocuSeal is billed for a document assigning 100%.
- The sheet is frozen as esign_pending.
- The objection survives only in a less-visible party field.

That is a contradictory rights record, not simply a stale status label.

Recommended rule

- Approvals may land during a mint because they are additive assent and do not change what the PDF says.
- Counters must not land while an irreversible provider operation is safely in progress.
- A counter that commits before mint preparation wins; prepare_mint must refuse.
- A mint that establishes the provider-operation fence first wins; the counter must return a clear mint-in-progress response.
- An abandoned mint that never entered the provider operation must stop blocking counters when its actual lease expires.
- Once a provider operation may have started, expiry alone must not make counters writable. The provider result must first be reconciled or voided.

Why (A) is insufficient

Option (A) blocks counters only while the existing time-based claim is considered live.

That leaves this race:

1. prepare_mint succeeds.
2. The route renders the PDF.
3. The claim lease expires or is close to expiry.
4. The counter RPC considers the claim stale and allows the counter.
5. The original request proceeds with the DocuSeal POST.
6. Billing occurs for the disputed agreement.

A separate route-side "check immediately before POST" does not close this race. The check's database transaction releases its locks before the HTTP request begins. A counter can commit between the check and the provider accepting the request.

Why (B) is necessary but still insufficient

The hardcoded 1,800-second refusal is wrong. The refusal must use the claim's actual expiry, preferably a persisted lease_expires_at value rather than a separately reconstructed duration.

That fixes the unfair situation where:

- The minter may reclaim after 900 seconds.
- The collaborator remains blocked for 1,800 seconds.

But using the correct lease does not solve a provider call that begins near the end of the lease or remains uncertain after the lease expires.

Therefore:

- Adopt B's real-expiry correction.
- Add a provider-operation phase that cannot silently expire into a counterable state.

Recommended state machine

1. split_sheet_prepare_mint

   - Locks the sheet and parties.
   - Confirms mint eligibility.
   - Persists the document digest and required signer set.
   - Persists lease_expires_at.
   - Creates the claim in a prepared state.

2. split_sheet_begin_provider_mint

   Run immediately before the first charge-capable DocuSeal call.

   In one transaction it should:

   - Lock the sheet and claim.
   - Validate the claim token and fencing token.
   - Require the preparation lease to remain valid.
   - Refuse if any party is countered.
   - Recheck the document digest and signer set.
   - Transition the claim from prepared to provider_in_flight.
   - Persist an idempotency/operation key where the provider supports one.

3. DocuSeal provider calls

   While the claim is provider_in_flight, counter RPCs refuse the counter regardless of the original preparation lease.

4. Record and finalize

   - Record the provider identifiers.
   - Recheck the claim, digest, signer set, and objections.
   - Insert the local envelope and transition the sheet.
   - Complete the claim.

5. Recovery

   - An expired prepared claim with no provider-start marker may be safely released or reclaimed.
   - A provider_in_flight claim must not automatically become counterable merely because time passed.
   - It must be reconciled with DocuSeal.
   - If the provider object exists, finalize or void it.
   - If it can be proven that no provider object exists, release the claim and allow the counter.

This persistent provider_in_flight state closes the last-check-to-provider-call race: the database fence remains active while the route is outside the database.

Specific answers

1. Is refusing at finalize_mint useless because billing precedes it?

It is useless as the primary charge-prevention control.

It is still valuable as defense in depth because it prevents the system from:

- Silently recording the disputed envelope locally
- Overwriting the objection with esign_pending
- Treating the mint as successfully committed
- Losing the provider identifier needed for reconciliation or voiding

So finalize must refuse, but that refusal cannot replace the pre-billing fence.

The appropriate result should be explicit, such as objection_detected, and the claim/provider information must remain available for cleanup.

2. Does option (A) leave a counter window?

Yes, when "live mint" is defined only by an expiring preparation claim.

The important window is:

- The lease expires while rendering or calling the provider.
- The counter lands.
- The old minter continues and bills DocuSeal.

There is also always a TOCTOU window after any route-side preflight check because the database lock is released before the provider HTTP call.

What closes it:

- A persistent provider_in_flight state established transactionally before the provider call
- Counter RPCs that honor that state
- Fencing so an expired or superseded minter cannot continue
- Reconciliation rather than blind expiry after provider execution may have begun

Holding a PostgreSQL row lock across the HTTP call is not the right solution.

3. Is the status overwrite the real defect, while the mint remains legitimate?

No.

The status overwrite is a separate, serious defect, but the mint itself is already invalid from the product's rights-integrity perspective.

A counter means the collaborator disputes the offered ownership terms. Sending those terms for signature anyway is not made legitimate merely because split_percentage has not yet been rewritten.

There are therefore two defects:

- Primary: the provider request proceeds despite an active objection.
- Secondary: finalize overwrites countered with esign_pending and hides the disagreement at the sheet level.

Fixing only the status write would leave a billed signature request circulating for disputed terms.

4. Should finalize_mint refuse a countered sheet?

Yes, but checking only v_sheet.status = 'countered' is not enough.

It should also directly check the locked party rows:

    IF EXISTS (
      SELECT 1
        FROM public.split_sheet_parties
       WHERE split_sheet_id = v_sheet.id
         AND approval_status = 'countered'
    ) THEN
      RETURN QUERY SELECT 'objection_detected', ...;
      RETURN;
    END IF;

This is necessary because sheet.status is derived state and can itself be stale or overwritten.

There is an additional reducer defect in approve_or_counter: after an approval, it currently chooses only approved or pending_approval based on consensus. If another party remains countered, a later approval can change the sheet from countered to pending_approval.

The sheet-status precedence should be:

1. countered, if any party is countered
2. approved, if every party is approved
3. pending_approval otherwise

Finalize must inspect party rows even after that reducer is corrected.

When finalize detects an objection after provider billing, it should:

- Not insert or finalize the local envelope as a normal success
- Not change the sheet to esign_pending
- Preserve the claim and provider identifiers
- Mark the attempt for reconciliation/voiding
- Return an explicit outcome

That turns a silent rights contradiction into a visible recovery case.

5. Can the digest cover counter_proposal or approval_status?

It technically can, but adding them to agreement_digest is conceptually the wrong primary fix.

agreement_digest answers:

"Did the document's represented terms change?"

counter_proposal and approval_status answer:

"Is the workflow still legally eligible to send those terms for signature?"

Those are separate invariants.

Adding counter_proposal or approval_status to agreement_digest would make finalize detect the change, but:

- Detection still occurs after billing.
- Approval changes would invalidate otherwise acceptable mints unless treated specially.
- The digest would mix document content with lifecycle authority.
- The underlying provider-call ordering problem would remain.

Better design:

- Keep agreement_digest limited to the facts represented by the signed document.
- Add an explicit objection/lifecycle check.
- Optionally persist a separate objection_version or decision-state token captured at prepare and checked at provider-start and finalize.
- Increment that token when a counter is accepted.
- Do not let ordinary approvals invalidate the document digest if approvals are intentionally allowed during minting.

Minimum acceptable correction before migration 255 is applied

1. Restore a counter-only refusal in split_sheet_approve_or_counter.
2. Do not block approvals merely because a mint exists.
3. Store and use the claim's actual lease_expires_at.
4. Add a provider_in_flight state or equivalent durable fence before the charge-capable DocuSeal call.
5. Prevent stale/superseded minters from proceeding through a fencing token.
6. Make finalize_mint refuse when either:
   - sheet.status is countered, or
   - any locked party row is countered.
7. Preserve countered as the highest-priority derived sheet status.
8. Preserve provider identifiers for reconciliation if billing occurred before the objection was detected.
9. Correct the migration comments that currently claim the digest makes mid-mint counters yield.
10. Add concurrency tests around the actual billing boundary.

Required concurrency tests

Test 1 — counter wins before prepare

- Counter locks and commits first.
- prepare_mint must refuse.
- No provider call occurs.

Test 2 — prepare wins, counter arrives before provider start

- prepare_mint succeeds.
- Counter returns mint_in_progress while the preparation lease is live.
- No counter state is written.

Test 3 — abandoned preparation

- prepare succeeds.
- No provider-start transition occurs.
- Actual lease expires.
- Counter may land.
- The stale minter is fenced and cannot start the provider call.

Test 4 — provider operation outlives preparation lease

- prepare succeeds.
- begin_provider_mint establishes provider_in_flight.
- Original preparation lease expires.
- Counter remains refused until reconciliation or void.

Test 5 — counter attempts at provider boundary

- Race counter against begin_provider_mint.
- Exactly one wins under the sheet lock:
  - Counter wins: provider start refuses.
  - Provider start wins: counter refuses.

Test 6 — defensive finalization

- Force a countered party state before finalize.
- finalize returns objection_detected.
- No esign_pending overwrite occurs.
- Provider/claim information remains recoverable.

Test 7 — approval during mint

- Approval lands during a live mint.
- No document facts change.
- Finalize succeeds.
- Approval timestamp/status remains coherent.

Test 8 — approval after a sibling counter

- One party counters.
- Another party approves.
- Sheet status remains countered.

Final answer

- Reject (C).
- (A) has the right counter-versus-approval distinction.
- (B) fixes the unfair hardcoded lease and should be included.
- The complete answer is (D): B plus a durable provider-operation fence and defensive objection checks at finalize.

Refusing at finalize is necessary but too late to protect money. A persistent state transition immediately before the charge-capable provider operation is what closes the race.

Repository evidence and limitation

The inspectable fix/255-digest-covers-pdf-fields ref still contains the earlier all-action refusal in migration 255 around lines 302-320. The described post-removal version was not visible in the available refs, so the ruling above evaluates the supplied modified behavior and PostgreSQL 17 execution evidence. No repository files were changed and no live provider or database operations were run.
````
