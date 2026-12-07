const mockRpc = jest.fn()

jest.mock('@/lib/supabase/server', () => ({
  createServiceClient: () => ({ rpc: (...args: unknown[]) => mockRpc(...args) }),
}))

import { GET } from './route'

// ─── One combined retention job — opens FIRST, parents SECOND (42-14 Task 3) ─
// No sample token, IP or real id appears in this file.

function request(secret = 'test-secret') {
  return new Request('http://test.local/api/cron/share-link-retention', {
    headers: { authorization: `Bearer ${secret}` },
  })
}

function requestWithNoHeader() {
  return new Request('http://test.local/api/cron/share-link-retention')
}

describe('GET /api/cron/share-link-retention', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    process.env.CRON_SECRET = 'test-secret'
  })

  it('returns 401 for a request without the bearer secret', async () => {
    const res = await requestWithNoHeader()
    const response = await GET(res)

    expect(response.status).toBe(401)
    expect(mockRpc).not.toHaveBeenCalled()
  })

  it('returns 401, not success, when CRON_SECRET is unset in the environment', async () => {
    delete process.env.CRON_SECRET

    const response = await GET(request('test-secret'))

    expect(response.status).toBe(401)
    expect(mockRpc).not.toHaveBeenCalled()
  })

  it('returns 401 when the bearer value does not match the secret', async () => {
    const response = await GET(request('wrong-secret'))

    expect(response.status).toBe(401)
    expect(mockRpc).not.toHaveBeenCalled()
  })

  it('calls both prune functions, opens first then parents, and returns both counts', async () => {
    mockRpc.mockResolvedValueOnce({ data: 3, error: null }) // opens
    mockRpc.mockResolvedValueOnce({ data: 1, error: null }) // parents

    const response = await GET(request())

    expect(response.status).toBe(200)
    expect(mockRpc.mock.calls[0][0]).toBe('prune_work_version_share_link_opens')
    expect(mockRpc.mock.calls[1][0]).toBe('prune_work_version_share_links')
    expect(await response.json()).toEqual({
      ok: true,
      opens: { deleted: 3, activated: true },
      parents: { deleted: 1, activated: true },
    })
  })

  it('returns success with a not-activated marker, rather than a 500, when a prune function does not exist yet', async () => {
    mockRpc.mockResolvedValueOnce({ data: null, error: { code: 'PGRST202' } }) // opens: not yet applied
    mockRpc.mockResolvedValueOnce({ data: null, error: { code: 'PGRST202' } }) // parents: not yet applied

    const response = await GET(request())

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({
      ok: true,
      opens: { deleted: 0, activated: false },
      parents: { deleted: 0, activated: false },
    })
  })

  it('returns a stable 500 without leaking provider details on a real error', async () => {
    mockRpc.mockResolvedValueOnce({ data: null, error: { code: 'XX000', message: 'sensitive database detail' } })

    const response = await GET(request())

    expect(response.status).toBe(500)
    expect(await response.json()).toEqual({ error: 'Share link retention failed' })
  })

  it('loops with a bounded batch count and stops early once a batch returns fewer rows than the batch size', async () => {
    const BATCH_SIZE = 10_000
    // Opens: three full batches then one partial batch — four calls total.
    mockRpc
      .mockResolvedValueOnce({ data: BATCH_SIZE, error: null })
      .mockResolvedValueOnce({ data: BATCH_SIZE, error: null })
      .mockResolvedValueOnce({ data: BATCH_SIZE, error: null })
      .mockResolvedValueOnce({ data: 7, error: null })
      // Parents: a single partial batch.
      .mockResolvedValueOnce({ data: 2, error: null })

    const response = await GET(request())

    expect(response.status).toBe(200)
    const opensCalls = mockRpc.mock.calls.filter(([name]) => name === 'prune_work_version_share_link_opens')
    const parentsCalls = mockRpc.mock.calls.filter(([name]) => name === 'prune_work_version_share_links')
    expect(opensCalls).toHaveLength(4)
    expect(parentsCalls).toHaveLength(1)
    expect(await response.json()).toEqual({
      ok: true,
      opens: { deleted: BATCH_SIZE * 3 + 7, activated: true },
      parents: { deleted: 2, activated: true },
    })
  })
})
