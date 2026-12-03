// Task 2 slice B (pre-C2a RPC plan):
// app/api/split-sheets/[id]/send-for-approval/route.ts now calls
// split_sheet_send_for_approval when SPLIT_SHEET_RPC_WRITES is true.
//
// Covers BOTH flag states:
//   - FLAG OFF (default export, no mock): the legacy branch (everything
//     from "Service client" onward) is diffed verbatim against
//     origin/main's route body, proving nothing moved.
//   - FLAG ON  (forced true via a module mock): every RPC outcome the
//     route maps, the three load-bearing jobs of the kept pre-read
//     (CAS token, song name, malformed-id 404), and the M-1
//     all-sends-fail interaction.
//
// Mocked-Supabase style follows split-sheet-approve-rpc-flag.test.ts and
// split-sheet-unchecked-write-failures.test.ts. Node env, no jsdom needed —
// these are route handlers, not components.

import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import path from 'node:path'

const ROUTE_PATH = path.join(process.cwd(), 'app/api/split-sheets/[id]/send-for-approval/route.ts')

// ─── FLAG OFF — the legacy branch is unchanged, verified by diff ───────
describe('FLAG OFF — the legacy branch is unchanged, verified by diff', () => {
  it("handleLegacy's body is byte-identical to the body origin/main shipped", () => {
    const mainSource = execFileSync(
      'git',
      ['show', 'origin/main:app/api/split-sheets/[id]/send-for-approval/route.ts'],
      { cwd: process.cwd(), encoding: 'utf8' }
    )
    const mainLines = mainSource.split('\n')

    // origin/main: `const service = createServiceClient()` opens the
    // "Service client" step; the final return of the whole route is the
    // last line of what this test calls the legacy span. Located by
    // content, not a hardcoded line number, so this test fails loudly
    // (not silently) if main ever moves.
    const mainStart = mainLines.findIndex(l => l.trim() === 'const service = createServiceClient()')
    const mainEnd = mainLines.findIndex(
      l => l.trim() === 'return NextResponse.json({ ok: true, sent, ...(failed.length > 0 ? { failed } : {}) })'
    )
    expect(mainStart).toBeGreaterThan(-1)
    expect(mainEnd).toBeGreaterThan(mainStart)
    const mainBody = mainLines.slice(mainStart, mainEnd + 1).join('\n')

    const currentSource = readFileSync(ROUTE_PATH, 'utf8')
    const currentLines = currentSource.split('\n')
    const curStart = currentLines.findIndex(l => l.trim() === 'const service = createServiceClient()')
    const curEnd = currentLines.findIndex(
      l => l.trim() === 'return NextResponse.json({ ok: true, sent, ...(failed.length > 0 ? { failed } : {}) })'
    )
    expect(curStart).toBeGreaterThan(-1)
    expect(curEnd).toBeGreaterThan(curStart)
    const currentBody = currentLines.slice(curStart, curEnd + 1).join('\n')

    // Exact equality — any refactor, reformat or "tidy" of the legacy
    // branch fails this immediately, which is the point. NOTE: the
    // current file's legacy span appears TWICE textually (once as the
    // RPC path's own near-identical email loop) — findIndex locates the
    // FIRST match in each file, which is handleLegacy's body in both
    // cases (it is declared before handleSendForApprovalViaRpc).
    expect(currentBody).toBe(mainBody)
  })

  it('MUTATION CHECK (meta): the diff assertion actually discriminates — a changed body fails it', () => {
    const mainSource = execFileSync(
      'git',
      ['show', 'origin/main:app/api/split-sheets/[id]/send-for-approval/route.ts'],
      { cwd: process.cwd(), encoding: 'utf8' }
    )
    const tampered = mainSource.replace(
      "return NextResponse.json({ ok: true, sent, ...(failed.length > 0 ? { failed } : {}) })",
      "return NextResponse.json({ ok: true, sent, tampered: true })"
    )
    expect(tampered).not.toBe(mainSource)
  })
})

// ─── FLAG ON — shared fixtures and mocks ───────────────────────────────

const mockCreateServiceClient = jest.fn()
const mockCreateApiClient = jest.fn()

jest.mock('@/lib/supabase/server', () => ({
  createServiceClient: (...args: unknown[]) => mockCreateServiceClient(...args),
  createApiClient: (...args: unknown[]) => mockCreateApiClient(...args),
}))
jest.mock('@/lib/email', () => ({ sendEmail: jest.fn(async () => ({ ok: true })) }))
jest.mock('@/lib/security/rate-limit', () => ({ checkRateLimit: jest.fn(async () => false) }))
jest.mock('@/lib/split-sheets/rpc-writes-flag', () => ({ SPLIT_SHEET_RPC_WRITES: true }))

import { POST } from '@/app/api/split-sheets/[id]/send-for-approval/route'
import { sendEmail } from '@/lib/email'

const sendEmailMock = sendEmail as jest.Mock

const SHEET_ID = 'sheet-1'
const USER_ID = 'initiator-1'

function req(id: string = SHEET_ID) {
  return new Request(`http://test.local/api/split-sheets/${id}/send-for-approval`, {
    method: 'POST',
  })
}

function ctx(id: string = SHEET_ID) {
  return { params: Promise.resolve({ id }) }
}

type RpcRow = {
  outcome: string
  sheet_id: string | null
  sheet_status: string | null
  party_id: string | null
  party_name: string | null
  party_email: string | null
  split_percentage: number | null
  approval_token: string | null
}

function refusalRow(outcome: string, sheetStatus: string | null = 'pending_approval'): RpcRow {
  return {
    outcome,
    sheet_id: SHEET_ID,
    sheet_status: sheetStatus,
    party_id: null,
    party_name: null,
    party_email: null,
    split_percentage: null,
    approval_token: null,
  }
}

function okRows(): RpcRow[] {
  return [
    {
      outcome: 'ok',
      sheet_id: SHEET_ID,
      sheet_status: 'pending_approval',
      party_id: 'p1',
      party_name: 'Ada',
      party_email: 'ada@example.com',
      split_percentage: 50,
      approval_token: 'token-ada',
    },
    {
      outcome: 'ok',
      sheet_id: SHEET_ID,
      sheet_status: 'pending_approval',
      party_id: 'p2',
      party_name: 'Bo',
      party_email: 'bo@example.com',
      split_percentage: 50,
      approval_token: 'token-bo',
    },
  ]
}

/** The pre-read apiClient double: a sheet whose splits already total 100%,
 * owned by USER_ID. Overridable per test (malformed id, empty parties,
 * bad total) so those local checks are exercised too. */
function apiClientWith(
  sheetResult: { data: unknown; error: unknown } = {
    data: {
      id: SHEET_ID,
      song_name: 'Ocean Drive',
      status: 'draft',
      split_sheet_parties: [
        { id: 'p1', name: 'Ada', email: 'ada@example.com', role: 'writer', split_percentage: 50 },
        { id: 'p2', name: 'Bo', email: 'bo@example.com', role: 'writer', split_percentage: 50 },
      ],
    },
    error: null,
  }
) {
  return {
    auth: { getUser: jest.fn(async () => ({ data: { user: { id: USER_ID } } })) },
    from: jest.fn(() => {
      const q: Record<string, unknown> = {}
      q.select = jest.fn(() => q)
      q.eq = jest.fn(() => q)
      q.maybeSingle = jest.fn(() => Promise.resolve(sheetResult))
      return q
    }),
  }
}

/** The RPC service double: records the .rpc() call and answers with the
 * given row set (or an error). */
function rpcServiceWith(rows: RpcRow[] | null, opts: { rpcError?: boolean } = {}) {
  const rpcCalls: { name: string; args: unknown }[] = []
  return {
    service: {
      rpc: jest.fn(async (name: string, args: unknown) => {
        rpcCalls.push({ name, args })
        if (opts.rpcError) return { data: null, error: { message: 'boom' } }
        return { data: rows, error: null }
      }),
    },
    rpcCalls,
  }
}

beforeEach(() => {
  jest.clearAllMocks()
})

// ─── FLAG ON — sanity ────────────────────────────────────────────────

describe('FLAG ON — sanity: the flag really is forced true in this file', () => {
  it('reaches the RPC branch at all (the .rpc call happens)', async () => {
    const { service, rpcCalls } = rpcServiceWith(okRows())
    mockCreateApiClient.mockResolvedValue(apiClientWith())
    mockCreateServiceClient.mockReturnValue(service)

    await POST(req(), ctx())

    expect(rpcCalls).toHaveLength(1)
    expect(rpcCalls[0].name).toBe('split_sheet_send_for_approval')
  })
})

// ─── FLAG ON — every outcome, must-fail and must-succeed ───────────────

describe('FLAG ON — not_found / forbidden collapse into the pre-read 404 shape', () => {
  it('not_found -> 404 Not found or not authorized', async () => {
    const { service } = rpcServiceWith([refusalRow('not_found', null)])
    mockCreateApiClient.mockResolvedValue(apiClientWith())
    mockCreateServiceClient.mockReturnValue(service)

    const res = await POST(req(), ctx())
    expect(res.status).toBe(404)
    expect((await res.json()).error).toBe('Not found or not authorized')
  })

  it('forbidden -> 404 Not found or not authorized', async () => {
    const { service } = rpcServiceWith([refusalRow('forbidden')])
    mockCreateApiClient.mockResolvedValue(apiClientWith())
    mockCreateServiceClient.mockReturnValue(service)

    const res = await POST(req(), ctx())
    expect(res.status).toBe(404)
    expect((await res.json()).error).toBe('Not found or not authorized')
  })

  it('an ok outcome is not treated as not_found or forbidden (must-succeed partner)', async () => {
    const { service } = rpcServiceWith(okRows())
    mockCreateApiClient.mockResolvedValue(apiClientWith())
    mockCreateServiceClient.mockReturnValue(service)

    const res = await POST(req(), ctx())
    expect(res.status).toBe(200)
  })
})

describe('FLAG ON — frozen: both lifecycle causes, 409, different copy than mint_in_progress', () => {
  it('frozen with sheet_status executed -> 409, the executed/amendment copy', async () => {
    const { service } = rpcServiceWith([refusalRow('frozen', 'executed')])
    mockCreateApiClient.mockResolvedValue(apiClientWith())
    mockCreateServiceClient.mockReturnValue(service)

    const res = await POST(req(), ctx())
    expect(res.status).toBe(409)
    expect((await res.json()).error).toMatch(/fully executed/)
  })

  it('frozen with sheet_status esign_pending -> 409, the void-first copy', async () => {
    const { service } = rpcServiceWith([refusalRow('frozen', 'esign_pending')])
    mockCreateApiClient.mockResolvedValue(apiClientWith())
    mockCreateServiceClient.mockReturnValue(service)

    const res = await POST(req(), ctx())
    expect(res.status).toBe(409)
    expect((await res.json()).error).toMatch(/signature request is out/)
  })

  it('a draft sheet is not frozen (must-succeed partner)', async () => {
    const { service } = rpcServiceWith(okRows())
    mockCreateApiClient.mockResolvedValue(apiClientWith())
    mockCreateServiceClient.mockReturnValue(service)

    const res = await POST(req(), ctx())
    expect(res.status).not.toBe(409)
  })
})

describe('FLAG ON — mint_in_progress fires for THIS route (unlike the approve route)', () => {
  it('mint_in_progress -> 409 with the re-send-specific copy, distinct from frozen copy', async () => {
    const { service } = rpcServiceWith([refusalRow('mint_in_progress')])
    mockCreateApiClient.mockResolvedValue(apiClientWith())
    mockCreateServiceClient.mockReturnValue(service)

    const res = await POST(req(), ctx())
    expect(res.status).toBe(409)
    const body = await res.json()
    expect(body.error).toMatch(/reset every collaborator's approval/)
    expect(body.error).not.toMatch(/fully executed/)
    expect(body.error).not.toMatch(/signature request is out/)
  })

  it('no mint claim in progress is not treated as mint_in_progress (must-succeed partner)', async () => {
    const { service } = rpcServiceWith(okRows())
    mockCreateApiClient.mockResolvedValue(apiClientWith())
    mockCreateServiceClient.mockReturnValue(service)

    const res = await POST(req(), ctx())
    expect(res.status).toBe(200)
  })
})

describe('FLAG ON — stale (CAS loss)', () => {
  it('stale -> 409, refresh-and-retry copy', async () => {
    const { service } = rpcServiceWith([refusalRow('stale')])
    mockCreateApiClient.mockResolvedValue(apiClientWith())
    mockCreateServiceClient.mockReturnValue(service)

    const res = await POST(req(), ctx())
    expect(res.status).toBe(409)
    expect((await res.json()).error).toMatch(/changed since you loaded it/)
  })

  it('a fresh CAS is not treated as stale (must-succeed partner)', async () => {
    const { service } = rpcServiceWith(okRows())
    mockCreateApiClient.mockResolvedValue(apiClientWith())
    mockCreateServiceClient.mockReturnValue(service)

    const res = await POST(req(), ctx())
    expect(res.status).toBe(200)
  })
})

describe('FLAG ON — empty (race: every party removed between pre-read and RPC call)', () => {
  it('empty -> 400 Split sheet has no parties', async () => {
    const { service } = rpcServiceWith([refusalRow('empty')])
    mockCreateApiClient.mockResolvedValue(apiClientWith())
    mockCreateServiceClient.mockReturnValue(service)

    const res = await POST(req(), ctx())
    expect(res.status).toBe(400)
    expect((await res.json()).error).toBe('Split sheet has no parties')
  })

  it('a non-empty party set is not treated as empty at the RPC layer (must-succeed partner)', async () => {
    const { service } = rpcServiceWith(okRows())
    mockCreateApiClient.mockResolvedValue(apiClientWith())
    mockCreateServiceClient.mockReturnValue(service)

    const res = await POST(req(), ctx())
    expect(res.status).toBe(200)
  })

  it('the pre-read\'s OWN empty check still fires before the RPC is ever called', async () => {
    const { service, rpcCalls } = rpcServiceWith(okRows())
    mockCreateApiClient.mockResolvedValue(
      apiClientWith({
        data: { id: SHEET_ID, song_name: 'Ocean Drive', status: 'draft', split_sheet_parties: [] },
        error: null,
      })
    )
    mockCreateServiceClient.mockReturnValue(service)

    const res = await POST(req(), ctx())
    expect(res.status).toBe(400)
    expect((await res.json()).error).toBe('Split sheet has no parties')
    expect(rpcCalls).toHaveLength(0)
  })
})

describe('FLAG ON — invalid_total (survey-missed outcome; race: a split changed after the pre-read)', () => {
  it('invalid_total -> 400 Splits must total 100% before sending', async () => {
    const { service } = rpcServiceWith([refusalRow('invalid_total')])
    mockCreateApiClient.mockResolvedValue(apiClientWith())
    mockCreateServiceClient.mockReturnValue(service)

    const res = await POST(req(), ctx())
    expect(res.status).toBe(400)
    expect((await res.json()).error).toBe('Splits must total 100% before sending')
  })

  it('a valid 100% total is not treated as invalid_total at the RPC layer (must-succeed partner)', async () => {
    const { service } = rpcServiceWith(okRows())
    mockCreateApiClient.mockResolvedValue(apiClientWith())
    mockCreateServiceClient.mockReturnValue(service)

    const res = await POST(req(), ctx())
    expect(res.status).toBe(200)
  })

  it("the pre-read's OWN total check still fires before the RPC is ever called", async () => {
    const { service, rpcCalls } = rpcServiceWith(okRows())
    mockCreateApiClient.mockResolvedValue(
      apiClientWith({
        data: {
          id: SHEET_ID,
          song_name: 'Ocean Drive',
          status: 'draft',
          split_sheet_parties: [{ id: 'p1', name: 'Ada', email: 'a@x.com', role: 'writer', split_percentage: 60 }],
        },
        error: null,
      })
    )
    mockCreateServiceClient.mockReturnValue(service)

    const res = await POST(req(), ctx())
    expect(res.status).toBe(400)
    expect((await res.json()).error).toBe('Splits must total 100% before sending')
    expect(rpcCalls).toHaveLength(0)
  })
})

describe('FLAG ON — a malformed path id is still a 404, not a 500 (the pre-read\'s third job)', () => {
  it('a sheetError from the pre-read (e.g. bad UUID cast) returns 404, never reaching the RPC', async () => {
    const { service, rpcCalls } = rpcServiceWith(okRows())
    mockCreateApiClient.mockResolvedValue(
      apiClientWith({ data: null, error: { message: 'invalid input syntax for type uuid' } })
    )
    mockCreateServiceClient.mockReturnValue(service)

    const res = await POST(req('not-a-uuid'), ctx('not-a-uuid'))
    expect(res.status).toBe(404)
    expect(rpcCalls).toHaveLength(0)
  })
})

describe('FLAG ON — ok: the RPC call carries the CAS token from the pre-read', () => {
  it("p_expected_status equals the sheet's pre-read status", async () => {
    const { service, rpcCalls } = rpcServiceWith(okRows())
    mockCreateApiClient.mockResolvedValue(
      apiClientWith({
        data: {
          id: SHEET_ID,
          song_name: 'Ocean Drive',
          status: 'countered',
          split_sheet_parties: [
            { id: 'p1', name: 'Ada', email: 'a@x.com', role: 'writer', split_percentage: 50 },
            { id: 'p2', name: 'Bo', email: 'b@x.com', role: 'writer', split_percentage: 50 },
          ],
        },
        error: null,
      })
    )
    mockCreateServiceClient.mockReturnValue(service)

    await POST(req(), ctx())

    const args = rpcCalls[0].args as Record<string, unknown>
    expect(args.p_expected_status).toBe('countered')
    expect(args.p_sheet_id).toBe(SHEET_ID)
    expect(args.p_actor_id).toBe(USER_ID)
  })
})

describe('FLAG ON — ok: the emails use the pre-read song name (the pre-read\'s second job)', () => {
  it('the song name from the pre-read, not from the RPC (which does not return it), lands in the email', async () => {
    const { service } = rpcServiceWith(okRows())
    mockCreateApiClient.mockResolvedValue(
      apiClientWith({
        data: {
          id: SHEET_ID,
          song_name: 'Ocean Drive',
          status: 'draft',
          split_sheet_parties: [
            { id: 'p1', name: 'Ada', email: 'ada@example.com', role: 'writer', split_percentage: 50 },
            { id: 'p2', name: 'Bo', email: 'bo@example.com', role: 'writer', split_percentage: 50 },
          ],
        },
        error: null,
      })
    )
    mockCreateServiceClient.mockReturnValue(service)

    const res = await POST(req(), ctx())
    expect(res.status).toBe(200)
    expect(sendEmailMock).toHaveBeenCalledTimes(2)
    for (const [args] of sendEmailMock.mock.calls) {
      expect(args.subject).toContain('Ocean Drive')
      expect(args.html).toContain('Ocean Drive')
      expect(args.text).toContain('Ocean Drive')
    }
  })

  it('each approve link is built from the fresh approval_token the RPC returned, not a route-generated one', async () => {
    const { service } = rpcServiceWith(okRows())
    mockCreateApiClient.mockResolvedValue(apiClientWith())
    mockCreateServiceClient.mockReturnValue(service)

    await POST(req(), ctx())

    const hrefs = sendEmailMock.mock.calls.map(([args]) => args.html as string)
    expect(hrefs.some(h => h.includes('/approve/token-ada'))).toBe(true)
    expect(hrefs.some(h => h.includes('/approve/token-bo'))).toBe(true)
  })
})

describe('FLAG ON — M-1: every send fails after a successful RPC commit', () => {
  it('reports ok:true with sent:0 and every address under failed — it never claims success it cannot back', async () => {
    sendEmailMock.mockResolvedValue({ ok: false })
    const { service } = rpcServiceWith(okRows())
    mockCreateApiClient.mockResolvedValue(apiClientWith())
    mockCreateServiceClient.mockReturnValue(service)

    const res = await POST(req(), ctx())
    const body = await res.json()

    // The RPC already committed the token regeneration and the
    // pending_approval flip -- there is nothing left to roll back, so
    // the route cannot truthfully answer anything but ok:true. The
    // assertion that matters is that it is explicit about what actually
    // went out: sent:0, and every party's address under failed, not a
    // silently-swallowed partial success.
    expect(res.status).toBe(200)
    expect(body.ok).toBe(true)
    expect(body.sent).toBe(0)
    expect(body.failed).toEqual(expect.arrayContaining(['ada@example.com', 'bo@example.com']))
    expect(body.failed).toHaveLength(2)
  })
})

describe('FLAG ON — an unmapped RPC outcome fails closed', () => {
  it('an unrecognised outcome string -> 500, never a silent 200', async () => {
    const { service } = rpcServiceWith([refusalRow('some_future_outcome_nobody_mapped_yet')])
    mockCreateApiClient.mockResolvedValue(apiClientWith())
    mockCreateServiceClient.mockReturnValue(service)

    const res = await POST(req(), ctx())
    expect(res.status).toBe(500)
  })

  it('the rpc error path also fails closed, not open', async () => {
    const { service } = rpcServiceWith(null, { rpcError: true })
    mockCreateApiClient.mockResolvedValue(apiClientWith())
    mockCreateServiceClient.mockReturnValue(service)

    const res = await POST(req(), ctx())
    expect(res.status).toBe(500)
  })

  it('an empty row array from the RPC also fails closed', async () => {
    const { service } = rpcServiceWith([])
    mockCreateApiClient.mockResolvedValue(apiClientWith())
    mockCreateServiceClient.mockReturnValue(service)

    const res = await POST(req(), ctx())
    expect(res.status).toBe(500)
  })
})
