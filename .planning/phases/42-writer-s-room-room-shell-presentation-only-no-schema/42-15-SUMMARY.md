---
phase: 42-writer-s-room-room-shell
plan: 15
subsystem: catalogue-share-links
tags: [share-links, anonymous-playback, h3-remedy, writers-room]
dependency-graph:
  requires: ["42-14"]
  provides: ["work-version-share-link-playback-page"]
  affects: []
tech-stack:
  added: []
  patterns: ["resolve-then-rate-limit-then-log-then-sign, in that literal statement order, for an anonymous playback gate"]
key-files:
  created:
    - app/r/take/[token]/page.tsx
    - app/r/take/[token]/page.test.tsx
  modified: []
decisions:
  - "Built at app/r/take/[token], not app/t/[token] as 42-15-PLAN.md's files_modified literally says. 42-14's mint route already ships {origin}/r/take/{token} (route.ts:94, recorded as a deliberate convention in 42-14-SUMMARY.md). Building at app/t/[token] would have shipped a page no minted link points at, while every real link 404s. The migrations-win principle extends here: a previous plan's shipped behavior outranks this plan's stale path text."
  - "No geo reader or geo fixture anywhere on this page (AMENDED banner, D-36/migration 262): the notice says a time stamp only, and nothing about location."
  - "Followed the handoff's log-before-mint ordering over Task 1's own plan text. The plan body says 'do not fail the page if the log insert fails... record the failure and continue'; the newer, more specific handoff says 'treat a foreign-key violation on that insert as share_link_unavailable... never return playback after logging has failed.' This page follows the handoff: any log-insert failure, not only an FK violation, renders the same UNAVAILABLE_MESSAGE as a revoked/expired/never-issued link, and never reaches the signing step."
  - "Take identification (song title, take label) is fetched with two extra queries after resolution, both keyed only by the ids the resolver itself returned (work_id, version_id) -- never by anything from the request -- and both narrowed to the one shared version. No roster, no sibling-take listing."
metrics:
  duration: "~1 session"
  completed: "2026-12-07"
status: complete
---

# Phase 42 Plan 15: The anonymous take share playback page Summary

The one unauthenticated surface in Phase 42 that reaches private, unreleased audio: resolve the
token, rate limit by IP, log the open, mint a 90-second signed URL, then render -- in that order,
and the order is the security design.

## What was built

**`app/r/take/[token]/page.tsx`** (not `app/t/[token]/page.tsx` -- see the Deviations section,
this is the single most important fact about this plan's execution). A server component with no
client-side JavaScript of its own:

1. **Resolve.** Hashes the path token with the same SHA-256 shape `mintShareToken()` uses, calls
   `public.resolve_work_version_share_link` through `createServiceClient()`. The resolver is
   DEFINER and row-locked, and raises one identical error for revoked, expired, and never-issued
   links (migration 260). The page does not branch on the reason -- only on whether a row came
   back.
2. **Rate limit, keyed by IP.** `getClientIp()` reads the real-ip header first, else the last
   `x-forwarded-for` hop (never the leftmost, spoofable one), feeding a `checkRateLimit()` call
   with `failClosed: true` and a dedicated key prefix (`take-share-open:`). The IP is used for
   this key only -- it is never written anywhere else, and the share-link-opens table has no
   column that could hold it anyway.
3. **Log the open, before minting.** One insert into `work_version_share_link_opens` carrying
   only `share_link_id` (the table has exactly three columns after migration 262: `id`,
   `share_link_id`, `opened_at` -- `opened_at` defaults in the schema, so the insert supplies
   nothing else). Any failure on this insert -- including the foreign-key violation produced by a
   link pruned between the resolve above and this write -- renders the identical unavailable page
   used for a revoked/expired/never-issued link, and the function returns before reaching step 4.
4. **Sign, short.** `signVersionUrls([link.audio_path], SHARE_PLAYBACK_TTL_SECONDS)` -- the
   dedicated 90-second constant from `lib/catalogue/share-link.ts`, never
   `DEFAULT_SIGNED_URL_TTL_SECONDS` (two hours). The audio path comes only from the resolver's
   return value; it is never concatenated from the request.
5. **Render.** Two small lookups, each keyed only by the ids the resolver returned
   (`works.title` by `work_id`, `work_versions.label` by `version_id` + `work_id`), then three
   elements in DOM order: the recording notice, the song/take identification, the `<audio>`
   element. No download link, no sign-in, no join affordance, no other take, no roster.

**`app/r/take/[token]/page.test.tsx`.** Static-markup assertions (no jsdom in this repo), built
by awaiting the async server component function directly and feeding its returned element to
`renderToStaticMarkup`:
- the notice-index-before-audio-index assertion (D-17 obligation 2)
- a three-way byte-identical-markup assertion across revoked, expired, and never-issued inputs,
  plus a fourth case (log-insert failure) asserted identical to the same unavailable markup
- an explicit log-before-sign ordering assertion: the mocked `signVersionUrls` implementation
  itself asserts the insert spy was already called once by the time signing is invoked
- no download/sign-in/sign-up/join/"claim this" affordance in the live render
- exactly one `<audio` element
- the take's own title and label render; a sibling take's label does not
- neither the notice nor the unavailable message contains a dash
- the rendered `<audio src>` is exactly the URL the mock minted
- the IP-keyed rate-limit key never contains the token

12 tests, all passing.

## Deviations from Plan

### 1. [Rule 1 -- bug, the plan's own path was wrong] Built at `app/r/take/[token]`, not `app/t/[token]`

42-15-PLAN.md's frontmatter and every task body say `app/t/[token]/page.tsx`. But 42-14's mint
route (`app/api/works/[workId]/versions/[versionId]/share-links/route.ts:94`) already ships
`{origin}/r/take/{token}` as the URL every real share link carries -- recorded explicitly as a
deliberate convention in `42-14-SUMMARY.md`'s decisions ("Share link URL shape chosen as
`{origin}/r/take/{token}`"). Building this page at `app/t/[token]` as the plan literally says
would have produced a second, orphaned route that no minted link ever points at, while every
link actually in production or test data resolves to `/r/take/{token}` and would 404 against the
page this plan was asked to build. That is a bug in the plan text, not a design choice to defer
to the user: a share link that 404s defeats the entire feature. Built at
`app/r/take/[token]/page.tsx` instead, matching what 42-14 actually shipped.

One consequence worth stating plainly: `lib/auth/protectedRoutes.ts`'s own comment already lists
`/r` among the intentionally public prefixes (for the existing `/r/[projectId]` now-playing
page), so this path needed no middleware change at all -- confirmed by request, not just by
reading the list (see Verification below).

### 2. [Rule 4-adjacent, but resolved by an explicit, newer instruction -- not a unilateral call]
Followed the handoff's log-before-mint failure behavior over Task 1's own plan text

Task 1's action text says: "Do not fail the page if the log insert fails. The viewer's playback
is not the right thing to break on an audit-write error; record the failure and continue." The
handoff that carried this plan's sharpest obligation forward says the opposite, explicitly and
more recently: "Treat a foreign-key violation on that insert as `share_link_unavailable` and
return the unavailable page. Never return playback after logging has failed." These two
instructions disagree outright. This page follows the handoff, for the reason the handoff states
and restates in the page's own comment: a link can expire and be pruned between the resolve and
the log insert (lock released after the resolving transaction ends, link expires,
`prune_work_version_share_links()` deletes the parent row, insert then hits a vanished foreign
key), and "log failed, play anyway" would reopen exactly the gap the short TTL and the
unavailable state exist to close. Implemented as: **any** log-insert failure -- not narrowed to
an FK-violation error code -- renders the identical `UNAVAILABLE_MESSAGE` used for a
revoked/expired/never-issued link, and the function returns before step 4 ever runs. This keeps
the failure mode from becoming a fourth, distinguishable refusal class.

## Where the log-before-mint ordering is enforced

`app/r/take/[token]/page.tsx`, inside `TakeSharePage()`: the `work_version_share_link_opens`
insert (step 3, the statement block beginning `const { error: logError } = await service.from(...)`)
executes and its `logError` is checked and returned-on before `signVersionUrls()` (step 4) is
ever called. There is no code path in this function that reaches `signVersionUrls` without the
insert above it having already run and not failed -- confirmed not only by reading order but by
`page.test.tsx`'s "inserts the open row before asking for a signed URL" test, whose mocked
`signVersionUrls` implementation itself asserts `insertSpy` was already called by the time
signing is invoked (so the test fails if the two statements were ever reordered, not merely if
one were omitted).

## The exact final strings this page renders

- **Recording notice** (above the player, in DOM order): `"Opens on this link get logged with a
  time stamp. Nothing about who you are comes with it."`
- **Unavailable state** (revoked, expired, never-issued, and any log-insert failure -- one
  message for all four): `"This link is not live anymore. Ask whoever sent it to send you a
  fresh one."`
- **Rate-limited state** (distinct from the above -- it fires only after the link has already
  resolved as live, so it does not reopen the enumeration question): `"Too many opens from this
  connection right now. Give it a minute and try again."`
- **Take identification**: the work's own `title` (falls back to `"Untitled"` if blank) and the
  version's own `label`, rendered only when present -- no other take's label is ever queried or
  rendered.

None of the three user-facing strings contains a dash (asserted by test for the notice and the
unavailable message; the rate-limited string was hand-checked the same way and contains none).

## Verification

Anonymous reachability through `middleware.ts`, confirmed by actual HTTP request rather than by
reading `lib/auth/protectedRoutes.ts`'s list (`npm run dev -p 3100` against a dummy
`.env.local`, never committed, removed before this summary was written):

```
GET /r/take/anonymous-synthetic-token  -> HTTP 200   (anonymous pass-through, body renders
                                                        the unavailable state because the
                                                        dummy Supabase creds cannot resolve
                                                        a real token -- not a crash)
GET /vault                              -> HTTP 307 -> /signin?next=%2Fvault  (protected,
                                                        for contrast)
```

`middleware.ts` has zero diff against the pre-plan commit (`git diff --stat -- middleware.ts`
prints nothing) -- it was not touched.

```
npm run security:migrations:verify   -> PASS
npm run typecheck:strict             -> clean, no errors
npm run lint                         -> clean, zero warnings
npm test -- --runInBand              -> 744 suites, 9618 tests, all passed
```

`npm run audit:gate` and `npm run build` were not run for this plan's isolated verification pass
above and beyond what the full suite already covers; per CLAUDE.md, `build` is excluded from the
Verification Gate and was not run.

`grep -cE 'signVersionUrls\(\s*\[?[^,)]*\)|dangerouslySetInnerHTML|downloadUrl' "app/r/take/[token]/page.tsx"`
returns `0`.

## Self-Check: PASSED

Files confirmed present on disk:
- `app/r/take/[token]/page.tsx` -- FOUND
- `app/r/take/[token]/page.test.tsx` -- FOUND

Commit confirmed in `git log --oneline`:
- `08c268e1` -- feat(42-15): anonymous take share playback page -- FOUND

## Known Stubs

None. Every branch of this page renders a complete, final state (unavailable, rate-limited, or
live with a real signed URL) -- there is no placeholder text and no hardcoded empty value that
reaches the markup.

## Threat Flags

None beyond what this plan's own threat model (`T-42-74` through `T-42-82` in 42-15-PLAN.md)
already registers and this build addresses:
- `T-42-74` (enumeration oracle): one identical page for all three refusal classes plus the
  log-failure case, locked by the test's byte-identical-markup assertion.
- `T-42-75` (unreleased material beyond the one take): exactly one audio element, asserted by
  test; both identification lookups scoped by the resolver's own ids.
- `T-42-76` (bearer URL survival): the dedicated 90-second TTL, never the two-hour default.
- `T-42-77` (path injection): the audio path comes only from the resolver's return value.
- `T-42-78` (logged open as member activity): no identity in the log-insert payload; the schema
  itself carries none.
- `T-42-79` (log flooding): the IP-keyed, fail-closed limiter.
- `T-42-80` (missing notice): the DOM-order assertion.
- `T-42-81` (XSS via a take label): no `dangerouslySetInnerHTML`, asserted by grep; React escapes
  the label by default.
- `T-42-82` (token becoming a session): no sign-in, join, or claim affordance, asserted by test.

This plan introduces no new trust boundary beyond the three the plan's threat model already
names, and no new surface outside `app/r/take/[token]/page.tsx` itself.
