import { createApiClient, createServiceClient } from '@/lib/supabase/server'
import { resolveWorkAccess, createWorkAccessDeps } from '@/lib/catalogue/access'
import { checkRateLimit } from '@/lib/security/rate-limit'
import { POST } from './route'

// ─── Route contract tests for POST /api/works/[workId]/tasks ─────────────
// Convention borrowed from app/api/works/[workId]/versions/[versionId]/pins/
// route.test.ts: mock the Supabase server module and the access decision,
// build a Request by hand, stand up chained spies for the insert builder.

jest.mock('@/lib/supabase/server', () => ({
  createApiClient: jest.fn(),
  createServiceClient: jest.fn(),
}))

jest.mock('@/lib/catalogue/access', () => ({
  createWorkAccessDeps: jest.fn(() => ({})),
  resolveWorkAccess: jest.fn(),
}))

jest.mock('@/lib/security/rate-limit', () => ({
  checkRateLimit: jest.fn(),
}))

const WORK_ID = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'
const USER_ID = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'
const OTHER_USER_ID = 'cccccccc-cccc-cccc-cccc-cccccccccccc'
const TASK_ID = 'dddddddd-dddd-dddd-dddd-dddddddddddd'

function auth(user: { id: string } | null) {
  return { getUser: jest.fn(async () => ({ data: { user } })) }
}

function postRequest(body: unknown) {
  return new Request(`http://t.local/api/works/${WORK_ID}/tasks`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

function ctx() {
  return { params: Promise.resolve({ workId: WORK_ID }) }
}

function grantedAccess() {
  return { granted: true as const, tier: 'contribute' as const, isOwner: false }
}

function refusedAccess(status: 401 | 403 | 404, reason = 'Not allowed') {
  return { granted: false as const, status, reason }
}

function serviceInsertSpy(result: { data: unknown; error: unknown } = { data: { id: TASK_ID }, error: null }) {
  const singleSpy = jest.fn(async () => result)
  const selectSpy = jest.fn(() => ({ single: singleSpy }))
  const insertSpy = jest.fn(() => ({ select: selectSpy }))
  const fromSpy = jest.fn(() => ({ insert: insertSpy }))
  return { fromSpy, insertSpy, selectSpy, singleSpy }
}

beforeEach(() => {
  jest.clearAllMocks()
  ;(checkRateLimit as jest.Mock).mockResolvedValue(false)
  ;(createWorkAccessDeps as jest.Mock).mockReturnValue({})
  ;(resolveWorkAccess as jest.Mock).mockResolvedValue(grantedAccess())
  ;(createApiClient as jest.Mock).mockResolvedValue({ auth: auth({ id: USER_ID }) })
})

describe('POST /api/works/[workId]/tasks', () => {
  it('returns 401 with no authenticated user and never checks access or rate limit', async () => {
    ;(createApiClient as jest.Mock).mockResolvedValue({ auth: auth(null) })

    const response = await POST(postRequest({ title: 'Re-track the bridge', scope: 'room' }), ctx())

    expect(response.status).toBe(401)
    expect(resolveWorkAccess).not.toHaveBeenCalled()
  })

  it('returns the access resolver’s own status and reason when access is refused', async () => {
    ;(resolveWorkAccess as jest.Mock).mockResolvedValue(refusedAccess(404, 'Work not found.'))
    const { fromSpy } = serviceInsertSpy()
    ;(createServiceClient as jest.Mock).mockReturnValue({ from: fromSpy })

    const response = await POST(postRequest({ title: 'Re-track the bridge', scope: 'room' }), ctx())
    const body = (await response.json()) as { error: string }

    expect(response.status).toBe(404)
    expect(body.error).toBe('Work not found.')
    expect(fromSpy).not.toHaveBeenCalled()
  })

  it('returns 429 over the rate limit', async () => {
    ;(checkRateLimit as jest.Mock).mockResolvedValue(true)

    const response = await POST(postRequest({ title: 'Re-track the bridge', scope: 'room' }), ctx())

    expect(response.status).toBe(429)
    expect(resolveWorkAccess).not.toHaveBeenCalled()
  })

  it('creates a room-scoped task with a null owner and the session user as creator', async () => {
    const { fromSpy, insertSpy } = serviceInsertSpy({
      data: { id: TASK_ID, work_id: WORK_ID, scope: 'room', owner_user_id: null, created_by: USER_ID },
      error: null,
    })
    ;(createServiceClient as jest.Mock).mockReturnValue({ from: fromSpy })

    const response = await POST(postRequest({ title: 'Re-track the bridge', scope: 'room' }), ctx())

    expect(response.status).toBe(201)
    expect(insertSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        work_id: WORK_ID,
        scope: 'room',
        owner_user_id: null,
        created_by: USER_ID,
        required_tier: 'contribute',
        rule_key: null,
      })
    )
  })

  it('creates a personal-scoped task whose owner is the session user', async () => {
    const { fromSpy, insertSpy } = serviceInsertSpy({
      data: { id: TASK_ID, work_id: WORK_ID, scope: 'personal', owner_user_id: USER_ID, created_by: USER_ID },
      error: null,
    })
    ;(createServiceClient as jest.Mock).mockReturnValue({ from: fromSpy })

    const response = await POST(postRequest({ title: 'Listen to v12', scope: 'personal' }), ctx())

    expect(response.status).toBe(201)
    expect(insertSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        scope: 'personal',
        owner_user_id: USER_ID,
        created_by: USER_ID,
      })
    )
  })

  it('rejects a body that names a different owner, via the strict schema, and never inserts', async () => {
    const { fromSpy, insertSpy } = serviceInsertSpy()
    ;(createServiceClient as jest.Mock).mockReturnValue({ from: fromSpy })

    const response = await POST(
      postRequest({ title: 'Listen to v12', scope: 'personal', ownerUserId: OTHER_USER_ID }),
      ctx()
    )

    expect(response.status).toBe(400)
    expect(insertSpy).not.toHaveBeenCalled()
  })

  it('rejects a body naming a system rule key, and never inserts', async () => {
    const { fromSpy, insertSpy } = serviceInsertSpy()
    ;(createServiceClient as jest.Mock).mockReturnValue({ from: fromSpy })

    const response = await POST(
      postRequest({ title: 'Assign splits', scope: 'room', ruleKey: 'splits_unassigned' }),
      ctx()
    )

    expect(response.status).toBe(400)
    expect(insertSpy).not.toHaveBeenCalled()
  })

  it('rejects a body naming a required tier, and never inserts', async () => {
    const { fromSpy, insertSpy } = serviceInsertSpy()
    ;(createServiceClient as jest.Mock).mockReturnValue({ from: fromSpy })

    const response = await POST(
      postRequest({ title: 'Re-track the bridge', scope: 'room', requiredTier: 'administer' }),
      ctx()
    )

    expect(response.status).toBe(400)
    expect(insertSpy).not.toHaveBeenCalled()
  })

  it('rejects an empty title with 400', async () => {
    const { fromSpy, insertSpy } = serviceInsertSpy()
    ;(createServiceClient as jest.Mock).mockReturnValue({ from: fromSpy })

    const response = await POST(postRequest({ title: '', scope: 'room' }), ctx())

    expect(response.status).toBe(400)
    expect(insertSpy).not.toHaveBeenCalled()
  })

  it('rejects an over-length title with 400', async () => {
    const { fromSpy, insertSpy } = serviceInsertSpy()
    ;(createServiceClient as jest.Mock).mockReturnValue({ from: fromSpy })

    const response = await POST(postRequest({ title: 'x'.repeat(201), scope: 'room' }), ctx())

    expect(response.status).toBe(400)
    expect(insertSpy).not.toHaveBeenCalled()
  })
})
