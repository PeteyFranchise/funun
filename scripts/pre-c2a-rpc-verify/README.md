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

**Revised again 2026-12-03 to close a Codex Medium finding: `split_sheets.all_approved_at` was
never cleared by any reset path, so a sheet could assert consensus it no longer had.** The
invariant: `all_approved_at IS NOT NULL` if and only if every party on the sheet currently reads
`approval_status = 'approved'`, and when it stays non-NULL across a write the original value is
preserved (`coalesce(all_approved_at, v_now)`), never re-stamped. Five write sites in the migration
needed a change: `split_sheet_approve_or_counter`'s approve branch now uses `coalesce(...)` instead
of an unconditional `v_now` and clears to `NULL` when not all approved (previously it left a stale
value standing); its counter branch now also clears `all_approved_at` to `NULL` (previously it never
touched the column at all); `split_sheet_send_for_approval` now clears it on the same write that
resets every party's cycle (previously never touched); `split_sheet_finalize_mint`'s fast lane now
uses `coalesce(...)` instead of an unconditional `v_now` (previously could re-stamp an existing
consensus); and `split_sheet_finalize_void` now derives `v_all_approved` fresh under its own lock
and uses the same three-branch status reducer `approve_or_counter` uses (`countered` > `approved` >
`pending_approval`), with `all_approved_at` set accordingly -- **this is a behaviour change**: a void
on a fully-approved sheet with no counters now returns the sheet to `approved` (timestamp intact)
rather than demoting it to `pending_approval`, per the owner's ruling that a void withdraws the
signature request, not the approvals already given. A backfill `UPDATE`, added as its own numbered
section at the end of the migration, repairs every pre-existing stale row at apply time -- scoped to
clear a sheet with any non-approved party OR zero party rows, not merely a sheet with one specific
kind of staleness. `probe-all-approved-at-invariant.mjs` is the new probe file this revision adds
(eight required tests plus must-succeed partners); `probe-invariant-sweep.mjs` is a second new file,
registered absolutely last in `run-all.mjs`, that asserts the invariant directly across every row
every probe file in the suite left behind. `probe-happy-paths.mjs`'s `finalize_void` happy-path
assertion was updated for the status/timestamp behaviour change (see that file's own comment for
why). All five site changes were mutation-verified: each was reverted to its pre-fix shape in a
scratch `CREATE OR REPLACE FUNCTION` against the running test database (never committed), the exact
named probe confirmed to fail, then the real migration file was re-applied via `run-all.mjs` and the
full suite reconfirmed green.

**Revised 2026-12-05: `record_esign_mint_provider` is re-declared idempotent, because the P9 retry
made a single-shot function retryable.** Migration 216's predicate ends `AND provider_request_id IS
NULL`, so once the column is set the UPDATE matches nothing and the function returns FALSE. Harmless
until the mint route gained a retry on 2026-12-03. After that, a first call that COMMITTED but lost
its response made the retry report failure, and the route archived a DocuSeal submission that had
been recorded correctly. The retry I added to fix one defect created another; found by
`CODEX-RESPONSE-261205-reconciliation-authority.md` and confirmed by reading 216's predicate.

The predicate now also admits a row carrying this exact provider id, so a same-id retry succeeds. A
DIFFERENT id still returns FALSE and must: two provider objects for one claim is a reconciliation
case, never a retry. `provider_recorded_at` and `provider_template_id` are coalesced rather than
overwritten, so a retry cannot move the moment the object was first recorded or erase a template id
it omits. The widened arm only ever ADMITS a row the old predicate refused, so nothing that
succeeded before can fail now, and `blanket_agreement` is untouched.

**One of the three mutations ESCAPED on the first attempt, and that is the useful part of this
entry.** The timestamp assertion originally compared the two observed values directly. Replacing the
coalesce with a bare `NOW()` produced `MUTATED_EXIT=0`: both calls landed inside the same
millisecond, the pg driver returns millisecond-precision Dates, and the comparison passed by
coincidence. The assertion now pins `provider_recorded_at` to a known past instant first, so a
re-stamp has to move it by months and no clock accident can hide it. Re-run against the same
mutation: `MUTATED_EXIT=1`, failing with
`provider_recorded_at moved off the pinned value`.

| mutation | assertion that it landed | result |
| --- | --- | --- |
| revert to 216's `provider_request_id IS NULL` | `MUTATION_LANDED`, live definition changed | `MUTATED_EXIT=1`; the same-id retry assertions FAIL, one reading `the route would archive a recorded submission` |
| replace the coalesce with a bare `NOW()` | `MUTATION_LANDED` | **first attempt escaped, `MUTATED_EXIT=0`**; after pinning the timestamp, `MUTATED_EXIT=1` |
| drop the `provider_request_id` condition entirely | `MUTATION_LANDED` | `MUTATED_EXIT=1`; the different-id must-fail block FAILs and the stored id is overwritten |

Nine new assertions in `probe-legacy-cutover-fence.mjs` (Test 7e and its must-fail set), each with a
must-succeed partner: the first record lands, a same-id retry succeeds, the timestamp is pinned and
preserved, a template-less retry preserves the stored template id, a different id is refused and
overwrites nothing, and a stranger `claim_token` is still refused exactly as 216 did. `run-all.mjs`
after restoring: exit 0, **740 OK / 0 FAIL**. Full CI validate gate green, 5 of 5, 715 suites and
9291 tests.

Deliberately NOT done here, and still open: validating `archiveSubmission`'s response rather than
only that DELETE returned, persisting the provider id to a durable ledger, releasing the claim
automatically on a confirmed archive, and a non-database fallback signal for when the failure being
handled is itself a database outage. All four need the reconciliation ledger that the same review
rules on, which is a planned slice rather than a follow-up commit.

**Revised again 2026-12-03 for four gaps the review and its own verification both missed** (the
completeness pass over `CODEX-RESPONSE-261203b-completed-slice.md`). None was reachable through a
refusal probe, which is the running theme: all four live in accept paths, liveness, or error
handling, and the 48-site mutation census covered refusals only.

- **A second permanent dead end (P2).** `claim_esign_mint`'s new gate was `claim_state IS NOT NULL`
  while its sibling in `split_sheet_prepare_mint` names the two uncertain states. The broad version
  also caught `'prepared'`, which means prepare ran and NOTHING reached DocuSeal, since
  `split_sheet_begin_provider_mint` is the only path to the provider and transitions to
  `'provider_in_flight'` first. Because `claim_esign_mint` is the legacy route's only entry point,
  any flag-on mint interrupted before the fence stranded its sheet forever with the flag off. Now
  narrowed to match the sibling. The flag-rollback case it was reaching for is already covered three
  independent ways (claim_token rewrite, fence_token increment, begin_provider_mint's own lease), and
  the age check returns `'busy'` first anyway. Test 5a was asserting the refusal where it was free
  and never advanced the clock to see what it cost; it now tests both halves, with 5a2/5a3 as the
  must-fail partners proving age never frees an uncertain claim even after 24 hours.
- **Two claim leaks (P3).** The fence-token sanity check and the party-set re-assertion both
  `return`ed without releasing, while the very next failure path released. Both now release.
- **An unreachable ACCEPT arm (P4).** `begin_provider_mint` returned `'ok'` for a claim already
  `'provider_in_flight'`, called an idempotent re-entry. Nothing could reach it, since the route
  always holds a token prepare_mint just minted and prepare_mint returns `'reconcile'` on such a
  row. But the route reads `'ok'` as clearance to call DocuSeal, so the unreachability was incidental
  rather than enforced, and a hand-invoked "resume the stuck mint" call would have been cleared to
  send. It now returns `'already_in_flight'`, mapped explicitly in the route and added to the
  `BeginProviderMintOutcome` union so the switch's exhaustiveness check catches an unmapped
  money-path outcome at compile time.
- **A destroyed provider id (P9).** When `record_esign_mint_provider` failed AFTER `createRequest`
  succeeded, both paths returned 503 and dropped the only copy of `created.requestId`: no logger in
  the file, not in the body, and the claim left with `provider_request_id` NULL, which the release
  functions now deliberately refuse. A real signable submission stood with no record of it anywhere.
  Now retries the record once and otherwise archives the submission. The completeness pass named only
  the flag-on site; the legacy copy is byte-identical and live today, so both were fixed.

**The billing point, settled.** `archiveSubmission`'s comment records a LIVE confirmation at the
provider gate on submission 9477116: an archived submission stays `pending`, never reaches
`completed`, and therefore never bills. `lib/esign/docuseal.ts:18` says the same ("every completed
document ... bills $0.20") and `app/(admin)/admin/esign-usage/page.tsx` counts on `completed_at` for
that reason. So **DocuSeal bills per completed document, not on send**, and the lone
`*** BILLS HERE ***` marker on the createRequest call was the outlier. Both marker sites are
corrected. That call is still the point of no return, because anything signable can be completed and
therefore billed, so none of the claim discipline changes -- but it is why archiving is a real
remedy rather than a tidy-up, and the owner's own commercial terms remain the authority over every
comment in this repo.

**Mutation-verified, both new SQL guards**, each asserting the mutation landed by diffing
`pg_get_functiondef` before and after:

| mutation | result |
| --- | --- |
| restore the broad `IS NOT NULL` gate | `MUTATED_EXIT=1`; Test 5a's live-claim, abandoned-claim and reclaimed-row assertions all FAIL |
| turn `'already_in_flight'` back into `'ok'` | `MUTATED_EXIT=1`; Test 5c FAILs with `expected 'already_in_flight', got: ok` |

The second run still carried the first mutation, so its Test 5a failures repeat; Test 5c is
P4-specific and failed only under the P4 mutation, which is what makes the attribution sound.
`run-all.mjs` after restoring: exit 0, **731 OK / 0 FAIL**. Full CI validate gate green, 5 of 5.
The legacy body hash moved a second time, for P9, and the note at the constant records both moves.

**Revised again 2026-12-03 after `CODEX-RESPONSE-261203b-completed-slice.md`'s Critical finding.**
The previous revision's two guards on `release_esign_mint_claim` looked like they covered each other
and did not. `claim_esign_mint` tags every `split_sheet` claim `'legacy_provider_pending'` at insert
with `provider_request_id` NULL, and the legacy mint route records a provider id only AFTER
`createRequest` returns. So a DocuSeal call that was accepted and BILLED, whose response then
failed, left exactly the one shape both arms missed: tag set, id still NULL. The route's own catch
deleted it and the artist's retry opened a SECOND billable submission. **This file asserted that
deletion SUCCEEDS** (the old Test 7), which is why 717 passing assertions did not catch it: mutation
completeness proves refusals fire, not that the set of refusals is the right set.

Three changes, and the second exists only because of the first:

- `release_esign_mint_claim` gains `AND claim_state IS DISTINCT FROM 'legacy_provider_pending'`, so
  it now refuses to delete a claim in EITHER uncertain state. NULL is untouched by both arms
  (`NULL IS DISTINCT FROM` any literal is TRUE), so `blanket_agreement` keeps migration 216's
  behaviour byte for byte and a `'prepared'` claim stays releasable.
- A new `release_esign_mint_claim_unsent` for the one case the route can prove. Strictness alone
  would have stranded every failed legacy mint permanently, because this slice ALSO removed the
  legacy path's self-healing 900 second lease for `split_sheet` (`claim_esign_mint` returns
  `reconcile` for any non-NULL `claim_state` BEFORE its `claimed_at` age check, and the migration
  backfills every existing row) -- a liveness regression the previous revision introduced and nobody
  noticed. The new function's predicate reaches ONLY `('legacy_provider_pending', NULL)`, so it
  cannot touch migration 255's own protocol, a `blanket_agreement` claim, or a claim that already
  recorded a provider id.
- `DocuSealProvider.createRequest` now throws `EsignProviderError` carrying `submissionAttempted`.
  `createRequest` is TWO HTTP calls and only the second (`POST /submissions`) creates the billable
  object, so a failure in the first provably cannot have billed. The flag-off route releases only on
  `submissionAttempted === false`, and otherwise leaves the claim for reconciliation. That boundary
  is set by WHERE execution got to, not by matching on a message string.

`probe-legacy-cutover-fence.mjs`'s Test 7 was rewritten from a single wrong assertion into a
must-fail/must-succeed matrix: the uncertain claim survives release, a retry returns `reconcile`,
`release_esign_mint_claim_unsent` does release that same shape, a fresh legacy mint then claims
normally (liveness, the point of the function existing), and four separate must-fail blocks prove
the new function refuses a claim with a provider id, a `'prepared'` claim, a `'provider_in_flight'`
claim, and a NULL-state `blanket_agreement` claim. One block per shape, because a combined
assertion cannot say which arm of the predicate did the work.

**Mutation-verified, both SQL guards and the TypeScript classification.** Every mutation asserted
that it LANDED before the test was trusted, by diffing `pg_get_functiondef` before and after; a
silently no-opped mutation has produced a false "verified" in this repo before, and on this run the
first attempt failed with `role "peterzora" does not exist` while the probe still exited 0, which is
exactly that trap caught by the assertion rather than by the result.

| mutation | assertion that it landed | result |
| --- | --- | --- |
| strip `legacy_provider_pending` from `release_esign_mint_claim` | `MUTATION_LANDED`, guard present before=true after=false | probe `MUTATED_EXIT=1`, 3 FAILs, including `expected reconcile on retry, got: claimed` -- the double charge made visible |
| widen `release_esign_mint_claim_unsent` to any matching token | `MUTATION_LANDED`, guard removed | probe `MUTATED_EXIT=1`, all 4 must-fail blocks FAIL |
| `phase = { submissionAttempted: true }` (always ambiguous) | line diff printed | suite exit 1, the 5 `=false` tests FAIL |
| delete `phase.submissionAttempted = true` (never ambiguous) | flip sites 0 | suite exit 1, the 3 `=TRUE` tests FAIL |

**Restore confirmed:** `run-all.mjs` re-run after each SQL mutation reported exit 0 with 725 OK and
0 FAIL; `lib/esign/docuseal.ts` was restored byte-identical (`diff` clean) and its suite returned to
36 passing. Full CI validate gate green afterwards, 5 of 5 steps.

**Revised again 2026-12-03 after `CODEX-RESPONSE-261203-fence-and-route-wiring.md`'s Critical
finding and the owner's ruling.** The flag cutover could run migration-216's `claim_esign_mint()`
and migration-255's `split_sheet_prepare_mint()` concurrently against the same subject, because a
migration-216 split-sheet claim writes `claim_state`/`lease_expires_at`/`fence_token` as NULL and
`provider_request_id` as NULL until the provider call returns -- a shape every claim_state check in
this file treated as abandoned and safely reclaimable, even while a legacy DocuSeal call might be in
flight. The owner ruled: treat a migration-216 split-sheet claim as potentially provider-in-flight,
unconditionally -- never auto-reclaimable, always requiring reconciliation. Migration 216's FILE is
untouched (checksum-pinned); the fix lives entirely in unapplied migration 255:

- A new `claim_state` value, `'legacy_provider_pending'`, added to the CHECK constraint (now
  DROP-then-ADD rather than the narrower IF-NOT-EXISTS guard, so it correctly widens an
  already-applied narrower constraint too).
- A backfill `UPDATE` that tags every existing `split_sheet` claim with `claim_state IS NULL` as
  `'legacy_provider_pending'` at apply time -- scoped to `split_sheet` only; `blanket_agreement`
  rows are untouched.
- `claim_esign_mint()` is re-declared from migration 255 (the same discipline
  `release_esign_mint_claim()` already used): new split-sheet claims it writes are tagged
  `'legacy_provider_pending'` instead of staying NULL, and a NEW guard refuses to auto-reclaim ANY
  claim whose `claim_state` is already non-NULL -- closing the symmetric flag-ROLLBACK direction,
  where this function is what a reverted legacy route calls next against a still-outstanding
  migration-255 claim.
- `split_sheet_prepare_mint`'s reconcile check, both counter-refusal arms
  (`split_sheet_approve_or_counter`'s Arm 1 and `split_sheet_send_for_approval`'s combined
  condition), now treat `'legacy_provider_pending'` exactly like `'provider_in_flight'`.
- `split_sheet_finalize_mint` now REQUIRES `claim_state = 'provider_in_flight'` before writing
  anything -- closing the review's own Low finding that the durable fence was previously only a
  route convention.
- `release_esign_mint_claim()` needed NO change: its existing refusal arm only blocks
  `'provider_in_flight'`, so a token-matched release of a `'legacy_provider_pending'` claim -- the
  legacy route's only cleanup path after a failed provider call -- keeps working exactly as before.

`probe-legacy-cutover-fence.mjs` is the new probe file this revision adds, covering the nine
required regression tests and their must-succeed partners. `probe-happy-paths.mjs`,
`probe-c1-findings.mjs`, `probe-rollback.mjs`, and `probe-mint-counter-fence.mjs` were all updated to
call `split_sheet_begin_provider_mint` before every `finalize_mint` call that expects to reach the
digest/signer/objection checks (previously several of them stopped at `record_esign_mint_provider`
and never fenced the claim, which the new `claim_state='provider_in_flight'` requirement now
refuses as `claim_mismatch`).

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
| `probe-legacy-cutover-fence.mjs` | the nine required mixed-protocol/cutover tests from `CODEX-RESPONSE-261203-fence-and-route-wiring.md`'s Critical finding and the owner's ruling — see "Results, 2026-12-03 (the legacy-cutover fence)" below for the full list — each paired with a must-succeed (or, for Test 7, must-fail) partner |
| `probe-all-approved-at-invariant.mjs` | the eight required tests closing the `all_approved_at` Codex Medium finding — see "Results, 2026-12-03 (the all_approved_at invariant)" below for the full list — each paired with a must-succeed partner; the clock-sensitive "value unchanged, not merely non-NULL" assertions use a deliberately backdated timestamp (e.g. `2020-01-01`) rather than a tight wall-clock comparison, because two RPC calls issued back-to-back can land within the same `now()` tick and a naive before/after diff passed vacuously under a real mutation during verification |
| `probe-invariant-sweep.mjs` | registered absolutely last in `run-all.mjs`: one query asserting the `all_approved_at` invariant directly across every `split_sheets` row left behind by every OTHER probe file in the suite, not just its own -- worth more than any single probe's assertion because it catches a write site nobody thought to name a dedicated test for |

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

- **CORRECTED 2026-12-03 — this bullet's own claim was wrong, and the wrongness was a real,
  measured duplicate-billing path, not a cosmetic gap.** This originally said migration 216's
  `claim_esign_mint()` leaves a `split_sheet` claim as a NULL-lease, NULL-state row for as long as
  the un-migrated routes keep calling it, and that "the counter refusals' lease arm and claim_state
  arm are both unreachable for such a row by design (NULL never counts as live)" — stated as if
  that were safe. `CODEX-RESPONSE-261203-fence-and-route-wiring.md`'s Critical finding showed it is
  NOT safe: `split_sheet_prepare_mint` read that same NULL/NULL/NULL shape as "abandoned" and
  reclaimed it, even while the legacy route's own DocuSeal call might still be in flight. Fixed in
  this same file: `claim_esign_mint()` is now re-declared to tag every split-sheet claim it writes
  `claim_state = 'legacy_provider_pending'` instead of leaving it NULL, and the lease arm and
  claim_state arm (both counter refusals, `prepare_mint`'s reconcile branch, and `claim_esign_mint`'s
  own reclaim check) now all treat that value as live — reachable and refusing, not unreachable.
  Nothing in migration 216's own FILE changed; it remains checksum-pinned.
- **STALE as of a later commit, correction added 2026-12-03, out of scope for this revision to
  resolve further.** This originally said nothing calls any of these RPCs. That is no longer true:
  `app/api/approve/[token]/route.ts` and `app/api/split-sheets/[id]/mint-envelope/route.ts` now call
  them, behind `SPLIT_SHEET_RPC_WRITES` (false in production). This is exactly
  `CODEX-RESPONSE-261203-fence-and-route-wiring.md`'s Low finding #8 ("the phase plan and state
  still say Task 2 has not started") — reconciling the plan/state documents is a separate task from
  this migration's own fix and is not done here; named so a future reader does not trust this
  sentence over `git grep`.
- **`lint` covers `.js,.jsx,.ts,.tsx` only** (per `package.json`'s lint script), so neither
  `probe-mint-counter-fence.mjs` nor `check-digest-identity.mjs` is linted by `npm run lint`. Stated
  here rather than implied otherwise.

## Results, 2026-12-03 (the legacy-cutover fence), PostgreSQL 17.12

Revised after `CODEX-RESPONSE-261203-fence-and-route-wiring.md`'s Critical finding and the owner's
ruling. `node scripts/pre-c2a-rpc-verify/run-all.mjs` reported exit code 0. 180 `OK` lines, 0 `FAIL`
lines, across all ten steps including the new `probe-legacy-cutover-fence.mjs`.

`probe-legacy-cutover-fence.mjs`'s nine required tests, all green (each cited back to the task's own
numbering; a tenth, `Test 2b`, was added for `split_sheet_send_for_approval`'s own copy of the
claim_state extension, which none of the nine named tests exercised):

- **Test 1** — a legacy claim (`claim_esign_mint`, provider not recorded) is NOT reclaimed by
  `prepare_mint` (`reconcile`, row untouched); a clean sheet with no claim still prepares normally.
- **Test 2** — a counter against a live legacy claim is refused (`mint_in_progress`, party row
  untouched); an APPROVAL still lands against the same legacy claim (`ok`, `party_transitioned`
  true) — approvals are additive assent regardless of protocol vintage.
- **Test 2b** — `send_for_approval`'s own, separately-written claim_state condition refuses a
  re-send while the same legacy claim is live (`mint_in_progress`); an unrelated, unclaimed sheet
  still sends.
- **Test 3** — `prepare_mint` refuses (as in Test 1); a fabricated claim/fence pair handed directly
  to `begin_provider_mint` against the legacy claim's subject is refused `claim_mismatch` — no new
  mint can reach the provider-call boundary by any path; a clean sheet still completes
  prepare → begin → finalize end to end.
- **Test 4** — the one counter-writing RPC this schema has refuses a counter while a NEW
  (migration-255) provider fence is active, regardless of caller; an unrelated sheet's counter
  lands fine.
- **Test 5** — `claim_esign_mint()` (what a reverted legacy route calls next) refuses to reclaim a
  still-`'prepared'` migration-255 claim (5a) and a `'provider_in_flight'` one (5b) after a
  simulated flag rollback, both `reconcile`; a fresh sheet with no claim still claims normally
  through the same function.
- **Test 6** — a manually inserted, pre-migration-shaped row (`claim_state IS NULL`) is tagged
  `'legacy_provider_pending'` by running the migration's own backfill `UPDATE` statement verbatim;
  `prepare_mint` then refuses it exactly like a freshly claimed legacy row; re-running the same
  backfill statement a second time is confirmed a no-op (idempotent).
- **Test 7** — `release_esign_mint_claim` still releases a legacy claim with its own matching
  token (`true`, row gone) — the legacy route's only cleanup path after a failed provider call; the
  must-fail partner confirms a legacy claim with an attached `provider_request_id` is still refused
  release, unchanged from migration 216's original behaviour.
- **Test 8** — the full `blanket_agreement` regression suite: `claim_esign_mint` still claims and
  age-reclaims a `blanket_agreement` subject with `claim_state` staying NULL throughout both the
  original claim and the reclaim; the split_sheet-scoped backfill statement never touches it;
  `release_esign_mint_claim` still releases a NULL-state `blanket_agreement` claim exactly as
  migration 216 did.
- **Test 9** — `finalize_mint` refuses a prepared-but-never-fenced claim (claim created by
  `prepare_mint`, provider recorded, but `begin_provider_mint` never called) with `claim_mismatch`,
  writing no envelope; the must-succeed partner is the real prepare → begin → record → finalize
  sequence.

`check-digest-identity.mjs` confirmed the three `agreement_digest` computation sites (now at lines
1138, 1438, 1708 after this revision's insertions) stayed byte-identical. `npm run
security:migrations:verify` passed, confirming migration 216's checksum-pinned file was not touched.

### Mutation verification (five guards, five printed diffs, five exact failures)

Per the task's verification requirement, each of the five guards this revision adds or extends was
disarmed via a **scratch copy of the migration file outside the repo** (`/private/tmp/claude-mutant-
scratch/255_mutant.sql`, never a write to the committed file), applied against a SEPARATE scratch
database (`preC2aMutant`, never `preC2aTest`), and the named probe file(s) were run alone against the
mutant. The committed file on disk was never modified by this process — confirmed after each
mutation by diffing the scratch copy against the real committed file (`IDENTICAL` every time) and by
re-running `run-all.mjs` after all five mutations, which reported exit code 0 again with all 180
`OK` lines and 0 `FAIL` lines.

**Mutation A — `split_sheet_prepare_mint`'s reconcile check: drop `'legacy_provider_pending'`,
leaving `'provider_in_flight'` only.**

```diff
-  IF v_claim.claim_state IN ('provider_in_flight', 'legacy_provider_pending') THEN
+  -- MUTATED FOR TESTING: legacy_provider_pending removed from this arm.
+  IF v_claim.claim_state = 'provider_in_flight' THEN
```

`probe-legacy-cutover-fence.mjs` run alone against the mutant: **5 failures**, exactly the tests that
exercise `prepare_mint`'s reconcile branch against a legacy claim: `Test 1: expected reconcile, got:
{"outcome":"ok",...,"claim_state":"prepared"}`; `Test 1: the claim row was mutated despite the
refusal: {...,"claim_state":"prepared",...}`; `Test 3: expected reconcile from prepare_mint, got:
{"outcome":"ok",...}`; `Test 6: expected reconcile after the backfill, got: {"outcome":"ok",...}`;
`Test 6: the row changed on a second backfill run: {...,"claim_state":"prepared",...}`. Every other
test, including the full `blanket_agreement` suite (Test 8) and the counter/approval tests (Tests
2, 2b, 4), stayed green.

**Mutation B — `claim_esign_mint`'s new `v_claim.claim_state IS NOT NULL` guard: removed entirely.**

```diff
-  IF v_claim.claim_state IS NOT NULL THEN RETURN 'reconcile'; END IF;
+  -- MUTATED FOR TESTING: the claim_state IS NOT NULL guard removed entirely.
```

`probe-legacy-cutover-fence.mjs` run alone: **2 failures** — `Test 5a: expected reconcile, got:
busy`; `Test 5b: expected reconcile, got: busy` (the claimed_at-age busy check still catches both in
this particular scenario, since the claim was only just prepared, but the outcome string diverges
from what the guard is supposed to produce, which is exactly what a mutation test needs to prove the
guard is exercised). Every other test stayed green.

**Mutation C — `split_sheet_approve_or_counter`'s Arm 1: drop `'legacy_provider_pending'`.**

```diff
-         AND claim_state IN ('provider_in_flight', 'legacy_provider_pending')
+         -- MUTATED FOR TESTING: legacy_provider_pending removed from Arm 1.
+         AND claim_state = 'provider_in_flight'
```

`probe-legacy-cutover-fence.mjs` run alone: **2 failures** — `Test 2: expected mint_in_progress, got:
{"outcome":"ok",...,"sheet_status":"countered",...}`; `Test 2: the party row was mutated despite the
refusal: {"approval_status":"countered","counter_proposal":"40.000"}`. `Test 2b`
(`send_for_approval`'s OWN, separate condition) stayed green, proving the two guards are independent
— exactly the point of testing them with separate mutations.

**Mutation D — `split_sheet_send_for_approval`'s claim_state condition: drop
`'legacy_provider_pending'`.**

```diff
-         claim_state IN ('provider_in_flight', 'legacy_provider_pending')
+         -- MUTATED FOR TESTING: legacy_provider_pending removed.
+         claim_state = 'provider_in_flight'
```

`probe-legacy-cutover-fence.mjs` run alone: **1 failure** — `Test 2b: expected mint_in_progress, got:
{"outcome":"ok","sheet_status":"pending_approval",...}`. `Test 2` (the sibling function's own
condition) stayed green, confirming independence in the other direction too.

**Mutation E — `split_sheet_finalize_mint`'s new `claim_state = 'provider_in_flight'`
requirement: removed.**

```diff
-     OR v_claim.provider_request_id IS DISTINCT FROM p_provider_request_id
-     OR v_claim.claim_state IS DISTINCT FROM 'provider_in_flight' THEN
+     -- MUTATED FOR TESTING: the claim_state='provider_in_flight' requirement removed.
+     OR v_claim.provider_request_id IS DISTINCT FROM p_provider_request_id THEN
```

`probe-legacy-cutover-fence.mjs` run alone: **2 failures** — `Test 9: expected claim_mismatch, got:
{"outcome":"ok","sheet_status":"esign_pending","envelope_id":"..."}`; `Test 9: an envelope was
written despite the missing fence: 1`. Confirmed isolated: `probe-happy-paths.mjs`,
`probe-c1-findings.mjs`, and `probe-mint-counter-fence.mjs` were also run against this same mutant
and reported zero failures, because every `finalize_mint` call site in those three files now calls
`begin_provider_mint` first (this revision's own fix to those files), so `claim_state` is already
`'provider_in_flight'` regardless of the mutation.

**Restore, confirmed after every mutation:** the scratch copy was diffed against the real committed
file (`IDENTICAL` each time) before the next mutation was applied, and `run-all.mjs` was re-run
against the real, unmodified committed file after all five: exit code 0, 180 `OK`, 0 `FAIL`.

## Results, 2026-12-03 (the all_approved_at invariant), PostgreSQL 17.12

All five write sites plus the backfill, mutation-verified one at a time (scratch
`CREATE OR REPLACE FUNCTION` against the running test database, never committed to the migration
file, each targeted at the exact replaced text with its match count asserted as exactly 1):

1. `split_sheet_approve_or_counter`'s approve branch reverted to the pre-fix
   `CASE WHEN v_all_approved THEN v_now ELSE all_approved_at END` — `Test 4 (clock-proof)` failed
   (`the backdated timestamp was overwritten`), confirming the unconditional `v_now` re-stamps a
   preserved value. The plain (non-clock-proof) `Test 4` assertion did NOT fail under this mutation
   on the first attempt — two RPC calls issued back-to-back can land within the same `now()` tick,
   so a before/after string comparison passed vacuously even under the real bug. This is why the
   clock-proof variant (a deliberately backdated timestamp, e.g. `2020-01-01`, that no `now()` call
   in this run could ever produce) was added for Tests 4, 5, and 6 rather than relying on wall-clock
   timing.
2. `split_sheet_approve_or_counter`'s counter branch reverted to never touch `all_approved_at` —
   `Test 1` failed (`all_approved_at survived the counter`).
3. `split_sheet_send_for_approval` reverted to never touch `all_approved_at` — `Test 2` failed
   (`expected pending_approval / all_approved_at NULL, got: {...all_approved_at: "<a real
   timestamp>"}`).
4. `split_sheet_finalize_mint`'s fast lane reverted to an unconditional `v_now` — `Test 5 (coalesce
   check)` failed (`the fast lane overwrote an existing all_approved_at`). The plain fast-lane
   assertion (`Test 5`) did not fail under this mutation either, for the same reason as (1): that
   sub-case starts from `all_approved_at IS NULL`, so `coalesce(NULL, v_now)` and a bare `v_now`
   are indistinguishable. `Test 5 (coalesce check)` was added specifically to close that gap, using
   a pre-set backdated value rather than NULL.
5. `split_sheet_finalize_void` reverted to the two-branch `CASE WHEN v_has_counter THEN 'countered'
   ELSE 'pending_approval' END` with no `all_approved_at` write at all — both `Test 6` (`expected
   outcome ok / sheet_status approved, got: {...sheet_status: "pending_approval"...}`) and `Test 7`
   (`all_approved_at survived`) failed, confirming the reducer AND the timestamp write both need
   the fix independently.

The backfill (site 6) was not mutation-tested the same way (there is no runtime refusal to flip);
instead its exact text was diffed programmatically against the probe file's standalone copy and
confirmed byte-identical modulo the trailing semicolon the standalone copy omits, and both the
pre-seeded-stale and legitimately-consensual rows in `Test 8` exercise its actual logic directly.

**Restore, confirmed after every mutation:** `run-all.mjs` was re-run against the real, unmodified
committed file after each of the five mutations above: exit code 0 every time. Final full-suite run
after restoring from the last mutation: exit code 0, **210 `OK`, 0 `FAIL`** (the prior baseline of
180, plus 28 new `OK` lines across `probe-all-approved-at-invariant.mjs`'s revised Test 4/5/6 and
`probe-invariant-sweep.mjs`).

## Operator reconciliation inventory (read-only)

Per the owner's accepted cost ("a legacy claim orphaned by process death will block counters until
someone reconciles it"), an orphaned claim needs a way to be FOUND. This query is read-only and is
documented here rather than executed against any real database by this revision:

```sql
-- Every split_sheet claim currently requiring reconciliation before it can
-- be auto-reclaimed by prepare_mint, counted/countered, or re-sent --
-- either a migration-216 legacy claim (claim_state='legacy_provider_pending')
-- or a migration-255 claim whose provider call may already be in flight
-- (claim_state='provider_in_flight'). Ordered oldest-claimed-first so an
-- operator triages the longest-stuck claims first.
SELECT instrument_kind,
       subject_id,          -- split_sheets.id for instrument_kind='split_sheet'
       claim_token,
       claim_state,
       claimed_at,
       provider_request_id,
       provider_template_id,
       provider_recorded_at,
       prepared_at,
       lease_expires_at,
       fence_token,
       provider_in_flight_at,
       now() - claimed_at AS age
  FROM public.esign_mint_claims
 WHERE instrument_kind = 'split_sheet'
   AND claim_state IN ('prepared', 'legacy_provider_pending', 'provider_in_flight')
 ORDER BY claimed_at ASC;
```

**CORRECTED 2026-12-03.** The previous version of this paragraph named two functions as the
remedies and neither can act on the case it singled out. It said that for a row with
`provider_request_id IS NULL` you should "decide between `complete_esign_mint_claim` ... and
`release_esign_mint_claim`". In fact:

- `complete_esign_mint_claim`'s predicate is plain equality, `AND provider_request_id =
  p_provider_request_id` (`216:166`). Against a NULL column that evaluates to NULL for **every**
  argument, including a NULL one, so it deletes zero rows and returns false. It also records
  nothing, despite the old prose saying to use it when the provider object "should be recorded" --
  its only action is a DELETE (`216:162-166`).
- `release_esign_mint_claim` already refused `provider_in_flight`, and as of the Critical fix in
  `CODEX-RESPONSE-261203b-completed-slice.md` it refuses `legacy_provider_pending` too. So it now
  returns false for both uncertain states, which is the whole point of that fix and also means the
  old advice got **less** correct, not more.

This is the shape this repo has a standing note about: a document naming a remedy nothing
implements. What actually works, by row shape:

| row shape | what resolves it |
| --- | --- |
| `claim_state='prepared'` (any id) | `release_esign_mint_claim` deletes it, and it is safe to: only `split_sheet_begin_provider_mint` can reach DocuSeal and it transitions the state to `provider_in_flight` first (`255:1528`), so a `prepared` claim carries provably zero provider exposure. You need the original `claim_token`, which a crashed request did not persist anywhere. |
| `legacy_provider_pending`, id NULL, provider confirmed never to have received the submission | `release_esign_mint_claim_unsent`. "Never received" is confirmable from the DocuSeal dashboard: no template and no submission for this sheet. |
| `legacy_provider_pending` or `provider_in_flight`, id NOT NULL | `complete_esign_mint_claim` with that exact id, **after** confirming on the dashboard that the submission is archived or should be adopted. |
| `provider_in_flight`, id NULL | **Nothing in this migration resolves this.** `release_esign_mint_claim` refuses it, `complete_esign_mint_claim` cannot match a NULL id, `split_sheet_prepare_mint` returns `reconcile` and writes nothing, and `split_sheet_finalize_void` never touches `esign_mint_claims`. A direct `DELETE` by someone with database access is the only exit, and it should be taken only after the dashboard confirms no submission exists. |

That last row is the open High finding in `CODEX-RESPONSE-261203b-completed-slice.md`: there is no
auditable reconciliation operation, so the one state that most needs an operator decision is the one
with no supported way to record that a decision was made. Do not paper over it with a function that
returns false.

None of these writes is performed by the query above; it is read-only by design.
