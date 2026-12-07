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

## STILL OUTSTANDING — the gate is not fully passed

**256's K1/K2 were not run.** They need an authenticated work member acting on a
take in their own room:

- **K1 MUST SUCCEED** — `UPDATE work_versions SET is_keeper = true`
- **K2 MUST FAIL 42501** — on the same row in the same session, `UPDATE audio_path`

K1 is the must-succeed arm, and it is the one that would catch an over-broad guard
after 256 restated it. A refusals-only pass is exactly what this plan's own text
warns against. **Do not record Task 3 as complete until both run.**
