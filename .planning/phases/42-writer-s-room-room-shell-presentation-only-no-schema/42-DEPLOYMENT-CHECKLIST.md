# Phase 42 — production deployment checklist

**Phase closeout is GO** (`CODEX-RESPONSE-261207-phase-42-closeout-status.md`).
**Production deploy is CONDITIONAL GO.** These are the conditions. They are
activation requirements, not closeout blockers — which is why the phase closed
without them.

## Why this exists as a document

The retention cron is implemented and has **never run**. That did not block
closeout, because deployment evidence cannot exist before a deployment, and no
writer is activated so nothing is accumulating to prune.

**But it does block calling retention "operational."** Do not describe the 30-day
purge as operating until step 4 below has actually returned.

**And the window closes on deploy, not on launch:** the mint route becomes directly
reachable the moment this ships, with or without any UI pointing at it. So these
checks belong to the release, not to a post-launch todo list.

## 1. Cron registration and first success

Vercel registers cron jobs from a **production** deployment. The repo declares
**nine** jobs; the current Vercel limit is 100 per project on every plan, so count
capacity is not a risk.

- [ ] `CRON_SECRET` is configured in the production environment
- [ ] Vercel shows `/api/cron/share-link-retention` registered at `0 2 * * *`
- [ ] Invoke it once with authorized credentials, or observe the first scheduled run
- [ ] Response is **HTTP 200** with **BOTH** `opens.activated: true` **AND**
      `parents.activated: true`
- [ ] Record the timestamp and both deletion counts

**`activated: false` is a real failure mode, not a warning.** The route maps
PostgREST's `PGRST202` (function not found) to `activated: false`
(`route.ts:62`) so it tolerates running before the migrations land. In production
both migrations ARE applied, so a `false` means the function is not reachable — a
failed rollout, not tolerance working.

**Treat as a failed rollout condition:** a 401, a 500, a missing job, or either
flag false.

## 2. Share-playback browser UAT

None of this is machine-checkable here — **there is no jsdom in this repo**, so no
test can observe interaction state. Verify in a real browser before activating
share links for users:

- [ ] mint a link, open `/r/take/{token}`
- [ ] playback works on desktop **and** on a phone
- [ ] **revoked, expired and never-issued all show the SAME unavailable state.**
      This is a security control, verified three times at the database layer
      (`distinct_payloads = 1`); the job here is confirming the page does not undo
      it
- [ ] a log-insert failure prevents playback (fail closed)
- [ ] playback and scrubbing on a slow connection, against the **90-second**
      signed-URL TTL
- [ ] what happens when the signed URL expires mid-playback

That last one has no specified behaviour. The TTL is deliberately short — a
two-hour URL would survive revocation for two hours and is forwardable — so
expiry during a long listen is **expected**, not an edge case. Decide what it
should do before users meet it.

## 3. What must NOT be claimed until the above

- Do not say retention is operational.
- Do not say the 30-day purge is running.
- Do not say share links are verified end to end.

The repository has shipped four structurally-green controls that enforced nothing.
A cron that is configured but has never returned `activated: true` twice is the
same shape: present in the config, unproven in the world.
