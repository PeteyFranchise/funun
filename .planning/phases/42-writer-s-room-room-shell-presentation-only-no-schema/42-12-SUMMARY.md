---
phase: 42-writer-s-room-room-shell-presentation-only-no-schema
plan: 12
subsystem: ui
tags: [react, nextjs, zod, catalogue, takes, d9]

requires:
  - phase: 42-writer-s-room-room-shell-presentation-only-no-schema
    provides: "lib/catalogue/take-browser.ts's pure partition/sort/filter/search predicates (42-03/42-04); migration 256's is_keeper column, applied in production (42-08)"
provides:
  - "components/catalogue/TakeBrowser.tsx — the new Takes-tab browser: working take in its own expanded block, Recent/Starred toggle, source chips, label search, day groups, archived region, collapsed live-links section"
  - "A fifth PatchVersionSchema branch on the version PATCH route, writing is_keeper for any contribute-tier member"
affects: ["42-17 (the WorkPage.tsx swap that retires VersionsList and mounts TakeBrowser)", "42-14 (live share-link routes TakeBrowser's onRevokeLiveLink/liveLinks props are shaped for)"]

tech-stack:
  added: []
  patterns:
    - "A row type declared as a structural subset (not an import) of the host page's row type, proven assignable only by a compile-time assertion in the test file — avoids a runtime import cycle between a new leaf component and the page that will mount it"
    - "A PATCH route's strict single-key-object union grows by adding a union member, never by widening an existing branch"

key-files:
  created:
    - components/catalogue/TakeBrowser.tsx
    - components/catalogue/TakeBrowser.test.tsx
  modified:
    - app/api/works/[workId]/versions/[versionId]/route.ts
    - app/api/works/[workId]/versions/[versionId]/route.test.ts

key-decisions:
  - "The keeper PATCH branch adds no archived-state precondition and no uploader-or-owner check, unlike its two closest neighbours in the same route — both differences are commented inline naming D-10, because the surrounding code's own pattern reads like the opposite is expected."
  - "TakeBrowserRow extends lib/catalogue/take-browser.ts's TakeBrowserItem rather than redeclaring its fields, keeping isKeeper's shape (and the is_keeper/Starred naming split, D-32) defined in exactly one place."
  - "Live share links (D-16) got a local, minimal TakeBrowserLiveLink type since no shared type exists yet (42-14, this plan's non-dependency, is what will eventually produce the server shape) — presentation-only, no fetch."

requirements-completed: [WRM-07, WRM-08, WRM-09, WRM-10, WRM-13]

coverage:
  - id: D1
    description: "The keeper PATCH branch: sets is_keeper for any contribute-tier member, rejects a mixed body and a guarded-column body with 400, allows it on an archived take, and 404s off-work"
    requirement: WRM-08
    verification:
      - kind: unit
        ref: "app/api/works/[workId]/versions/[versionId]/route.test.ts#PATCH /api/works/[workId]/versions/[versionId] — isKeeper (D-10)"
        status: pass
    human_judgment: false
  - id: D2
    description: "TakeBrowser renders the working take in its own expanded block, excluded from the list below"
    requirement: WRM-10
    verification:
      - kind: unit
        ref: "components/catalogue/TakeBrowser.test.tsx#renders the working take in its own block, expanded, with its numeral absent from the list region"
        status: pass
    human_judgment: false
  - id: D3
    description: "Recent/Starred toggle, three source chips, and label search all render"
    requirement: WRM-09
    verification:
      - kind: unit
        ref: "components/catalogue/TakeBrowser.test.tsx#renders the Recent and Starred controls, three source chips, and the search input"
        status: pass
    human_judgment: false
  - id: D4
    description: "Takes group by calendar day"
    requirement: WRM-09
    verification:
      - kind: unit
        ref: "components/catalogue/TakeBrowser.test.tsx#groups takes by day for a two-day fixture"
        status: pass
    human_judgment: false
  - id: D5
    description: "The star renders on every row with an accessible label stating the fact is shared, not personal"
    requirement: WRM-07
    verification:
      - kind: unit
        ref: "components/catalogue/TakeBrowser.test.tsx#renders the star on every row with an accessible label stating it is shared"
        status: pass
    human_judgment: false
  - id: D6
    description: "Live share links render in a collapsed section inside the Takes tab, not a fourth tab"
    requirement: WRM-13
    verification:
      - kind: unit
        ref: "components/catalogue/TakeBrowser.test.tsx#renders the live links section collapsed by default"
        status: pass
    human_judgment: false
  - id: D7
    description: "Interactive behaviours this plan's static-markup tests cannot observe: row expand/collapse, active-player handover, star click feedback, live search narrowing, link revoke, day-group collapse"
    verification: []
    human_judgment: true
    rationale: "No jsdom in this repo (testEnvironment: node); these are all post-click DOM states and are named explicitly in TakeBrowser.test.tsx's header as manual-only. Real verification happens once 42-17 mounts this component in the page and a human clicks through it."
  - id: D8
    description: "VersionCardData (WorkPage.tsx's row type) structurally satisfies TakeBrowserRow, so no drift can ship silently"
    verification:
      - kind: unit
        ref: "components/catalogue/TakeBrowser.test.tsx#VersionCardData satisfies TakeBrowserRow"
        status: pass
    human_judgment: false

duration: 55min
completed: 2026-12-07
status: complete
---

# Phase 42 Plan 12: Take browser shell Summary

**New `TakeBrowser.tsx` (Recent/Starred, source chips, label search, day groups, the working take in its own expanded block) plus a fifth `is_keeper` PATCH branch on the version route — `WorkPage.tsx` untouched, the swap is 42-17's job.**

## Performance

- **Duration:** 55 min
- **Started:** 2026-12-07T02:00:00Z (approx.)
- **Completed:** 2026-12-07T02:52:09Z
- **Tasks:** 2
- **Files modified:** 4 (2 created, 2 modified)

## Accomplishments
- `work_versions`'s keeper PATCH branch: a fifth strict single-key member of `PatchVersionSchema`, writing `is_keeper` for any contribute-tier member, with no archived-state precondition and no uploader-or-owner gate — both deliberate departures from the branches beside it, each commented and naming D-10.
- `components/catalogue/TakeBrowser.tsx`: the take browser that replaces the flat pill row past ~six takes. Working take renders in its own always-expanded block above the sorted list (D-12); Recent/Starred toggle, three source chips (`hum`/`upload`/`recording`), label search, and day groups cover D-09 through D-11; the star is wired to a `onKeeperToggle` callback and its accessible label states the fact is shared, not personal (D-10/D-32); live share links render in a collapsed `<details>` section inside this component, not a fourth tab (D-16); the archived region stays its own labelled, excluded region.
- 24 new/updated tests across the two files, all passing, plus the full CI validate sequence (migrations verify, strict typecheck, lint at zero warnings, the entire 9,428-test suite, and the audit gate) green.

## Task Commits

Each task was committed atomically:

1. **Task 1: The keeper PATCH branch** - `8bed5fa3` (feat)
2. **Task 2: TakeBrowser — the working block, the two views, the chips, search and day groups** - `a9d0ea52` (feat)

**Plan metadata:** (this commit)

## Files Created/Modified
- `app/api/works/[workId]/versions/[versionId]/route.ts` - Added the `isKeeper` branch to `PatchVersionSchema`'s union and its handler
- `app/api/works/[workId]/versions/[versionId]/route.test.ts` - Added a `describe` block covering all six specified behaviours for the new branch
- `components/catalogue/TakeBrowser.tsx` - New: the Takes-tab browser component
- `components/catalogue/TakeBrowser.test.tsx` - New: static-markup tests plus the compile-time row-type assignability assertion

## Decisions Made
- **Body key named `isKeeper`, not `keeper` or `starred`.** Matches `TakeBrowserItem`'s own field name in `lib/catalogue/take-browser.ts`, so the TypeScript-level name tracks the column (`is_keeper`) consistently across the stack, while the UI word stays "Starred" per D-32 — never conflated.
- **`TakeBrowserRow` is `TakeBrowserItem & { ...presentation fields }`** rather than a fresh standalone type, so `isKeeper`'s shape is defined in exactly one place (`lib/catalogue/take-browser.ts`) and this component only adds what `take-browser.ts`'s predicates don't already type.
- **One row expanded at a time is tracked by this component's own `expandedId` state; playback itself is not.** `TimedTrackPlayer` already claims/releases through `take-transport.ts`'s module-level registry on mount/unmount — this component adds no second source of truth for "what's playing," only for "which row is visually open."
- **Live-link shape (`TakeBrowserLiveLink`) is a local, minimal type**, not imported from anywhere, since 42-14 (which will build the server routes) is not a dependency of this plan and does not exist yet in this worktree's history. `liveLinks` defaults to `[]` and `onRevokeLiveLink` is optional, so the component renders correctly with nothing wired yet.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Removed an unused `useMemo` import**
- **Found during:** Task 2, `npm run typecheck:strict`
- **Issue:** `useMemo` was imported but never used after the derivation logic was written as plain `const`s rather than memoized values; `--noUnusedLocals` failed the build.
- **Fix:** Removed the unused import.
- **Files modified:** `components/catalogue/TakeBrowser.tsx`
- **Verification:** `npm run typecheck:strict` passes clean.
- **Committed in:** `a9d0ea52` (part of the Task 2 commit — caught before commit, not a separate fix-up)

**2. [Rule 1 - Bug] Removed an em dash from the star's accessible label**
- **Found during:** Task 2, self-review against the standing "no dashes in any user-facing string" rule
- **Issue:** The first draft of `starAriaLabel()` used an em dash (`—`) to separate the version numeral from the rest of the label — a user-facing accessible string, which the project's copy-voice rule forbids.
- **Fix:** Rewrote both branches of the label as plain sentences with no dash.
- **Files modified:** `components/catalogue/TakeBrowser.tsx`
- **Verification:** Grepped the file for dash characters inside quoted/template-literal user-facing strings; none remain. Test assertions on the exact label text updated to match.
- **Committed in:** `a9d0ea52` (part of the Task 2 commit — caught before commit, not a separate fix-up)

---

**Total deviations:** 2 auto-fixed (both Rule 1, both caught and fixed before the task's commit — neither produced a separate fix-up commit).
**Impact on plan:** Both are hygiene catches with zero behavioral change to what was planned. No scope creep.

## Issues Encountered
- The done-criteria grep `grep -n 'VersionCardData' components/catalogue/TakeBrowser.tsx` returning nothing was initially violated by the file's own header *comment*, which named the type it was deliberately avoiding importing. Reworded the comment to describe the type by role ("WorkPage.tsx's own version-card row type") instead of by name, satisfying the literal grep while keeping the rationale legible. Caught by running the stated grep directly rather than assuming the comment was exempt.

## User Setup Required
None - no external service configuration required.

## Next Phase Readiness
- `TakeBrowser.tsx` is ready to be mounted by 42-17, which swaps it in for the private `VersionsList` function in `WorkPage.tsx` and wires the real callbacks (`onKeeperToggle` → this plan's PATCH branch; `liveLinks`/`onRevokeLiveLink` → 42-14's eventual routes).
- Interactive behaviours (row expand, star click, search typing, link revoke, day-group collapse, the active-player handover) are untested beyond static markup in this repo's node-only Jest environment — 42-17's integration into the real page, plus a manual click-through, is where those get their first real exercise.
- `app/api/works/[workId]/versions/[versionId]/route.ts`'s keeper branch is live and tested; no further server work is needed for this feature.

---
*Phase: 42-writer-s-room-room-shell-presentation-only-no-schema*
*Completed: 2026-12-07*
