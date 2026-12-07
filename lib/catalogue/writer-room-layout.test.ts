import {
  WRITER_ROOM_LAYOUT_VERSION,
  WriterRoomLayoutSchema,
  lyricLayoutKey,
  parseWriterRoomLayout,
  reconcileWriterRoomLayout,
  setWriterRoomItemWidth,
  type WriterRoomLayout,
} from './writer-room-layout'

const B1 = '11111111-1111-4111-8111-111111111111'
const B2 = '22222222-2222-4222-8222-222222222222'
const B3 = '33333333-3333-4333-8333-333333333333'

describe('writer-room-layout', () => {
  it('builds the familiar all-full-width layout when a user has no saved preference', () => {
    expect(reconcileWriterRoomLayout(null, [B1, B2])).toEqual({
      version: WRITER_ROOM_LAYOUT_VERSION,
      items: [
        { key: lyricLayoutKey(B1), width: 'full' },
        { key: lyricLayoutKey(B2), width: 'full' },
      ],
    })
  })

  it('reconciles a saved layout of lyric keys only to canonical order with saved widths preserved', () => {
    const saved: WriterRoomLayout = {
      version: 1,
      items: [
        { key: lyricLayoutKey(B2), width: 'half' },
        { key: lyricLayoutKey(B1), width: 'full' },
      ],
    }

    // Canonical order is [B1, B2] — reconcile reorders to that, not to
    // the saved array's own order, which is never the authority here.
    expect(reconcileWriterRoomLayout(saved, [B1, B2])).toEqual({
      version: 1,
      items: [
        { key: lyricLayoutKey(B1), width: 'full' },
        { key: lyricLayoutKey(B2), width: 'half' },
      ],
    })
  })

  it('reconciles a saved layout carrying a retired module key without error and without inventing a replacement', () => {
    const saved = parseWriterRoomLayout({
      version: 1,
      items: [
        { key: lyricLayoutKey(B1), width: 'half' },
        { key: 'module:versions', width: 'half' },
        { key: 'module:diary', width: 'full' },
      ],
    })
    expect(saved).not.toBeNull()

    const reconciled = reconcileWriterRoomLayout(saved, [B1, B2])
    expect(reconciled).toEqual({
      version: 1,
      items: [
        { key: lyricLayoutKey(B1), width: 'half' },
        { key: lyricLayoutKey(B2), width: 'full' },
      ],
    })
    // No module key, retired or otherwise, survives into the reconciled result.
    expect(reconciled.items.some(item => item.key.startsWith('module:'))).toBe(false)
  })

  it('drops a deleted lyric block and inserts a newly created one in canonical order at full width', () => {
    const saved: WriterRoomLayout = {
      version: 1,
      items: [
        { key: lyricLayoutKey(B1), width: 'half' },
        { key: lyricLayoutKey(B3), width: 'half' },
      ],
    }

    // B3 was deleted; B2 is new. Canonical order is [B1, B2].
    expect(reconcileWriterRoomLayout(saved, [B1, B2])).toEqual({
      version: 1,
      items: [
        { key: lyricLayoutKey(B1), width: 'half' },
        { key: lyricLayoutKey(B2), width: 'full' },
      ],
    })
  })

  it('changes one block width without touching any other block', () => {
    const layout = reconcileWriterRoomLayout(null, [B1, B2])
    const updated = setWriterRoomItemWidth(layout, B1, 'half')
    expect(updated.items).toEqual([
      { key: lyricLayoutKey(B1), width: 'half' },
      { key: lyricLayoutKey(B2), width: 'full' },
    ])

    // The other block's width is untouched by reference and by value.
    expect(updated.items[1]).toEqual(layout.items[1])
  })

  it('accepts a retired module key at parse time, so an old saved blob does not fail outright', () => {
    const parsed = parseWriterRoomLayout({
      version: 1,
      items: [
        { key: lyricLayoutKey(B1), width: 'full' },
        { key: 'module:notes', width: 'full' },
      ],
    })
    expect(parsed).not.toBeNull()
  })

  it('rejects duplicate, forged, oversized, and future-version payloads', () => {
    expect(WriterRoomLayoutSchema.safeParse({
      version: 1,
      items: [
        { key: lyricLayoutKey(B1), width: 'full' },
        { key: lyricLayoutKey(B1), width: 'half' },
      ],
    }).success).toBe(false)
    // 'module:members' was never a real module (the retired three are
    // versions/diary/notes) — a forged key, still rejected outright.
    expect(parseWriterRoomLayout({ version: 1, items: [{ key: 'module:members', width: 'full' }] })).toBeNull()
    expect(parseWriterRoomLayout({ version: 2, items: [] })).toBeNull()
    expect(parseWriterRoomLayout({
      version: 1,
      items: Array.from({ length: 251 }, (_, index) => ({
        key: `lyric:${String(index).padStart(8, '0')}-1111-4111-8111-111111111111`,
        width: 'full',
      })),
    })).toBeNull()
  })
})
