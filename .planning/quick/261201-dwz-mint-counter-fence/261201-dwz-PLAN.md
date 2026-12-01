---
quick_id: 261201-dwz
slug: mint-counter-fence
type: execute
wave: 1
depends_on: []
autonomous: false
worktree: /private/tmp/funun-digest
branch: fix/255-digest-covers-pdf-fields
base_commit: 429fc959
requirements: [CODEX-261201-D1, CODEX-261201-D2, CODEX-261201-D3, CODEX-261201-D4, CODEX-261201-D5, CODEX-261201-D6, CODEX-261201-D7, CODEX-261201-D8, CODEX-261201-D9, CODEX-261201-D10]
files_modified:
  - supabase/migrations/255_pre_c2a_split_sheet_transactional_rpcs.sql
  - scripts/pre-c2a-rpc-verify/probe-mint-counter-fence.mjs
  - scripts/pre-c2a-rpc-verify/check-digest-identity.mjs
  - scripts/pre-c2a-rpc-verify/run-all.mjs
  - scripts/pre-c2a-rpc-verify/README.md
  - scripts/pre-c2a-rpc-verify/baseline.sql
  - .planning/phases/50.5-buyer-song-unit/50.5-PRE-C2A-RPC-PLAN.md

must_haves:
  truths:
    - A counter submitted while a split-sheet mint is live is REFUSED with outcome mint_in_progress; no counter_proposal and no approval_status is written.
    - An approval submitted while the same mint is live still LANDS (outcome ok). Approvals are never blocked by a mint.
    - The counter refusal window is the claim's own persisted lease_expires_at, never a fixed duration, so a countering party is never blocked longer than the minter who abandoned the mint.
    - Once a claim is claim_state='provider_in_flight', the counter refusal fires even though the preparation lease has expired.
    - split_sheet_begin_provider_mint transitions prepared -> provider_in_flight in ONE transaction under the sheet lock, and refuses when any party row is countered, when the digest moved, when the required party set moved, when the lease has expired, or when the fence token is superseded.
    - split_sheet_finalize_mint returns objection_detected when sheet.status is countered OR any locked party row is countered; it inserts no envelope, never writes esign_pending, and leaves the claim row with its provider identifiers intact.
    - split_sheet_approve_or_counter derives sheet status as countered (any party countered) > approved (all approved) > pending_approval, so one party's approval can no longer erase a sibling's objection.
    - An expired claim_state='prepared' claim with no provider-start marker is still reclaimable and releasable; a provider_in_flight claim is neither.
    - Every new refusal is proved by a named probe that FAILS when the guard is disarmed and PASSES when it is restored, with the disarming diff printed.
    - The two agreement_digest computation sites in migration 255 are byte-identical, asserted automatically rather than by eye.
  artifacts:
    - supabase/migrations/255_pre_c2a_split_sheet_transactional_rpcs.sql (amended in place, six RPCs, still unapplied)
    - scripts/pre-c2a-rpc-verify/probe-mint-counter-fence.mjs (the eight required concurrency tests)
    - scripts/pre-c2a-rpc-verify/check-digest-identity.mjs (byte-identity assertion over the two digest sites)
    - scripts/pre-c2a-rpc-verify/README.md (results, mutation-test record, and the stated residuals)
  key_links:
    - esign_mint_claims.lease_expires_at written by split_sheet_prepare_mint -> read by split_sheet_approve_or_counter's counter refusal and by split_sheet_begin_provider_mint's lease check
    - esign_mint_claims.claim_state written by split_sheet_prepare_mint ('prepared') and split_sheet_begin_provider_mint ('provider_in_flight') -> read by the counter refusal, by prepare_mint's reconcile branch, and by release_esign_mint_claim
    - esign_mint_claims.fence_token issued by split_sheet_prepare_mint -> required by split_sheet_begin_provider_mint
    - split_sheet_parties.approval_status='countered' -> read directly (not through sheet.status) by prepare_mint, begin_provider_mint and finalize_mint
---

# Close the mid-mint counter hole and the status reducer defect in migration 255

**Quick ID:** 261201-dwz
**Spec:** `.planning/reviews/CODEX-RESPONSE-261201-counter-during-mint.md` — ruling (D), Severity Critical.
**Context:** `.planning/reviews/CODEX-PROMPT-261201-counter-during-mint.md` — the measurements, and the wrong claim of mine the ruling corrects.

## Read these before touching anything

| file | why |
|---|---|
| `.planning/reviews/CODEX-RESPONSE-261201-counter-during-mint.md` | THE SPEC. Its ten-item "Minimum acceptable correction" list and its eight "Required concurrency tests" are exactly this plan's scope. |
| `.planning/reviews/CODEX-PROMPT-261201-counter-during-mint.md` | The two measured defects, and the wording in it that must NOT be reproduced in the migration. |
| `supabase/migrations/255_pre_c2a_split_sheet_transactional_rpcs.sql` | All 1278 lines. Five RPCs at 191, 421, 608, 870, 1118. |
| `supabase/migrations/216_atomic_esign_mint_claims.sql` | `esign_mint_claims` (10-20), `record_esign_mint_provider` (105), `release_esign_mint_claim` (130), `complete_esign_mint_claim` (150). |
| `scripts/pre-c2a-rpc-verify/README.md` + `run-all.mjs` + `probe-c1-findings.mjs` + `probe-cas.mjs` | Harness contract and probe style. |
| `.claude/skills/label-integrity-funun/SKILL.md` | Applies directly: this work adds a state named `provider_in_flight` and an outcome named `objection_detected`. A name that asserts more than the data carries is the exact defect shape this repo has shipped twice. |

## Hard boundaries

- **Work only inside `/private/tmp/funun-digest`** (branch `fix/255-digest-covers-pdf-fields`, base `429fc959`). **Never read, write, stash, reset, clean or checkout anything in `/Users/peterzora/Desktop/funun`** — that checkout holds the owner's uncommitted work including three distributor documents. To see `main`, use `git show origin/main:<path>` from the worktree.
- **The executor may NOT push. May NOT open a PR. May NOT apply the migration.** No `supabase db push`, no `supabase db reset`, no `supabase migration up`, no `supabase db query`. The owner performs every apply. Local commits on this branch are in scope; nothing leaves the machine.
- **Do NOT edit anything under `app/` or `lib/`.** Route wiring is Task 2 of the parent slice plan and is explicitly out of scope. Nothing calls these RPCs yet, so there is no deployed behaviour to preserve.
- **Never `git add -A`.** Stage the named paths only. Parallel sessions make state stale: re-check `git status --short` immediately before each commit.
- Migration 255 is amended IN PLACE because it is committed but unapplied and is not checksum-pinned (only 214-218 are, per `scripts/verify-beta-security-migrations.mjs`). C2a already holds 256, so a follow-up migration is not available cheaply. Verified: no jest test reads 255, and `security:migrations:verify` does not hash it.

## Baseline facts verified in this worktree before planning

| claim | status |
|---|---|
| `npm run typecheck:strict` exits 0 on `429fc959` | VERIFIED (ran it; exit 0, zero `error TS` lines) |
| PostgreSQL 17.12 is up at `/private/tmp/pgtest:54329` | VERIFIED (`select version()`) |
| `node_modules/pg` is symlinked to `/private/tmp/pgtest/node_modules/pg` | VERIFIED |
| The all-action mint refusal is still present at 255:302-320 and 255:484-492 | VERIFIED |
| The two `agreement_digest` expression blocks (255:726-751 and 255:965-990) are byte-identical today | VERIFIED (`diff` of the two extracted ranges is empty) |
| No jest suite references migration 255 | VERIFIED (`grep -rln 255 __tests__` matches only `palette-single-source.test.ts`) |
| `lint` covers `.js,.jsx,.ts,.tsx` only, so new `.mjs` probes are not linted | VERIFIED (`package.json` lint script) |
| The wrong wording ("a mint in progress does NOT refuse an approve or a counter") exists ONLY in the archived prompt, not in the migration | VERIFIED |

## Design decisions this plan locks (do not re-litigate; implement)

1. **Four additive columns on `esign_mint_claims`**, all `ADD COLUMN IF NOT EXISTS`, all nullable so migration 216's `blanket_agreement` rows stay valid: `lease_expires_at TIMESTAMPTZ`, `claim_state TEXT`, `fence_token BIGINT`, `provider_in_flight_at TIMESTAMPTZ`.
2. **`claim_state` allows NULL** and is constrained to `('prepared','provider_in_flight')` otherwise. NULL means "written by migration 216's `claim_esign_mint`, not by `split_sheet_prepare_mint`" — a real case until route wiring lands.
3. **`fence_token` is server-issued, never caller-supplied.** `1` on insert, `coalesce(fence_token,0)+1` on reclaim. Its scope is honest and must be documented as such: it discriminates *within one claim row's lifetime*, which is precisely the superseded-minter case the ruling names; `claim_token` is what discriminates *across* claim rows, since the row is deleted on complete/release and the counter restarts.
4. **The fence is gated at `split_sheet_begin_provider_mint` only.** `split_sheet_finalize_mint`'s signature does NOT change: a superseded minter reaching finalize is already refused by the existing `claim_token IS DISTINCT FROM p_claim_token` arm, because a reclaim rewrites `claim_token`. State that reasoning in the migration so a later reader knows it was decided, not forgotten. This also keeps all 14 existing `finalize_mint` probe call sites valid.
5. **A NULL `lease_expires_at` counts as NOT lease-live** — no `coalesce` to a fallback duration, because a fallback would reintroduce exactly the fixed-duration defect the ruling rejects. The only other writer of `split_sheet` claim rows is 216's `claim_esign_mint` (which the un-migrated route still calls today); that residual is covered on its dangerous half by the `provider_request_id IS NOT NULL` arm and must be named in the migration comment as closing with route wiring.
6. **`split_sheet_prepare_mint`'s `RETURNS TABLE` grows** (`lease_expires_at`, `fence_token`, `claim_state`), so the file must `DROP FUNCTION IF EXISTS public.split_sheet_prepare_mint(UUID, UUID, UUID, JSONB, INTEGER);` immediately before its `CREATE OR REPLACE` — Postgres refuses to replace a function whose return type changed. Existing probes read result columns by name through `SELECT *`, so no probe call site breaks.
7. **`release_esign_mint_claim` is re-declared in 255** with 216's body verbatim plus one added arm so a `provider_in_flight` claim cannot be released. 216's FILE is untouched (its checksum pin is over file text), and NULL `claim_state` keeps blanket-agreement behaviour identical.
8. **New outcome vocabulary:** `mint_in_progress` (approve_or_counter), `objection_detected` (prepare_mint, begin_provider_mint, finalize_mint), `fence_lost` and `lease_expired` (begin_provider_mint). `frozen` keeps its existing meaning (esign_pending/executed) and is NOT reused for the mint fence — Test 2 of the spec names `mint_in_progress` explicitly.
9. **`split_sheet_begin_provider_mint` re-derives authorization under its locks** (`initiator_user_id`, outcome `forbidden`), because the file header claims every function in it does, and a function that broke that claim was review finding L-1.
10. **Known trap, cited in the migration:** `CREATE FUNCTION` does not validate a plpgsql body, so a `42702 ambiguous column reference` between an OUT column name and a real column only appears at execution time. This file has already shipped that bug once (`split_percentage`, README's "one defect found by running this harness"). Every column reference in the new function body must come through a `%ROWTYPE` record variable or be table-qualified.

<tasks>

<task type="auto">
  <name>Task 1: the claim schema, the state machine, and split_sheet_begin_provider_mint</name>
  <files>supabase/migrations/255_pre_c2a_split_sheet_transactional_rpcs.sql, scripts/pre-c2a-rpc-verify/baseline.sql</files>
  <action>
Amend section (0) of the migration (the `ALTER TABLE public.esign_mint_claims` block at 166-177) to add four more `ADD COLUMN IF NOT EXISTS` columns per locked decision 1: `lease_expires_at TIMESTAMPTZ`, `claim_state TEXT`, `fence_token BIGINT`, `provider_in_flight_at TIMESTAMPTZ`. Follow with a `DO $$ ... $$` block that adds a named CHECK constraint `esign_mint_claims_claim_state_check` only when `pg_constraint` has no row for that `conname` on `'public.esign_mint_claims'::regclass`, allowing NULL or one of the two state literals (locked decision 2). `ADD CONSTRAINT` has no `IF NOT EXISTS` form, so the guard block is the replay-safe shape. Write a `COMMENT ON COLUMN` for each of the four, in the voice of the three that are already there. The `fence_token` comment must state its scope exactly as locked decision 3 words it — within one claim row's lifetime, with `claim_token` discriminating across rows — and must not claim a broader guarantee. The `claim_state` comment must name BOTH writers (`split_sheet_prepare_mint` writes `prepared`, `split_sheet_begin_provider_mint` writes `provider_in_flight`) and must state that NULL means a row written by migration 216's `claim_esign_mint` instead.

Rewrite `split_sheet_prepare_mint` (608-831):
 - Add `lease_expires_at TIMESTAMPTZ`, `fence_token BIGINT` and `claim_state TEXT` to its `RETURNS TABLE`, and put the `DROP FUNCTION IF EXISTS` line from locked decision 6 immediately above the `CREATE OR REPLACE`, with a one-line comment saying why (return type widened; the file is still unapplied anywhere).
 - Declare `v_lease_expires_at TIMESTAMPTZ := v_now + pg_catalog.make_interval(secs => p_lease_seconds);` and a `v_fence_token BIGINT`.
 - After the party-row lock and before the digest, add the objection gate: refuse with a new outcome `objection_detected` when `EXISTS (SELECT 1 FROM public.split_sheet_parties WHERE split_sheet_id = v_sheet.id AND approval_status = 'countered')`. This is a real hole today, not a belt: `status = 'draft'` is mintable, so a draft sheet carrying a countered party currently returns `ok`. Cite the ruling's answer 4 — `sheet.status` is derived state and can be stale, so the party rows are checked directly.
 - INSERT path: also write `lease_expires_at = v_lease_expires_at`, `claim_state = 'prepared'`, `fence_token = 1`, `provider_in_flight_at = NULL`.
 - Reclaim path (the `UPDATE` at 808-819): also set `lease_expires_at = v_lease_expires_at`, `claim_state = 'prepared'`, `provider_in_flight_at = NULL`, and `fence_token = coalesce(v_claim.fence_token, 0) + 1`. Capture the written fence into `v_fence_token` on both paths (use `RETURNING fence_token INTO v_fence_token` so the returned value is the value that landed, not a value recomputed alongside it).
 - Replace the busy check at 801-804. It currently applies the CALLER's `p_lease_seconds` to somebody else's claim, which is the same wrong-lease defect the ruling names in a second place: compare against the STORED lease instead — busy when `v_claim.lease_expires_at IS NOT NULL AND v_claim.lease_expires_at > v_now`.
 - Add a `reconcile` arm for `v_claim.claim_state = 'provider_in_flight'`, placed with the existing `provider_request_id IS NOT NULL` arm, so a claim whose provider call may have started is never reclaimed by expiry alone (spec item 9). Comment that the window between `begin_provider_mint` and `record_esign_mint_provider` is exactly why the state check cannot be inferred from the provider id.
 - Every `RETURN QUERY` in the function grows three trailing values; the early refusals return `NULL::TIMESTAMPTZ, NULL::BIGINT, NULL::TEXT`.

Add the NEW sixth RPC `public.split_sheet_begin_provider_mint(p_sheet_id UUID, p_actor_user_id UUID, p_claim_token UUID, p_fence_token BIGINT)` as section (3b), physically between `split_sheet_prepare_mint` and `split_sheet_finalize_mint` so the file reads in call order. It must match the five existing functions exactly: `LANGUAGE plpgsql`, `SECURITY INVOKER`, `SET search_path = ''`, `SET LOCAL lock_timeout = '3s'` as the first statement, a `RETURNS TABLE` whose first column is `outcome TEXT`, a `REVOKE ALL ON FUNCTION ... FROM PUBLIC, anon, authenticated` followed by `GRANT EXECUTE ... TO service_role`, and a `COMMENT ON FUNCTION`. `RETURNS TABLE (outcome TEXT, sheet_id UUID, sheet_status TEXT, claim_state TEXT, lease_expires_at TIMESTAMPTZ, fence_token BIGINT)`. Read every claim field through a `public.esign_mint_claims%ROWTYPE` variable so no bare column reference can collide with an OUT column name (locked decision 10).

Its single transaction, in this order:
 - RAISE on any NULL argument, matching the other five.
 - Lock the sheet row `FOR NO KEY UPDATE` (lock order 1 of 2); `not_found` when absent.
 - `forbidden` when `initiator_user_id IS DISTINCT FROM p_actor_user_id` (locked decision 9).
 - Lock the claim row `FOR UPDATE`; `claim_mismatch` when absent or when `claim_token IS DISTINCT FROM p_claim_token`.
 - `fence_lost` when `fence_token IS DISTINCT FROM p_fence_token`.
 - Idempotent re-entry: when `claim_state = 'provider_in_flight'` and both tokens already matched, return `ok` without rewriting `provider_in_flight_at` — a retry of the same call must not look like a second provider operation.
 - `lease_expired` when `lease_expires_at IS NULL OR lease_expires_at <= v_now` (spec: "Require the preparation lease to remain valid").
 - Lock the party rows ascending (lock order 2 of 2), then `objection_detected` when any has `approval_status = 'countered'`, and also when `v_sheet.status = 'countered'`.
 - Recompute the agreement digest and refuse `snapshot_stale` on any difference from `agreement_digest`. The expression must be a VERBATIM copy of the one in `prepare_mint`, because `check-digest-identity.mjs` (Task 3) asserts all digest sites are byte-identical and because any divergence makes every mint fail.
 - Recheck the signer set with no parameter: `array_agg(id ORDER BY id)` over the sheet's current party rows must equal `required_party_ids`; refuse `signer_mismatch` otherwise.
 - Transition: `UPDATE public.esign_mint_claims SET claim_state = 'provider_in_flight', provider_in_flight_at = v_now WHERE instrument_kind = 'split_sheet' AND subject_id = v_sheet.id AND claim_token = p_claim_token AND fence_token = p_fence_token AND claim_state = 'prepared'`, then `GET DIAGNOSTICS` and RAISE with ERRCODE `data_exception` when the affected count is not 1 — the same CAS discipline `send_for_approval` and `finalize_void` already use.
 - Return `ok` with the state and lease.
Its `COMMENT ON FUNCTION` must say what it is FOR in one sentence: it is called immediately before the first charge-capable DocuSeal call, and the `provider_in_flight` state it writes is what keeps counters refused while the route is outside the database — the row lock is released at commit and deliberately not held across the HTTP call.

Re-declare `public.release_esign_mint_claim(TEXT, UUID, UUID)` at the end of the file per locked decision 7: 216's body verbatim plus `AND claim_state IS DISTINCT FROM 'provider_in_flight'` in the DELETE predicate, its REVOKE/GRANT pair re-stated, and a `COMMENT ON FUNCTION` citing migration 216 as the origin, naming the one added arm, and stating that NULL `claim_state` leaves blanket-agreement behaviour byte-for-byte unchanged. Do NOT edit migration 216.

`scripts/pre-c2a-rpc-verify/baseline.sql` needs NO change for the columns — it applies 216 verbatim and 255's own ALTER adds them. Touch it ONLY if Task 3's probes need a new seed row (e.g. a second minter identity for the superseded-minter test); if so, add it beside the existing seeds with a comment naming the probe that needs it and why, because this file is a hand-written subset of the real schema and has already drifted once today.
  </action>
  <verify>
    <automated>cd /private/tmp/funun-digest && node scripts/pre-c2a-rpc-verify/run-all.mjs; echo "HARNESS_EXIT=$?"</automated>
    <automated>cd /private/tmp/funun-digest && grep -c "ADD COLUMN IF NOT EXISTS lease_expires_at\|ADD COLUMN IF NOT EXISTS claim_state\|ADD COLUMN IF NOT EXISTS fence_token\|ADD COLUMN IF NOT EXISTS provider_in_flight_at" supabase/migrations/255_pre_c2a_split_sheet_transactional_rpcs.sql</automated>
    <automated>cd /private/tmp/funun-digest && grep -c "CREATE OR REPLACE FUNCTION public.split_sheet_begin_provider_mint" supabase/migrations/255_pre_c2a_split_sheet_transactional_rpcs.sql</automated>
    <automated>cd /private/tmp/funun-digest && grep -c "DROP FUNCTION IF EXISTS public.split_sheet_prepare_mint" supabase/migrations/255_pre_c2a_split_sheet_transactional_rpcs.sql</automated>
    <automated>cd /private/tmp/funun-digest && node -e "const{Client}=require('pg');const c=new Client({host:'/private/tmp/pgtest',port:54329,user:'postgres',database:'preC2aTest'});(async()=>{await c.connect();const r=await c.query(\"select proname, pg_get_function_identity_arguments(oid) args, prosecdef, proconfig from pg_proc where proname like 'split_sheet_%' order by proname\");console.table(r.rows);const g=await c.query(\"select grantee, privilege_type from information_schema.routine_privileges where routine_name='split_sheet_begin_provider_mint'\");console.table(g.rows);await c.end()})()"</automated>
  </verify>
  <done>
Six `split_sheet_*` functions exist in the scratch database, all with `prosecdef = false` and `proconfig` containing `search_path=`. `split_sheet_begin_provider_mint` has EXECUTE for `service_role` and for no other grantee. The full harness still exits 0 with every pre-existing probe green (the 14 existing `finalize_mint` call sites and 3 `prepare_mint` call sites are untouched and still pass, proving the widened `RETURNS TABLE` did not break them). The CHECK-constraint guard block is replay-safe: applying the migration file twice against the same database succeeds both times.
  </done>
</task>

<task type="auto">
  <name>Task 2: the counter-only refusal, the real lease, the status reducer, the finalize objection gate, and every wrong comment</name>
  <files>supabase/migrations/255_pre_c2a_split_sheet_transactional_rpcs.sql</files>
  <action>
**`split_sheet_approve_or_counter` (191-401).**

Replace the all-action refusal at 302-320 with a COUNTER-ONLY refusal, guarded by `p_action = 'counter'` as its first conjunct so an approval can never reach it. Spec items 1 and 2: approvals are additive assent and do not change what the PDF says, so they must always land. The predicate refuses when a claim row for `instrument_kind = 'split_sheet'` and `subject_id = v_sheet.id` satisfies ANY of three arms, which must be written as three explicitly commented arms rather than one dense expression:
 - `claim_state = 'provider_in_flight'` — a charge-capable call may have started; this arm fires REGARDLESS of the lease, which is spec item 5 and the whole reason the durable state exists;
 - `provider_request_id IS NOT NULL` — a provider object exists and must be reconciled or voided before a counter may land (ruling step 5);
 - `lease_expires_at IS NOT NULL AND lease_expires_at > v_now` — the preparation lease is still live, measured against the claim's OWN persisted expiry.
Return the new outcome `mint_in_progress` (spec Test 2 names it), not `frozen`, and add it to the `outcome` comment on the `RETURNS TABLE`. Do NOT write `counter_proposal` or `approval_status` on this path — the refusal returns before any mutation, and Test 2 asserts exactly that.

A NULL `lease_expires_at` deliberately does NOT count as live (locked decision 5). Comment that the fixed-duration comparison this replaces blocked a countering collaborator for up to half an hour after somebody else's mint crashed, while the minter could reclaim much sooner, and that the only remaining writer of a lease-less `split_sheet` claim row is migration 216's `claim_esign_mint` via the un-migrated route — a residual that closes with route wiring, named here rather than hidden.

Fix the status reducer (spec item 7, the defect neither reviewer had named). Declare `v_any_countered BOOLEAN`, set it from a fresh read of the sheet's party rows under the lock already held, and make the precedence explicit and in this order: `countered` when `v_any_countered`, else `approved` when `v_all_approved`, else `pending_approval`. `all_approved_at` may be stamped only on the `approved` branch. The two conditions are already mutually exclusive by construction (`v_all_approved` is `NOT EXISTS (... approval_status <> 'approved')`), so write the precedence anyway and say in the comment that it is written explicitly because the stale-by-construction argument is exactly what the removed version relied on. Cite the measurement: A counters 40%, then B approves, and the sheet used to flip to `pending_approval` while A's row still read `countered` with `counter_proposal = 40`.

**`split_sheet_send_for_approval` (421-581).**

Replace the fixed-duration arm in its refusal at 484-492 with the SAME three-arm claim predicate, but KEEP the refusal covering both the whole call (it is not action-scoped — a re-send resets the entire approval cycle, clearing every party's `approved_at` and `counter_proposal` as migration finding M-1 requires, so it is categorically unlike a single party's assent). Keep and extend the existing comment that explains why this one differs, and name the ruling as the reason the sibling function's refusal narrowed while this one did not.

**`split_sheet_finalize_mint` (870-1088).**

Add the defensive objection gate (spec item 6) immediately AFTER the party-row lock at 951-956 and BEFORE the digest recompute, so an objection is reported as an objection rather than as `snapshot_stale`. Refuse when `v_sheet.status = 'countered'` OR when `EXISTS (SELECT 1 FROM public.split_sheet_parties WHERE split_sheet_id = v_sheet.id AND approval_status = 'countered')` — the spec supplies that exact EXISTS clause, and the second arm is required because `sheet.status` is derived state that can itself be overwritten. Return the new outcome `objection_detected` and add it to the `outcome` comment. Because the gate returns before the first mutation, it inserts no `esign_envelopes` row, no signer rows, never writes `esign_pending`, and never calls `complete_esign_mint_claim` — so the claim row survives with `provider_request_id` and `provider_template_id` intact and the billed object stays reconcilable (spec item 8). Write that consequence into the comment in those terms, and note that the M-3 idempotent early return by `(split_sheet_id, docuseal_submission_id)` deliberately stays AHEAD of this gate: a retry of an attempt that already committed must keep returning the original envelope as `ok`, since refusing it would strand a recorded envelope rather than protect anything.

Add a short comment at the fence-free claim check explaining locked decision 4 — why no fence-token parameter was added here, and that `claim_token` already refuses a superseded minter because a reclaim rewrites it.

**Every wrong comment (spec item 8).** The following claim or imply that the digest makes a mid-mint counter yield. All must be corrected, and the correction must say plainly what is true: the digest covers the facts the signed document represents, while `approval_status` and `counter_proposal` answer whether the workflow is still eligible to send those terms for signature — two separate invariants, which is why the objection check is explicit and not folded into the digest (ruling answer 5).
 - The comment block at 302-320, in full.
 - The comment block at 480-483 in `send_for_approval`.
 - `COMMENT ON FUNCTION public.split_sheet_approve_or_counter` at 400-401 — the clause calling the refusal best-effort and pointing at `split_sheet_finalize_mint` as the real protection. That clause must be gone; a `<verify>` gate negative-greps for it, so do not carry the old phrasing forward even inside a historical note.
 - `COMMENT ON FUNCTION public.split_sheet_send_for_approval` at 580-581 — the mint-in-progress clause, which must now describe a lease-and-state predicate rather than a window.
 - `COMMENT ON COLUMN public.esign_mint_claims.agreement_digest` at 172-173: add that it deliberately does not cover `approval_status` or `counter_proposal`, and why adding them would be a category error.
 - `COMMENT ON FUNCTION public.split_sheet_finalize_mint` at 1087-1088: add the objection gate and its preserved-identifiers consequence.
 - The file header's "WHAT THIS FILE DOES NOT FIX" section (138-148) and the C-1 narrative (9-23): add a dated paragraph citing `CODEX-RESPONSE-261201-counter-during-mint.md`, ruling (D), recording that the primary defect was a provider request proceeding over an active objection and the secondary was `finalize` overwriting `countered` with `esign_pending`, and that both were measured against a real PostgreSQL 17 instance rather than inferred.
Do NOT reproduce the wrong wording quoted in `CODEX-PROMPT-261201-counter-during-mint.md` anywhere in the migration — not even as a "this used to say" quotation. Describe the corrected belief; do not restate the false one. Verified before planning: that wording currently appears only in the archived prompt.

Copy voice applies to nothing here (these are SQL comments, not user-facing strings), but the no-dashes rule DOES apply to any string a route could surface. These outcomes are machine tokens read by Task 2's routes, so keep them lowercase snake_case with no punctuation.
  </action>
  <verify>
    <automated>cd /private/tmp/funun-digest && test "$(grep -c '1800 seconds' supabase/migrations/255_pre_c2a_split_sheet_transactional_rpcs.sql)" = "0" && echo "OK no fixed-duration literal remains"</automated>
    <automated>cd /private/tmp/funun-digest && test "$(grep -c "CASE WHEN v_all_approved THEN 'approved' ELSE 'pending_approval' END" supabase/migrations/255_pre_c2a_split_sheet_transactional_rpcs.sql)" = "0" && echo "OK old two-branch reducer is gone"</automated>
    <automated>cd /private/tmp/funun-digest && test "$(grep -c 'mint_in_progress' supabase/migrations/255_pre_c2a_split_sheet_transactional_rpcs.sql)" -ge 3 && test "$(grep -c 'objection_detected' supabase/migrations/255_pre_c2a_split_sheet_transactional_rpcs.sql)" -ge 6 && echo "OK new outcomes present in body and in outcome comments"</automated>
    <automated>cd /private/tmp/funun-digest && test "$(grep -c 'the authoritative defense' supabase/migrations/255_pre_c2a_split_sheet_transactional_rpcs.sql)" = "0" && echo "OK the superseded authoritative-defense claim is gone"</automated>
    <automated>cd /private/tmp/funun-digest && grep -c 'CODEX-RESPONSE-261201' supabase/migrations/255_pre_c2a_split_sheet_transactional_rpcs.sql</automated>
    <automated>cd /private/tmp/funun-digest && node scripts/pre-c2a-rpc-verify/run-all.mjs; echo "HARNESS_EXIT=$?"</automated>
  </verify>
  <done>
`grep -n "p_action = 'counter'" ` shows the counter-only conjunct as the first term of the new refusal, and a manual read confirms no path from `p_action = 'approve'` reaches it. All three claim arms are present and separately commented. The reducer has three branches in `countered > approved > pending_approval` order. `finalize_mint` has the spec's EXISTS clause after the party lock and before the digest. `CODEX-RESPONSE-261201` is cited at least once in the header and once per changed function. The full harness still exits 0.
  </done>
</task>

<task type="auto">
  <name>Task 3: the eight concurrency tests, mutation verification with printed diffs, digest byte-identity, and the full CI gate</name>
  <files>scripts/pre-c2a-rpc-verify/probe-mint-counter-fence.mjs, scripts/pre-c2a-rpc-verify/check-digest-identity.mjs, scripts/pre-c2a-rpc-verify/run-all.mjs, scripts/pre-c2a-rpc-verify/README.md, .planning/phases/50.5-buyer-song-unit/50.5-PRE-C2A-RPC-PLAN.md</files>
  <action>
**Write `scripts/pre-c2a-rpc-verify/probe-mint-counter-fence.mjs`** in the style of `probe-c1-findings.mjs` and `probe-cas.mjs`: a header comment citing each spec test it closes, `ok()`/`fail()` helpers, a `failures` counter, `process.exit(1)` when non-zero. Reuse the existing seeded identities and the `newSheet` / `newParty` / `prepare` / `recordProvider` helper shapes. Parties created directly need an `approval_token` written explicitly (the counter RPC resolves the party BY TOKEN and by nothing else), or must be routed through `split_sheet_send_for_approval` first.

All eight tests from the spec's "Required concurrency tests", each a separate labelled block:
 - **Test 1 — counter wins before prepare.** The counter commits first, then `prepare_mint` must refuse. Assert the outcome is a refusal AND no claim row was created. Cover BOTH a `status='countered'` sheet and a `status='draft'` sheet carrying one countered party — the draft case is the hole Task 1 closed and will return `objection_detected`.
 - **Test 2 — prepare wins, counter arrives before provider start.** `prepare_mint` returns `ok` with a live lease, then the counter returns `mint_in_progress`. Assert the party row still reads `approval_status='pending'` with `counter_proposal IS NULL` and the sheet status is unchanged — a refusal that quietly wrote the counter anyway would pass an outcome-only assertion.
 - **Test 3 — abandoned preparation.** Prepare, no provider start, then expire the lease by backdating BOTH `claimed_at` and `lease_expires_at` on the claim row (the 60..1800 bound means `p_lease_seconds` cannot express an expired lease). Assert the counter now LANDS, and that the stale minter is fenced: `begin_provider_mint` with the original claim and fence tokens refuses with `lease_expired`.
 - **Test 4 — provider operation outlives the preparation lease.** Prepare, `begin_provider_mint` to `provider_in_flight`, then backdate `lease_expires_at` into the past. Assert the counter is STILL `mint_in_progress`. This is the single most important assertion in the file: it is the one that proves the `provider_in_flight` arm fires independently of the lease.
 - **Test 5 — counter at the provider boundary.** Three assertions, two of them two-session. (a) Counter commits first, then `begin_provider_mint` refuses with `objection_detected`. (b) `begin_provider_mint` commits first, then the counter refuses with `mint_in_progress`. (c) With session A holding the sheet lock inside an open `BEGIN` (call `begin_provider_mint` and do not commit), session B's counter must BLOCK and then lose cleanly on the functions' own `SET LOCAL lock_timeout = '3s'`: assert the error code is `55P03` and explicitly assert it is NOT `40P01`, because a deadlock would mean the shared lock order broke. Use two separate `pg` `Client` instances with explicit `BEGIN`/`COMMIT`/`ROLLBACK`; never two statements on one client.
 - **Test 6 — defensive finalization.** Force a countered party row after `prepare_mint` and `record_esign_mint_provider`, then call `finalize_mint`. Assert outcome `objection_detected`; assert `esign_envelopes` count for the sheet is 0; assert the sheet status is NOT `esign_pending`; assert the claim row still EXISTS with its `provider_request_id` and `provider_template_id` intact. Then prove the information is actually usable by voiding or reconciling from it rather than only asserting the row is present.
 - **Test 7 — approval during a mint.** Prepare a live mint, then approve. Assert the approval returns `ok` and `party_transitioned` is true; assert the recomputed `agreement_digest` is UNCHANGED (approvals must not move the digest, which is why they are allowed to land); then `begin_provider_mint`, `record_esign_mint_provider` and `finalize_mint` must all succeed, and `approved_at` must be non-null and coherent.
 - **Test 8 — approval after a sibling counter.** Two parties. A counters, B approves. Assert the sheet status is STILL `countered`, A's row still reads `countered` with its `counter_proposal`, and B's row reads `approved`. This is the reducer defect and must be asserted on all three rows, not only on the sheet.

Add the must-succeed partner for the release change: `release_esign_mint_claim` refuses a `provider_in_flight` claim (row survives) AND still deletes a `prepared` claim with no provider id. A file that only asserts refusals passes just as well over a function that refuses everything, which is the standing rule here.

**Write `scripts/pre-c2a-rpc-verify/check-digest-identity.mjs`** — a text check, not a database probe. Read the migration file, find every occurrence of the digest expression (anchor on the `pg_catalog.encode(` / `extensions.digest(` opening through the `'hex'` close), assert the count is at least 3 after Task 1 (prepare, begin, finalize) and that every extracted block is byte-identical to the first; print the offending diff and exit 1 otherwise. Verified before planning: the two existing blocks (255:726-751 and 255:965-990) are already byte-identical, so this check starts from a true baseline. Resolve the migration path from `import.meta.url`, never from the environment — both `apply.mjs` and `run-all.mjs` carry comments explaining that env-sourced paths and identifiers were real CodeQL `js/path-injection` and `js/sql-injection` alerts that block a merge, and a new script must not reintroduce one.

**Register both new files in `run-all.mjs`'s `steps` array**, `check-digest-identity.mjs` first (a cheap text check should fail before a database is built) and `probe-mint-counter-fence.mjs` last.

**MUTATION VERIFICATION — this is the part that matters most.** Two claims about this exact migration failed today because they were reasoned about rather than run. For EACH of these five guards, disarm it, prove the NAMED probe fails, restore, prove green:
 1. the counter-only arm in `approve_or_counter` (drop the whole refusal) — Test 2 and Test 4 must fail;
 2. the `claim_state = 'provider_in_flight'` arm alone (leave the lease arm standing) — Test 4 must fail while Test 2 still passes, which is what proves the two arms are independent;
 3. the three-branch reducer (restore the two-branch form) — Test 8 must fail;
 4. `finalize_mint`'s objection gate — Test 6 must fail;
 5. `begin_provider_mint`'s `objection_detected` gate — Test 5(a) must fail.
Procedure per mutation: copy the migration to a scratch path OUTSIDE the repo, apply the edit there, and `diff` the original against the mutant — **print the actual diff output into the session and into the README record.** A silently no-opped string replacement has produced a false "verified" in this repo before, so the diff is the evidence that the mutation landed, and a diff of zero lines invalidates the whole mutation run. Then rebuild the scratch database from the mutant (a scratch `CREATE OR REPLACE FUNCTION`, or a temporary copy of the migrations directory — never a write to the committed file) and run the single named probe alone. Record the exact failing assertion text. Restore by re-running `run-all.mjs`, which drops and recreates the database from the committed files, and confirm the suite is green again.

**Run the full harness and report its REAL exit code**: `node scripts/pre-c2a-rpc-verify/run-all.mjs; echo "HARNESS_EXIT=$?"`. Report the number, not a summary of it. If `node_modules/pg` is missing, recreate the symlink exactly as the README documents and say so; do not add a dependency.

**Label-integrity pass** (`.claude/skills/label-integrity-funun/SKILL.md`), for each name this work introduces — `claim_state`, `provider_in_flight`, `fence_token`, `objection_detected`, `mint_in_progress`, `lease_expired`, `fence_lost`. For each: name the one authority that writes it, name what reads it, and state what it does NOT assert. Record any name whose claim is broader than the data carries, and either narrow the name or narrow the comment. `provider_in_flight` is the one to scrutinise hardest: it is written BEFORE the provider call, so it asserts "a charge-capable call may have started", not "a provider object exists" — if the comment says the stronger thing, fix the comment.

**Update `scripts/pre-c2a-rpc-verify/README.md`**: add the sixth RPC and the two new steps to the probe table; add a dated "Results, 2026-12-01 (the mint-counter fence)" section with the real harness exit code; record all five mutation tests with their printed diffs and the exact assertion text each produced; and add a short "Stated residuals" section naming, in plain terms, (a) that migration 216's `claim_esign_mint` can still create a lease-less `split_sheet` claim row until route wiring lands, and (b) that nothing calls any of these six RPCs yet, so the migration remains inert. Absence claims are only worth what their search space is worth — say what was enumerated.

**Append a dated revision note to `.planning/phases/50.5-buyer-song-unit/50.5-PRE-C2A-RPC-PLAN.md`** under Task 1: migration 255 amended in place after ruling (D); the two measured defects; the sixth RPC; and the explicit statement that Task 2 (route wiring) now owns three obligations — calling `split_sheet_begin_provider_mint` immediately before the first charge-capable DocuSeal call, never calling `release_esign_mint_claim` after that point, and switching off migration 216's `claim_esign_mint` for `split_sheet` so no lease-less claim row can be created. Keep it short; do not restructure the file.

**THE CI GATE, before any commit.** Run every step of `.github/workflows/quality.yml`'s `validate` job and report each exit code: `npm run security:migrations:verify`, `npm run typecheck:strict`, `npm run lint` (`--max-warnings=0`, so any warning is a failure), `npm run marketing:verify`, `npm test -- --runInBand`, `npm run audit:gate`. `npm audit --omit=dev --audit-level=moderate` currently FAILS on pre-existing production moderates and is NOT a CI step — `audit:gate` is the single audit authority per `quality.yml:30-37`; do not substitute one for the other. Do NOT run `npm run build`: it is not in the validate job and it clobbers `.next` under a live dev server. Verified before planning: `typecheck:strict` exits 0 on the base commit, so a non-zero exit here is attributable to this work. `lint` covers `.js,.jsx,.ts,.tsx` only, so the new `.mjs` probes are not linted — say so rather than implying they were.

Then commit, staging ONLY the named paths (never `git add -A`; re-check `git status --short` immediately before staging, because parallel sessions make state stale). Suggested message: `fix(50.5): migration 255 fences a counter at the billing boundary, per ruling (D)`. **Do not push. Do not open a PR. Do not apply the migration.** Stop and hand back.
  </action>
  <verify>
    <automated>cd /private/tmp/funun-digest && node scripts/pre-c2a-rpc-verify/check-digest-identity.mjs; echo "DIGEST_IDENTITY_EXIT=$?"</automated>
    <automated>cd /private/tmp/funun-digest && node scripts/pre-c2a-rpc-verify/run-all.mjs; echo "HARNESS_EXIT=$?"</automated>
    <automated>cd /private/tmp/funun-digest && grep -c "Test 1\|Test 2\|Test 3\|Test 4\|Test 5\|Test 6\|Test 7\|Test 8" scripts/pre-c2a-rpc-verify/probe-mint-counter-fence.mjs</automated>
    <automated>cd /private/tmp/funun-digest && grep -c "55P03" scripts/pre-c2a-rpc-verify/probe-mint-counter-fence.mjs && grep -c "40P01" scripts/pre-c2a-rpc-verify/probe-mint-counter-fence.mjs</automated>
    <automated>cd /private/tmp/funun-digest && grep -c "probe-mint-counter-fence.mjs" scripts/pre-c2a-rpc-verify/run-all.mjs && grep -c "check-digest-identity.mjs" scripts/pre-c2a-rpc-verify/run-all.mjs</automated>
    <automated>cd /private/tmp/funun-digest && npm run security:migrations:verify; echo "MIG_VERIFY_EXIT=$?"</automated>
    <automated>cd /private/tmp/funun-digest && npm run typecheck:strict; echo "TYPECHECK_EXIT=$?"</automated>
    <automated>cd /private/tmp/funun-digest && npm run lint; echo "LINT_EXIT=$?"</automated>
    <automated>cd /private/tmp/funun-digest && npm run marketing:verify; echo "MARKETING_EXIT=$?"</automated>
    <automated>cd /private/tmp/funun-digest && npm test -- --runInBand; echo "JEST_EXIT=$?"</automated>
    <automated>cd /private/tmp/funun-digest && npm run audit:gate; echo "AUDIT_GATE_EXIT=$?"</automated>
    <human-check>Owner reviews the five printed mutation diffs and the exact failing assertion text for each, confirms each diff is non-empty and names the intended guard, and confirms the reported harness and CI exit codes are real command output rather than a summary. Owner then decides whether to apply migration 255.</human-check>
  </verify>
  <done>
`probe-mint-counter-fence.mjs` contains eight labelled test blocks plus the release-claim pair, and asserts `55P03` and not-`40P01` in Test 5(c). `check-digest-identity.mjs` finds at least three digest sites and reports them byte-identical. `run-all.mjs` runs both new steps and `HARNESS_EXIT=0`. All five mutations are recorded in the README with a non-empty printed diff and the exact assertion text each produced; the suite is green again after each restore. Every CI validate step has a reported exit code and all are 0. The label-integrity pass is written down, with `provider_in_flight`'s comment asserting only that a charge-capable call MAY have started. One commit exists on `fix/255-digest-covers-pdf-fields` touching only the seven named paths. Nothing was pushed, no PR was opened, and no migration was applied.
  </done>
</task>

</tasks>

## Source coverage audit

Every one of the spec's ten items and eight tests, mapped to the task that delivers it. No item is deferred.

| spec item | where |
|---|---|
| 1. counter-only refusal in `approve_or_counter` | Task 2 |
| 2. do not block approvals merely because a mint exists | Task 2 (the `p_action = 'counter'` conjunct) + Test 7 |
| 3. store and use the claim's actual `lease_expires_at` | Task 1 (persist, in prepare and in reclaim) + Task 2 (consume, in both refusals) |
| 4. a `provider_in_flight` durable fence before the charge-capable call | Task 1 (`claim_state` + `split_sheet_begin_provider_mint`) |
| 5. fencing token stops a stale or superseded minter | Task 1 (`fence_token`, server-issued, required by `begin_provider_mint`) |
| 6. `finalize_mint` refuses on sheet status OR any locked party row | Task 2 (the spec's exact EXISTS clause) |
| 7. `countered` is the highest-priority derived sheet status | Task 2 (three-branch reducer) |
| 8. preserve provider identifiers for reconciliation | Task 2 (the gate returns before any mutation, so the claim survives) + Test 6 |
| 9. correct every comment claiming the digest makes counters yield | Task 2 (seven named sites, including the `agreement_digest` column comment and the file header) |
| 10. concurrency tests at the actual billing boundary | Task 3 (all eight, plus the release pair) |
| Recovery rule: expired `prepared` releasable, `provider_in_flight` not | Task 1 (prepare's `reconcile` arm + the re-declared `release_esign_mint_claim`) + Test 3 |

## Out of scope, and why

- **Route wiring** (`app/`, `lib/`) — Task 2 of the parent slice plan. Nothing calls these RPCs today, which is exactly why amending the migration is cheap.
- **Adding `counter_proposal` or `approval_status` to `agreement_digest`** — the ruling's answer 5 calls it a category error: the digest answers what the document represents, the objection check answers whether the workflow may send it.
- **Holding a row lock across the DocuSeal HTTP call** — the ruling rejects it explicitly; the durable `provider_in_flight` state is the replacement.
- **Modifying migration 216** — applied in production and checksum-pinned. `release_esign_mint_claim` is re-declared from 255 instead, which changes the database object without touching the pinned file.
- **Applying migration 255** — owner-gated, always.
</content>
</invoke>
