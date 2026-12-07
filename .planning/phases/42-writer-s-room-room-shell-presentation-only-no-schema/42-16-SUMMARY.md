---
phase: 42-writer-s-room-room-shell
plan: 16
subsystem: ui
tags: [react, nextjs, tailwind, d9-palette, writer-room]

requires:
  - phase: 42-writer-s-room-room-shell
    provides: "42-04's d9 colour/radius tokens (d9bg/d9sf/d9ink/d9mu/d9ac/d9ac2/d9hair, d9r/d9sq) and 42-13's RoomStream component (not wired here, but the visual sibling)"
provides:
  - "RoomComposer — the one always-present composer (D-06), five ways in: type, mic, file, lyrics, note"
  - "RoomHero — the first-visit tiles that name their destination tab and open in place (D-08)"
  - "Retirement of ComposerCard/ComposerCardEmptyState and the four-verb card model"
affects: ["42-17 (assembles the six-tab index, wires RoomStream, the reorder, the hero's two-part callback into a real tab, and the message_posted realtime event end to end)"]

tech-stack:
  added: []
  patterns:
    - "One persistent-chrome component, mounted once below the panel container, rather than once per tab — stated explicitly in the component's own header so a future reader does not reintroduce per-tab mounting"
    - "A two-part callback payload ({ action, tabKey }) for 'start this and light that tab together', so a caller cannot do one half without the other"

key-files:
  created:
    - components/catalogue/RoomComposer.tsx
    - components/catalogue/RoomComposer.test.tsx
    - components/catalogue/RoomHero.tsx
    - components/catalogue/RoomHero.test.tsx
  modified:
    - components/catalogue/WorkPage.tsx
    - components/catalogue/WorkPage.test.tsx

key-decisions:
  - "ComposerCard.tsx and ComposerCard.test.tsx were deleted outright, not superseded in place — nothing else imports them, and the supportsCapture production assertion moved to RoomComposer.test.tsx"
  - "RoomHero ships three tiles, not four — Add audio folds into the Hum tile (same capture-unsupported degrade the retired card already performed) so every tile maps to exactly one distinct destination tab; Add audio stays reachable as its own, always-present RoomComposer affordance instead"
  - "RoomComposer's message POST goes through /api/works/[workId]/messages (migration 258's route, already built) and calls router.refresh() on success. No realtime broadcast was added — message_posted end-to-end ownership moved to 42-17 per the amended frontmatter there, and this plan's own prompt named that boundary explicitly"
  - "RoomHero's 'lyrics' destination has no real WriterRoomTabs tab to light yet (the lyric canvas still lives below the tabs, per 42-17-PLAN.md's own note) — WorkPage's handleRoomHeroTileActivate treats 'lyrics' as a no-op for tab-lighting and relies on the action itself (scrollToLyrics) to take the visitor there; 'takes' and 'notes' light the real tab"
  - "Carried the composer-first-order inversion forward as a RENAMED test rather than deleting it, with the d9 citation and D-06 in its own comment, per the standing rule this phase earned from the dead-broadcast-event incident"

requirements-completed: [WRM-05, WRM-06]

coverage:
  - id: D1
    description: "RoomComposer renders once per room with all five affordances (type, mic, file, lyrics, note), degrading the mic to upload when capture is unsupported, no fetch inside the component itself"
    requirement: "WRM-05"
    verification:
      - kind: unit
        ref: "components/catalogue/RoomComposer.test.tsx — all 7 tests"
        status: pass
    human_judgment: false
  - id: D2
    description: "RoomHero replaces ComposerCardEmptyState for the first visit: three tiles, each naming its destination tab, each tile's tap carrying both the action and the tab key in one payload; capture-unsupported degrade preserved; no gradient"
    requirement: "WRM-06"
    verification:
      - kind: unit
        ref: "components/catalogue/RoomHero.test.tsx — all 8 tests"
        status: pass
    human_judgment: false
  - id: D3
    description: "WorkPage wires both components in: RoomHero on the empty-state branch, RoomComposer rendered once below the panel container regardless of isEmpty or active tab; ComposerCard is gone from the file; triggerAddAudio keeps its name and gains two new live call sites"
    requirement: "WRM-05"
    verification:
      - kind: unit
        ref: "components/catalogue/WorkPage.test.tsx — full suite (50 tests)"
        status: pass
      - kind: other
        ref: "grep -c 'triggerAddAudio' components/catalogue/WorkPage.tsx (4: definition + 2 call sites + 1 comment) and grep -c 'ComposerCard' components/catalogue/WorkPage.tsx (0)"
        status: pass
    human_judgment: false
  - id: D4
    description: "Visual read at a real viewport: the composer's tail corner reading as part of the thread, the hero reading as an invitation, d9's radius/colour values rendering as intended"
    verification: []
    human_judgment: true
    rationale: "No jsdom and no real browser in this repo's test environment (testEnvironment: 'node') — every visual/interactive claim here is static-markup-provable at best (class strings present) and genuinely needs a browser pass, listed by name in each component's own 'manual-only behaviours' comment."

duration: ~70min
completed: 2026-12-06
status: complete
---

# Phase 42 Plan 16: Writer's Room room shell — RoomComposer and RoomHero Summary

**Replaced the four-verb ComposerCard with one always-present RoomComposer (five ways in, one instance per room) and swapped ComposerCardEmptyState for RoomHero (three first-visit tiles that each name and open their destination tab), retiring the card entirely from WorkPage.**

## Performance

- **Duration:** ~70 min
- **Tasks:** 3
- **Files modified:** 6 (2 created + 2 created, 2 modified, 2 deleted)

## Accomplishments

- `RoomComposer.tsx` — d9's composer in the measured geometry (18/18/18/4 radius, 34px mic circle), carrying type/mic/file/lyrics/note, with the exact placeholder "Hum it, type it, drop a take." and the `supportsCapture` degrade preserved
- `RoomHero.tsx` — three tiles (Hum/Upload → Takes, Write a line → Lyrics, Leave a note → Notes), each tap carrying both the action and the destination tab key in one payload, no gradient
- `WorkPage.tsx` — `RoomHero` on the empty-state branch, `RoomComposer` rendered exactly once below the panel container (outside `writerRoomTabItems`, so it survives a tab change); `ComposerCard`/`ComposerCardEmptyState` fully removed; `triggerAddAudio` unchanged at its definition, now reached from two new call sites
- A `postRoomMessage` handler wired to the already-existing `/api/works/[workId]/messages` route (migration 258) with a `router.refresh()` on success — the composer's "type" affordance actually posts, without reaching into the realtime half this plan explicitly does not own
- `ComposerCard.tsx` and `ComposerCard.test.tsx` deleted; the `supportsCapture` production-browser assertion survives in `RoomComposer.test.tsx`
- Three `WorkPage.test.tsx` tests rewritten per the plan: the composer sentinel, the renamed/inverted 005-C ordering test (with its own citation of d9's layout and D-06), and the empty-state gradient count (1 → 0, per palette decision 3)

## Task Commits

Each task was committed atomically:

1. **Task 1: RoomComposer** - `74ac9282` (feat)
2. **Task 2: RoomHero** - `361f138e` (feat)
3. **Task 3: Retire the card, keep add-audio alive, rewrite the tests** - `be76e668` (feat)

## Files Created/Modified

- `components/catalogue/RoomComposer.tsx` - d9's always-present composer, five affordances
- `components/catalogue/RoomComposer.test.tsx` - static-markup suite, 7 tests
- `components/catalogue/RoomHero.tsx` - first-visit tiles naming their destinations
- `components/catalogue/RoomHero.test.tsx` - static-markup suite, 8 tests
- `components/catalogue/WorkPage.tsx` - swapped the renders, added `postRoomMessage` and `handleRoomHeroTileActivate`, removed `ComposerCard` import and both call sites
- `components/catalogue/WorkPage.test.tsx` - 3 tests rewritten, rest untouched
- `components/catalogue/ComposerCard.tsx` - deleted
- `components/catalogue/ComposerCard.test.tsx` - deleted

## Decisions Made

- **ComposerCard retirement: deleted, not superseded.** Confirmed via `grep -rln "from '\./ComposerCard'"` that only its own test imported it — nothing else in the tree depended on the module, so there is no superseding-header file left behind to confuse a future reader.
- **Three hero tiles, not four.** `RoomHero.test.tsx` asserts tile count equals distinct-destination count, which only holds if no two tiles share one. Add audio and Hum both resolve to Takes, so Add audio folds into the Hum tile (exactly the degrade the retired card already performed for capture-unsupported browsers) and stays reachable as its own RoomComposer affordance instead — satisfying the plan's own truth that "Add audio is still reachable after the four-verb card is gone."
- **No gradient on RoomHero**, per the binding CLAUDE.md/CONTEXT.md palette rule and the project's own Decision 3 (2026-12-05): d9 has zero gradients and its own primary button is an ink inversion, not a fill. This required updating a pre-existing `WorkPage.test.tsx` test ("still spends exactly one gradient on the empty state") to expect zero instead of one — documented below as a deviation.
- **`postRoomMessage` POSTs and refreshes; no realtime broadcast.** The plan's own header is explicit that `message_posted` end-to-end belongs to `42-17`, per the cross-plan handoff rule this phase earned from the Wave 4 dead-broadcast-event incident. Building only the POST half here (with its own effectful consumer — the page refresh, in the same browser) is a complete, self-contained slice on its own terms; it is not half of a cross-plan event.
- **`handleRoomHeroTileActivate` treats 'lyrics' as a no-op for tab-lighting.** There is no real `WriterRoomTabs` entry for Lyrics yet (`42-17-PLAN.md` records the lyric canvas as still living below the tabs) — lighting a tab that does not exist would be wrong, so only 'takes' and 'notes' map to a real tab key; 'lyrics' relies on `scrollToLyrics` alone, same as the retired card.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Updated a pre-existing gradient-count test that the binding no-gradient rule invalidates**
- **Found during:** Task 3 (retiring ComposerCard)
- **Issue:** `WorkPage.test.tsx`'s `'still spends exactly one gradient on the empty state...'` test asserted exactly one `bg-grad` match, counting `ComposerCardEmptyState`'s own primary-action gradient. CLAUDE.md's binding design rule ("No gradients. Palette decision 3 retired them") and `RoomHero`'s own no-gradient design mean that count is now 0, not 1. Leaving the test as written would have made the suite red the moment `RoomHero` replaced the old component — not a plan defect, but a necessary consequence of this plan correctly following the binding rule.
- **Fix:** Renamed the test to `'spends no gradient on the empty state...'`, changed the expected length to 0, and rewrote the comment to cite palette decision 3 and point at the sibling `'spends NO gradient on the default render'` test's own reasoning, so a future reader sees why the number changed rather than assuming a regression.
- **Files modified:** `components/catalogue/WorkPage.test.tsx`
- **Verification:** `npm test -- --runInBand` — full suite green (9,512 tests)
- **Committed in:** `be76e668` (Task 3 commit)

**2. [Rule 1 - Bug] Fixed a double-match in the new composer-presence assertion**
- **Found during:** Task 3, first run of the rewritten ordering test
- **Issue:** `RoomComposer`'s placeholder string appears twice in markup (once as the `placeholder` attribute, once as `aria-label`, both intentionally carrying the same accessible text). The first draft of the "exactly once" assertion matched the bare string and found 2.
- **Fix:** Narrowed the match to the `<input ... placeholder="...">` tag itself, which is genuinely singular, with a comment explaining why the bare string match would over-count.
- **Files modified:** `components/catalogue/WorkPage.test.tsx`
- **Verification:** Test passes; confirmed by re-running the full suite.
- **Committed in:** `be76e668` (Task 3 commit)

---

**Total deviations:** 2 auto-fixed (both Rule 1, both test corrections required by the binding no-gradient rule and an accurate single-input assertion — no scope creep, no production-code deviation beyond what the plan itself specified).
**Impact on plan:** Both fixes keep the test suite honest about the actual (correct) behavior rather than preserving a now-false assertion.

## Issues Encountered

None beyond the two deviations above.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

- `RoomComposer` and `RoomHero` exist and are unit-tested in isolation; `42-17` can import and wire them into the real six-tab index, the reorder, and `RoomStream`.
- `RoomHero`'s `onTileActivate` payload shape (`{ action, tabKey }`) is ready for `42-17` to wire against the real `WriterRoomTabs` once Lyrics also has a tab key, if that ever lands.
- `postRoomMessage` is a working, self-contained POST-and-refresh; `42-17` owns adding the `message_posted` broadcast (producer, transport, validation, consumer, evidence — all six parts, per the standing rule) on top of it, not instead of it.
- `triggerAddAudio` is confirmed to have exactly its original two live call sites after the swap (`grep -c` in the done-criteria check), so Add audio was never orphaned.

## Self-Check: PASSED

All created files found on disk (`RoomComposer.tsx`, `RoomComposer.test.tsx`, `RoomHero.tsx`, `RoomHero.test.tsx`). All three task commit hashes (`74ac9282`, `361f138e`, `be76e668`) found in `git log --oneline --all`.

---
*Phase: 42-writer-s-room-room-shell*
*Completed: 2026-12-06*
