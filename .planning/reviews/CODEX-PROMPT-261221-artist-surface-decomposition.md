# Codex prompt — decomposing the remaining 1,091-usage artist surface

Date: 2026-12-21
Status: prompt archived at send time; response appended below when it arrives.

---

## Prompt (verbatim as sent)

````
# Funūn — how do I decompose 1,091 legacy usages across 43 artist routes?

Next.js 15 / React 18 / TypeScript 5.5 / Tailwind 3.4. You have ruled on this programme
before: the 42.2 scope, the D-7 warm steps, the money mapping, the shared-component accent
conflict, the 42.3 scope and discuss, and most recently the 42.3 retirement ledger
(`ledger-amended`, five amendments, two of which corrected rows that were wrong).

Phase 42.3 is build-complete and parked in a draft PR. The owner now wants the remaining build
work finished. I measured it. It is roughly nine times the size of 42.3, and I do not think my
instinct about how to cut it is better than your ruling.

Answer in ONE fenced code block so I can copy it in one action.

## Where the programme stands

- **42.1** — token-contract reconciliation and d9 wiring. On `main`.
- **42.2** — artist palette scoping and the Writer's Room content surface. On `main`.
  Established the mechanism: `.fnart-legacy` on `app/(artist)/layout.tsx`, `.fnart-canon` on
  each marked content root, and the surface-closure gate proving
  `reachable_modules(surface) ∩ legacy_palette_consumers = ∅`, rooted at the **marked JSX
  element**, never the route module, so `Topbar` falls outside structurally.
- **42.3** — the rights and identity cluster. Five routes, six boundaries, 116 usages across
  14 files, seven plans. Draft PR #255, all checks green, **not merged**: its only remaining
  gate is the owner's authenticated visual review. The D-14 compatibility seam is retired in
  full, replaced by an eight-conjunct positive certificate with a repository-wide deletion
  gate behind it.

## The measurement

Computed with the repository's own canonical walk (`transitiveClosure`), vocabulary
(`LEGACY_VOCABULARY`, eleven keys) and comment handler
(`blankCommentsPreservingPositions` — never `stripComments`, which deletes block-comment
newlines and shifts every later coordinate). Predicate is **module closure from the route
module, not boundary closure**, because unported routes carry no marker, so there is no
boundary to root at. I state that explicitly because the two predicates differ and 42.3's own
report had to label four numbers by predicate to stay honest.

**Provenance note, because it bears on how much you should trust the figures.** My first run
printed "1 file" for every route and I nearly reported it. `transitiveClosure` takes ABSOLUTE
roots and returns absolute paths for discovered modules; I passed a relative root, so a
repo-relative tracked-file lookup matched only each route's own page file. Corrected, then
cross-checked against an independently measured figure in 42.3's closure report
(`AttachSheetPanel.tsx`, 26 usages) — the two agree.

| | |
|---|---|
| Unported artist routes | **43 of 49** |
| Distinct files carrying legacy usages, reachable from an unported route | **91** |
| Total legacy usages in that file set | **1,091** |
| Unported routes already at ZERO usages | **10** |

### The weight is concentrated — 15 files carry over half the total

```
102  components/contracts/ContractLocker.tsx
 93  components/catalogue/ProducerInbox.tsx
 48  components/vault/ToolSidePanel.tsx
 39  components/vault/PlaybackView.tsx
 37  components/coach/RightsCoach.tsx
 36  components/benchmarks/BenchmarkView.tsx
 33  app/(artist)/earnings/page.tsx
 28  app/(artist)/vault/[projectId]/readiness/page.tsx
 26  components/ideas/IdeasInbox.tsx
 26  components/split-sheets/AttachSheetPanel.tsx
 25  components/vault/ExportPackPanel.tsx
 21  app/(artist)/launchpad/page.tsx
 21  components/settings/RightsSetupCompanion.tsx
 21  components/onboarding/SubmitSongSummary.tsx
 20  components/launchpad/CampaignCalendar.tsx
```

Every one of those fifteen is reached by exactly ONE unported route.

### Per-route, heaviest first (route · modules reached · files with usages · usages)

```
contracts                                 27   5  140
vault/producer-inbox                      14   3  103
launchpad/[projectId]                     24  12   88
vault/[projectId]/play                    20   5   87
vault                                     29   9   82
messages                                  22  10   74
vault/new/song                             7   4   56
earnings                                   4   3   55
vault/[projectId]/documents               25   1   48
vault/[projectId]/readiness               18   4   46
coach                                     17   3   43
benchmarks                                 9   2   41
antenna                                   14   4   35
curators                                  10   3   32
ideas                                     12   2   28
split-sheets/[id]/attach                   6   2   27
launchpad                                  4   2   26
settings                                  16   3   26
dashboard                                 22   4   25
settings/profile                          16   3   22
settings/master-claims                     5   1   20
green-room                                25   6   16
settings/rights-proposals                  4   1   16
vault/[projectId]                         28   3   11
vault/[projectId]/pitch                   16   3   10
settings/permissions                      20   1    9
tools/pitchplug                           16   2    9
opportunities/new                          5   1    6
sync-library                               9   2    5
antenna/[opportunityId]                   11   1    4
ideas/join/[token]                         3   2    4
opportunities                              9   1    2
opportunities/[opportunityId]             11   1    2
```

Zero-usage (marker-and-proof only, no colour decisions): `deals`, `network`,
`settings/payouts`, `split-sheets`, `sync-library/agreement`,
`vault/[projectId]/metadata/{cwr,onesheet,registrations}`, `vault/[projectId]/rights`,
`vault/new`.

## Two things that are not route work

1. **`Topbar` is the single biggest lever.** It is reached by 15 artist routes (one of which is
   42.3's own `/collaborators`, which is why the seam at the top of that page is intentional
   and is asked about by name in 42.3's visual review). Converting it moves 14 other routes at
   once and removes a seam the owner otherwise sees on every page. 42.3's closure report says
   explicitly: "Converting Topbar moves 14 other routes at once and belongs to a later cluster."

2. **Global legacy-DEFINITION deletion is the real closure gate for artist-dark**, and it is
   owned by `.planning/todos/pending/2026-12-11-admin-legacy-key-migration.md`, not by any
   route cluster. `brandindigo` and the other ten keys are still DEFINED in
   `tailwind.config.ts`; `brandindigo` alone still has 219 usages across 56 files outside
   42.3's surface, many in non-artist areas. No cluster so far has been allowed to delete a
   definition.

## Decisions already made, so you are not re-litigating them

- **PR #255 stays in draft** until the owner runs the visual review, and the next phase
  **branches from `main`**, not from the 42.3 branch. The owner chose this. The known cost:
  the next phase will not carry 42.3's conversions, so any shared component both touch
  conflicts at merge. Tell me how to manage that rather than whether to accept it.
- The rigour bar is whatever you say it is, but note what 42.3 cost: seven plans, two days,
  116 usages, and its final evidence is a union closure claim over six boundaries, two
  independently computed enumerations with a five-label symmetric difference, seven inherited
  mutation proofs run with verbatim output plus a branch-coverage pair, a compiled-stylesheet
  byte-floor proof, a caller-graph proof, and 96 named verifier checks.

## What I would do, so you can reject it

Phase 42.4 = `Topbar`/artist shell alone, because it unblocks 14 routes and removes the
every-page seam. Then cluster the remaining routes by domain — vault, contracts and rights,
discovery, settings — heaviest first, folding the 10 zero-usage routes into whichever cluster
already reaches them as marker-only work.

My worry about my own answer: converting `Topbar` first changes the appearance of 14 routes
whose CONTENT is still legacy, which may produce a worse intermediate state than the current
honest seam — a warm shell over cool content on 14 pages, rather than one visible line.

## Questions

1. **Decompose it.** Name the phases, their route membership, and their order. If a different
   axis than "route cluster" is right at this volume, say so and name it.
2. **Where does `Topbar` go** — first, last, or mid-sequence? Does a warm shell over
   still-legacy content on 14 routes read as worse than the present seam, and does that
   outweigh unblocking 14 closures?
3. **Do the 10 zero-usage routes form their own phase**, fold into clusters, or wait? They are
   the cheapest possible proof that the closure machinery generalises across many surfaces
   before a heavy file is touched.
4. **Does the per-cluster rigour stay at 42.3's level?** Nine times the volume at seven plans
   per 116 usages is not obviously affordable. If a lighter instrument is still honest at this
   scale, specify exactly which proofs are load-bearing and which were 42.3-specific. If it is
   not lighter, say that plainly and I will plan for the duration.
5. **How do I manage the shared-component conflict** between the unmerged 42.3 branch and a
   next phase branched from `main`? Name the components at risk if the right answer is to
   fence them.
6. **What is the precondition for the global legacy-definition deletion**, and which phase
   owns asserting that precondition is met? Today it is a pending todo with no gate pointing
   at it.
7. **Anything in the measurement you would re-measure before trusting it.** Asserting absence
   from a partial look is the repeating root cause of error in this programme — I have stated
   my predicate and my one corrected mistake; tell me what else is undermeasured.
````

---

## Response — received 2026-12-21, verdict: route batches, Topbar LAST

```
RULING

Do not make 42.4 a Topbar-only phase.

The right unit is a bounded migration batch: forced shared-component groups stay together, otherwise routes are grouped by reviewable workload and visual purpose. Port the shared artist shell last.

One measurement correction changes the plan:

- The reported 1,091 usages cover route-module closures.
- Next.js injects `app/(artist)/layout.tsx`; route closure does not reach it.
- The artist-layout closure contains 149 usages across 19 files.
- Eight of those files/49 usages overlap route closures.
- The combined union is therefore 1,191 usages across 102 files.
- The omitted population is 100 usages across 11 shell-only files.
- The union walk currently has zero unresolved imports and zero unknown import candidates.

So the programme is:

- 1,086 remaining content usages
- 5 Topbar usages
- 100 additional shell-only usages
- 1,191 total distinct usages

## Phase decomposition

### Phase 42.4 - Zero-legacy route disposition canary

Routes:

- `deals`
- `network`
- `settings/payouts`
- `split-sheets`
- `sync-library/agreement`
- `vault/[projectId]/metadata/cwr`
- `vault/[projectId]/metadata/onesheet`
- `vault/[projectId]/metadata/registrations`
- `vault/[projectId]/rights`
- `vault/new`

Do not describe all ten as "marker-only." They divide into three policy classes:

1. Redirects with no rendered surface:
   - `network` -> `/green-room?view=network`
   - `split-sheets` -> `/contracts?view=split-sheets`

   These receive a route-policy classification, not a fake `.fnart-canon` boundary.

2. Deliberate fixed-light/print surface:
   - `vault/[projectId]/metadata/onesheet`

   Keep it as an explicit light/print island. Prove that it does not consume the artist legacy vocabulary. Do not warm-port a white export document merely because it lives under the artist route group.

3. Canonical-dark candidates:
   - the remaining seven routes

   Mark and prove these, but first inventory any `theme-*`, raw CSS-variable, arbitrary-white, neutral, indigo and status-colour consumers. "Zero legacy keys" does not mean "zero visual behaviour."

Why this is first: it tests route-policy classification, redirects, fixed-theme islands, multiple boundaries and non-vacuous closure before a heavy conversion. It is a machinery canary, not ten automatic green checks.

### Phase 42.5 - Vault foundation and project setup

Routes:

- `vault`
- `dashboard`
- `vault/new/song`
- `vault/[projectId]`
- `vault/[projectId]/documents`

Measured module-union ceiling excluding Topbar:

- 196 usages
- 18 legacy-carrying files

`vault` and `dashboard` must remain together because both reach:

- `SharedProjectBadge.tsx`
- `VaultProjectCard.tsx`

### Phase 42.6 - Vault playback, readiness and delivery tools

Routes:

- `vault/producer-inbox`
- `vault/[projectId]/play`
- `vault/[projectId]/readiness`
- `vault/[projectId]/pitch`
- `tools/pitchplug`
- `sync-library`

Measured module-union ceiling excluding Topbar:

- 236 usages
- 14 legacy-carrying files

The two pitch routes must remain together because both reach:

- `PitchCard.tsx`
- `PitchPlugForm.tsx`

### Phase 42.7 - Contracts, rights and earnings

Routes:

- `contracts`
- `coach`
- `earnings`
- `split-sheets/[id]/attach`

Measured module-union ceiling excluding Topbar:

- 250 usages
- 10 legacy-carrying files

This is the heaviest batch, but it is still bounded and visually coherent: legal documents, rights guidance, money and split attachment.

### Phase 42.8 - Network, ideas and opportunities

Routes:

- `messages`
- `ideas`
- `ideas/join/[token]`
- `antenna`
- `antenna/[opportunityId]`
- `opportunities/new`
- `opportunities`
- `opportunities/[opportunityId]`
- `green-room`

Measured module-union ceiling excluding Topbar:

- 159 usages
- 25 legacy-carrying files

`messages` and `ideas` must remain together because both reach `QuickIdeaCapture.tsx`.

### Phase 42.9 - Launch, benchmarks and curation

Routes:

- `launchpad/[projectId]`
- `launchpad`
- `benchmarks`
- `curators`

Measured module-union ceiling excluding Topbar:

- 152 usages
- 14 legacy-carrying files

`launchpad/[projectId]` and `curators` must remain together because both reach `CuratorCard.tsx`. Splitting those routes would recreate the shared-component problem.

### Phase 42.10 - Artist settings

Routes:

- `settings`
- `settings/profile`
- `settings/master-claims`
- `settings/rights-proposals`
- `settings/permissions`

Measured module-union ceiling:

- 93 usages
- 9 legacy-carrying files

`settings/payouts` was already classified in 42.4.

### Phase 42.11 - Artist shell closure

This is where Topbar belongs.

Scope:

- `app/(artist)/layout.tsx`
- `components/layout/Topbar.tsx`
- the artist navigation/header/notification/auth components reachable from the layout
- the final `.fnart-legacy` -> canonical shell decision

The currently omitted shell-only population is exactly 100 usages across these 11 files:

- 22 - `components/nav/WorkspaceContextSwitcher.tsx`
- 21 - `components/nav/ArtistNav.tsx`
- 21 - `components/nav/NotificationPanel.tsx`
- 18 - `components/nav/MessagesIcon.tsx`
- 5 - `components/nav/NotificationBell.tsx`
- 3 - `components/handles/ChooseHandleGate.tsx`
- 3 - `components/auth/SignOutButton.tsx`
- 3 - `components/auth/AccountContextSwitch.tsx`
- 2 - `app/(artist)/layout.tsx`
- 1 - `components/auth/SessionIdentityGuard.tsx`
- 1 - `components/artist/artist-theme.ts`

Add Topbar's five usages for a present shell-phase ceiling of 105.

The route batches sum to 1,086 distinct usages. The final shell adds 105. That reconciles exactly to the corrected 1,191-usage union.

## Topbar ruling

Topbar goes last, as part of artist-shell closure - not first and not as a one-component phase.

A warm Topbar over cool legacy content on thirteen remaining routes would make the intermediate state less coherent. It also provides no closure advantage because the established boundary gate deliberately excludes Topbar.

Port it only after every rendered artist content surface is either:

- canonical-dark,
- a declared fixed-theme island,
- or a non-rendering redirect.

Then port Topbar and the framework-injected shell together. This removes the seam once, without creating a prolonged warm-shell/cool-content period.

## Rigour ruling

Do not repeat all seven 42.3 plans for every batch. Keep the safety properties, not the ceremony.

Load-bearing for every phase:

1. A named route manifest and exact expected boundary count.
2. A before-census using the canonical walker, vocabulary and position-preserving comment handler.
3. A committed named reachable set - not only a count.
4. Non-empty boundary closure before asserting an empty legacy intersection.
5. Zero unresolved imports and zero unknown candidates.
6. Named/classified external specifiers.
7. A union claim across the phase's boundaries, rather than independent route greens.
8. Exact zero undeferred legacy consumers; any deferral must be named, owned and expiring.
9. A caller matrix for every legacy-carrying component reached by more than one route.
10. A scope-fence proof showing Topbar absent from the content-boundary union and present in the appropriate route-module population until 42.11.
11. An inventory of ambiguous mappings - especially `lav`, `lavdim`, `brandindigo`, `money` and status/accent uses - with per-site reasoning.
12. Authenticated visual review of every rendered route and relevant state.
13. Full CI and the existing shared mutation suite.

Cluster-specific discriminators should include:

- remove one required marker -> the phase fails for the boundary reason;
- reintroduce one legacy utility inside a claimed boundary -> the phase fails and names it;
- shrink or empty the reachable population -> the phase fails before the empty-intersection assertion.

What does not need rebuilding in every phase:

- seven new mutation families;
- another compatibility-retirement certificate;
- another eight-conjunct seam-deletion proof;
- a new branch-coverage pair when the gate algorithm did not change;
- another compiled-stylesheet byte-floor proof when no Tailwind definition, content glob or generated utility set changed;
- a prediction of the global verifier's check count;
- two "independent" enumerations that are merely differently formatted calls to the same walker.

42.3's compatibility retirement, positive certificate, ledger amendments and extra mutation work were specific to deleting D-14 and changing the shared gate. Later phases are consumers of that mechanism.

If a later phase changes the mechanism, its rigour returns to the 42.3 level for that change.

## Unmerged 42.3 conflict ruling

Branch from the updated `origin/main`, not the stale local `main` ref. The local `main` currently trails `origin/main`.

The live comparison against `origin/main...phase-42.3-execution` found:

- zero remaining route-source files reachable by the 43 routes that are also modified by PR #255.

So the feared shared route-component conflict is presently absent.

The 42.3 components that should remain fenced are:

- `CollaboratorCard.tsx`
- `CollaboratorForm.tsx`
- `CollaboratorIdentityLabel.tsx`
- `CollaboratorInvitePrompt.tsx`
- `CollaboratorPicker.tsx`
- `CollaboratorRoster.tsx`
- `QuickInviteModal.tsx`
- `PartyPicker.tsx`
- `SplitSheetBuilder.tsx`
- `StagedFlagPanel.tsx`
- `IdentifierGuide.tsx`
- `MetadataStudio.tsx`

None is currently reachable from the remaining 43 route modules.

The real conflict fence is shared infrastructure:

- `components/artist/artist-theme.ts`
- `lib/tailwind-guard/surface-closure.ts`
- `lib/tailwind-guard/compat-retirement.ts`
- `scripts/build-cluster-union-baseline.ts`
- `scripts/measure-cluster-census.ts`
- `scripts/verify-token-contract.ts`
- `tailwind.config.ts`
- the artist palette/closure/compat tests
- `.planning/baselines/token-inventory.json`
- `.planning/ROADMAP.md`
- `.planning/STATE.md`

Required procedure:

1. Record PR #255's exact changed-file set.
2. Require `next-phase planned write set INTERSECT PR-255 changed set = empty` before execution.
3. Branch 42.4 from updated `origin/main`, as directed.
4. Research, plan and edit only disjoint route-policy/source files while #255 is open.
5. Do not independently recreate #255's multi-boundary or union-gate amendments on the new branch.
6. Before 42.4 claims closure or becomes mergeable, merge/rebase the main containing #255 into it.
7. Recompute every census, reachable set, floor and mutation result after that integration.
8. Resolve ROADMAP/STATE textually by preserving both phases; never take one side wholesale.

Branching from main does not mean pretending the new phase can prove closure against infrastructure that is still parked in #255. PR #255 is a merge dependency for 42.4's final proof, even though it is not the branch base.

## Global legacy-definition deletion

No route phase owns this.

The pending admin migration must be promoted into a scheduled final platform-retirement phase, dependent on:

- completion of 42.11 artist-shell closure;
- completion of the admin dark and light migration;
- zero live compatibility aliases;
- zero tracked source consumers of all eleven legacy keys across the entire repository;
- zero unresolved dynamic class candidates;
- explicit policy classifications for fixed-theme islands;
- a compiled stylesheet proving legacy selectors are absent while canonical selectors remain;
- a must-fail probe proving that reintroducing one legacy consumer blocks deletion.

The deletion gate must scan the whole tracked repository, not only `app/(artist)`, `components/admin`, or known directories.

If admin migration happens before artist closure, it may reach zero admin consumers but must not delete the definitions. The existing admin todo remains the deletion owner, but its deletion wave is blocked on 42.11 and the repository-wide zero-consumer certificate.

Add that dependency to ROADMAP before execution so the pending todo cannot disappear as an unconnected note.

## Measurements to redo

Before freezing 42.4 planning:

1. Replace "1,091 total artist usages" with the correctly labelled figures:
   - 1,091 in the 43 route-module union;
   - 149 in the artist-layout closure;
   - 49 overlapping;
   - 1,191 in the combined union.

2. Enumerate all framework-injected artist files:
   - `layout.tsx`
   - `template.tsx`
   - `loading.tsx`
   - `error.tsx`
   - `not-found.tsx`
   - parallel/default routes, if any.

3. Recompute after PR #255 merges. The current numbers are from its branch tree, while 42.4 must initially branch from main.

4. For each phase, replace the module-union ceiling with the actual marked-boundary union after markers exist. Module closure can contain imports rendered outside the claimed boundary.

5. Measure the seven 42.4 canonical-dark candidates for:
   - canonical `theme-*` consumers;
   - raw canonical variables;
   - arbitrary colour utilities;
   - portals;
   - fixed/light sub-islands.

6. Assert the full 49-route partition:
   - already closed routes;
   - each future phase's routes;
   - redirects;
   - fixed-theme islands;
   - no unclassified route.

7. Recompute the shared-component incidence matrix after every merged phase. The current forced pairs are facts about today's graph, not permanent architecture.

## Final decision

Use route batches, but draw them from the dependency graph and reviewable workload - not directory names alone.

Start with 42.4's route-policy canary. Port six bounded content batches. Port Topbar and the actual artist shell last in 42.11. Then let the admin-owned platform-retirement phase assert repository-wide zero and delete the global legacy definitions.
```

