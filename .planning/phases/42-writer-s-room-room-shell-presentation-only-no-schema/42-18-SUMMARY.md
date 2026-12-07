---
phase: 42-writer-s-room-room-shell
plan: 18
subsystem: ui
tags: [react, tailwind, zod, d9, writer-room, presentation-layout]

requires:
  - phase: 42-17
    provides: WorkPage.tsx's six-item WriterRoomTabs index and the LyricsPad mount point
  - phase: 42-21
    provides: the d9 role-mapping table (doing/people/attention/primary-action/generic) reused here
provides:
  - Per-lyric-block half/full width placement, persisted per viewer per work through the existing
    migration-176-backed `work_room_layouts` row and its unmodified PUT route
  - lib/catalogue/writer-room-layout.ts rescoped to lyric-widths-only (module keys retired,
    reconcile-time degrade, four dead exports deleted)
  - A reversed-and-recorded test boundary in WorkPage.test.tsx: width placement came back, module
    interleaving did not
affects: []

tech-stack:
  added: []
  patterns:
    - "Reconcile-time degrade, not schema rejection, for a retired key — same rule room-tab-order.ts
      already states for tab keys"
    - "A reversed decision gets superseded with a comment naming the reversal, never silently deleted"
    - "Optimistic-update-and-revert callback contract (throws on failure) shared across onReorder and
      the new onWidthChange"

key-files:
  created: []
  modified:
    - lib/catalogue/writer-room-layout.ts
    - lib/catalogue/writer-room-layout.test.ts
    - components/catalogue/LyricsPad.tsx
    - components/catalogue/LyricsPad.test.tsx
    - components/catalogue/WorkPage.tsx
    - components/catalogue/WorkPage.test.tsx

key-decisions:
  - "Module keys (versions/diary/notes) are RETIRED from the layout schema, not rescoped to the
    current six/seven-tab index. Whole-song surfaces are tabs now, with their own order column
    (user_profiles.writer_room_tab_order) — a layout that also carried module placement would be a
    second, competing idea of where things go."
  - "Retired module keys are accepted at parse time and dropped at reconcile time, not rejected by
    the schema outright — an old saved blob must not blank a real person's lyric widths on upgrade."
  - "reconcileWriterRoomLayout always returns canonical lyric order (never the saved array's own
    order) — order was only ever meaningful for the old lyric/module interleaving, which is gone."
  - "Deleted four exports with zero production callers after the rebuild: WRITER_ROOM_MODULE_KEYS,
    isWriterRoomModuleKey, snapWriterRoomLyrics, lyricOrderFromWriterRoomLayout. None had a meaning
    left once modules are out of the schema; a dormant export is how a reader concludes a capability
    exists that does not."
  - "The width toggle's active state is the plain ink token (text-d9ink/border-d9ink), not an accent
    fill — a presentation toggle, not a doing or people fact."
  - "DEVIATION (Rule 2): components/catalogue/WorkPage.tsx was modified even though it is not in
    42-18-PLAN.md's files_modified frontmatter list. See Deviations below."

requirements-completed: [WRM-24, WRM-22]

coverage:
  - id: D1
    description: "writer-room-layout.ts retires module keys to a reconcile-time degrade; six behaviours
      covered (retired-key degrade, canonical-order reconcile, new-block arrival, deleted-block
      drop, isolated width change, schema rejection of duplicate/oversized/future-version)"
    requirement: "WRM-24"
    verification:
      - kind: unit
        ref: "lib/catalogue/writer-room-layout.test.ts (7 tests, all passing)"
        status: pass
    human_judgment: false
  - id: D2
    description: "LyricsPad rebuilds the per-block width control and grid wrapper, re-skinned onto
      d9 tokens, with module interleaving verified absent"
    requirement: "WRM-22"
    verification:
      - kind: unit
        ref: "components/catalogue/LyricsPad.test.tsx (12 tests, all passing)"
        status: pass
      - kind: other
        ref: "grep -coE 'roomModules|matchMedia|useMediaQuery' components/catalogue/LyricsPad.tsx -> 0; grep -coE 'brandindigo|brandfuchsia|lavdim|bg-card|text-lav|border-hair|bg-grad|var\\(--grad' components/catalogue/LyricsPad.tsx -> 0"
        status: pass
    human_judgment: true
    rationale: "Pressing the width control, the two-up layout at a real viewport, the mobile
      collapse, persistence across a reload, and the revert on a rejected PUT are all manual-only —
      no jsdom exists in this repo to drive interaction. Named for the manual UAT list."
  - id: D3
    description: "WorkPage.test.tsx's hybrid-grid absence test is superseded, not deleted — keeps its
      original comment, gains a reversal comment naming D-30, flips the grid-wrapper assertion to
      presence, keeps the other three absences, and is renamed"
    requirement: "WRM-24"
    verification:
      - kind: unit
        ref: "npm test -- --runInBand (737 suites / 9526 tests, all passing)"
        status: pass
    human_judgment: false

duration: ~70min
completed: 2026-12-07
status: complete
---

# Phase 42 Plan 18: Writer's Room half-width lyric placement — rebuild Summary

**Rebuilt per-lyric-block half-width placement inside `LyricsPad.tsx` (a feature slice 4 had
deliberately removed), retired the layout schema's three dead module keys to a reconcile-time
degrade, and superseded — rather than deleted — the shipped test that proved the old hybrid grid
was gone.**

## Performance

- **Duration:** ~70 min
- **Tasks:** 3 completed
- **Files modified:** 6 (5 planned + 1 deviation — see below)

## Accomplishments

- `lib/catalogue/writer-room-layout.ts`: module keys (`module:versions`/`diary`/`notes`) retired
  from the schema. A saved layout carrying one still parses (parse-time tolerance for old data) but
  the key is dropped at reconcile time, never rejected outright — presentation state degrades, it
  does not fail. `reconcileWriterRoomLayout` now always returns canonical lyric order with per-block
  widths preserved; four unused exports deleted (`WRITER_ROOM_MODULE_KEYS`, `isWriterRoomModuleKey`,
  `snapWriterRoomLyrics`, `lyricOrderFromWriterRoomLayout`).
- `components/catalogue/LyricsPad.tsx`: a full/half width affordance on every lyric block, rendered
  inside a `data-writer-room-grid` wrapper so two half-width blocks sit side by side at the `lg:`
  breakpoint (Tailwind breakpoint class, matching the codebase's no-`matchMedia` convention). Below
  `lg:`, every block is full width regardless of its saved value. Module interleaving — the modules
  prop, per-module drag handles, the snap-lyrics control — was NOT restored; the file still performs
  no fetch of its own, with a new `onWidthChange` callback mirroring `onReorder`'s
  optimistic-update-and-revert contract. Re-skinned onto d9 tokens while in the file (30 old-token
  usages to zero).
- `components/catalogue/WorkPage.tsx` (deviation — see below): reconciles the saved layout against
  the live block list, derives `widthByBlockId`, and persists a width change through the existing,
  unmodified `app/api/works/[workId]/layout` PUT route.
- `components/catalogue/WorkPage.test.tsx`: the test that proved the hybrid grid was gone is
  superseded, not deleted — split into its own test (the tab-label test it was bolted onto keeps its
  six assertions untouched), with the original comment kept, a new comment naming D-30 and the
  reversal date, the grid-wrapper assertion flipped from absence to presence, and the other three
  absences (snap control, two drag handles) kept. Renamed to describe the new boundary.
- Repo-wide search for other copies of the four absence assertions (`data-writer-room-grid`,
  `Snap lyrics together`, `aria-label="Drag to move Versions"`, `aria-label="Drag to move Diary"`)
  found none outside `WorkPage.test.tsx` and `LyricsPad.tsx`/`LyricsPad.test.tsx` themselves.

## Task Commits

Each task was committed atomically:

1. **Task 1: Settle the layout schema's module-key question** - `ee90e879` (feat)
2. **Task 2: Rebuild half-width placement in LyricsPad** (includes the WorkPage.tsx deviation) - `c17f14f2` (feat)
3. **Task 3: Supersede the absence assertions, do not delete them** - `f5d7891c` (test)

**Plan metadata:** (this commit)

## Files Created/Modified

- `lib/catalogue/writer-room-layout.ts` - Module keys retired to a reconcile-time degrade; four dead exports removed
- `lib/catalogue/writer-room-layout.test.ts` - Rewritten to cover the six reconcile/parse behaviours the rebuild needs
- `components/catalogue/LyricsPad.tsx` - Width control + grid wrapper rebuilt; re-skinned onto d9 tokens; header corrected to name the reversal
- `components/catalogue/LyricsPad.test.tsx` - Width-rendering, mobile-override, and no-module-placement assertions added
- `components/catalogue/WorkPage.tsx` - **Deviation (Rule 2)**: wires the width callback through the existing layout PUT route
- `components/catalogue/WorkPage.test.tsx` - The hybrid-grid absence test superseded, split, and renamed

## Decisions Made

See `key-decisions` in frontmatter. In short: retire (not rescope) the module keys; degrade a
retired key at reconcile time rather than rejecting it at parse time; canonical lyric order always
wins over a saved layout's own order; delete the four dormant exports by name; and the width
toggle's active state is plain ink, not an accent.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 2 — missing critical functionality] `components/catalogue/WorkPage.tsx` wired, despite not being in the plan's `files_modified` list**

- **Found during:** Task 2.
- **Issue:** `42-18-PLAN.md`'s frontmatter lists exactly five files to modify
  (`lib/catalogue/writer-room-layout.ts` + its test, `LyricsPad.tsx` + its test,
  `WorkPage.test.tsx`), and its own verification section requires
  `app/api/works/[workId]/layout/route.ts` to stay unmodified. But Task 2's own action text
  instructs: *"Add a width callback prop. The parent calls the existing PUT."* `LyricsPad.tsx`'s
  stated discipline is that it performs no fetch of its own — so "the parent" can only mean
  `WorkPage.tsx`. Leaving `WorkPage.tsx` unwired would mean the new width control compiles, tests
  green, and does precisely nothing in production: pressing it would call a prop no one
  implemented. That is the exact "check that prints green while exercising nothing" failure mode
  this project's CLAUDE.md names explicitly, and it would also leave the plan's own first
  `must_haves.truths` line — *"the choice persists per viewer per work, and it survives a
  reload"* — simply false.
- **Fix:** Modified `WorkPage.tsx` to: (1) reconcile the server-loaded `roomLayout` prop against
  the live lyric-block list into `roomLayoutState`, re-reconciling whenever the live block set
  changes; (2) derive `widthByBlockId` from that state via `useMemo`; (3) implement
  `handleWidthChange`, which builds the next layout with `setWriterRoomItemWidth`, PUTs it to the
  existing `app/api/works/[workId]/layout` route (unmodified), and on success commits the new
  layout into state — mirroring `handleReorder`'s existing shape exactly. `WorkPage.tsx`'s own
  LAYOUT header comment and the `roomLayout` prop's doc comment were updated in place to describe
  the reversal rather than leaving them stating "WorkPage no longer reads or forwards it," which
  would have been stale and misleading the moment this change landed.
- **Files modified:** `components/catalogue/WorkPage.tsx` (beyond the plan's declared list).
- **Commit:** `c17f14f2` (bundled with Task 2's `LyricsPad.tsx` commit, since the two changes are
  one feature — the callback and its only real implementation).
- **Not done:** `app/(artist)/vault/works/[workId]/page.tsx` was NOT modified. It already imports
  and calls `parseWriterRoomLayout` and already passes the result as `WorkPage`'s `roomLayout`
  prop (both predate this plan, from when the hybrid grid was still wired) — nothing there needed
  to change for this rebuild. Confirmed by `npx tsc --noEmit` and the full test suite passing with
  that file untouched.

No Rule 1, 3, or 4 deviations occurred.

## Known Stubs

None. The width control is fully wired end to end (`LyricsPad` → `WorkPage` → the existing PUT
route → `work_room_layouts`); only the manual-only behaviours (pressing the control in a browser,
the real-viewport two-up layout, the phone collapse, surviving an actual page reload, and the
revert on a genuinely rejected PUT) are unverified by automation — see the "awaiting manual UAT"
list below, which matches what Task 2's own done-criteria asked to have named rather than tested.

## Threat Flags

None beyond what the plan's own threat register already covers (T-42-93 through T-42-97). No new
network endpoint, auth path, or schema change was introduced — the PUT route, its access
resolution, and migration 176 are all unmodified, confirmed by `git status` showing neither file
touched.

## Manual UAT still required (named per Task 2's done-criteria, not tested here — no jsdom in this repo)

- Pressing the width control toggles the affordance's label and active (ink) state.
- At a real `lg:` viewport, two half-width blocks visually sit side by side.
- Below `lg:`, every block collapses to one column regardless of its saved width.
- A chosen width persists across an actual page reload (end-to-end through
  `app/(artist)/vault/works/[workId]/page.tsx` → `WorkPage` → `work_room_layouts`).
- A rejected PUT (e.g. a simulated 403/500) reverts the optimistic width change in the UI and
  surfaces the error text under the pad.

## Issues Encountered

None beyond the files_modified deviation documented above. The worktree's `node_modules` symlink
(pre-existing, per this plan's own setup) was used as-is — not modified or replaced.

## User Setup Required

None — no external service configuration required.

## Verification Gate (full CI `validate` job, run in this worktree)

- `npm run security:migrations:verify` — PASS
- `npm run typecheck:strict` — clean (zero errors)
- `npm run lint` — clean (zero warnings, `--max-warnings=0`)
- `npm test -- --runInBand` — 737 suites / 9526 tests, all passing
- `npm run audit:gate` — clean, no active deferrals

## Next Phase Readiness

The width-placement feature is complete end to end. No downstream plan in this phase's
`affects` list depends on this one. Anyone re-reading `writer-room-layout.ts` should start at its
header for the module-key retirement reasoning before adding a seventh schema concept to it.

---
*Phase: 42-writer-s-room-room-shell*
*Completed: 2026-12-07*

## Self-Check: PASSED

All six modified files verified present on disk with the expected changes (`git status --short`
shows no deletions against `HEAD~3`). All three task commits (`ee90e879`, `c17f14f2`, `f5d7891c`)
verified present in `git log --oneline -5`. Full CI validate job re-run clean at write time.
