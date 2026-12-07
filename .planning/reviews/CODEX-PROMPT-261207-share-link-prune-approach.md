# Codex prompt — how the share-link retention cron should close its missing half

**Sent 2026-12-07.** Follow-up to `CODEX-{PROMPT,RESPONSE}-261206-access-log-retention-and-lawful-basis.md`,
whose ruling (D-36/D-37) is treated as settled and is NOT being reopened.
Archived per the standing rule. Response archived alongside.

---

## The prompt as sent

Follow-up to your ruling yesterday on Funūn's share-link access log. **I am not
reopening it.** D-36 (no geo collection) and D-37 (30 days from `opened_at`;
revocation and expiry are access-control states, not log-erasure events) are
settled and I am implementing to them.

This is a narrower question your ruling surfaced but did not decide, and it is
blocking one plan in the current wave.

**Answer in ONE fenced code block** so I can copy it straight back.

### What I found after your ruling

Your review said the planned retention route "will prune expired/revoked parent
links" and warned the resulting `ON DELETE CASCADE` could erase open-rows before
their individual 30-day cutoff.

**Verifying that, I found the function does not exist.** The plan is written
against something nobody wrote. `42-14-PLAN.md:226` gives as a done-criterion:

> "A valid request calls both prune functions and returns the two counts."

and `:233` says the route prunes "both the expired or revoked share links and the
access log."

I enumerated every function touching share links across all migrations rather
than grepping one guessed name. The complete set:

| function | migration | what it does |
|---|---|---|
| `resolve_work_version_share_link(TEXT)` | 260 | token resolver |
| `list_work_version_share_link_opens(UUID)` | 261 | the artist's read |
| `prune_work_version_share_link_opens(INT)` | 261 | deletes opens older than 30 days |

(`claim_idea_share_link` exists but belongs to an unrelated feature.)

There is **no** prune function for `work_version_share_links`. So the hazard you
named is not live today — nothing deletes parent link rows — but the plan cannot
be built as written.

### The table in question

```
CREATE TABLE public.work_version_share_links (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  work_id     UUID NOT NULL,
  version_id  UUID NOT NULL,
  token_hash  TEXT NOT NULL UNIQUE CHECK (char_length(token_hash) = 64),
  created_by  UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  expires_at  TIMESTAMPTZ NOT NULL,
  revoked_at  TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT work_version_share_links_version_in_work
    FOREIGN KEY (version_id, work_id)
    REFERENCES public.work_versions (id, work_id) ON DELETE CASCADE
);
```

The `char_length(token_hash) = 64` CHECK is documented in 260 as a security
control, not hygiene: it makes a plaintext-token leak into that column
structurally visible, because the plaintext the sharer receives can never satisfy
a 64-character hash. Both migrations are applied to production. The table has
zero rows; no mint route exists yet.

Share links are per-take and manually minted by a writer, so I expect low row
volume — tens per active song, not thousands. I have not measured this because
the feature has not shipped.

### The three options I see

1. **Prune the access log only.** Drop the second call. Dead link rows accumulate
   permanently. No cascade can ever erase an open row early, so D-37's audit
   window is structurally guaranteed rather than maintained by agreement.
2. **Write the missing function with a delay** — delete links no earlier than 30
   days after `revoked_at` / `expires_at`, so the cascade can never outrun open
   retention. Cleans up rows, but introduces a second retention period that must
   stay in step with the first, and nothing enforces that it does.
3. **Soft-prune** — null the `token_hash` of dead links and keep the row,
   preserving the FK parent while destroying the credential. This is NOT a route
   change: `token_hash` is `NOT NULL`, so it needs a schema change, and nulling it
   would also discard the leak-detection property of the length CHECK.

### What I want from you

1. **Which option, and why?** My own recommendation is (1), on the grounds that a
   retention window guaranteed by structure beats one maintained by two periods
   agreeing with each other. Tell me if that is the wrong trade.
2. **Is "never delete the parent row" actually acceptable under storage
   limitation?** The link row holds `created_by` (a real `auth.users` FK), a token
   hash, and timestamps. It is arguably more identifying than the open rows you
   ruled on — it names the Funūn member who created it. If retaining those
   indefinitely is itself a storage-limitation problem, option (1) is wrong and I
   need to know that now rather than after it ships.
3. **Does a revoked or expired link row have continuing operational value?**
   Candidate reasons to keep it: the artist seeing "you shared this on the 3rd and
   revoked it on the 5th"; the opens rows needing a parent to join to for the
   30-day window. Candidate reasons to delete: it is a dead credential record.
4. **If (2), what stops the two periods drifting?** Is there a way to derive the
   link-prune cutoff from the open-retention constant so they cannot disagree, or
   is documentation the only available control?
5. **Is there a fourth option I have not considered** — for example deleting the
   link row but keeping a reduced, de-identified summary.

One constraint from your own prior ruling that I am treating as binding: whatever
is decided must keep **one executable authority** for the open-retention period.
The cron must not supply or reimplement a cutoff.

I will do the implementation work. I need the ruling.
