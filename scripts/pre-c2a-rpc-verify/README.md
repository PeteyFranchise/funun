# Scratch verification for migration 255 (the pre-C2a split-sheet RPC slice)

`supabase/migrations/255_pre_c2a_split_sheet_transactional_rpcs.sql` adds five `SECURITY INVOKER`
RPCs (`split_sheet_approve_or_counter`, `split_sheet_send_for_approval`,
`split_sheet_prepare_mint`, `split_sheet_finalize_mint`, `split_sheet_finalize_void`) that fold the
four split-sheet/e-sign routes' multi-step writes into single transactions. Static review and the
text-lock tests this repo already has cannot see a runtime CHECK violation, a lock behaving wrong,
a trigger firing in an unexpected order, or whether a rollback actually reverts what it claims to.
This harness applies the real migrations to a real PostgreSQL 17 instance and proves the runtime
behaviour.

**Revised after `CODEX-RESPONSE-261130-rpc-code-review.md` (NO-GO on commit d3daa0e7).**
`split_sheet_prepare_mint` is new in this revision and closes that review's C-1 finding (a mint
could bind a stale legal document to newer database state); `split_sheet_finalize_mint` and
`split_sheet_finalize_void` were both revised in place. `probe-c1-findings.mjs` is the new probe
file added for this revision; the four pre-existing probe files were updated to the new/changed
function signatures (`split_sheet_send_for_approval`'s `p_expected_status` is now mandatory,
`split_sheet_finalize_void` now takes `p_actor_user_id` and no longer takes `p_has_counter`,
`split_sheet_finalize_mint` no longer takes a party-identity-snapshot parameter).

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
# The only thing the repo lacks is the pg driver, which lives with the test
# instance. Link it rather than adding a dependency (node_modules is ignored,
# so this stays local):
ln -sfn /private/tmp/pgtest/node_modules/pg node_modules/pg

# Then run it IN PLACE, from the repo root:
node scripts/pre-c2a-rpc-verify/run-all.mjs
```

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
