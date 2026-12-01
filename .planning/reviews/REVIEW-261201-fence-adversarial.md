# Adversarial review of the counter fence — 2026-12-01

Six independent lenses over the SQL that landed in PR #233 (`0a09d23d`), every lens required to RUN
its claims against a live PostgreSQL 17 instance, then **every finding sent to a verifier told to
default to refuting**. 34 agents, 4.5M tokens.

**Result: 28 findings. 9 refuted outright, 11 confirmed, 6 partially confirmed, 2 unclear. EVERY
critical was refuted or downgraded.**

That split is the point of the exercise. The reviewers found five "criticals"; not one survived
verification at that severity. Had the findings been actioned without the adversarial stage, at
least one proposed remedy would have shipped a **worse** defect than the one it claimed to fix (see
R-1 below).

## Why merging was correct despite the finding count

The recurring verdict was **"not reachable through the intended route sequence"**. The reason is
structural and was independently enumerated by a verifier:

> Grepping `.ts/.tsx/.js/.mjs/.sql` repo-wide for all six new RPC names, excluding `migrations/255`
> and `scripts/pre-c2a-rpc-verify/`, returns nothing. Against the full set of ~105 distinct
> `.rpc('…')` names used in `app/` + `lib/`, the esign-claim names present are `claim_esign_mint`,
> `record_esign_mint_provider`, `release_esign_mint_claim`, `complete_esign_mint_claim` — all
> migration 216. None of the six.

So migration 255 is inert: unapplied, and called by nothing. And where it *will* be called, it is a
strict superset of today's guards. A verifier established that too:

> `app/api/approve/[token]/route.ts` contains **zero** occurrences of `esign_mint_claims`; its guard
> set is `assertEditable` + token expiry + already-used, all three of which
> `split_sheet_approve_or_counter` reproduces. **There is no state in which this commit makes a
> counter more likely to land than production does right now.**

## R-1 — the refutation that mattered most

**Finding (critical):** "The counter fence fails open on every claim row the live mint path writes
(`claim_state` NULL)." Reproduced: `claim_esign_mint` writes a row with all four new columns NULL,
all three refusal arms evaluate FALSE, and the counter lands.

**Verdict: REFUTED as stated**, on three grounds, each measured:

1. The claim that all three arms key only on `prepare_mint` columns is **false**. Arm 2 keys on
   `provider_request_id`, which **migration 216's own** `record_esign_mint_provider` writes, and the
   old route calls it. The blind window is `claim_esign_mint` → `record_esign_mint_provider`, not
   "every row". Measured: a second counter after the provider id exists returns `mint_in_progress`.
2. No money path is worsened, per the superset argument above.
3. **The proposed remedy was a measured regression.** "Refuse when a claim row exists with
   `claim_state IS NULL`" blocks counters **forever**, because nothing reaps abandoned 216 rows —
   only 216's own two token-matched DELETEs exist, and a countering party does not hold the dead
   claim token. The verifier demonstrated a 30-day-old abandoned claim still refusing a counter under
   the proposed arm. That directly violates ruling (D)'s own recovery rule — *"an abandoned mint that
   never entered the provider operation must stop blocking counters when its actual lease expires"* —
   in a worse form than the 1800-second defect the ruling was convened to kill.

Its second suggestion, revoking `claim_esign_mint` EXECUTE "for the split_sheet kind", is not
expressible: `instrument_kind` is an argument value, not a grantable object.

## What survived, and where it belongs

None of these is a live production defect. All are Task 2 or harness work.

### Harness coverage — the real substance

| # | finding | verdict |
|---|---|---|
| H-1 | **The harness never executes the six RPCs as `service_role`**, the only role granted EXECUTE. The probes run as `postgres`, a superuser, so the grants are never exercised at all. | CONFIRMED, and the verifier said the gap is **worse** than reported |
| H-2 | **Five reachable guards can be fully disarmed with the whole committed harness still exiting 0.** | CONFIRMED, downgraded high → medium |
| H-3 | **Test 5c HANGS forever instead of failing** when `lock_timeout` is removed, and `run-all.mjs` passes. A hanging test is worse than a failing one: CI times out rather than naming the defect. | mechanism CONFIRMED, severity → medium |
| H-4 | **No probe asserts EXECUTE privileges on any of the six RPCs**, so the `DROP`/recreate hazard on `prepare_mint` is structurally unverified. | CONFIRMED, medium, regression channel only |
| H-5 | `check-digest-identity.mjs` compares the digest **expression** but not the `FROM`/`WHERE` that feeds it. My own check was weaker than I claimed when I cited it. | CONFIRMED, downgraded to low |
| H-6 | No test asserts that an **approval lands** while the claim is `provider_in_flight` — the exact state the owner decision turns on. An escaped mutant proves the gap. | CONFIRMED, low |
| H-7 | `baseline.sql` omits `split_sheets.track_id`, so migration 237's `track_id`/`work_id` guard can never be exercised. RLS is also disabled on five of six participant tables, and `work_diary_events.kind`'s CHECK is four migrations behind production. | CONFIRMED as fact, severity low, fixture-scope |

**H-1 is the one to fix first.** Every "least privilege verified" claim about these six RPCs rests
on reading the file, not on exercising it, because the harness has never once called them as the
role that will actually call them in production.

### Task 2 traps

| # | finding | verdict |
|---|---|---|
| T-1 | **`prepare_mint` never reads `claimed_at`, so it instantly steals a live `claim_esign_mint` claim** and orphans the original minter. Reproduced end to end. | CONFIRMED, severity overstated, unreachable until Task 2 wires both paths |
| T-2 | `claim_esign_mint` takes no `split_sheets` lock, so a mint can be admitted in the same instant a counter commits. | mechanism CONFIRMED, filed severity refuted |
| T-3 | `begin_provider_mint`'s idempotent re-entry arm returns `ok` ahead of every charge-prevention check. | PARTIAL — low as shipped, medium as a Task 2 trap |
| T-4 | A transient DocuSeal failure after `begin_provider_mint` latches the sheet until reconciliation. | **REFUTED as a defect — this is ruling (D)'s required behaviour**, not a bug. Recorded so nobody "fixes" it. |
| T-5 | `begin_provider_mint`'s `forbidden` branch discloses sheet existence and status to a non-initiator. | CONFIRMED as code, REFUTED as a defect, not reachable |

### Pre-existing, not introduced here

| # | finding | verdict |
|---|---|---|
| P-1 | **`split_sheets.all_approved_at` is never cleared by any reset path**, so a sheet can read `status='countered'` while `all_approved_at` still asserts consensus. A contradictory rights record. | CONFIRMED as fact, severity low, **pre-existing in production** |
| P-2 | `split_sheet_finalize_void`'s reducer has no `approved` branch, so voiding can demote a fully-approved sheet. | downgraded, unreachable today |

P-1 is worth a ticket on its own merits. It predates all of this work and nothing in migration 255
made it worse.

## Method note

Two of the six lenses produced findings whose *mechanisms* all reproduced while their *framing* did
not survive. That is the expected shape: running SQL proves what the code does, and judgement is
still needed to say whether it matters. A review stage without an adversarial pass would have
handed over five criticals, one of which carried a remedy worse than the disease.

The full verdicts, with every reproduction transcript, are in this session's workflow journal at
`subagents/workflows/wf_a86e4b78-28d/journal.jsonl`.
