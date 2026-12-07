---
phase: 42-writer-s-room-room-shell
plan: 17
subsystem: ui
tags: [react, nextjs, supabase, realtime, d9-palette, writer-room]

requires:
  - phase: 42-writer-s-room-room-shell
    provides: "42-09 through 42-13's RoomStream/TakeBrowser/RoomTodos/RoomDock/WriterRoomSongPanel components, 42-16's RoomComposer/RoomHero, and migrations 256-261 (applied by 42-08)"
provides:
  - "The assembled Writer's Room index: six tab items (Room/stream, Takes, Diary, ToDos, Song, plus the preserved Notes tab) wired into WorkPage.tsx, fed by one more projection of the server page's existing parallel pass"
  - "The message_posted live-hint slice, end to end: producer (postRoomMessage's broadcast), transport (WriterRoomPresence's sixth registration), validation (normalizeCollaborationHint), consumer (handleLiveHint's router.refresh), and the re-raised pin-guard allowlist"
  - "A real fix to TakeBrowser's dead unresolvedAudioByVersion prop"
affects: ["42-18 (lyric half-width rebuild, depends on this plan)", "42-19/42-20 (Splits tab, deliberately not wired here)"]

tech-stack:
  added: []
  patterns:
    - "A server page's second, service-role Promise.all is the right place for a presentation-only, no-grant column read (the tab order), alongside the existing idea-origin reads"
    - "A diary row's already-computed playback fields (DiaryFeedEntry[i]) are zipped onto the stream's own loose row shape rather than re-derived a second time"

key-files:
  created: []
  modified:
    - "app/(artist)/vault/works/[workId]/page.tsx"
    - "components/catalogue/WorkPage.tsx"
    - "components/catalogue/WorkPage.test.tsx"
    - "types/catalogue.ts"
    - "lib/catalogue/room-collaboration.ts"
    - "lib/catalogue/room-collaboration.test.ts"
    - "components/catalogue/WriterRoomPresence.tsx"
    - "__tests__/writer-room-private-pins.test.ts"
    - "__tests__/writer-room-timed-track-comments-api.test.ts"
    - "components/catalogue/TakeBrowser.tsx"
    - "components/catalogue/TakeBrowser.test.tsx"

key-decisions:
  - "Notes (StudioNotes' whole-song threads) is KEPT as a seventh tab slot, beyond the six canonical ROOM_TAB_KEYS minus Splits. Flagged as an open question for the owner — see 'Open Question' section below, not a silent call."
  - "Lyrics stays below the canvas, not moved into the tab index — the plan's own escape clause ('if moving it into the index is more than a prop move, leave it where it is') was exercised. Moving the writing surface's locks/comments/suggestions state into a tab is a restructuring job, not this plan's."
  - "TakeBrowser's unresolvedAudioByVersion prop was declared in its type but never destructured or rendered — fixed in this plan (Rule 1/2: a bug this plan's own integration made visible for the first time), wiring it into ArchivedSection so an archived take's unresolved comments still surface, matching the retired VersionsList's own behaviour."
  - "TakeBrowser's ArchivedSection still has no download link for an archived take (VersionsList had one). Documented as a discovered gap, NOT fixed — it is a feature addition, not a wire-the-already-declared-prop fix, and TakeBrowser.tsx is otherwise out of this plan's file scope."
  - "The share-links route (/api/works/[workId]/versions/[versionId]/share-links) that 42-14/42-15 were to build does not exist yet — those plans are unexecuted and are not in this plan's depends_on. TakeBrowser's liveLinks/onRevokeLiveLink props were left unwired (both optional); the Takes tab simply renders without a live-links section for now."
  - "RoomDockTake (snake_case, Pick<WorkVersion,...>) is adapted from VersionCardData (camelCase) in WorkPage.tsx rather than widening RoomDock.tsx's own prop, which this plan does not otherwise touch."

requirements-completed: [WRM-01, WRM-15, WRM-18, WRM-20]
---

# Phase 42 Plan 17: Writer's Room room shell — the six-item index Summary

Assembled the Room: the server page's existing parallel pass now also projects the stream, Takes
runs through TakeBrowser instead of the retired VersionsList, ToDos and Song are real tabs, the
composer and the transport dock each render once outside the panel, the tab order persists and
reverts on failure, and the message_posted live hint ships complete end to end (producer,
transport, validation, consumer, re-raised guard) after Wave 4 shipped it dead.

## What shipped

### Task 1 — the server page's one more projection
`app/(artist)/vault/works/[workId]/page.tsx`'s existing `Promise.all` now also reads
`work_room_messages` and `work_room_tasks` through the request-scoped client (so migrations 258's
owner-or-member policy and 259's two-disjunct policy both apply — no belt-and-braces filter was
added here). The viewer's `writer_room_tab_order` is read in the existing second, service-role
`Promise.all` (alongside the idea-origin reads), after access is resolved, then reconciled via
`reconcileRoomTabOrder`. `projectRoomStream()` builds the unified feed from the diary rows (reusing
each diary entry's already-signed `playbackUrl`/`playbackDurationSeconds` rather than re-deriving
them), the messages, and the tasks. `is_keeper` was added to `types/catalogue.ts`'s `WorkVersion`
and threaded into `VersionCardData`.

### Task 2 — WorkPage's six-item index
`writerRoomTabItems` now assembles: **Room** (`RoomStream`, fed `streamRows`), **Takes**
(`TakeBrowser`, replacing the deleted `VersionsList`/`workingTakeFirst` call — `lib/catalogue/
take-workflow.ts` and its three tests are untouched), **Diary** (unchanged), **Notes** (kept —
see Open Question below), **ToDos** (`RoomTodos`, badge read from `partitionRoomTodos`, never
recomputed), and **Song** (`WriterRoomSongPanel`). `RoomComposer` and the new `RoomDock` each
render exactly once, outside the panel container. The tab reorder PUTs to
`/api/profile/writer-room-tab-order`, optimistic with revert on a non-OK response (same shape as
`LyricsPad`'s own `onReorder`). The keeper toggle PATCHes the version route's `{ isKeeper }`
branch; the stream's delete affordance DELETEs `/api/works/[workId]/messages/[messageId]`.

### The amendment — message_posted, all six parts
| part | file:line |
|---|---|
| producer | `components/catalogue/WorkPage.tsx` — `postRoomMessage()` broadcasts `message_posted` with `{ messageId: body.data.id }` after a successful POST |
| transport | `components/catalogue/WriterRoomPresence.tsx` — `LiveEvent` widened, `channel.on('broadcast', { event: 'message_posted' }, ...)` registered, `broadcast()`'s payload union widened to include `{ messageId: string }` |
| validation | `lib/catalogue/room-collaboration.ts` — `normalizeCollaborationHint()` validates `messageId` as a UUID for kind `'message_posted'`; `CollaborationHint` gained the variant |
| consumer | `components/catalogue/WorkPage.tsx` — `handleLiveHint`'s parameter type widened (property-type signature preserved, per the lint rule) to include `'message_posted'`, branch calls `router.refresh()` |
| sender refresh | `components/catalogue/WorkPage.tsx` — `postRoomMessage()`'s own `router.refresh()` call, unconditional (does not depend on hearing its own broadcast; the channel is `self: false`) |
| evidence | `lib/catalogue/room-collaboration.test.ts` (validator), `__tests__/writer-room-private-pins.test.ts` (transport — allowed-event list, re-raised in the SAME change as the real sender/consumer, never before), `WriterRoomPresence.test.tsx` (unchanged, already anticipated the sixth event in its header comment) |

The payload carries a message id only, never the body — the database-backed refresh supplies the
authoritative row, same rule the other five events follow.

### Task 3 — the room's own tests
`WorkPage.test.tsx` now asserts: six tab labels present (Room/Takes/Diary/Notes/ToDos/Song) and
Splits absent; a supplied tab order renders in that order; the ToDos badge reads from
`partitionRoomTodos` with a fixture where a naive recount would give 4 instead of the correct 3;
the composer renders exactly once with a non-default active tab; `RoomDock` renders exactly once;
the stream renders its rows and a `kind: 'comment'` fixture row never appears (RoomStream's own
second, defence-in-depth filter); `TakeBrowser` mounts under Takes and the retired `VersionsList`'s
distinctive empty copy ("No takes yet.") never appears anywhere. Several pre-existing tests were
updated to match TakeBrowser's real rendering model (working take expanded, every other row
collapsed to label-only) rather than VersionsList's old flat-list-of-players model.

## Open Question for the owner — the Notes tab

`lib/catalogue/room-tab-order.ts`'s `ROOM_TAB_KEYS` (the canonical index CONTEXT.md names) is
`stream, takes, lyrics, diary, splits, todos, song` — seven keys, and **Notes was never one of
them**. This plan's objective literally says "Make it six... minus Splits," which maps exactly to
that seven-key list. Removing Notes from the index would have been the literal reading.

I kept it instead, because removing it would have silently broken two things this plan is not
instructed to touch: `RoomComposer`'s and `RoomHero`'s existing "Leave a note" verb (both say
"Lands in Notes" in their own copy) and the `highlightedStudioNoteId` notification deep link —
both of which would become no-ops (setting `writerRoomActiveTab` to a key with no matching tab) if
the tab item were removed, and several existing tests (lines asserting the Notes tab's active/
hidden state) depend on it still existing. Deleting a shipped, notification-deep-linked feature by
inference from an item count felt like exactly the kind of unilateral call these instructions warn
against making. This is flagged here for the owner to rule on, not resolved by me: either Notes
gets added to `ROOM_TAB_KEYS` properly (making the index eight, or folding Splits consideration
differently), or a future plan retires it deliberately, rewiring the composer/hero verb and the
notification deep link in the same change.

## Known gaps (documented, not fixed)

- **TakeBrowser's ArchivedSection has no download link.** `VersionsList` offered one for an
  archived take; `TakeBrowserRow.downloadUrl` exists but `ArchivedSection` never renders an anchor
  for it. Not fixed here — it is a feature addition to a file outside this plan's scope, not a
  wire-the-already-declared-prop fix (unlike the `unresolvedAudioByVersion` fix below).
- **Live share links are not wired into the Takes tab.** The share-links route
  (`app/api/works/[workId]/versions/[versionId]/share-links/route.ts`) that 42-14/42-15 were
  supposed to build does not exist — those plans have no SUMMARY and are not in this plan's
  `depends_on`. `TakeBrowser`'s `liveLinks`/`onRevokeLiveLink` props are both optional and were
  left unset.

## Fixed along the way (Rule 1/2)

- **`TakeBrowser.tsx`'s `unresolvedAudioByVersion` prop was dead.** Declared in `TakeBrowserProps`
  and passed by this plan's own wiring, but never destructured in the component's own function
  signature — an archived take's unresolved audio comments silently never surfaced, where
  `VersionsList` used to show them. Fixed by threading the prop into `ArchivedSection`, which now
  renders the count exactly as `VersionsList` did. Covered by a new test in `TakeBrowser.test.tsx`.

## Self-Check: PASSED

- `app/(artist)/vault/works/[workId]/page.tsx` — FOUND
- `components/catalogue/WorkPage.tsx` — FOUND
- `components/catalogue/TakeBrowser.tsx` — FOUND
- Commits `20e087c2`, `0c12c9e0`, `6d72cb28`, `db49600f`, `01bcec1b` — all FOUND in `git log --oneline`

## Verification

```
npm run security:migrations:verify   PASS
npm run typecheck:strict             PASS (0 errors)
npm run lint                         PASS (0 warnings)
npm test -- --runInBand              PASS (737 suites / 9520 tests)
npm run audit:gate                   PASS (clean — no active deferrals)
npm run marketing:verify             PASS
```
