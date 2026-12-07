import { createHash } from 'node:crypto'
import { DEFAULT_SIGNED_URL_TTL_SECONDS } from '@/lib/catalogue/audio'
import {
  mintShareToken,
  ShareLinkExpirySchema,
  SHARE_PLAYBACK_TTL_SECONDS,
} from './share-link'

// ─── Task 1 — share-link helpers (42-14, AMENDED 2026-12-07) ───────────
// No sample token, IP or geo value appears anywhere in this file —
// everything below is computed at test time, never pasted. Per the
// AMENDED banner, this module builds NO geo reader (migration 262 dropped
// the columns a reader would have fed), so this file covers only the
// token, the expiry schema and the TTL constant.

describe('mintShareToken', () => {
  it('returns a plaintext token and a 64-character lowercase hex hash', () => {
    const { token, tokenHash } = mintShareToken()

    expect(typeof token).toBe('string')
    expect(token.length).toBeGreaterThan(0)
    expect(tokenHash).toHaveLength(64)
    expect(tokenHash).toMatch(/^[0-9a-f]{64}$/)
  })

  it('always hashes the same token to the same value', () => {
    const { token, tokenHash } = mintShareToken()
    const recomputed = createHash('sha256').update(token).digest('hex')

    expect(recomputed).toBe(tokenHash)
  })

  it('produces different tokens on two successive mints', () => {
    const first = mintShareToken()
    const second = mintShareToken()

    expect(first.token).not.toBe(second.token)
    expect(first.tokenHash).not.toBe(second.tokenHash)
  })
})

describe('ShareLinkExpirySchema', () => {
  it('accepts 1, 7 and 30', () => {
    expect(ShareLinkExpirySchema.parse(1)).toBe(1)
    expect(ShareLinkExpirySchema.parse(7)).toBe(7)
    expect(ShareLinkExpirySchema.parse(30)).toBe(30)
  })

  it('rejects 0, 2, 31 and a non-integer', () => {
    expect(ShareLinkExpirySchema.safeParse(0).success).toBe(false)
    expect(ShareLinkExpirySchema.safeParse(2).success).toBe(false)
    expect(ShareLinkExpirySchema.safeParse(31).success).toBe(false)
    expect(ShareLinkExpirySchema.safeParse(7.5).success).toBe(false)
  })

  it('defaults to 7 when no value is given', () => {
    expect(ShareLinkExpirySchema.parse(undefined)).toBe(7)
  })
})

describe('SHARE_PLAYBACK_TTL_SECONDS', () => {
  // A relationship assertion, not a literal: this survives either number
  // changing, which the module's own header comment says to expect once
  // 42-RESEARCH.md A1's scrub test lands.
  it('is strictly less than the room default signed-URL TTL', () => {
    expect(SHARE_PLAYBACK_TTL_SECONDS).toBeLessThan(DEFAULT_SIGNED_URL_TTL_SECONDS)
  })

  it('is a positive, finite number of seconds', () => {
    expect(SHARE_PLAYBACK_TTL_SECONDS).toBeGreaterThan(0)
    expect(Number.isFinite(SHARE_PLAYBACK_TTL_SECONDS)).toBe(true)
  })
})
