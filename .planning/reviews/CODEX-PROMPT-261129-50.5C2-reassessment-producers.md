# CODEX PROMPT — 2026-11-29 — the evidence-change producer inventory (50.5C2)

Owner asked for a second opinion on my recommendation before it becomes migration 254.
Archived per the standing rule: prompt verbatim, response filed alongside.

---

Answer in ONE fenced block.

You are reviewing a design recommendation for **Funūn**, a music rights and sync-licensing
product (Next.js 15, TypeScript, Supabase/Postgres 17.6). Be adversarial. A wrong answer here
is a money error, not a cosmetic one.

## The product fact that matters

**The Crate** is the buyer-facing sync catalogue and its unit is ONE SONG. Every admitted song
shows one of two honest clearance states: **Rights ready**, or **Clearance required**. Buyers
shortlist, request and licence against that state.

The three blocking clearance facts are per song: splits/metadata (who wrote it), split sheets
(who owns what share), hire-right (agreements with people hired on it). Plus two human-review
facts, also per song: sample clearance and AI provenance.

## What is already built and live

Migration **248** is applied in production. It created 20 evidence tables including
`crate_clearance_assessments` and `crate_clearance_assessment_items`. The write boundary is
verified against the real database on both halves:

- every evidence table grants `service_role` only `SELECT` — no INSERT, UPDATE, DELETE, TRUNCATE
- every evidence table has RLS enabled with **ZERO** policies

So **nothing can write an assessment except a `SECURITY DEFINER` function**, and none exists yet.
Migration numbering: ceiling is 253; 249 is allocated to a different slice; 250 is a retired
reservation; **254 is next free**.

The item vocabulary is already frozen by CHECK constraint:
`applicability IN ('applicable','not_applicable')` (248:520),
`state IN ('satisfied','outstanding','unknown')` (248:521).

Assessments are immutable versions; a current pointer advances by compare-and-set.

**Slice C1 (pure functions, no database) is being built right now. C2 is migration 254, the
assessment and hold writers. C2 is blocked on the question below.**

## The question

Revision 4 of the plan defined what a clearance **regression** means and never defined what
**causes** a reassessment. Six producers are in the inventory:

1. splits / metadata edits
2. document execution (a split sheet or agreement signed, or unsigned)
3. hire-right evidence attached or removed
4. sample clearance ruling
5. AI provenance ruling
6. staff corrections

For each: does it recompute the assessment **synchronously** (inline, in the caller's
transaction) or **enqueue a durable recomputation job**?

## MY RECOMMENDATION, which I want you to attack

I argued the six should not be decided individually. I proposed one rule:

> **Evidence being removed or invalidated → SYNCHRONOUS.**
> **Evidence being added → QUEUED.**
> **When unsure → SYNCHRONOUS.**

My reasoning, stated so you can find the hole in it:

**The asymmetry.** Staleness in the direction of "clearance got WORSE" is dangerous: a song
reads Rights ready, a buyer requests a licence, and meanwhile a co-writer revoked their split
sheet. Staleness in the direction of "clearance got BETTER" is harmless: the buyer sees
Clearance required slightly longer than necessary. Nobody is harmed by seeing less than they
could; someone is harmed by seeing more than they should.

**Why event direction, not assessment direction.** You cannot know whether an assessment
improved or regressed without recomputing it. But you CAN know a priori whether the triggering
EVENT added evidence or removed it — revoking a document is categorically different from
attaching one. My rule keys on the event, not the outcome.

**The cost I am accepting.** Synchronous couples the artist's save to the clearance recompute:
if the recompute fails, does their save fail? And a split sheet can cover many songs, so one
save may recompute many assessments.

## What I want from you

1. **Is the add/remove asymmetry sound?** Find me a case where ADDING evidence makes a song's
   clearance WORSE. If one exists my rule is broken and I need to know now. Consider: a new
   composer added with no split sheet; a sample disclosed that was previously undisclosed; an AI
   provenance declaration that reveals a problem; a hire-right agreement attached that names a
   party nobody had accounted for.

2. **THE OBJECTION I AM MOST WORRIED ABOUT.** Migration 248's own comment at `248:605-611` says
   that *"nothing ever has to decide whether a clearance change was better or worse — a design
   question disappears rather than being answered."* The C1 plan honours that by firing holds and
   cache invalidation on EVERY advance in both directions. **Does my rule smuggle the
   better/worse decision back in through the side door?** I claim event-direction and
   assessment-direction are different things. Test that claim hard. If they collapse into the
   same decision, the rule contradicts the shipped schema's deliberate design and should be
   replaced.

3. **Fan-out.** A split sheet attached at project level can touch a dozen songs. Does synchronous
   survive that, or does it need a bound? Note that "whole release" attachment can write
   `track_id = null`, and the authority must treat null-track evidence as NOT APPLICABLE until
   applicability is affirmatively established.

4. **Transaction coupling.** Should an artist's split-sheet save FAIL if the clearance recompute
   fails? Argue both sides. Consider that the artist is not the party harmed by a stale answer.

5. **The queue, concretely.** If queued work is needed, what is the minimum durable mechanism in
   Supabase Postgres? Does it require another table in 254, and does that table also need to live
   behind the SELECT-only write boundary? Note LISTEN/NOTIFY is not durable across a restart.

6. **Lock order.** The project has a global lock order: song → current approvals → current
   artifacts → manifest head → license_requests. Does a synchronous recompute triggered from a
   split-sheet save violate it, given that save path starts somewhere else entirely?

7. **Is there a better frame than mine?** Consider a read-time staleness guard (the buyer read
   checks whether the assessment is older than its newest evidence) which would make the
   sync/queue question much less load-bearing. Tell me if that dominates my proposal.

Give a recommendation I can turn into migration 254's function signatures. If my rule survives,
say so plainly. If it does not, say what replaces it.
