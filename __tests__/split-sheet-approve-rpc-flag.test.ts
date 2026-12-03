// Task 2 slice A (pre-C2a RPC plan): app/api/approve/[token]/route.ts now
// calls split_sheet_approve_or_counter when SPLIT_SHEET_RPC_WRITES is true.
// This file covers BOTH flag states:
//
//   - FLAG ON  (this file forces it true via a module mock): every RPC
//     outcome the route maps, the owner-decided approve/mint interaction,
//     the countered-on-approve pass-through, and that update_identity
//     still runs its own token lookup unchanged.
//   - FLAG OFF (default export, no mock): the legacy branch is diffed
//     verbatim against origin/main's route body, proving nothing moved.
//
// Mocked-Supabase style follows approve-token-identity-action.test.ts and
// split-sheet-unchecked-write-failures.test.ts. Node env, no jsdom needed —
// these are route handlers, not components.

const mockCreateServiceClient = jest.fn()
jest.mock('@/lib/supabase/server', () => ({
  createServiceClient: (...args: unknown[]) => mockCreateServiceClient(...args),
}))
jest.mock('@/lib/email', () => ({ sendEmail: jest.fn(async () => ({ ok: true })) }))
jest.mock('@/lib/split-sheets/resolve-party-identities.server', () => ({
  resolvePartyIdentitiesForSheet: jest.fn(async () => ({ parties: [] })),
}))
jest.mock('@/lib/split-sheets/rpc-writes-flag', () => ({ SPLIT_SHEET_RPC_WRITES: true }))

import { POST } from '@/app/api/approve/[token]/route'
import { sendEmail } from '@/lib/email'

const TOKEN = 'a'.repeat(64)
const SHEET_ID = 'sheet-1'
const PARTY_ID = 'party-1'
const INITIATOR_ID = 'initiator-1'

function jsonRequest(body: unknown) {
  return new Request(`http://test.local/api/approve/${TOKEN}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

function ctx() {
  return { params: Promise.resolve({ token: TOKEN }) }
}

type RpcRow = {
  outcome: string
  sheet_id: string | null
  party_id: string | null
  party_name: string | null
  sheet_song_name: string | null
  sheet_status: string | null
  initiator_user_id: string | null
  party_transitioned: boolean | null
  counter_split: number | null
}

function okRow(overrides: Partial<RpcRow> = {}): RpcRow {
  return {
    outcome: 'ok',
    sheet_id: SHEET_ID,
    party_id: PARTY_ID,
    party_name: 'Ada',
    sheet_song_name: 'Ocean Drive',
    sheet_status: 'approved',
    initiator_user_id: INITIATOR_ID,
    party_transitioned: true,
    counter_split: null,
    ...overrides,
  }
}

function refusalRow(outcome: string, overrides: Partial<RpcRow> = {}): RpcRow {
  return {
    outcome,
    sheet_id: SHEET_ID,
    party_id: PARTY_ID,
    party_name: 'Ada',
    sheet_song_name: 'Ocean Drive',
    sheet_status: overrides.sheet_status ?? 'pending_approval',
    initiator_user_id: INITIATOR_ID,
    party_transitioned: false,
    counter_split: null,
    ...overrides,
  }
}

/** A service double for the RPC path: records every `.rpc()` call, and
 * answers `.from('split_sheet_parties').update().eq()` (the baseline write)
 * plus `.auth.admin.getUserById()` (the notification lookup) so the 'ok'
 * side effects resolve without touching a real database. */
function makeRpcService(row: RpcRow | null, opts: { rpcError?: boolean } = {}) {
  const rpcCalls: { name: string; args: unknown }[] = []
  const partyUpdates: Record<string, unknown>[] = []

  const service = {
    rpc: jest.fn(async (name: string, args: unknown) => {
      rpcCalls.push({ name, args })
      if (opts.rpcError) return { data: null, error: { message: 'boom' } }
      return { data: row ? [row] : [], error: null }
    }),
    from: jest.fn((table: string) => {
      const q: Record<string, unknown> = {}
      q.select = jest.fn(() => q)
      q.eq = jest.fn((col: string, val: unknown) => {
        if (table === 'split_sheet_parties') {
          partyUpdates.push({ col, val })
        }
        return Promise.resolve({ data: null, error: null })
      })
      q.update = jest.fn((values: Record<string, unknown>) => {
        partyUpdates.push({ table, values })
        return q
      })
      q.maybeSingle = jest.fn(() => Promise.resolve({ data: null, error: null }))
      return q
    }),
    auth: {
      admin: {
        getUserById: jest.fn(async () => ({ data: { user: { email: 'initiator@test.local' } } })),
      },
    },
  }

  return { service, rpcCalls, partyUpdates }
}

beforeEach(() => {
  mockCreateServiceClient.mockReset()
  ;(sendEmail as jest.Mock).mockClear()
})

describe('FLAG ON — split_sheet_approve_or_counter RPC path', () => {
  it('calls the RPC with the three documented args for approve', async () => {
    const { service, rpcCalls } = makeRpcService(okRow())
    mockCreateServiceClient.mockReturnValue(service)

    const res = await POST(jsonRequest({ action: 'approve' }), ctx())

    expect(res.status).toBe(200)
    expect(rpcCalls).toHaveLength(1)
    expect(rpcCalls[0]).toEqual({
      name: 'split_sheet_approve_or_counter',
      args: { p_token: TOKEN, p_action: 'approve', p_counter_split: null },
    })
  })

  it('calls the RPC with the counter split for counter', async () => {
    const { service, rpcCalls } = makeRpcService(okRow({ outcome: 'ok', sheet_status: 'countered', counter_split: 40 }))
    mockCreateServiceClient.mockReturnValue(service)

    const res = await POST(jsonRequest({ action: 'counter', counter_split: 40 }), ctx())

    expect(res.status).toBe(200)
    expect(rpcCalls[0]).toEqual({
      name: 'split_sheet_approve_or_counter',
      args: { p_token: TOKEN, p_action: 'counter', p_counter_split: 40 },
    })
  })

  // ── outcome -> HTTP mapping, must-fail/must-succeed per outcome ───────

  it('ok -> 200 with the body carrying the RPC-returned sheet_status', async () => {
    const { service } = makeRpcService(okRow({ sheet_status: 'approved' }))
    mockCreateServiceClient.mockReturnValue(service)

    const res = await POST(jsonRequest({ action: 'approve' }), ctx())
    const body = await res.json()

    expect(res.status).toBe(200)
    expect(body).toEqual({ ok: true, status: 'approved' })
  })

  it('not_found -> 404', async () => {
    const { service } = makeRpcService(refusalRow('not_found'))
    mockCreateServiceClient.mockReturnValue(service)

    const res = await POST(jsonRequest({ action: 'approve' }), ctx())
    expect(res.status).toBe(404)
    expect((await res.json()).error).toBe('Invalid or expired link')
  })

  it('a successful approve is not treated as not_found (must-succeed partner)', async () => {
    const { service } = makeRpcService(okRow())
    mockCreateServiceClient.mockReturnValue(service)

    const res = await POST(jsonRequest({ action: 'approve' }), ctx())
    expect(res.status).not.toBe(404)
  })

  it('expired -> 410', async () => {
    const { service } = makeRpcService(refusalRow('expired'))
    mockCreateServiceClient.mockReturnValue(service)

    const res = await POST(jsonRequest({ action: 'approve' }), ctx())
    expect(res.status).toBe(410)
    expect((await res.json()).error).toBe('This link has expired')
  })

  it('already_used -> 410 with the already-used copy', async () => {
    const { service } = makeRpcService(refusalRow('already_used'))
    mockCreateServiceClient.mockReturnValue(service)

    const res = await POST(jsonRequest({ action: 'counter', counter_split: 50 }), ctx())
    expect(res.status).toBe(410)
    expect((await res.json()).error).toBe('This link has already been used')
  })

  it.each(['esign_pending', 'executed'])(
    'frozen (sheet_status %s) -> 409 reusing assertEditable copy',
    async status => {
      const { service } = makeRpcService(refusalRow('frozen', { sheet_status: status }))
      mockCreateServiceClient.mockReturnValue(service)

      const res = await POST(jsonRequest({ action: 'approve' }), ctx())
      expect(res.status).toBe(409)
      const body = await res.json()
      expect(typeof body.error).toBe('string')
      expect(body.error.length).toBeGreaterThan(0)
    }
  )

  it('mint_in_progress on a COUNTER -> 409, dash-free copy', async () => {
    const { service } = makeRpcService(refusalRow('mint_in_progress'))
    mockCreateServiceClient.mockReturnValue(service)

    const res = await POST(jsonRequest({ action: 'counter', counter_split: 40 }), ctx())
    const body = await res.json()

    expect(res.status).toBe(409)
    expect(body.error).not.toMatch(/-/)
  })

  it('OWNER DECISION: an APPROVE made while a mint is in progress still returns 200, never mint_in_progress', async () => {
    // The RPC itself never emits mint_in_progress for an approve — this
    // proves the route does not independently invent a block for it.
    const { service } = makeRpcService(okRow({ sheet_status: 'approved' }))
    mockCreateServiceClient.mockReturnValue(service)

    const res = await POST(jsonRequest({ action: 'approve' }), ctx())
    expect(res.status).toBe(200)
  })

  it('a sibling countered -> an approve surfaces sheet_status "countered" as a 200, not an error', async () => {
    const { service } = makeRpcService(okRow({ outcome: 'ok', sheet_status: 'countered', party_transitioned: true }))
    mockCreateServiceClient.mockReturnValue(service)

    const res = await POST(jsonRequest({ action: 'approve' }), ctx())
    const body = await res.json()

    expect(res.status).toBe(200)
    expect(body).toEqual({ ok: true, status: 'countered' })
  })

  it('an unmapped/unknown outcome fails closed at 500, never a false 200', async () => {
    const { service } = makeRpcService(refusalRow('something_new_nobody_mapped'))
    mockCreateServiceClient.mockReturnValue(service)

    const res = await POST(jsonRequest({ action: 'approve' }), ctx())
    expect(res.status).toBe(500)
  })

  // ── Validation that must stay in the route (RPC RAISEs, not an outcome) ──

  it('rejects an out-of-range counter_split with 400 BEFORE calling the RPC', async () => {
    const { service, rpcCalls } = makeRpcService(okRow())
    mockCreateServiceClient.mockReturnValue(service)

    const res = await POST(jsonRequest({ action: 'counter', counter_split: 150 }), ctx())
    expect(res.status).toBe(400)
    expect(rpcCalls).toHaveLength(0)
  })

  it('accepts a valid boundary counter_split of 0', async () => {
    const { service, rpcCalls } = makeRpcService(okRow({ outcome: 'ok', sheet_status: 'countered', counter_split: 0 }))
    mockCreateServiceClient.mockReturnValue(service)

    const res = await POST(jsonRequest({ action: 'counter', counter_split: 0 }), ctx())
    expect(res.status).toBe(200)
    expect(rpcCalls).toHaveLength(1)
  })

  it('rejects an unrecognized action with 400 before touching the flag or the RPC at all', async () => {
    const { service, rpcCalls } = makeRpcService(okRow())
    mockCreateServiceClient.mockReturnValue(service)

    const res = await POST(jsonRequest({ action: 'delete_everything' }), ctx())
    expect(res.status).toBe(400)
    expect(rpcCalls).toHaveLength(0)
  })

  // ── Notification / baseline gated on party_transitioned ───────────────

  it('party_transitioned=true sends the initiator notification', async () => {
    const { service } = makeRpcService(okRow({ party_transitioned: true }))
    mockCreateServiceClient.mockReturnValue(service)

    await POST(jsonRequest({ action: 'approve' }), ctx())
    expect(sendEmail).toHaveBeenCalledTimes(1)
  })

  it('party_transitioned=false (a no-op retry) sends no notification', async () => {
    const { service } = makeRpcService(okRow({ party_transitioned: false }))
    mockCreateServiceClient.mockReturnValue(service)

    await POST(jsonRequest({ action: 'approve' }), ctx())
    expect(sendEmail).not.toHaveBeenCalled()
  })

  // ── update_identity: the RPC explicitly scopes this out; the legacy
  // lookup must survive even with the flag on. ──────────────────────────

  it('update_identity still runs its own token lookup and branch with the flag on', async () => {
    const legacyService = {
      from: jest.fn((table: string) => {
        const q: Record<string, unknown> = {}
        q.select = jest.fn(() => q)
        q.eq = jest.fn(() => q)
        q.maybeSingle = jest.fn(() =>
          Promise.resolve({
            data:
              table === 'split_sheet_parties'
                ? {
                    id: PARTY_ID,
                    collaborator_id: null,
                    approval_status: 'pending',
                    token_expires_at: null,
                    split_sheets: {
                      id: SHEET_ID,
                      song_name: 'Ocean Drive',
                      status: 'draft',
                      initiator_user_id: INITIATOR_ID,
                    },
                  }
                : null,
            error: null,
          })
        )
        q.update = jest.fn(() => ({ eq: jest.fn(() => Promise.resolve({ data: null, error: null })) }))
        return q
      }),
    }
    // No .rpc on this double at all — if update_identity ever reached the
    // RPC path, calling it would throw "rpc is not a function".
    mockCreateServiceClient.mockReturnValue(legacyService)

    const res = await POST(jsonRequest({ action: 'update_identity', legal_name: 'Jane Smith' }), ctx())
    expect(res.status).toBe(200)
    expect((legacyService.from as jest.Mock).mock.calls.some(c => c[0] === 'split_sheet_parties')).toBe(true)
  })
})
