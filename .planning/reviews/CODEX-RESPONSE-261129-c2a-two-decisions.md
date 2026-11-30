# CODEX RESPONSE — 2026-11-29 — the two C2a owner decisions

Paired with `CODEX-PROMPT-261129-c2a-two-decisions.md`.

## Both decisions settled

**Decision 1 — steps 4 to 8 are NOT complete.** Checked-and-honest is a real mitigation but the
four local state transitions need transactional boundaries before C2a wires triggers onto
`split_sheets` and `esign_envelopes`.

**Decision 2 — a green static suite is insufficient.** Four layers: static CI, a role-faithful
scratch harness, a production catalog preflight, and positive post-apply probes under a short
write freeze, through the real writer roles.

**The email outbox is a separate slice.** The send-for-approval *RPC* is a pre-255 blocker; the
outbox is not, because a committed token stays usable and resendable.

## The argument that settles Decision 1

> "A missing evidence-role policy or grant can therefore turn a small timing window into a 100%
> failure rate for the affected statement."

Today's residual gap needs a process death or an isolated error between two calls — intermittent.
A defective C2a trigger makes the second write fail on **every** request, deterministically, while
the first transaction keeps committing. That is the difference between a race and a guarantee of
partial state.

## The gap it found that I had missed, verified before accepting

**`split_sheet_parties` is not in C2a's five-producer list.** C2a watches `split_sheets`. The
approve route writes `split_sheet_parties` four times (`:50`, `:110`, `:161`, `:177`) before
touching `split_sheets` once at `:185`.

So a collaborator's approval — the clearance-relevant decision — **commits with no invalidation at
all**. And `50.5C2a-PLAN.md:259` says in its own words that accepted shares come from
`split_sheet_parties`. The table holding who-owns-what-share is not a producer.

That violates the adopted guarantee directly: *every clearance-relevant evidence mutation
atomically creates a durable per-song invalidation.*

## What each route still needs

- **approve/counter** — lock sheet and parties, revalidate token, expiry, lifecycle and expected
  state, apply the decision, recompute consensus, update the sheet, roll everything back if the
  invalidation fails. A genuine pre-C2a blocker.
- **send-for-approval** — plus the missing server-side freeze gate. It can currently reset an
  `esign_pending` or `executed` sheet when invoked directly; the UI gate is not an authorization
  boundary.
- **mint** — one idempotent finalize RPC for the local half. The claim already prevents duplicate
  billing, but if the envelope insert aborts, the provider object exists with no local envelope
  for the void route to find.
- **void** — durable void intent, provider archive, then one atomic local RPC. Treat "already
  archived" as a state to verify, not proof the local transition cannot finish.

An RPC cannot make the provider call atomic. Its job is the local transition plus a durable
state-machine record around the external boundary.

## On shipping C2a to fewer tables first

Technically possible — wire `tracks`, `vault_documents`, `ai_entries` and withhold the two
split-sheet tables — but it would not be C2a, and its ledger could not be read as complete
coverage. Worse, the missed window cannot be reconstructed afterwards, because
`split_sheets.updated_at` is not maintained. Recommendation: do not split C2a to avoid the RPC
work.

## Decision 2, in brief

Twelve scratch probe categories (A–L), each with must-fail and must-succeed halves. The ones worth
naming: an **atomic rollback probe** that installs a scratch-only failure hook and proves the
producer mutation reverts; an **RLS load-bearing probe** that removes exactly one policy and
requires the mutation to fail rather than silently log an allowed orphan — *"an orphan is not a
substitute for a missing policy"*; and a **harness integrity** probe that inverts one assertion in
every branch and requires a nonzero exit.

**Fifteen things the harness cannot prove** are enumerated so they are not mistaken for coverage,
including that production's catalog matches the model, that all 254 prior migrations replay
together, and that a green scratch database says anything about whether the number is still free.

**Rollback:** `ALTER TABLE ... DISABLE TRIGGER` is an emergency availability control, **not** a
correctness-preserving rollback. Disable only the exact named triggers, record who and when, treat
every mutation during the interval as untracked, ship the repair as a successor migration, and
enqueue a **blanket catch-up invalidation** for every active captured song before restoring
currentness — because without a producer journal the system cannot prove which songs changed.

## Its closing instruction

> "The RPC/state-machine work should be its own bounded pre-255 slice; it should not be folded
> into C2a's already security-sensitive migration."
