# Phase 42 closeout: Writer's Room tab-key fix

Fixes the three-way `ROOM_TAB_KEYS` / `WorkPage.tsx` render / `RoomHero.tsx`
union mismatch identified by external review, exactly per the ruling. No
redesign, no migration.

## The corrected canonical list

`lib/catalogue/room-tab-order.ts`'s `ROOM_TAB_KEYS` is now exactly the six
tabs `WriterRoomTabs` renders, in canonical order:

```ts
export const ROOM_TAB_KEYS = ['stream', 'takes', 'diary', 'notes', 'todos', 'song'] as const
```

- **`notes` added.** It was always a real tab in `WorkPage.tsx`'s
  `writerRoomTabItems` but had never been added to `ROOM_TAB_KEYS`, so
  `reconcileRoomTabOrder` dropped it from every saved order on every read
  — a user's reordered `notes` position could never survive a reload.
- **`lyrics` removed.** It is a persistent writing canvas
  (`<LyricsPad>`, `WorkPage.tsx:1987`) rendered after `<WriterRoomTabs>`
  and outside its panel container — a real destination, but never a
  reorderable tab. Keeping it in the key list meant every reconciled
  order appended a phantom entry nothing renders.
- **`splits` removed.** Deferred (42-19/42-20's gate) before the key list
  was last edited; it stayed behind as the same kind of phantom entry.

`ROOM_TAB_ORDER_VERSION` stays `1`. This is a reconciliation correction,
not a schema change — bumping the version would fail every existing saved
preference to parse (the schema is `.strict()` on `version`) and reset it
to the default wholesale, which is strictly worse than letting
`reconcileRoomTabOrder` correct it in place on the next read. No
migration, no backfill: a pre-fix saved order self-corrects the first time
`reconcileRoomTabOrder` runs against it (verified by the new
"migrates a pre-fix saved order" test in `room-tab-order.test.ts` and the
route-level equivalent in `route.test.ts`).

## The RoomHero drift (not in the original ruling, handled anyway)

`RoomHero.tsx`'s tile union, `RoomHeroDestinationTab`, was hand-typed as
`'takes' | 'lyrics' | 'notes'` with no structural link to `ROOM_TAB_KEYS`.
That is exactly how removing `lyrics` from the canonical list could have
shipped silently: the tile's `tabKey: 'lyrics'` would have kept
typechecking even after `lyrics` stopped being a valid tab anywhere else.

Fixed by deriving the two real-tab members from the source of truth
instead of re-typing them:

```ts
import type { RoomTabKey } from '@/lib/catalogue/room-tab-order'

type RoomHeroTabDestination = Extract<RoomTabKey, 'takes' | 'notes'>
export type RoomHeroDestinationTab = RoomHeroTabDestination | 'lyrics'
```

If `takes` or `notes` is ever renamed or removed from `ROOM_TAB_KEYS`,
`RoomHeroTabDestination` narrows to drop that member, and the tile object
below that still names the dropped literal fails to typecheck — the same
mechanism `WriterRoomTabItem.key: RoomTabKey` now provides for
`WriterRoomTabs`. `lyrics` stays a hand-added member for the one
destination that is deliberately *not* a `RoomTabKey` (the canvas), with
a comment explaining why it is the one exception.

The tile's copy no longer implies a tab: `destinationLabel` changed from
"Lands in Lyrics" to "Opens the lyric canvas" (no dash, per the standing
copy rule). `WorkPage.tsx`'s `handleRoomHeroTileActivate` already treated
`lyrics` as a no-op for tab-lighting purposes before this fix (its mapping
table had `lyrics: null`), so no behavior changed there — only the comment
explaining why was brought up to date.

## The contract test

Per the ruling's required checks:

1. `WriterRoomTabItem.key` is now typed `RoomTabKey` (not `string`) —
   `components/catalogue/WriterRoomTabs.tsx`.
2. Each rendered tab button carries `data-room-tab-key={item.key}`.
3. `WorkPage.test.tsx` has a new test,
   *"renders tab buttons whose data-room-tab-key values are exactly
   ROOM_TAB_KEYS, in order"*, that renders `WorkPage`, extracts every
   `data-room-tab-key` attribute from the markup via regex, and asserts
   the extracted list equals `ROOM_TAB_KEYS` repeated twice (once for the
   desktop tablist, once for the inside-the-door mobile tablist — both
   render every item), in order. It asserts `keys.length` is greater than
   zero *before* the equality check, so a selector that silently matches
   nothing cannot pass vacuously — the documented trap this repo has hit
   before.
4. `route.test.ts`'s "persists a valid order" test now uses a reordered
   list containing `notes` and asserts it round-trips unchanged (nothing
   stale to reconcile).
5. Two new compatibility tests — one unit-level in
   `room-tab-order.test.ts`, one exercised through the full `PUT` path in
   `route.test.ts` — submit an order carrying the stale `lyrics`/`splits`
   keys and assert: both are dropped, every surviving key keeps its saved
   relative position, and `notes` is appended exactly once.
6. `room-tab-order.test.ts` has a new `describe` block asserting
   `ROOM_TAB_KEYS` equals `['stream', 'takes', 'diary', 'notes', 'todos', 'song']`
   exactly, plus that it never contains `lyrics` or `splits`.

`WriterRoomTabs.test.tsx`'s fixture `sevenItems()` was renamed to
`sixItems()` and its entries rewritten to the six canonical keys — the
stricter `RoomTabKey` type on `WriterRoomTabItem.key` means a fixture
still carrying `lyrics`/`splits` would no longer typecheck, not just be
semantically stale. A new test there also asserts every item's
`data-room-tab-key` is stamped correctly, independent of the WorkPage-level
contract test.

## What did not change

- No database migration, no backfill, no version bump — confirmed above.
- `app/(artist)/vault/works/[workId]/page.tsx` and
  `components/catalogue/WorkHeader.tsx` were not touched (owned by a
  sibling agent this session).
- `app/api/profile/writer-room-tab-order/route.ts` was not edited — it
  imports `ROOM_TAB_KEYS`/`reconcileRoomTabOrder` from
  `room-tab-order.ts`, so the fix applies through that import with no
  change to the route's own logic. Only its test file changed.
- Reconciliation in `reconcileRoomTabOrder` is still fully tolerant of
  unknown keys (drops rather than throws) — unchanged, per the ruling's
  explicit instruction not to make it throw in production.

## Verification

All four required gate commands run clean on this change set:

```
npm run security:migrations:verify   → PASS
npm run typecheck:strict             → clean, no errors
npm run lint                         → clean, --max-warnings=0
npm test -- --runInBand              → 737 suites / 9543 tests passed
```

`npm run audit:gate` was also run for completeness (not in this task's
explicit gate list, but part of CI's `validate` job per `CLAUDE.md`):
clean, no active deferrals.

`npm run build` was deliberately not run, per instruction.
