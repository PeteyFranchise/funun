// Task 2 slice D (pre-C2a RPC plan), the last and hardest route:
// app/api/split-sheets/[id]/mint-envelope/route.ts now calls the four-RPC
// mint sequence (split_sheet_prepare_mint, split_sheet_begin_provider_mint,
// record_esign_mint_provider, split_sheet_finalize_mint) when
// SPLIT_SHEET_RPC_WRITES is true.
//
// Covers BOTH flag states:
//   - FLAG OFF (default export, no mock): handleLegacy is checked against
//     a committed sha256 hash of its body, proving nothing moved. (A
//     git-based diff against the upstream default branch used to stand in
//     for this, but that ref does not resolve under CI's depth-1
//     checkout, so that version failed every PR build. The hash detects
//     the same drift with no git dependency.)
//   - FLAG ON (forced true via a module mock): every outcome each of the
//     three RPCs can return, the four traps named in the brief, fence
//     threading, and the release-refusal-handling path.
//
// Mocked-Supabase style follows split-sheet-void-rpc-flag.test.ts. Node
// env, no jsdom needed — these are route handlers, not components.

import { createHash } from 'node:crypto'
import { extractLegacyBody, legacyBodyHash } from '@/lib/testing/legacy-body'

const ROUTE_REL_PATH = 'app/api/split-sheets/[id]/mint-envelope/route.ts'
const START_MARKER = 'const apiClient = await createApiClient()'

// Recompute and update in the same commit as any intentional change to
// this route's legacy branch.
//
// MOVED 2026-12-03, deliberately, closing the Critical in
// CODEX-RESPONSE-261203b-completed-slice.md. Task 2 slice D left this span
// byte-identical (+715/-0, all additive) and the previous baseline
// 0a3a523d290efaa9df64477b73c31cd91bbf741895e922fe9560f1ae497f6bb4 proved
// it. This revision changes the legacy branch ON PURPOSE for the first
// time: its createRequest catch used to call release_esign_mint_claim
// unconditionally, which deleted a claim whose DocuSeal call may already
// have been accepted and billed, so the artist's retry opened a second
// billable submission. It now releases only on an EsignProviderError
// reporting submissionAttempted=false (a failure that provably predates
// POST /submissions, the request that creates the billable object), via
// the narrower release_esign_mint_claim_unsent, and otherwise leaves the
// claim for reconciliation. The guard below is working as designed: this
// hash moving is the signal that the legacy path changed, and it should
// only ever move alongside a note like this one saying why.
//
// MOVED AGAIN, same day, for P9 of the same review. The legacy path has a
// byte-identical copy of the flag-on bug: when record_esign_mint_provider
// fails AFTER createRequest succeeded, the route returned 503 and destroyed
// the only copy of created.requestId (no logger in the file, not in the
// response body, and the claim left with provider_request_id NULL, a shape
// the release functions now deliberately refuse). It now retries the record
// once and, failing that, archives the submission so the orphan cannot be
// signed or completed. The critic that found this named only the flag-on
// site; fixing the dark path and leaving the live one would have been the
// wrong half.
// MOVED A THIRD TIME 2026-12-05, for the apply-ordering fix. The second
// move (P9) shipped a call to release_esign_mint_claim_unsent from THIS
// branch -- the live, flag-off one -- while that function exists only in
// unapplied migration 255. supabase-js returns { data, error } rather than
// throwing and the result was discarded, so in production the call failed
// silently as an unknown function and the claim was never released. The
// error is now captured and falls back to migration 216's
// release_esign_mint_claim when the narrow function is absent.
//
// Three moves in three days on a branch whose whole point is that it does
// not change is worth noticing. The hash guard did its job every time: it
// cannot tell a safe intentional change from an unsafe one, which is why
// __tests__/migration-255-apply-ordering.test.ts now exists to answer the
// question this constant cannot.
//
// MOVED A FOURTH TIME 2026-12-05, and this one is COMMENT-ONLY: `git diff`
// filtered to non-comment lines is empty. The retry added in the second move
// was only safe once migration 255 re-declared record_esign_mint_provider as
// idempotent for the same provider id, so the comment at that call now says
// what the retry rests on. The behaviour did not change here; the SQL did.
//
// Worth stating plainly, since this constant is starting to look like a
// formality: it has moved four times in three days on a branch whose entire
// purpose is not moving, and on this occasion for a comment. The hash cannot
// distinguish a comment from a money-path edit, which is the whole reason
// __tests__/migration-255-apply-ordering.test.ts exists alongside it.
//
// Previous baselines: 0a3a523d... (pre-fix), 7aff80a3... (the Critical fix),
// f71f7e6f... (P9), 041eb2ea... (the apply-ordering fallback).
const EXPECTED_LEGACY_HASH = '71fafdea00407f0bd0f949581b93dd33bc7c7ce2d6f2fd01576c3dfcd3021979'

// ─── FLAG OFF — the legacy branch is unchanged, verified by hash ───────
describe('FLAG OFF — the legacy branch is unchanged, verified by hash', () => {
  it("handleLegacy's body hash matches the committed baseline", () => {
    // handleLegacy is declared first, so extractLegacyBody's "first
    // column-0 `}` after the start marker" rule lands on its own closing
    // brace, not handleMintViaRpc's.
    expect(legacyBodyHash(ROUTE_REL_PATH, START_MARKER)).toBe(EXPECTED_LEGACY_HASH)
  })

  it('MUTATION CHECK (meta): the hash assertion actually discriminates — a changed body fails it', () => {
    const realBody = extractLegacyBody(ROUTE_REL_PATH, START_MARKER)
    const tamperedBody = realBody.replace(
      'invites: {\n      sent: invitesSent,',
      'invites: {\n      tampered: true,\n      sent: invitesSent,'
    )
    expect(tamperedBody).not.toBe(realBody)

    const tamperedHash = createHash('sha256').update(tamperedBody).digest('hex')
    expect(tamperedHash).not.toBe(EXPECTED_LEGACY_HASH)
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

const SHEET_ID = 'sheet-1'
const INITIATOR_ID = 'initiator-1'
const PARTY_A = 'party-a'
const PARTY_B = 'party-b'

const mockCreateServiceClient = jest.fn()
const mockCreateApiClient = jest.fn()

jest.mock('@/lib/supabase/server', () => ({
  createServiceClient: (...args: unknown[]) => mockCreateServiceClient(...args),
  createApiClient: (...args: unknown[]) => mockCreateApiClient(...args),
}))

jest.mock('@/lib/split-sheets/resolve-party-identities.server', () => ({
  resolvePartyIdentitiesForSheet: jest.fn(async () => ({
    parties: [
      {
        partyId: PARTY_A,
        identity: { legal_name: 'Party A Legal', pro: null, ipi: null, publishing_designee: null, administrator: null },
        identity_digest_at_approval: null,
        frozen: { legal_name: 'Party A Legal', pro: null, ipi: null, publishing_designee: null, administrator: null },
      },
      {
        partyId: PARTY_B,
        identity: { legal_name: 'Party B Legal', pro: null, ipi: null, publishing_designee: null, administrator: null },
        identity_digest_at_approval: null,
        frozen: { legal_name: 'Party B Legal', pro: null, ipi: null, publishing_designee: null, administrator: null },
      },
    ],
  })),
}))

const callOrder: string[] = []
const renderedInputs: Record<string, unknown>[] = []

const renderSplitSheetMock = jest.fn(async (input: Record<string, unknown>) => {
  callOrder.push('render')
  renderedInputs.push(input)
  return Buffer.from('pdf-bytes')
})
jest.mock('@/lib/vault/pdf/split-sheet', () => {
  const actual = jest.requireActual('@/lib/vault/pdf/split-sheet')
  return {
    ...actual,
    renderSplitSheet: (...args: [Record<string, unknown>]) => renderSplitSheetMock(...args),
  }
})

const createRequestMock = jest.fn(async () => {
  callOrder.push('createRequest')
  return {
    requestId: 'req-1',
    templateId: 'tpl-1',
    signers: [
      { email: 'a@x.com', role: 'Party1', externalId: PARTY_A, submitterId: 'sub-a', slug: 'slug-a', embedSrc: 'https://x/a' },
      { email: 'b@x.com', role: 'Party2', externalId: PARTY_B, submitterId: 'sub-b', slug: 'slug-b', embedSrc: 'https://x/b' },
    ],
  }
})
jest.mock('@/lib/esign/docuseal', () => ({
  docusealProvider: { createRequest: () => createRequestMock() },
}))

const sendSignatureInviteMock = jest.fn(async (input: { signerEmail: string }) => ({
  email: input.signerEmail,
  ok: true,
}))
jest.mock('@/lib/split-sheets/esign-invite', () => ({
  sendSignatureInvite: (...args: [{ signerEmail: string }]) => sendSignatureInviteMock(...args),
}))

function ctx() {
  return { params: Promise.resolve({ id: SHEET_ID }) }
}

function req() {
  return new Request('http://test.local/api/split-sheets/sheet-1/mint-envelope', { method: 'POST' })
}

/** Session client double — mirrors the mint route's own ownership read. */
function apiClientWith(opts: { userId: string | null; sheet: Record<string, unknown> | null; sheetError?: boolean }) {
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

function ownershipSheetRow(overrides: Record<string, unknown> = {}) {
  return {
    id: SHEET_ID,
    status: 'approved',
    song_name: 'Pre Prepare Song',
    artist_name: 'Pre Prepare Artist',
    album_project_title: null,
    record_label: null,
    split_sheet_parties: [
      { id: PARTY_A, name: 'Party A', email: 'a@x.com', role: 'writer', split_percentage: 60 },
      { id: PARTY_B, name: 'Party B', email: 'b@x.com', role: 'writer', split_percentage: 40 },
    ],
    ...overrides,
  }
}

function freshSheetRow(overrides: Record<string, unknown> = {}) {
  return {
    song_name: 'Fresh Post Prepare Song',
    artist_name: 'Fresh Post Prepare Artist',
    album_project_title: null,
    record_label: null,
    split_sheet_parties: [
      { id: PARTY_A, name: 'Party A', email: 'a@x.com', role: 'writer', split_percentage: 60 },
      { id: PARTY_B, name: 'Party B', email: 'b@x.com', role: 'writer', split_percentage: 40 },
    ],
    ...overrides,
  }
}

type RpcHandler = (args: unknown) => { data: unknown; error: unknown }
type RpcHandlers = Partial<Record<string, RpcHandler>>

function prepareOkRow(overrides: Record<string, unknown> = {}) {
  return {
    outcome: 'ok',
    sheet_id: SHEET_ID,
    sheet_status: 'approved',
    required_party_ids: [PARTY_A, PARTY_B],
    agreement_digest: 'digest-1',
    lease_expires_at: '2026-01-01T00:00:00Z',
    fence_token: 7,
    claim_state: 'prepared',
    ...overrides,
  }
}

function beginOkRow(overrides: Record<string, unknown> = {}) {
  return {
    outcome: 'ok',
    sheet_id: SHEET_ID,
    sheet_status: 'approved',
    claim_state: 'provider_in_flight',
    lease_expires_at: '2026-01-01T00:00:00Z',
    fence_token: 7,
    ...overrides,
  }
}

function finalizeOkRow(overrides: Record<string, unknown> = {}) {
  return {
    outcome: 'ok',
    sheet_id: SHEET_ID,
    sheet_status: 'esign_pending',
    envelope_id: 'env-1',
    ...overrides,
  }
}

function happyRpcHandlers(overrides: RpcHandlers = {}): RpcHandlers {
  return {
    split_sheet_prepare_mint: () => ({ data: [prepareOkRow()], error: null }),
    split_sheet_begin_provider_mint: () => ({ data: [beginOkRow()], error: null }),
    record_esign_mint_provider: () => ({ data: true, error: null }),
    split_sheet_finalize_mint: () => ({ data: [finalizeOkRow()], error: null }),
    release_esign_mint_claim: () => ({ data: true, error: null }),
    ...overrides,
  }
}

/** Service double for the RPC path. Dispatches by table name and whether
 * the caller terminates the chain with `.maybeSingle()` (freshSheet,
 * user_profiles) or awaits the builder directly (esign_envelopes history,
 * the post-finalize token re-read). Every `.rpc()` call is recorded, in
 * order, into the shared `callOrder` array alongside `render` and
 * `createRequest` — that order IS trap 4's assertion. */
function makeService(opts: {
  historyRows?: unknown[]
  historyError?: boolean
  initiatorProfile?: { artist_name: string | null } | null
  freshSheet?: Record<string, unknown> | null
  freshSheetError?: boolean
  tokenRows?: { id: string; approval_token: string | null }[]
  rpcHandlers?: RpcHandlers
}) {
  const rpcCalls: { name: string; args: unknown }[] = []

  const from = jest.fn((table: string) => {
    const q: Record<string, unknown> = {}
    const chain = () => q
    q.select = jest.fn(chain)
    q.eq = jest.fn(chain)
    q.order = jest.fn(chain)
    q.limit = jest.fn(chain)
    q.in = jest.fn(chain)
    q.maybeSingle = jest.fn(() => {
      if (table === 'user_profiles') {
        return Promise.resolve({ data: opts.initiatorProfile ?? { artist_name: 'Initiator Name' }, error: null })
      }
      if (table === 'split_sheets') {
        return Promise.resolve({
          data: opts.freshSheetError ? null : (opts.freshSheet ?? freshSheetRow()),
          error: opts.freshSheetError ? { message: 'injected' } : null,
        })
      }
      return Promise.resolve({ data: null, error: null })
    })
    q.then = (onFulfilled: (v: unknown) => unknown) => {
      if (table === 'esign_envelopes') {
        return Promise.resolve({
          data: opts.historyError ? null : (opts.historyRows ?? []),
          error: opts.historyError ? { message: 'injected' } : null,
        }).then(onFulfilled)
      }
      if (table === 'split_sheet_parties') {
        return Promise.resolve({
          data: opts.tokenRows ?? [
            { id: PARTY_A, approval_token: 'tok-a' },
            { id: PARTY_B, approval_token: 'tok-b' },
          ],
          error: null,
        }).then(onFulfilled)
      }
      return Promise.resolve({ data: null, error: null }).then(onFulfilled)
    }
    return q
  })

  return {
    from,
    rpc: jest.fn(async (name: string, args: unknown) => {
      rpcCalls.push({ name, args })
      callOrder.push(name)
      const handler = opts.rpcHandlers?.[name]
      if (handler) return handler(args)
      return { data: null, error: { message: `unmocked rpc ${name}` } }
    }),
    _rpcCalls: rpcCalls,
  }
}

beforeEach(() => {
  mockCreateServiceClient.mockReset()
  mockCreateApiClient.mockReset()
  renderSplitSheetMock.mockClear()
  createRequestMock.mockClear()
  sendSignatureInviteMock.mockClear()
  callOrder.length = 0
  renderedInputs.length = 0
})

// ─── FLAG ON — the four-RPC mint sequence ───────────────────────────────

describe('FLAG ON — the four-RPC mint sequence', () => {
  let POST: typeof import('@/app/api/split-sheets/[id]/mint-envelope/route').POST

  beforeAll(() => {
    jest.resetModules()
    jest.doMock('@/lib/split-sheets/rpc-writes-flag', () => ({ SPLIT_SHEET_RPC_WRITES: true }))
    POST = require('@/app/api/split-sheets/[id]/mint-envelope/route').POST
  })

  afterAll(() => {
    // Undo the doMock override and drop the cached, flag=true-baked route
    // module — otherwise the FLAG OFF describe above would silently
    // receive THIS block's cached module on a later dynamic require.
    jest.dontMock('@/lib/split-sheets/rpc-writes-flag')
    jest.resetModules()
  })

  it('happy path: ok -> 200, invites sent, response shape matches legacy', async () => {
    const service = makeService({ rpcHandlers: happyRpcHandlers() })
    mockCreateApiClient.mockResolvedValue(apiClientWith({ userId: INITIATOR_ID, sheet: ownershipSheetRow() }))
    mockCreateServiceClient.mockReturnValue(service)

    const res = await POST(req(), ctx())
    const json = await res.json()

    expect(res.status).toBe(200)
    expect(json).toEqual({
      ok: true,
      envelopeId: 'env-1',
      docusealSubmissionId: 'req-1',
      fastLane: false,
      status: 'esign_pending',
      cap: { limit: 25, newRecipients: 2, usedThisMonth: 2 },
      invites: { sent: 2 },
    })
    expect(sendSignatureInviteMock).toHaveBeenCalledTimes(2)
  })

  // ── TRAP 2 — render from the POST-prepare re-read, never the stale
  // pre-prepare snapshot ────────────────────────────────────────────────
  it('TRAP 2: renders from the post-prepare re-read, not the pre-prepare session-client snapshot', async () => {
    const service = makeService({ rpcHandlers: happyRpcHandlers() })
    mockCreateApiClient.mockResolvedValue(apiClientWith({ userId: INITIATOR_ID, sheet: ownershipSheetRow() }))
    mockCreateServiceClient.mockReturnValue(service)

    const res = await POST(req(), ctx())
    expect(res.status).toBe(200)

    expect(renderedInputs).toHaveLength(1)
    // The ownership read (step 2) and the fresh re-read (step 5) carry
    // deliberately DIFFERENT song names in this fixture. If the route ever
    // regresses to rendering from the step-2 snapshot, this assertion
    // flips from 'Fresh Post Prepare Song' to 'Pre Prepare Song' and fails.
    expect(renderedInputs[0].songName).toBe('Fresh Post Prepare Song')
    expect(renderedInputs[0].songName).not.toBe('Pre Prepare Song')
  })

  // ── TRAP 4 — begin_provider_mint runs, in the right place in the
  // sequence: after prepare and render, before the provider call ────────
  it('TRAP 4: calls split_sheet_begin_provider_mint, after render and before createRequest', async () => {
    const service = makeService({ rpcHandlers: happyRpcHandlers() })
    mockCreateApiClient.mockResolvedValue(apiClientWith({ userId: INITIATOR_ID, sheet: ownershipSheetRow() }))
    mockCreateServiceClient.mockReturnValue(service)

    const res = await POST(req(), ctx())
    expect(res.status).toBe(200)

    // Asserts the CALL HAPPENED and WHERE, not merely that the mint
    // succeeded — a mint with the fence omitted entirely would still
    // return 200 here, which is exactly why this assertion is on order,
    // not on the response.
    expect(callOrder).toEqual([
      'split_sheet_prepare_mint',
      'render',
      'split_sheet_begin_provider_mint',
      'createRequest',
      'record_esign_mint_provider',
      'split_sheet_finalize_mint',
    ])
  })

  it('threads the fence_token prepare_mint issued into begin_provider_mint, never regenerating it', async () => {
    const service = makeService({
      rpcHandlers: happyRpcHandlers({
        split_sheet_prepare_mint: () => ({ data: [prepareOkRow({ fence_token: 42 })], error: null }),
      }),
    })
    mockCreateApiClient.mockResolvedValue(apiClientWith({ userId: INITIATOR_ID, sheet: ownershipSheetRow() }))
    mockCreateServiceClient.mockReturnValue(service)

    const res = await POST(req(), ctx())
    expect(res.status).toBe(200)

    const beginCall = service._rpcCalls.find(c => c.name === 'split_sheet_begin_provider_mint')
    expect(beginCall?.args).toMatchObject({ p_fence_token: 42, p_claim_token: expect.any(String) })
  })

  // ── TRAP 1 — record_esign_mint_provider must be called, between the
  // provider call and finalize_mint ──────────────────────────────────────
  it('TRAP 1: calls record_esign_mint_provider with the created requestId/templateId', async () => {
    const service = makeService({ rpcHandlers: happyRpcHandlers() })
    mockCreateApiClient.mockResolvedValue(apiClientWith({ userId: INITIATOR_ID, sheet: ownershipSheetRow() }))
    mockCreateServiceClient.mockReturnValue(service)

    const res = await POST(req(), ctx())
    expect(res.status).toBe(200)

    const recordCall = service._rpcCalls.find(c => c.name === 'record_esign_mint_provider')
    expect(recordCall).toBeDefined()
    expect(recordCall?.args).toMatchObject({
      p_instrument_kind: 'split_sheet',
      p_subject_id: SHEET_ID,
      p_provider_request_id: 'req-1',
      p_provider_template_id: 'tpl-1',
    })
    // TRAP 1's own failure mode: if this call is deleted, finalize_mint
    // is called with a provider_request_id the claim row never recorded,
    // which migration 255 requires to match — every mint would then bill
    // and return claim_mismatch. Pinned here by presence, not by outcome.
    expect(recordCall).toBeTruthy()
  })

  it('record_esign_mint_provider failure -> 503, reconciliation copy, finalize_mint never called', async () => {
    const service = makeService({
      rpcHandlers: happyRpcHandlers({
        record_esign_mint_provider: () => ({ data: false, error: null }),
      }),
    })
    mockCreateApiClient.mockResolvedValue(apiClientWith({ userId: INITIATOR_ID, sheet: ownershipSheetRow() }))
    mockCreateServiceClient.mockReturnValue(service)

    const res = await POST(req(), ctx())
    const json = await res.json()

    expect(res.status).toBe(503)
    expect(json.error).toMatch(/requires reconciliation/)
    expect(service._rpcCalls.some(c => c.name === 'split_sheet_finalize_mint')).toBe(false)
  })

  // ── Provider call failure: release is attempted but the claim is
  // already provider_in_flight, so the refusal must be handled, not
  // swallowed ────────────────────────────────────────────────────────────
  it('provider call failure: attempts release_esign_mint_claim, handles its refusal without crashing', async () => {
    createRequestMock.mockRejectedValueOnce(new Error('network boom'))
    const service = makeService({
      rpcHandlers: happyRpcHandlers({
        // Mirrors migration 255's real behaviour: a provider_in_flight
        // claim is refused (found: false), not released.
        release_esign_mint_claim: () => ({ data: false, error: null }),
      }),
    })
    mockCreateApiClient.mockResolvedValue(apiClientWith({ userId: INITIATOR_ID, sheet: ownershipSheetRow() }))
    mockCreateServiceClient.mockReturnValue(service)

    const res = await POST(req(), ctx())
    const json = await res.json()

    expect(res.status).toBe(502)
    expect(json.error).toBe('Could not create the signature request.')
    const releaseCall = service._rpcCalls.find(c => c.name === 'release_esign_mint_claim')
    expect(releaseCall).toBeDefined()
    expect(releaseCall?.args).toMatchObject({ p_instrument_kind: 'split_sheet', p_subject_id: SHEET_ID })
  })

  // ── finalize_mint refusal arrives AFTER billing: the claim/provider
  // ids must survive — asserted here as "no extra cleanup RPC is called"
  // (release/complete are DB-internal to finalize_mint's own refusal path;
  // the route must not call either itself) ─────────────────────────────
  it('finalize_mint objection_detected (post-billing): 503 reconciliation, no release/complete call from the route', async () => {
    const service = makeService({
      rpcHandlers: happyRpcHandlers({
        split_sheet_finalize_mint: () => ({ data: [finalizeOkRow({ outcome: 'objection_detected' })], error: null }),
      }),
    })
    mockCreateApiClient.mockResolvedValue(apiClientWith({ userId: INITIATOR_ID, sheet: ownershipSheetRow() }))
    mockCreateServiceClient.mockReturnValue(service)

    const res = await POST(req(), ctx())
    const json = await res.json()

    expect(res.status).toBe(503)
    expect(json.error).toMatch(/requires reconciliation/)
    expect(service._rpcCalls.some(c => c.name === 'release_esign_mint_claim')).toBe(false)
    expect(service._rpcCalls.some(c => c.name === 'complete_esign_mint_claim')).toBe(false)
  })

  // ── Every prepare_mint outcome ───────────────────────────────────────
  it.each<[string, number]>([
    ['not_found', 404],
    ['forbidden', 404],
    ['frozen', 409],
    ['not_eligible', 400],
    ['missing_email', 400],
    ['snapshot_mismatch', 409],
    ['existing', 409],
    ['busy', 409],
    ['reconcile', 409],
    ['objection_detected', 409],
    ['some_unmapped_outcome', 500],
  ])('prepare_mint outcome %s -> %d', async (outcome, status) => {
    const service = makeService({
      rpcHandlers: happyRpcHandlers({
        split_sheet_prepare_mint: () => ({ data: [prepareOkRow({ outcome })], error: null }),
      }),
    })
    mockCreateApiClient.mockResolvedValue(apiClientWith({ userId: INITIATOR_ID, sheet: ownershipSheetRow() }))
    mockCreateServiceClient.mockReturnValue(service)

    const res = await POST(req(), ctx())
    expect(res.status).toBe(status)
    // Nothing downstream of prepare_mint runs on a refusal.
    expect(createRequestMock).not.toHaveBeenCalled()
  })

  it('prepare_mint RPC error (transport) -> 503', async () => {
    const service = makeService({
      rpcHandlers: happyRpcHandlers({
        split_sheet_prepare_mint: () => ({ data: null, error: { message: 'boom' } }),
      }),
    })
    mockCreateApiClient.mockResolvedValue(apiClientWith({ userId: INITIATOR_ID, sheet: ownershipSheetRow() }))
    mockCreateServiceClient.mockReturnValue(service)

    const res = await POST(req(), ctx())
    expect(res.status).toBe(503)
  })

  it('prepare_mint ok but required_party_ids does not match the resolved party set -> fails closed (500)', async () => {
    const service = makeService({
      rpcHandlers: happyRpcHandlers({
        split_sheet_prepare_mint: () => ({
          data: [prepareOkRow({ required_party_ids: [PARTY_A] })],
          error: null,
        }),
      }),
    })
    mockCreateApiClient.mockResolvedValue(apiClientWith({ userId: INITIATOR_ID, sheet: ownershipSheetRow() }))
    mockCreateServiceClient.mockReturnValue(service)

    const res = await POST(req(), ctx())
    expect(res.status).toBe(500)
    expect(createRequestMock).not.toHaveBeenCalled()
  })

  // ── Every begin_provider_mint outcome ─────────────────────────────────
  it.each<[string, number]>([
    ['not_found', 404],
    ['forbidden', 404],
    ['claim_mismatch', 409],
    ['fence_lost', 409],
    ['lease_expired', 409],
    ['objection_detected', 409],
    ['snapshot_stale', 409],
    ['signer_mismatch', 409],
    ['some_unmapped_outcome', 500],
  ])('begin_provider_mint outcome %s -> %d', async (outcome, status) => {
    const service = makeService({
      rpcHandlers: happyRpcHandlers({
        split_sheet_begin_provider_mint: () => ({ data: [beginOkRow({ outcome })], error: null }),
      }),
    })
    mockCreateApiClient.mockResolvedValue(apiClientWith({ userId: INITIATOR_ID, sheet: ownershipSheetRow() }))
    mockCreateServiceClient.mockReturnValue(service)

    const res = await POST(req(), ctx())
    expect(res.status).toBe(status)
    // Nothing bills when the fence itself refuses.
    expect(createRequestMock).not.toHaveBeenCalled()
  })

  // ── Every finalize_mint outcome — every one of these arrives AFTER
  // the provider call has already billed ───────────────────────────────
  it.each<[string, number]>([
    ['not_found', 500],
    ['claim_mismatch', 503],
    ['frozen', 503],
    ['snapshot_stale', 503],
    ['signer_mismatch', 503],
    ['objection_detected', 503],
    ['some_unmapped_outcome', 503],
  ])('finalize_mint outcome %s -> %d, and the provider call still ran', async (outcome, status) => {
    const service = makeService({
      rpcHandlers: happyRpcHandlers({
        split_sheet_finalize_mint: () => ({ data: [finalizeOkRow({ outcome })], error: null }),
      }),
    })
    mockCreateApiClient.mockResolvedValue(apiClientWith({ userId: INITIATOR_ID, sheet: ownershipSheetRow() }))
    mockCreateServiceClient.mockReturnValue(service)

    const res = await POST(req(), ctx())
    expect(res.status).toBe(status)
    // The billed call already happened — these are reconciliation cases,
    // not clean refusals.
    expect(createRequestMock).toHaveBeenCalledTimes(1)
  })
})
