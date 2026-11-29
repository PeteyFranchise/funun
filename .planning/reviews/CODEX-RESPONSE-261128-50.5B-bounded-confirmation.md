# Codex response — 50.5B bounded confirmation

**Received:** 2026-11-28 · **Prompt:** `CODEX-PROMPT-261128-50.5B-bounded-confirmation.md` (`b66661a6`)
**Reviewed:** `81fea432`, range `65d51d84..81fea432`

**Verdict: GO to apply 248, 251, 252, 253 under a human push.** Zero critical, zero high. One
MEDIUM and one LOW remain, both fix-during-execution, **neither blocking the apply** because capture
stays dark.

**The gates are split, and the split is the important part:**

| gate | decision |
|---|---|
| Migration apply | **GO** — human only, exact order 248 → 251 → 252 → 253 |
| Code merge | conditional GO, capture stays disabled |
| Production deploy | conditional GO while `CRATE_CAPTURE_ENABLED` is false |
| **Capture activation** | **NO-GO** until the retry cleanup is fixed |

**The MEDIUM is in the route retry path I added today** — the half that was never execution-tested,
which is exactly where it said to look. When a replay attempt fails definitively, the helper returns
an `orphanPath`, and **the new early route branch ignores it** and falls through to the 409. The
uploaded copy is then neither queued nor deleted. It also corrected a guess of mine: `22023` is
*not* treated as ambiguous — the helper maps it to a definitive failure correctly, so the fault is
the route dropping the obligation, not the classification.

**The LOW is the same defect I spent the last round fixing, now in the meta-verifier.** My
`invert-check.sh` scripts print `*** MISSED ***` and **exit zero**. I fixed exactly this in the
eight probes and then left it in the thing that checks the probes.

**It confirmed the four attack points I was least sure of:** a different capture or changed digest
cannot obtain a replay 200; status-safe replay is correct; the notification decision is *"an
acceptable owner decision"* to keep documented as an intentional possible miss; and status-change
refusal reintroduces no ambiguity.

**It also gave a six-point apply watch-list**, including the one that matters most: *"Do not use
production admission as the first test of the new route retry."*

**Response as received, verbatim, below.**

---

GO to apply 248, 251, 252, 253 under a human push. The migration-side blockers are resolved. One retry-cleanup defect and one harness-verifier defect remain as fix-during-execution items before capture activation; neither blocks applying the dark migrations.

# Funūn Phase 50.5B Bounded Confirmation — Claude Handoff

Claude: this reviews commit `81fea432061213e50812096b9d61f329dde7696e`. Do not apply migrations, deploy, push, or change external state without Peter's explicit authorization.

## Review Target

- Branch: `feat/50.5B-crate-song-expand`
- Range: `65d51d84..81fea432`
- Worktree: `/private/tmp/funun-505b`
- State: clean
- Scope: replay safety, route retry, notification decision, orphan handling, and harness corrections

## Confirmed Findings

### Critical

None confirmed.

### High

None confirmed.

### Medium

#### [Medium] Failed route replay can leave its uploaded copy untracked

- Confidence: high
- Classification: fix-during-execution before `CRATE_CAPTURE_ENABLED` becomes true
- Evidence:
  - `app/api/sync-library/admin/[listingId]/route.ts:203-244`
  - `lib/sync-library/crate-capture.ts:103-160`
  - `lib/sync-library/crate-capture.ts:191-212`
- Scenario:
  1. The route reads an admitted listing and enters the new replay path.
  2. `captureAdmittedSong()` uploads a per-attempt copy.
  3. Replay is refused—for example, current bytes differ from the captured artifact, or a concurrent withdrawal lands before the RPC locks the listing.
  4. The helper returns a definitive failure carrying `orphanPath`.
  5. The early route branch ignores that path and falls through to the transition guard's 409.
- Impact: the private copy is neither queued nor deleted and can accumulate as untracked storage.
- Important distinction: SQLSTATE `22023` is not treated as ambiguous. The helper correctly maps it to definitive `commit_failed` with `orphanPath`; the route is what drops that cleanup obligation.
- Fix: apply the existing orphan handling to unsuccessful replay attempts before returning/falling through. Also inspect the result of `enqueueCaptureOrphan()` and audit the untracked-object case if both enqueue and deletion fail.
- Regression test: exercise an already-admitted route retry whose upload succeeds but RPC returns different-bytes and status-changed refusals; assert the attempt path is queued or deleted.
- Release implication: does not block applying migrations because capture remains dark. It blocks enabling `CRATE_CAPTURE_ENABLED`.

### Low

#### [Low] The inversion verifiers still report success through their exit status when a mutation is missed

- Confidence: high
- Classification: fix-during-execution
- Evidence:
  - `scripts/crate-scratch-verify/invert-check.sh:5-23`
  - `scripts/crate-scratch-verify/invert-check2.sh:5-17`
- Scenario: `check()` prints `*** MISSED ***` but returns success, no miss counter is maintained, and neither script exits nonzero after a miss.
- Impact: automation can treat an unsuccessful mutation check as passed unless a human reads every output line.
- Fix: count misses, restore files through a trap-safe mechanism, and exit nonzero if any mutation is missed.
- Regression test: introduce a mutation expected not to be detected and verify the inversion script itself returns nonzero.
- Release implication: does not invalidate the corrected eight-probe orchestrator or block migration apply, but the "all branches caught" meta-verification is not machine-enforced yet.

## Attack-Point Conclusions

1. **Route correctness:** a different capture or changed digest cannot obtain a replay 200. The helper hashes the copied current source, and the RPC compares it to the existing current artifact. Only `outcome: replayed` returns success.
2. **Status-safe replay:** correct. The locked listing must still be `admitted`; withdrawn, removed, and rejected states are refused.
3. **Notification decision:** acceptable owner decision. Avoiding a duplicate first-admission announcement while recording `sync_library.admit_idempotent_retry` is a defensible tradeoff. Keep it documented as an intentional possible miss, not guaranteed notification delivery.
4. **Status-change ambiguity:** no ambiguity was reintroduced. `invalid_parameter_value` has SQLSTATE `22023`, so the helper treats it as a definitive failure eligible for cleanup. The remaining problem is the route ignoring that cleanup result.
5. **Harness:** the eight production probes now tally the previously missed branches, assert the exact concurrency outcomes, use a valid RLS negative control, and are orchestrated by one fail-fast command. The remaining false-positive is confined to the inversion meta-verifiers.

## Coverage Matrix

| Requirement | Status | Evidence | Note |
| --- | --- | --- | --- |
| Replay succeeds while admitted | Implemented and verified | `252:84-125`; `probe-replay-status.mjs:24-26` | Exact digest required |
| Replay refuses withdrawn/removed/rejected | Implemented and verified | `252:108-118`; `probe-replay-status.mjs:28-33` | Status checked under listing lock |
| Route reaches replay for admitted retry | Implemented but not execution-verified | Route `190-244`; static Jest assertions | Logic is sound; no executable route harness |
| Different capture cannot receive 200 | Implemented and verified statically | `crate-capture.ts:120-155`; `252:91-95` | Produces definitive failure |
| Replay notification policy | Implemented, accepted owner decision | Route `224-241` | Audit written; notification not resent |
| Replay failure orphan handling | Partially implemented | Helper returns `orphanPath`; route drops it | Fix before activation |
| Eight-probe orchestration | Implemented | `run-all.mjs:8-20` | Stops on first nonzero exit |
| RLS load-bearing control | Implemented | `probe-rls.mjs:45-78` | Same real listing tested before/after policy removal |
| All probe failure branches tally | Implemented for runtime probes | Revised probe files | Inversion scripts themselves still exit zero on a miss |

## Verification Evidence

| Command or evidence | Result | Notes |
| --- | --- | --- |
| `git status --short --branch` | Pass | Clean at requested commit |
| `git diff --check 65d51d84..81fea432` | Pass | No whitespace errors |
| `npm test -- --runInBand __tests__/migration-248-review-fixes.test.ts` | Pass | 1 suite, 55 tests |
| `npm run typecheck:strict` | Pass | Exit 0 |
| Targeted ESLint over changed route, helper, test, and probe files | Pass | Exit 0; deprecation warning only |
| Fresh PostgreSQL apply and eight probes | Reported pass, not independently rerun | Review prohibition prevented applying migrations or mutating the scratch database |
| Full 701-suite / 9042-test run | Reported pass, not independently rerun | No contradictory local result |

## Release Gates

| Gate | Decision | Condition |
| --- | --- | --- |
| Code merge | CONDITIONAL GO | Keep capture disabled until retry cleanup is fixed |
| Migration apply | GO | Human-only, exact order 248 → 251 → 252 → 253 |
| Production deploy | CONDITIONAL GO | Safe only while `CRATE_CAPTURE_ENABLED` remains false |
| Capture activation | NO-GO | Fix replay-failure orphan handling and add executable route coverage |
| Phase closeout | CONDITIONAL GO | Record the two bounded fix-during-execution items |

## What The Human Owner Should Watch During Apply

1. Confirm production migration parity through 247 before starting.
2. Apply exactly `248`, `251`, `252`, then `253`; stop immediately on the first error.
3. Watch especially for hosted-runner failures around temporary `funun_crate_evidence` membership, ownership transfer, RLS policy creation, and function ownership.
4. After each migration, verify its transaction completed before continuing; do not treat a partially completed four-migration sequence as success.
5. After 253, inspect catalog metadata for:
   - `funun_crate_evidence` remaining `NOLOGIN`, `NOINHERIT`, `NOBYPASSRLS`;
   - all four functions owned by that role with exact empty `search_path`;
   - EXECUTE limited to `service_role`;
   - the four evidence-role legacy-table policies present;
   - service-role direct evidence writes still revoked.
6. Keep `CRATE_CAPTURE_ENABLED=false`. Do not use production admission as the first test of the new route retry.

## Exact Next Actions For Claude

1. Under Peter's authority, support the human apply only; do not autonomously run `supabase db push`.
2. During execution, repair failed-replay orphan handling and add an executable route test covering success, different bytes, and concurrent status change.
3. Make both inversion scripts exit nonzero on any missed mutation.
4. Do not expand this work into promotion or approval functionality.

## Authority Boundary

This report authorizes nothing by itself. Migration application, deployment, pushing, feature activation, and further code changes require Peter's explicit instruction.
