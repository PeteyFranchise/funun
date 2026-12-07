import { createApiClient, createServiceClient } from '@/lib/supabase/server'
import { ROOM_TAB_ORDER_VERSION, ROOM_TAB_KEYS } from '@/lib/catalogue/room-tab-order'
import { PUT } from './route'

jest.mock('@/lib/supabase/server', () => ({
  createApiClient: jest.fn(),
  createServiceClient: jest.fn(),
}))

const USER_ID = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'

function putRequest(body: unknown) {
  return new Request('http://t.local/api/profile/writer-room-tab-order', {
    method: 'PUT',
    body: typeof body === 'string' ? body : JSON.stringify(body),
  })
}

function mockAuthedUser(userId: string | null) {
  ;(createApiClient as jest.Mock).mockResolvedValue({
    auth: {
      getUser: jest.fn(async () => ({ data: { user: userId ? { id: userId } : null } })),
    },
  })
}

function mockServiceUpdate(result: { data: unknown; error: unknown }) {
  const singleSpy = jest.fn(async () => result)
  const selectSpy = jest.fn(() => ({ single: singleSpy }))
  const eqSpy = jest.fn(() => ({ select: selectSpy }))
  const updateSpy = jest.fn(() => ({ eq: eqSpy }))
  const fromSpy = jest.fn(() => ({ update: updateSpy }))
  ;(createServiceClient as jest.Mock).mockReturnValue({ from: fromSpy })
  return { updateSpy, eqSpy, fromSpy }
}

describe('PUT /api/profile/writer-room-tab-order', () => {
  beforeEach(() => {
    jest.clearAllMocks()
  })

  it('rejects an unauthenticated caller with 401 and writes nothing', async () => {
    mockAuthedUser(null)
    const { updateSpy } = mockServiceUpdate({ data: null, error: null })

    const res = await PUT(putRequest({ version: ROOM_TAB_ORDER_VERSION, order: [...ROOM_TAB_KEYS] }))

    expect(res.status).toBe(401)
    expect(updateSpy).not.toHaveBeenCalled()
  })

  it('rejects a body that fails the schema with 400, one opaque message, and writes nothing', async () => {
    mockAuthedUser(USER_ID)
    const { updateSpy } = mockServiceUpdate({ data: null, error: null })

    const res = await PUT(putRequest({ version: 2, order: [...ROOM_TAB_KEYS] }))

    expect(res.status).toBe(400)
    const json = await res.json()
    expect(typeof json.error).toBe('string')
    expect(updateSpy).not.toHaveBeenCalled()
  })

  it('rejects a body that is not valid JSON with 400 and writes nothing', async () => {
    mockAuthedUser(USER_ID)
    const { updateSpy } = mockServiceUpdate({ data: null, error: null })

    const res = await PUT(putRequest('not json'))

    expect(res.status).toBe(400)
    expect(updateSpy).not.toHaveBeenCalled()
  })

  it('persists a reordered list containing notes unchanged for the calling user and returns the stored value', async () => {
    mockAuthedUser(USER_ID)
    // Every key here is one of the current ROOM_TAB_KEYS (including
    // `notes`, the key the closeout fix added) — reconciliation has
    // nothing stale to drop or append, so the stored order round-trips
    // exactly as submitted. See the compatibility test below for the case
    // where the submitted order DOES carry stale keys.
    const reordered = ['song', 'todos', 'stream', 'takes', 'notes', 'diary']
    const stored = { version: ROOM_TAB_ORDER_VERSION, order: reordered }
    const { updateSpy, eqSpy } = mockServiceUpdate({
      data: { writer_room_tab_order: stored },
      error: null,
    })

    const res = await PUT(putRequest({ version: ROOM_TAB_ORDER_VERSION, order: reordered }))

    expect(res.status).toBe(200)
    expect(updateSpy).toHaveBeenCalledWith({
      writer_room_tab_order: stored,
    })
    expect(eqSpy).toHaveBeenCalledWith('id', USER_ID)
    const json = await res.json()
    expect(json).toEqual({ data: stored })
  })

  it('rejects a body naming a user id — the strict schema fails rather than honouring or ignoring it', async () => {
    mockAuthedUser(USER_ID)
    const { updateSpy } = mockServiceUpdate({ data: null, error: null })

    const res = await PUT(
      putRequest({ version: ROOM_TAB_ORDER_VERSION, order: [...ROOM_TAB_KEYS], user_id: 'someone-else' })
    )

    expect(res.status).toBe(400)
    expect(updateSpy).not.toHaveBeenCalled()
  })

  it('rejects a body with a duplicate tab key', async () => {
    mockAuthedUser(USER_ID)
    const { updateSpy } = mockServiceUpdate({ data: null, error: null })

    const res = await PUT(
      putRequest({ version: ROOM_TAB_ORDER_VERSION, order: ['stream', 'stream', 'takes'] })
    )

    expect(res.status).toBe(400)
    expect(updateSpy).not.toHaveBeenCalled()
  })

  // Closeout ruling, compatibility case, exercised through the full PUT
  // path (schema parse → reconcile → store), not just the reconciler unit
  // test in room-tab-order.test.ts. A client submitting a pre-fix saved
  // order (carrying the now-stale `lyrics`/`splits`, missing `notes`) gets
  // it corrected on this one write, not rejected.
  it('reconciles a submitted order carrying stale lyrics/splits keys before storing it: drops both, keeps survivors in position, appends notes once', async () => {
    mockAuthedUser(USER_ID)
    const submitted = ['song', 'lyrics', 'todos', 'stream', 'takes', 'splits', 'diary']
    const expectedStored = { version: ROOM_TAB_ORDER_VERSION, order: ['song', 'todos', 'stream', 'takes', 'diary', 'notes'] }
    const { updateSpy } = mockServiceUpdate({
      data: { writer_room_tab_order: expectedStored },
      error: null,
    })

    const res = await PUT(putRequest({ version: ROOM_TAB_ORDER_VERSION, order: submitted }))

    expect(res.status).toBe(200)
    expect(updateSpy).toHaveBeenCalledWith({
      writer_room_tab_order: expectedStored,
    })
    const json = await res.json()
    expect(json).toEqual({ data: expectedStored })
  })
})
