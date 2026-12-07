import type { ReactNode } from 'react'
import { createHash } from 'node:crypto'
import { headers } from 'next/headers'
import { createServiceClient } from '@/lib/supabase/server'
import { checkRateLimit, getClientIp } from '@/lib/security/rate-limit'
import { signVersionUrls } from '@/lib/catalogue/audio'
import { SHARE_PLAYBACK_TTL_SECONDS } from '@/lib/catalogue/share-link'

// ─── The anonymous take-share playback page (42-15) ─────────────────────
// The one place in Phase 42 an unauthenticated request reaches private,
// unreleased audio (H3's remedy, migrations 260-263). A share-token holder
// is a limited guest context, never a Member: no cookie, no membership
// row, no `authenticated` role, and this page grants none of those either.
//
// ROUTE PATH, AND WHY IT DIFFERS FROM 42-15-PLAN.md's `app/t/[token]`:
// 42-14's mint route (app/api/works/[workId]/versions/[versionId]/share-links/route.ts:94)
// already SHIPPED the URL shape `{origin}/r/take/{token}` — recorded as a
// deliberate convention in 42-14-SUMMARY.md's decisions. Building this page
// at `app/t/[token]` as the plan body literally says would ship a route no
// minted link ever points at, while every link actually minted so far
// resolves to `/r/take/{token}` and 404s. That is a Rule 1 bug in the plan
// text, not a reason to duplicate the page at two paths: this file lives at
// `app/r/take/[token]/page.tsx` to match what 42-14 actually shipped. It is
// a happy accident that `/r` is already in `lib/auth/protectedRoutes.ts`'s
// public-prefix comment (the existing `/r/[projectId]` now-playing page),
// so this path needs no middleware change either.
//
// ORDER, AND IT IS THE SECURITY DESIGN: resolve, THEN rate-limit, THEN log
// the open, THEN mint a signed URL. Never mint ahead of logging — see the
// comment on the log-insert step below for why that ordering is the one
// thing this file cannot get wrong.
//
// MANUAL-ONLY BEHAVIOURS (page.test.tsx cannot exercise these; no jsdom and
// no real audio element in this repo's test environment):
//   1. Actually pressing play on a live link, on a real browser.
//   2. Scrubbing on a slow connection, to find out whether
//      SHARE_PLAYBACK_TTL_SECONDS (90s) is survivable for a real listen
//      (42-RESEARCH.md A1 — needs a real phone, not a test).
//   3. What happens when the signed URL expires mid-listen (does the
//      player stall silently, or surface something to the listener).
//   4. Opening the link on a phone — layout, tap targets, autoplay policy.
//   5. Whether the notice below actually reads as a notice a person stops
//      on, rather than as decoration they scroll past.
//
// There is NO storage-tier backstop for this path (migration 260's own
// header comment). resolve_work_version_share_link, the IP-keyed limiter,
// the open-log insert, and the short-TTL signed URL below are the entire
// gate.

export const dynamic = 'force-dynamic'

// One identical message for a revoked link, an expired link, a link that
// never existed, and a log-insert failure of any kind (see the comment at
// the log-insert step). Branching this message on the reason would be a
// token-enumeration oracle — the resolver already refuses to tell us the
// reason, and this page must not reconstruct one.
const UNAVAILABLE_MESSAGE =
  'This link is not live anymore. Ask whoever sent it to send you a fresh one.'

// A distinct message, because being rate-limited is not the same fact as
// the link being gone — this one is safe to show differently without
// reopening the enumeration question above (it fires after the link has
// already resolved as live).
const TOO_MANY_OPENS_MESSAGE =
  'Too many opens from this connection right now. Give it a minute and try again.'

// AMENDED 2026-12-07: migration 262 dropped geo_country and geo_region from
// work_version_share_link_opens in production, so this notice says what is
// true now — a time stamp, nothing else about the opener — and no more.
const OPENS_NOTICE =
  'Opens on this link get logged with a time stamp. Nothing about who you are comes with it.'

type ResolvedLink = {
  share_link_id: string
  work_id: string
  version_id: string
  audio_path: string
  audio_ext: string
}

function ShareShell({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-ink px-6 text-white">
      <div className="w-full max-w-sm">{children}</div>
    </div>
  )
}

function UnavailablePage({ message }: { message: string }) {
  return (
    <ShareShell>
      <p className="text-center text-[15px] font-semibold text-white">{message}</p>
    </ShareShell>
  )
}

export default async function TakeSharePage({
  params,
}: {
  params: Promise<{ token: string }>
}) {
  const { token } = await params
  // Same hash shape the mint route persists (lib/catalogue/share-link.ts's
  // mintShareToken): SHA-256 hex, 64 characters. The plaintext token is
  // never stored and never logged anywhere past this line.
  const tokenHash = createHash('sha256').update(token).digest('hex')

  const service = createServiceClient()

  // ─── 1. Resolve ─────────────────────────────────────────────────────
  // DEFINER, row-locked, one identical error for revoked/expired/absent.
  // Do not branch on the refusal reason — only on whether a row came back.
  const { data: resolvedRows, error: resolveError } = await service.rpc(
    'resolve_work_version_share_link',
    { p_token_hash: tokenHash }
  )
  const link = Array.isArray(resolvedRows)
    ? (resolvedRows[0] as ResolvedLink | undefined)
    : undefined
  if (resolveError || !link) {
    return <UnavailablePage message={UNAVAILABLE_MESSAGE} />
  }

  // ─── 2. Rate limit, keyed by IP ─────────────────────────────────────
  // The only unauthenticated write path in this phase. getClientIp prefers
  // the real-ip header over the LAST forwarded-for hop (never the
  // leftmost, client-supplied one) — the IP is used for this key only and
  // is never written to the log.
  const requestHeaders = await headers()
  const ip = getClientIp({ headers: requestHeaders } as unknown as Request)
  const limited = await checkRateLimit(`take-share-open:${ip}`, {
    maxAttempts: 30,
    windowMs: 15 * 60 * 1000,
    failClosed: true,
  })
  if (limited) {
    return <UnavailablePage message={TOO_MANY_OPENS_MESSAGE} />
  }

  // ─── 3. Log the open — BEFORE minting or returning a signed URL ────
  // This ordering is the obligation 42-14 left this plan (42-15-PLAN.md's
  // AMENDED banner), and it is load-bearing in a way the schema cannot
  // show: a link can expire and be PRUNED between step 1's resolve and
  // this insert. Request A resolves a live link under a row lock; that
  // transaction ends and releases the lock; the link expires;
  // prune_work_version_share_links() (migration 263) deletes the parent
  // row; and THIS insert then hits a foreign key that no longer exists.
  // Minting a signed URL first and logging afterward would let that race
  // hand out playback for a link that is already gone by the time anyone
  // presses play — logging here, before step 4, is how this route is not
  // that route. Doing resolution and logging in one transaction would be
  // equally correct; this does them as two steps in the required order
  // instead, matching how the resolver and this insert are separately
  // service-role-gated already.
  //
  // DEVIATION FROM THIS PLAN'S OWN TASK 1 TEXT, recorded rather than
  // silent: the plan body says "do not fail the page if the log insert
  // fails... record the failure and continue," reasoning that playback is
  // not the right thing to break on an audit-write error. The handoff
  // that carries the ordering obligation forward is explicit and newer:
  // "treat a foreign-key violation on that insert as
  // share_link_unavailable and return the unavailable page. Never return
  // playback after logging has failed." The two disagree, and this route
  // follows the handoff: the race above is real, and "log failed, play
  // anyway" would reopen exactly the gap the short TTL and the
  // unavailable state exist to close. Any log-insert failure — not only
  // an FK violation — renders the identical UNAVAILABLE_MESSAGE used in
  // step 1, so this failure mode is not a fourth, distinguishable
  // refusal class.
  const { error: logError } = await service
    .from('work_version_share_link_opens')
    .insert({ share_link_id: link.share_link_id })
  if (logError) {
    return <UnavailablePage message={UNAVAILABLE_MESSAGE} />
  }

  // ─── 4. Sign, short ─────────────────────────────────────────────────
  // Minted per request, after BOTH resolution and logging have already
  // succeeded — never ahead of either. SHARE_PLAYBACK_TTL_SECONDS (90s),
  // never DEFAULT_SIGNED_URL_TTL_SECONDS (two hours) — a two-hour bearer
  // URL would survive revocation for two hours.
  const signed = await signVersionUrls([link.audio_path], SHARE_PLAYBACK_TTL_SECONDS)
  const audioUrl = signed[link.audio_path]
  if (!audioUrl) {
    return <UnavailablePage message={UNAVAILABLE_MESSAGE} />
  }

  // Identification, scoped to exactly the one shared take. Both lookups
  // are keyed by the ids the resolver itself returned — never by anything
  // from the request — and both are narrowed to this one version: no
  // other take, no roster, no work-level listing.
  const [{ data: workRow }, { data: versionRow }] = await Promise.all([
    service.from('works').select('title').eq('id', link.work_id).maybeSingle(),
    service
      .from('work_versions')
      .select('label')
      .eq('id', link.version_id)
      .eq('work_id', link.work_id)
      .maybeSingle(),
  ])
  const songTitle = (workRow as { title?: string } | null)?.title?.trim() || 'Untitled'
  const takeLabel = (versionRow as { label?: string | null } | null)?.label?.trim() || null

  return (
    <ShareShell>
      <p className="text-center text-[12px] font-medium text-lavdim">{OPENS_NOTICE}</p>
      <div className="mt-6 text-center">
        <p className="text-[18px] font-extrabold tracking-[-.01em] text-white">{songTitle}</p>
        {takeLabel ? <p className="mt-1 text-[13px] text-lavdim">{takeLabel}</p> : null}
      </div>
      <audio
        controls
        preload="metadata"
        src={audioUrl}
        aria-label={`Play ${songTitle}`}
        className="mt-6 w-full"
      />
    </ShareShell>
  )
}
