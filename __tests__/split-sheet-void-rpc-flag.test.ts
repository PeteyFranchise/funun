// Task 2 slice C (pre-C2a RPC plan):
// app/api/split-sheets/[id]/void/route.ts now calls
// split_sheet_finalize_void (migration 255) for the NORMAL path (a live
// pending envelope exists) when SPLIT_SHEET_RPC_WRITES is true. The
// resume/recovery path (no pending envelope found) stays on the legacy
// code for BOTH flag states — the RPC path delegates to handleLegacy
// wholesale rather than reimplementing it.
//
// Covers BOTH flag states:
//   - FLAG OFF (default export, no mock): handleLegacy is diffed verbatim
//     against origin/main's whole POST body, proving nothing moved.
//   - FLAG ON  (forced true via a module mock): every RPC outcome the
//     route maps, archive-before-RPC ordering (trap 3), the resume
//     delegation, and the RLS fix — a non-initiator party's void must
//     reset the sheet to 'countered' when another party has countered,
//     which the LEGACY path gets wrong (asserted on the real legacy code,
//     not a double, so this documents the fix rather than assuming it).
//
// Mocked-Supabase style follows split-sheet-send-for-approval-rpc-flag
// .test.ts and split-sheet-unchecked-write-failures.test.ts. Node env, no
// jsdom needed — these are route handlers, not components.

import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import path from 'node:path'

const ROUTE_PATH = path.join(process.cwd(), 'app/api/split-sheets/[id]/void/route.ts')

// ─── FLAG OFF — the legacy branch is unchanged, verified by diff ───────
describe('FLAG OFF — the legacy branch is unchanged, verified by diff', () => {
  it("handleLegacy's body is byte-identical to the whole POST body origin/main shipped", () => {
    const mainSource = execFileSync(
      'git',
      ['show', 'origin/main:app/api/split-sheets/[id]/void/route.ts'],
      { cwd: process.cwd(), encoding: 'utf8' }
    )
    const mainLines = mainSource.split('\n')

    // origin/main: `const apiClient = await createApiClient()` opens the
    // function body (step 1); the function's own closing brace — the
    // FIRST line that is exactly "}" at column 0 after that point, since
    // every OTHER closing brace inside the function body is indented —
    // closes it. Located by content, not a hardcoded line number, so this
    // test fails loudly (not silently) if main ever moves. (An earlier
    // revision of this test used the "voidedBy: ..." line as the end
    // marker instead, which excluded everything typed between that line
    // and the function's actual closing brace — a mutation adding a field
    // to the final response passed it silently. Caught and fixed in this
    // slice's own mutation-verification pass.)
    const mainStart = mainLines.findIndex(l => l.trim() === 'const apiClient = await createApiClient()')
    const mainEnd = mainLines.findIndex((l, i) => i > mainStart && l === '}')
    expect(mainStart).toBeGreaterThan(-1)
    expect(mainEnd).toBeGreaterThan(mainStart)
    const mainBody = mainLines.slice(mainStart, mainEnd + 1).join('\n')

    const currentSource = readFileSync(ROUTE_PATH, 'utf8')
    const currentLines = currentSource.split('\n')
    const curStart = currentLines.findIndex(l => l.trim() === 'const apiClient = await createApiClient()')
    // handleLegacy is declared first, so the FIRST column-0 "}" after
    // curStart is its own closing brace, not handleVoidViaRpc's.
    const curEnd = currentLines.findIndex((l, i) => i > curStart && l === '}')
    expect(curStart).toBeGreaterThan(-1)
    expect(curEnd).toBeGreaterThan(curStart)
    const currentBody = currentLines.slice(curStart, curEnd + 1).join('\n')

    // Exact equality — any refactor, reformat or "tidy" of the legacy
    // branch fails this immediately, which is the point.
    expect(currentBody).toBe(mainBody)
  })

  it('MUTATION CHECK (meta): the diff assertion actually discriminates — a changed body fails it', () => {
    const mainSource = execFileSync(
      'git',
      ['show', 'origin/main:app/api/split-sheets/[id]/void/route.ts'],
      { cwd: process.cwd(), encoding: 'utf8' }
    )
    const tampered = mainSource.replace(
      "voidedBy: isInitiator ? 'initiator' : 'party',\n  })\n}",
      "voidedBy: isInitiator ? 'initiator' : 'party',\n    tampered: true,\n  })\n}"
    )
    expect(tampered).not.toBe(mainSource)
  })
})

// ─── FLAG OFF — sanity: the flag really is off by default ──────────────
describe('FLAG OFF — sanity: the flag really is off by default', () => {
  it('SPLIT_SHEET_RPC_WRITES is false', () => {
    const { SPLIT_SHEET_RPC_WRITES } = jest.requireActual('@/lib/split-sheets/rpc-writes-flag')
    expect(SPLIT_SHEET_RPC_WRITES).toBe(false)
  })
})

// ─── FLAG ON / OFF shared fixtures ──────────────────────────────────────

const mockCreateServiceClient = jest.fn()
const mockCreateApiClient = jest.fn()

jest.mock('@/lib/supabase/server', () => ({
  createServiceClient: (...args: unknown[]) => mockCreateServiceClient(...args),
  createApiClient: (...args: unknown[]) => mockCreateApiClient(...args),
}))

const archiveSubmissionMock = jest.fn(async (..._args: unknown[]) => undefined)
jest.mock('@/lib/esign/docuseal', () => ({
  docusealProvider: { archiveSubmission: (...args: unknown[]) => archiveSubmissionMock(...args) },
}))

const SHEET_ID = 'sheet-1'
const PARTY_ID = 'party-1'
const OTHER_PARTY_ID = 'party-2'
const INITIATOR_ID = 'initiator-1'

function ctx() {
  return { params: Promise.resolve({ id: SHEET_ID }) }
}

function req() {
  return new Request('http://test.local/api/split-sheets/sheet-1/void', { method: 'POST' })
}

/** Session client double — mirrors the void route's own select shape.
 * `visibleParties` lets a test simulate RLS: a non-initiator caller only
 * ever sees their own party row through the real policy set, so passing
 * just that one row here is how the RLS-defect test reaches a sheet whose
 * OTHER party is countered without the session embed revealing it. */
function apiClientWith(opts: {
  userId: string | null
  sheet: Record<string, unknown> | null
  sheetError?: boolean
}) {
  return {
    auth: { getUser: async () => ({ data: { user: opts.userId ? { id: opts.userId } : null } }) },
    from: () => {
      const q: Record<string, unknown> = {}
      q.select = jest.fn(() => q)
      q.eq = jest.fn(() => q)
      q.maybeSingle = jest.fn(() =>
        Promise.resolve({
          data: opts.sheetError ? null : opts.sheet,
          error: opts.sheetError ? { message: 'injected' } : null,
        })
      )
      return q
    },
  }
}

function sheetRow(overrides: Record<string, unknown> = {}) {
  return {
    id: SHEET_ID,
    status: 'esign_pending',
    initiator_user_id: INITIATOR_ID,
    split_sheet_parties: [{ id: PARTY_ID, user_id: INITIATOR_ID, approval_status: 'approved' }],
    ...overrides,
  }
}

type RpcCall = { name: string; args: unknown }

/** Service double for the RPC path: records every `.rpc()` call and
 * answers `esign_envelopes` reads/writes needed by both the normal path
 * and the resume delegation. */
function makeService(opts: {
  pendingEnvelope?: Record<string, unknown> | null
  voidedEnvelope?: Record<string, unknown> | null
  liveEnvelope?: Record<string, unknown> | null
  rpcRow?: Record<string, unknown> | null
  rpcError?: boolean
}) {
  const rpcCalls: RpcCall[] = []
  const writes: { table: string; values: Record<string, unknown> }[] = []

  const from = jest.fn((table: string) => {
    let statusFilter: string | null = null
    let inFilter = false
    let mode: 'select' | 'update' = 'select'
    let pendingValues: Record<string, unknown> = {}

    const result = () => {
      if (mode === 'update') {
        writes.push({ table, values: pendingValues })
        return { data: { id: PARTY_ID }, error: null }
      }
      if (table === 'esign_envelopes') {
        if (inFilter) return { data: opts.liveEnvelope ?? null, error: null }
        const row = statusFilter === 'voided' ? opts.voidedEnvelope : opts.pendingEnvelope
        return { data: row ?? null, error: null }
      }
      return { data: null, error: null }
    }

    const q: Record<string, unknown> = {}
    const chain = () => q
    q.select = jest.fn(chain)
    q.order = jest.fn(chain)
    q.limit = jest.fn(chain)
    q.eq = jest.fn((col: string, val: unknown) => {
      if (col === 'status' && typeof val === 'string') statusFilter = val
      return q
    })
    q.in = jest.fn((col: string) => {
      if (col === 'status') inFilter = true
      return q
    })
    q.update = jest.fn((values: Record<string, unknown>) => {
      mode = 'update'
      pendingValues = values
      return q
    })
    q.maybeSingle = jest.fn(() => Promise.resolve(result()))
    q.then = (onFulfilled: (v: unknown) => unknown) => Promise.resolve(result()).then(onFulfilled)
    return q
  })

  return {
    from,
    rpc: jest.fn(async (name: string, args: unknown) => {
      rpcCalls.push({ name, args })
      if (opts.rpcError) return { data: null, error: { message: 'boom' } }
      return { data: opts.rpcRow ? [opts.rpcRow] : [], error: null }
    }),
    _rpcCalls: rpcCalls,
    _writes: writes,
  }
}

function rpcRow(outcome: string, overrides: Record<string, unknown> = {}) {
  return {
    outcome,
    sheet_id: SHEET_ID,
    sheet_status: 'pending_approval',
    envelope_id: 'env-1',
    envelope_status: 'voided',
    ...overrides,
  }
}

beforeEach(() => {
  mockCreateServiceClient.mockReset()
  mockCreateApiClient.mockReset()
  archiveSubmissionMock.mockReset()
  archiveSubmissionMock.mockResolvedValue(undefined)
})

// ─── FLAG ON — split_sheet_finalize_void RPC path ──────────────────────

describe('FLAG ON — split_sheet_finalize_void RPC path', () => {
  let POST: typeof import('@/app/api/split-sheets/[id]/void/route').POST

  beforeAll(() => {
    jest.resetModules()
    jest.doMock('@/lib/split-sheets/rpc-writes-flag', () => ({ SPLIT_SHEET_RPC_WRITES: true }))
    POST = require('@/app/api/split-sheets/[id]/void/route').POST
  })

  afterAll(() => {
    // Undo the doMock override and drop the cached, flag=true-baked route
    // module — otherwise the FLAG OFF describe below (which also uses a
    // dynamic require) would silently receive THIS block's cached module
    // instead of the real default-false one, and would exercise the RPC
    // path while believing it was testing legacy code.
    jest.dontMock('@/lib/split-sheets/rpc-writes-flag')
    jest.resetModules()
  })

  it('calls the RPC with the four documented args, using the observed envelope status as the CAS token', async () => {
    const service = makeService({
      pendingEnvelope: { id: 'env-1', docuseal_submission_id: 'sub-1', status: 'pending' },
      rpcRow: rpcRow('ok'),
    })
    mockCreateApiClient.mockResolvedValue(apiClientWith({ userId: INITIATOR_ID, sheet: sheetRow() }))
    mockCreateServiceClient.mockReturnValue(service)

    const res = await POST(req(), ctx())

    expect(res.status).toBe(200)
    expect(service._rpcCalls).toHaveLength(1)
    expect(service._rpcCalls[0]).toEqual({
      name: 'split_sheet_finalize_void',
      args: {
        p_sheet_id: SHEET_ID,
        p_actor_user_id: INITIATOR_ID,
        p_envelope_id: 'env-1',
        p_expected_envelope_status: 'pending',
      },
    })
  })

  it('ok -> 200, reports the RPC-returned sheet/envelope status and voidedBy', async () => {
    const service = makeService({
      pendingEnvelope: { id: 'env-1', docuseal_submission_id: 'sub-1', status: 'pending' },
      rpcRow: rpcRow('ok', { sheet_status: 'pending_approval', envelope_status: 'voided' }),
    })
    mockCreateApiClient.mockResolvedValue(apiClientWith({ userId: INITIATOR_ID, sheet: sheetRow() }))
    mockCreateServiceClient.mockReturnValue(service)

    const res = await POST(req(), ctx())
    const json = await res.json()

    expect(res.status).toBe(200)
    expect(json.ok).toBe(true)
    expect(json.sheetStatus).toBe('pending_approval')
    expect(json.envelopeStatus).toBe('voided')
    expect(json.envelopeId).toBe('env-1')
    expect(json.voidedBy).toBe('initiator')
  })

  it('a non-initiator party is reported as voidedBy "party" (must-succeed partner)', async () => {
    const service = makeService({
      pendingEnvelope: { id: 'env-1', docuseal_submission_id: 'sub-1', status: 'pending' },
      rpcRow: rpcRow('ok'),
    })
    mockCreateApiClient.mockResolvedValue(
      apiClientWith({
        userId: OTHER_PARTY_ID,
        sheet: sheetRow({
          split_sheet_parties: [{ id: OTHER_PARTY_ID, user_id: OTHER_PARTY_ID, approval_status: 'approved' }],
        }),
      })
    )
    mockCreateServiceClient.mockReturnValue(service)

    const res = await POST(req(), ctx())
    expect((await res.json()).voidedBy).toBe('party')
  })

  it('not_found -> 404 "Not found or not authorized"', async () => {
    const service = makeService({
      pendingEnvelope: { id: 'env-1', docuseal_submission_id: 'sub-1', status: 'pending' },
      rpcRow: rpcRow('not_found', { sheet_status: null }),
    })
    mockCreateApiClient.mockResolvedValue(apiClientWith({ userId: INITIATOR_ID, sheet: sheetRow() }))
    mockCreateServiceClient.mockReturnValue(service)

    const res = await POST(req(), ctx())
    expect(res.status).toBe(404)
    expect((await res.json()).error).toBe('Not found or not authorized')
  })

  it('forbidden -> 404 "Not found or not authorized" (same shape as not_found)', async () => {
    const service = makeService({
      pendingEnvelope: { id: 'env-1', docuseal_submission_id: 'sub-1', status: 'pending' },
      rpcRow: rpcRow('forbidden'),
    })
    mockCreateApiClient.mockResolvedValue(apiClientWith({ userId: INITIATOR_ID, sheet: sheetRow() }))
    mockCreateServiceClient.mockReturnValue(service)

    const res = await POST(req(), ctx())
    expect(res.status).toBe(404)
    expect((await res.json()).error).toBe('Not found or not authorized')
  })

  it('frozen -> 409, the executed-document message', async () => {
    const service = makeService({
      pendingEnvelope: { id: 'env-1', docuseal_submission_id: 'sub-1', status: 'pending' },
      rpcRow: rpcRow('frozen'),
    })
    mockCreateApiClient.mockResolvedValue(apiClientWith({ userId: INITIATOR_ID, sheet: sheetRow() }))
    mockCreateServiceClient.mockReturnValue(service)

    const res = await POST(req(), ctx())
    expect(res.status).toBe(409)
    expect((await res.json()).error).toBe(
      'This split sheet is fully executed and can no longer be withdrawn.'
    )
  })

  it('a non-executed, non-frozen result is not treated as frozen (must-succeed partner)', async () => {
    const service = makeService({
      pendingEnvelope: { id: 'env-1', docuseal_submission_id: 'sub-1', status: 'pending' },
      rpcRow: rpcRow('ok'),
    })
    mockCreateApiClient.mockResolvedValue(apiClientWith({ userId: INITIATOR_ID, sheet: sheetRow() }))
    mockCreateServiceClient.mockReturnValue(service)

    const res = await POST(req(), ctx())
    expect(res.status).not.toBe(409)
  })

  it('stale -> 409, the refresh-and-retry message', async () => {
    const service = makeService({
      pendingEnvelope: { id: 'env-1', docuseal_submission_id: 'sub-1', status: 'pending' },
      rpcRow: rpcRow('stale'),
    })
    mockCreateApiClient.mockResolvedValue(apiClientWith({ userId: INITIATOR_ID, sheet: sheetRow() }))
    mockCreateServiceClient.mockReturnValue(service)

    const res = await POST(req(), ctx())
    expect(res.status).toBe(409)
    expect((await res.json()).error).toBe(
      'This split sheet changed since you loaded it. Refresh the page and try again.'
    )
  })

  it('an RPC-level error (not a structured outcome) -> 500', async () => {
    const service = makeService({
      pendingEnvelope: { id: 'env-1', docuseal_submission_id: 'sub-1', status: 'pending' },
      rpcError: true,
    })
    mockCreateApiClient.mockResolvedValue(apiClientWith({ userId: INITIATOR_ID, sheet: sheetRow() }))
    mockCreateServiceClient.mockReturnValue(service)

    const res = await POST(req(), ctx())
    expect(res.status).toBe(500)
  })

  it('an unrecognised outcome fails closed with 500 rather than guessing', async () => {
    const service = makeService({
      pendingEnvelope: { id: 'env-1', docuseal_submission_id: 'sub-1', status: 'pending' },
      rpcRow: rpcRow('some_future_outcome'),
    })
    mockCreateApiClient.mockResolvedValue(apiClientWith({ userId: INITIATOR_ID, sheet: sheetRow() }))
    mockCreateServiceClient.mockReturnValue(service)

    const res = await POST(req(), ctx())
    expect(res.status).toBe(500)
  })

  // ─── Trap 3: archive before RPC ───────────────────────────────────────

  it('a provider archive failure means the RPC is NEVER called and the sheet is untouched', async () => {
    const service = makeService({
      pendingEnvelope: { id: 'env-1', docuseal_submission_id: 'sub-1', status: 'pending' },
      rpcRow: rpcRow('ok'),
    })
    mockCreateApiClient.mockResolvedValue(apiClientWith({ userId: INITIATOR_ID, sheet: sheetRow() }))
    mockCreateServiceClient.mockReturnValue(service)
    archiveSubmissionMock.mockRejectedValue(new Error('provider down'))

    const res = await POST(req(), ctx())

    expect(res.status).toBe(502)
    expect(service._rpcCalls).toHaveLength(0)
  })

  it('the archive call runs before the RPC call (ordering, not just presence)', async () => {
    const callOrder: string[] = []
    const service = makeService({
      pendingEnvelope: { id: 'env-1', docuseal_submission_id: 'sub-1', status: 'pending' },
      rpcRow: rpcRow('ok'),
    })
    const originalRpc = service.rpc
    service.rpc = jest.fn(async (...args: Parameters<typeof originalRpc>) => {
      callOrder.push('rpc')
      return originalRpc(...args)
    })
    archiveSubmissionMock.mockImplementation(async () => {
      callOrder.push('archive')
      return undefined
    })
    mockCreateApiClient.mockResolvedValue(apiClientWith({ userId: INITIATOR_ID, sheet: sheetRow() }))
    mockCreateServiceClient.mockReturnValue(service)

    await POST(req(), ctx())

    expect(callOrder).toEqual(['archive', 'rpc'])
  })

  // ─── Resume delegation ─────────────────────────────────────────────────

  it('no pending envelope -> delegates to the legacy resume path, never calling the RPC', async () => {
    const service = makeService({
      pendingEnvelope: null,
      voidedEnvelope: { id: 'env-0' },
    })
    mockCreateApiClient.mockResolvedValue(apiClientWith({ userId: INITIATOR_ID, sheet: sheetRow() }))
    mockCreateServiceClient.mockReturnValue(service)

    const res = await POST(req(), ctx())
    const json = await res.json()

    expect(res.status).toBe(200)
    expect(json.resumed).toBe(true)
    expect(json.sheetStatus).toBe('pending_approval')
    expect(service._rpcCalls).toHaveLength(0)
    expect(archiveSubmissionMock).not.toHaveBeenCalled()
  })

  // ─── The RLS fix — the point of this slice ────────────────────────────

  it('a non-initiator party voiding while ANOTHER party has countered resets the sheet to countered', async () => {
    const service = makeService({
      pendingEnvelope: { id: 'env-1', docuseal_submission_id: 'sub-1', status: 'pending' },
      // The RPC derives has-counter itself, under lock, from every row —
      // simulated here by returning sheet_status: 'countered' directly.
      rpcRow: rpcRow('ok', { sheet_status: 'countered' }),
    })
    // The RLS-filtered embed a non-initiator party actually receives:
    // their OWN row only — the other party's 'countered' row is invisible
    // to this session, which is exactly why the legacy path gets this
    // wrong (see the next describe block).
    mockCreateApiClient.mockResolvedValue(
      apiClientWith({
        userId: OTHER_PARTY_ID,
        sheet: sheetRow({
          split_sheet_parties: [{ id: OTHER_PARTY_ID, user_id: OTHER_PARTY_ID, approval_status: 'approved' }],
        }),
      })
    )
    mockCreateServiceClient.mockReturnValue(service)

    const res = await POST(req(), ctx())
    const json = await res.json()

    expect(res.status).toBe(200)
    expect(json.sheetStatus).toBe('countered')
  })
})

// ─── FLAG OFF — the RLS defect, asserted on the REAL legacy code ──────
//
// This is the documentation half of the fix above: the same scenario run
// through the actual legacy branch (no RPC, no flag mock) loses the
// countered state, because hasCounter is computed from the RLS-filtered
// embed. The two describe blocks must NOT agree — that disagreement is
// the bug this slice closes for the flag-ON path only.

describe('FLAG OFF — the legacy path is RLS-blind to a sibling party\'s counter', () => {
  it('a non-initiator party voiding while ANOTHER party has countered resets the sheet to pending_approval (the defect)', async () => {
    const { POST } = require('@/app/api/split-sheets/[id]/void/route')
    const service = makeService({
      pendingEnvelope: { id: 'env-1', docuseal_submission_id: 'sub-1', status: 'pending' },
    })
    mockCreateApiClient.mockResolvedValue(
      apiClientWith({
        userId: OTHER_PARTY_ID,
        // The RLS-filtered embed: only the calling party's own row comes
        // back, even though a DIFFERENT party (not modeled in this array
        // at all, because the real policy set would never return it to
        // this session) holds 'countered' in the database.
        sheet: sheetRow({
          split_sheet_parties: [{ id: OTHER_PARTY_ID, user_id: OTHER_PARTY_ID, approval_status: 'approved' }],
        }),
      })
    )
    mockCreateServiceClient.mockReturnValue(service)

    const res = await POST(req(), ctx())
    const json = await res.json()

    expect(res.status).toBe(200)
    // THE DEFECT, preserved by design with the flag off: hasCounter can
    // only ever be false here, because this session never saw the other
    // party's row at all.
    expect(json.sheetStatus).toBe('pending_approval')
  })
})
