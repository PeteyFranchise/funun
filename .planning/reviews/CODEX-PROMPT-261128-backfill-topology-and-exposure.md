# Codex prompt — two backfill decisions the owner wants your recommendation on

**Sent:** 2026-11-28 · **Branch:** `feat/50.5B-crate-song-expand` · **Commit:** `7db5d7b4`
**Context:** your review `CODEX-RESPONSE-261128-migrations-251-253` — NO-GO, seven MEDIUM. Both
questions below come out of it. The other findings are being fixed; these two are design calls the
owner wants your view on before I write them.

---

Advisory only: no apply, no push, no migration, no deployment, no external state change. A
recommendation with reasoning, not an implementation.

## Where this stands

Accepted without argument and already in progress: **M1** (reacquire membership in each writer
migration, grant the evidence role the legacy-table reads it needs), **M4** (derive listing, track,
project and payee identity inside the RPCs instead of trusting the caller; my comments overclaimed
and will be corrected), **M5** (propagate the enqueue result, compensate by deleting when enqueue
fails, full requeue reset), **M7** (an explicit operator actor, never the artist), **L1** (the stale
250 chronology), and the M2/M3 work (per-attempt paths, listing lock, validate the current review
inside the RPC, no unvalidated idempotent return).

## DECISION 1 — backfilled row topology

Your words: *"an unreviewed backfill still lives in crate_quality_reviews, is referenced through
quality_review_id, and produces an artifact with status='verified'. A later slice can accidentally
treat 'has a quality_review_id' or 'artifact verified' as human approval."*

You offered two shapes and a fallback. The owner wants you to pick one:

1. **A separate capture/backfill attestation relation.** Backfilled captures stop being rows in
   `crate_quality_reviews` entirely. A future approval or freeze predicate cannot reach one by
   accident because it is not the same kind of object. More schema now.
2. **An explicit artifact review state that cannot satisfy approval/freeze eligibility.** Keep the
   shared table, but the artifact carries a status that the future predicates structurally exclude
   (today a backfilled capture writes `status = 'verified'`, which is the problem).
3. **Keep it as is and accept the filter rule** — every future consumer must filter
   `provenance = 'reviewed' AND verdict = 'passed'`, with your warning that a foreign key to
   `crate_quality_reviews` will not prove approval.

**Which, and why?** Be concrete about what each costs when 50.5C builds the approval layer and 50.5E
builds the freeze. If option 2 is enough, say so — it is much less schema churn, and this phase has
a documented history of over-building. If it is not enough, say exactly which predicate would still
be fooled.

## DECISION 2 — may a backfilled song be licensed before re-review?

From M6: the upload route does not prohibit replacing audio on an admitted listing, so backfill can
bind today's bytes to an old admission. `status = 'admitted'` does not prove the current object is
the recording that was admitted. Your minimal fix was to keep backfilled artifacts non-exposable and
non-licensable until staff perform a fresh byte-tied review.

The owner's options:

1. **Never exposable or licensable until re-reviewed.** Safest; no buyer can license a recording
   nobody has confirmed is the admitted one. Cost: the migrated catalogue earns nothing until staff
   work through it.
2. **Exposable but not licensable.** Buyers browse and hear it; a licence request cannot complete
   until re-review. Keeps the catalogue populated while money stays gated.
3. **Equivalent to reviewed.** Fastest to a full catalogue, licenses unverified bytes.

**What the owner wants from you:** which one, and specifically whether option 2 is actually safe. A
buyer hearing a backfilled song is hearing bytes nobody verified against the admission — does
letting them audition it create a commitment problem, a disclosure problem, or neither? Also say how
many songs this is likely to affect in practice, given the catalogue is small and early.

**How the two interact:** if Decision 1 lands on a separate attestation relation, does Decision 2
become easier to enforce structurally rather than by flag?

## How to answer

One fenced code block, plain text. For each decision: your recommendation, the reasoning in a few
lines, the concrete cost of the alternative, and anything the owner is not being told that they
should be. If you think either is a false choice, say that instead.
