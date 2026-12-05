# Migration 255 — apply runbook

Written 2026-12-05. Migration 255 is committed and NOT APPLIED.
`SPLIT_SHEET_RPC_WRITES` is `false`.

**Why applying matters, stated plainly.** The duplicate-submission defect the
slice calls Critical is still OPEN in production, because 216's
`claim_esign_mint` is what runs there. The route fixes merged in #241 and #242
stopped the *immediate* release of an uncertain claim, but they cannot stop
216's age-based reclaim: 900 seconds after a DocuSeal call whose response was
lost, the claim frees itself and a retry can open a second signable submission.
Migration 255's `claim_state` tag is the thing that closes that, and it is
sitting inert. Four PRs of work protect nothing until this is applied.

Applying is **owner-gated** and human-run. Nothing in this repo may
`supabase db push`.

---

## Order

### 1. Pick the apply mechanism, and check one thing first

255 contains **15 legitimate `SELECT … INTO v_*` statements** inside PL/pgSQL
bodies. Phase 38.0.3 recorded that the Supabase SQL editor scans pasted text
for `INTO <name>` without respecting string literals or comments
(`38.0.3-05-SUMMARY.md:112-118`), and its remedy there was to reword prose.
**That remedy cannot work here** — these are real statements, not prose. So if
the Dashboard editor is the path, confirm it accepts the file before relying on
it; otherwise use `supabase db push --linked` or `psql`.

### 2. Run the gate

`255-PRE-APPLY-GATE.sql`, against production. Every row with `blocking = true`
must read `ok = true`.

Check 40 is the one that has actually bitten this project twice. 255 calls
`extensions.digest(...)` in three places, and `CREATE EXTENSION IF NOT EXISTS
pgcrypto WITH SCHEMA extensions` is a **no-op if pgcrypto already exists in any
schema** — the schema clause is ignored. So a pgcrypto living in `public`
produces a clean apply and then every mint fails at runtime. That is the same
shape as the `uuid-ossp in public` failure in STATE.md.

Check 50 must be run **in the session you will apply from**. The scratch
harness stubs `auth.role()` to read an unset GUC, so it is privileged there by
construction and its green result says nothing about production.

### 3. Run the inventory

`255-PRE-APPLY-INVENTORY.sql`. Not pass/fail. Read it:

- how many `split_sheets` rows the `all_approved_at` backfill will clear
- every existing mint claim by shape
- **the individual claims that become human-only after the apply** — any
  `split_sheet` claim with a NULL `provider_request_id`. After the apply these
  are no longer freed by time. Resolve them against the DocuSeal dashboard
  first if you can; the sheet UUID is in the uploaded filename as
  `split-sheet-<subject_id>.pdf`
- whether anything holds a lock on the three target tables

### 4. Apply

255 is now wrapped in `BEGIN; … COMMIT;` with `SET LOCAL lock_timeout = '5s'`
and `statement_timeout = '120s'`. It either lands whole or not at all.

**A lock timeout is the control working, not a defect.** Retry in a quieter
window. Both backfills are idempotent, so a retry after a timeout is safe.

### 5. Verify

`255-POST-APPLY-VERIFY.sql`. Every blocking row must be `ok`.

It asks what the objects DO, not whether they exist — grants are checked as
"is the privilege GONE", with a must-succeed partner proving `service_role`
can still call them, because a check that passes over functions nobody can
call is worthless. Check 42 asserts the `all_approved_at` invariant directly
against the data rather than inferring it from the backfill having run.

### 6. Do NOT activate the flag

`SPLIT_SHEET_RPC_WRITES` stays `false`. Activation has its own blockers,
recorded in `.planning/reviews/CODEX-RESPONSE-261205-reconciliation-authority.md`:
no auditable reconciliation operation, the draft-deletion orphan, and four open
P9 durability items.

---

## If you need to back out

`rollback/255-ROLLBACK.sql`. **Read its header first.** Three things it cannot
undo, and one it deliberately refuses to do:

- the `all_approved_at` backfill is irreversible; it records nothing about what
  it cleared
- it does **not** drop the added columns, because dropping `claim_state`
  restores 216's age-based reclaim and therefore re-opens the Critical. Those
  statements are at the bottom of the file, commented out, with the consequence
  restated
- any claim already carrying `provider_in_flight` or `legacy_provider_pending`
  with a NULL provider id becomes age-reclaimable the moment 216's
  `claim_esign_mint` is restored. Inventory and resolve those first

**The rollback has been executed end to end** against the scratch PostgreSQL 17
instance, in the applied state, on 2026-12-05. Measured: eight
`split_sheet_*` functions before and two after (the two survivors are trigger
functions belonging to other migrations); `release_esign_mint_claim_unsent`
gone; `claim_esign_mint` still present and no longer carrying the 255 tag; the
`claim_state` column left in place. Then behaviourally: releasing a
`legacy_provider_pending` claim with a NULL provider id returned **true**,
which is 216's semantics genuinely restored — and is the Critical re-opening
exactly as the file's own note (b) warns.

The three function bodies in it were extracted programmatically from
216 at `origin/main`, not retyped. 216's file is checksum-pinned and is the
authority.
