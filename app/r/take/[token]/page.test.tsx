import { renderToStaticMarkup } from 'react-dom/server'
import { createServiceClient } from '@/lib/supabase/server'
import { checkRateLimit, getClientIp } from '@/lib/security/rate-limit'
import { signVersionUrls } from '@/lib/catalogue/audio'
import TakeSharePage from './page'

// ─── The anonymous take-share page's test (42-15 Task 2/3) ─────────────
// No jsdom in this repo (testEnvironment: 'node'), so every assertion here
// is a string/index comparison on static markup — the same technique
// components/catalogue/WorkPage.test.tsx:367-375 already uses for ordering.
//
// MANUAL-ONLY BEHAVIOURS this suite cannot exercise (see page.tsx's own
// header comment for the same list, kept in sync):
//   1. Pressing play on a live link in a real browser.
//   2. Scrubbing on a slow connection, to learn whether the 90-second share
//      TTL is survivable for a real listen (42-RESEARCH.md A1).
//   3. What happens when the signed URL expires mid-listen.
//   4. Opening the link on a phone.
//   5. Whether the notice reads as a notice a person stops on, rather than
//      as decoration they scroll past.
//
// Fixtures below are synthetic, computed in-test: no real token, no real
// IP, no real geo value (there is no geo column left to fake), no real
// work id. The repository is public.

jest.mock('next/headers', () => ({
  headers: jest.fn(async () => ({ get: () => null })),
}))

jest.mock('@/lib/supabase/server', () => ({
  createServiceClient: jest.fn(),
}))

jest.mock('@/lib/security/rate-limit', () => ({
  checkRateLimit: jest.fn(),
  getClientIp: jest.fn(() => '0.0.0.0'),
}))

jest.mock('@/lib/catalogue/audio', () => ({
  signVersionUrls: jest.fn(),
}))

const SYNTHETIC_TOKEN = 'synthetic-test-token-not-real'
const WORK_ID = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'
const VERSION_ID = 'ffffffff-ffff-4fff-8fff-ffffffffffff'
const SHARE_LINK_ID = '11111111-1111-4111-8111-111111111111'
const SYNTHETIC_PATH = `${WORK_ID}/${VERSION_ID}.mp3`
const SIGNED_URL = 'https://storage.test.local/signed/synthetic-mock-url'

type RpcResult = { data: unknown; error: unknown }

function mockService(opts: {
  rpcResult: RpcResult
  insertError?: { message: string } | null
  workTitle?: string | null
  versionLabel?: string | null
}) {
  const insertSpy = jest.fn(async () => ({ data: null, error: opts.insertError ?? null }))

  const from = jest.fn((table: string) => {
    if (table === 'work_version_share_link_opens') {
      return { insert: insertSpy }
    }
    if (table === 'works') {
      return {
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({ data: { title: opts.workTitle ?? 'Midnight Call' }, error: null }),
          }),
        }),
      }
    }
    if (table === 'work_versions') {
      return {
        select: () => ({
          eq: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: { label: opts.versionLabel ?? 'Rough take 3' },
                error: null,
              }),
            }),
          }),
        }),
      }
    }
    throw new Error(`unexpected table in test: ${table}`)
  })

  return {
    rpc: jest.fn(async () => opts.rpcResult),
    from,
    insertSpy,
  }
}

function liveResolveResult(): RpcResult {
  return {
    data: [
      {
        share_link_id: SHARE_LINK_ID,
        work_id: WORK_ID,
        version_id: VERSION_ID,
        audio_path: SYNTHETIC_PATH,
        audio_ext: 'mp3',
      },
    ],
    error: null,
  }
}

async function renderPage() {
  const element = await TakeSharePage({ params: Promise.resolve({ token: SYNTHETIC_TOKEN }) })
  return renderToStaticMarkup(element)
}

beforeEach(() => {
  jest.clearAllMocks()
  ;(checkRateLimit as jest.Mock).mockResolvedValue(false)
  ;(getClientIp as jest.Mock).mockReturnValue('0.0.0.0')
})

describe('obligation: the recording notice sits above playback, not buried', () => {
  it('renders the opens notice before the audio element in DOM order', async () => {
    const service = mockService({ rpcResult: liveResolveResult() })
    ;(createServiceClient as jest.Mock).mockReturnValue(service)
    ;(signVersionUrls as jest.Mock).mockResolvedValue({ [SYNTHETIC_PATH]: SIGNED_URL })

    const markup = await renderPage()

    const noticeIndex = markup.indexOf('Opens on this link get logged')
    const audioIndex = markup.indexOf('<audio')
    expect(noticeIndex).toBeGreaterThan(-1)
    expect(audioIndex).toBeGreaterThan(-1)
    expect(noticeIndex).toBeLessThan(audioIndex)
  })
})

describe('H3: revoked, expired and never-issued render byte-identical markup', () => {
  it('produces identical output whether the link was revoked, expired, or never existed', async () => {
    const resolverError = { message: 'share_link_unavailable' }

    const revokedService = mockService({ rpcResult: { data: null, error: resolverError } })
    const expiredService = mockService({ rpcResult: { data: null, error: resolverError } })
    const neverIssuedService = mockService({ rpcResult: { data: [], error: null } })

    ;(createServiceClient as jest.Mock).mockReturnValueOnce(revokedService)
    const revokedMarkup = await renderPage()

    ;(createServiceClient as jest.Mock).mockReturnValueOnce(expiredService)
    const expiredMarkup = await renderPage()

    ;(createServiceClient as jest.Mock).mockReturnValueOnce(neverIssuedService)
    const neverIssuedMarkup = await renderPage()

    expect(revokedMarkup).toBe(expiredMarkup)
    expect(expiredMarkup).toBe(neverIssuedMarkup)
  })

  it('also renders the identical unavailable markup when the open-log insert fails', async () => {
    // The log-before-mint obligation: a log failure (including the FK
    // violation produced by a link pruned between resolve and insert)
    // must render the SAME unavailable markup as a revoked/expired/never
    // issued link, never a fourth distinguishable message, and must never
    // proceed to mint a signed URL.
    const resolverError = { message: 'share_link_unavailable' }
    const revokedService = mockService({ rpcResult: { data: null, error: resolverError } })
    const logFailedService = mockService({
      rpcResult: liveResolveResult(),
      insertError: { message: 'insert or update on table violates foreign key constraint' },
    })

    ;(createServiceClient as jest.Mock).mockReturnValueOnce(revokedService)
    const revokedMarkup = await renderPage()

    ;(createServiceClient as jest.Mock).mockReturnValueOnce(logFailedService)
    const logFailedMarkup = await renderPage()

    expect(logFailedMarkup).toBe(revokedMarkup)
    expect(signVersionUrls as jest.Mock).not.toHaveBeenCalled()
  })
})

describe('the log-before-mint ordering', () => {
  it('inserts the open row before asking for a signed URL', async () => {
    const service = mockService({ rpcResult: liveResolveResult() })
    ;(createServiceClient as jest.Mock).mockReturnValue(service)
    ;(signVersionUrls as jest.Mock).mockImplementation(async () => {
      // If the insert has not happened by the time signing is asked for,
      // this assertion fails — proving the statement order in page.tsx.
      expect(service.insertSpy).toHaveBeenCalledTimes(1)
      return { [SYNTHETIC_PATH]: SIGNED_URL }
    })

    await renderPage()

    expect(service.insertSpy).toHaveBeenCalledWith({ share_link_id: SHARE_LINK_ID })
    expect(signVersionUrls as jest.Mock).toHaveBeenCalledWith([SYNTHETIC_PATH], 90)
  })
})

describe('what the live page does and does not contain', () => {
  it('contains no download, sign-in or join affordance', async () => {
    const service = mockService({ rpcResult: liveResolveResult() })
    ;(createServiceClient as jest.Mock).mockReturnValue(service)
    ;(signVersionUrls as jest.Mock).mockResolvedValue({ [SYNTHETIC_PATH]: SIGNED_URL })

    const markup = await renderPage()

    expect(markup.toLowerCase()).not.toContain('download')
    expect(markup.toLowerCase()).not.toContain('sign in')
    expect(markup.toLowerCase()).not.toContain('sign up')
    expect(markup.toLowerCase()).not.toContain('join')
    expect(markup.toLowerCase()).not.toContain('claim this')
  })

  it('contains exactly one audio element', async () => {
    const service = mockService({ rpcResult: liveResolveResult() })
    ;(createServiceClient as jest.Mock).mockReturnValue(service)
    ;(signVersionUrls as jest.Mock).mockResolvedValue({ [SYNTHETIC_PATH]: SIGNED_URL })

    const markup = await renderPage()

    expect(markup.match(/<audio/g)).toHaveLength(1)
  })

  it('names only the shared take, never another take', async () => {
    const service = mockService({
      rpcResult: liveResolveResult(),
      workTitle: 'Midnight Call',
      versionLabel: 'Rough take 3',
    })
    ;(createServiceClient as jest.Mock).mockReturnValue(service)
    ;(signVersionUrls as jest.Mock).mockResolvedValue({ [SYNTHETIC_PATH]: SIGNED_URL })

    const markup = await renderPage()

    expect(markup).toContain('Midnight Call')
    expect(markup).toContain('Rough take 3')
    expect(markup).not.toContain('Rough take 4')
  })

  it('the notice contains no dash', async () => {
    const service = mockService({ rpcResult: liveResolveResult() })
    ;(createServiceClient as jest.Mock).mockReturnValue(service)
    ;(signVersionUrls as jest.Mock).mockResolvedValue({ [SYNTHETIC_PATH]: SIGNED_URL })

    const markup = await renderPage()
    const noticeStart = markup.indexOf('>Opens on this link get logged')
    const noticeEnd = markup.indexOf('</p>', noticeStart)
    // Slice past the leading '>' so the preceding element's class attribute
    // (full of hyphens, e.g. "text-[12px]") is never part of the slice —
    // this is a check on the rendered WORDS, not on Tailwind's own syntax.
    const notice = markup.slice(noticeStart + 1, noticeEnd)

    expect(notice).not.toMatch(/[-‐-―]/)
  })

  it('the unavailable message contains no dash', async () => {
    const service = mockService({ rpcResult: { data: null, error: { message: 'share_link_unavailable' } } })
    ;(createServiceClient as jest.Mock).mockReturnValue(service)

    const markup = await renderPage()
    const messageStart = markup.indexOf('>This link is not live anymore')
    const messageEnd = markup.indexOf('</p>', messageStart)
    const message = markup.slice(messageStart + 1, messageEnd)

    expect(message).not.toMatch(/[-‐-―]/)
  })

  it('renders the exact signed URL the mock minted, proving the page does not construct one', async () => {
    const service = mockService({ rpcResult: liveResolveResult() })
    ;(createServiceClient as jest.Mock).mockReturnValue(service)
    ;(signVersionUrls as jest.Mock).mockResolvedValue({ [SYNTHETIC_PATH]: SIGNED_URL })

    const markup = await renderPage()

    expect(markup).toContain(SIGNED_URL)
  })
})

describe('rate limiting', () => {
  it('refuses with a distinct message when the IP-keyed limiter trips, and never logs or signs', async () => {
    const service = mockService({ rpcResult: liveResolveResult() })
    ;(createServiceClient as jest.Mock).mockReturnValue(service)
    ;(checkRateLimit as jest.Mock).mockResolvedValue(true)

    const markup = await renderPage()

    expect(markup).toContain('Too many opens')
    expect(service.insertSpy).not.toHaveBeenCalled()
    expect(signVersionUrls as jest.Mock).not.toHaveBeenCalled()
  })

  it('calls checkRateLimit with failClosed true, keyed by IP, never by the token', async () => {
    const service = mockService({ rpcResult: liveResolveResult() })
    ;(createServiceClient as jest.Mock).mockReturnValue(service)
    ;(signVersionUrls as jest.Mock).mockResolvedValue({ [SYNTHETIC_PATH]: SIGNED_URL })

    await renderPage()

    expect(checkRateLimit as jest.Mock).toHaveBeenCalledWith(
      expect.stringContaining('0.0.0.0'),
      expect.objectContaining({ failClosed: true })
    )
    const [key] = (checkRateLimit as jest.Mock).mock.calls[0] as [string]
    expect(key).not.toContain(SYNTHETIC_TOKEN)
  })
})
