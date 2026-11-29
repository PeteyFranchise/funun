# Codex response — Phase 50.5 plan, revision 2 (withholding-first)

**Received:** 2026-10-12 · **Verdict: DO NOT EXECUTE** (second consecutive)
**Prompt:** `CODEX-PROMPT-261012-phase-50.5-revision-2-review.md`
**Plan reviewed:** commit `2c5acf7b`, SHA-256 `906ce0c93137a9a683a8166d5efaa4728de809e115ec1528299a0997043df613`

## Status of this document

**These are findings to adopt, not suggestions to weigh.** Four blockers, five HIGH, one MEDIUM,
and **eight false claims** in revision 2 — one more than the seven I corrected from revision 1.
Revision 3 is required before any execution.

## Which corrections I independently verified in source, 2026-10-12

Every finding I checked **holds**. I found no error in this review.

| finding | verified | evidence |
|---|---|---|
| **B1 — the request is the sixth conflation** | **CONFIRMED** | `license_requests.vault_project_id UUID REFERENCES vault_projects NOT NULL` (`081:77`), song in a separate `license_request_tracks` join table (`081:125-129`) whose own comment reads *"Join table for multi-track requests within one project (RESEARCH Assumption A5: one request equals one project, many tracks)"*. The conflation is **written into the schema comment as a design assumption.** |
| **B2 — the catalogue License modal is multi-song** | **CONFIRMED** | `CatalogBrowserLight.tsx:762-772` renders a checkbox per `modalRow.tracks` with `setMuTrackIds(prev => …)` toggling a list; `request-payload.ts:70` errors only on `form.trackIds.length === 0` ("Select at least one track") and `:81` posts `track_ids: form.trackIds`. |
| **B3 — dropping `project_license_terms` breaks the deployed app** | **CONFIRMED, AND WORSE THAN STATED** | Codex named three app files. Enumerating actual readers: `app/(artist)/vault/[projectId]/rights/page.tsx`, `app/api/admin/deals/route.ts`, `app/api/buyer/requests/route.ts`, `app/api/vault/[projectId]/licensing/route.ts`, `lib/deals/catalog-query.ts`, `lib/deals/catalog.ts`, `lib/deals/schema.ts` — **seven**, plus a test. |
| **B4 — the quality verdict records no audio artifact** | **CONFIRMED** | `quality/route.ts:100-101` writes `quality_reviewed_by` and `quality_reviewed_at` and nothing identifying the file. The verdict is a judgement on a recording with no record of which recording. |
| **HIGH — staff notes fall back to a sibling** | **CONFIRMED** | `catalog-query.ts:539`: `repListing?.staff_notes ?? projectListings.find(l => l.staff_notes != null)?.staff_notes ?? null` — a note written about song A is displayed for song B. |
| **HIGH — the admin deals page bypasses the API route** | **CONFIRMED** | `app/(admin)/admin/deals/page.tsx:29,46` queries `license_requests` and `vault_projects` server-side. Changing `app/api/admin/deals/route.ts` does not touch this page. |
| **HIGH — Selects is not disabled** | **CONFIRMED** | `app/api/admin/selects/[id]/send/route.ts` is implemented and callable; its two guards are the stage machine and own-book scope. **H-2 is a fence against my editing those files, not a feature flag.** My plan's "Selects stays off regardless" was reasoning about a code-ownership boundary as though it were a runtime control. |
| **HIGH — no jsdom, so interactive withholding is not automatable** | **CONFIRMED** | `jest.config.js:49`: `testEnvironment: 'node'`. Matches the standing house constraint. |
| **HIGH — the row mapper carries false song fields** | **CONFIRMED** | `catalog-sample.ts:53-71`: `id: c.id` and `title: c.title` are the **project's**; `genres: c.genre ?? ''` is `vault_projects.genre`; `versions: Math.max(1, c.tracks.length)` counts **album siblings as versions of one song**; `tracks:` carries the sibling array. **This is the function I kept when I deleted `SAMPLE_CATALOG_ROWS` in PR #187 — it is live.** |
| **HIGH — Load More has no handler** | **CONFIRMED** | `CatalogBrowserLight.tsx:718`: `<button className="loadmore" type="button">Load more tracks</button>` — no `onClick`. |

**The one claim Codex explicitly declined to verify, and my evidence for it:** that PR #187 is live.
Codex noted the fixture removal is present in the checked-out code (`app/sync/catalog/page.tsx:57-84`)
but that production was outside a read-only plan review. I verified production directly after the
merge: `/sync`, `/sync/catalog` and `/help` all 200, **0** invented artist names in the served HTML,
**4** occurrences of the new illustration copy. That claim stands on a live check, not on the branch.

## The finding that matters most

`license_request_tracks`' comment is the clearest artifact of the defect anywhere in the repo:

> *"Join table for multi-track requests within one project (RESEARCH Assumption A5: one request
> equals one project, many tracks)."*

Owner D-12 is the direct refutation — *"these deals are done a song at a time"* — and D-13 removes
the project from the question entirely. The assumption was written down, built on, and never
revisited. **My revision 2 enforced the project/song pair on three tables and left the one table
where the pair decides what gets licensed.** The canonical contract at the top of my own plan says
`track_id` is authoritative for every request; Task 4 then did not give `license_requests` a
`track_id`.

Required: `track_id NOT NULL` directly on `license_requests`, composite FK
`license_requests(vault_project_id, track_id) → tracks(project_id, id)`, `license_request_tracks`
retired for the one-song model. Grouping, if ever wanted, becomes a parent over several
independently valid per-song requests — never a project.

## What I got wrong, as a pattern

Revision 1's error was **ordering**. Revision 2's error is **enumeration**: I wrote "The full list"
over a list that was missing the main catalogue request path, and "Every table carrying BOTH a
project and a track id" over a set that excluded the request. Both are the same failure the standing
memory already describes — I grep one naming pattern, find the tables that literally carry two id
columns, and miss the case where the two ids are split across two tables. The request was invisible
to the shape of my search.

Three of the eight false claims are absence or completeness claims: "The full list", "No path reaches
a request with only a project", "Selects stays off regardless". That is the third session in a row
where my wrong statements were claims about what does not exist.

## The eight false claims, as Codex listed them

1. `:128` "The full list" — the withholding holes below remain.
2. `:215-219` withholding the shortlist Request link may suffice as the feature-disable — the incompatible writer is the still-callable `POST /api/buyer/shortlists`.
3. `:20`, `:194-206` "every table carrying BOTH a project and a track id" makes mismatches impossible — the request splits those ids across two tables with no constraint between them.
4. `:187` "No path reaches a request with only a project; two songs are refused server-side" — unachievable with Task 3's file list; the modal and both writers remain multi-song.
5. `:244-247` "Every filter narrows to songs" and the row describes its own song — unachievable while genre is project-level and the mapper uses project title and sibling count.
6. `:19` "Tasks may be developed in order" — only partly; Tasks 6 and 7 cannot get schema-backed verification, and the old/new deployment shapes are mutually incompatible.
7. `:375` "Selects stays off regardless" — H-2 is not a feature flag; the send route is active.
8. `:387-391` Tasks 5-8 "revert cleanly" — operationally misleading once the contract migration drops project terms.

---

**Codex's reply, verbatim, below.**

---

# FUNŪN PHASE 50.5 REVISION 2 REVIEW

**VERDICT: DO NOT EXECUTE**

Revision 2 is substantially better, but four structural decisions must be resolved in the plan before implementation. The strongest remaining project/song conflation is the license request itself.

Reviewed plan commit: `2c5acf7b`
Current plan SHA-256: `906ce0c93137a9a683a8166d5efaa4728de809e115ec1528299a0997043df613`

## Findings by severity

### BLOCKER 1 — The license request is the sixth project/song conflation

The canonical contract says `track_id` is authoritative for every request (`50.5-01-PLAN.md:29`), but Task 4 adds song identity only to `sync_listings`, `buyer_shortlists`, and `track_license_terms` (`50.5-01-PLAN.md:203-213`).

`license_requests` remains keyed by `vault_project_id`, while its song lives separately in `license_request_tracks`:

- `supabase/migrations/081_license_requests_deals.sql:71-78`
- `supabase/migrations/081_license_requests_deals.sql:122-130`

There is no database constraint proving that the joined track belongs to the request's project, and nothing at the database layer guarantees exactly one track. The current two-write flow can also leave a project-only request if the compensating delete fails:

- `app/api/buyer/requests/route.ts:123-155`
- `app/api/admin/deals/route.ts:225-255`

**Required fix:** put `track_id NOT NULL` directly on `license_requests`, add the composite FK:

`license_requests(vault_project_id, track_id) → tracks(project_id, id)`

Retire `license_request_tracks` for this one-song model. When multi-song grouping is added later, introduce a grouping parent containing multiple independently valid per-song requests.

Every request reader, response, notification, deal queue, metric, execution gate, and contract link must use this direct song identity.

### BLOCKER 2 — Withholding misses the live catalogue request path

Task 2's table omits the main catalogue License modal, and Task 3 names only the shortlist/new-request path:

- `50.5-01-PLAN.md:128-142`
- `50.5-01-PLAN.md:166-181`

The live catalogue modal still presents every exposed sibling as a checkbox and submits multiple tracks:

- `components/buyer/CatalogBrowserLight.tsx:750-775`
- `lib/deals/request-payload.ts:67-82`

Both server writers accept one or more tracks, not exactly one:

- `app/api/buyer/requests/route.ts:24-28`
- `app/api/admin/deals/route.ts:127-133`

**Required fix:** add the catalogue License CTA/modal to Task 2's withholding inventory. Add `CatalogBrowserLight.tsx`, `request-payload.ts`, both request writers, and their tests to Task 3. Require exactly one track at both server boundaries and persist that track directly on the request.

### BLOCKER 3 — The rollout decision cannot remain open

Task 4 acknowledges the outage but leaves the executor to decide whether withholding the shortlist Request link is enough (`50.5-01-PLAN.md:215-219`). It is not enough.

The incompatible writer is `POST /api/buyer/shortlists`, not the Request link:

- `app/api/buyer/shortlists/route.ts:62-84`

Dropping `project_license_terms` also breaks the currently deployed request writers and artist Rights page:

- `app/api/buyer/requests/route.ts:99-120`
- `app/api/admin/deals/route.ts:206-223`
- `app/(artist)/vault/[projectId]/rights/page.tsx:159-169`

This is incompatible in both directions:

- Deploy new code first: `track_license_terms` does not exist.
- Apply 243 first: the old app still writes shortlists without `track_id` and reads the dropped terms table.

**Required fix:** choose expand/contract in the plan before execution.

1. Deploy withholding that disables the actual shortlist/request/terms write routes, not merely links.
2. Apply an expand migration adding the song columns/table while retaining old structures.
3. Deploy song-safe code.
4. Apply a contract migration making fields `NOT NULL` and retiring old tables/constraints.

A documented full maintenance window is technically possible, but expand/contract is the safer choice.

### BLOCKER 4 — Audio-quality binding is ordered after the migration that may need it

Task 4 writes migration 243 before Task 7 decides whether quality binding needs a column:

- `50.5-01-PLAN.md:190-237`
- `50.5-01-PLAN.md:303-323`

The existing quality route records only a boolean, reviewer, and timestamp; it never records which audio artifact was reviewed:

- `app/api/sync-library/admin/[listingId]/quality/route.ts:81-109`

Audio replacement occurs through at least two write paths not listed in Task 7:

- `app/api/vault/[projectId]/tracks/[trackId]/audio/route.ts:86-104`
- `app/api/vault/[projectId]/tracks/[trackId]/audio/complete/route.ts:35-75`

**Required fix:** decide the persistence design before Task 4. A practical design is to store the reviewed `audio_file_url` storage path on the listing when quality is approved, require it to equal the track's current path at admission/exposure, and invalidate the verdict when the path changes. Include both audio replacement routes, the quality route, the admit route, migration SQL, and race tests.

### HIGH — Task 2's withholding inventory still has holes

Additional project-shaped or sibling-shaped answers not expressly covered include:

1. **Shortlist availability and clearance:** any exposed sibling makes the saved project available, and the first exposed sibling supplies the clearance answer.
   - `lib/deals/shortlists.ts:163-227`
   - `components/buyer/ShortlistPanel.tsx:80-99`

2. **Admin deal detail:** shows both a project-derived readiness percentage and the persisted pre-clearance verdict.
   - `components/admin/DealDetailPanel.tsx:126-164`
   - `app/(admin)/admin/deals/[id]/page.tsx:34-68`

3. **Server-rendered admin queue:** queries projects directly and does not consume `app/api/admin/deals/route.ts`, so changing the API route does not fix the page.
   - `app/(admin)/admin/deals/page.tsx:41-73`

4. **Staff catalogue notes:** if the reviewed song has no note, the row falls back to a sibling's note.
   - `lib/deals/catalog-query.ts:533-539`

5. **Artist Deals copy and action:** still instructs artists to edit project-level terms and links each request to the project Rights page.
   - `app/(artist)/deals/page.tsx:104-113`
   - `components/deals/ArtistDealsList.tsx:116-122`

6. **Buyer request/API identity:** list rows remain titled only by project, and the buyer API returns a project-keyed request without direct song identity.
   - `components/buyer/OrgRequestDashboard.tsx:99-108`
   - `app/api/buyer/requests/[id]/route.ts:4-39`

7. **Selects:** H-2 is a collision fence, not a current feature-disable. The send route remains implemented and callable.
   - `app/api/admin/selects/[id]/send/route.ts:18-86`

Task 2 needs an explicit route/renderer manifest containing these files and the catalogue License modal.

### HIGH — The catalogue row contract remains underspecified

Task 5 lists only `catalog.ts`, `catalog-query.ts`, and tests (`50.5-01-PLAN.md:240-270`), but achieving a real song cursor requires changes to:

- `app/api/buyer/catalog/route.ts:34-50`, which accepts page numbers.
- `lib/deals/catalog-sample.ts:52-71`, which maps the project id/title and project track count.
- `components/buyer/CatalogBrowserLight.tsx:55-76`, whose row still carries a project and a track array.
- `components/buyer/CatalogBrowserLight.tsx:718`, whose Load More button has no handler.

The current mapper also carries three remaining false song fields:

- `title` comes from the project.
- `genres` comes from `vault_projects.genre`.
- `versions` is the number of project tracks, incorrectly treating album siblings as versions.

Evidence: `lib/deals/catalog-sample.ts:52-71`.

**Required song row shape:**

- `id`/`trackId` = exact track id
- `projectId` = grouping context only
- `title` = track title
- `projectTitle` = separate grouping label
- no sibling `tracks[]`
- exact-track duration/descriptors/clearance
- genre must either become track-level or be withheld/labeled explicitly as release genre
- versions must be modeled explicitly or withheld

### HIGH — Song-level terms have no complete ownership or authoring path

Task 4 creates `track_license_terms` and drops the project table, but does not specify:

- RLS policies and column grants
- owner lookup through the track/project relationship
- artist GET/PATCH routes
- a song selector/editor
- how existing types are renamed
- whether commercial terms remain disabled until counsel answers applicability

Task 6's file list omits the current artist terms surfaces (`50.5-01-PLAN.md:273-300`).

**Required fix:** either build the complete song-level artist terms flow or explicitly keep usage-cleared filtering and automatic matching withheld. `terms-match.ts` must default to no match and accept an exact `trackId`. A broader document may apply only through an explicit association proving that it covers that track—never through `vault_project_id`.

### HIGH — Task 2's automated test promise is not currently achievable as written

Jest uses the Node environment:

- `jest.config.js:47-50`

There is no jsdom or browser test dependency. Route response tests and pure decision tests are feasible, but interactive client behavior—opening a modal, clicking filters, or confirming disabled controls—cannot be observed with the current test stack.

A source scan can enforce an inventory or caller lock, but it is not rendered-behavior proof. The proposed scratch-renderer negative control also cannot guarantee discovery of an arbitrary new renderer.

**Required test split:**

1. Node route tests for every guarded API response.
2. Pure selector/view-model tests for each withheld state.
3. A source-level caller-lock test preventing direct project-readiness/terms imports outside approved modules.
4. Owner browser UAT for interactive client behavior, unless jsdom/React Testing Library or a browser runner is deliberately added.
5. Use `--runTestsByPath` with exact quoted paths for bracketed route tests.

### MEDIUM — Task 6's `terms-match.ts` rule is not sufficiently decided

Calling the function "replaceable" does not define its safe default (`50.5-01-PLAN.md:287-292`). Counsel is explicitly said to gate broader applicability (`50.5-01-PLAN.md:423-425`).

Before counsel answers, the only executable rule is:

- exact `track_license_terms.track_id` match: eligible for evaluation
- explicit broader-instrument-to-track association: eligible for evaluation
- shared project only: no match
- missing or ambiguous evidence: no match

Automatic matching must stay withheld until that rule is encoded and tested.

## Direct answers

### A. Is there a sixth conflation?

Yes. The request itself is still project-keyed, with song identity in an unconstrained child table. That is the most important sixth instance.

There are also residual catalogue conflations: project title/genre and project track count are still presented as song fields, and staff notes can fall back from a sibling.

### B. Does withholding still have holes?

Yes. The most important omissions are the catalogue License modal, shortlist availability, admin deal detail, the directly querying admin page, sibling staff-note fallback, artist Deals terms links/copy, request list/API identity, and the active Selects send boundary.

### C. Is Task 2's strategy falsifiable?

Partly. API and pure behavior are testable under Node. Interactive client state is not testable with the current environment. Those checks require browser UAT or adding a DOM/browser test stack. The plan must not claim every renderer is behaviorally automated today.

### D. Can Tasks 5–8 be built before migration 243?

TypeScript can be written because the Supabase clients are not schema-typed (`lib/supabase/server.ts:39-43`), but code referencing `track_license_terms` cannot be integration-tested or safely deployed before the schema exists.

Task 5's pure row/cursor logic and much of Task 8 can be developed before migration. Task 6's terms integration and Task 7's quality binding require the expanded schema. The production rollout therefore needs expand/contract or a declared maintenance window.

### E. What must change before execution?

1. Put `track_id` directly on `license_requests` with a composite project/track FK.
2. Add the catalogue modal and both request writers to withholding and exact-one enforcement.
3. Decide and document expand/contract rollout.
4. Decide audio-quality artifact persistence before migration 243.
5. Expand Task 2's surface inventory.
6. Specify the exact catalogue song-row contract and include route/mapper/UI files.
7. Specify RLS, grants, ownership, and authoring for `track_license_terms`.
8. Split automated route/pure tests from browser-only interaction verification.

## False claims in revision 2

1. **"The full list"** at `50.5-01-PLAN.md:128` is false. The withholding holes listed above remain.

2. **Task 2's shortlist Request-link withholding may be a sufficient feature-disable** at `50.5-01-PLAN.md:215-219` is false. The incompatible writer is the still-callable shortlist POST route.

3. **"Every table carrying BOTH a project and a track id" makes mismatches impossible** at `50.5-01-PLAN.md:20` and `:194-206` is incomplete. The request stores those identities across two tables, where no database constraint enforces their relationship.

4. **"No path reaches a request with only a project; two songs are refused server-side"** at `50.5-01-PLAN.md:187` cannot be achieved by Task 3's listed files. The live catalogue modal and both request writers remain multi-song.

5. **"Every filter narrows to songs" and the row describes its own song** at `50.5-01-PLAN.md:244-247` cannot be achieved with the stated file set while genre remains project-level and the mapper still uses project title and sibling count.

6. **"Tasks may be developed in order"** at `50.5-01-PLAN.md:19` is only partially true. Code may compile, but Tasks 6 and 7 cannot receive meaningful schema-backed verification, and the proposed old/new deployment shapes are mutually incompatible.

7. **"Selects stays off regardless"** at `50.5-01-PLAN.md:375` is not true of the current codebase. H-2 is not a feature flag; the Selects send route is active. Task 2 must add a concrete server-side guard.

8. **Tasks 5–8 "revert cleanly"** at `50.5-01-PLAN.md:387-391` is operationally misleading. After the contract migration drops project terms or changes required columns, reverting only the new application code restores code that queries an incompatible schema.

The production-fixture removal claim is supported by the checked-out code (`app/sync/catalog/page.tsx:57-84`). The separate assertion that PR #187 is live was not independently production-verified in this read-only plan review.
