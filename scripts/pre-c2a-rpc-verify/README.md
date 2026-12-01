# Scratch verification for migration 255 (the pre-C2a split-sheet RPC slice)

`supabase/migrations/255_pre_c2a_split_sheet_transactional_rpcs.sql` adds four `SECURITY INVOKER`
RPCs (`split_sheet_approve_or_counter`, `split_sheet_send_for_approval`,
`split_sheet_finalize_mint`, `split_sheet_finalize_void`) that fold the four split-sheet/e-sign
routes' multi-step writes into single transactions. Static review and the text-lock tests this
repo already has cannot see a runtime CHECK violation, a lock behaving wrong, a trigger firing in
an unexpected order, or whether a rollback actually reverts what it claims to. This harness applies
the real migrations to a real PostgreSQL 17 instance and proves the runtime behaviour.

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
cd /private/tmp/pgtest   # wherever that instance's node_modules (pg) live
node -e "const {Client}=require('pg');(async()=>{const c=new Client({host:'/private/tmp/pgtest',port:54329,user:'postgres',database:'postgres'});await c.connect();await c.query('DROP DATABASE IF EXISTS \"preC2aTest\"');await c.query('CREATE DATABASE \"preC2aTest\"');await c.end()})()"

cp /path/to/repo/scripts/pre-c2a-rpc-verify/*.mjs .
cp /path/to/repo/scripts/pre-c2a-rpc-verify/baseline.sql .
export MIGRATIONS_DIR=/path/to/repo/supabase/migrations/
export PGDATABASE=preC2aTest

node run-all.mjs
```

`run-all.mjs` itself recreates the database and re-applies the baseline before running every probe,
so once the files are copied in, a single `node run-all.mjs` is enough for a repeat run.

## The probes

| probe | proves |
|---|---|
| `probe-happy-paths.mjs` | each RPC's happy path AND at least one refusal half (empty sheet, already-used party, claim mismatch, voiding a completed envelope) |
| `probe-lifecycle-gate.mjs` | `send_for_approval` refuses `esign_pending`/`executed` and permits every other status; `approve_or_counter`'s freeze boundary does the same |
| `probe-cas.mjs` | a stale caller-supplied expected-status token loses (and leaves the row untouched) for `send_for_approval` and `finalize_void`; the correct token still succeeds |
| `probe-rollback.mjs` | a forced failure inside the transaction a `finalize_mint(is_fast_lane=true)` call is wrapped in reverts ALL SIX participant tables the plan names — `split_sheet_parties`, `split_sheets`, `project_members`, `collaborators`, `esign_envelopes`, and `work_diary_events` (asserted as a verified-never-reached, always-zero-delta table, not silently omitted) — confirming first, inside the still-open transaction, that every one of the five reachable writes actually landed |

A refusal-only probe proves nothing (a function that refuses everything would pass it too), so every
probe above pairs a refusal with a success, or a mutation with its reversion.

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
