import { createApiClient, createServiceClient } from '@/lib/supabase/server'
import { resolveWorkAccess, createWorkAccessDeps } from '@/lib/catalogue/access'
import { checkRateLimit } from '@/lib/security/rate-limit'
import { GET, POST, DELETE } from './route'

// ─── Route contract tests — mint, list, revoke (42-14 Task 2) ─────────
// No sample token, work id or real id appears here that isn't an
// obviously synthetic test fixture, and nothing asserted here needs a
// real database — the cross-account invisibility guarantee lives behind
// RLS and is out of scope for jest, same reasoning as the pins route's
// own test file.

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

const WORK_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const VERSION_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
const USER_ID = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'
const LINK_ID = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd'

function authReturning(user: { id: string } | null) {
  return { getUser: jest.fn(async () => ({ data: { user } })) }
}

function postRequest(body: unknown) {
  return new Request(
    `http://t.local/api/works/${WORK_ID}/versions/${VERSION_ID}/share-links`,
    { method: 'POST', body: JSON.stringify(body) }
  )
}

function postRequestNoBody() {
  return new Request(
    `http://t.local/api/works/${WORK_ID}/versions/${VERSION_ID}/share-links`,
    { method: 'POST' }
  )
}

function getRequest() {
  return new Request(`http://t.local/api/works/${WORK_ID}/versions/${VERSION_ID}/share-links`)
}

function deleteRequest(body: unknown) {
  return new Request(
    `http://t.local/api/works/${WORK_ID}/versions/${VERSION_ID}/share-links`,
    { method: 'DELETE', body: JSON.stringify(body) }
  )
}

function ctx() {
  return { params: Promise.resolve({ workId: WORK_ID, versionId: VERSION_ID }) }
}

function grantedAccess() {
  return { granted: true as const, tier: 'contribute' as const, isOwner: false }
}

function refusedAccess(status: 401 | 403 | 404, reason = 'Not allowed') {
  return { granted: false as const, status, reason }
}

describe('POST /share-links (mint)', () => {
  let insertSpy: jest.Mock
  let singleSpy: jest.Mock

  beforeEach(() => {
    jest.clearAllMocks()
    ;(checkRateLimit as jest.Mock).mockResolvedValue(false)
    ;(resolveWorkAccess as jest.Mock).mockResolvedValue(grantedAccess())
    ;(createWorkAccessDeps as jest.Mock).mockReturnValue({})

    singleSpy = jest.fn(async () => ({ data: { id: LINK_ID }, error: null }))
    const selectSpy = jest.fn(() => ({ single: singleSpy }))
    insertSpy = jest.fn(() => ({ select: selectSpy }))

    ;(createApiClient as jest.Mock).mockResolvedValue({ auth: authReturning({ id: USER_ID }) })
    ;(createServiceClient as jest.Mock).mockReturnValue({ from: jest.fn(() => ({ insert: insertSpy })) })
  })

  it('returns 401 for an unauthenticated request', async () => {
    ;(createApiClient as jest.Mock).mockResolvedValue({ auth: authReturning(null) })

    const res = await POST(postRequest({}), ctx())

    expect(res.status).toBe(401)
    expect(insertSpy).not.toHaveBeenCalled()
  })

  it('passes through the access resolver\'s own status and reason, unmodified', async () => {
    ;(resolveWorkAccess as jest.Mock).mockResolvedValue(refusedAccess(404, 'Work not found.'))

    const res = await POST(postRequest({}), ctx())

    expect(res.status).toBe(404)
    expect(await res.json()).toEqual({ error: 'Work not found.' })
    expect(insertSpy).not.toHaveBeenCalled()
  })

  it('returns 429 when the rate limiter refuses, before access or the body is consulted', async () => {
    ;(checkRateLimit as jest.Mock).mockResolvedValue(true)

    const res = await POST(postRequest({}), ctx())

    expect(res.status).toBe(429)
    expect(resolveWorkAccess).not.toHaveBeenCalled()
    expect(insertSpy).not.toHaveBeenCalled()
  })

  it('returns 400 for an expiry outside the allowed set', async () => {
    const res = await POST(postRequest({ expiresInDays: 14 }), ctx())

    expect(res.status).toBe(400)
    expect(insertSpy).not.toHaveBeenCalled()
  })

  it('creates a link expiring in 7 days when no expiry is given', async () => {
    const before = Date.now()
    const res = await POST(postRequestNoBody(), ctx())
    const after = Date.now()

    expect(res.status).toBe(201)
    const [[insertArg]] = insertSpy.mock.calls
    const expiresAtMs = new Date(insertArg.expires_at).getTime()
    const sevenDaysMs = 7 * 24 * 60 * 60 * 1000
    expect(expiresAtMs).toBeGreaterThanOrEqual(before + sevenDaysMs - 5000)
    expect(expiresAtMs).toBeLessThanOrEqual(after + sevenDaysMs + 5000)
  })

  it('returns 201 carrying the plaintext token exactly once, and persists only the hash', async () => {
    const res = await POST(postRequest({ expiresInDays: 1 }), ctx())

    expect(res.status).toBe(201)
    const json = await res.json()
    expect(typeof json.data.url).toBe('string')

    const [[insertArg]] = insertSpy.mock.calls
    expect(insertArg.token_hash).toMatch(/^[0-9a-f]{64}$/)
    // The plaintext token is embedded in the returned URL, never in the
    // insert payload — assert the insert carries no field matching it.
    expect(Object.values(insertArg)).not.toContain(json.data.url)
    expect(JSON.stringify(insertArg)).not.toContain(json.data.url.split('/').pop())
  })

  it('fails and creates no link when the version belongs to a different work', async () => {
    singleSpy.mockResolvedValueOnce({
      data: null,
      error: { code: '23503', message: 'violates foreign key constraint "work_version_share_links_version_in_work"' },
    })

    const res = await POST(postRequest({ expiresInDays: 7 }), ctx())

    expect(res.status).toBe(409)
    expect(insertSpy).toHaveBeenCalledTimes(1)
  })

  it('never returns a storage path or a download URL', async () => {
    const res = await POST(postRequest({ expiresInDays: 7 }), ctx())
    const text = JSON.stringify(await res.json())

    expect(text).not.toMatch(/audio_path|downloadUrl|createSignedUrl/i)
  })
})

describe('GET /share-links (list)', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    ;(resolveWorkAccess as jest.Mock).mockResolvedValue(grantedAccess())
    ;(createWorkAccessDeps as jest.Mock).mockReturnValue({})
  })

  it('returns 401 for an unauthenticated request', async () => {
    ;(createApiClient as jest.Mock).mockResolvedValue({ auth: authReturning(null) })

    const res = await GET(getRequest(), ctx())

    expect(res.status).toBe(401)
  })

  it('uses the request-scoped client, not the service client', async () => {
    const limitSpy = jest.fn(async () => ({ data: [{ id: LINK_ID }], error: null }))
    const orderSpy = jest.fn(() => ({ limit: limitSpy }))
    const eqSpy2 = jest.fn(() => ({ order: orderSpy }))
    const eqSpy1 = jest.fn(() => ({ eq: eqSpy2 }))
    const selectSpy = jest.fn(() => ({ eq: eqSpy1 }))
    const fromSpy = jest.fn(() => ({ select: selectSpy }))

    ;(createApiClient as jest.Mock).mockResolvedValue({
      auth: authReturning({ id: USER_ID }),
      from: fromSpy,
    })
    const serviceFromSpy = jest.fn()
    ;(createServiceClient as jest.Mock).mockReturnValue({ from: serviceFromSpy })

    const res = await GET(getRequest(), ctx())

    expect(res.status).toBe(200)
    expect(fromSpy).toHaveBeenCalledWith('work_version_share_links')
    expect(serviceFromSpy).not.toHaveBeenCalled()
  })

  it('never returns the hash', async () => {
    const limitSpy = jest.fn(async () => ({
      data: [{ id: LINK_ID, version_id: VERSION_ID, expires_at: '2026-12-14T00:00:00Z', revoked_at: null }],
      error: null,
    }))
    const orderSpy = jest.fn(() => ({ limit: limitSpy }))
    const eqSpy2 = jest.fn(() => ({ order: orderSpy }))
    const eqSpy1 = jest.fn(() => ({ eq: eqSpy2 }))
    const selectSpy = jest.fn(() => ({ eq: eqSpy1 }))

    ;(createApiClient as jest.Mock).mockResolvedValue({
      auth: authReturning({ id: USER_ID }),
      from: jest.fn(() => ({ select: selectSpy })),
    })

    const res = await GET(getRequest(), ctx())
    const text = JSON.stringify(await res.json())

    expect(res.status).toBe(200)
    expect(selectSpy).toHaveBeenCalledWith(expect.not.stringContaining('token_hash'))
    expect(text).not.toMatch(/token_hash/i)
  })
})

describe('DELETE /share-links (revoke)', () => {
  let updateSpy: jest.Mock
  let eq1: jest.Mock
  let eq2: jest.Mock
  let eq3: jest.Mock

  beforeEach(() => {
    jest.clearAllMocks()
    ;(checkRateLimit as jest.Mock).mockResolvedValue(false)
    ;(resolveWorkAccess as jest.Mock).mockResolvedValue(grantedAccess())
    ;(createWorkAccessDeps as jest.Mock).mockReturnValue({})

    eq3 = jest.fn(async () => ({ error: null }))
    eq2 = jest.fn(() => ({ eq: eq3 }))
    eq1 = jest.fn(() => ({ eq: eq2 }))
    updateSpy = jest.fn(() => ({ eq: eq1 }))

    ;(createApiClient as jest.Mock).mockResolvedValue({ auth: authReturning({ id: USER_ID }) })
    ;(createServiceClient as jest.Mock).mockReturnValue({ from: jest.fn(() => ({ update: updateSpy })) })
  })

  it('returns 401 for an unauthenticated request', async () => {
    ;(createApiClient as jest.Mock).mockResolvedValue({ auth: authReturning(null) })

    const res = await DELETE(deleteRequest({ id: LINK_ID }), ctx())

    expect(res.status).toBe(401)
    expect(updateSpy).not.toHaveBeenCalled()
  })

  it('scopes the update by link id, work id and creator — three filters', async () => {
    const res = await DELETE(deleteRequest({ id: LINK_ID }), ctx())

    expect(res.status).toBe(200)
    expect(eq1).toHaveBeenCalledWith('id', LINK_ID)
    expect(eq2).toHaveBeenCalledWith('work_id', WORK_ID)
    expect(eq3).toHaveBeenCalledWith('created_by', USER_ID)
  })

  it('returns the identical response for someone else\'s link as for one that never existed', async () => {
    // The update's own three filters are the enforcement point; an
    // unmatched row and a matched row look the same at the Postgres level
    // (zero rows affected either way), and this route must return the
    // same body in both cases rather than distinguishing them.
    const resSomeoneElses = await DELETE(deleteRequest({ id: LINK_ID }), ctx())
    const resNeverExisted = await DELETE(deleteRequest({ id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee' }), ctx())

    expect(await resSomeoneElses.json()).toEqual(await resNeverExisted.json())
    expect(resSomeoneElses.status).toBe(resNeverExisted.status)
  })

  it('rejects a body without a valid id', async () => {
    const res = await DELETE(deleteRequest({}), ctx())

    expect(res.status).toBe(400)
    expect(updateSpy).not.toHaveBeenCalled()
  })
})
