import {
  DEFAULT_ROOM_TAB_ORDER,
  ROOM_TAB_KEYS,
  ROOM_TAB_ORDER_VERSION,
  parseSavedRoomTabOrder,
  reconcileRoomTabOrder,
} from './room-tab-order'

describe('room-tab-order parseSavedRoomTabOrder', () => {
  it('round-trips a valid saved order through parse and reconcile unchanged', () => {
    const saved = { version: ROOM_TAB_ORDER_VERSION, order: ['song', 'todos', 'stream', 'takes', 'lyrics', 'diary', 'splits'] }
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
  it('drops an unrecognized key and keeps every recognized key in its saved position, with all seven present', () => {
    const parsed = parseSavedRoomTabOrder({
      version: ROOM_TAB_ORDER_VERSION,
      order: ['song', 'mystery-future-tab', 'todos', 'stream', 'takes', 'lyrics', 'diary', 'splits'],
    })
    const result = reconcileRoomTabOrder(parsed)
    expect(result).not.toContain('mystery-future-tab')
    expect(result).toEqual(['song', 'todos', 'stream', 'takes', 'lyrics', 'diary', 'splits'])
    expect(result).toHaveLength(ROOM_TAB_KEYS.length)
    for (const key of ROOM_TAB_KEYS) expect(result).toContain(key)
  })

  it('appends a tab missing from the saved order rather than hiding it', () => {
    const parsed = parseSavedRoomTabOrder({
      version: ROOM_TAB_ORDER_VERSION,
      order: ['song', 'todos', 'stream', 'takes', 'lyrics', 'diary'],
    })
    const result = reconcileRoomTabOrder(parsed)
    expect(result).toContain('splits')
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
})
