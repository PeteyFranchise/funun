---
phase: 42-writer-s-room-room-shell
plan: 13
subsystem: catalogue (Writer's Room)
tags: [writers-room, presence, realtime, transport, d9]
requires: [42-04, 42-08]
provides: [RoomDock, presence-pill, sixth-broadcast-event]
affects: [42-17]
tech-stack:
  added: []
  patterns:
    - "Play-state ownership stays in lib/catalogue/take-transport.ts's module-level registry; components read it (activePlayerId/isActivePlayer) and call claimActivePlayer/releaseActivePlayer rather than mirroring playback into local state."
    - "Method-shorthand callback prop signatures (onLiveHint?(event, payload): void) where bivariant parameter checking is needed to keep a widened union assignable to an existing, unmodified caller."
key-files:
  created:
    - components/catalogue/RoomDock.tsx
    - components/catalogue/RoomDock.test.tsx
  modified:
    - components/catalogue/WriterRoomPresence.tsx
    - components/catalogue/WriterRoomPresence.test.tsx
    - __tests__/writer-room-private-pins.test.ts
decisions:
  - "RoomDock ships with exactly one RoomDockMode value ('take'), guarded by a type-level exhaustiveness check in its test, so Phase 43's second mode is representable without being dead generality today."
  - "WriterRoomPresence gained a test-only initialExpanded prop (default false) because this repo has no jsdom, so a click cannot be simulated to reach the expanded grid in a static-markup test — the same constraint HumFirstMoment.test.tsx documents."
  - "writer-room-private-pins.test.ts's pinned broadcast-registration count moved from 5 to 6, since this plan's sixth registration (message_posted) is the one new, authorized capability that test exists to catch regressions against."
metrics:
  duration: "~1 session"
  completed: 2026-12-06
status: complete
---

# Phase 42 Plan 13: Writer's Room room shell -- RoomDock and presence pill Summary

Built the room's two pieces of persistent chrome -- a docked transport that
reads play state from `take-transport.ts`'s existing registry rather than
inventing a second authority, and a presence pill that collapses the
previous full card while keeping the connection indicator always visible --
plus a sixth broadcast event so the stream can carry a live hint over the
channel that was already authorized to carry it.

## What was built

**`components/catalogue/RoomDock.tsx`** -- a persistent bottom bar with an
explicit `RoomDockMode` discriminator carrying exactly one legal value,
`'take'`, in this phase. It reads `activePlayerId()` / `isActivePlayer()`
and calls `claimActivePlayer()` / `releaseActivePlayer()` from
`lib/catalogue/take-transport.ts` rather than mirroring play state into
`useState`, a reducer, or a context provider -- that module is already the
single-active-player authority, and `releaseActivePlayer` is deliberately a
no-op unless the caller's id currently holds the claim. The dock renders
the take supplied as a prop (the room decides which take is current, wired
later by `42-17-PLAN.md`) or an honest empty state when there is none. No
bar, tempo, metre, or key readout ships -- those are Phase 43/44, and the
mode union's single member is asserted at the type level in the test so a
second value added without updating that assertion fails to compile.

**`components/catalogue/WriterRoomPresence.tsx`** -- collapsed the previous
full-card presentation (heading, promise line, connection indicator, avatar
row) into a pill that opens on click into the avatar grid, reclaiming
vertical space on every visit. The connection indicator stays visible while
collapsed -- the one fact that matters while the pill is shut. Re-skinned
to d9 tokens (`d9ink`/`d9mu`/`d9sf`/`d9hair`/`d9ac2`) throughout, replacing
the old `lavdim`/`card`/`lav` palette. No add-to-room affordance exists in
either state; that stays in `WorkRoster.tsx` per D-23, and the component's
comment restates why: presence shows who is here, the roster changes
membership, and nobody present can be removed from a presence widget. The
promise line lost its em dash per the 2026-10-11 voice rule, without
weakening the commitment itself: "Creative context only. No keystrokes, no
productivity tracking."

Added a sixth broadcast event, `message_posted`, registered on the
unchanged `writers-room:${workId}:presence` topic and forwarded to the
live-hint ref the same way the other five are. The component documents why
a new topic was not created: `writer_room_topic_work_id` (migration
143:5-15) is IMMUTABLE and returns the work id only for a topic matching
this exact presence form, else NULL, and `realtime.messages`' RLS policies
(migration 144:186-221) deny on NULL -- so reusing this topic is the
authorized path. It also documents why `postgres_changes` was rejected:
only `dm_messages` and `notifications` sit in the `supabase_realtime`
publication (migrations 014, 036), so that path costs its own publication
migration.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] `WorkPage.tsx` broke typecheck when `LiveEvent` widened**

- **Found during:** Task 2, after adding `message_posted` to the broadcast
  event union.
- **Issue:** `WriterRoomPresence`'s `onLiveHint` prop was an arrow-function
  property type. Widening its event parameter to include `message_posted`
  made `WorkPage.tsx`'s existing `handleLiveHint` (typed over the original
  five events) no longer assignable under `strictFunctionTypes`
  contravariant checking -- `error TS2322`. The plan's own verification
  section requires `WorkPage.tsx` to stay unmodified.
- **Fix:** Changed `onLiveHint` to method-shorthand syntax
  (`onLiveHint?(event, payload): void`), which TypeScript checks
  bivariantly, restoring assignability without touching `WorkPage.tsx`.
- **Files modified:** `components/catalogue/WriterRoomPresence.tsx`
- **Commit:** `97f98f31`

**2. [Rule 1 - Bug] A pinned test asserted the old broadcast count**

- **Found during:** full `npm test` run after Task 2.
- **Issue:** `__tests__/writer-room-private-pins.test.ts` pins the presence
  channel's broadcast-registration count at exactly 5 as a regression guard
  against a pin event silently riding the channel. This plan's sixth,
  explicitly authorized registration (`message_posted`) correctly tripped
  that guard.
- **Fix:** Re-pinned the count to 6 and kept the "no event name contains
  'pin'" assertion, which still passes -- the guard still catches a
  seventh, pin-shaped addition.
- **Files modified:** `__tests__/writer-room-private-pins.test.ts`
- **Commit:** `97f98f31`

### Test-only additions

`WriterRoomPresence` gained an `initialExpanded?: boolean` prop (default
`false`) solely so the static-markup test suite can assert what the
expanded avatar grid renders -- this repo has no jsdom (documented in
`HumFirstMoment.test.tsx`), so a click cannot be simulated in a test to
reach that state. No production call site should ever pass anything but the
default.

## Verification

- `npm run security:migrations:verify` -- PASS
- `npm run typecheck:strict` -- PASS, zero errors
- `npm run lint` (full repo, `--max-warnings=0`) -- PASS, zero warnings
- `npm test -- --runInBand` -- 727 suites, 9422 tests, all passing
- `npm run audit:gate` -- clean, no active deferrals
- `grep -c 'writers-room:' components/catalogue/WriterRoomPresence.tsx` -- `1`
- `grep -cE 'useState|useReducer|createContext' components/catalogue/RoomDock.tsx` -- `0`
- `git diff --stat` on `components/catalogue/WorkRoster.tsx` and
  `components/catalogue/WorkPage.tsx` -- empty; both unmodified

## Known Stubs

None. `RoomDock`'s empty state ("No working take yet. Add one in Takes to
play it here.") is an intentional, honest absence state, not a stub -- it
renders only when `take` is `null`, and `42-17-PLAN.md` is the plan that
wires a real `take` prop from the room's working take.

## Self-Check: PASSED

- `components/catalogue/RoomDock.tsx` -- FOUND
- `components/catalogue/RoomDock.test.tsx` -- FOUND
- `components/catalogue/WriterRoomPresence.tsx` -- FOUND (modified)
- `components/catalogue/WriterRoomPresence.test.tsx` -- FOUND (modified)
- `__tests__/writer-room-private-pins.test.ts` -- FOUND (modified)
- `fa09ce2b` -- FOUND in `git log --oneline`
- `97f98f31` -- FOUND in `git log --oneline`
