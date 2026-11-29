# CODEX RESPONSE — 2026-11-29 — fan-out bound and escalation window

Paired with `CODEX-PROMPT-261129-50.5C2-fanout-and-escalation.md`. Delivered by the owner as a
full C2a/C2b/C2c handoff specification rather than a prose answer.

**NOT COMMITTED** at time of writing: the handoff says do not commit or push without explicit
owner authorization.

## The two answers, extracted

**Fan-out (C2a): no product cap.** "Do not impose a product track-count cap. Large albums and
compilations are legitimate, and a technical queue limitation is not a valid product rule."
Instead: one set-based `INSERT ... SELECT`, with producer-side timings MEASURED at 1, 50 and 500
captured songs and recorded from a real harness rather than invented.

**Escalation (C2b): the drain rate was the real variable, as suspected.** Confirmed from source
that `/api/cron/process-jobs` calls `processPendingJobs({ max: 1 })` and `claim_next_job` uses
`LIMIT 1`, so fifty ordinary jobs would take at least fifty minutes. Hence a dedicated batch
drain: 25 songs per claim, 30 seconds per invocation, `max_attempts = 6`, backoff at
0/1/2/5/10/20 minutes.

Two provisional metrics for `THRESHOLDS`:
`clearance_oldest_uncovered_age_seconds` (warning 300, critical 3600) and
`clearance_terminal_failure_count` (warning 1, critical 5). SEV-3 at warning, SEV-2 at critical,
never SEV-1 "because the system fails closed and no buyer receives a false Rights ready result."

**On the label-integrity question I flagged as the one I most wanted an answer to:** the buyer
keeps the two-state vocabulary and sees "Clearance required" for both causes, with no third state
and no infrastructure detail. The ARTIST is told the difference, in three states. STAFF get five.
The artist copy must not claim the song is hidden, because the failure blocks Rights ready and
commercial execution, not necessarily visibility.

**A detection gap it raised that I had not:** a monitor living inside `process-jobs` cannot detect
that `process-jobs` itself has stopped. C2b must write a worker heartbeat read by an independent
surface, because the daily digest leaves a 24-hour hole.

---

