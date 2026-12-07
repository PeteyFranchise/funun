import { z } from 'zod'

// ─── Personal Writer's Room layout ─────────────────────────────────────
//
// This model stores presentation only: per-lyric-block WIDTH, nothing
// else. Lyric text/order, version numbering, Diary chronology,
// membership, and splits remain in their authoritative tables. A layout
// can never invent content or alter evidence.
//
// MODULE-KEY RETIREMENT (42-18, D-30): this schema used to also carry
// three fixed `module:*` keys (versions/diary/notes) so a saved layout
// could interleave those whole-song surfaces between lyric blocks — the
// "hybrid grid." 261004-wr2 slice 2 moved those three surfaces to
// WriterRoomTabs and slice 4 removed the interleaving branch for good
// (see `components/catalogue/LyricsPad.tsx`'s own header and
// `.planning/deliberations/writers-room-canvas-vs-tabs.md`). By the time
// 42-09 grew the tab index to six/seven items, `WRITER_ROOM_MODULE_KEYS`
// still held exactly three — a stale count for a retired idea, not a
// decision anyone had re-made.
//
// Decision: RETIRE the module keys rather than rescoping them to the
// current tab count. Whole-song surfaces are tabs now, and their order
// lives in a different, per-person column entirely
// (`user_profiles.writer_room_tab_order`, see `room-tab-order.ts`). A
// layout that also carried module placement would be a second, competing
// idea of where things go — nothing needs that. This layout is now lyric-
// block widths only.
//
// Retired module keys are dropped at RECONCILE time, not rejected by the
// schema: a saved layout written before this rebuild may still contain
// `module:versions` etc, and rejecting it outright would blank a real
// person's lyric widths on upgrade. The schema still accepts those three
// literal strings so `parseWriterRoomLayout` succeeds on old data;
// `reconcileWriterRoomLayout` is what actually drops them, by only ever
// looking up widths for the lyric ids it is given. Presentation state
// degrades, it does not fail — the same rule `room-tab-order.ts` states
// for tab keys, and both exist for the same reason.

export const WRITER_ROOM_LAYOUT_VERSION = 1 as const

export type WriterRoomLayoutWidth = 'full' | 'half'

export type WriterRoomLayoutItem = {
  key: string
  width: WriterRoomLayoutWidth
}

export type WriterRoomLayout = {
  version: typeof WRITER_ROOM_LAYOUT_VERSION
  items: WriterRoomLayoutItem[]
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

// Parse-time compatibility only. Not exported — nothing should treat
// these as valid placements going forward. Reconcile is what actually
// drops them; see the header above.
const RETIRED_WRITER_ROOM_MODULE_KEYS = ['module:versions', 'module:diary', 'module:notes'] as const

function isRetiredWriterRoomModuleKey(key: string): boolean {
  return (RETIRED_WRITER_ROOM_MODULE_KEYS as readonly string[]).includes(key)
}

export function lyricLayoutKey(blockId: string): string {
  return `lyric:${blockId}`
}

export function lyricIdFromLayoutKey(key: string): string | null {
  if (!key.startsWith('lyric:')) return null
  const id = key.slice('lyric:'.length)
  return id.length > 0 ? id : null
}

/** True for a well-formed `lyric:<uuid>` key. Does not accept a retired
 * module key — see `isRetiredWriterRoomModuleKey` for parse-time-only
 * tolerance of those. */
export function isWriterRoomLayoutKey(key: string): boolean {
  const lyricId = lyricIdFromLayoutKey(key)
  return lyricId !== null && UUID_PATTERN.test(lyricId)
}

const WriterRoomLayoutItemSchema = z
  .object({
    key: z.string().trim().min(1).max(80).refine(key => isWriterRoomLayoutKey(key) || isRetiredWriterRoomModuleKey(key)),
    width: z.enum(['full', 'half']),
  })
  .strict()

export const WriterRoomLayoutSchema = z
  .object({
    version: z.literal(WRITER_ROOM_LAYOUT_VERSION),
    items: z.array(WriterRoomLayoutItemSchema).max(250),
  })
  .strict()
  .superRefine((layout, context) => {
    const seen = new Set<string>()
    layout.items.forEach((item, index) => {
      if (seen.has(item.key)) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Layout item keys must be unique',
          path: ['items', index, 'key'],
        })
      }
      seen.add(item.key)
    })
  })

export function parseWriterRoomLayout(value: unknown): WriterRoomLayout | null {
  const parsed = WriterRoomLayoutSchema.safeParse(value)
  return parsed.success ? parsed.data : null
}

/**
 * Reconciles saved presentation state against live content. A retired
 * module key, a deleted lyric id, or anything else not in
 * `lyricBlockIds` simply never gets looked up below and so disappears.
 * A newly created block arrives in canonical order (the order
 * `lyricBlockIds` is given in — the authoritative order, never stale
 * personal JSON) at full width. Never throws, including for a null or
 * malformed `saved`.
 */
export function reconcileWriterRoomLayout(
  saved: WriterRoomLayout | null | undefined,
  lyricBlockIds: string[]
): WriterRoomLayout {
  const widthByKey = new Map((saved?.items ?? []).map(item => [item.key, item.width] as const))
  return {
    version: WRITER_ROOM_LAYOUT_VERSION,
    items: lyricBlockIds.map(id => {
      const key = lyricLayoutKey(id)
      return { key, width: widthByKey.get(key) ?? 'full' }
    }),
  }
}

/** Changes one block's width without touching any other item's width or
 * the array's order. */
export function setWriterRoomItemWidth(
  layout: WriterRoomLayout,
  blockId: string,
  width: WriterRoomLayoutWidth
): WriterRoomLayout {
  const key = lyricLayoutKey(blockId)
  return {
    ...layout,
    items: layout.items.map(item => (item.key === key ? { ...item, width } : item)),
  }
}
