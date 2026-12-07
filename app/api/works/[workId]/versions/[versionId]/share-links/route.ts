import { NextResponse } from 'next/server'
import { z } from 'zod'
import { createApiClient, createServiceClient } from '@/lib/supabase/server'
import { createWorkAccessDeps, resolveWorkAccess } from '@/lib/catalogue/access'
import { checkRateLimit } from '@/lib/security/rate-limit'
import { mintShareToken, ShareLinkExpirySchema } from '@/lib/catalogue/share-link'

// ─── Take share links — mint, list, revoke (42-14 Task 2) ──────────────
// A share-token holder is a LIMITED GUEST CONTEXT, never a Member (per the
// account vocabulary). The link mints no cookie, no membership row and no
// `authenticated` role — migration 260 deliberately carries no claim
// column and no permission column so that stays structurally true, and
// nothing in this route may change that.
//
// D-14 is stream only in this phase. No handler here returns an audio
// path, a download URL, or a signed URL of any kind — that is the next
// plan's job, gated on the mint-then-log ordering recorded below.
// Download on a shared take link, and `navigator.share({files})`, are
// explicitly deferred with D-14.
//
// There is NO storage-tier backstop for this path (migration 260's own
// header comment, and `lib/catalogue/audio-mime.ts:126-133`): this route,
// `resolveWorkAccess`, and the composite FK on the links table are the
// entire gate.

type RouteCtx = { params: Promise<{ workId: string; versionId: string }> }

const MintBodySchema = z
  .object({
    expiresInDays: ShareLinkExpirySchema,
  })
  .strict()

const RevokeBodySchema = z.object({ id: z.string().uuid() }).strict()

// ─── POST — mint a new link ─────────────────────────────────────────────

export async function POST(request: Request, { params }: RouteCtx) {
  const { workId, versionId } = await params

  const supabase = await createApiClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  if (
    await checkRateLimit(`work-version-share-link-mint:${user.id}`, {
      maxAttempts: 30,
      windowMs: 15 * 60 * 1000,
      failClosed: true,
    })
  ) {
    return NextResponse.json({ error: 'Too many take links. Slow down a bit.' }, { status: 429 })
  }

  const access = await resolveWorkAccess(createWorkAccessDeps(supabase), workId, user.id, 'contribute')
  if (!access.granted) return NextResponse.json({ error: access.reason }, { status: access.status })

  const parsed = MintBodySchema.safeParse(await request.json().catch(() => ({})))
  if (!parsed.success) {
    return NextResponse.json({ error: 'Expiry needs to be 1, 7 or 30 days.' }, { status: 400 })
  }

  const { token, tokenHash } = mintShareToken()
  const expiresAt = new Date(
    Date.now() + parsed.data.expiresInDays * 24 * 60 * 60 * 1000
  ).toISOString()

  // The composite FK (migration 260, `work_version_share_links_version_in_work`)
  // is what actually refuses a version belonging to a different work —
  // this insert is the enforcement point, not a lookup beforehand.
  const service = createServiceClient()
  const { data, error } = await service
    .from('work_version_share_links')
    .insert({
      work_id: workId,
      version_id: versionId,
      token_hash: tokenHash,
      created_by: user.id,
      expires_at: expiresAt,
    })
    .select('id')
    .single()

  if (error || !data) {
    return NextResponse.json({ error: 'Could not create the take link.' }, { status: 409 })
  }

  const origin = new URL(request.url).origin
  // The plaintext token exists ONLY in this response. It is never stored
  // and never logged — only tokenHash landed in the insert above.
  return NextResponse.json(
    { data: { id: data.id, url: `${origin}/r/take/${token}`, expiresAt } },
    { status: 201 }
  )
}

// ─── GET — the sharer's own live links for this work ───────────────────

export async function GET(_request: Request, { params }: RouteCtx) {
  const { workId } = await params

  const supabase = await createApiClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const access = await resolveWorkAccess(createWorkAccessDeps(supabase), workId, user.id, 'contribute')
  if (!access.granted) return NextResponse.json({ error: access.reason }, { status: access.status })

  // Migration 260's single SELECT policy is `created_by = auth.uid()`, so
  // the request-scoped client is sufficient and correct here — reaching
  // for the service client would bypass the policy that makes this list
  // the sharer's own. The explicit filters below are redundant narrowing
  // for query planning, never the safeguard: the policy is.
  const { data, error } = await supabase
    .from('work_version_share_links')
    .select('id, version_id, expires_at, revoked_at')
    .eq('work_id', workId)
    .eq('created_by', user.id)
    .order('created_at', { ascending: false })
    .limit(200)

  if (error) return NextResponse.json({ error: 'Could not load take links.' }, { status: 500 })

  // Never the hash. It is not a secret the way the token is, but returning
  // it serves no purpose and invites a client to treat it as an identifier.
  return NextResponse.json({ data: data ?? [] })
}

// ─── DELETE — revoke your own link ──────────────────────────────────────

export async function DELETE(request: Request, { params }: RouteCtx) {
  const { workId } = await params

  const supabase = await createApiClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  if (
    await checkRateLimit(`work-version-share-link-revoke:${user.id}`, {
      maxAttempts: 60,
      windowMs: 15 * 60 * 1000,
      failClosed: true,
    })
  ) {
    return NextResponse.json({ error: 'Too many requests. Slow down a bit.' }, { status: 429 })
  }

  const access = await resolveWorkAccess(createWorkAccessDeps(supabase), workId, user.id, 'contribute')
  if (!access.granted) return NextResponse.json({ error: access.reason }, { status: access.status })

  const parsed = RevokeBodySchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json({ error: 'A take link needs a valid id.' }, { status: 400 })
  }

  // Three filters on the update, matching `169`'s revoke
  // (`app/api/ideas/[ideaId]/share-links/route.ts:43-45`): the link id,
  // the work id, and the creator — all equal to the session user. The
  // service role bypasses RLS, so a race between a check and the update
  // cannot be allowed to widen it; these filters are the actual guard.
  const service = createServiceClient()
  const { error } = await service
    .from('work_version_share_links')
    .update({ revoked_at: new Date().toISOString() })
    .eq('id', parsed.data.id)
    .eq('work_id', workId)
    .eq('created_by', user.id)

  if (error) return NextResponse.json({ error: 'Request could not be completed.' }, { status: 409 })

  // The same response whether zero or one row matched — this handler is
  // never an existence oracle for someone else's link, or for a link that
  // never existed at all.
  return NextResponse.json({ ok: true })
}
