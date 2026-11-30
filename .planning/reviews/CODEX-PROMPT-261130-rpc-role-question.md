# CODEX PROMPT — 2026-11-30 — which role executes the pre-C2a split-sheet RPCs?

One blocking design question. A plan-check returned NO_GO on the draft and this is the finding
that decides the slice's shape. Archived per the standing rule.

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
/Users/peterzora/Desktop/funun. The repository is PUBLIC. `origin/main` is `b2aece4b`.

## The slice

Four split-sheet routes perform multi-step state transitions as separate supabase-js calls, which
are separate transactions. You previously ruled that this blocks Phase 50.5 C2a, because C2a adds
triggers inside the artist's own transaction with no feature flag, which turns an intermittent
race into a deterministic partial-state failure. The slice gives those four transitions real
transactional boundaries first.

The four RPCs would be: approve-or-counter, send-for-approval, finalize-mint, finalize-void.

## The finding

Migration 237 already guards `split_sheets`:

    -- 237_split_sheets_executed_immutability.sql
      IF NEW.track_id IS DISTINCT FROM OLD.track_id
         OR NEW.work_id IS DISTINCT FROM OLD.work_id THEN
        RAISE EXCEPTION 'split_sheets: track_id and work_id are set by the attach and detach endpoints, not by a direct write'
          USING ERRCODE = '42501';
      END IF;
    
      -- 'esign_pending' is minted by mint-envelope and 'executed' by the
      -- DocuSeal webhook -- both service-side, both backed by an envelope. A

Its privilege test, verbatim:

    v_role TEXT := (SELECT auth.role());                                    -- 237:59
    v_privileged BOOLEAN := v_role IS NULL OR v_role = 'service_role';      -- 237:60
    IF v_privileged THEN
      RETURN NEW;                                                           -- 237:66-67
    END IF;

So it is bypassed only for a direct database session or `service_role`. For any other role it
raises `42501` on:

- `all_approved_at` changing — which `approve-or-counter` must write
- `status` entering `esign_pending` or `executed` — which `finalize-mint` must write
- any change to an already `esign_pending` or `executed` sheet — which `finalize-void` must write

**Three of the four RPCs write exactly what this guard refuses.**

## What the routes do today, verified

    app/api/approve/[token]/route.ts            createServiceClient
    app/api/split-sheets/[id]/void/route.ts     createApiClient + createServiceClient
    .../mint-envelope/route.ts                  createApiClient + createServiceClient
    .../send-for-approval/route.ts              createApiClient + createServiceClient

So every one of them already performs its writes through the service role, and 237's guard is
bypassed on all four today.

## The precedent the draft cited, and why that may be the error

The draft said the RPCs should follow `198_workspace_transactional_rpcs.sql` and `251`. Relevant
text from 198:

    --   201-202  the Playbook rich-content model, Release 1 (a separate,
    --            parallel workstream, in progress) — RESERVED, do not claim
    -- Read the ledger, not this header, before claiming the next number.
    --
    -- ─── WHY THIS EXISTS ─────────────────────────────────────────────────────
    -- PostgREST wraps every request — including `POST /rpc/<function>` — in ONE
    -- SQL transaction at READ COMMITTED. Any database failure or RAISE inside
    -- the function rolls the whole transaction back; otherwise it COMMITs.
    -- Migration 127 states the same fact about this repo in its own words:
    -- "The RPC itself is one database transaction."
    --
    -- The four races this phase closes exist because each route issues 2-5
    -- separate supabase-js calls, which are 2-5 separate transactions. Folding
    -- them into one RPC is not an optimisation; it is the entire fix.

The plan-check's objection, which I think is right:

> If they are granted to `authenticated` and invoked from the user's own session — which is the
> entire point of the 198/251 SECURITY DEFINER pattern the plan cites — three of the four RPCs
> will hit 42501 and abort every time, the exact "race becomes a guarantee" failure mode this
> plan exists to prevent, just moved one layer down. If instead the RPCs are still invoked via the
> service-role client, the guard is bypassed exactly as today and no privilege boundary is
> actually closed, in which case citing 198 and 251 is misleading.

## The question

**Which role should execute these RPC bodies, and what follows from the answer?**

1. **`service_role`, as today.** Simplest, no change to 237. But does it close anything? The
   atomicity goal is met regardless of role, so is the privilege boundary a separate concern that
   this slice should explicitly NOT claim to address? If so, say that plainly so the plan stops
   citing 198/251 as if it were following them.

2. **`authenticated`, with 237 amended** to recognise these RPCs. How, concretely? 237's guard is
   `SECURITY INVOKER` and tests `auth.role()`. A `SECURITY DEFINER` RPC runs as its owner — what
   does `auth.role()` return inside it, and is that a reliable discriminator or an accident of
   how Supabase sets the GUC? Is there a sound way for 237 to distinguish "this write came from
   an approved RPC" from "a client wrote directly", or does any such mechanism reduce to trusting
   a flag the caller could set?

3. **A third option I have not seen.** For instance: leave 237 alone and have the RPCs run as
   `service_role` while the ROUTE does the authorization, which is what happens today — but make
   that an explicit, documented contract rather than an accident.

Also:

4. **Does the answer change what C2a's own triggers need?** C2a's enqueue function is
   `SECURITY DEFINER` owned by `funun_crate_evidence`, which is `NOBYPASSRLS`. If these RPCs run
   as `service_role` and C2a's trigger fires inside them, whose privileges apply to the trigger's
   reads? That interaction is not something I have seen reasoned about anywhere.

5. **Is there an ordering problem?** 237's own comment says it "fires before migration 079's
   AFTER UPDATE OF status fan-out, so a refused write never reaches the fan-out." Adding C2a's
   trigger to `split_sheets` puts a third trigger on the same table. Does trigger ordering matter
   here, and is alphabetical naming a sound way to control it or a trap?

Cite `file:line`. If you think the draft's whole premise is wrong — that these should not be RPCs
at all — say so.

---

Remember: ONE fenced block, four-space indentation, no triple backticks inside.
