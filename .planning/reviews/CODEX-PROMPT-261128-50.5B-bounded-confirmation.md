# Codex prompt — 50.5B bounded confirmation

**Sent:** 2026-11-28 · **Branch:** `feat/50.5B-crate-song-expand` · **Commit:** `81fea432`
**Previous:** `CODEX-RESPONSE-261128-50.5B-targeted-remediation-check.md` — NO-GO (1 MEDIUM, 2 LOW)
**Worktree:** `/private/tmp/funun-505b`

---

Review only: no apply, no push, no deployment, no `supabase db push`, no external state change.

You asked for **one bounded confirmation**, and said not to expand 50.5B into promotion or approval
work. This is that, against your five exact next actions.

## 1. Replay contract — fixed in both halves

**Status-safe.** The RPC now refuses replay unless the locked listing is still `admitted`:
*"listing % was captured but is now %; a retry cannot report success for a listing that is no longer
admitted."* Proven by `probe-replay-status.mjs`: replay succeeds while admitted, and is refused
after **withdrawn**, **removed** and **rejected**.

**Route-reachable.** You were right that this half never worked. An `admit` against an
already-`admitted` listing now gets one chance to prove it is the same capture replaying, before the
transition guard. The RPC remains the authority — the route only accepts `outcome: 'replayed'`,
and anything else still falls through to the 409.

**Notification and audit, decided rather than left open.** The notification is **not** resent, and
the reasoning is in the code: it fires only on an artist's FIRST admitted listing, so resending
would re-announce the same admission to the artist most likely to notice. We cannot tell whether the
original attempt sent it, so the choice is a possible duplicate against a possible miss. I chose the
miss, with a distinct audit action `sync_library.admit_idempotent_retry` recording the retry and
`notificationResent: false`. **If you think a duplicate is the lesser harm, say so — this is a
judgement, not a derivation.**

## 2. The four regression cases — present

- RPC replay while `admitted` succeeds — `probe-replay-status.mjs`
- RPC replay after `withdrawn` refused — same
- RPC replay after `removed` refused — same (and `rejected`, added)
- Route-level already-admitted retry — asserted in `__tests__/migration-248-review-fixes.test.ts`
  (static: there is no jsdom and no route harness here, so the route half is **not** proven by
  execution. Call that out if it is insufficient.)

## 3. The harness — every branch tallied, control repaired, orchestrator added

- Every finding you listed was correct. The superuser `UPDATE`/`TRUNCATE` branches, the `???`
  wrong-mechanism branch, the over-broad mutable-table branch and the enqueue-blocked branch all
  printed and exited zero. All now tally.
- `probe-concurrency.mjs` asserts the outcome pair `created + replayed`, not merely that nothing
  errored. `probe-capture-vs-reject.mjs` now requires **both** branches to occur.
- **The RLS must-fail control proved nothing** — it used a listing id that was never inserted, so
  "listing does not exist" was the expected error either way. It now establishes the positive case
  on a real listing first, then runs the SAME call with the policy dropped.
- `run-all.mjs` runs all **eight** probes and stops on the first nonzero exit. The README lists them
  all; it previously listed five while the results claimed seven.

**The inversion test is redone per BRANCH, not per file.** Fifteen branches, all caught. Worth
knowing how that went: four first read as misses, and that was my method rather than the probes — I
had removed tallies from branches that never execute on the happy path, so removing them changed
nothing. Making each branch actually fire catches them.

## 4. Reran from a fresh baseline

```
initdb + pg_ctl start (PostgreSQL 17.12)
psql-equivalent: baseline.sql                      -> ok
node apply.mjs                                      -> APPLIED 248, 251, 252, 253
node run-all.mjs                                    -> HARNESS PASSED — all 8 probes (exit 0)
npm run typecheck:strict                            -> exit 0
npm run lint                                        -> exit 0, zero warnings
npm test -- --runInBand                             -> 701 suites, 9042 tests, exit 0
```

## 5. Attack these, then verdict

1. **The route retry path is new and unexecuted.** It is covered only by static assertions. Is the
   guard correct — can a *different* capture, or a caller with a stale digest, reach the replay
   branch and get a 200 it should not?
2. **The notification decision.** Miss over duplicate, with an audit line. Right call?
3. **Does status-safe replay reintroduce an ambiguity?** A retry on a withdrawn listing now raises
   rather than replaying, and the TypeScript maps unknown SQLSTATEs to `commit_ambiguous`, which
   deliberately does not clean up. Is that the right shape, or does it strand an object?
4. **Anything in the harness still capable of passing while wrong.**

## How to answer

One fenced code block. Lead with the verdict: **GO to apply 248, 251, 252, 253 under a human push**,
or **NO-GO** with precisely what remains. If GO, say plainly what the owner should watch for during
the apply, since production is the first place this runs against the real schema.
