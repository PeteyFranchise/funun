// ─── Take share links — the server half of H3's remedy (42-14) ─────────
// ROADMAP.md risk register H3: "Scope every link to one version and
// permission, store only a token hash, enforce expiry/revocation on every
// request, issue a short-lived signed playback URL only after validation,
// separate streaming from download, keep an audit trail." This module
// owns the two pieces that live above the database: the token/hash shape
// and the short playback TTL. Migration 260 owns the table and the
// resolver; migrations 261 and 263 own the prune functions this plan's
// cron route calls.
//
// AMENDED 2026-12-07: this module builds NO geo reader. The original plan
// body called for a coarse-geo reader here, but migration 262 has since
// DROPPED `geo_country` and `geo_region` from
// `work_version_share_link_opens` in production -- D-36 found that no
// reader of those columns existed, so their collection could not be
// necessary for any stated purpose. A reader built here would feed columns
// that no longer exist. The writer records `share_link_id` and
// `opened_at`, nothing else.

import { createHash, randomBytes } from 'node:crypto'
import { z } from 'zod'
import { DEFAULT_SIGNED_URL_TTL_SECONDS } from '@/lib/catalogue/audio'

// ─── The token ──────────────────────────────────────────────────────────

export type MintedShareToken = {
  /** Exists only for the single response the mint route returns it in. Never store it, never log it. */
  token: string
  /** The 64-character lowercase hex value migration 260's CHECK pins. This is what gets persisted. */
  tokenHash: string
}

/**
 * Mints a new share token: 256 bits of entropy as base64url, hashed to a
 * 64-character hex string with SHA-256. Matches the shape
 * `app/api/ideas/[ideaId]/share-links/route.ts:22-23` already uses — not a
 * UUID, not a JWT, not a signed cookie. H3 says "store only a token hash,"
 * and 256 bits is what makes enumeration uninteresting. Returning both
 * halves from one call keeps a caller from accidentally persisting the
 * plaintext instead of the hash.
 */
export function mintShareToken(): MintedShareToken {
  const token = randomBytes(32).toString('base64url')
  const tokenHash = createHash('sha256').update(token).digest('hex')
  return { token, tokenHash }
}

// ─── The expiry ─────────────────────────────────────────────────────────

/** D-15: the sharer picks 1, 7 or 30 days. No other value is a legal input. */
export const SHARE_LINK_EXPIRY_DAYS = [1, 7, 30] as const
export type ShareLinkExpiryDays = (typeof SHARE_LINK_EXPIRY_DAYS)[number]

/**
 * Bounded to exactly the set D-15 names, defaulting to 7. A union of
 * literals rather than a min/max range: 2 and 31 must fail the same way 0
 * does, not slip through because they sit inside some wider numeric
 * bound. `169`'s own body validator (`app/api/ideas/[ideaId]/share-links/route.ts:10`)
 * is the precedent this schema's shape and default both follow.
 */
export const ShareLinkExpirySchema = z
  .union([z.literal(1), z.literal(7), z.literal(30)])
  .default(7)

// ─── The playback TTL ───────────────────────────────────────────────────

/**
 * The share-playback TTL — deliberately its OWN value, never
 * `DEFAULT_SIGNED_URL_TTL_SECONDS` (`lib/catalogue/audio.ts`, two hours).
 * That constant is a reasonable default for a signed-in room member
 * re-fetching their own take; it is the wrong number for an anonymous
 * bearer URL handed to a limited guest for an UNRELEASED take. A minted
 * signed URL cannot be recalled, so a short TTL is the only mitigation
 * revocation has: two hours of validity means two hours in which a
 * revoked link keeps playing anyway.
 *
 * Tradeoff, stated so a later reader does not "fix" this by lengthening
 * it: too short breaks a slow connection mid-scrub (the player would need
 * to re-mint); too long weakens revocation. `42-RESEARCH.md` A1 marks the
 * exact number as an owner-and-product call that needs a scrub test on a
 * real phone before it ships to users — this value is a safe placeholder
 * in the "low tens of seconds to about two minutes" band, not a final
 * answer.
 */
export const SHARE_PLAYBACK_TTL_SECONDS = 90

if (SHARE_PLAYBACK_TTL_SECONDS >= DEFAULT_SIGNED_URL_TTL_SECONDS) {
  // A load-bearing invariant, not defensive hygiene: if this ever trips,
  // the whole point of a short share TTL (T-42-66) is gone.
  throw new Error(
    'SHARE_PLAYBACK_TTL_SECONDS must stay strictly below DEFAULT_SIGNED_URL_TTL_SECONDS'
  )
}
