# CODEX RESPONSE — 2026-11-29 — save-failure visibility before C2a

Paired with `CODEX-PROMPT-261129-save-failure-visibility.md`. **NOT COMMITTED.**

## Verdict: NO-GO for migration 254 today

The sequencing instinct was right. Client failure paths, server transactions, recovery, and
zero-row observability must be fixed and verified **before** 254 is applied.

**The argument that closes the "ship it dark" escape hatch:** calling 254 dark because clearance
consumption is off does not make its PRODUCER TRIGGERS dark. The two defensible stagings are
(a) install the triggers disabled and freeze writes to all five tables until enablement, or
(b) install them enabled with every affected write already routed through hardened transactional
paths. Neither describes the application today. Disabled triggers with ordinary writes continuing
would LOSE invalidations, violating the atomicity requirement — so that is not a safe dark launch
either.

## What it found that I had not

**`saveRelease` has the same unchecked shape** — `MetadataStudio.tsx:184-208`. Verified: `await
fetch` at `:187`, `router.refresh()` at `:205`, `finally` at `:206`, no `res` binding. I had audited
`saveTrack` and `saveFieldToProfile` and missed the third handler in the same file.

**The answer to the shape I said I could not defend against.** Turn zero-resolution into a durable
outcome INSIDE the trigger transaction, with `GET DIAGNOSTICS v_count = ROW_COUNT` after each
producer `INSERT ... SELECT`. If rows were inserted, record the count. If zero for an allowed
reason, insert an orphan row naming producer table, row id, operation and reason. **If zero
violates the producer contract, RAISE and abort.** The function must not return normally without
producing one of those outcomes. That makes "the trigger ran and resolved nothing" a fact in the
database on every real mutation, rather than something a synthetic probe might catch later.

**248 already solved the RLS half and rejected the shortcut.** Verified at `248:1273-1294`:
`BYPASSRLS` is called out as "one line" and declined because it would broaden the evidence role's
visibility across the database; explicit scoped policies were added instead
(`crate_evidence_reads_listings`, `crate_evidence_locks_listings`, `crate_evidence_reads_tracks`).

**Do not attempt all 344 fetch call sites.** The pre-254 gate is complete coverage of callers that
mutate the five producer tables. A repository-wide raw-fetch ban comes later; `.eslintrc.json` is
minimal today, so a helper alone makes nothing unwritable.

**An email outbox for send-for-approval.** Without one, a crash after commit but before delivery is
invisible. For legal approval links it judged that justified.

**A second viable architecture I had not considered.** Explicit write-through RPCs instead of
triggers: each producer mutation becomes an RPC updating evidence and inserting the invalidation
in one transaction, with direct table writes revoked so callers cannot bypass it. Larger change,
but the application receives a structured outcome and the rules live in one database API.

On avoiding the coupling: it cannot be removed. Application two-call sequences, polling, webhooks
and CDC all leave a window where evidence committed and the invalidation is absent. A version-fence
design "moves the coupling; it does not remove it."

## The ordered gate before 254

1. `apiRequest` helper plus visible mutation error states
2. Migrate every C2a-critical browser mutation caller to it
3. Targeted lint, source-boundary and behaviour tests
4. Atomic approve RPC
5. Atomic send-for-approval RPC plus email outbox
6. Extend the mint claim into one atomic local-finalization RPC
7. Durable void claim and finalization with retry semantics
8. Staff reconciliation report and audited repair RPC
9. Every trigger invocation produces an invalidation or an explicit orphan
10. Alert on unexpected and aged zero-match outcomes, and on disabled triggers
11. Production-role POSITIVE probes
12. Only then apply 254

## On recovery for sheets already stranded

Staff-operated initially, because a repair may touch a live or signed instrument. Self-serve later
only where there is a durable claim and exactly one safe continuation — retry mint finalization,
retry invite delivery, finalize a verified already-archived void. Percentages, party identity,
approval and signature truth stay staff-reviewed. Dry-run report with counts and row ids first;
append-only audit trail; refuse ambiguous cases rather than guessing.

> "C2a should not proceed regardless. Its atomic architecture is reasonable, but enabling it
> before failure visibility, transaction repair, recovery, and zero-row accounting would convert
> known false-success defects into a production rights-integrity and write-availability risk."
