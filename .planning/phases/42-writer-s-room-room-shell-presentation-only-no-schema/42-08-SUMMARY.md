# 42-08 — the owner apply gate

**Executed 2026-12-06 by the owner.** Migrations 256–261 are **APPLIED IN PRODUCTION**.

## Task 1 — revalidate the numbers

**Caught a real collision, which is what this checkpoint exists for.** Phase 50.5's
C2a/C2b/C2c held 256/257/258. 42-01's preflight had missed it by stopping at the
first claimant it found (50.5's *unnumbered* contract migration) rather than
building a complete inventory.

Owner deferred to Codex, which ruled **Phase 42 keeps 256–261** on Phase 50.5's own
rule — *numbers are allocated at merge time, never reserved ahead*. 50.5's records
were corrected; history bannered, not rewritten. Full inventory rerun: Phase 42 is
the sole live claimant on all six.

Prompt and ruling: `.planning/reviews/CODEX-{PROMPT,RESPONSE}-261206-migration-256-collision.md`.

## Task 2 — apply

Ledger rechecked immediately before apply, per the ruling's requirement 8. Observed:
235–255 applied, **256–261 local-only**. Production ceiling **255**.

**An unrelated apply happened first and is worth recording.** The owner's initial
`supabase db push` ran from a separate `funun-apply` directory and applied **254 and
255**, which `STATE.md` had recorded as *"committed but NOT APPLIED"* and *"inert"*.
Those belong to D-21 and the pre-C2a RPC slice, not to this phase. It also
demonstrated the never-reserved-ahead rule live — and Phase 42's block survived it
because it starts at 256.

Then from the correct checkout: all six applied clean, no errors, nothing skipped.

## Task 3 — probes

Run against production. **Both arms of every pair**, not refusals only.

| probe | result |
|---|---|
| **260 resolver EXECUTE** | `postgres` (owner) + `service_role` only. **No `PUBLIC`**, no `anon`, no `authenticated`. |
| **256/K3 claim check** | The superseded closed-list clause is **GONE** from the live catalogue; the comment names migration 256 and `is_keeper`. Read from the catalogue, not the file. |
| **261 privileges** | `service_role` = **SELECT + INSERT only**, not grantable. No `UPDATE`, no `DELETE`, no browser role. |
| **261 RLS** | RLS **on**, **zero policies** — denies every non-superuser; `service_role` reaches it only via `SECURITY DEFINER`. |
| **261 personal data** | **0** `auth.users` references, **0** columns matching `%ip%`. Coarse location only. |
| **RLS across all four tables** | All `true`. Ordered RLS-ascending so an RLS-off table would sort first; none did. Opens `0` policies (by design), others `1` each. |
| **D-20 in RLS** | `work_room_tasks_select` branches on `scope`, names the personal branch, **and ties it to `auth.uid()`**. The "only you can see this" label is backed by the database. |
| **260 enumeration oracle** | **revoked / expired / never-issued all return `[P0001] share_link_unavailable`. `distinct_payloads = 1`.** Verified by calling the resolver with three minted hashes inside a rolled-back transaction, not by reading that there is one `RAISE` site. |

### Two probes of mine were wrong before they were right

Recorded because the method matters more than the result:

1. **Too narrow.** The first resolver-EXECUTE probe joined `pg_roles` on the grantee
   OID. `aclexplode` represents a `PUBLIC` grant as OID `0`, which has no `pg_roles`
   row — so a wide-open `EXECUTE` would have been **invisible** and I would have
   called it a pass.
2. **Too broad.** The first 261 privilege probe asked whether *any* grantee held
   `UPDATE`/`DELETE` and returned `true`, reading as a failure. The holder was
   `postgres`, the table owner, which always holds every privilege and cannot
   meaningfully be revoked from.

Both would have produced a confident wrong answer in opposite directions.

### One fact worth stating plainly

**"Append-only" means append-only to the application, not immutable.** `postgres`
retains `UPDATE`/`DELETE` on the access log. That is true of every table in every
Postgres database and is not a defect in 261 — but H3 asks for an audit trail, and
the retention note should say what the guarantee actually is.

## 256 K1/K2 — the must-succeed arm

Run last, inside a rolled-back transaction, as an authenticated work member.

| probe | outcome |
|---|---|
| setup | ok |
| 174 helpers under the subject's own JWT | PASS -- policy predicate is satisfiable |
| **K1** is_keeper write as member | **PASS** |
| **K2** audio_path write as member | **PASS -- refused 42501** |

(The `detail` column was off-screen in the captured result and is not
reproduced here. K1's `PASS` branch is reachable only when `ROW_COUNT = 1`
**and** the read-back value differs, so the outcome carries that evidence.)

**K1 is the arm that mattered.** `is_keeper` is member-writable by design, and
256 restated 239's guard text without touching its behaviour — an over-broad
restatement would have made K1 fail, and a refusals-only gate would never have
noticed. K2 then refused on the **same row in the same session**, so the guard
is unaffected by `is_keeper` having just succeeded.

### My probe was wrong twice before it was right

Both failures were mine, both produced a confident wrong answer, and the second
one would have been reported as a production defect:

1. **`NO SUBJECT AVAILABLE`.** The first probe picked its subject by asking
   `is_work_owner()` / `work_member_tier()` about every user. Migration
   174:47 gates both helpers on `p_uid = auth.uid() OR auth.role() =
   'service_role' OR pg_trigger_depth() > 0`. From the SQL editor `auth.uid()`
   is NULL, so `p_uid = NULL` is NULL, the `AND` collapses, and **both helpers
   answer "no" for every user on every work** — correctly. They are built to
   refuse cross-user questions and I asked 140 of them.

2. **A census that read as a finding.** The follow-up reported
   `takes_with_an_owner = 0` against 10 live takes, which looks exactly like
   "every take is unreachable through 239's policy" — a serious defect. It was
   the same NULL collapse. **Nothing was wrong with the data.**

The fix: select the subject from the **base tables** (`works.user_id`,
`work_members`) as owner — choosing a test subject is not the thing under test —
then set the subject's JWT so the helpers answer honestly during K1.

Same shape as the migration 233 defect recorded in
`reference_sql_null_comparison_disarms_guard`, running the other way: there a
NULL made a guard never fire; here it made a helper never confirm. The SQL ran
cleanly both times and the answer was meaningless both times.

Probe 1 exists because of this. It asserts the helpers DO admit the subject
under their own JWT **before** K1 runs, so a K1 failure can be attributed to the
policy rather than to subject selection without another round trip.

## Gate status

**PASSED.** Every probe in Task 3 has run, both arms of every pair, with the
must-succeed arms checked as carefully as the refusals. Migrations 256-261 are
applied and behaviourally verified against production.
