import { createApiClient, createServiceClient } from '@/lib/supabase/server'
import { resolveWorkAccess, createWorkAccessDeps } from '@/lib/catalogue/access'
import { checkRateLimit } from '@/lib/security/rate-limit'
import { DELETE } from './route'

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
const OTHER_USER_ID = 'eeeeeeee-eeee-4eee-eeee-eeeeeeeeeeee'
const WORK_ID = 'work-1'
const OTHER_WORK_ID = 'work-2'
const MESSAGE_ID = 'msg-1'

function deleteRequest() {
  return new Request(`http://t.local/api/works/${WORK_ID}/messages/${MESSAGE_ID}`, { method: 'DELETE' })
}

function ctx() {
  return { params: Promise.resolve({ workId: WORK_ID, messageId: MESSAGE_ID }) }
}

function authReturning(user: { id: string } | null) {
  return { getUser: jest.fn(async () => ({ data: { user } })) }
}

function serviceClientReturning(row: { id: string; work_id: string; author_user_id: string } | null, deleteError: unknown = null) {
  const maybeSingleSpy = jest.fn(async () => ({ data: row, error: null }))
  const eqSpy = jest.fn(() => ({ maybeSingle: maybeSingleSpy }))
  const selectSpy = jest.fn(() => ({ eq: eqSpy }))

  const deleteEq3Spy = jest.fn(async () => ({ error: deleteError }))
  const deleteEq2Spy = jest.fn(() => ({ eq: deleteEq3Spy }))
  const deleteEq1Spy = jest.fn(() => ({ eq: deleteEq2Spy }))
  const deleteSpy = jest.fn(() => ({ eq: deleteEq1Spy }))

  return {
    client: { from: jest.fn(() => ({ select: selectSpy, delete: deleteSpy })) },
    selectSpy,
    deleteSpy,
    deleteEq1Spy,
    deleteEq2Spy,
    deleteEq3Spy,
  }
}

describe('DELETE /api/works/[workId]/messages/[messageId]', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    ;(checkRateLimit as jest.Mock).mockResolvedValue(false)
    ;(resolveWorkAccess as jest.Mock).mockResolvedValue({ granted: true, tier: 'contribute', isOwner: false })
    ;(createWorkAccessDeps as jest.Mock).mockReturnValue({})
    ;(createApiClient as jest.Mock).mockResolvedValue({ auth: authReturning({ id: USER_ID }) })
  })

  it('returns 401 for an unauthenticated request', async () => {
    ;(createApiClient as jest.Mock).mockResolvedValue({ auth: authReturning(null) })
    const { client } = serviceClientReturning({ id: MESSAGE_ID, work_id: WORK_ID, author_user_id: USER_ID })
    ;(createServiceClient as jest.Mock).mockReturnValue(client)
    const res = await DELETE(deleteRequest(), ctx())
    expect(res.status).toBe(401)
  })

  it('returns 404, not 403, for a message belonging to another work', async () => {
    const { client, deleteSpy } = serviceClientReturning({ id: MESSAGE_ID, work_id: OTHER_WORK_ID, author_user_id: USER_ID })
    ;(createServiceClient as jest.Mock).mockReturnValue(client)
    const res = await DELETE(deleteRequest(), ctx())
    expect(res.status).toBe(404)
    expect(deleteSpy).not.toHaveBeenCalled()
  })

  it('returns 404, not 403, for someone else\'s message', async () => {
    const { client, deleteSpy } = serviceClientReturning({ id: MESSAGE_ID, work_id: WORK_ID, author_user_id: OTHER_USER_ID })
    ;(createServiceClient as jest.Mock).mockReturnValue(client)
    const res = await DELETE(deleteRequest(), ctx())
    expect(res.status).toBe(404)
    expect(deleteSpy).not.toHaveBeenCalled()
  })

  it('returns 404 for a message that does not exist, identical to the two not-yours classes', async () => {
    const { client: crossWorkClient } = serviceClientReturning({ id: MESSAGE_ID, work_id: OTHER_WORK_ID, author_user_id: USER_ID })
    ;(createServiceClient as jest.Mock).mockReturnValue(crossWorkClient)
    const crossWorkRes = await DELETE(deleteRequest(), ctx())
    const crossWorkBody = await crossWorkRes.json()

    const { client: othersClient } = serviceClientReturning({ id: MESSAGE_ID, work_id: WORK_ID, author_user_id: OTHER_USER_ID })
    ;(createServiceClient as jest.Mock).mockReturnValue(othersClient)
    const othersRes = await DELETE(deleteRequest(), ctx())
    const othersBody = await othersRes.json()

    const { client: missingClient } = serviceClientReturning(null)
    ;(createServiceClient as jest.Mock).mockReturnValue(missingClient)
    const missingRes = await DELETE(deleteRequest(), ctx())
    const missingBody = await missingRes.json()

    expect(crossWorkRes.status).toBe(404)
    expect(othersRes.status).toBe(404)
    expect(missingRes.status).toBe(404)
    expect(crossWorkBody).toEqual(othersBody)
    expect(othersBody).toEqual(missingBody)
  })

  it('deletes one\'s own message in a work one can contribute to, and removes exactly one row', async () => {
    const { client, deleteSpy, deleteEq1Spy, deleteEq2Spy, deleteEq3Spy } = serviceClientReturning({
      id: MESSAGE_ID,
      work_id: WORK_ID,
      author_user_id: USER_ID,
    })
    ;(createServiceClient as jest.Mock).mockReturnValue(client)
    const res = await DELETE(deleteRequest(), ctx())
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ ok: true })
    expect(deleteSpy).toHaveBeenCalledTimes(1)
    // All three guardrails restated as WHERE filters on the delete itself.
    expect(deleteEq1Spy).toHaveBeenCalledWith('id', MESSAGE_ID)
    expect(deleteEq2Spy).toHaveBeenCalledWith('work_id', WORK_ID)
    expect(deleteEq3Spy).toHaveBeenCalledWith('author_user_id', USER_ID)
  })

  it('issues no statement naming the diary events table on a successful delete', async () => {
    const { client } = serviceClientReturning({ id: MESSAGE_ID, work_id: WORK_ID, author_user_id: USER_ID })
    const fromCalls: string[] = []
    const wrappedFrom = jest.fn((table: string) => {
      fromCalls.push(table)
      return (client.from as jest.Mock)(table)
    })
    ;(createServiceClient as jest.Mock).mockReturnValue({ ...client, from: wrappedFrom })
    const res = await DELETE(deleteRequest(), ctx())
    expect(res.status).toBe(200)
    expect(fromCalls).not.toContain('work_diary_events')
    expect(fromCalls.every(name => name === 'work_room_messages')).toBe(true)
  })
})
