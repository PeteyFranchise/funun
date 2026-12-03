# Codex response — 2026-12-03 (second pass) — the seams between four fixes

Archived verbatim per the standing rule. Paired with
`CODEX-PROMPT-261203b-completed-slice.md`.

Returns **one Critical, one High, one Medium, one Low**, and corrects two of my claims:
it found a claim-deleting writer my enumeration missed (`complete_esign_mint_claim` from
migration 216), and it rules the exact counter sequence I described unreachable through
the new RPC protocol, while agreeing the dead-end state is reachable by other legal paths.

---

```
# Funūn Phase 50.5 Pre-C2a Seam Review — Claude Handoff

Claude: treat this as the authoritative review of commits `feadd265..0302e896` on `origin/main`. Migration 255 remains unapplied and `SPLIT_SHEET_RPC_WRITES` must remain `false`. Do not implement, apply migrations, activate the flag, deploy, or change external state without Peter’s approval.

## Review Target

- Repository: `/Users/peterzora/Desktop/funun`
- Reviewed range: `34bd3bab..0302e896`
- Commits:
  - `feadd265` — four routes wired behind the dark flag
  - `e976e94a` — mixed-protocol fence
  - `a59e952d` — `all_approved_at` repair
  - `0302e896` — refusal mutation coverage
- Current `origin/main`: `0302e896`
- Review method: read-only source and state-machine trace
- Current checkout is a different branch, `phase46-finding-handoff` at `47a58e05`, with unrelated user-owned planning changes. No files were modified.

## Direct Verdicts

### The reported `provider_in_flight` finding

**Verdict: partially right, intentionally fail-closed, but operationally incomplete.**

The enumeration missed one claim-deleting writer:

- `complete_esign_mint_claim(...)` can delete a claim when its token and non-null provider request ID match (`supabase/migrations/216_atomic_esign_mint_claims.sql:150-168`).
- `split_sheet_finalize_mint` invokes that function on success (`255_pre_c2a_split_sheet_transactional_rpcs.sql:1846-1854`).

However:

- A `provider_in_flight` claim with `provider_request_id IS NULL` genuinely has no supported exit. `release_esign_mint_claim` refuses it, `prepare_mint` only returns `reconcile`, and `finalize_void` never touches claims.
- A claim with a provider ID can be manually deleted through `complete_esign_mint_claim`, but that function only deletes the claim. It does not archive the provider object, create an envelope, or record an auditable reconciliation decision.
- The README recommends `release_esign_mint_claim` after a provider failure is confirmed, but that function cannot release `provider_in_flight` at all. The documented recovery procedure is therefore not executable as written.

The exact counter sequence in the prompt is not reachable through the new RPC protocol: `begin_provider_mint` and `approve_or_counter` serialize on the sheet lock, and a counter arriving after the transition is refused. A counter that wins the sheet lock first causes `begin_provider_mint` to return `objection_detected` before the provider call.

The dead-end is nevertheless reachable through other legal paths:

- The initiator may edit an `approved` sheet while it is still not `esign_pending`; `assertEditable` explicitly permits this with a consensus reset (`lib/split-sheets/lifecycle.ts:6-10`, `app/api/split-sheets/[id]/route.ts:142-207`).
- Such an edit after `begin_provider_mint` can make `finalize_mint` return `snapshot_stale` after DocuSeal has already been called.
- A network error from `createRequest` also leaves `provider_in_flight` with an unknown provider outcome and potentially no provider request ID (`app/api/split-sheets/[id]/mint-envelope/route.ts:1127-1161`).

This fail-closed state is intentional. The defect is that there is no complete, auditable reconciliation operation and the artist-facing copy says “give it a few minutes” for a state that does not expire.

### Seam 1 — `legacy_provider_pending`

**Verdict: Critical defect. It is not terminal when the provider ID is null; it is unsafely releasable.**

`release_esign_mint_claim` blocks only `provider_in_flight`, not `legacy_provider_pending`:

- Claim is tagged `legacy_provider_pending`: migration 255 lines 418-460.
- Release predicate blocks only `claim_state = 'provider_in_flight'`: lines 2119-2124.
- The flag-off legacy mint route automatically calls release when `createRequest` throws: `app/api/split-sheets/[id]/mint-envelope/route.ts:418-448`.
- The harness deliberately asserts this deletion succeeds: `probe-legacy-cutover-fence.mjs:437-451`.

A provider request may have been accepted or billed even though the client receives an exception. The legacy catch then deletes the only claim, allowing the next request to create another provider request and potentially bill twice. This defeats the mixed-protocol fix during the exact apply-before-activation window Peter would be operating in.

A legacy claim with a recorded provider ID has the opposite problem: release refuses it, void does not clear it, and cleanup requires a manual service-role call or database intervention.

### Seam 2 — void reducer versus claim fence

**Verdict: the status split is conceptually acceptable; the missing reconciliation path is not.**

`status='approved'` and non-null `all_approved_at` describe collaborator consensus. A live claim describes an unresolved provider operation. Those are separate facts, so voiding a signature request should not erase valid approvals merely to hide the unresolved claim.

Current `prepare_mint` still consults the claim and returns `reconcile`, so the present mint route does not incorrectly mint based only on `status='approved'`.

Do not “fix” this by clearing approvals whenever a claim survives. Instead:

- expose a distinct `reconciliation_required` operational state;
- require every mint consumer to compose consensus state with claim state;
- add a controlled reconciliation operation that resolves the claim after the provider outcome is verified.

`finalize_void` alone cannot solve the general case. A new-protocol refusal from `finalize_mint` occurs before a local envelope is inserted, so the existing void route may have no envelope row to find or archive.

### Seam 3 — migration-time backfill

**Logic verdict: correct for zero-party sheets. Operational verdict: not yet proven safe for production apply.**

Clearing `all_approved_at` when a sheet has zero parties is correct. The timestamp represents actual collaborator consensus; zero collaborators have approved nothing.

The backfill uses the existing `idx_split_sheet_parties_sheet_id` index, so its two correlated existence checks have an appropriate lookup index. But it still scans candidate `split_sheets` rows and updates every stale match in one statement without a migration-level `lock_timeout` or `statement_timeout`.

Production row count, stale-row count, and lock contention were not inspected. The statement may be inexpensive, but that is not established. Earlier `ALTER TABLE` statements in the same migration also require stronger locks, so rollout hardening should cover the whole migration rather than only the final update.

There is also an internal zero-party inconsistency: the backfill treats zero parties as not approved, while `finalize_void` calculates `v_all_approved` using only `NOT EXISTS (... approval_status <> 'approved')`, which becomes true for an empty set (`255_pre_c2a_split_sheet_transactional_rpcs.sql:1981-1984`).

## Confirmed Findings

### Critical

#### [Critical] The legacy provider-error path can delete an uncertain claim and permit a second charge

- Confidence: High
- Source fact: migration 255 tags legacy claims at lines 418-460 but release blocks only `provider_in_flight` at lines 2119-2124.
- Source fact: the flag-off route calls release after a charge-capable provider call throws at `mint-envelope/route.ts:418-448`.
- Violates: the mixed-protocol invariant that an uncertain provider outcome must never become automatically reclaimable.
- Scenario:
  1. Migration 255 is applied while the flag remains false.
  2. Legacy mint creates a `legacy_provider_pending` claim.
  3. DocuSeal accepts or bills the request, but the HTTP client throws before returning the request ID.
  4. The catch calls `release_esign_mint_claim`.
  5. The claim is deleted.
  6. A retry creates a second provider request.
- Impact: duplicate provider objects and potentially duplicate billing during the planned apply-before-activation window.
- Minimum fix in unapplied SQL:
  - Change release to refuse both uncertain states:
    `claim_state IS DISTINCT FROM 'provider_in_flight'`
    **and**
    `claim_state IS DISTINCT FROM 'legacy_provider_pending'`.
  - This preserves migration-216 blanket-agreement behavior because `NULL IS DISTINCT FROM ...` remains true.
  - Stop treating successful release of `legacy_provider_pending` as a required regression behavior.
- Regression test:
  - A legacy claim with null provider ID and `legacy_provider_pending` must survive release.
  - A second `claim_esign_mint` call must return `reconcile`.
  - A NULL-state blanket-agreement claim must remain releasable.
- Release implication: migration apply and activation are NO-GO.

### High

#### [High] Uncertain provider claims have no complete, auditable reconciliation operation

- Confidence: High
- Source fact:
  - `prepare_mint` returns `reconcile` without writing: lines 1232-1273.
  - Provider exceptions deliberately preserve the claim: route lines 1145-1161.
  - `finalize_mint` refusals preserve it: lines 1679-1727.
  - `finalize_void` never reads or writes `esign_mint_claims`: lines 1869-2090.
  - Release refuses `provider_in_flight`: lines 2119-2124.
  - The documented inventory is read-only: README lines 653-691.
- Reasoning: `complete_esign_mint_claim` is a raw deletion primitive for claims with a provider ID, not a reconciliation workflow. It does not prove the provider object was archived, adopt it locally, record who made the decision, or handle a null provider ID.
- Reachable scenario:
  1. `begin_provider_mint` succeeds.
  2. DocuSeal is called.
  3. The request throws ambiguously, provider recording fails, or an allowed concurrent edit makes finalization return `snapshot_stale`.
  4. The claim remains permanently fenced.
  5. Counter and resend responses tell users to wait a few minutes even though time cannot clear the state.
- Impact: a split sheet can be permanently unable to counter, resend, or mint without privileged manual database work.
- Minimum correct design:
  - Add an explicit service-role-only `split_sheet_reconcile_mint_claim` operation.
  - Require exact sheet ID, claim token, expected claim state, and expected provider ID/null state as CAS inputs.
  - Support explicit operator decisions such as:
    - provider confirmed absent;
    - provider confirmed archived/voided;
    - provider object adopted and recorded.
  - Preserve an audit record of actor, decision, provider evidence, and timestamp.
  - Do not expose it directly to artists; the authority must be a defined support/admin role.
  - Return a distinct `reconciliation_required` outcome and user message rather than `mint_in_progress`.
- Regression test:
  - Exercise `begin → ambiguous provider failure → reconcile → new mint`.
  - Exercise `begin → provider ID recorded → provider void confirmed → reconcile → new mint`.
  - Prove an artist or ordinary service caller cannot silently abandon an uncertain billed object.
- Release implication: migration apply remains NO-GO until Peter rules who holds reconciliation authority and that path is implemented.

### Medium

#### [Medium] The `all_approved_at` fix is not table-wide and stale timestamps can be recreated immediately

- Confidence: High
- Source fact:
  - Flag-off counter changes status but does not clear the timestamp: `approve/[token]/route.ts:340-369`.
  - Flag-off resend resets every party and status but not the timestamp: `send-for-approval/route.ts:153-175`.
  - The legacy void helper returns only a status and never clears the timestamp: `lib/split-sheets/envelopes.ts:197-210`.
  - The flag-on void resume path deliberately delegates to that legacy helper: `void/route.ts:345-353`.
  - An approved-sheet party edit resets status to draft, but `replace_split_sheet_parties_transactional` never clears `all_approved_at`: route lines 191-207 and migration 172 lines 124-155.
  - The migration backfill runs only once: migration 255 lines 2137-2175.
- Scenario:
  1. Migration 255 repairs all stale rows.
  2. Before activation, the legacy counter, resend, void, or edit path runs.
  3. Consensus is broken or reset, but the timestamp survives.
  4. The database is contradictory again.
  5. Even after activation, the legacy void-resume and ordinary edit paths can recreate it.
- Impact: migration 255 does not establish the claimed invariant; future evidence consumers can read false consensus.
- Fix:
  - Clear `all_approved_at` in every consensus-breaking writer, including flag-off routes, the void resume helper, and `replace_split_sheet_parties_transactional`.
  - Prefer a database-level invariant or shared reducer so a future writer cannot bypass it.
  - Re-run the backfill only after all producers are fixed.
- Regression test:
  - Flag-off counter.
  - Flag-off resend.
  - Approved-sheet party replacement/reset to draft.
  - Void resume with all approved and with a counter.
  - Each must assert both status and timestamp.
- Release implication: activation and phase closeout are NO-GO.

### Low

#### [Low] Zero-party consensus semantics differ between backfill and `finalize_void`

- Confidence: High
- Source fact:
  - Backfill explicitly clears zero-party sheets: lines 2154-2175.
  - `finalize_void`’s `NOT EXISTS(non-approved)` evaluates true for zero parties: lines 1981-1984.
- Impact: an abnormal zero-party sheet reaching `finalize_void` could be returned to `approved` and stamped even though the backfill defines that state as invalid.
- Fix: calculate `v_all_approved` as `EXISTS(any party) AND NOT EXISTS(non-approved party)`.
- Regression test: zero-party `finalize_void` must not produce `approved` or a non-null `all_approved_at`.
- Release implication: fix before closeout; it is not the primary apply blocker.

## Coverage Matrix

| Decision or requirement | Status | Evidence | Gap |
| --- | --- | --- | --- |
| All four routes remain dark behind one flag | Implemented and verified statically | `rpc-writes-flag.ts:1-19` | Flag remains false |
| Mixed-protocol claims cannot be automatically reclaimed | Partially implemented | migration 255 lines 418-460, 1237-1273 | Release still deletes `legacy_provider_pending` |
| Provider-in-flight claims survive uncertain outcomes | Implemented and verified statically | lines 2119-2124; route 1145-1161 | No supported resolution path |
| Counter cannot cross the new provider fence | Implemented but not rerun locally | lines 604-652, 1416-1542 | Exact prompt counter sequence is blocked |
| Void preserves valid approval consensus | Implemented for normal RPC void | lines 1971-2071 | Resume path remains legacy |
| `all_approved_at` always matches current consensus | Partially implemented | lines 727-771, 954-964, 2062-2071 | Legacy, edit, and resume writers remain |
| Migration-time stale-row repair | Implemented but production-unverified | lines 2137-2175 | No production scale/lock evidence |
| All 48 refusal mutations caught | Implemented; evidence not independently rerun | commit `0302e896` | Proves refusal firing, not state-machine liveness |
| Human/operator reconciliation | Missing | README only inventories rows | No executable, auditable workflow |
| Task 3 durable void intent | Intentionally deferred | pre-C2a plan Task 3 | Still needed for provider/local partial failures |

## Measurement Ruling

The reported `717 OK / 0 FAIL` and `0/48 escaped` are credible evidence for what they measure. Commit `0302e896` records mutation-match-count checks, before/after migration hashes, and a complete acceptance sweep.

They do not prove liveness or recoverability. In fact, one harness test currently enshrines the unsafe behavior by requiring a `legacy_provider_pending` claim to be releasable.

I did not independently rerun the destructive mutation harness because the active checkout is on another branch with user-owned changes and the harness repeatedly mutates/restores the migration while recreating its scratch database. The source and recorded execution evidence were inspected read-only.

## Needs Verification Before Apply

- Obtain production counts for:
  - total `split_sheets`;
  - rows with non-null `all_approved_at`;
  - rows the backfill would clear;
  - existing `esign_mint_claims` by instrument kind and state.
- Run `EXPLAIN` for the backfill against production-like statistics.
- Add a migration-level `lock_timeout` and appropriate `statement_timeout`, covering the earlier `ALTER TABLE` operations as well as the backfill.
- Choose a quiet apply window and document retry behavior if lock acquisition times out.
- Verify the provider’s actual billing point. Source comments still contain “bills on completion” claims while this review’s governing domain statement says DocuSeal bills on send.

## Verification Evidence

| Command or evidence | Result | Notes |
| --- | --- | --- |
| `git log --oneline --reverse feadd265^..0302e896` | Pass | Confirmed the four-commit order |
| `git diff --check feadd265^..0302e896` | Pass | No whitespace errors |
| Full `claim_state`/claim-writer inventory on `origin/main` | Pass | Found the missed `complete_esign_mint_claim` writer and no claim access in `finalize_void` |
| Route trace for flag-off and flag-on mint paths | Pass | Confirmed unsafe legacy release and new-protocol fail-closed behavior |
| `all_approved_at` writer/reset inventory | Fail against claimed invariant | Legacy, edit, and resume paths can recreate stale timestamps |
| PostgreSQL mutation harness | Not independently rerun | Commit evidence reports 717/0 and 0/48 escaped |
| Production backfill scale/locks | Unavailable | Must be measured before apply |

## Release Gates

| Gate | Decision | Blocking condition |
| --- | --- | --- |
| Code merge as a completed remediation | NO-GO | Critical legacy release defect and missing reconciliation workflow |
| Migration 255 apply | NO-GO | Block `legacy_provider_pending` release, define reconciliation authority, fix stale timestamp producers, and perform rollout preflight |
| Production deploy | CONDITIONAL GO | Only if migration 255 remains unapplied and `SPLIT_SHEET_RPC_WRITES` remains false; the migration/activation rollout is NO-GO |
| Flag activation | NO-GO | Reconciliation and invariant gaps remain |
| Phase closeout | NO-GO | Task 3 and the confirmed seams remain unresolved |

## Exact Next Actions For Claude

1. Patch migration 255 so `release_esign_mint_claim` refuses both `provider_in_flight` and `legacy_provider_pending`, while preserving NULL-state blanket-agreement release behavior.
2. Replace the harness expectation that legacy pending is releasable with:
   - uncertain legacy claim survives release;
   - retry returns `reconcile`;
   - blanket-agreement release still succeeds.
3. Present Peter with a narrow owner decision: which support/admin role may declare a provider request absent, voided, or adopted.
4. After that ruling, design an explicit auditable reconciliation RPC and route. Do not make ordinary `finalize_void` or the generic release helper silently assume this authority.
5. Correct every remaining consensus-breaking writer:
   - flag-off approve/counter;
   - flag-off resend;
   - legacy void and void resume;
   - approved-sheet party replacement/reset.
6. Add the zero-party term to `finalize_void`’s consensus calculation.
7. Add a state-machine test covering the whole sequence from provider fence through failure, reconciliation, and successful retry. Refusal mutation tests alone are insufficient.
8. Measure the production backfill scope and add migration-level timeout controls before requesting apply approval.
9. Update the pre-C2a plan status: Task 2 is merged dark, not “not started.”

## Authority Boundary

This handoff is a review report, not authorization to edit code, apply migration 255, query or mutate production, activate the flag, deploy, commit, or push. Wait for Peter’s explicit instruction before taking any of those actions.
```
