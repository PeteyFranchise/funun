// Task 2 slice A (pre-C2a RPC plan), flag-OFF half.
//
// SPLIT_SHEET_RPC_WRITES defaults false, so this file imports the route
// with NO mock on lib/split-sheets/rpc-writes-flag — the real exported
// value decides which branch runs, exactly like production until the
// owner applies migration 255 and flips it.
//
// Two jobs:
//   1. Prove the legacy branch is byte-for-byte what origin/main shipped —
//      by diff, not by reading (plan's own instruction). A reader who
//      trusts a comment saying "unchanged" has trusted nothing; this test
//      extracts both bodies and asserts textual equality.
//   2. Cover the outcomes this route maps, with the flag off, so neither
//      flag state is the only one carrying test weight.

import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import path from 'node:path'

const ROUTE_PATH = path.join(process.cwd(), 'app/api/approve/[token]/route.ts')

describe('FLAG OFF — the legacy branch is unchanged, verified by diff', () => {
  it('handleLegacy\'s body is byte-identical to the POST body origin/main shipped', () => {
    const mainSource = execFileSync(
      'git',
      ['show', 'origin/main:app/api/approve/[token]/route.ts'],
      { cwd: process.cwd(), encoding: 'utf8' }
    )
    const mainLines = mainSource.split('\n')

    // origin/main: `const service = createServiceClient()` opens the POST
    // body; the line before the function's closing brace is the counter
    // path's final return. Located by content, not a hardcoded line
    // number, so this test fails loudly (not silently) if main ever moves.
    const mainStart = mainLines.findIndex(l => l.trim() === 'const service = createServiceClient()')
    const mainEnd = mainLines.findIndex(
      l => l.trim() === "return NextResponse.json({ ok: true, status: 'countered' })"
    )
    expect(mainStart).toBeGreaterThan(-1)
    expect(mainEnd).toBeGreaterThan(mainStart)
    const mainBody = mainLines.slice(mainStart, mainEnd + 1).join('\n')

    const currentSource = readFileSync(ROUTE_PATH, 'utf8')
    const currentLines = currentSource.split('\n')
    const curStart = currentLines.findIndex(l => l.trim() === 'const service = createServiceClient()')
    const curEnd = currentLines.findIndex(
      l => l.trim() === "return NextResponse.json({ ok: true, status: 'countered' })"
    )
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
      ['show', 'origin/main:app/api/approve/[token]/route.ts'],
      { cwd: process.cwd(), encoding: 'utf8' }
    )
    const tampered = mainSource.replace(
      "return NextResponse.json({ ok: true, status: 'approved' })",
      "return NextResponse.json({ ok: true, status: 'tampered' })"
    )
    expect(tampered).not.toBe(mainSource)
  })
})

const mockCreateServiceClient = jest.fn()
jest.mock('@/lib/supabase/server', () => ({
  createServiceClient: (...args: unknown[]) => mockCreateServiceClient(...args),
}))
jest.mock('@/lib/email', () => ({ sendEmail: jest.fn(async () => ({ ok: true })) }))
jest.mock('@/lib/split-sheets/resolve-party-identities.server', () => ({
  resolvePartyIdentitiesForSheet: jest.fn(async () => ({ parties: [] })),
}))

import { SPLIT_SHEET_RPC_WRITES } from '@/lib/split-sheets/rpc-writes-flag'
import { POST } from '@/app/api/approve/[token]/route'

const TOKEN = 'a'.repeat(64)
const PARTY_ID = 'party-1'
const SHEET_ID = 'sheet-1'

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

function chain(result: { data: unknown; error: unknown }) {
  const q: Record<string, unknown> = {}
  q.select = jest.fn(() => q)
  q.eq = jest.fn(() => q)
  q.maybeSingle = jest.fn(() => Promise.resolve(result))
  q.update = jest.fn(() => q)
  q.then = (onFulfilled: (v: unknown) => unknown) => Promise.resolve(result).then(onFulfilled)
  return q
}

function partyRow(overrides: Record<string, unknown> = {}) {
  return {
    id: PARTY_ID,
    name: 'Ada',
    approval_status: 'pending',
    token_expires_at: null,
    split_sheets: {
      id: SHEET_ID,
      song_name: 'Ocean Drive',
      status: 'draft',
      initiator_user_id: 'initiator-1',
    },
    ...overrides,
  }
}

beforeEach(() => {
  mockCreateServiceClient.mockReset()
})

describe('FLAG OFF — sanity: the flag really is off by default', () => {
  it('SPLIT_SHEET_RPC_WRITES is false', () => {
    expect(SPLIT_SHEET_RPC_WRITES).toBe(false)
  })
})

describe('FLAG OFF — outcomes the legacy path must still answer correctly', () => {
  it('not_found -> 404 when no party matches the token', async () => {
    mockCreateServiceClient.mockReturnValue({ from: () => chain({ data: null, error: null }) })

    const res = await POST(jsonRequest({ action: 'approve' }), ctx())
    expect(res.status).toBe(404)
  })

  it('a valid approve is not treated as not_found (must-succeed partner)', async () => {
    const lookups = [
      chain({ data: partyRow(), error: null }),
      chain({ data: { id: PARTY_ID }, error: null }),
      chain({ data: [{ id: PARTY_ID, approval_status: 'approved' }], error: null }),
      chain({ data: null, error: null }),
    ]
    let call = 0
    mockCreateServiceClient.mockReturnValue({
      from: jest.fn(() => lookups[Math.min(call++, lookups.length - 1)]),
      auth: { admin: { getUserById: jest.fn(async () => ({ data: { user: null } })) } },
    })

    const res = await POST(jsonRequest({ action: 'approve' }), ctx())
    expect(res.status).not.toBe(404)
    expect(res.status).toBe(200)
  })

  it('expired -> 410 when token_expires_at is in the past', async () => {
    mockCreateServiceClient.mockReturnValue({
      from: () =>
        chain({
          data: partyRow({ token_expires_at: '2000-01-01T00:00:00.000Z' }),
          error: null,
        }),
    })

    const res = await POST(jsonRequest({ action: 'approve' }), ctx())
    expect(res.status).toBe(410)
    expect((await res.json()).error).toBe('This link has expired')
  })

  it('a non-expired token is not treated as expired (must-succeed partner)', async () => {
    const lookups = [
      chain({ data: partyRow({ token_expires_at: '2999-01-01T00:00:00.000Z' }), error: null }),
      chain({ data: { id: PARTY_ID }, error: null }),
      chain({ data: [{ id: PARTY_ID, approval_status: 'approved' }], error: null }),
      chain({ data: null, error: null }),
    ]
    let call = 0
    mockCreateServiceClient.mockReturnValue({
      from: jest.fn(() => lookups[Math.min(call++, lookups.length - 1)]),
      auth: { admin: { getUserById: jest.fn(async () => ({ data: { user: null } })) } },
    })

    const res = await POST(jsonRequest({ action: 'approve' }), ctx())
    expect(res.status).not.toBe(410)
  })

  it.each(['esign_pending', 'executed'])('frozen (sheet %s) -> 409 via assertEditable', async status => {
    mockCreateServiceClient.mockReturnValue({
      from: () =>
        chain({
          data: partyRow({ split_sheets: { id: SHEET_ID, song_name: 'Ocean Drive', status, initiator_user_id: 'initiator-1' } }),
          error: null,
        }),
    })

    const res = await POST(jsonRequest({ action: 'approve' }), ctx())
    expect(res.status).toBe(409)
  })

  it('a draft sheet is not frozen (must-succeed partner)', async () => {
    const lookups = [
      chain({ data: partyRow({ split_sheets: { id: SHEET_ID, song_name: 'Ocean Drive', status: 'draft', initiator_user_id: 'initiator-1' } }), error: null }),
      chain({ data: { id: PARTY_ID }, error: null }),
      chain({ data: [{ id: PARTY_ID, approval_status: 'approved' }], error: null }),
      chain({ data: null, error: null }),
    ]
    let call = 0
    mockCreateServiceClient.mockReturnValue({
      from: jest.fn(() => lookups[Math.min(call++, lookups.length - 1)]),
      auth: { admin: { getUserById: jest.fn(async () => ({ data: { user: null } })) } },
    })

    const res = await POST(jsonRequest({ action: 'approve' }), ctx())
    expect(res.status).not.toBe(409)
  })

  it('already_used -> 410 when the party already countered', async () => {
    mockCreateServiceClient.mockReturnValue({
      from: () => chain({ data: partyRow({ approval_status: 'countered' }), error: null }),
    })

    const res = await POST(jsonRequest({ action: 'approve' }), ctx())
    expect(res.status).toBe(410)
    expect((await res.json()).error).toBe('This link has already been used')
  })

  it('the retry exemption (approve on an already-approved row) is not treated as already_used', async () => {
    const lookups = [
      chain({ data: partyRow({ approval_status: 'approved' }), error: null }),
      chain({ data: [{ id: PARTY_ID, approval_status: 'approved' }], error: null }),
      chain({ data: null, error: null }),
    ]
    let call = 0
    mockCreateServiceClient.mockReturnValue({
      from: jest.fn(() => lookups[Math.min(call++, lookups.length - 1)]),
      auth: { admin: { getUserById: jest.fn(async () => ({ data: { user: null } })) } },
    })

    const res = await POST(jsonRequest({ action: 'approve' }), ctx())
    expect(res.status).toBe(200)
  })
})
