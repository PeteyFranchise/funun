# Codex response — 50.5B targeted remediation check

**Received:** 2026-11-28 · **Prompt:** `CODEX-PROMPT-261128-50.5B-targeted-remediation-check.md` (`b1886109`)
**Reviewed:** `65d51d84` against `67ab1d5e`

**Verdict: NO-GO.** Zero critical, zero high. **One MEDIUM, two LOW** — all fix-during-execution,
none reopening the slice. *"The original RLS and atomicity defects are repaired, but the new replay
contract is incorrect and the harness still contains false-positive paths."*

**THE SHARPEST FINDING IS THAT MY MUST-FAIL CONTROL PROVED NOTHING.** `probe-rls.mjs` drops the
listing policy and then calls capture with listing id `5555...`, **which is never inserted**. So
"listing does not exist" is the expected error *whether or not the policy is there*. I reported that
control as proof the RLS policies are load-bearing. It was proof of nothing, and I wrote it in the
same breath as claiming must-fail controls are what make a green result mean something.

**The MEDIUM says my replay fix is wrong in both directions**, and I flagged half of it myself:

- **Stale replay.** Replay returns success *before* the status check, so a listing captured, then
  **withdrawn or removed**, still reports a successful capture on retry. I named this as the thing
  to attack first; it is genuinely broken.
- **The retry it was supposed to fix still does not work.** This half I missed entirely. After a
  lost response the route reloads an `admitted` listing, and `isValidTransition('admitted',
  'admitted')` is false, so the route returns **409 before ever reaching the replay-capable RPC**.
  So M3's "recovery from a lost response" never functioned end to end — staff would see a 503 then
  a 409 for an admission that actually succeeded.
- And a question neither of us had asked: what happens to **notifications and the audit entry** on
  that retry path. They must be idempotent or explicitly omitted, not duplicated.

**The second LOW is more harness honesty.** Despite my adding exit codes and "verifying by inverting
one assertion", several branches still print a failure and exit zero: the superuser UPDATE/TRUNCATE
branches in `probe-privileges` never increment `holes`; `???` in `probe-truncate` affects nothing;
`probe-concurrency` computes `outcomes` and never asserts `created + replayed`;
`probe-capture-vs-reject` never asserts that **both** branches actually occurred. My inversion test
covered one branch per file, not every branch. The README also lists five probes while claiming
seven passed.

**What it confirmed as fixed:** the RLS policies and the empty `search_path` (verified per file and
line), atomic capture plus admission, and the orphan contract — *"atomicity did not introduce
deletion of a live artifact."* On the widened grant: **no privilege exploit confirmed**, with the
role boundary and column grants doing the narrowing. On `USING (true)`: acceptable, with further
hardening available as defence in depth rather than a blocker.

**Response as received, verbatim, below.**

---

NO-GO — do not apply migrations 248, 251, 252, or 253 yet. The original RLS and atomicity defects are repaired, but the new replay contract is incorrect and the harness still contains false-positive paths. Both are fix-during-execution items, not reasons to reopen the slice.

# Funūn Phase 50.5B Targeted Remediation Review — Claude Handoff

Claude: use this as the authoritative review handoff for commit `65d51d84`. Do not implement, apply migrations, deploy, push, or change external state without Peter's explicit authorization.

## Review Target

- Branch: `feat/50.5B-crate-song-expand`
- Commit: `65d51d84ad1b04b3f739078d3fca2c7cd9cc23e4`
- Compared against: `67ab1d5e`
- Worktree: `/private/tmp/funun-505b`
- Worktree state: clean
- Scope: the three prior blockers and the five requested attack points
- Review classification: read-only targeted remediation review

## Confirmed Findings

### Critical

None confirmed.

### High

None confirmed.

### Medium

#### [Medium] Replay is neither status-safe nor reachable through the HTTP lost-response retry

- Confidence: high
- Classification: fix-during-execution
- Evidence:
  - `supabase/migrations/252_crate_capture_writer.sql:65-121`
  - `app/api/sync-library/admin/[listingId]/route.ts:188-196`
  - `app/api/sync-library/admin/[listingId]/route.ts:416-473`
  - `lib/sync-library/submission.ts:47-54`
- Violates: exact-replay/idempotency contract and truthful status reporting.
- Scenario 1 — stale RPC replay:
  1. Capture atomically admits a listing.
  2. The listing is subsequently withdrawn or removed.
  3. A service-role caller invokes the capture RPC again with the original digest.
  4. The RPC returns `outcome: replayed` at lines 84-112 before examining the current status at lines 118-121.
  5. The caller receives a successful capture response even though the listing is no longer admitted.
- Scenario 2 — actual HTTP lost-response retry:
  1. The RPC commits capture plus `pending_admit → admitted`.
  2. Its response is lost, so `captureAdmittedSong()` returns `commit_ambiguous` and the route returns 503.
  3. The client retries the HTTP request.
  4. The route reloads the now-`admitted` listing.
  5. `isValidTransition('admitted', 'admitted')` is false, so the route returns 409 at lines 190-195 before calling the replay-capable RPC.
- Impact:
  - The SQL RPC can report replay success for withdrawn or removed listings.
  - The claimed recovery from a lost RPC response does not work through the production route.
  - Staff may see a 503 followed by a 409 even though admission succeeded.
  - Any retry design must also decide how notification and audit side effects are completed without duplication.
- Fix:
  1. Permit SQL replay only when the locked listing is currently `admitted`; reject replay for withdrawn, removed, rejected, or other states.
  2. Add an explicit route-level idempotent-admit path so an already-admitted exact capture reaches replay handling instead of failing the transition guard.
  3. Define idempotent notification/audit behavior for that path; do not blindly duplicate them or silently omit the audit after an ambiguous commit.
- Regression tests:
  - RPC: exact replay while `admitted` succeeds.
  - RPC: exact replay after `withdrawn` and after `removed` fails.
  - Route: simulated committed RPC plus lost response, followed by the same admit retry, returns successful admitted state.
  - Route: the retry produces the required audit/notification outcome exactly once or through an explicitly documented idempotent mechanism.
- Release implication: migration 252 and its caller should not be applied or merged in the current form.

### Low

#### [Low] The scratch harness can still print failures and exit zero

- Confidence: high
- Classification: fix-during-execution
- Evidence:
  - `scripts/crate-scratch-verify/probe-privileges.mjs:49-55`
  - `scripts/crate-scratch-verify/probe-truncate.mjs:13-27`
  - `scripts/crate-scratch-verify/probe-concurrency.mjs:37-57`
  - `scripts/crate-scratch-verify/probe-capture-vs-reject.mjs:19-47`
  - `scripts/crate-scratch-verify/README.md:37-46`
  - `scripts/crate-scratch-verify/README.md:81-89`
- Violates: the stated guarantee that every probe exits nonzero for every failed assertion.
- Confirmed false-positive paths:
  - `probe-privileges.mjs` prints `*** HOLE ***` when the owner/superuser UPDATE or TRUNCATE succeeds, but those branches never increment `holes`.
  - `probe-truncate.mjs` prints `???` when refusal comes from the wrong mechanism or when the mutable queue cannot be truncated, but `???` does not affect the exit code.
  - `probe-concurrency.mjs` computes `outcomes` but does not assert `created + replayed`; it also does not fail when enqueue is not blocked or when the post-lock result is wrong.
  - `probe-capture-vs-reject.mjs` says both race branches were exercised, but it only validates each observed outcome. It never asserts that at least one trial admitted and at least one rejected.
  - The README run block lists only five probes and omits `probe-rls.mjs` and `probe-capture-vs-reject.mjs`, despite claiming seven passed.
- Impact: a scripted harness run can report success while a tested invariant failed.
- Fix: replace log-pattern interception with explicit assertions/counters for every condition; add one orchestrating command that executes all seven probes and stops on the first nonzero exit.
- Regression test: deliberately invert one assertion in every distinct failure branch—not merely one per file—and verify the orchestrator returns nonzero.
- Release implication: the harness cannot yet support the claimed execution-evidence strength.

#### [Low] The RLS must-fail control uses a listing that does not exist

- Confidence: high
- Classification: fix-during-execution
- Evidence: `scripts/crate-scratch-verify/probe-rls.mjs:45-56`
- Violates: the claim that dropping the evidence-role policy is proven to make an otherwise valid capture fail.
- Scenario:
  - The probe drops `crate_evidence_reads_listings`.
  - It then calls capture with hard-coded listing ID `55555555-5555-5555-5555-555555555555`.
  - No row with that ID is inserted.
  - "Listing does not exist" is therefore expected even if the dropped policy were restored.
- Impact: the positive service-role tests show the RPCs operate with the policies installed, but the advertised load-bearing negative control proves nothing.
- Fix: create a real `pending_admit` listing and passing review, demonstrate it is capturable with the policy, then run the same valid target after dropping the policy inside a rollback-scoped transaction.
- Regression test: prove the control target exists as the evidence role's owner/superuser setup session before removing the policy.
- Release implication: execution evidence must be corrected before relying on the harness for migration approval.

## Requested Attack-Point Conclusions

1. **Replay before status:** incorrect. It permits stale success and still does not repair the real HTTP retry.
2. **Widened listing grant:** no present privilege exploit confirmed. The evidence role is `NOLOGIN`, `NOINHERIT`, `NOBYPASSRLS`; application roles are refused as members; `service_role` cannot create in `public`; and current definer code fixes the transition to `pending_admit → admitted`.
3. **`USING (true)` policies:** acceptable for the cross-artist evidence role's required reads. The real narrowing is the role boundary plus column grants. The UPDATE policy could be hardened—for example, limiting visible transition states and requiring the resulting status to be `admitted`—but that is defense in depth, not the current blocker.
4. **Orphan contract:** atomicity did not introduce deletion of a live artifact. Ambiguous RPC errors deliberately carry no orphan path, and replay returns the authoritative path so only the attempt's stray copy is queued. The remaining defect is operational retry/audit completion, not artifact safety.
5. **Harness faithfulness:** the baseline is materially better and now models the relevant RLS, columns, active-listing index, and service-role execution. It is still not sufficiently trustworthy as claimed because the negative RLS control is invalid and several failure paths exit zero.

## Coverage Matrix

| Remediation item | Status | Evidence | Gap |
| --- | --- | --- | --- |
| Evidence-role legacy-table RLS | Implemented but partially verified | `248:1196-1257`; positive service-role probe code | Negative control is invalid |
| Exact empty `search_path` on all four functions | Implemented and verified | `251:38`, `252:37`, `252:265`, `253:40` | Relations and `%ROWTYPE` references are schema-qualified |
| Faithful baseline and service-role probes | Partially implemented | `baseline.sql:38-113`; `probe-rls.mjs:23-43` | False-positive and invalid-control paths remain |
| Atomic capture plus admission | Implemented and verified statically | `252:65-72`, `252:198-229` | Listing lock and transition share one transaction |
| Capture-versus-reject invariant | Implemented but incompletely verified | `probe-capture-vs-reject.mjs:31-42` | Both outcomes are not required to occur |
| Lost-response retry | Partially implemented | `252:74-113`; route `188-196` | RPC replay exists, but the route blocks the retry first |
| Orphan safety after ambiguous commit | Implemented | `crate-capture.ts:131-171`; route `426-465` | Live object is preserved; operational retry remains broken |

## Verification Evidence

| Command or evidence | Result | Notes |
| --- | --- | --- |
| `git status --short --branch` | Pass | Clean branch at the requested commit |
| `git diff --check 67ab1d5e..65d51d84` | Pass | No whitespace errors |
| `npm test -- --runInBand __tests__/migration-248-review-fixes.test.ts` | Pass | 1 suite, 52 tests |
| `npm run typecheck:strict` | Pass | Exit 0 |
| Targeted ESLint over changed TypeScript, route, helper, and probe files | Pass | Exit 0; only ESLint configuration deprecation warning |
| Scratch PostgreSQL probes | Not rerun | Review was explicitly restricted from applying migrations or changing scratch/external state; committed probe logic and claimed evidence were inspected instead |
| Full claimed `701 suites / 9042 tests` | Not independently rerun | No contradictory result observed, but this review did not reproduce the full suite |

## Release Gates

| Gate | Decision | Blocking condition |
| --- | --- | --- |
| Code merge | NO-GO | Repair status-safe, route-reachable replay and harness false positives |
| Migration apply | NO-GO | Migration 252 currently exposes the incorrect replay contract |
| Production deploy | NO-GO | Feature activation must wait for retry semantics and corrected evidence |
| Phase closeout | NO-GO | Targeted regression evidence remains incomplete |

## Exact Next Actions For Claude

1. Fix the replay contract in migration 252 and the admin route: replay only for an admitted listing, make an exact already-admitted retry reachable, and define idempotent audit/notification completion.
2. Add the four regression cases: admitted replay, withdrawn rejection, removed rejection, and HTTP lost-response retry.
3. Repair every untallied probe branch, make the RLS negative control use a real valid listing, assert both capture-vs-reject outcomes occur, and add an all-seven-probe orchestrator.
4. Rerun the scratch harness from a fresh baseline and record exact commands, exit codes, and output; then rerun strict typecheck, lint, and the relevant Jest tests.
5. Return for one bounded confirmation. Do not expand 50.5B into promotion or approval work.

## Authority Boundary

This report is not authorization to edit, commit, push, apply migrations, deploy, or change external state. Wait for Peter's explicit instruction.
