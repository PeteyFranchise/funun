# CODEX RESPONSE — 2026-11-30 — adversarial review of the four pre-C2a RPCs

Paired with `CODEX-PROMPT-261130-rpc-code-review.md`. **Verdict: NO-GO on commit `d3daa0e7`.**

## The critical, verified by hand before accepting it

**C-1 — minting can bind a stale legal document to newer database state.**

    :128   read split_sheets + parties
    :356   pdfBytes = await renderSplitSheet(agreementInput)
    :365   claim_esign_mint

Nothing holds the sheet across that window. Another authorized request can edit it between the
read and the claim, and `split_sheet_finalize_mint` then locks the **current** rows and sets
`esign_pending` unconditionally (`255:569-573`) without checking they match the document already
sent to DocuSeal.

**The outcome is DocuSeal holding one agreement while Funūn records another**, on the document
that decides who gets paid. Rights-evidence integrity, not a retryable race.

`p_signers` compounds it (`255:550-558`): the JSON is never validated for membership in the
locked sheet, one-per-required-party, missing or duplicate signers, or party ids belonging to a
different sheet.

**My own verification missed this entirely.** The rollback probe proved the transaction is atomic,
which it is. Atomicity was never the property that fails here.

The required shape: a **prepare-mint transaction** before rendering — lock, authorize, persist an
immutable snapshot or digest, persist the exact required signer set, create the claim, freeze
edits, render only from that snapshot, then verify snapshot and signer set at finalize. Explicitly
**do not** hold a database lock across the provider HTTP call.

## The five others

**M-1** — `send_for_approval` resets `approval_status` and tokens but leaves `approved_at` and
`counter_proposal` from the previous cycle, so a party can be pending while carrying an old
approval timestamp. Clear cycle-specific evidence, or add a cycle identifier if history matters.

**M-2** — `finalize_void` trusts a stale `p_has_counter`. Verified: computed at `void:81`,
provider archive at `:177`, used at `:189`. A collaborator counters during the network call and
the reset ignores the freshly-locked rows. Drop the parameter, derive it under the lock, and
check the sheet update affected exactly one row.

**M-3** — `finalize_mint` is retry-safe before commit, **not idempotent after one**. A successful
transaction completes the claim, so a lost response plus a reconciliation retry returns
`claim_mismatch` rather than the original success. Look up the envelope by provider request id
first.

**M-4** — the "identical lock order, cannot deadlock" claim does not cover trigger-touched rows.
Two transactions on different sheets can share `collaborators` or `project_members` targets and
acquire them in opposite orders. Postgres aborts one, so nothing corrupts, but the guarantee as
written is not established.

**M-5** — `party_transitioned` does not make notification durable. Commit, die, retry sees
`approval_status = 'approved'`, returns false, and the notification is permanently skipped. Either
a durable notification record, or document the loss window honestly.

**L-1** — `finalize_void` rederives no authority under its locks, contradicting the migration
header's claim that every function does. Not a browser-level bypass today, since EXECUTE is
service_role only.

**L-2** — `send_for_approval`'s expected status is optional, so a stale caller command is not
rejected when it is NULL.

**L-3** — four COMMENTs overstate: the lock-order guarantee, "idempotent", `party_transitioned`
solving notification, and the completed-envelope refusal called a database-level fix when it binds
only that function. Also flags that my header conflates `auth.role() = NULL` with ordinary
service-client execution — normal PostgREST service-role calls report `'service_role'`; NULL is a
direct, no-JWT context.

## On the addition I escalated

**The completed-envelope refusal is correct.** A completed envelope is signed historical evidence;
withdrawal should create a superseding record, not rewrite it. Current behaviour agrees — the
webhook treats completed as terminal, the void route selects only pending envelopes, the sheet
route already refuses executed sheets.

**But the invariant binds only `finalize_void`.** A direct service-role UPDATE can still flip
completed to voided. If it is a universal evidence rule it needs a transition trigger covering
every write path.

## What the harness cannot prove, and the review says so

It ran under its own role, which does not establish the `SECURITY INVOKER` deployment contract.
Still needed: execute each RPC as the real non-superuser `service_role`; confirm USAGE on the
extensions schema for `extensions.gen_random_bytes()`; set the JWT role context so 237 is
exercised through `auth.role() = 'service_role'` rather than its NULL bypass.
