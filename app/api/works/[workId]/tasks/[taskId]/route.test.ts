import { createApiClient, createServiceClient } from '@/lib/supabase/server'
import { resolveWorkAccess, createWorkAccessDeps } from '@/lib/catalogue/access'
import { checkRateLimit } from '@/lib/security/rate-limit'
import { PATCH, DELETE } from './route'

// ─── Route contract tests for PATCH/DELETE /api/works/[workId]/tasks/[taskId] ───
// Convention borrowed from the pins route.test.ts: mock the Supabase server
// module and the access decision, build a Request by hand, stand up chained
// spies for the select/update/delete builders on the service client.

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

type StoredTask = {
  id: string
  work_id: string
  scope: 'room' | 'personal'
  owner_user_id: string | null
  required_tier: 'contribute' | 'administer'
}

function auth(user: { id: string } | null) {
  return { getUser: jest.fn(async () => ({ data: { user } })) }
}

function patchRequest(body: unknown) {
  return new Request(`http://t.local/api/works/${WORK_ID}/tasks/${TASK_ID}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

function deleteRequest() {
  return new Request(`http://t.local/api/works/${WORK_ID}/tasks/${TASK_ID}`, { method: 'DELETE' })
}

function ctx() {
  return { params: Promise.resolve({ workId: WORK_ID, taskId: TASK_ID }) }
}

function grantedAccess(tier: 'contribute' | 'administer' = 'contribute') {
  return { granted: true as const, tier, isOwner: false }
}

/** Builds a `createServiceClient()` double whose `.from('work_room_tasks')`
 * answers the load (`select().eq().maybeSingle()`), the update chain
 * (`update().eq().eq()[.eq()].select().maybeSingle()`), and the delete
 * chain (`delete().eq().eq()[.eq()]`) all from one spy object. */
function serviceDouble(options: {
  task: StoredTask | null
  updateResult?: { data: unknown; error: unknown }
  deleteResult?: { error: unknown }
}) {
  const { task, updateResult = { data: { id: TASK_ID }, error: null }, deleteResult = { error: null } } = options

  const loadMaybeSingleSpy = jest.fn(async () => ({ data: task, error: null }))
  const loadEqSpy = jest.fn(() => ({ maybeSingle: loadMaybeSingleSpy }))
  const selectSpy = jest.fn(() => ({ eq: loadEqSpy }))

  // Update chain: .eq() is chainable any number of times, then .select()
  // branches off into the final .maybeSingle(). Modelled as one object
  // whose .eq always returns itself, so a personal task's extra .eq() for
  // the owner filter needs no special-casing.
  const updateMaybeSingleSpy = jest.fn(async () => updateResult)
  const updateSelectSpy = jest.fn(() => ({ maybeSingle: updateMaybeSingleSpy }))
  type UpdateChain = { eq: jest.Mock; select: jest.Mock }
  const updateChain: UpdateChain = { eq: jest.fn(), select: updateSelectSpy }
  updateChain.eq.mockImplementation(() => updateChain)
  const updateSpy = jest.fn(() => updateChain)

  // Delete chain: same shape, but the chain itself is awaited directly
  // (no terminal .select()) -- so it is also a thenable resolving to
  // `deleteResult`, however many .eq() calls precede the await.
  type DeleteChain = { eq: jest.Mock; then: (resolve: (value: { error: unknown }) => void) => void }
  const deleteChain: DeleteChain = {
    eq: jest.fn(),
    then: resolve => resolve(deleteResult),
  }
  deleteChain.eq.mockImplementation(() => deleteChain)
  const deleteSpy = jest.fn(() => deleteChain)

  const fromSpy = jest.fn(() => ({ select: selectSpy, update: updateSpy, delete: deleteSpy }))
  return { fromSpy, selectSpy, updateSpy, updateChain, updateSelectSpy, updateMaybeSingleSpy, deleteSpy, deleteChain, loadEqSpy }
}

function roomTask(requiredTier: 'contribute' | 'administer' = 'contribute'): StoredTask {
  return { id: TASK_ID, work_id: WORK_ID, scope: 'room', owner_user_id: null, required_tier: requiredTier }
}

function personalTask(ownerUserId: string): StoredTask {
  return { id: TASK_ID, work_id: WORK_ID, scope: 'personal', owner_user_id: ownerUserId, required_tier: 'contribute' }
}

beforeEach(() => {
  jest.clearAllMocks()
  ;(checkRateLimit as jest.Mock).mockResolvedValue(false)
  ;(createWorkAccessDeps as jest.Mock).mockReturnValue({})
  ;(createApiClient as jest.Mock).mockResolvedValue({ auth: auth({ id: USER_ID }) })
})

describe('PATCH /api/works/[workId]/tasks/[taskId]', () => {
  it('returns 401 with no authenticated user', async () => {
    ;(createApiClient as jest.Mock).mockResolvedValue({ auth: auth(null) })

    const response = await PATCH(patchRequest({ status: 'completed' }), ctx())

    expect(response.status).toBe(401)
    expect(resolveWorkAccess).not.toHaveBeenCalled()
  })

  it('refuses completing a room task that requires administer when the caller only contributes', async () => {
    ;(resolveWorkAccess as jest.Mock).mockResolvedValue(grantedAccess('contribute'))
    const { fromSpy, updateSpy } = serviceDouble({ task: roomTask('administer') })
    ;(createServiceClient as jest.Mock).mockReturnValue({ from: fromSpy })

    const response = await PATCH(patchRequest({ status: 'completed' }), ctx())

    expect(response.status).toBe(403)
    expect(updateSpy).not.toHaveBeenCalled()
  })

  it('succeeds completing that same task when the caller fetches as administer', async () => {
    ;(resolveWorkAccess as jest.Mock).mockResolvedValue(grantedAccess('administer'))
    const { fromSpy, updateSpy } = serviceDouble({ task: roomTask('administer') })
    ;(createServiceClient as jest.Mock).mockReturnValue({ from: fromSpy })

    const response = await PATCH(patchRequest({ status: 'completed' }), ctx())

    expect(response.status).toBe(200)
    expect(updateSpy).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'completed', completed_at: expect.any(String) })
    )
  })

  it('rejects a body that supplies a tier -- the strict schema never reads it', async () => {
    ;(resolveWorkAccess as jest.Mock).mockResolvedValue(grantedAccess('administer'))
    const { fromSpy, updateSpy, selectSpy } = serviceDouble({ task: roomTask('administer') })
    ;(createServiceClient as jest.Mock).mockReturnValue({ from: fromSpy })

    const response = await PATCH(patchRequest({ status: 'completed', requiredTier: 'contribute' }), ctx())

    expect(response.status).toBe(400)
    expect(selectSpy).not.toHaveBeenCalled()
    expect(updateSpy).not.toHaveBeenCalled()
  })

  it('rejects a body attempting to change scope, owner, rule key or required tier', async () => {
    ;(resolveWorkAccess as jest.Mock).mockResolvedValue(grantedAccess('administer'))
    const { fromSpy, updateSpy } = serviceDouble({ task: roomTask('contribute') })
    ;(createServiceClient as jest.Mock).mockReturnValue({ from: fromSpy })

    for (const badBody of [
      { scope: 'personal' },
      { ownerUserId: OTHER_USER_ID },
      { ruleKey: 'splits_unassigned' },
      { requiredTier: 'administer' },
    ]) {
      const response = await PATCH(patchRequest(badBody), ctx())
      expect(response.status).toBe(400)
    }
    expect(updateSpy).not.toHaveBeenCalled()
  })

  it('returns an identical 404 payload for another person’s personal task and for a missing task', async () => {
    ;(resolveWorkAccess as jest.Mock).mockResolvedValue(grantedAccess('administer'))

    const notYours = serviceDouble({ task: personalTask(OTHER_USER_ID) })
    ;(createServiceClient as jest.Mock).mockReturnValueOnce({ from: notYours.fromSpy })
    const notYoursResponse = await PATCH(patchRequest({ status: 'completed' }), ctx())
    const notYoursBody = await notYoursResponse.json()

    const missing = serviceDouble({ task: null })
    ;(createServiceClient as jest.Mock).mockReturnValueOnce({ from: missing.fromSpy })
    const missingResponse = await PATCH(patchRequest({ status: 'completed' }), ctx())
    const missingBody = await missingResponse.json()

    expect(notYoursResponse.status).toBe(404)
    expect(missingResponse.status).toBe(404)
    expect(notYoursBody).toEqual(missingBody)
  })
})

describe('DELETE /api/works/[workId]/tasks/[taskId]', () => {
  it('returns 401 with no authenticated user', async () => {
    ;(createApiClient as jest.Mock).mockResolvedValue({ auth: auth(null) })

    const response = await DELETE(deleteRequest(), ctx())

    expect(response.status).toBe(401)
    expect(resolveWorkAccess).not.toHaveBeenCalled()
  })

  it('deletes one’s own personal task and removes exactly one row', async () => {
    ;(resolveWorkAccess as jest.Mock).mockResolvedValue(grantedAccess('contribute'))
    const { fromSpy, deleteSpy } = serviceDouble({ task: personalTask(USER_ID) })
    ;(createServiceClient as jest.Mock).mockReturnValue({ from: fromSpy })

    const response = await DELETE(deleteRequest(), ctx())

    expect(response.status).toBe(200)
    expect(deleteSpy).toHaveBeenCalledTimes(1)
  })

  it('requires the stored tier to delete a room task, same as completing it', async () => {
    ;(resolveWorkAccess as jest.Mock).mockResolvedValue(grantedAccess('contribute'))
    const { fromSpy, deleteSpy } = serviceDouble({ task: roomTask('administer') })
    ;(createServiceClient as jest.Mock).mockReturnValue({ from: fromSpy })

    const response = await DELETE(deleteRequest(), ctx())

    expect(response.status).toBe(403)
    expect(deleteSpy).not.toHaveBeenCalled()
  })
})
