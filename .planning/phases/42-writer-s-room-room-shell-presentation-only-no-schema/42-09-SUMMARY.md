---
phase: 42-writer-s-room-room-shell
plan: 09
subsystem: ui
tags: [react, nextjs, dnd-kit, zod, supabase, d9]

requires:
  - phase: 42-writer-s-room-room-shell (plans 03, 04, 08)
    provides: "lib/catalogue/room-tab-order.ts schema + reconcile, d9 Tailwind tokens, migration 257 applied in production"
provides:
  - "WriterRoomTabs.tsx grown from a fixed three-item shell to an arbitrary-count one, in d9 chrome, with a supplied order and an optional badge"
  - "PUT /api/profile/writer-room-tab-order persisting the viewer's reconciled tab order"
  - "WriterRoomSongPanel.tsx, the Song tab's real explanatory panel (D-24)"
affects: ["42-17 (wiring the seven real tab items and onReorder)"]

tech-stack:
  added: []
  patterns:
    - "Reorder via one onReorder(order: string[]) callback prop — no fetch inside the shell, same discipline as LyricsPad.tsx"
    - "Drag wired on the desktop strip only (dnd-kit PointerSensor, no visible handle at rest); a custom platform-modifier-plus-arrow keyboard handler is wired on every tab button, including inside the mobile door, so it is reachable without a drag gesture"

key-files:
  created:
    - components/catalogue/WriterRoomSongPanel.tsx
    - components/catalogue/WriterRoomSongPanel.test.tsx
    - app/api/profile/writer-room-tab-order/route.ts
    - app/api/profile/writer-room-tab-order/route.test.ts
  modified:
    - components/catalogue/WriterRoomTabs.tsx
    - components/catalogue/WriterRoomTabs.test.tsx

key-decisions:
  - "The route validates with lib/catalogue/room-tab-order.ts's actual export, parseSavedRoomTabOrder — the plan's prose named a parseWriterRoomTabOrder function that doesn't exist in that file."
  - "dnd-kit's own KeyboardSensor is deliberately not registered; the platform-modifier-plus-arrow reorder is a standalone onKeyDown handler shared by every tab button, so plain arrow keys keep their ordinary meaning and the mobile door gets the same reorder path without any drag machinery."

requirements-completed: [WRM-18, WRM-20, WRM-22]

coverage:
  - id: D1
    description: "PUT /api/profile/writer-room-tab-order rejects unauthenticated, malformed, duplicate-key, and user-naming bodies, and persists+returns the reconciled order for a valid one"
    requirement: "WRM-18"
    verification:
      - kind: unit
        ref: "app/api/profile/writer-room-tab-order/route.test.ts"
        status: pass
    human_judgment: false
  - id: D2
    description: "WriterRoomTabs renders any number of items in d9 chrome, applies a supplied order, renders an optional badge, and offers drag (desktop) and keyboard (everywhere) reorder paths"
    requirement: "WRM-20"
    verification:
      - kind: unit
        ref: "components/catalogue/WriterRoomTabs.test.tsx"
        status: pass
    human_judgment: true
    rationale: "Static markup (no jsdom in this repo) proves initial render only — dragging a tab, the modifier-plus-arrow reorder, opening/closing the mobile door, and the focus ring are all named manual-only in the test file's own header and need a real browser."
  - id: D3
    description: "The Song tab renders a real explanatory panel rather than a ghost or an absence (D-24)"
    requirement: "WRM-22"
    verification:
      - kind: unit
        ref: "components/catalogue/WriterRoomSongPanel.test.tsx"
        status: pass
    human_judgment: false

duration: 55min
completed: 2026-12-06
status: complete
---

# Phase 42 Plan 09: Writer's Room tab shell — seven items, d9 chrome, reorder Summary

**WriterRoomTabs grows from a fixed three-item strip to an arbitrary-count index in d9's chrome, with drag (desktop) and platform-modifier-plus-arrow (everywhere) reorder calling one onReorder callback, a persistence route scoped to the session user, and a real Song-tab panel.**

## Performance

- **Duration:** ~55 min
- **Tasks:** 3 completed
- **Files modified:** 6 (4 created, 2 modified)

## Accomplishments
- `app/api/profile/writer-room-tab-order/route.ts` — a `PUT` that validates with the existing `lib/catalogue/room-tab-order.ts` schema, reconciles against the current tab-key enum, and writes through the service role scoped to `id = session user`, never an upsert
- `components/catalogue/WriterRoomTabs.tsx` reworked: d9 token chrome (`text-d9ink`/`text-d9mu`/`bg-d9sf`/`border-d9hair`, a 2px `bg-d9ac` active-tab underline), an `order` prop the component applies but never reconciles, an optional `badge` field the component only renders, drag reorder on the desktop strip via `@dnd-kit/sortable` with no visible handle at rest, and a platform-modifier-plus-arrow keyboard handler shared by every tab button (desktop strip and the inside-the-door row alike)
- `components/catalogue/WriterRoomSongPanel.tsx` — D-24's real panel, telling the viewer the Song builder lands in Phase 44, in voice-rule-compliant copy with no dashes
- `components/catalogue/WriterRoomTabs.test.tsx` rewritten: the two three-item-hardcoded tests now walk an arbitrary item count; new seven-item, order, badge, and d9-token assertions added; a five-item manual-only list named in the suite's own header

## Task Commits

1. **Task 1: The tab-order persistence route** — `d0250524` (feat)
2. **Task 2: The shell — d9 chrome, any number of items, drag and keyboard reorder** — `5580b244` (feat)
3. **Task 3: The Song panel, and rewriting the three-item tests** — `1b1328ab` (feat)

**Plan metadata:** this commit (docs: complete plan)

## Files Created/Modified
- `app/api/profile/writer-room-tab-order/route.ts` — PUT handler, session-scoped UPDATE via service role
- `app/api/profile/writer-room-tab-order/route.test.ts` — all five required behaviours plus a malformed-JSON case
- `components/catalogue/WriterRoomTabs.tsx` — d9 chrome, `order`/`onReorder`/`badge`, drag + keyboard reorder
- `components/catalogue/WriterRoomTabs.test.tsx` — rewritten three-item tests, new seven-item/order/badge/d9-chrome tests, manual-only list
- `components/catalogue/WriterRoomSongPanel.tsx` — the Song tab's real panel
- `components/catalogue/WriterRoomSongPanel.test.tsx` — renders real copy, no dashes, no roadmap date

## Decisions Made
- Used the actual exported name `parseSavedRoomTabOrder` (not the plan prose's `parseWriterRoomTabOrder`, which doesn't exist in `lib/catalogue/room-tab-order.ts`) — see Deviations.
- Persisted the full `{ version, order }` shape to `writer_room_tab_order`, not a bare array, so a future read through `parseSavedRoomTabOrder` round-trips the same shape the column's own comment (migration 257) describes.
- Kept dnd-kit's `KeyboardSensor` out of the sensors array entirely. The plan's required reorder keyboard shortcut is a platform-modifier chord, not dnd-kit's own pick-up-then-arrow gesture, and registering both would give plain arrow keys two competing meanings on the same button.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] The plan's action text names a function that doesn't exist**
- **Found during:** Task 1
- **Issue:** The plan says "Validate with `parseWriterRoomTabOrder` from `lib/catalogue/room-tab-order.ts`." That file exports `parseSavedRoomTabOrder`, not `parseWriterRoomTabOrder`. No function of the latter name exists anywhere in the repo.
- **Fix:** Used the actual export, `parseSavedRoomTabOrder`, which does everything the plan describes (strict shape validation, version literal, uniqueness via `superRefine`).
- **Files modified:** `app/api/profile/writer-room-tab-order/route.ts`
- **Verification:** `route.test.ts`'s six cases all pass against the real export.
- **Committed in:** `d0250524` (Task 1 commit)

**2. [Rule 1 - Bug] `grep -n 'resolveWorkAccess'` would have matched my own explanatory comment**
- **Found during:** Task 1
- **Issue:** The plan's done criteria requires `grep -n 'resolveWorkAccess' app/api/profile/writer-room-tab-order/route.ts` to return nothing, "and the comment states why." My first draft's comment named the helper literally, which would fail that exact grep.
- **Fix:** Rephrased the comment to describe the helper by what it does and where (`app/api/works/[workId]/layout/route.ts`) without spelling its identifier.
- **Files modified:** `app/api/profile/writer-room-tab-order/route.ts`
- **Verification:** `grep -n 'resolveWorkAccess' app/api/profile/writer-room-tab-order/route.ts` now exits 1 (no match).
- **Committed in:** `d0250524` (Task 1 commit)

**3. [Rule 1 - Bug] My own comment would have failed the plan's `matchMedia`/`useMediaQuery` grep**
- **Found during:** Task 2
- **Issue:** The done criteria requires `grep -cE 'matchMedia|useMediaQuery' components/catalogue/WriterRoomTabs.tsx` to return 0. The pre-existing header comment (carried over unchanged from before this plan) names both literally.
- **Fix:** Rephrased the comment to describe "a JS viewport-detection hook" instead of naming the two APIs, preserving the same meaning.
- **Files modified:** `components/catalogue/WriterRoomTabs.tsx`
- **Verification:** the grep now returns 0; `npm run lint` and `npm run typecheck:strict` still pass.
- **Committed in:** `5580b244` (Task 2 commit)

---

**Total deviations:** 3 auto-fixed (all Rule 1 — correcting a plan-prose/source mismatch or a self-defeating comment against the plan's own grep checks)
**Impact on plan:** None of these changed behavior or scope — all three were naming corrections needed to make the plan's own stated done-criteria greps pass truthfully.

## Issues Encountered
- `tsc --noEmit --noUnusedLocals --noUnusedParameters` initially rejected spreading dnd-kit's `DraggableAttributes`/listener map into a `Record<string, unknown>`-typed prop. Fixed by importing the real `DraggableAttributes` and `SyntheticListenerMap` types from `@dnd-kit/core` instead of widening to `Record<string, unknown>`.

## User Setup Required
None — no external service configuration required. Migration 257 (the `writer_room_tab_order` column this route writes) was already applied in production by 42-08.

## Next Phase Readiness
- `42-17-PLAN.md` can wire the seven real tab items, read `writer_room_tab_order` in its existing server-side parallel pass, and pass `order`/`onReorder`/`badge` straight through to this shell.
- `components/catalogue/WorkPage.tsx` is untouched by this plan, as the plan's own verification requires.
- No migration work remains for this plan; the only schema dependency (257) was applied before this plan started.

---
*Phase: 42-writer-s-room-room-shell*
*Completed: 2026-12-06*

## Self-Check: PASSED
All six created/modified files exist on disk; all three task commit hashes (d0250524, 5580b244, 1b1328ab) are present in git log.
