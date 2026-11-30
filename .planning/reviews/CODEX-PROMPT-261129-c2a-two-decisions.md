# CODEX PROMPT — 2026-11-29 — two decisions before Phase 50.5 C2a is built

Both are owner decisions the previous reviews surfaced but did not settle. Archived per the
standing rule.

---

## HOW TO FORMAT YOUR ANSWER, READ THIS FIRST

Return your ENTIRE answer inside ONE single fenced code block so it can be copied in one action.

Previous answers arrived split because they contained triple-backtick fences, which terminate the
outer fence early. Inside your single outer fence:

- Do NOT use triple backticks anywhere.
- Show SQL and code using FOUR-SPACE INDENTATION.
- Plain hyphens and simple text tables only.

One block. Nothing before it, nothing after it.

---

You are advising on **Funūn** (Next.js 15, TypeScript, Supabase/Postgres 17.6) at
/Users/peterzora/Desktop/funun. The repository is PUBLIC. You have reviewed this work before and
your reassessment architecture for Phase 50.5 C2 was adopted.

## Where things stand

Your twelve-step pre-254 gate is partially closed. Current state:

    1-3   apiRequest helper, visible mutation errors, boundary lock test   DONE (PR #223)
    4-8   atomic RPCs for approve / send-for-approval / mint / void,
          plus staff reconciliation                        PARTIAL, merged c794f57c (PR #226)
    9     every trigger invocation yields an invalidation or an orphan     not started (is C2a)
    10    alerting on zero-match and aged invalidations                    not started (is C2b)
    11    production-role POSITIVE probes                                  not started (is C2a)
    12    apply the C2a migration                                          blocked

Also landed: **D-21** (a split sheet must name its songs) closed the live whole-release attachment
path, which was the separate activation gate for clearance. Merged at **8d8294b3** (PR #225). Its migration took **254**, so C2a is now **255**, C2b
**256**, C2c **257**. Verified on main: 254 is the ceiling, 255 is free.

Current `origin/main` is **8d8294b3**.

---

# DECISION 1 — are steps 4 to 8 done, or do they need real RPCs?

## What shipped

Four split-sheet routes returned `ok: true` over a database write whose error was never inspected.
Two left a sheet permanently stranded. All four now **check** their writes and fail honestly:

    app/api/approve/[token]/route.ts          party flip checked; sheet flip was not
    app/api/split-sheets/[id]/void/route.ts   envelope voided; sheet reset was not
    .../mint-envelope/route.ts                billed envelope sent; sheet freeze was not
    .../send-for-approval/route.ts            tokens written in a loop; emails sent regardless

A regression found in review was also closed: the approve path had no freeze gate, so approving
could flip the status of an **executed** legal document. `assertEditable` now gates approve and
counter, with must-fail and must-succeed tests.

An owner-run read-only `INVENTORY.sql` classifies existing damage. Its key column originally
computed `split_sheets.updated_at > envelope.created_at` — and `updated_at` is maintained by
nothing on that table, verified across every migration — so it was false on every row. It now
compares live parties against `esign_envelopes.party_identity_snapshot`, captured at mint time by
migration 228 for exactly this question.

## What did NOT ship

**No transactional RPCs.** No migration was added. The writes are sequential and checked, not
atomic. Your own words on this:

> "Check each call and issue compensating updates is not equivalent. The request can terminate
> between calls, and compensation can fail or race."

So a request can still commit the party flip and die before the sheet flip. The difference is that
it now reports the failure rather than returning success.

## The question

**Is checked-and-honest sufficient to clear steps 4 to 8, or must the RPCs be built before C2a?**

Argue it concretely:

1. **How much residual risk actually remains?** Two of the four are said to self-heal through the
   product. Quantify the window now that every write is checked: what sequence still strands a
   sheet, and how likely is it in practice versus the pre-fix state?
2. **Does C2a make it worse?** C2a adds a trigger inside the artist's transaction on
   `split_sheets` among others. Does an unchecked-but-now-checked sequential write interact badly
   with a trigger that can abort the statement? Be specific — this is the thing I most want tested.
3. **Is there an ordering where C2a ships safely before the RPCs?** For instance, if the trigger
   is added to fewer tables first, or if `split_sheets` is the last producer wired.
4. **If the RPCs must come first, what is the smallest version that counts?** All four routes, or
   is one of them the genuine blocker and the rest deferrable? The mint and void paths each have
   an irreversible external effect (a billed DocuSeal envelope, sent emails) BEFORE the local
   write, so an RPC cannot make them atomic end to end — only the local half.
5. **The email outbox.** You recommended one for send-for-approval, because a crash after commit
   but before delivery is invisible. Is that in scope for "steps 4 to 8 are done", or is it its
   own slice?

---

# DECISION 2 — what counts as evidence that C2a is safe to apply?

C2a adds database triggers to five producer tables inside the artist's own transaction, with **no
feature flag**. Two failure shapes:

- **it raises** — the artist's write aborts. Loud.
- **it resolves zero rows and does not raise** — the artist's write succeeds, no invalidation is
  recorded, and the song's clearance goes permanently stale while reading Rights ready. Silent,
  and exactly how migration 248 nearly shipped dead on arrival (`248:1261-1270`).

Your answer to the silent shape was `GET DIAGNOSTICS v_count = ROW_COUNT` inside the trigger
transaction: record the count, write an orphan row when zero is allowed, **raise when zero
violates the contract**, so the function cannot return normally without producing one outcome or
the other. That is adopted.

## The question

**What is the minimum evidence set that justifies applying 255 to production?**

This repository has twice applied a migration that was green in a scratch harness and failed in
production — `uuid_generate_v4()` unresolvable because uuid-ossp lives in `extensions`, and
`ALTER ROLE ... NOSUPERUSER` being superuser-only. Both rolled back whole. The harness now applies
as a non-superuser `migration_runner`, which would have caught both in seconds.

Specifically:

1. **What must the scratch harness prove** before the owner applies it by hand? Enumerate the
   probes, each with its must-fail and must-succeed halves.
2. **What can the scratch harness NOT prove**, given it builds only the objects the migration
   references rather than replaying all 254 prior migrations? Name the gaps explicitly so they are
   not mistaken for coverage. 248's own tail records that a harness creating tables WITHOUT their
   RLS "passes every probe and proves nothing about this."
3. **What production probe runs immediately after the apply**, and what does it have to show
   before the owner walks away? It must include a must-SUCCEED half: a real `authenticated` update
   of `tracks`, `split_sheets` and `vault_documents` must still work, because a missing grant on
   the definer's read path aborts the artist's save.
4. **Is there a staged apply** — triggers on one table first, observed, then the rest — and is
   that genuinely safer or just slower? A partial producer set means some evidence changes record
   no invalidation, which the coverage predicate would treat as "current" when it is not.
5. **What is the rollback story** if the triggers misbehave after apply? There is no feature flag.
   Is `ALTER TABLE ... DISABLE TRIGGER` an acceptable emergency control, and what does disabling
   it do to the atomicity guarantee the design rests on?

---

For both decisions, give a recommendation I can act on, and say plainly if you think either is
premature or should be split. If you disagree with something already adopted, say so.

---

Remember: ONE fenced block, four-space indentation, no triple backticks inside.
