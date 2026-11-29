# Codex response — 50.5B final review, with execution evidence

**Received:** 2026-11-28 · **Prompt:** `CODEX-PROMPT-261128-50.5B-final-with-execution-evidence.md` (`3fe676c3`)
**Reviewed:** `67ab1d5e`

**Verdict: NO-GO to apply.** One HIGH, one MEDIUM, one LOW — and the HIGH is the stub-baseline
caveat turning out to be real rather than theoretical.

**THE HIGH FINDING IS A HOLE MY HARNESS WAS STRUCTURALLY INCAPABLE OF SEEING.** The three legacy
tables the writers read — `sync_listings`, `tracks`, `user_profiles` — all have **RLS enabled with
ownership-scoped policies** in production (`096:73-81`, `001:141-143`, `053:19-37`).
`funun_crate_evidence` is `NOBYPASSRLS` by my own hardening, and I gave it column grants but **no
policies**. So in production its `SELECT ... FOR UPDATE` would see **no rows at all**: capture and
backfill would report that the listing does not exist, and quality review could not anchor. The
migrations would apply cleanly and every writer would be dead on arrival.

My scratch `baseline.sql` created those tables **without their RLS**, so all 20-odd probes passed
against a schema that does not resemble production in the one way that matters here. I flagged the
stub baseline as the top risk in the prompt; this is exactly it, and I could not have found it by
probing, only by reading the real migrations.

**It also caught that I deviated from the house standard:** all four functions use
`SET search_path = public, pg_temp`, where this repository uses `SET search_path = ''` in **260**
places.

**The MEDIUM is a gap I built deliberately and reasoned about wrongly.** Capture commits, the
listing lock releases, and the admission compare-and-set happens separately. A concurrent reject can
land in between, so the admission affects zero rows and returns 409 — leaving an immutable draft
song and artifact attached to a **rejected** listing. I chose capture-before-admit to avoid an
admitted song with no artifact and did not consider the mirror case.

**The LOW is about my own harness honesty:** four of the six probes print failure markers but do not
exit nonzero, so a scripted run could report shell success while an assertion failed.

**On the caveats I asked about, a precise answer.** The deployment-role caveat alone would NOT
justify withholding: *"each migration is transactional, the feature flags remain false, and a
hosted-role failure should fail closed."* The stub-baseline caveat does justify it, because it is no
longer hypothetical. And a full staging replica is **not** required — a PostgreSQL 17 harness that
faithfully reproduces those three tables' RLS posture is sufficient.

**Prior blockers:** M2 closed by cutting 254; M3 and M4 confirmed fixed and verified by the supplied
evidence; **M1 fixed for ordinary privileges but NOT closed against production RLS.**

**Response as received, verbatim, below.**

---

NO-GO to apply migrations 248, 251, 252, and 253 at commit `67ab1d5e`.

Claude: treat this as the authoritative remediation handoff for Phase 50.5B. Do not implement, apply migrations, deploy, push, or change external state without Peter's explicit authorization.

# Confirmed Findings

## High

### The scratch baseline omits RLS that makes every writer unable to find its legacy rows

- Confidence: High
- Classification: **Fix during execution**. No owner decision or slice cut is needed.
- Evidence:
  - `supabase/migrations/248_crate_song_expand.sql:1032` makes `funun_crate_evidence` `NOBYPASSRLS`.
  - `supabase/migrations/248_crate_song_expand.sql:1202-1215` grants legacy-table column privileges but creates no RLS policies for that role.
  - `supabase/migrations/096_sync_library.sql:73-81` enables RLS on `sync_listings`; its only SELECT policy requires `artist_user_id = auth.uid()`.
  - `supabase/migrations/001_initial_schema.sql:141-143` enables ownership-scoped RLS on `tracks`.
  - `supabase/migrations/053_restore_user_profiles_table.sql:19-37` enables ownership-scoped RLS on `user_profiles`.
  - `scripts/crate-scratch-verify/baseline.sql:21-49` creates these tables without enabling their production RLS.
- Scenario:
  1. `service_role` invokes a writer.
  2. `SECURITY DEFINER` changes `current_user` to `funun_crate_evidence`.
  3. That role has neither `BYPASSRLS` nor matching policies on the three legacy tables.
  4. Its `SELECT`/`FOR UPDATE` sees no listing, track, or profile row despite the column grants.
  5. Capture and backfill report that the listing does not exist; quality review cannot anchor its row.
- Impact: The migrations may apply successfully while all three core writer paths remain unusable against the real schema. The PostgreSQL 17 harness did not test this production behavior.
- Fix: Add narrowly scoped RLS policies for `funun_crate_evidence`: SELECT on `sync_listings`, `tracks`, and `user_profiles`, plus the minimum UPDATE policy needed for the listing row lock. Preserve the column grants; do not grant general `BYPASSRLS` without a separate security decision.
- Regression test: Enable production-faithful RLS in `baseline.sql`, invoke every RPC through `SET ROLE service_role`, and prove quality review, capture, enqueue, and backfill still work while direct evidence writes remain refused.
- Release implication: Blocks migration apply. This is the concrete real-schema composition failure the stub-baseline caveat warned about.

## Medium

### Capture and admission are not one transaction

- Confidence: High
- Classification: **Fix during execution** before either feature flag is enabled.
- Evidence: `app/api/sync-library/admin/[listingId]/route.ts:404-465` commits capture first; the listing admission compare-and-set occurs separately at `:467-495`.
- Scenario:
  1. Admit request A captures the song and releases the RPC's listing lock.
  2. Concurrent reject request B changes `pending_admit` to `rejected`.
  3. A's later admission compare-and-set affects zero rows.
  4. A returns 409, but an immutable draft song and artifact remain attached to a rejected listing.
- Impact: Failed admission decisions can leave permanent captured evidence claiming a capture occurred outside a successful admission.
- Fix: Make capture and the `pending_admit → admitted` transition one database transaction, or introduce an equally strong database-level claim/finalization protocol.
- Regression test: Race capture/admit against reject and assert the only legal outcomes are admitted-plus-capture or rejected-without-capture.
- Release implication: Does not independently require the schema slice to be cut, but blocks activation and Phase 50.5B closeout.

## Low

### Most scratch probes do not fail their process when a check fails

- Confidence: High
- Classification: **Fix during execution**.
- Evidence: `probe-privileges.mjs`, `probe-truncate.mjs`, `probe-concurrency.mjs`, and `probe-codes.mjs` print failure markers but do not consistently exit nonzero.
- Impact: A scripted run can report shell success even when a privilege, concurrency, or SQLSTATE assertion fails.
- Fix: Track failures and set `process.exitCode = 1`.
- Regression test: Deliberately invert one assertion in each probe and require a nonzero exit.
- Release implication: Weakens reproducibility but is not the primary blocker; the README's reported results were reviewed as supplied.

# Previous Four Blockers

| Prior blocker | Status |
| --- | --- |
| M1 writer role cannot lock/read | Fixed for ordinary privileges, but **not closed against production RLS** |
| M2 passing promotion rolls back | Closed by cutting migration 254 |
| M3 retries cannot distinguish outcomes | Implemented and verified by targeted tests and the supplied PostgreSQL evidence |
| M4 enqueue check-before-commit race | Implemented and covered by the supplied concurrency probe |

# Caveat Decision

The generic deployment-role caveat alone would not justify withholding the push: each migration is transactional, the feature flags remain false, and a hosted-role failure should fail closed.

The stub-baseline caveat does justify withholding GO because it is no longer hypothetical: the real migrations prove that all three legacy tables use RLS, while the scratch baseline omits it and the evidence role explicitly lacks `BYPASSRLS`.

A full-fidelity staging replica is not required. A targeted PostgreSQL 17 harness faithfully reproducing these three tables' RLS posture is sufficient to verify the fix before the human push.

# Verification Evidence

| Evidence | Result |
| --- | --- |
| Worktree `feat/50.5B-crate-song-expand` at `67ab1d5e` | Clean |
| Targeted Jest command covering six Phase 50.5B suites | PASS — 6 suites, 98 tests |
| `npm run typecheck` | PASS |
| `npm run typecheck:strict` | PASS |
| `git diff --check 36066443..HEAD` | PASS |
| Committed PostgreSQL 17.12 harness/results | Reviewed, but not rerun because this review forbids applying migrations |
| Real-schema RLS comparison | FAIL — material baseline mismatch confirmed |

# Release Gates

| Gate | Decision | Condition |
| --- | --- | --- |
| Code merge | NO-GO | Add evidence-role RLS access and its faithful runtime probe |
| Migration apply | NO-GO | Same blocker |
| Production deploy | NO-GO | Writer correctness and capture/admit atomicity remain unresolved |
| Phase closeout | NO-GO | Runtime RLS and activation concurrency evidence remain missing |

# Exact Next Actions

1. Add narrowly scoped `funun_crate_evidence` RLS policies for the required legacy-table reads and listing lock.
2. Change all four `SECURITY DEFINER` functions to the project-standard exact empty `search_path`, keeping every relation schema-qualified.
3. Make the scratch baseline reproduce real RLS and run every RPC as `service_role`; make every probe exit nonzero on failure.
4. Add and pass the capture-versus-reject concurrency test, then make capture plus admission atomic before activation.
5. Return for the targeted remediation check. Once those pass, the owner may apply 248, 251, 252, and 253 in order and stop immediately on any migration failure.

This report is not authorization to implement, migrate, deploy, commit, push, or change external state.
