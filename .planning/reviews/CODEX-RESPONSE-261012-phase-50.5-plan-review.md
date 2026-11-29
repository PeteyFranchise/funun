# Codex response — Phase 50.5 plan review: DO NOT EXECUTE

**Received:** 2026-10-12 · **Prompt:** `CODEX-PROMPT-261012-phase-50.5-plan-review.md`

> **"DO NOT EXECUTE — the plan is unchanged and still permits project/song mismatches in saved
> intent, requests, clearance badges, licensing terms, and staff reporting."**

10 findings (4 BLOCKER, 5 HIGH, 1 MEDIUM), 11 items of missing work, 8 false claims of mine, and
**the fifth instance found inside the plan written to end that class of error.**

## THE FIFTH INSTANCE IS MINE, IN THIS PLAN — verified

`50.5-01-PLAN.md` Task 3 item 1 says keep `vault_project_id` on `buyer_shortlists` "as denormalised
grouping context", and item 3 applies the `(project, track)` pair constraint to **`sync_listings`
only**. Confirmed by reading lines 218-236.

So shortlists would carry **two independently constrained foreign keys** — a shortlist could hold
Project A with a song that belongs to Project B, and that song would then inherit Project A's title,
ownership and request context. **That is the identical defect, reproduced inside its own fix.** Five
instances now: the original visibility gate, S5b revision 1's clearance, my scope table, my
three-fact set, and this.

Codex's fix: derive the project through `tracks.project_id`, or enforce
`buyer_shortlists(vault_project_id, track_id) → tracks(project_id, id)`.

## Everything I verified in source

| claim | my check | result |
|---|---|---|
| my plan leaves shortlists with two independent FKs | `50.5-01-PLAN.md:218-236` | **CONFIRMED — the fifth instance, mine** |
| **production substitutes FABRICATED rows when the catalogue is empty** | `app/sync/catalog/page.tsx:60` and `:81` — `rows.length > 0 ? rows : SAMPLE_CATALOG_ROWS`; **3 references on `main`** | **CONFIRMED AND LIVE.** The preflight proved zero live rows, so the public catalogue is showing invented songs to real visitors right now. `lib/deals/catalog-sample.ts:59-67` says the ids are SYNTHETIC, a licence submit 404s, and "a row here is a row a real buyer sees." |
| the shortlist Request link passes only the project | `components/buyer/ShortlistPanel.tsx:95` — `?project=${entry.vaultProjectId}` | **CONFIRMED.** A song shortlist opens a project-wide request. |
| migration 243's `NOT NULL` breaks the deployed writer | `app/api/buyer/shortlists/route.ts:79-84` upserts `{org_id, vault_project_id, created_by}` with `onConflict: 'org_id,vault_project_id'` — no `track_id` | **CONFIRMED.** Applying Task 3 before Task 4 is an outage window, not an additive change. |

## The four BLOCKERs

1. **Shortlist project/song integrity is not enforced** — the fifth instance above.
2. **Exact-song badges depend on unfinished S5b work.** Clearance still consumes project-wide Stage 3
   and readiness (`lib/deals/catalog-query.ts:356-435`), staff `rightsDetail` is project-wide
   (`:567-569`), and Funūn authority is absent entirely. Require S5b's corrected six-fact core before
   enabling badges, **or withhold all clearance claims.**
3. **An exact shortlist still opens a multi-song request.** `ShortlistPanel.tsx:93-99` →
   `RequestComposer.tsx:42,106-118` exposes every project track and permits multiple selections.
4. **Song terms have no artist write/read path.** `app/api/vault/[projectId]/licensing/route.ts:139-211`
   and `app/(artist)/vault/[projectId]/rights/page.tsx:159-169` are project-keyed. **Retire
   `project_license_terms` now while it is empty** and build a track-scoped, ownership-checked
   surface — keeping an inheritable table without an explicit adoption relation invites the defect
   back.

## The logical cycle in my own plan (Q8)

50.5 requires exact badges → exact badges require S5b's corrected clearance core → yet 50.5 declares
it **blocks** S5b consumer work. Codex: *"The dependency relationship is not enforceable as written.
`blocks:` is novel here, while downstream plans still declare only their old `depends_on` values."*

Its resolution: S5b's clearance **core** runs in parallel; only its **consumers** wait on 50.5. And
S5d's one-song enforcement must not be blocked wholesale, because part of it is needed to close
50.5's alternate request path (BLOCKER 3).

## Eight false claims of mine

- *"This phase makes the mismatch impossible"* — false; five paths remain.
- *"The migration is purely additive"* — **false.** It replaces a uniqueness constraint, may retire a
  table, and adds a `NOT NULL` the deployed writer does not populate.
- *"Composite FK via a generated column"* — unnecessary; a direct composite FK suffices, with a unique
  key on `tracks(project_id, id)`.
- *"Tasks 1-2 ship before Task 3"* — they may be *developed* first but must not **deploy**
  independently.
- *"It depends on nothing"* — false once badges are enabled.
- *"Counsel does not gate this phase"* — too broad; counsel gates any rule claiming broader project
  paperwork applies to a song, which is exactly `terms-match.ts`.
- *"No component test can observe interaction state"* — too absolute; extracted state transitions,
  payload construction and route behaviour remain unit-testable even without jsdom.
- *"Admission is already song-keyed"* — incomplete, same reason as before.

## Three more live defects I had not found

- **Playback is simulated.** `CatalogBrowserLight.play()` at `:414-417` only changes UI state; the row
  carries no playable URL. Bind a real preview endpoint to `track_id` or disable playback.
- **The staff Deals queue shows project readiness beside a song deal.**
  `app/(admin)/admin/deals/page.tsx:46-73`, `app/api/admin/deals/route.ts:79-106`,
  `components/admin/DealsQueue.tsx:166-170` render `vault_readiness_score` as "X% ready".
- **Pagination.** Project paging cannot produce stable song-sized pages, and TypeScript filtering
  after `.range()` can return short or empty pages while matches exist later. Codex's answer: **lock
  song-first cursor pagination into the plan**, and require equivalence tests against `trackExposure`
  so a view or RPC cannot become a second exposure authority.

## Withholding list — mine was less than half

Codex adds: buyer AND staff clearance badges; staff `rightsDetail` and project readiness percentages;
`/sync/requests/new`; shortlist Request links; project-level licensing-term editing and matching;
**the production sample fixtures**; simulated playback. And the warning that *"a flag cannot close a
hard-coded path the test never inventories"* — behavioural flag tests only count if they exercise
every real route and renderer.

## Exposure responsibilities (Q6)

Renaming is necessary but only makes the helper honest. The split should be: `trackExposure` =
admitted listing plus a bound audio path; the storage/preview layer = the object exists and streams;
**staff admission = the exact recording is final and passes quality review** — and that verdict should
be bound to an audio artifact, version or fingerprint, so **replacing the audio invalidates the
review.**

---

## Full report, verbatim

# FUNŪN PHASE 50.5 PLAN REVIEW

## 1. VERDICT

**DO NOT EXECUTE** — the plan is unchanged and still permits project/song mismatches in saved intent, requests, clearance badges, licensing terms, and staff reporting.

## 2. THE FIFTH INSTANCE

The proposed `buyer_shortlists` schema recreates the same defect.

`50.5-01-PLAN.md:221-224` retains `vault_project_id` while adding an independently constrained `track_id`. The pair constraint at `:230-233` applies only to `sync_listings`.

A shortlist could therefore contain Project A with Song B from Project B. Song B would then inherit Project A's title, ownership, and request context.

Either derive the project through `tracks.project_id`, or enforce:

`buyer_shortlists(vault_project_id, track_id) → tracks(project_id, id)`

A second uncovered instance exists in the staff Deals queue: `app/(admin)/admin/deals/page.tsx:46-73`, `app/api/admin/deals/route.ts:79-106`, and `components/admin/DealsQueue.tsx:166-170` display the project readiness percentage beside an exact-song request.

## 3. FINDINGS

1. **BLOCKER — Task 3: shortlist project/song integrity is not enforced**

   Retaining two independent foreign keys allows a cross-project shortlist. Apply the composite relationship to shortlists too, or remove the redundant project column. Add must-fail and must-succeed probes.

2. **BLOCKER — Tasks 1–2: exact-song badges depend on unfinished S5b work**

   Current clearance still consumes project-wide Stage 3 and readiness data at `lib/deals/catalog-query.ts:356-435`; staff `rightsDetail` is project-wide at `:567-569`. Funūn authority is also absent. Require S5b's corrected six-fact clearance core before enabling badges, or withhold all clearance claims.

3. **BLOCKER — Task 4: an exact shortlist still opens a project/multi-song request**

   `ShortlistPanel.tsx:93-99` passes only `?project=...`. `RequestComposer.tsx:42,106-118` then exposes every project track and permits multiple selections. Carry `track_id` into the request page and structurally enforce D-12 before enabling this path.

4. **BLOCKER — Tasks 3–4: song terms have no artist write/read path**

   The existing licensing API and artist rights page remain project-keyed:

   - `app/api/vault/[projectId]/licensing/route.ts:139-211`
   - `app/(artist)/vault/[projectId]/rights/page.tsx:159-169`

   Retire `project_license_terms` while it is empty and provide a track-scoped ownership-checked surface. If defaults are later needed, use an explicit template plus per-song adoption.

5. **HIGH — Tasks 3–4: rollout breaks the deployed shortlist writer**

   Migration 243 adds `track_id NOT NULL`, but the current route inserts no track ID at `app/api/buyer/shortlists/route.ts:79-84`. Applying Task 3 before Task 4 creates an outage window. Specify expand/contract deployment or disable writes across the migration/application transition.

6. **HIGH — Task 1: pagination architecture remains undecided**

   Project paging cannot produce stable song-sized pages. TypeScript filtering after `.range()` can also return short or empty pages while matches exist later. Lock song-first cursor pagination into the plan before execution.

7. **HIGH — Tasks 1–2: production still substitutes fixtures for an empty catalogue**

   `app/sync/catalog/page.tsx:57-61,71-82` renders `SAMPLE_CATALOG_ROWS` when no live rows exist. `lib/deals/catalog-sample.ts:59-67` confirms their IDs are synthetic and licensing fails. Replace this with an honest empty state.

8. **HIGH — Task 2: playback is simulated, not exact-track audio**

   `CatalogBrowserLight.play()` at `:414-417` only changes UI state; the row carries no playable URL. Bind a secure preview endpoint to `track_id`, or disable playback.

9. **HIGH — Missing: staff Deals queue reports project readiness as song readiness**

   The queue renders `vault_readiness_score` as "X% ready" for an exact-song deal. Replace it with exact-track clearance/readiness or remove the claim.

10. **MEDIUM — Task 3: the constraint choice is unnecessarily unresolved**

    Use a declarative composite FK. No generated column is required. Add a unique key on `tracks(project_id, id)` and reference it from the tables retaining both project and track identifiers.

## 4. ANSWERS

### Q-A

Findings 6 and 7 belong primarily in S5b because they are clearance/reporting defects. That allocation must be explicit: S5b must cover the staff worklist, admit audit, catalogue staff layer, and project-wide Stage 3 output. Phase 50.5 must withhold those claims until S5b finishes.

### Q-B

Funūn authority belongs in S5b's clearance model, not in buyer-unit identity. However, 50.5 cannot enable "Rights ready" before that fact exists. The buyer-unit phase supplies the exact song destination; S5b supplies the answer.

### Q1

No. Remaining mismatch paths include:

- an unvalidated shortlist project/track pair;
- project-derived clearance on separate song rows;
- a song shortlist entering a project/multi-song request;
- project terms without persisted song applicability;
- project readiness shown beside exact-song staff deals.

### Q2

Page exposed songs directly.

Prefer a deterministic cursor over admitted song candidates. Continue scanning until the requested number of exposed, visible, unblocked, filter-matching songs is collected. Return a cursor rather than treating project offsets as stable song pages.

Project paging produces variable page sizes and false exhaustion. A database view/RPC can work, but it must not silently create a second exposure authority; require equivalence tests against `trackExposure()` and `resolveListingStatus()`.

### Q3

Use a direct composite FK—no generated column. Apply it to both `sync_listings` and `buyer_shortlists` if both retain project and track IDs.

Retire `project_license_terms` now. Keeping an inheritable project table without an explicit adoption relation invites the same defect back.

One migration is acceptable only with a documented write freeze or feature-disable rollout. Otherwise use expand/contract migrations. Rollout compatibility, not subject grouping, should determine the split.

### Q4

The withholding list must also cover:

- buyer and staff clearance badges;
- staff `rightsDetail` and project readiness percentages;
- `/sync/requests/new`;
- shortlist Request links;
- project-level licensing-term editing/matching;
- production sample fixtures;
- simulated playback;
- Selects, as already listed.

Behavioral flag tests are useful only if they exercise every real route and renderer. A flag cannot close a hard-coded path the test never inventories.

### Q5

Tasks 1–2 may be developed before Task 3 on the isolated branch, but must not deploy independently.

Correct order:

1. Update downstream plans and migration numbers.
2. Disable every unsafe consumer.
3. Complete S5b's clearance core in parallel.
4. Prepare migration-safe schema changes.
5. Implement exact-song catalogue, shortlist, terms, requests, and metrics.
6. Apply the migration under the write gate.
7. Deploy and verify.
8. Re-enable only proven song-safe features.

Task 8 cannot remain last when it must free migration 243 before Task 3 writes it.

### Q6

Renaming is necessary but only makes the helper honest.

Responsibilities should be:

- `trackExposure`: admitted listing plus a bound audio path.
- Storage/preview layer: the object exists and can be streamed.
- Staff admission: the exact recording is final and passes quality review.

The staff verdict should be bound to an audio artifact/version or fingerprint. Replacing that audio must invalidate or renew the review.

### Q7

Missing work includes:

- shortlist project/track integrity;
- artist song-terms API and UI;
- exact shortlist-to-request navigation;
- staff worklist/admit-audit correction;
- exact-song Deals queue reporting;
- production fixture removal;
- real preview playback;
- cursor pagination and working Load More;
- schema/application rollout choreography;
- binding quality approval to an exact audio artifact.

### Q8

The dependency relationship is not enforceable as written. `blocks:` is novel here, while downstream plans still declare only their old `depends_on` values.

There is also a logical cycle: 50.5 requires exact badges, exact badges require S5b's core, yet 50.5 says it blocks S5b consumer work.

May proceed in parallel:

- S5b clearance core and tests;
- plan 50-02's resolver;
- counsel;
- H-2;
- S5c copy/design;
- S5d preflight and one-song boundary design.

Must wait for 50.5:

- catalogue/shortlist/terms consumers;
- S5c implementation;
- Selects integration;
- commercial execution consumers.

S5d's one-song enforcement should not be blocked wholesale because part of it is necessary to close 50.5's alternate request path.

## 5. MISSING WORK

1. Composite shortlist project/track integrity.
2. Song-level licensing-term ownership, RLS/grants, API, and UI.
3. Exact-song shortlist-to-request navigation.
4. Exact-song staff worklist and admit audit.
5. Exact-song Deals queue identity/readiness.
6. Production fixture removal.
7. Real preview playback or explicit withholding.
8. Stable cursor pagination and functional Load More.
9. Safe schema/application deployment ordering.
10. Audio-version-bound staff quality approval.
11. Explicit downstream dependency updates.

## 6. FALSE CLAIMS

- **"This phase makes the mismatch impossible."**
  False. Shortlists, requests, clearance, terms, and staff reporting retain mismatch paths.

- **"The migration is purely additive."**
  False. It replaces uniqueness, may retire a table, and adds a breaking NOT NULL requirement.

- **"Composite FK via a generated column."**
  Incorrect. A direct composite FK is sufficient.

- **"Tasks 1–2 ship before Task 3."**
  The plan orders their implementation first but does not authorize an intermediate deployment. Such a deployment would be unsafe.

- **"It depends on nothing."**
  False if exact badges are enabled. Those depend on S5b's corrected clearance authority.

- **"Counsel does not gate this phase."**
  Too broad. Counsel does not gate song identity, but does gate any rule claiming that broader project paperwork applies to a song.

- **"No component test can observe interaction state because there is no jsdom."**
  Too absolute. Rendering needs browser UAT, but extracted state transitions, payload creation, and route behavior remain unit-testable.

- **"Admission is already song-keyed."**
  Incomplete. It contains a track ID, but the project and track foreign keys are currently independent.
