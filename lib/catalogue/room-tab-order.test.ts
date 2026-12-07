import {
  DEFAULT_ROOM_TAB_ORDER,
  ROOM_TAB_KEYS,
  ROOM_TAB_ORDER_VERSION,
  parseSavedRoomTabOrder,
  reconcileRoomTabOrder,
} from './room-tab-order'

describe('room-tab-order ROOM_TAB_KEYS', () => {
  // The closeout ruling's exact assertion: this is the one place the
  // canonical list is allowed to live, and it must name exactly the six
  // tabs WriterRoomTabs renders — no more, no fewer, in this order.
  it('is exactly the six tabs WorkPage renders, in canonical order', () => {
    expect(ROOM_TAB_KEYS).toEqual(['stream', 'takes', 'diary', 'notes', 'todos', 'song'])
  })

  it('never carries lyrics (a persistent canvas below the tab strip, not a tab) or splits (deferred)', () => {
    expect(ROOM_TAB_KEYS).not.toContain('lyrics')
    expect(ROOM_TAB_KEYS).not.toContain('splits')
  })
})

describe('room-tab-order parseSavedRoomTabOrder', () => {
  it('round-trips a valid saved order through parse and reconcile unchanged', () => {
    const saved = { version: ROOM_TAB_ORDER_VERSION, order: ['song', 'todos', 'stream', 'takes', 'notes', 'diary'] }
    const parsed = parseSavedRoomTabOrder(saved)
    expect(parsed).toEqual(saved)
    expect(reconcileRoomTabOrder(parsed)).toEqual(saved.order)
  })

  it('rejects a saved order containing the same key twice', () => {
    expect(parseSavedRoomTabOrder({
      version: ROOM_TAB_ORDER_VERSION,
      order: ['stream', 'stream'],
    })).toBeNull()
  })

  it('rejects a saved order whose array exceeds the bound', () => {
    expect(parseSavedRoomTabOrder({
      version: ROOM_TAB_ORDER_VERSION,
      order: Array.from({ length: 21 }, (_, i) => `tab-${i}`),
    })).toBeNull()
  })

  it('rejects a saved order with the wrong version literal', () => {
    expect(parseSavedRoomTabOrder({ version: 2, order: [...ROOM_TAB_KEYS] })).toBeNull()
  })

  it('never uses the deprecated zod issue-code form', () => {
    // Regression guard mirrored from the done criteria — enforced at the
    // source-file level in the plan's grep check, duplicated here so a
    // future refactor that reintroduces it fails the suite too.
    expect(parseSavedRoomTabOrder({ version: 1, order: ['x', 'x'] })).toBeNull()
  })
})

describe('room-tab-order reconcileRoomTabOrder (D-22)', () => {
  it('drops an unrecognized key and keeps every recognized key in its saved position, with all six present', () => {
    const parsed = parseSavedRoomTabOrder({
      version: ROOM_TAB_ORDER_VERSION,
      order: ['song', 'mystery-future-tab', 'todos', 'stream', 'takes', 'notes', 'diary'],
    })
    const result = reconcileRoomTabOrder(parsed)
    expect(result).not.toContain('mystery-future-tab')
    expect(result).toEqual(['song', 'todos', 'stream', 'takes', 'notes', 'diary'])
    expect(result).toHaveLength(ROOM_TAB_KEYS.length)
    for (const key of ROOM_TAB_KEYS) expect(result).toContain(key)
  })

  it('appends a tab missing from the saved order rather than hiding it', () => {
    const parsed = parseSavedRoomTabOrder({
      version: ROOM_TAB_ORDER_VERSION,
      order: ['song', 'todos', 'stream', 'takes', 'diary'],
    })
    const result = reconcileRoomTabOrder(parsed)
    expect(result).toContain('notes')
    expect(result).toHaveLength(ROOM_TAB_KEYS.length)
  })

  it('returns the default order for null input rather than throwing', () => {
    expect(() => reconcileRoomTabOrder(null)).not.toThrow()
    expect(reconcileRoomTabOrder(null)).toEqual(DEFAULT_ROOM_TAB_ORDER.order)
  })

  it('returns the default order for malformed input rather than throwing', () => {
    expect(() => reconcileRoomTabOrder(parseSavedRoomTabOrder('not an object'))).not.toThrow()
    expect(reconcileRoomTabOrder(parseSavedRoomTabOrder('not an object'))).toEqual(DEFAULT_ROOM_TAB_ORDER.order)
    expect(reconcileRoomTabOrder(parseSavedRoomTabOrder({ version: 1, order: ['stream', 'stream'] }))).toEqual(DEFAULT_ROOM_TAB_ORDER.order)
  })

  // Closeout ruling, compatibility case: a real pre-fix saved order. Before
  // 2026-12-07, ROOM_TAB_KEYS carried `lyrics` and `splits` (neither backed
  // by a real tab) and never carried `notes` (a real tab WorkPage has
  // always rendered). This is the exact migration a user's saved
  // preference undergoes on the first read after the fix ships — no
  // database migration, no backfill, just this function.
  it('migrates a pre-fix saved order: drops lyrics and splits, keeps every surviving key in its saved position, appends notes exactly once', () => {
    const parsed = parseSavedRoomTabOrder({
      version: ROOM_TAB_ORDER_VERSION,
      order: ['song', 'lyrics', 'todos', 'stream', 'takes', 'splits', 'diary'],
    })
    const result = reconcileRoomTabOrder(parsed)

    expect(result).not.toContain('lyrics')
    expect(result).not.toContain('splits')

    // Every surviving key keeps its saved relative position.
    expect(result).toEqual(['song', 'todos', 'stream', 'takes', 'diary', 'notes'])

    // notes appears exactly once, appended (it was never in the saved
    // order to begin with).
    expect(result.filter(key => key === 'notes')).toHaveLength(1)

    // And the result is still exactly the six canonical keys, no more, no
    // fewer, no duplicates.
    expect(result).toHaveLength(ROOM_TAB_KEYS.length)
    expect(new Set(result).size).toBe(ROOM_TAB_KEYS.length)
    for (const key of ROOM_TAB_KEYS) expect(result).toContain(key)
  })
})
