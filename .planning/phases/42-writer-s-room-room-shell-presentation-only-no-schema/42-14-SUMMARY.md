---
phase: 42-writer-s-room-room-shell
plan: 14
subsystem: catalogue-share-links
tags: [share-links, retention-cron, h3-remedy, writers-room]
dependency-graph:
  requires: ["42-07", "42-08"]
  provides: ["work-version-share-link-mint-route", "work-version-share-link-revoke-route", "work-version-share-link-retention-cron"]
  affects: ["lib/catalogue/audio.ts (export only)"]
tech-stack:
  added: []
  patterns: ["zod union-of-literals for a bounded enum with a default", "bounded batch loop + PGRST202-as-not-activated for human-gated prune RPCs"]
key-files:
  created:
    - lib/catalogue/share-link.ts
    - lib/catalogue/share-link.test.ts
    - app/api/works/[workId]/versions/[versionId]/share-links/route.ts
    - app/api/works/[workId]/versions/[versionId]/share-links/route.test.ts
    - app/api/cron/share-link-retention/route.ts
    - app/api/cron/share-link-retention/route.test.ts
  modified:
    - vercel.json
    - lib/catalogue/audio.ts
decisions:
  - "No geo reader built (AMENDED banner, D-36): migration 262 dropped geo_country/geo_region in production before this plan ran, so there was nothing left for a reader to feed."
  - "SHARE_PLAYBACK_TTL_SECONDS = 90, asserted by a relationship test against the now-exported DEFAULT_SIGNED_URL_TTL_SECONDS rather than a literal, per 42-RESEARCH A1's owner/product scrub-test caveat."
  - "Share link URL shape chosen as {origin}/r/take/{token} -- no playback page exists yet in this phase; the shape is a convention for the next plan, not a built route."
metrics:
  duration: "~1 session"
  completed: "2026-12-07"
status: complete
---

# Phase 42 Plan 14: Writer's Room take share links (server half) Summary

The mint/list/revoke route, the share-link helpers with a short playback TTL, and one combined
retention cron that prunes both the access log and the parent links -- built against the
AMENDED banner and the four applied migrations (260-263), not against the plan body's stale text.

## What was built

**Task 1 -- `lib/catalogue/share-link.ts`.** `mintShareToken()` returns a plaintext token
(32 random bytes, base64url) and its SHA-256 hex hash; the hash is always 64 characters,
matching migration 260's `CHECK (char_length(token_hash) = 64)`. `ShareLinkExpirySchema` is a
zod union of the literals `1 | 7 | 30` (not a min/max range, so 2 and 31 fail the same way 0
does) defaulting to 7, matching D-15. `SHARE_PLAYBACK_TTL_SECONDS` is 90 seconds, with a
module-load assertion (`if (SHARE_PLAYBACK_TTL_SECONDS >= DEFAULT_SIGNED_URL_TTL_SECONDS) throw`)
backing the test's relationship assertion, so the invariant is enforced twice, not just tested
once.

**Per the AMENDED banner, this task built NO geo reader.** The original plan body's behaviours
7-9 (coarse-country reader, null-on-absent/placeholder/malformed, never reads
forwarded-for/real-ip) are superseded: migration 262 is applied in production and dropped
`geo_country`/`geo_region` from `work_version_share_link_opens` before this plan ran, because no
reader of those columns ever existed (D-36). There is nothing left for a reader to feed, so none
was written. The writer this plan's Task 2 will eventually use records `share_link_id` and
`opened_at` only, matching the live four-column table.

**Deviation (Rule 3 -- blocking):** `lib/catalogue/audio.ts`'s `DEFAULT_SIGNED_URL_TTL_SECONDS`
was a module-local `const`, not exported. The plan's own done-criterion requires the TTL test to
assert a relationship to that constant rather than a literal, which is impossible without
importing it. Added `export` to the existing declaration; no other change to that file.

**Task 2 -- the mint/list/revoke route.** `app/api/works/[workId]/versions/[versionId]/share-links/route.ts`:
- `POST` -- auth, rate limit (`30/15min`, fail-closed), `resolveWorkAccess('contribute')`, strict
  zod body, mint, insert through the service client, 201 with the plaintext token embedded in a
  `{origin}/r/take/{token}` URL. The composite FK (`work_version_share_links_version_in_work`)
  is the actual enforcement for a version belonging to a different work -- the insert returns an
  error and the route turns that into 409, with no row created.
- `GET` -- auth, access, then the **request-scoped** client (not service) for the list, because
  migration 260's single SELECT policy (`created_by = auth.uid()`) is the real guard. Returns
  `id`, `version_id`, `expires_at`, `revoked_at`. Never the hash.
- `DELETE` -- auth, rate limit, access, strict zod body (`{ id: uuid }`), then an update scoped
  by three `.eq()` filters (`id`, `work_id`, `created_by`) -- the enforcement point, since the
  service client bypasses RLS. Returns `{ ok: true }` identically whether zero or one row
  matched, so it is never an existence oracle for someone else's link or a link that never
  existed.

No handler returns `audio_path`, a `downloadUrl`, or calls `createSignedUrl` -- grepped and
asserted by test. D-14 (stream only) stays true in this plan because no playback path exists
yet.

**Task 3 -- the combined retention cron.** `app/api/cron/share-link-retention/route.ts` calls
`prune_work_version_share_link_opens` **then** `prune_work_version_share_links`, each through a
bounded batch loop (`BATCH_SIZE = 10_000`, `MAX_BATCHES = 10`) that stops the moment a batch
returns fewer rows than the batch size. A missing function (`PGRST202`) is treated as
`{ deleted: 0, activated: false }` rather than a 500. The bearer check fails closed both when the
header is missing/wrong and when `CRON_SECRET` itself is unset. **The route carries no retention
interval anywhere in its own code or comments** -- the one executable period lives in migration
261's function, and the route's header comment says so explicitly to prevent a future copy from
drifting. Added exactly one `vercel.json` entry at `0 2 * * *`, clear of the existing
4:00/4:30/5:00/6:00/13:00/14:00/15:00 cluster and the every-minute job.

## Cron ordering and the mint-then-log constraint -- explicit answers

- **Does the cron call the two prunes in the required order?** Yes.
  `app/api/cron/share-link-retention/route.ts`'s `GET` calls
  `pruneInBatches(service, 'prune_work_version_share_link_opens')` and only then
  `pruneInBatches(service, 'prune_work_version_share_links')`, in that literal statement order,
  with a comment stating it is load-bearing. The test `calls both prune functions, opens first
  then parents, and returns both counts` asserts `mockRpc.mock.calls[0][0]` is the opens RPC and
  `mockRpc.mock.calls[1][0]` is the parents RPC.
- **Where is the log-before-mint ordering enforced?** It is **not yet enforced anywhere**,
  because the mint route this plan built does not yet write to
  `work_version_share_link_opens` at all -- this plan's Task 2 only mints and revokes the link
  row itself; the open-logging write belongs to the still-unbuilt playback/resolve route (the
  one that will call `resolve_work_version_share_link()` and then mint a signed URL). The
  AMENDED banner's Task 2 constraint ("insert the open BEFORE minting or returning a signed URL,
  treat a foreign-key violation as `share_link_unavailable`") is recorded here, in this summary
  and in the route's own header comment, as a binding requirement on **that future route**, not
  as something already implemented in this plan. Nothing in the code shipped by 42-14 resolves a
  token or mints a signed playback URL, so there is no mint-then-log ordering to point at yet --
  only the obligation, carried forward.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 -- blocking] Exported `DEFAULT_SIGNED_URL_TTL_SECONDS` from `lib/catalogue/audio.ts`**
- **Found during:** Task 1
- **Issue:** The constant was module-local, but the plan's own done-criterion requires the TTL
  test to assert a relationship (`<`) to it, not a copied literal.
- **Fix:** Added `export` to the existing `const` declaration. No behavior change.
- **Files modified:** `lib/catalogue/audio.ts`
- **Commit:** `79a24d38`

No other deviations. The AMENDED banner's three changes (no geo reader, both prune functions
exist, log-before-mint constraint on a future route) were followed as written, not treated as
deviations from this plan -- they are what this plan actually is now.

## Known Stubs

None. No UI component in this plan; the `{origin}/r/take/{token}` URL shape is a convention this
plan picked for the mint response, not a page that exists yet -- the anonymous playback page is
out of scope for 42-14 and belongs to a later plan.

## Threat Flags

None. All three trust boundaries and all eight STRIDE entries in this plan's threat model
(`T-42-66` through `T-42-73`) are addressed by the code as built: the short TTL constant and its
module-load assertion (`T-42-66`), the token-as-path-segment/hash-only persistence
(`T-42-67`), the no-audio-path/no-signed-URL grep (`T-42-68`), the three-filter revoke
(`T-42-69`), geo accepted as out of scope entirely rather than collected (`T-42-70`, made moot by
262), the fail-closed cron bearer check (`T-42-71`), the bounded batch loop (`T-42-72`), and the
single-copy retention interval (`T-42-73`).

## Verification

```
npm run security:migrations:verify   -> PASS
npm run typecheck:strict             -> clean, no errors
npm run lint                         -> clean, zero warnings
npm test -- --runInBand              -> 743 suites, 9605 tests, all passed
npm run audit:gate                   -> clean, no active deferrals
```

`npm run build` was intentionally not run, per the Verification Gate note.

## Self-Check: PASSED

Files confirmed present on disk:
- `lib/catalogue/share-link.ts` -- FOUND
- `lib/catalogue/share-link.test.ts` -- FOUND
- `app/api/works/[workId]/versions/[versionId]/share-links/route.ts` -- FOUND
- `app/api/works/[workId]/versions/[versionId]/share-links/route.test.ts` -- FOUND
- `app/api/cron/share-link-retention/route.ts` -- FOUND
- `app/api/cron/share-link-retention/route.test.ts` -- FOUND
- `vercel.json` -- modified, one new cron entry present
- `lib/catalogue/audio.ts` -- modified, export added

Commits confirmed in `git log --oneline`:
- `79a24d38` -- feat(42-14): share-link helpers and the short TTL constant -- FOUND
- `9994bb62` -- feat(42-14): mint, list and revoke take share links -- FOUND
- `42338bef` -- feat(42-14): one combined share-link retention cron -- FOUND
