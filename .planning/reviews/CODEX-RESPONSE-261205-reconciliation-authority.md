# Codex response — 2026-12-05 — the reconciliation-authority ruling, and a defect in my own P9 retry

Archived verbatim per the standing rule. Paired with
`CODEX-PROMPT-261205-reconciliation-authority.md`.

Rules on the open High (authority, shape, audit pattern, required evidence), confirms the
draft-deletion orphan by reading, and finds a NEW defect in the P9 retry I added in #241: an
ambiguous-commit case where the first `record_esign_mint_provider` commits but loses its response,
the retry returns false because `provider_request_id` is no longer NULL, and the route then archives
a submission that was in fact recorded. Also finds that the admin spend estimate omits
blanket-agreement completions entirely, and that "provider confirmed absent" may not be a
establishable fact given what DocuSeal can be searched by.

---

```
REVIEW BASIS

Reviewed read-only against origin/main at 0d38b228. Migration 255 remains committed but unapplied; SPLIT_SHEET_RPC_WRITES remains false.

Execution evidence:
- 5 focused suites passed
- 114 tests passed, 0 failed
- Covered DocuSeal provider behavior, billing telemetry, void accounting, mint RPC routing, and migration-255 apply ordering
- No repository files were changed


BOTTOM LINE

[HIGH] The missing reconciliation operation is real.

[HIGH] The draft-deletion orphan claim is also real.

[HIGH] P9’s automatic archive is directionally correct but not durable enough: it discards the provider ID, swallows archive failure, does not verify the resulting provider state, and has no direct regression test covering the full retry→archive behavior.

[MEDIUM] Runtime split-sheet billing behavior follows bills-on-completion, but many comments, tests, scripts, migration comments, and planning documents still state bills-on-send.

Migration 255 should still be applied before activating the RPC path because it closes the more dangerous automatic-retry hole. The reconciliation work should block flag activation and production-readiness sign-off, but should not become a reason to leave the Critical retry protection unapplied indefinitely.


QUESTION 1 — RULING

1. Who may reconcile

RECOMMENDATION — reasoning:

Use:

  requireStaff(['leadership', 'accounting'])

This is an OR allow-list: a staff member holding either role may resolve the supported cases.

Why:
- This is primarily an operational/provider-accounting determination: whether a provider submission exists and whether it has been archived.
- `legal` may advise on an exceptional completed or partially signed document, but should not have routine authority to declare a provider object absent.
- `leadership` provides the break-glass path.
- `accounting` is the natural operating role for provider-cost reconciliation.

Because `accounting` is currently decorative, making it load-bearing requires:
- explicit route and page allow-lists—never bare `requireStaff()`;
- tests proving leadership/accounting pass and every other role fails;
- a multi-role test using `hasStaffRole`, not primary-role equality;
- confirmation that provisioning writes `auth.users.app_metadata.staff_roles`;
- confirmation that `funun_staff.staff_role` remains the synchronized display copy;
- an operator-facing queue/read surface, so authority is usable rather than merely declared.

2. What they may assert

Offer only these v1 resolution decisions:

A. provider_confirmed_absent
- No corresponding DocuSeal submission was found after a documented search.
- Frees the claim for retry.

B. provider_confirmed_archived
- An exact DocuSeal submission ID was found and confirmed archived/voided before completion.
- Frees the claim for retry.

Do not offer `provider_object_adopted` in v1.

Reasoning:
Adoption would turn an externally discovered object into Funūn’s legal evidence without proving that its PDF, signer set, external IDs, split-sheet digest, and lifecycle match the claim. That is materially different from releasing a dead mutex.

If adoption is built later, make it a separate recovery workflow with:
- exact PDF/content digest validation;
- exact signer/external-ID validation;
- provider status validation;
- no existing active envelope;
- insertion of the envelope/signers and completion of the claim atomically;
- two-person approval, preferably legal plus leadership.

`requireStaff(['legal', 'leadership'])` is insufficient for that future case because it means legal OR leadership, not both.

3. RPC and data shape

RECOMMENDATION — reasoning:

Create a service-role-only, SECURITY INVOKER RPC, matching migration 255’s transaction model.

The staff API route should:
- authenticate with `requireStaff(['leadership', 'accounting'])`;
- read the current claim through the service client;
- pass the authenticated actor ID and exact expected claim snapshot to the RPC;
- never accept actor identity from the request body.

The RPC should:
- select the claim FOR UPDATE;
- work from esign_mint_claims directly, without first requiring the split sheet to exist;
- compare-and-set:
  - instrument_kind;
  - subject_id;
  - claim_token;
  - expected claim_state;
  - expected provider_request_id using NULL-safe `IS NOT DISTINCT FROM`;
- validate the decision-specific evidence;
- insert an append-only reconciliation record;
- delete the mutex claim in the same transaction;
- return explicit outcomes such as ok, not_found, stale, invalid_evidence.

Do not keep a terminal row in esign_mint_claims.

Reasoning:
That table is the active mutex. A terminal row would continue blocking future mints unless every admission function learned special terminal-state behavior. Preserve history in a separate ledger and remove the mutex atomically.

Suggested table:

  esign_mint_reconciliation_log
  - id
  - instrument_kind
  - subject_id              -- intentionally no parent FK
  - claim_token
  - original_actor_user_id
  - reconciled_by_user_id
  - original_claim_state
  - original_claimed_at
  - provider_request_id
  - provider_template_id
  - decision
  - evidence JSONB
  - created_at

The ledger must not FK subject_id to split_sheets, because it must preserve and resolve already-orphaned claims.

4. Audit precedent

RULING:

Use the workspace_audit_log integrity pattern, not logStaffAction/staff_audit_log.

The reconciliation audit insert must be in the same database transaction as claim deletion. If the audit insert fails, the claim resolution must roll back.

Required protections:
- revoke UPDATE, DELETE, and TRUNCATE from PUBLIC, anon, authenticated, and service_role;
- unconditional UPDATE/DELETE guard trigger;
- separate statement-level TRUNCATE guard trigger;
- RLS/no public access;
- a redacted staff read path;
- document the honest guarantee as “append-only to application roles,” not immutable.

This is not over-engineering. A decision that permits a second legal submission must not succeed while its evidence silently fails to record.

5. Required evidence

Actor, timestamp, and decision alone are insufficient.

For provider_confirmed_archived require:
- exact provider submission ID;
- provider status observed;
- archived_at or equivalent provider evidence;
- checked_at;
- evidence source, such as provider API or dashboard;
- optional internal ticket/reference;
- no secrets, raw tokens, or unnecessary signer PII.

For provider_confirmed_absent require:
- provider account/environment checked;
- checked_at;
- search window;
- fields searched;
- explicit zero-result assertion;
- optional internal ticket/reference.

[HIGH] Before enabling “confirmed absent,” measure whether DocuSeal can actually be searched using stable correlation data. The current title is only `Split Sheet — ${song_name}`; the sheet UUID appears in the uploaded filename. If DocuSeal cannot search the filename, submitter external IDs, or a reliable time range, “no submission exists for this sheet” may be too weak to authorize retry.

6. Migration/apply ruling

Migration 255:
- SHOULD be applied before the RPC flag is activated.
- The reconciliation endpoint SHOULD be added before activation and production-readiness sign-off.
- Its absence should not indefinitely delay applying the Critical retry protection, because migration 216 can reclaim a NULL-provider claim after its lease.
- Apply, activation, and deploy remain owner-gated; this review authorizes none of them.

Practical order:
1. Amend 255 with reconciliation ledger/RPC if the apply window has not started.
2. Add the staff route, read surface, tests, and runbook.
3. Add draft-deletion protection.
4. Apply through the owner-gated process.
5. Verify behavior.
6. Only then consider activating SPLIT_SHEET_RPC_WRITES.


CONFIRMED THIRD DEAD END — DRAFT DELETION

[HIGH] CONFIRMED BY READING

The orphan claim described in the prompt is reachable:

- esign_mint_claims.subject_id has no FK: migration 216:10-20.
- Draft sheets may mint: migration 216:57-66 and the mint route’s fast lane.
- DELETE permits any initiator-owned draft: app/api/split-sheets/[id]/route.ts:335-381.
- The deletion does not inspect esign_mint_claims.
- The claim RPCs check the parent sheet before reading/reconciling its claim.

A plain FK is not a clean solution because subject_id is polymorphic across split sheets and blanket agreements.

Recommended database-level fix:
- Replace direct draft deletion with an atomic RPC, or add an equivalent BEFORE DELETE trigger.
- Lock the sheet first.
- If no claim exists, delete.
- If the claim is provably `prepared` and has no provider ID, delete the claim and sheet atomically.
- If the claim is provider_in_flight, legacy_provider_pending, or carries a provider ID, refuse deletion and require reconciliation.
- Serialize against begin_provider_mint by using the same sheet-first lock order.

This issue predates migration 255, so it should not be used to leave 255’s stronger retry fence unapplied. It should block activation/readiness.


QUESTION 2 — BILLING CONSISTENCY AUDIT

[PASS] Runtime split-sheet accounting follows bills-on-completion:

- New envelopes are inserted with billed: false:
  mint-envelope/route.ts:573-575.
- The completion RPC sets status=completed, completed_at, and billed=TRUE:
  migration 124:90-116.
- Voiding sets billed=false.
- Admin usage filters status=completed and completed_at:
  app/api/admin/esign/usage/route.ts:36-47.
- DOCUSEAL_PER_DOCUMENT_RATE_USD is 0.2:
  lib/esign/telemetry.ts:18-25.
- VOIDED_ENVELOPES_COUNT_TOWARD_CAP is false.
- Provider emails are disabled at both submission and submitter levels:
  lib/esign/docuseal.ts:261-267 and 329-345.

[MEDIUM] The repository’s explanatory text is not consistent.

Examples still asserting or strongly implying bills-on-send include:

Runtime source:
- mint-envelope/route.ts:36 — spend committed when createRequest returns
- :55 — “createRequest actually bills”
- :447-452 — accepted and billed before completion
- :638-645 — “real, billed” pending envelope
- :1300 — provider call “may have billed”
- :1313-1314 — every mint bills before finalize
- :1398 — provider “has already billed”
- lib/esign/provider.ts:102-115
- lib/esign/docuseal.ts:270-274 and :318-322

Tests:
- __tests__/split-sheet-mint-envelope-rpc-flag.test.ts:35-40
- :485-486
- :532-536
- :638-660
- lib/esign/docuseal.test.ts:318-326 and :391-394

Migration 255 comments:
- lines 39, 180-183, 1201-1204, 1753-1761, 1912, 2182, 2209-2212, 2242

Verification scripts:
- scripts/pre-c2a-rpc-verify/README.md and several finalize/void/prepare probes still use “already billed” as shorthand for “provider submission exists.”

Planning/review artifacts:
- 50.5-PRE-C2A-RPC-PLAN.md:441, 464, 554
- 17-06-SUMMARY.md:101
- the 261129 and 261203 review prompts/responses identified by the repository grep
- STATE.md:1176 still says void billing is pending verification, despite the completed provider-verification record.

Recommended wording:
- Before createRequest: no provider submission exists.
- After POST /submissions: a signable/provider object may exist and may later bill if completed.
- After completion: the $0.20 charge is incurred.
- After confirmed archive-before-completion: no per-document charge is incurred.

Historical review prompts may remain as historical evidence, but add a prominent correction banner rather than leaving them as apparently current truth. Active code, tests, migration comments, verification scripts, STATE.md, and the active 50.5 plan should be corrected.

[MEDIUM] The admin spend estimate does not cover every DocuSeal document.

Direct reading:
- Split-sheet completions live in esign_envelopes and are counted.
- Blanket-agreement completions live in vault_documents and never have an esign_envelopes row:
  webhook route:102-135.
- The usage page and API count only esign_envelopes.

The page labels itself as split-sheet usage, so its UI is locally honest. It is not an account-wide DocuSeal spend estimate, however, despite FINANCIALS describing the DocuSeal rate as applying to all e-signature types.

If AM-3 is meant to monitor the complete provider invoice, add completed blanket agreements—and future provider-backed document types—to a unified completion ledger or aggregate all completion stores explicitly.


P9 ARCHIVE REMEDY

[HIGH] The current remedy is not durable enough.

Direct reading:
- It retries record_esign_mint_provider once.
- If the retry is not exactly true, it calls archiveSubmission.
- Archive failure is swallowed.
- The provider request ID is not written to any durable fallback.
- archiveSubmission checks only that DELETE returned successfully; it discards and does not validate the response.
- The claim remains unresolved.
- The artist receives a generic 503 without a reconciliation identifier.

There is also an ambiguous-commit case:
- The first record_esign_mint_provider call may commit but lose its response.
- Its retry then returns false because provider_request_id is no longer NULL.
- The route interprets false as “still unrecorded” and archives a submission that was actually recorded on the claim.

At this exact point no Funūn invite has been sent and no local envelope/signing surface exists, so archiving is not destructive to a collaborator’s completed work. It is still an unnecessary archive and creates avoidable reconciliation.

Recommended fixes:
1. Make record_esign_mint_provider idempotent for the same claim token and same provider ID.
2. Refuse if the row carries a different provider ID.
3. After archive, validate the returned submission ID and archived_at/status.
4. Persist an automatic reconciliation record containing provider ID and observed archive result.
5. If archive is confirmed, atomically record the resolution and release the claim.
6. If archive is failed or ambiguous, retain the claim and durable provider ID for a human.
7. Add a non-database fallback signal, such as error monitoring, because the failure being handled may itself be a database outage.

[MEDIUM] P9 lacks a focused behavioral regression test.

The focused suite passed, but the record failure test primarily proves a 503 and no finalize. It does not pin:
- two record attempts;
- archive only after both fail;
- no archive when retry succeeds;
- the committed-but-response-lost/same-ID case;
- archive failure retention;
- archive evidence persistence;
- equivalent behavior in both legacy and RPC branches.

A source hash does not replace these behavior tests.


IS THE JULY 9477116 TEST ENOUGH?

RULING — reasoning:

It was adequate evidence for the initial product decision. It is not sufficient as the only ongoing control for an automatic money-path remedy five months later.

Make the assumption durable with layered evidence:

1. Provider response validation
   Parse DELETE’s response and require matching ID plus archived_at/provider archived state.

2. Durable local ledger
   Record every automatic archive attempt and result keyed by provider submission ID.

3. Webhook invariant
   If a submission recorded as archived later sends an all-signed/completed webhook, raise an operational alert. The current unknown-submission branch returns 200 and forgets it; the reconciliation ledger must be consulted first.

4. Periodic contract probe
   Run a bounded sandbox/Pro-account create→archive→status-check probe after provider/API changes and periodically, such as quarterly. Keep provider email disabled. Confirm both lifecycle state and, where available, invoice/account usage.

5. Runbook ownership
   Assign accounting/leadership ownership for reviewing failures and provider-pricing drift.


WHEN ARCHIVING IS WRONG

Archiving is wrong when:
- a signing link has already been exposed or sent;
- any signer has started or completed;
- the submission is already completed;
- a local envelope already exists and points to it;
- the object is the only copy of executed evidence;
- Funūn intends to adopt it after content/signer verification.

For the current P9 location, provider email is disabled and the route has not returned the signing URLs or inserted the local envelope. Therefore immediate archive is the correct compensating action if the provider confirms it is still pending. Preserve that ordering with a test so future refactors cannot move invitation delivery ahead of the archive decision.


RATE CONFIGURATION

[PASS WITH CAVEAT]

DOCUSEAL_PER_DOCUMENT_RATE_USD is the runtime single source for the current per-document estimate. The API/page obtain the rate through monthlyEsignUsage, and production code does not contain a second competing numeric rate.

A later per-completion rate change is therefore one functional code edit.

Caveats:
- tests intentionally contain 0.2 examples;
- comments and planning documents repeat $0.20 and require documentation cleanup;
- the $20/user subscription is not included in the estimate;
- blanket-agreement completions are currently omitted from the counted completion total;
- the existing perDocRate override is not wired to configuration.

No environment variable is necessary now unless pricing varies by environment/account. A typed billing configuration object would become worthwhile when negotiated pricing or tiered rates arrive.


PRIORITIZED NEXT ACTIONS

1. [HIGH] Design and add the append-only reconciliation ledger and atomic resolver RPC.
2. [HIGH] Add leadership/accounting route authority and full role-denial tests.
3. [HIGH] Make record_esign_mint_provider same-ID idempotent.
4. [HIGH] Make P9 archive verified and durably recorded; never silently discard the provider ID.
5. [HIGH] Serialize draft deletion against mint and refuse uncertain claims.
6. [MEDIUM] Add focused P9 behavior tests for both flag states.
7. [MEDIUM] Correct active bills-on-send comments/tests/scripts/migration comments and add correction banners to historical reviews.
8. [MEDIUM] Decide whether AM-3 is split-sheet-only or account-wide; if account-wide, include blanket agreements.
9. Owner-gated: apply migration 255, verify it, and only later consider activating SPLIT_SHEET_RPC_WRITES.
```
