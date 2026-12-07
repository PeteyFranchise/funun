# Codex prompt — the share-link access log: retention period and lawful basis

**Sent 2026-12-06.** Owner asked for Codex input on two of Phase 42's three open
questions. Archived per the standing rule: prompt verbatim, including any claims
of mine that turn out to be wrong. Response archived alongside as
`CODEX-RESPONSE-261206-*`.

---

## The prompt as sent

Funūn is a music-rights platform (Next.js 15 / Supabase Postgres), currently in
closed beta with real users. **The GitHub repository is PUBLIC**, so this
table's schema, its retention period and its stated lawful basis are all
readable by anyone.

I need a ruling on two linked questions about an access log that is **already
applied to production** as of today.

**Answer in ONE fenced code block** so I can copy it straight back.

### What the table is, all verified against the migration today

`public.work_version_share_link_opens` (migration 261, applied 2026-12-06).
A writer in a Writer's Room can mint a share link for a take (an audio
recording). This table records that the link was opened.

Full column list, nothing omitted:

```
id             UUID PRIMARY KEY DEFAULT gen_random_uuid()
share_link_id  UUID NOT NULL REFERENCES work_version_share_links(id) ON DELETE CASCADE
opened_at      TIMESTAMPTZ NOT NULL DEFAULT now()
geo_country    TEXT CHECK (geo_country IS NULL OR geo_country ~ '^[A-Z]{2}$')
geo_region     TEXT CHECK (geo_region IS NULL OR char_length(geo_region) <= 16)
```

**There is no IP column, no user agent, no referrer, no URL, no identity.**
`getClientIp()` (`lib/security/rate-limit.ts:129-141`) exists and is used to key
a rate limiter; the write path (42-15 plan, task 3) states the IP is used for
the limiter key only and never written. The geo values are derived at request
time from a platform header and the address is discarded.

A deliberate consequence, recorded as "D-17 obligation 5": a room member who
opens a share link produces a row carrying **no identity**, so the log is
structurally incapable of being surfaced as presence or activity about that
member.

Access controls, verified behaviourally against production today, not read off
the file:

- RLS is **on** with **zero policies** — denies every non-superuser.
- `service_role` holds **SELECT and INSERT only**, `is_grantable NO`. No UPDATE,
  no DELETE, and no grant to `anon` or `authenticated`.
- `postgres` (the table owner) necessarily retains UPDATE/DELETE. I am treating
  "append-only" as a statement about the application, not an immutability
  guarantee, and I would like to know if that framing is wrong.
- Deletion happens only through a `SECURITY DEFINER` prune function.

### Question 1 — the retention period

`prune_work_version_share_link_opens()` (`261:139-158`) deletes rows where
`opened_at < now() - interval '30 days'`. It ships with the migration rather
than after it, deliberately.

The migration text at `261:131` still reads **"RETENTION: 30 days (proposed
default, owner to confirm)"**.

**The owner confirmed 30 days today and signed off personally.** That
confirmation had been sitting in an ordinary automated task where an agent would
have ticked it; it was escalated to the owner specifically because this is a
retention period on personal data in a public repository.

What I want from you:

1. Is 30 days defensible for this specific payload, or is it the wrong shape of
   answer — i.e. should retention here be keyed to the share link's own lifetime
   (cascade on revoke/expiry) rather than to a fixed wall-clock window?
2. The migration file still says "owner to confirm", which is now a stale claim.
   261 is applied, so I plan to repair it **forward** in a later migration rather
   than editing applied history (the same way migration 256 repaired migration
   239's guard text). Is forward repair right here, or is a stale comment in an
   applied migration not worth a migration of its own?
3. Is there a reason the retention period should live in exactly one place? My
   plan for the cron route (42-14 task 3) says it must inherit 30 days from the
   prune function and must not introduce a second editable copy.

### Question 2 — the lawful basis for coarse location

Nobody has ruled on this. The proposal on the table is **legitimate interest**:
the artist is being shown where their own song was opened, which is the purpose
of a share link.

The three options I see:

- **Legitimate interest.** Coarse, non-identifying, shown to the song's owner.
- **Consent.** Heavier — means prompting the person opening the link, which
  breaks the click-and-listen flow a share link exists to provide.
- **Drop both geo columns** in a forward migration (262). The table currently has
  zero rows, so nothing is lost. Add them back if a reason appears.

Relevant complications:

- **The feature may not work at all.** `42-RESEARCH.md` finding A3 reports
  **zero in-repo usages of any `x-vercel-ip-*` header**, so these columns may be
  NULL in practice. A plan task (42-14 task 1) verifies this in the next wave.
  I do not think "it might be NULL anyway" is a lawful basis, but say so if you
  disagree.
- **No privacy policy or terms document exists in the repository.** Whether one
  is published on the marketing site is unverified by me. I am not claiming none
  exists — I am saying I did not confirm one.
- **UNVERIFIED:** I searched Phase 42's 28 plans for `link_opens` and found the
  migration, the write path, the retention cron and planning records, but **no
  reader surface**. I am not claiming no UI will ever read it; I am flagging that
  I could not confirm who the audience is, which seems material to whether
  "legitimate interest" has an interest to point at.

What I want from you:

1. Which basis, and why?
2. Does a two-letter country code plus a short region code, not linked to any
   identity and with no IP retained, change the analysis materially versus
   storing an IP — or is it still personal data in the hands of whoever can
   correlate it with `share_link_id` and `opened_at`?
3. Does the absence of a confirmed reader surface change your answer? If nothing
   reads it, is "drop the columns" the correct call rather than the cautious one?
4. If legitimate interest, what specifically must be written down and where, for
   it to be a real basis rather than a word in a migration comment?

I will do the implementation work. I need the ruling.
