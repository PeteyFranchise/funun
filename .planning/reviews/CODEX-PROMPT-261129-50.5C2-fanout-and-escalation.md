# CODEX PROMPT — 2026-11-29 — the fan-out bound (C2a) and the escalation window (C2b)

Two open questions from the C2 decomposition, asked together because I suspect they are coupled
through the drain rate. Archived per the standing rule.

---

Answer in ONE fenced block.

You are advising on **Funūn**, a music rights and sync-licensing product (Next.js 15, TypeScript,
Supabase/Postgres 17.6). Be adversarial and concrete. Wrong answers here cost money or trust.

## Background, in one paragraph

**The Crate** is the buyer-facing sync catalogue; its unit is ONE SONG. Every song shows
**Rights ready** or **Clearance required**. You previously reviewed the reassessment design and
your recommendation was adopted: every clearance-relevant evidence change writes a durable
per-song **invalidation** in the evidence mutation's own transaction; reassessment is **queued**;
an assessment is usable only when every committed invalidation is explicitly **covered**; every
advance creates the same holds in both directions; nothing classifies a change as better or worse.

That design is now split into three slices. **C2a** is the invalidation ledger plus database
triggers on the evidence tables. **C2b** is the worker and the advance. **C2c** is the coverage
predicate and the gates.

## Verified facts about the existing machinery

These were read from source today, not assumed:

- `supabase/migrations/118_jobs_queue.sql` — a durable `public.jobs` table: `type`, `status`
  (`pending|processing|completed|failed`), `dedup_key`, `payload` JSONB, `attempts`,
  `max_attempts INT NOT NULL DEFAULT 3`. RLS on, revoked from `anon`/`authenticated`.
- `claim_next_job(TEXT)` is `SECURITY DEFINER`, `service_role` only, and its claim query ends
  `LIMIT 1` (118:71). **I could NOT confirm whether `/api/cron/process-jobs` loops to drain
  several jobs per invocation or processes exactly one** — treat that as unverified and say what
  difference it makes.
- `vercel.json` schedules `/api/cron/process-jobs` at `* * * * *` — **every minute**.
- A full observability system already exists and is the escalation mechanism:
  - `lib/observability/config.ts` is "the single owner-editable surface for every tunable alert
    threshold". It exports `SeverityLevel = 'SEV-1'|'SEV-2'|'SEV-3'|'SEV-4'`, a `ThresholdMetric`
    union, `ThresholdBand`, `THRESHOLDS`, and `ThresholdStatus = 'healthy'|'warning'|'critical'|'unknown'`.
  - `lib/observability/alerts.ts` exports `fanOutAlert(...)`, which sends email via `lib/email`.
  - `/api/cron/daily-observability-check` runs once daily at 15:00 UTC. Its comment notes this is
    "within Hobby's once-per-day-per-expression ceiling", so daily may be a plan constraint rather
    than a choice.

## QUESTION 1 — the fan-out bound (C2a)

A split sheet can be attached at PROJECT level, writing `track_id = null`. One attachment
therefore invalidates every captured song in that project.

**Verified absence, with the search space stated:** there is NO enforced maximum tracks per
project. I grepped every file in `supabase/migrations/` and `lib/vault/` for `max_tracks`,
`MAX_TRACKS`, and limit-adjacent patterns, and checked `components/vault/MetadataStudio.tsx` for a
UI cap. Nothing. Project types are `single | snippet | ep | album | unreleased` and none carries a
track-count constraint.

You previously wrote: *"The plan must state a fan-out bound. If the repository has no enforced
maximum songs per project, it cannot claim this work is bounded."* There is none. So:

a) **What should C2a actually do?** Options I can see: introduce and enforce a maximum; state a
   tested bound without enforcing it; make the enqueue set-based so the bound stops mattering; or
   refuse a fan-out above some size and escalate it. Which, and why?

b) If the enqueue is one set-based `INSERT ... SELECT` inside the artist's transaction, does the
   bound matter at all for the PRODUCER side? Be precise about where the real cost is — the insert,
   the trigger, or the drain.

c) **Does the bound actually belong to C2b rather than C2a?** With `LIMIT 1` per claim and a
   once-per-minute cron, a 50-song album is 50 minutes of staleness even though every insert was
   instant. If that is the true constraint, say that the producer side needs no bound and the
   drain rate is the real design variable.

d) Is there a reason to cap songs per project as a PRODUCT rule rather than a technical one?

## QUESTION 2 — the escalation window (C2b)

A terminal failure leaves a song's invalidation permanently uncovered, which under the coverage
predicate pins it at **Clearance required** forever. Nothing surfaces that today.

a) **How long may an invalidation remain uncovered before it stops being normal latency and
   becomes an incident?** Give a number, expressed against the real cadence above, with reasoning.
   Distinguish the healthy/warning/critical bands that `ThresholdBand` expects.

b) **Which `SeverityLevel`?** Argue it. Consider that no buyer sees anything wrong — the system
   fails closed and simply shows Clearance required — so this is a silent revenue and artist-trust
   problem rather than an outage.

c) **Detection cadence is a real constraint.** `/api/cron/daily-observability-check` is daily and
   its comment implies the plan tier limits it. If the right threshold is hours, daily detection
   cannot serve it. Does the check belong in the every-minute `process-jobs` route instead, with
   the daily digest only summarising? What is the cheapest correct placement?

d) **THE QUESTION I MOST WANT YOUR VIEW ON, because it is a label-integrity problem and this
   project has a standing rule about those.** Two different facts currently render identically to
   a buyer:
   - *"Clearance required"* because rights work genuinely remains, and
   - *"Clearance required"* because our worker failed and we never actually checked.

   The first is an honest statement about the song. The second is a statement about our
   infrastructure wearing the song's clothes. Should they be distinguishable, and to whom? The
   buyer, the artist, staff, or only the alert? Consider that telling a buyer "we could not check"
   invites a question nobody can answer, while telling an ARTIST their song is stuck because of our
   bug seems obviously right — their song is being withheld from the catalogue through no fault of
   their own and they currently have no way to know.

e) Should `max_attempts` for clearance jobs differ from the global default of 3, given that a
   clearance recompute is idempotent and cheap while the consequence of giving up is a song
   silently withheld from sale?

f) What should the artist-facing and staff-facing surfaces say, if anything? Remember: no dashes
   in any user-facing string, and the copy voice is industry-insider, never corporate SaaS.

## What I want back

Concrete numbers and names I can put into `THRESHOLDS`, a placement decision for the check, and a
clear answer on whether the two kinds of Clearance required should be distinguishable. If you
think either question is premature or should be deferred to a later slice, say so and say why.
