# Codex response — share-link parent-pruning ruling

**Received 2026-12-07.** Pair to `CODEX-PROMPT-261207-share-link-prune-approach.md`.

> ## ⚠ PARTIAL TRANSCRIPT — the paste was truncated mid-SQL
> The received text ends inside an unclosed fenced block after the `WHERE`
> clause. Yesterday's ruling carried findings, forward-migration constraints and
> release gates after the decision section; **none of that is captured here.**
> Do not treat this file as the complete ruling. The remainder is requested.

**Outcome: Codex rejected all three options offered and supplied a fourth.**
None of options 1-3 in the prompt was adopted.

---

## The response as received (verbatim, truncated)

Claude: use the following as the authoritative Phase 42 ruling. Do not implement, migrate, deploy, commit, or push until Peter explicitly authorizes it.

# Share-Link Parent-Pruning Ruling

## Decision

Use a fourth option:

1. Keep `prune_work_version_share_link_opens()` as the only executable authority for the 30-day open retention.
2. Add a separate batched parent-prune function.
3. Delete a parent link only when:
   - it is expired or revoked; and
   - it has no remaining rows in `work_version_share_link_opens`.

Conceptually:

```sql
WHERE (l.revoked_at IS NOT NULL OR l.expires_at <= now())
  AND NOT EXISTS (
    SELECT 1
    FROM public.work_version_share_link_opens o
    WHERE o.share_link_id = l.id
  )
```

*(transcript ends here — remainder not received)*

---

## Why this is better than anything in the prompt

The prompt framed the problem as a choice between keeping link rows forever
(option 1) and running a second retention period that has to stay in step with
the first (option 2). **Option 4 dissolves the dilemma**: the opens' own
retention becomes the gate for parent deletion.

- **One period, one authority.** 30 days lives only in
  `prune_work_version_share_link_opens()`. The parent prune carries no period at
  all — it carries a *condition*.
- **The cascade hazard is structurally impossible**, not merely avoided by
  agreement. `ON DELETE CASCADE` cannot erase an open row early because deletion
  is conditioned on there being zero open rows.
- **It answers the storage-limitation question the prompt raised.** Link rows do
  get collected, so `created_by` — a real `auth.users` FK, more identifying than
  anything in the opens table — is not retained indefinitely. Option 1 would have
  kept it forever, which is why that recommendation was wrong.

Effective parent lifetime: **at least 30 days past its last open**, and promptly
after expiry or revocation if it was never opened.

## The unstated premise this design depends on — VERIFIED, not assumed

The `NOT EXISTS` condition can only settle if a dead link cannot accrue new
opens. If an expired or revoked link could still mint open rows, the condition
would never become true and links would accumulate forever — option 1 by
accident.

**It holds, and it was verified behaviourally against production on 2026-12-06**
(42-08 Task 3): `resolve_work_version_share_link()` returns
`[P0001] share_link_unavailable` for revoked, expired and never-issued tokens
alike, `distinct_payloads = 1`. No new opens can be created against a dead link.

Worth stating because the dependency is invisible in the SQL. Anyone later
loosening the resolver's expiry handling would silently break parent pruning.

## Status

**NOT IMPLEMENTED.** No migration written, no plan amended, no code changed.
`42-14-PLAN.md` remains HELD. Awaiting the remainder of the ruling and the
owner's explicit authorization.
