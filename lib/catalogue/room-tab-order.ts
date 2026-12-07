import { z } from 'zod'

// ─── Writer's Room tab order ─────────────────────────────────────────────
//
// Presentation only (matching the posture of `work_room_layouts`,
// `supabase/migrations/176_writer_room_personal_layouts.sql:48-49`): this
// column never changes which tabs exist, which a person may open, room
// access, or anything a tab contains. It is one person's remembered order
// for a navigation strip, nothing more (D-22) — and it follows the person,
// not the device or the room, which is why it cannot live in
// `work_room_layouts` (keyed per work AND per user).
//
// The six current tabs, in default order, are exactly the six
// `WriterRoomTabs` renders in `WorkPage.tsx`'s `writerRoomTabItems`: the
// stream, Takes, Diary, Notes, ToDos, Song. Declared once as
// `ROOM_TAB_KEYS`; the enum and the default order both derive from it, so
// Phase 43 or 44 adding a tab is a one-line change in one place — the
// tab-key list is load-bearing precisely because it changes.
//
// Two keys this list deliberately does NOT carry, corrected 2026-12-07
// after a closeout review found a three-way mismatch between this file,
// `WorkPage.tsx`'s render, and `RoomHero.tsx`'s tile union:
//   - `lyrics` is a persistent writing canvas rendered BELOW
//     `WriterRoomTabs` in `WorkPage.tsx` (the `<LyricsPad>` mount, after
//     the tab strip, outside the panel container) — a valid destination,
//     but never a reorderable tab. It was never one of this list's
//     entries before the regression either; the bug was that it got
//     added to the list without a tab to back it, so every reconciled
//     order appended it as a phantom nothing renders.
//   - `splits` was once a planned tab, deferred (42-19/42-20's gate)
//     before this list's last edit forgot to drop it — same phantom
//     symptom as `lyrics`.
// Both are gone. `notes` (StudioNotes' whole-song threads) is added: it
// was always one of the six tabs WorkPage renders, but had never been
// added here, so every saved order containing it silently lost it on
// every read (`reconcileRoomTabOrder` drops any key not in this list).
// `ROOM_TAB_ORDER_VERSION` stays at 1 — this is a reconciliation fix, not
// a schema change; bumping it would fail every existing saved preference
// to parse and reset it wholesale, which is strictly worse than letting
// reconciliation (below) correct it on next read.
//
// Two deliberate differences from `writer-room-layout.ts`'s schema
// (`lib/catalogue/writer-room-layout.ts:55-73`):
//
// 1. Target zod 4's string issue-code form (`code: 'custom'`), not the
//    older enum-constant form used by `writer-room-layout.ts` — that form
//    is deprecated and must not be copied into a new schema, even though
//    it still works under zod 4.6.7.
// 2. The schema itself only validates SHAPE: a version literal, a bounded
//    array of non-empty strings, and uniqueness. It deliberately does NOT
//    restrict array entries to the current tab-key enum. If it did, a
//    saved blob written by a newer build (with an eighth tab Phase 43 adds)
//    would fail to parse as a whole, and the reconcile step below would
//    never get a chance to keep the seven keys it already recognizes in
//    their saved positions — the whole order would be discarded instead of
//    just the one new key. Recognizing which keys are current is
//    `reconcileRoomTabOrder`'s job, not the schema's.

export const ROOM_TAB_ORDER_VERSION = 1 as const

export const ROOM_TAB_KEYS = [
  'stream',
  'takes',
  'diary',
  'notes',
  'todos',
  'song',
] as const

export type RoomTabKey = (typeof ROOM_TAB_KEYS)[number]

export type SavedRoomTabOrder = {
  version: typeof ROOM_TAB_ORDER_VERSION
  order: string[]
}

const RoomTabOrderSchema = z
  .object({
    version: z.literal(ROOM_TAB_ORDER_VERSION),
    order: z.array(z.string().trim().min(1).max(40)).max(20),
  })
  .strict()
  .superRefine((value, context) => {
    const seen = new Set<string>()
    value.order.forEach((key, index) => {
      if (seen.has(key)) {
        context.addIssue({
          code: 'custom',
          message: 'Tab order keys must be unique',
          path: ['order', index],
        })
      }
      seen.add(key)
    })
  })

/** Validates shape only — version, bounded array, uniqueness. Does not
 * check saved keys against the current tab-key enum; see the header. */
export function parseSavedRoomTabOrder(value: unknown): SavedRoomTabOrder | null {
  const parsed = RoomTabOrderSchema.safeParse(value)
  return parsed.success ? parsed.data : null
}

export const DEFAULT_ROOM_TAB_ORDER: { version: typeof ROOM_TAB_ORDER_VERSION; order: RoomTabKey[] } = {
  version: ROOM_TAB_ORDER_VERSION,
  order: [...ROOM_TAB_KEYS],
}

/**
 * Reconciles a saved, shape-valid order (or null/malformed input) against
 * the tabs the current build knows about:
 * - drops any saved key not in the current enum
 * - keeps every surviving saved key in its saved relative position
 * - appends any current key the saved order does not mention, in canonical order
 * - never returns a list missing a current key, and never a duplicate
 *
 * Dropping rather than rejecting is the correct response to an unknown key:
 * the tab set changes across Phases 43 and 44, and a saved order that fails
 * validation outright would blank a person's whole tab strip on upgrade.
 * Presentation state must degrade, not fail — this function never throws,
 * including for a null or malformed `saved`.
 */
export function reconcileRoomTabOrder(saved: SavedRoomTabOrder | null | undefined): RoomTabKey[] {
  const savedOrder = saved?.order ?? []
  const allowed = new Set<string>(ROOM_TAB_KEYS)
  const seen = new Set<RoomTabKey>()
  const result: RoomTabKey[] = []

  for (const key of savedOrder) {
    if (!allowed.has(key)) continue
    const tabKey = key as RoomTabKey
    if (seen.has(tabKey)) continue
    seen.add(tabKey)
    result.push(tabKey)
  }

  for (const key of ROOM_TAB_KEYS) {
    if (!seen.has(key)) result.push(key)
  }

  return result
}
