# Scratch verification for migration 255 (the pre-C2a split-sheet RPC slice)

`supabase/migrations/255_pre_c2a_split_sheet_transactional_rpcs.sql` adds six `SECURITY INVOKER`
RPCs (`split_sheet_approve_or_counter`, `split_sheet_send_for_approval`,
`split_sheet_prepare_mint`, `split_sheet_begin_provider_mint`, `split_sheet_finalize_mint`,
`split_sheet_finalize_void`) plus a re-declaration of migration 216's `release_esign_mint_claim`,
that fold the four split-sheet/e-sign routes' multi-step writes into single transactions. Static
review and the text-lock tests this repo already has cannot see a runtime CHECK violation, a lock
behaving wrong, a trigger firing in an unexpected order, or whether a rollback actually reverts
what it claims to. This harness applies the real migrations to a real PostgreSQL 17 instance and
proves the runtime behaviour.

**Revised after `CODEX-RESPONSE-261130-rpc-code-review.md` (NO-GO on commit d3daa0e7).**
`split_sheet_prepare_mint` is new in this revision and closes that review's C-1 finding (a mint
could bind a stale legal document to newer database state); `split_sheet_finalize_mint` and
`split_sheet_finalize_void` were both revised in place. `probe-c1-findings.mjs` is the new probe
file added for this revision; the four pre-existing probe files were updated to the new/changed
function signatures (`split_sheet_send_for_approval`'s `p_expected_status` is now mandatory,
`split_sheet_finalize_void` now takes `p_actor_user_id` and no longer takes `p_has_counter`,
`split_sheet_finalize_mint` no longer takes a party-identity-snapshot parameter).

**Revised again 2026-12-01 after `CODEX-RESPONSE-261201-counter-during-mint.md` (ruling D).**
Adds `split_sheet_begin_provider_mint` (the durable `provider_in_flight` fence), four new columns
on `esign_mint_claims` (`lease_expires_at`, `claim_state`, `fence_token`, `provider_in_flight_at`),
a counter-only refusal in `split_sheet_approve_or_counter` using the claim's real persisted lease
instead of a fixed duration, a three-branch sheet-status reducer that no longer lets a sibling's
approval erase a party's objection, a defensive objection gate in `split_sheet_finalize_mint`, and a
re-declaration of `release_esign_mint_claim` that refuses to release a `provider_in_flight` claim.
`probe-mint-counter-fence.mjs` and `check-digest-identity.mjs` are the two new files this revision
adds; no existing probe file's call sites needed to change (`split_sheet_prepare_mint`'s
`RETURNS TABLE` widened with trailing columns, read by every existing caller through `SELECT *`;
`split_sheet_finalize_mint`'s signature did not change at all).

## What this is NOT

**Not the production schema.** `baseline.sql` creates only the tables these migrations need —
reconstructing some directly (verbatim DDL, cited by `file:line`) where the real migration that
created them has unrelated scope this probe does not need (`project_members`, `esign_envelopes`,
`esign_envelope_signers`, `work_diary_events` + its one relevant capture trigger). It applies the
REAL migration files verbatim wherever their own scope is narrow enough: `066`, `079`, `216`, `237`,
then `255` itself. See the comments at the top of `baseline.sql` for the full list and the reasoning
behind each choice.

## Running it

Reuses the same embedded PostgreSQL 17 instance `scripts/crate-scratch-verify/README.md`
documents starting (same binaries, same running `pg_ctl` process at `/private/tmp/pgdata`, port
54329):

```bash
# The repo lacks the pg driver, which lives with the test instance. COPY it in.
# node_modules is gitignored, so the copy stays local.
for p in pg pg-pool pg-protocol pg-types pgpass pg-connection-string \
         pg-cloudflare pg-int8 postgres-array postgres-bytea postgres-date \
         postgres-interval xtend; do
  cp -R "/private/tmp/pgtest/node_modules/$p" node_modules/
done

# Then run it IN PLACE, from the repo root:
node scripts/pre-c2a-rpc-verify/run-all.mjs
```

> ### NEVER symlink `node_modules/pg` into a worktree. It destroys the shared instance.
>
> **An earlier version of this file told you to run
> `ln -sfn /private/tmp/pgtest/node_modules/pg node_modules/pg`. That instruction
> was wrong and it caused real damage on 2026-12-03.**
>
> `npm ci` deletes `node_modules` before installing. It follows a symlink that
> points out of the tree and wipes the TARGET's contents, not just the link. So
> any later `npm ci` in a worktree carrying that symlink silently guts
> `/private/tmp/pgtest/node_modules/pg` for every other worktree on the machine.
>
> It is quiet, which is the worst part. The symlink survives, `ls node_modules/pg`
> still looks right, and the next harness run fails with
> `ERR_MODULE_NOT_FOUND ... pg/esm/index.mjs` — an error that points at the
> importing script rather than at the gutted install, so the obvious reading is
> "the harness is broken" rather than "the driver was deleted from under it".
>
> `cp -R` cannot do this. `npm ci` deletes the copy, which costs one re-copy and
> damages nothing shared. If `pg` is ever added to `package.json` as a real
> devDependency this whole step disappears, which would be the better long-term
> fix.

**Run it from the repo, and do not copy the scripts elsewhere.** `apply.mjs`
resolves the migrations directory relative to its own file location, and
`run-all.mjs` holds the scratch database name as a literal. Neither is
configurable through the environment any more, because both were real CodeQL
injection flows (`js/path-injection` and `js/sql-injection`) and `main`'s
ruleset blocks a merge on any high alert. An earlier version of this file told
you to copy the `.mjs` files into `/private/tmp/pgtest` and point
`MIGRATIONS_DIR` at the repo; that workflow no longer resolves. The comments at
the top of each constant say the same thing, so the constraint survives a
future tidy-up.

`run-all.mjs` recreates the `preC2aTest` database and re-applies the baseline
itself before every probe, so a repeat run is just the single command above.

## The probes

| probe | proves |
|---|---|
| `probe-happy-paths.mjs` | each RPC's happy path AND at least one refusal half (empty sheet, already-used party, claim mismatch, voiding a completed envelope) |
| `probe-lifecycle-gate.mjs` | `send_for_approval` refuses `esign_pending`/`executed` and permits every other status; `approve_or_counter`'s freeze boundary does the same |
| `probe-cas.mjs` | a stale caller-supplied expected-status token loses (and leaves the row untouched) for `send_for_approval` and `finalize_void`; the correct token still succeeds |
| `probe-rollback.mjs` | a forced failure inside the transaction a `finalize_mint(is_fast_lane=true)` call is wrapped in reverts ALL SIX participant tables the plan names — `split_sheet_parties`, `split_sheets`, `project_members`, `collaborators`, `esign_envelopes`, and `work_diary_events` (asserted as a verified-never-reached, always-zero-delta table, not silently omitted) — confirming first, inside the still-open transaction, that every one of the five reachable writes actually landed |
| `probe-c1-findings.mjs` | **C-1a**: a mint whose sheet changed between `prepare_mint` and `finalize_mint` is refused (`snapshot_stale`), writes no envelope, and an unchanged one still succeeds. **C-1b**: a `p_signers` set missing a required party, carrying a duplicate party id, or naming a party from a different sheet is each refused (`signer_mismatch`); the exact correct set succeeds. **M-2**: `finalize_void` derives `has_counter` fresh under its own lock, reflecting a counter-proposal that lands strictly after any pre-call read. **M-3**: a second `finalize_mint` call with the same provider request id, issued after the first already committed and deleted its claim row, returns the original envelope as `ok` rather than `claim_mismatch`, and writes no second envelope row. |
| `check-digest-identity.mjs` | a text check (not a database probe): all `agreement_digest` computation sites in migration 255 (`prepare_mint`, `begin_provider_mint`, `finalize_mint` — three after this revision) are byte-identical, asserted automatically from the file text rather than by eye; prints a line-by-line diff and exits 1 on any divergence |
| `probe-mint-counter-fence.mjs` | the eight required concurrency tests from `CODEX-RESPONSE-261201-counter-during-mint.md`, ruling (D) — see "Results, 2026-12-01 (the mint-counter fence)" below for the full list — plus a must-fail/must-succeed pair for the `release_esign_mint_claim` re-declaration |

A refusal-only probe proves nothing (a function that refuses everything would pass it too), so every
probe above pairs a refusal with a success, or a mutation with its reversion.

## Mutation test on the C-1 refusal

Per the task's verification requirement, the `snapshot_stale` check inside `split_sheet_finalize_mint`
was removed (a scratch `CREATE OR REPLACE FUNCTION` applied directly against the running test
database, never committed to the migration file) and `probe-c1-findings.mjs` was re-run alone:
`C-1a: expected snapshot_stale, got: {"outcome":"ok",...}` and `C-1a: an envelope was written
despite the stale-snapshot refusal` both failed, exactly as expected — proving the probe actually
exercises the check rather than passing vacuously. The real migration file was then re-applied via
`run-all.mjs` (which always starts from a dropped/recreated database) to restore the authentic
function, and the full suite was confirmed green again.

## `split_sheet_approve_or_counter`'s CAS is not race-tested here, and that is deliberate

Unlike `send_for_approval` and `finalize_void`, `approve_or_counter` does not accept an external
expected-status parameter for its sheet-status CAS — it derives the value it compares against from
its own `FOR NO KEY UPDATE` read, inside the same call. Taking that lock before deciding anything is
what makes an externally-triggerable stale read unreachable within one invocation: by the time any
concurrent caller could observe a "stale" status, it would first have to wait for this call's
transaction to commit, at which point its own fresh read is no longer stale. `probe-rollback.mjs` and
`probe-lifecycle-gate.mjs` both depend on exactly this lock/re-read discipline, so the CAS is proved
correct by construction rather than by a dedicated race probe.

## Results, 2026-11-30/12-01, PostgreSQL 17.12

All five migrations (066, 079, 216, 237, 255) applied in sequence against the baseline. Every probe
passed:

- Four happy paths and six refusal halves, all correct.
- `send_for_approval` and `approve_or_counter` both refuse `esign_pending`/`executed` and leave the
  row untouched; both permit every other status.
- Two stale-CAS probes (`send_for_approval`, `finalize_void`) both lose cleanly and leave the row
  untouched; the correct token succeeds immediately after.
- The rollback probe confirmed all five reachable writes landed (party backfill, sheet freeze,
  `project_members` fan-out, `collaborators` status flip, the envelope + signer rows, and the mint
  claim completion) BEFORE forcing a `23514` CHECK violation in the same transaction, then confirmed
  every one of the six participant tables (including the verified-unreached `work_diary_events`)
  matched its exact pre-call snapshot after `ROLLBACK`.

One defect was found and fixed by running this harness, not by static review: the original
`split_sheet_send_for_approval` body read `split_percentage` unqualified inside a `SELECT ... FROM
public.split_sheet_parties` where `split_percentage` is also one of the function's own OUT
parameters, raising `42702 ambiguous column reference` the first time the statement actually ran.
`CREATE FUNCTION` does not validate a plpgsql body against this class of error at creation time —
only execution does — which is exactly the gap this harness exists to close.

## Results, 2026-12-01 (this revision), PostgreSQL 17.12

Revised after `CODEX-RESPONSE-261130-rpc-code-review.md` (NO-GO on commit d3daa0e7, the four-RPC
version of 255). All five migrations (066, 079, 216, 237, 255) applied in sequence against the
baseline, 255 now defining five functions. Every probe passed, including the new
`probe-c1-findings.mjs` (C-1a, C-1b, M-2, M-3 — see the table above).

One defect was found and fixed by running this harness, not by static review:
`split_sheet_prepare_mint`'s first body combined `FOR NO KEY UPDATE` with `array_agg(...)` in the
same `SELECT`, which Postgres rejects outright (`0A000 FOR NO KEY UPDATE is not allowed with
aggregate functions`) the first time the statement ran — split into a `PERFORM 1 ... FOR NO KEY
UPDATE` lock statement followed by a separate unlocked `array_agg` read, matching the two-statement
pattern the other four functions already use for their own party-row locks.

**Mutation test on the C-1 refusal** (required by the task): the `snapshot_stale` check inside
`split_sheet_finalize_mint` was removed via a scratch `CREATE OR REPLACE FUNCTION` applied directly
against the running test database (never committed to the migration file), and
`probe-c1-findings.mjs` was re-run alone. Both of its C-1a assertions failed exactly as expected —
`expected snapshot_stale, got: {"outcome":"ok",...}` and `an envelope was written despite the
stale-snapshot refusal` — proving the probe genuinely exercises the check rather than passing
vacuously. `run-all.mjs` was then re-run, which always starts from a dropped/recreated database and
therefore restores the authentic migration file; the full suite was confirmed green again.

## Results, 2026-12-01 (the mint-counter fence), PostgreSQL 17.12

Revised after `CODEX-RESPONSE-261201-counter-during-mint.md`, ruling (D), Severity Critical. All
five real migration files (066, 079, 216, 237) applied verbatim, then migration 255 (now defining
six functions plus the `release_esign_mint_claim` re-declaration). `node
scripts/pre-c2a-rpc-verify/run-all.mjs; echo "HARNESS_EXIT=$?"` reported **`HARNESS_EXIT=0`** — real
command output, not a summary of it. Every pre-existing probe file passed unchanged, proving the
four new `esign_mint_claims` columns and the widened `split_sheet_prepare_mint` return signature
did not break any of the fourteen existing `finalize_mint` probe call sites or the three existing
`prepare_mint` call sites.

`check-digest-identity.mjs` found three `agreement_digest` computation sites (lines 919, 1203, 1451
of the migration file at the time of this run) and confirmed all three byte-identical.

`probe-mint-counter-fence.mjs`'s eight required concurrency tests, all green:

- **Test 1** — a sheet already `status='countered'` refuses `prepare_mint` (`frozen`, via the
  existing lifecycle gate); a `status='draft'` sheet carrying one directly-countered party refuses
  with `objection_detected` — the exact hole Task 1 closed, since `draft` is otherwise mintable.
- **Test 2** — a counter arriving while the preparation lease is live is refused
  `mint_in_progress`; the party row stays `pending`/`counter_proposal IS NULL` and the sheet status
  is unchanged.
- **Test 3** — an abandoned preparation (no provider start, lease backdated to expired) lets the
  counter land with no reclaim needed; the SAME stale claim row (unreclaimed) then fences the
  original minter out of `begin_provider_mint` with `lease_expired`.
- **Test 4** — after `begin_provider_mint` has transitioned the claim to `provider_in_flight`, the
  ORIGINAL preparation lease is backdated into the past, and the counter still refuses
  `mint_in_progress` — proving the `provider_in_flight` arm fires independently of the lease. This
  is the single assertion the ruling's whole fix exists to establish.
- **Test 5** — (a) a party row forced to `countered` directly is still caught by
  `begin_provider_mint`'s own defensive check (`objection_detected`) — proved at the data level
  because the counter RPC's own refusal makes it structurally impossible for a counter to reach
  that state through the RPC while the same claim's lease is live, so this is a genuine
  defense-in-depth assertion, not a redundant one; (b) `begin_provider_mint` committing first then
  fences a later counter (`mint_in_progress`); (c) two real `pg.Client` sessions, session A holding
  an open, uncommitted `begin_provider_mint` transaction on the sheet lock, session B's counter
  blocked and then lost cleanly on the functions' own `SET LOCAL lock_timeout = '3s'` — asserted
  error code `55P03` (`lock_not_available`), explicitly NOT `40P01` (deadlock), proving the shared
  lock order between these six functions holds.
- **Test 6** — a party forced to `countered` after `prepare_mint` AND after
  `record_esign_mint_provider` (the exact "billed, then objected" ordering the ruling measured)
  makes `finalize_mint` refuse `objection_detected`: zero envelopes written, sheet status NOT
  overwritten to `esign_pending`, and the claim row survives with `provider_request_id` and
  `provider_template_id` intact. The preserved identifiers were then proved actually usable, not
  merely present: `complete_esign_mint_claim` reconciled the claim using exactly those identifiers,
  and the claim row was confirmed gone afterward.
- **Test 7** — an approval lands during a live mint (`ok`, `party_transitioned=true`);
  `begin_provider_mint` still returns `ok` afterward (proving the recomputed digest is unchanged by
  the approval — approvals are not covered by the digest by design); `finalize_mint` still succeeds
  end to end; the party's `approved_at` is non-null and coherent.
- **Test 8** — the reducer defect, reproduced and then shown fixed: party A counters, party B then
  approves, and `approve_or_counter`'s own return value AND a fresh read both show the sheet still
  `countered` (never `pending_approval`), with A's row still `countered` carrying its original
  `counter_proposal` and B's row `approved`.

The must-fail/must-succeed pair for `release_esign_mint_claim`: a `provider_in_flight` claim is
refused release (`false`, row survives); a `prepared` claim with no provider id still releases
exactly as migration 216's original behaviour did (`true`, row gone) — proving the added arm is
scoped to the new state and does not change behaviour for the case 216 already handled.

### Mutation verification (five guards, five printed diffs, five exact failures)

Per the task's verification requirement, each of the five specified guards was disarmed via a
**scratch copy of the migration file outside the repo** (never a write to the committed file),
diffed against the original (diff printed below and into the session), rebuilt into a SEPARATE
scratch database (`preC2aMutant`, never `preC2aTest`), and the single named probe file was run
alone against the mutant database. The committed file on disk was never modified by this process —
confirmed by re-running `run-all.mjs` after all five mutations, which reported `HARNESS_EXIT=0`
again with every probe green.

**Mutation 1 — drop the entire counter-only refusal block in `approve_or_counter`.**

```diff
-  IF p_action = 'counter' THEN
-    -- Arm 1: a charge-capable provider call may have started. Fires
-    ... (all three arms, 57 lines) ...
-  END IF;
+  -- MUTATED FOR TESTING: the entire counter-only refusal block removed.
```

`probe-mint-counter-fence.mjs` run alone against the mutant: **5 failures.** Exact assertion text:
`Test 2: expected mint_in_progress, got: {"outcome":"ok",...,"sheet_status":"countered",...}`;
`Test 2: the party row was mutated despite the refusal: {"approval_status":"countered",...}`;
`Test 2: the sheet status changed despite the refusal: countered`; `Test 4: expected
mint_in_progress despite the expired lease, got: {"outcome":"ok",...}`; and, as a bonus
confirmation not in the required set, `Test 5b: expected mint_in_progress, got: {"outcome":"ok",...}`.
Exactly the two required tests (plus one more that exercises the same removed code) failed; every
other test — including Test 5a and Test 6, which exercise independent guards — stayed green.

**Mutation 2 — drop ONLY the `claim_state = 'provider_in_flight'` arm, leaving the lease arm
standing.**

```diff
-    -- Arm 1: a charge-capable provider call may have started. Fires
-    ... (Arm 1 only, 13 lines) ...
-
+    -- MUTATED FOR TESTING: Arm 1 (provider_in_flight) removed, Arm 2 left standing.
     -- Arm 2: a provider object already exists
```

`probe-mint-counter-fence.mjs` run alone: **1 failure** — `Test 4: expected mint_in_progress despite
the expired lease, got: {"outcome":"ok",...}`. Test 2 stayed green (`OK Test 2: a counter arriving
while the preparation lease is live is refused`), which is the exact proof the task asked for: the
two arms are independent, because Test 2's scenario (lease still live) is still caught by Arm 3
alone, while Test 4's scenario (lease expired, provider in flight) is only caught by Arm 1.

**Mutation 3 — restore the superseded two-branch status reducer.**

```diff
-    v_any_countered := EXISTS (...);
-    v_new_status := CASE
-      WHEN v_any_countered THEN 'countered'
-      WHEN v_all_approved THEN 'approved'
-      ELSE 'pending_approval'
-    END;
+    -- MUTATED FOR TESTING: restored the superseded two-branch reducer.
+    v_new_status := CASE WHEN v_all_approved THEN 'approved' ELSE 'pending_approval' END;
```

`probe-mint-counter-fence.mjs` run alone: **2 failures** — `Test 8: expected sheet_status=countered
from the approval call, got: pending_approval`; `Test 8: the sheet flipped away from countered after
a sibling approval: pending_approval`. This is a direct reproduction of the ruling's own measured
defect (A counters 40%, sheet becomes countered; B approves; sheet used to flip to
pending_approval).

**Mutation 4 — drop `finalize_mint`'s objection gate.**

```diff
-  IF v_sheet.status = 'countered' OR EXISTS (
-    SELECT 1 FROM public.split_sheet_parties
-     WHERE split_sheet_id = v_sheet.id AND approval_status = 'countered'
-  ) THEN
-    RETURN QUERY SELECT 'objection_detected'::TEXT, v_sheet.id, v_sheet.status, NULL::UUID;
-    RETURN;
-  END IF;
+  -- MUTATED FOR TESTING: finalize_mint's objection gate removed.
```

`probe-mint-counter-fence.mjs` run alone: **5 failures** — `Test 6: expected objection_detected, got:
{"outcome":"ok","sheet_status":"esign_pending","envelope_id":"..."}`; `Test 6: an envelope was
inserted despite the objection: 1`; `Test 6: the sheet was overwritten to esign_pending despite the
objection`; `Test 6: expected the claim row to survive with its provider identifiers intact, got:
null`; `Test 6: complete_esign_mint_claim could not reconcile the claim using the preserved
identifiers`. This reproduces, exactly, the ruling's measured primary scenario: the mint bills and
commits over a live objection.

**Mutation 5 — drop `begin_provider_mint`'s `objection_detected` gate.**

```diff
-  IF v_sheet.status = 'countered' OR EXISTS (
-    SELECT 1 FROM public.split_sheet_parties
-     WHERE split_sheet_id = v_sheet.id AND approval_status = 'countered'
-  ) THEN
-    RETURN QUERY SELECT 'objection_detected'::TEXT, v_sheet.id, v_sheet.status, v_claim.claim_state, v_claim.lease_expires_at, v_claim.fence_token;
-    RETURN;
-  END IF;
+  -- MUTATED FOR TESTING: begin_provider_mint's objection gate removed.
```

`probe-mint-counter-fence.mjs` run alone: **1 failure** — `Test 5a: expected objection_detected, got:
{"outcome":"ok","sheet_status":"approved","claim_state":"provider_in_flight",...}`. Every other test
stayed green, confirming this gate is independent of the lease/fence/signer/digest checks that run
alongside it in the same function.

**Restore, confirmed:** after all five mutations, `run-all.mjs` was re-run against the real,
unmodified committed file: `HARNESS_EXIT=0`, every probe (including all eight concurrency tests and
the release pair) green again.

### Label-integrity pass (`.claude/skills/label-integrity-funun/SKILL.md`)

For each name this revision introduces: the one authority that writes it, what reads it, and what
it does NOT assert.

| name | writer | readers | does NOT assert |
|---|---|---|---|
| `claim_state` | `split_sheet_prepare_mint` (`'prepared'`), `split_sheet_begin_provider_mint` (`'provider_in_flight'`) | the counter refusals in `approve_or_counter`/`send_for_approval`; `prepare_mint`'s reconcile arm; `release_esign_mint_claim` | that the state is durable across a process restart beyond the row itself — it is a column, not a lease on an external resource; a direct `UPDATE` outside these functions could still change it (same caveat the file already states for `finalize_void`'s completed-envelope guard, L-3) |
| `provider_in_flight` (the `claim_state` value) | `split_sheet_begin_provider_mint`, at the moment it transitions the claim, BEFORE the route's first DocuSeal call | every counter refusal; `prepare_mint`'s reconcile arm; `begin_provider_mint`'s own objection/digest/signer checks | that a provider object EXISTS — it asserts only that a charge-capable call MAY have started. The DocuSeal request could still fail after this transition (network error, provider-side rejection), in which case `provider_request_id` stays NULL and the claim must be reconciled (release is still refused, by design) rather than assumed billed. This is the name scrutinised hardest per the task's instruction, and the column comment is written to match: "a charge-capable call may have started," not "a provider object exists." |
| `fence_token` | `split_sheet_prepare_mint` only (`1` on insert, `coalesce(fence_token,0)+1` on reclaim) | `split_sheet_begin_provider_mint` (`fence_lost` on mismatch) | that it discriminates across claim rows — it does NOT: the row is deleted on complete/release and the counter restarts at 1 on the next insert. It discriminates only WITHIN one claim row's lifetime, which is exactly the superseded-minter case the ruling names. `claim_token` is the cross-row discriminator. The column comment states this scope explicitly rather than implying a broader guarantee. |
| `objection_detected` | returned by `split_sheet_prepare_mint`, `split_sheet_begin_provider_mint`, `split_sheet_finalize_mint` | the route (not yet wired) | that an objection was just recorded by THIS call — it was always already true (a party row already read `countered`, or the sheet did) before the call that reports it. The name describes detection of a pre-existing state, not an action. |
| `mint_in_progress` | returned by `split_sheet_approve_or_counter`, `split_sheet_send_for_approval` | the route (not yet wired) | that a provider call is DEFINITELY in flight — two of its three arms (`provider_request_id IS NOT NULL`, the lease arm) can fire before `begin_provider_mint` has ever run. The name is honest about the broader condition ("a mint is in progress") rather than over-claiming the provider-call specifically; `provider_in_flight` is the narrower, provider-call-specific name, reserved for the `claim_state` value. |
| `lease_expired` | returned by `split_sheet_begin_provider_mint` only | the route (not yet wired) | anything about WHY the lease expired (crash, slow render, abandoned tab) — only that `lease_expires_at` is NULL or in the past at the moment this function checked it. |
| `fence_lost` | returned by `split_sheet_begin_provider_mint` only | the route (not yet wired) | that the caller was malicious — the ordinary case is a legitimate minter whose own claim was reclaimed by a second, later attempt (e.g., a retried page load) after the first attempt's lease expired. |

No name's claim was found broader than the data carries after this pass; `provider_in_flight`'s
comment (quoted above, in the migration) was written narrow from the start specifically because
this is the name a reader would most likely over-trust.

### Stated residuals

- **Migration 216's `claim_esign_mint()` remains the only writer the un-migrated routes call**, and
  it never populates `lease_expires_at`, `claim_state`, or `fence_token` at all. A `split_sheet`
  claim it writes stays a NULL-lease, NULL-state row for as long as those routes keep calling it;
  the counter refusals' lease arm and claim_state arm are both unreachable for such a row by design
  (NULL never counts as live). This closes only when Task 2 of the parent slice plan switches the
  routes over to `split_sheet_prepare_mint` / `split_sheet_begin_provider_mint`. Searched: every
  caller of `claim_esign_mint`, `record_esign_mint_provider`, and `release_esign_mint_claim` across
  `app/` and `lib/` (grep for each function name) — all are the un-migrated split-sheet mint route
  and the blanket-agreement route; neither is touched by this migration.
- **Nothing calls any of these six RPCs today.** Searched: grep for `split_sheet_prepare_mint`,
  `split_sheet_begin_provider_mint`, `split_sheet_finalize_mint`, `split_sheet_approve_or_counter`,
  `split_sheet_send_for_approval`, `split_sheet_finalize_void` across `app/` and `lib/` — zero
  matches outside `supabase/migrations/` and `scripts/pre-c2a-rpc-verify/`. The migration remains
  inert until Task 2 of the parent slice plan wires the routes to call it.
- **`lint` covers `.js,.jsx,.ts,.tsx` only** (per `package.json`'s lint script), so neither
  `probe-mint-counter-fence.mjs` nor `check-digest-identity.mjs` is linted by `npm run lint`. Stated
  here rather than implied otherwise.
