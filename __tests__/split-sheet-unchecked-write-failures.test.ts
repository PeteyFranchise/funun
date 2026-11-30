// Fault injection over the split-sheet lifecycle routes' database writes.
//
// WHY THIS FILE EXISTS. Four routes used to `await` a write without
// destructuring its error and then report success. Two of them stranded the
// sheet with no way out:
//
//   approve/[token]  the party row flipped and committed, the sheet-status
//                    flip was swallowed, and the already-used 410 then
//                    refused every retry — consensus could never complete,
//                    so the sheet could never be minted for signature.
//   void             the envelope was withdrawn at the provider and marked
//                    voided, the sheet reset was swallowed, and the response
//                    REPORTED the status it had failed to persist. The sheet
//                    stayed frozen read-only and the retry 404'd.
//
// Every test here injects a failure on ONE table's write and asserts two
// things: the route does not answer 200, and (where the write is recoverable)
// a retry finishes the job. Asserting only the status code would pass over a
// route that 500s and leaves the user stuck, which is the state these fixes
// exist to remove.
//
// Mocked-Supabase style follows approve-token-identity-action.test.ts. Node
// env: these are route handlers, and there is no jsdom in this repo, so the
// component half of the same defect class is not asserted here.

const mockCreateServiceClient = jest.fn()
const mockCreateApiClient = jest.fn()

jest.mock('@/lib/supabase/server', () => ({
  createServiceClient: (...args: unknown[]) => mockCreateServiceClient(...args),
  createApiClient: (...args: unknown[]) => mockCreateApiClient(...args),
}))
jest.mock('@/lib/email', () => ({ sendEmail: jest.fn(async () => ({ ok: true })) }))
jest.mock('@/lib/security/rate-limit', () => ({ checkRateLimit: jest.fn(async () => false) }))
jest.mock('@/lib/split-sheets/resolve-party-identities.server', () => ({
  resolvePartyIdentitiesForSheet: jest.fn(async () => ({ parties: [] })),
}))

import { POST as approvePost } from '@/app/api/approve/[token]/route'
import { POST as voidPost } from '@/app/api/split-sheets/[id]/void/route'
import { POST as sendPost } from '@/app/api/split-sheets/[id]/send-for-approval/route'
import { sendEmail } from '@/lib/email'
import { docusealProvider } from '@/lib/esign/docuseal'

const TOKEN = 'a'.repeat(64)
const SHEET_ID = 'sheet-1'
const PARTY_ID = 'party-1'
const USER_ID = 'user-1'

type Write = { table: string; values: Record<string, unknown> }

/** Which table's UPDATE should fail, and the rows each SELECT returns. */
type ServiceOpts = {
  failUpdateTable?: string
  partyRow?: Record<string, unknown> | null
  allParties?: { id: string; approval_status: string }[]
  pendingEnvelope?: Record<string, unknown> | null
  voidedEnvelope?: Record<string, unknown> | null
  /** An envelope in 'completing'/'completed' — the void resume must refuse. */
  liveEnvelope?: Record<string, unknown> | null
}

/**
 * A chainable Supabase double. Every builder method returns the same object,
 * so a call chain of any shape resolves — `.update().eq()`,
 * `.update().eq().eq().select().maybeSingle()`, and
 * `.select().eq().eq().order().limit().maybeSingle()` all work. The resolved
 * value depends on the table and, for esign_envelopes, on which status the
 * caller filtered by, which is how the void route's two lookups are told
 * apart.
 */
function makeService(opts: ServiceOpts) {
  const writes: Write[] = []

  const from = jest.fn((table: string) => {
    let mode: 'select' | 'update' = 'select'
    let statusFilter: string | null = null
    let inFilter = false
    let pendingValues: Record<string, unknown> = {}

    const result = () => {
      if (mode === 'update') {
        writes.push({ table, values: pendingValues })
        const error = opts.failUpdateTable === table ? { message: `injected: ${table}` } : null
        // `.select('id').maybeSingle()` after an update expects the row back.
        return { data: error ? null : { id: PARTY_ID }, error }
      }
      if (table === 'split_sheet_parties') {
        return { data: opts.partyRow ?? null, error: null }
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
    // .in('status', [...]) is the void route's live-envelope probe.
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
    q.single = jest.fn(() => Promise.resolve(result()))
    // `.update(...).eq('id', x)` with no .select() is itself awaited.
    q.then = (onFulfilled: (v: unknown) => unknown) => Promise.resolve(result()).then(onFulfilled)

    return q
  })

  // The approve route's all-parties re-read goes through the same `from`,
  // so it is special-cased by the column list it selects.
  const service = {
    from: jest.fn((table: string) => {
      const q = from(table) as Record<string, unknown>
      const originalSelect = q.select as jest.Mock
      q.select = jest.fn((cols?: string) => {
        originalSelect(cols)
        if (table === 'split_sheet_parties' && cols === 'id, approval_status') {
          // A list read, not a maybeSingle — resolved by awaiting the builder.
          const listQ: Record<string, unknown> = {}
          listQ.eq = jest.fn(() => listQ)
          listQ.then = (onFulfilled: (v: unknown) => unknown) =>
            Promise.resolve({ data: opts.allParties ?? [], error: null }).then(onFulfilled)
          return listQ
        }
        return q
      })
      return q
    }),
    rpc: jest.fn(async () => ({ data: true, error: null })),
    auth: { admin: { getUserById: jest.fn(async () => ({ data: { user: null } })) } },
  }

  return { service, writes }
}

function apiClientWith(sheet: Record<string, unknown> | null) {
  return {
    auth: { getUser: async () => ({ data: { user: { id: USER_ID } } }) },
    from: () => {
      const q: Record<string, unknown> = {}
      q.select = jest.fn(() => q)
      q.eq = jest.fn(() => q)
      q.maybeSingle = jest.fn(() => Promise.resolve({ data: sheet, error: null }))
      return q
    },
  }
}

function basePartyRow(approvalStatus: string) {
  return {
    id: PARTY_ID,
    name: 'Ada',
    approval_status: approvalStatus,
    approval_token: TOKEN,
    token_expires_at: null,
    collaborator_id: null,
    split_sheets: {
      id: SHEET_ID,
      song_name: 'Test Song',
      status: 'pending_approval',
      initiator_user_id: USER_ID,
    },
  }
}

beforeEach(() => {
  jest.clearAllMocks()
  ;(sendEmail as jest.Mock).mockResolvedValue({ ok: true })
})

// ─── 1. POST /api/approve/[token] ──────────────────────────────────────

describe('approve: the consensus flip is the irrecoverable one', () => {
  it('does not report approved when the sheet-status flip fails', async () => {
    const { service, writes } = makeService({
      failUpdateTable: 'split_sheets',
      partyRow: basePartyRow('pending'),
      allParties: [{ id: PARTY_ID, approval_status: 'approved' }],
    })
    mockCreateServiceClient.mockReturnValue(service)

    const res = await approvePost(
      new Request('http://x', { method: 'POST', body: JSON.stringify({ action: 'approve' }) }),
      { params: Promise.resolve({ token: TOKEN }) }
    )

    expect(res.status).toBe(500)
    const json = await res.json()
    expect(json.ok).toBeUndefined()
    // The party row still flipped — that write is correct and committed.
    expect(writes.some(w => w.table === 'split_sheet_parties')).toBe(true)
    // And the sheet flip was ATTEMPTED, so this is a checked failure and
    // not a route that stopped short of trying.
    expect(writes.some(w => w.table === 'split_sheets')).toBe(true)
  })

  it('does not report approved when the all-parties re-read fails', async () => {
    const { service } = makeService({
      partyRow: basePartyRow('pending'),
      allParties: [],
    })
    // Re-point the list read at a failure.
    service.from = jest.fn((table: string) => {
      const q: Record<string, unknown> = {}
      q.select = jest.fn((cols?: string) => {
        if (table === 'split_sheet_parties' && cols === 'id, approval_status') {
          const listQ: Record<string, unknown> = {}
          listQ.eq = jest.fn(() => listQ)
          listQ.then = (f: (v: unknown) => unknown) =>
            Promise.resolve({ data: null, error: { message: 'injected read' } }).then(f)
          return listQ
        }
        return q
      })
      q.eq = jest.fn(() => q)
      q.update = jest.fn(() => q)
      q.maybeSingle = jest.fn(() =>
        Promise.resolve({
          data: table === 'split_sheet_parties' ? basePartyRow('pending') : null,
          error: null,
        })
      )
      q.then = (f: (v: unknown) => unknown) =>
        Promise.resolve({ data: { id: PARTY_ID }, error: null }).then(f)
      return q
    }) as typeof service.from
    mockCreateServiceClient.mockReturnValue(service)

    const res = await approvePost(
      new Request('http://x', { method: 'POST', body: JSON.stringify({ action: 'approve' }) }),
      { params: Promise.resolve({ token: TOKEN }) }
    )

    // The old code skipped the whole block on a failed read and returned 200.
    expect(res.status).toBe(500)
  })

  it('lets an already-approved party retry, so the stuck sheet can finish', async () => {
    const { service, writes } = makeService({
      partyRow: basePartyRow('approved'),
      allParties: [{ id: PARTY_ID, approval_status: 'approved' }],
    })
    mockCreateServiceClient.mockReturnValue(service)

    const res = await approvePost(
      new Request('http://x', { method: 'POST', body: JSON.stringify({ action: 'approve' }) }),
      { params: Promise.resolve({ token: TOKEN }) }
    )

    // Previously 410 "already been used", which is what made it permanent.
    expect(res.status).toBe(200)
    expect((await res.json()).ok).toBe(true)

    const sheetWrite = writes.find(w => w.table === 'split_sheets')
    expect(sheetWrite?.values.status).toBe('approved')

    // The party row is NOT rewritten: re-stamping approved_at would move the
    // recorded time of a decision the party made earlier.
    expect(writes.some(w => w.table === 'split_sheet_parties')).toBe(false)

    // And no duplicate "Ada approved" mail to the initiator on a replay.
    expect(sendEmail as jest.Mock).not.toHaveBeenCalled()
  })

  it('still refuses a countered party, which is a change of position', async () => {
    const { service } = makeService({ partyRow: basePartyRow('countered') })
    mockCreateServiceClient.mockReturnValue(service)

    const res = await approvePost(
      new Request('http://x', { method: 'POST', body: JSON.stringify({ action: 'approve' }) }),
      { params: Promise.resolve({ token: TOKEN }) }
    )

    expect(res.status).toBe(410)
  })

  it('does not report countered when the counter sheet write fails', async () => {
    const { service } = makeService({
      failUpdateTable: 'split_sheets',
      partyRow: basePartyRow('pending'),
    })
    mockCreateServiceClient.mockReturnValue(service)

    const res = await approvePost(
      new Request('http://x', {
        method: 'POST',
        body: JSON.stringify({ action: 'counter', counter_split: 40 }),
      }),
      { params: Promise.resolve({ token: TOKEN }) }
    )

    expect(res.status).toBe(500)
  })
})

// ─── 1b. The freeze boundary — approve/counter must refuse a frozen sheet ──
//
// The approval-retry exemption above exists so a party whose row already
// reads 'approved' can re-run the consensus flip after a failed write. That
// exemption has no sheet-status check of its own — without the freeze gate
// in route.ts, the exact same shape (party already 'approved', every party
// already 'approved') is reachable on a sheet that has moved PAST 'approved'
// into esign_pending or executed, and the allApproved branch would re-issue
// `UPDATE split_sheets SET status = 'approved'` over a signed document.
function frozenPartyRow(sheetStatus: string) {
  return {
    ...basePartyRow('approved'),
    split_sheets: {
      id: SHEET_ID,
      song_name: 'Test Song',
      status: sheetStatus,
      initiator_user_id: USER_ID,
    },
  }
}

describe('approve/counter: the freeze boundary', () => {
  it.each(['esign_pending', 'executed'])(
    'refuses the approval-retry exploit on a %s sheet',
    async sheetStatus => {
      const { service, writes } = makeService({
        partyRow: frozenPartyRow(sheetStatus),
        allParties: [{ id: PARTY_ID, approval_status: 'approved' }],
      })
      mockCreateServiceClient.mockReturnValue(service)

      const res = await approvePost(
        new Request('http://x', { method: 'POST', body: JSON.stringify({ action: 'approve' }) }),
        { params: Promise.resolve({ token: TOKEN }) }
      )

      expect(res.status).toBe(409)
      // Never re-animate the sheet's status once frozen.
      expect(writes.some(w => w.table === 'split_sheets')).toBe(false)
      expect(writes.some(w => w.table === 'split_sheet_parties')).toBe(false)
    }
  )

  it.each(['esign_pending', 'executed'])(
    'refuses a counter-proposal on a %s sheet',
    async sheetStatus => {
      const { service, writes } = makeService({
        partyRow: {
          ...basePartyRow('pending'),
          split_sheets: {
            id: SHEET_ID,
            song_name: 'Test Song',
            status: sheetStatus,
            initiator_user_id: USER_ID,
          },
        },
      })
      mockCreateServiceClient.mockReturnValue(service)

      const res = await approvePost(
        new Request('http://x', {
          method: 'POST',
          body: JSON.stringify({ action: 'counter', counter_split: 40 }),
        }),
        { params: Promise.resolve({ token: TOKEN }) }
      )

      expect(res.status).toBe(409)
      expect(writes.some(w => w.table === 'split_sheets')).toBe(false)
      expect(writes.some(w => w.table === 'split_sheet_parties')).toBe(false)
    }
  )

  // Must-succeed partner: the same approval-retry shape on an UNFROZEN sheet
  // (pending_approval, via the default basePartyRow) must still complete —
  // a refusal-only test here would pass just as well over a gate that
  // refuses everything, frozen or not.
  it('still lets the approval-retry exploit shape succeed on an unfrozen sheet', async () => {
    const { service, writes } = makeService({
      partyRow: basePartyRow('approved'),
      allParties: [{ id: PARTY_ID, approval_status: 'approved' }],
    })
    mockCreateServiceClient.mockReturnValue(service)

    const res = await approvePost(
      new Request('http://x', { method: 'POST', body: JSON.stringify({ action: 'approve' }) }),
      { params: Promise.resolve({ token: TOKEN }) }
    )

    expect(res.status).toBe(200)
    expect((await res.json()).ok).toBe(true)
    expect(writes.find(w => w.table === 'split_sheets')?.values.status).toBe('approved')
  })

  it('still lets a draft-sheet counter-proposal succeed', async () => {
    const { service, writes } = makeService({
      partyRow: {
        ...basePartyRow('pending'),
        split_sheets: {
          id: SHEET_ID,
          song_name: 'Test Song',
          status: 'draft',
          initiator_user_id: USER_ID,
        },
      },
    })
    mockCreateServiceClient.mockReturnValue(service)

    const res = await approvePost(
      new Request('http://x', {
        method: 'POST',
        body: JSON.stringify({ action: 'counter', counter_split: 40 }),
      }),
      { params: Promise.resolve({ token: TOKEN }) }
    )

    expect(res.status).toBe(200)
    expect((await res.json()).status).toBe('countered')
    expect(writes.find(w => w.table === 'split_sheets')?.values.status).toBe('countered')
  })
})

// ─── 2. POST /api/split-sheets/[id]/void ───────────────────────────────

describe('void: the sheet reset, and the way back out', () => {
  const frozenSheet = {
    id: SHEET_ID,
    status: 'esign_pending',
    initiator_user_id: USER_ID,
    split_sheet_parties: [{ id: PARTY_ID, user_id: USER_ID, approval_status: 'approved' }],
  }

  beforeEach(() => {
    jest.spyOn(docusealProvider, 'archiveSubmission').mockResolvedValue(undefined as never)
  })

  it('does not report a sheetStatus it failed to persist', async () => {
    const { service } = makeService({
      failUpdateTable: 'split_sheets',
      pendingEnvelope: { id: 'env-1', docuseal_submission_id: 'sub-1', status: 'pending' },
    })
    mockCreateApiClient.mockResolvedValue(apiClientWith(frozenSheet))
    mockCreateServiceClient.mockReturnValue(service)

    const res = await voidPost(new Request('http://x', { method: 'POST' }), {
      params: Promise.resolve({ id: SHEET_ID }),
    })

    expect(res.status).toBe(500)
    expect((await res.json()).sheetStatus).toBeUndefined()
  })

  it('resumes an interrupted void instead of 404ing forever', async () => {
    const { service, writes } = makeService({
      pendingEnvelope: null,
      voidedEnvelope: { id: 'env-1' },
    })
    mockCreateApiClient.mockResolvedValue(apiClientWith(frozenSheet))
    mockCreateServiceClient.mockReturnValue(service)

    const res = await voidPost(new Request('http://x', { method: 'POST' }), {
      params: Promise.resolve({ id: SHEET_ID }),
    })

    // Previously 404 "No pending envelope to void", permanently.
    expect(res.status).toBe(200)
    const json = await res.json()
    expect(json.resumed).toBe(true)
    expect(json.sheetStatus).toBe('pending_approval')
    expect(writes.find(w => w.table === 'split_sheets')?.values.status).toBe('pending_approval')
    // Nothing is re-archived at the provider on a resume.
    expect(docusealProvider.archiveSubmission).not.toHaveBeenCalled()
  })

  it('voids a live envelope on a sheet whose status write was lost', async () => {
    // mint-envelope's own unchecked write could leave a pending envelope on a
    // sheet still reading 'approved'. The old status gate 409'd here, which
    // locked the sheet out of the only route that can withdraw the envelope.
    const { service } = makeService({
      pendingEnvelope: { id: 'env-1', docuseal_submission_id: 'sub-1', status: 'pending' },
    })
    mockCreateApiClient.mockResolvedValue(apiClientWith({ ...frozenSheet, status: 'approved' }))
    mockCreateServiceClient.mockReturnValue(service)

    const res = await voidPost(new Request('http://x', { method: 'POST' }), {
      params: Promise.resolve({ id: SHEET_ID }),
    })

    expect(res.status).toBe(200)
    expect(docusealProvider.archiveSubmission).toHaveBeenCalledWith('sub-1')
  })

  it('never withdraws a fully executed document', async () => {
    const { service } = makeService({
      pendingEnvelope: { id: 'env-1', docuseal_submission_id: 'sub-1', status: 'pending' },
    })
    mockCreateApiClient.mockResolvedValue(apiClientWith({ ...frozenSheet, status: 'executed' }))
    mockCreateServiceClient.mockReturnValue(service)

    const res = await voidPost(new Request('http://x', { method: 'POST' }), {
      params: Promise.resolve({ id: SHEET_ID }),
    })

    expect(res.status).toBe(409)
    expect(docusealProvider.archiveSubmission).not.toHaveBeenCalled()
  })

  it('refuses to resume while an envelope is mid-completion', async () => {
    // 'completing' (migration 124) is invisible to the pending lookup, so
    // without an explicit probe the resume path would walk a real signature
    // back to an editable draft.
    const { service, writes } = makeService({
      pendingEnvelope: null,
      liveEnvelope: { id: 'env-2', status: 'completing' },
      voidedEnvelope: { id: 'env-1' },
    })
    mockCreateApiClient.mockResolvedValue(apiClientWith(frozenSheet))
    mockCreateServiceClient.mockReturnValue(service)

    const res = await voidPost(new Request('http://x', { method: 'POST' }), {
      params: Promise.resolve({ id: SHEET_ID }),
    })

    expect(res.status).toBe(409)
    expect(writes.some(w => w.table === 'split_sheets')).toBe(false)
  })

  it('still 404s a sheet that has no envelope at all', async () => {
    const { service } = makeService({ pendingEnvelope: null, voidedEnvelope: null })
    mockCreateApiClient.mockResolvedValue(apiClientWith({ ...frozenSheet, status: 'draft' }))
    mockCreateServiceClient.mockReturnValue(service)

    const res = await voidPost(new Request('http://x', { method: 'POST' }), {
      params: Promise.resolve({ id: SHEET_ID }),
    })

    expect(res.status).toBe(404)
  })
})

// ─── 3. POST /api/split-sheets/[id]/send-for-approval ──────────────────

describe('send-for-approval: no email over a lost token write', () => {
  const sheet = {
    id: SHEET_ID,
    song_name: 'Test Song',
    status: 'draft',
    initiator_user_id: USER_ID,
    split_sheet_parties: [
      { id: 'p1', name: 'Ada', email: 'ada@example.com', role: 'writer', split_percentage: 50 },
      { id: 'p2', name: 'Bo', email: 'bo@example.com', role: 'writer', split_percentage: 50 },
    ],
  }

  it('fails the request and mails nobody when a token write fails', async () => {
    const { service } = makeService({ failUpdateTable: 'split_sheet_parties' })
    mockCreateApiClient.mockResolvedValue(apiClientWith(sheet))
    mockCreateServiceClient.mockReturnValue(service)

    const res = await sendPost(new Request('http://x', { method: 'POST' }), {
      params: Promise.resolve({ id: SHEET_ID }),
    })

    expect(res.status).toBe(500)
    // THE POINT: the route used to mail a real /approve/<token> link whose
    // token existed in no database row, then answer ok.
    expect(sendEmail as jest.Mock).not.toHaveBeenCalled()
  })

  it('fails the request and mails nobody when the sheet flip fails', async () => {
    const { service } = makeService({ failUpdateTable: 'split_sheets' })
    mockCreateApiClient.mockResolvedValue(apiClientWith(sheet))
    mockCreateServiceClient.mockReturnValue(service)

    const res = await sendPost(new Request('http://x', { method: 'POST' }), {
      params: Promise.resolve({ id: SHEET_ID }),
    })

    expect(res.status).toBe(500)
    expect(sendEmail as jest.Mock).not.toHaveBeenCalled()
  })

  it('sends both invites when every write lands', async () => {
    const { service } = makeService({})
    mockCreateApiClient.mockResolvedValue(apiClientWith(sheet))
    mockCreateServiceClient.mockReturnValue(service)

    const res = await sendPost(new Request('http://x', { method: 'POST' }), {
      params: Promise.resolve({ id: SHEET_ID }),
    })

    // A must-succeed probe beside the refusals: a test that only ever
    // asserts failures passes just as well over a route that always 500s.
    expect(res.status).toBe(200)
    expect((await res.json()).sent).toBe(2)
    expect(sendEmail as jest.Mock).toHaveBeenCalledTimes(2)
  })
})
