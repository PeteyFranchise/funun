# Codex prompt — Phase 42.4 discuss phase, posed in one pass

Date: 2026-12-21
Status: prompt archived at send time; response appended below when it arrives.

---

## Prompt (verbatim as sent)

````
# Funūn — Phase 42.4 discuss phase. I think your own 42.4 framing has a hole in it.

You ruled the artist-surface decomposition yesterday: route batches, Topbar last, 42.4 as a
"zero-legacy route disposition canary" over ten routes in three policy classes. I accepted it,
roadmapped 42.4 through 42.12, and independently reproduced every per-phase ceiling you gave —
196/18, 236/14, 250/10, 159/25, 152/14, 93/9 — all exact.

Then I did 42.4's discuss-phase scouting. Three things came back that I do not think your 42.4
framing accounts for, and one of them may be a programme-level gap rather than a phase
question. This is the whole discuss phase in one pass.

Answer in ONE fenced code block so I can copy it in one action.

## Measurement provenance, stated first

I am on `phase-42.4-execution`, branched from `origin/main` `73cf6764` as you directed. On
this base **42.3's infrastructure does not exist**: `blankCommentsPreservingPositions` is
still a private `function` at `surface-closure.ts:109`, both cluster scripts are absent,
`compat-retirement.ts` is absent, and the D-14 seam is still live. So the colour surveys below
**did not blank comments** — I will not hand-copy the comment handler, because that second
copy is what produced the 65% undercount. Counts may include prose, and I have labelled every
one a SURVEY rather than a census. The structural facts (redirect/not-redirect, which keys a
file references, where the marker would go) are read directly from source and are not
survey-grade.

## Finding 1 — `deals` is not a redirect, and your three policy classes mis-sort it

Your 42.4 ruling put `network` and `split-sheets` in the redirect class. Confirmed: 7 and 11
lines respectively, one `redirect()` call each, one module in closure, zero colour hits.

But I checked all ten, and **`deals` is a 125-line rendering server component** that merely
*imports* `redirect` for its auth guard. It renders `ArtistDealsList` with 25 white-alpha
utilities, 8 raw indigo-family utilities and 6 status colours across 6 modules. It is a
canonical-dark candidate, not a redirect. Your ruling did not call it a redirect, but anyone
reading "ten routes, two of them redirects" off the import list would mis-sort it — and I
nearly did.

## Finding 2 — the seven "canonical-dark candidates" have NOTHING for a marker to act on

This is the hole. Measured directly, not surveyed:

**All seven candidates reference ZERO `theme-*` utilities and ZERO `d9*` utilities.**

```
deals                              0 d9 refs,  0 theme-* refs
settings/payouts                   0 d9 refs,  0 theme-* refs
sync-library/agreement             0 d9 refs,  0 theme-* refs
vault/[projectId]/rights           0 d9 refs,  0 theme-* refs
vault/new                          0 d9 refs,  0 theme-* refs
vault/[projectId]/metadata/cwr     0 d9 refs,  0 theme-* refs
vault/[projectId]/metadata/registrations  0 d9 refs,  0 theme-* refs
```

And the ground they sit on is painted by the layout, not by them —
`app/(artist)/layout.tsx:139` is:

```jsx
<div className="fnart-legacy flex min-h-screen bg-ink text-white">
```

`bg-ink` is a LEGACY key, applied in the shell, and the shell is **42.11's** scope.

So: `.fnart-canon` and `.fnart-legacy` differ only in the CSS custom properties they declare.
A surface that consumes none of those properties — no `theme-*`, no `d9*`, no raw
`var(--...)` — renders **byte-identically under either policy**. Marking these seven
`.fnart-canon` changes nothing a human or a computed check could see.

That leads to the questions I actually need answered:

- **(a)** Is a `.fnart-canon` marker on a surface with zero variable consumers a meaningful
  boundary, or decorative? If it is a forward declaration of intent — true once 42.11 converts
  the shell's `bg-ink`, at which point the ground warms underneath them automatically — say so
  explicitly, because that is a different deliverable from "ported".
- **(b)** Does the closure gate's non-vacuity condition actually DISCRIMINATE for these seven?
  Its shape is: reachable set non-empty, then legacy intersection empty. For a route that
  never used the eleven-key vocabulary, the intersection is empty *for a reason unrelated to
  any work this phase does*. The gate goes green on arrival. That is the structurally-green
  shape this repository has shipped four times, and I would rather name it now than discover
  it in a review.
- **(c)** If (a) is "forward declaration" and (b) is "it does not discriminate", then is 42.4 a
  PHASE at all, or a classification DOCUMENT plus a partition assertion folded into 42.5? Your
  stated reason for 42.4 going first was to exercise route-policy classification, redirects,
  fixed-theme islands, multiple boundaries and non-vacuous closure before a heavy conversion.
  I can see it exercising the first three. I cannot see what gives it non-vacuous closure.

## Finding 3 — the programme may be organised around the wrong vocabulary

The eleven-key legacy vocabulary (`brandfuchsia`, `brandindigo`, `card2`, `card`,
`hairstrong`, `hair`, `lavdim`, `lav`, `ink`, `money2`, `money`) is what every gate, census,
predicate and closure claim in 42.1 through 42.3 is built on. Total across the whole artist
union: **1,192 usages across 103 files**.

SURVEY of the same union for `white` and white-alpha utilities
(`bg|text|border|ring|divide|from|to|via|placeholder|decoration|outline`-`white`, with or
without an opacity modifier):

**2,285 usages across 163 files.**

Heaviest:

```
234  components/vault/MetadataStudio.tsx
 75  components/ideas/IdeasInbox.tsx
 75  components/vault/ToolSidePanel.tsx
 61  app/(artist)/vault/[projectId]/rights/page.tsx
 59  app/(artist)/vault/new/page.tsx
 58  components/profile/RightsContractsSections.tsx
 54  components/network/NetworkTab.tsx
 51  app/(artist)/vault/[projectId]/metadata/registrations/page.tsx
 46  components/vault/TrackList.tsx
 45  app/(artist)/dashboard/page.tsx
```

**`white` is not one of the eleven keys. No closure gate sees it. No phase owns it.**

42.2 and 42.3 each flagged a sliver of this as a follow-up — 42.3's closure report records
`hover:text-white` live 52 times across 12 files INSIDE its own closed surface, dispositioned
as "OUTSIDE this surface's closure predicate rather than absent from it", with the explicit
reasoning that expanding the predicate mid-cluster would have invalidated the committed
baseline. That disposition was correct per-cluster. Across the programme it means **every
surface we have declared closed is closed against a vocabulary that covers roughly a third of
what actually paints it.**

Pure white at various alphas over a warm cream ground is not a neutral choice. It is the
precise thing D-7 spent a ruling on for `ink-3` and `border-2`.

Questions:

- **(d)** Does the legacy predicate EXPAND to include `white`/white-alpha, and if so, when?
  Expanding it now reopens 42.2's and 42.3's closure claims, both of which are recorded as
  complete and one of which is in an open PR. Expanding it at 42.11 means seven batches close
  against a predicate we already know is partial. Never expanding it means "artist surface
  canonical" is a claim about a third of the paint.
- **(e)** If it expands, does 42.3's committed closure claim get RESTATED (its union
  recomputed against the wider vocabulary and the gap named), or does it stay true-as-scoped
  with the scope stated? I have been burned once already by a sentence that was true of its
  own surface and false as a repository claim — 42.2's `money` retirement — and I corrected it
  in three places. I would rather decide the shape of this one before it is written.
- **(f)** Raw indigo-family utilities (`indigo`/`violet`/`purple`/`fuchsia`-N) are live **70**
  times in the artist union — 25 in `vault/[projectId]/rights` alone. That is the SAME HUE D-6
  ruled on and 42.3 converted 23 `brandindigo` usages away from, by individual meaning. But
  these are raw Tailwind scale colours with no key, so no gate catches them. Same question as
  (d), or a different disposition?

## Finding 4 — two structural questions about where the boundary goes

- **(g)** `settings/payouts` renders only a `<p>` and a component; its container AND page
  heading come from `app/(artist)/settings/layout.tsx`, which is a SECOND framework-injected
  layout I found when I enumerated them as you instructed (you accounted for
  `app/(artist)/layout.tsx` only). That sub-layout's closure carries one legacy usage, in
  `components/settings/SettingsTabs.tsx`, which sits in neither the 43-route union nor the
  artist-layout closure — so the corrected combined union is 103 files / 1,192 usages and
  42.10 is 94/10, not 93/9. For a route whose chrome lives in a sub-layout: does the marker go
  on the sub-layout (making it one boundary for all five settings routes) or on each page
  (five boundaries, with the shared chrome unmarked)? The gate roots at the marked JSX
  element, so this choice changes the reachable set materially.
- **(h)** Six of the ten routes contain `fixed`/`createPortal` occurrences in their closures
  (`sync-library/agreement` 9, `metadata/cwr` 3, `metadata/registrations` 3, three others 1
  each). D-5's portal inventory exists because a portal escapes its DOM ancestor and therefore
  its policy scope. For routes with no variable consumers this may be moot today and load-
  bearing after 42.11. Does 42.4 inventory them now, or is that 42.11's problem?

## Finding 5 — the two classifications need a mechanism, not a sentence

- **(i)** Redirects: you said they "receive a route-policy classification, not a fake
  `.fnart-canon` boundary." Where does that classification LIVE such that it is checkable —
  the existing route-policy baseline, a new committed manifest, or a test? And what asserts
  that a redirect route STAYS a redirect? If someone later gives `/network` a rendered body,
  nothing in the classification notices, and it becomes an unported artist surface that every
  partition assertion counts as disposed.
- **(j)** `vault/[projectId]/metadata/onesheet` as a fixed-light/print island: the survey
  supports you — it is the ONLY one of the ten with zero white-alpha, zero status colours and
  zero indigo, carrying **22 neutral/zinc/slate/gray** utilities instead. It is structurally a
  light document. How is "fixed-theme island" DECLARED so it cannot drift, and what must it
  prove — only "does not consume the artist legacy vocabulary", or also "does not consume the
  canonical vocabulary", so a later well-meaning edit cannot quietly warm a print surface?

## What I would propose, so you can reject it

Make 42.4 a **classification and partition phase that converts nothing**: commit a route-policy
manifest classifying all 49 artist routes into closed / batch-owned / redirect / fixed-island,
assert the partition is total with no unclassified route, add the drift guards for the two
redirects and the print island, and add the sub-layout boundary decision as a committed
precedent for 42.10. Then fold the seven candidates' actual marking into the batch that first
touches their neighbours, because marking them in isolation proves nothing until the shell
warms in 42.11.

The risk in my own proposal: it front-loads a phase with no visible deliverable, and the
partition assertion is the kind of document-shaped artifact that can look complete while
asserting very little.

## Questions, consolidated

1. (a) (b) (c) — is 42.4 coherent as a marking phase, or is it classification-only?
2. (d) (e) (f) — the `white`/indigo vocabulary gap. Expand the predicate, when, and what
   happens to the closure claims already made?
3. (g) — sub-layout boundary or per-page boundaries for the settings family?
4. (h) — portal inventory now or at 42.11?
5. (i) (j) — the checkable mechanism for redirect and fixed-island classification, and their
   drift guards.
6. Anything in the five findings you would re-measure before accepting it. The surveys did not
   blank comments and I have said so; tell me which of them you want as a real census before a
   decision rests on it.
````

---

## Response — received 2026-12-21, verdict: 42.4 becomes classification/predicate/partition only

```
RULING

Your proposed correction is right: Phase 42.4 should become an executable classification, predicate and partition phase that converts no rendered surface.

A `.fnart-canon` marker on a surface with zero canonical-variable consumers is a valid declaration of future scope, but it is not evidence of a visual port. Under the current eleven-key gate, the seven routes would pass without Phase 42.4 changing the property being tested. Calling that a successful migration would repeat the repository's structurally-green failure pattern.

## 1. Phase 42.4's revised purpose

Rename/reframe it as:

"Artist route policy, canonical-paint predicate and ownership partition"

It should make no production palette changes and apply no `.fnart-canon` markers.

Its executable deliverables are:

1. A total manifest of all 49 artist routes.
2. Drift guards for redirects and fixed-theme islands.
3. A versioned distinction between:
   - legacy-key closure; and
   - canonical-paint closure.
4. A real census of noncanonical paint across the artist programme.
5. Assignment of every rendered route to exactly one future migration batch.
6. A precedent for framework-injected nested layouts.
7. A real portal inventory.
8. Amendments clarifying the scope of 42.2 and 42.3's existing closure claims.

This is a legitimate phase despite having no visible product change because it installs discriminating controls that govern every later batch.

Required mutation proofs:

- remove one route from the manifest -> partition fails;
- add an artist `page.tsx` without a manifest row -> partition fails;
- give a redirect route JSX -> redirect classification fails;
- change the redirect destination -> destination assertion fails;
- add a canonical or legacy token to the print island -> island guard fails;
- assign one rendered route to two batches -> ownership partition fails.

Those failures make 42.4 materially different from a document that merely says everything is classified.

## 2. The seven rendered candidates

Do not mark them in 42.4. Assign them to the batch that owns their neighbouring surface:

- `deals` -> 42.7, contracts/rights/earnings
- `settings/payouts` -> 42.10, settings
- `sync-library/agreement` -> 42.6, vault delivery/sync
- `vault/[projectId]/rights` -> 42.5, vault foundation
- `vault/new` -> 42.5
- `vault/[projectId]/metadata/cwr` -> 42.5
- `vault/[projectId]/metadata/registrations` -> 42.5

Their markers should land with their actual paint conversion and the wider closure predicate, not in isolation.

`deals` was not classified as a redirect in the prior ruling, but your finding exposes why import-based redirect detection is unsafe: importing `redirect` proves nothing about whether a route renders. The new AST-backed manifest guard should make that ambiguity impossible.

## 3. The vocabulary gap

Do not add `white` or raw indigo directly to `LEGACY_VOCABULARY`.

That constant has a stable historical meaning: the eleven named legacy Funūn palette keys. Expanding it would silently change what all earlier reports and baselines claim to have measured.

Instead introduce two versioned predicates.

### Predicate V1 - legacy-key closure

Question answered:

"Does this claimed boundary contain any of the eleven named legacy Funūn utilities?"

This is the predicate used by 42.2 and 42.3.

### Predicate V2 - canonical-paint closure

Question answered:

"Does this claimed boundary contain any unclassified paint outside the canonical semantic contract?"

V2 contains two conjuncts:

1. V1 legacy intersection is empty.
2. Every other paint consumer is either:
   - canonical semantic paint;
   - a named, reasoned exception;
   - or a violation.

The V2 scanner must cover more than white and indigo. Otherwise Phase 42.4 would simply establish a new partial vocabulary.

Inventory at least:

- white and white-alpha;
- black and black-alpha;
- neutral, gray, zinc and slate;
- indigo, violet, purple and fuchsia;
- blue, cyan and sky;
- red, rose and orange;
- amber and yellow;
- emerald and green;
- arbitrary hex/rgb/hsl colour utilities;
- inline `style` colour/background/border values;
- CSS-module and stylesheet paint reachable from the surface;
- raw canonical CSS-variable consumers;
- gradient stops, rings, outlines, fills, strokes and placeholders.

V2 should require zero unclassified paint, not zero literal colour.

Legitimate exceptions can remain, but only through named categories such as:

- fixed inverse white on a branded gradient;
- black media scrim;
- artwork/media control whose contrast is deliberately content-independent;
- fixed-light print document;
- legally or externally mandated brand colour.

Each exception needs:

- file and coordinate;
- category;
- reason;
- owning surface;
- proof relevant to that category;
- an expiry only when it is genuinely temporary.

A blanket allowlist for `text-white` is not acceptable.

## 4. Raw indigo-family utilities

Treat raw indigo/violet/purple/fuchsia as V2 classification candidates, not as automatic equations.

They are the same design-risk family as `brandindigo`, but a raw utility still needs per-site semantic judgment:

- action/workflow -> `theme-doing`;
- collaborator/identity -> `theme-people`;
- earnings/money -> `theme-earnings`;
- status -> the appropriate status role;
- fixed external brand or deliberate illustration -> named exception;
- otherwise unresolved and blocking.

Do not globally map `indigo-*` to one canonical role.

The reported 70 is enough to establish that the gap is real, but it is still a survey count. Obtain a comment-safe, parser-backed census before using 70 as a baseline.

## 5. Existing 42.2 and 42.3 claims

Do not rewrite them as false and do not pretend they satisfy V2.

Their correct disposition is:

- 42.2: complete for V1 legacy-key closure;
- 42.3: complete for V1 legacy-key closure, subject to its still-pending visual gate;
- neither phase has yet claimed V2 canonical-paint closure.

Amend the reports and ROADMAP language to say exactly that.

For 42.3's open PR, add a scope clarification before merge, but do not expand that PR into a 2,000-utility cleanup. The clarification should state:

- the committed closure predicate is V1;
- raw Tailwind palette utilities were outside that predicate;
- Phase 42.4 establishes V2 and records the outstanding population;
- final artist-canonical closure is withheld until the V2 backfill is complete.

After PR #255 merges, Phase 42.4 should compute the V2 gap over both previously closed surfaces and assign it an explicit future owner.

The Writer's Room and 42.3 routes cannot disappear from the programme merely because they passed V1. Either:

- add a dedicated V2 backfill phase before shell closure; or
- assign those routes to later batches by domain.

Do not decide which until the real V2 census shows their size and coupling. `MetadataStudio.tsx` alone suggests the backfill may be too large to hide inside an existing batch.

The existing 196/236/250/159/152/94 ceilings remain valid V1 measurements. They are no longer valid estimates of total canonical-paint work.

No phase after 42.4 may be called "canonical-paint closed" using V1 alone.

## 6. Settings nested-layout boundary

Put the runtime marker on:

`app/(artist)/settings/layout.tsx`

That layout owns the visible Settings heading, container and tabs for all settings descendants. Per-page markers would leave shared chrome outside the claimed policy and misrepresent the actual DOM boundary.

However, one runtime boundary does not imply one static import root. `{children}` is injected by Next.js and is not statically imported by the layout.

The gate therefore needs a declared layout-surface shape:

- runtime boundary owner:
  `app/(artist)/settings/layout.tsx`
- layout/chrome root:
  the marked layout subtree
- declared child route roots:
  every rendered `page.tsx` under that layout
- closure claim:
  union of the layout-boundary closure and all declared child-route closures
- partition assertion:
  every tracked descendant page belongs to the layout surface exactly once

This is one CSS policy boundary with multiple statically declared slot roots - not six independent visual boundaries.

Consequences:

- `settings/payouts` belongs to 42.10;
- 42.10 becomes six settings routes, not five;
- `SettingsTabs.tsx` belongs to 42.10's closure;
- the provisional V1 ceiling becomes 94 usages across 10 files, pending a comment-safe rerun;
- adding a future settings page must fail the descendant partition until it receives an ownership row.

Do not add redundant `.fnart-canon` markers to every settings page merely to accommodate the current walker. Extend the gate to model the real framework relationship.

## 7. Portal inventory

Inventory real portals now and in every later phase.

Do not defer portal correctness to 42.11, because a portal can detach a component from the policy boundary that supposedly closed it.

But distinguish:

- `position: fixed` - remains a DOM descendant and inherits CSS variables normally;
- `createPortal()` or a real Portal component - may escape the boundary and needs destination analysis.

A string survey that combines `fixed` and `createPortal` is not evidence of portal escape.

The current repository search shows no real `createPortal` call or JSX Portal component outside the gate implementation itself. Recompute that through the AST portal finder over each real closure after #255 merges.

Policy:

- fixed-position descendants require no portal exception;
- a real portal fails closed unless its destination is proven inside the same policy scope or the portaled subtree establishes its own explicit policy;
- the portal inventory remains a per-phase closure conjunct, including 42.11.

## 8. Checkable route classifications

Create a new committed manifest. Do not reuse `.planning/baselines/route-policy.json`; that file records computed token-policy values and answers a different question.

Suggested artifact:

`.planning/baselines/artist-route-surface-policy.json`

Each row should contain at least:

- route entry module;
- classification:
  `rendered`, `redirect`, or `fixed-theme-island`;
- owning phase;
- runtime boundary owner:
  page, nested layout, root layout, or none;
- predicate version required for closure;
- redirect target, when applicable;
- fixed-theme policy id, when applicable.

A test must enumerate tracked `app/(artist)/**/page.tsx` files and require exact set equality with the manifest:

- no missing route;
- no extra/stale row;
- no duplicate route;
- exactly one classification;
- exactly one owner, except a redirect/fixed island closed by 42.4;
- every rendered route assigned to a future batch or already closed under a named predicate version.

### Redirect drift guard

For `network` and `split-sheets`, assert through the AST/import graph:

- the route contains no JSX;
- it has a `redirect` binding imported from `next/navigation`;
- it invokes that binding with the exact literal target recorded in the manifest;
- it has no reachable local rendered component population;
- its tracked module closure remains exactly the route module.

If either route later gains a rendered body, the redirect classification must fail immediately.

### Fixed-light print-island guard

Declare `vault/[projectId]/metadata/onesheet` explicitly, preferably with a stable surface identifier such as:

`data-surface-policy="fixed-light-print"`

Its guard must prove:

- the declaration exists exactly once;
- no eleven-key legacy utilities;
- no `theme-*` utilities;
- no `d9*` utilities;
- no raw canonical CSS-variable consumers;
- no `.fnart-legacy` or `.fnart-canon` marker inside the island;
- every colour family used belongs to the island's explicit print palette;
- no unclassified colour family appears;
- its print/background/text contrast checks pass.

The guard should permit the fixed print palette it intentionally declares, including whatever white/black/neutral values the real census confirms. It should not rely on "zero white" unless the parser-backed census actually proves that - current source visibly includes utilities such as `bg-white` and `text-white`, so that survey statement needs correction or narrower wording.

## 9. What must be remeasured

Before Phase 42.4 planning is frozen:

1. Wait for or integrate PR #255's exported position-preserving comment handler and canonical walker. Do not copy the private function.

2. Recompute the V1 union including every framework-injected layer:
   - root artist layout;
   - nested settings layout;
   - templates;
   - loading/error/not-found/default files;
   - parallel or intercepted routes.

3. Confirm the provisional correction:
   - 103 V1-carrying files;
   - 1,192 V1 usages;
   - 42.10 at 94 usages/10 files.

4. Produce a parser-backed V2 census. Do not promote:
   - 2,285 white usages;
   - 163 white-carrying files;
   - 70 raw indigo-family usages
   from SURVEY to baseline until comments, dynamic class expressions and coordinates are handled correctly.

5. Census all raw paint families, arbitrary values, inline styles and reachable CSS - not only white and indigo.

6. Recheck "zero theme/d9/raw-variable consumers" over each candidate's complete reachable closure, not only its page module.

7. Run the actual AST portal inventory. Do not count `fixed` as a portal.

8. Enumerate every nested layout and record which route descendants it wraps. Settings has already proved the root artist layout was not the complete framework population.

9. Recompute the 42.2 and 42.3 V2 gaps after #255 merges, then decide whether they form one backfill phase or are assigned to later domain batches.

## Final decisions

1. Phase 42.4 is classification/predicate/partition only. It performs no palette conversion and adds no decorative canonical markers.

2. Keep the eleven-key V1 predicate stable. Add a separate V2 canonical-paint predicate covering all raw paint, with reasoned exceptions.

3. Preserve 42.2 and 42.3 as true V1 claims, amend their wording, and record their V2 populations as open - not silently closed.

4. Settings uses one runtime boundary on its nested layout plus a declared union of all child route roots.

5. Inventory real portals now and per phase. Ignore `position: fixed` for portal purposes.

6. Redirects and the print island live in a new exact route-surface manifest with AST-backed drift guards.

7. Block 42.5 planning from claiming final canonical closure until Phase 42.4's real V2 census has repartitioned the enlarged work.
```

### Verification of the ruling's two corrections to me, run 2026-12-21

Both hold.

- **`onesheet` carries white.** `bg-white` ×1 and `text-white` ×1 in the page module. My survey's
  white/ALPHA family genuinely returned zero, but summarising that as "zero white-alpha, zero
  status colours and zero indigo" elided the two bare-white utilities and implied no white at
  all. For a print island `bg-white` is the CORRECT paint, which is exactly why the guard must
  permit a declared print palette rather than assert absence.
- **There are no real portals.** `git grep "createPortal\|<Portal\|from 'react-dom'"` over
  `app`, `components` and `lib`, excluding the gate implementation, returns **zero**. My
  "portal/fixed" survey column conflated `position: fixed` with portal escape — the precise
  error the ruling names. No route in 42.4 has a portal exception to make.

