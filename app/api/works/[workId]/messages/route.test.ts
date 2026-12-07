import { createApiClient, createServiceClient } from '@/lib/supabase/server'
import { resolveWorkAccess, createWorkAccessDeps } from '@/lib/catalogue/access'
import { checkRateLimit } from '@/lib/security/rate-limit'
import { POST } from './route'

jest.mock('@/lib/supabase/server', () => ({
  createApiClient: jest.fn(),
  createServiceClient: jest.fn(),
}))

jest.mock('@/lib/catalogue/access', () => ({
  resolveWorkAccess: jest.fn(),
  createWorkAccessDeps: jest.fn(() => ({})),
}))

jest.mock('@/lib/security/rate-limit', () => ({
  checkRateLimit: jest.fn(),
}))

const USER_ID = 'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa'
const MENTION_ID = 'bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb'
const WORK_ID = 'work-1'

function postRequest(body: unknown) {
  return new Request(`http://t.local/api/works/${WORK_ID}/messages`, {
    method: 'POST',
    body: JSON.stringify(body),
  })
}

function ctx() {
  return { params: Promise.resolve({ workId: WORK_ID }) }
}

function authReturning(user: { id: string } | null) {
  return { getUser: jest.fn(async () => ({ data: { user } })) }
}

describe('POST /api/works/[workId]/messages', () => {
  let insertSpy: jest.Mock
  let singleSpy: jest.Mock

  beforeEach(() => {
    jest.clearAllMocks()
    ;(checkRateLimit as jest.Mock).mockResolvedValue(false)
    ;(resolveWorkAccess as jest.Mock).mockResolvedValue({ granted: true, tier: 'contribute', isOwner: false })
    ;(createWorkAccessDeps as jest.Mock).mockReturnValue({})

    singleSpy = jest.fn(async () => ({
      data: { id: 'msg-1', work_id: WORK_ID, author_user_id: USER_ID, body: 'hey', mentioned_user_ids: [], created_at: '2026-12-06T00:00:00Z' },
      error: null,
    }))
    const selectSpy = jest.fn(() => ({ single: singleSpy }))
    insertSpy = jest.fn(() => ({ select: selectSpy }))

    ;(createApiClient as jest.Mock).mockResolvedValue({
      auth: authReturning({ id: USER_ID }),
    })
    ;(createServiceClient as jest.Mock).mockReturnValue({
      from: jest.fn(() => ({ insert: insertSpy })),
    })
  })

  it('returns 401 for an unauthenticated request', async () => {
    ;(createApiClient as jest.Mock).mockResolvedValue({ auth: authReturning(null) })
    const res = await POST(postRequest({ text: 'hi' }), ctx())
    expect(res.status).toBe(401)
    expect(insertSpy).not.toHaveBeenCalled()
  })

  it('passes through the access resolver\'s own status and reason, unmodified', async () => {
    ;(resolveWorkAccess as jest.Mock).mockResolvedValue({ granted: false, status: 404, reason: 'Work not found.' })
    const res = await POST(postRequest({ text: 'hi' }), ctx())
    expect(res.status).toBe(404)
    expect(await res.json()).toEqual({ error: 'Work not found.' })
    expect(insertSpy).not.toHaveBeenCalled()
  })

  it('returns 429 with one opaque message when rate limited', async () => {
    ;(checkRateLimit as jest.Mock).mockResolvedValue(true)
    const res = await POST(postRequest({ text: 'hi' }), ctx())
    expect(res.status).toBe(429)
    expect(insertSpy).not.toHaveBeenCalled()
    // Access and the body are never even consulted once the limiter refuses.
    expect(resolveWorkAccess).not.toHaveBeenCalled()
  })

  it('rejects an empty-text body with 400', async () => {
    const res = await POST(postRequest({ text: '' }), ctx())
    expect(res.status).toBe(400)
    expect(insertSpy).not.toHaveBeenCalled()
  })

  it('rejects a whitespace-only text body with 400', async () => {
    const res = await POST(postRequest({ text: '   \n\t  ' }), ctx())
    expect(res.status).toBe(400)
    expect(insertSpy).not.toHaveBeenCalled()
  })

  it('rejects a body whose text exceeds the ceiling with 400', async () => {
    const res = await POST(postRequest({ text: 'a'.repeat(4001) }), ctx())
    expect(res.status).toBe(400)
    expect(insertSpy).not.toHaveBeenCalled()
  })

  it('rejects a body carrying an author field, and never honours it', async () => {
    const res = await POST(postRequest({ text: 'hi', author: 'someone-else' }), ctx())
    expect(res.status).toBe(400)
    expect(insertSpy).not.toHaveBeenCalled()
  })

  it('rejects a body whose mention array exceeds the cardinality bound with 400', async () => {
    const tooMany = Array.from({ length: 26 }, (_, i) => `cccccccc-cccc-4ccc-cccc-${String(i).padStart(12, '0')}`)
    const res = await POST(postRequest({ text: 'hi', mentionedUserIds: tooMany }), ctx())
    expect(res.status).toBe(400)
    expect(insertSpy).not.toHaveBeenCalled()
  })

  it('inserts one row with the author taken from the session and returns 201', async () => {
    const res = await POST(postRequest({ text: 'hi there', mentionedUserIds: [MENTION_ID] }), ctx())
    expect(res.status).toBe(201)
    expect(insertSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        work_id: WORK_ID,
        author_user_id: USER_ID,
        body: 'hi there',
        mentioned_user_ids: [MENTION_ID],
      })
    )
    const json = await res.json()
    expect(json.data.id).toBe('msg-1')
  })

  it('translates the validator trigger refusal on a non-participant mention into a 400', async () => {
    singleSpy.mockResolvedValueOnce({ data: null, error: { code: 'P0001', message: 'room_message_recipient_not_participant' } })
    const res = await POST(postRequest({ text: 'hi', mentionedUserIds: [MENTION_ID] }), ctx())
    expect(res.status).toBe(400)
  })
})
