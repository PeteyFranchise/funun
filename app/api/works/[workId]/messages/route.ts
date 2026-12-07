import { NextResponse } from 'next/server'
import { z } from 'zod'
import { createApiClient, createServiceClient } from '@/lib/supabase/server'
import { resolveWorkAccess, createWorkAccessDeps } from '@/lib/catalogue/access'
import { checkRateLimit } from '@/lib/security/rate-limit'

// ─── POST /api/works/[workId]/messages — the Room's chat (D-04) ─────────
// Writes a `work_room_messages` row (migration 258), the one client-
// authored kind the stream carries alongside the diary and the room's
// tasks (`lib/catalogue/room-stream.ts`). Modeled move-for-move on
// `app/api/works/[workId]/notes/route.ts`, which this codebase already
// treats as the sanctioned shape for a client-originated write into a
// work.
//
// The gate order below is not stylistic:
//   1. auth            — 401 before anything else is read or spent
//   2. rate limit       — 429 before the write path touches the database,
//                         this being the phase's highest-volume write
//   3. resolveWorkAccess — the ONLY implementation of "may this person
//                          write into this song?" (`lib/catalogue/access.ts:1-20`)
//   4. the strict schema — an unexpected key (e.g. a client-asserted
//                          `author`) is a 400, never silently dropped
//
// The author is taken from `user.id` ONLY. The schema below has no slot
// for one, and `.strict()` turns a body that supplies one into a 400
// rather than quietly ignoring it — `access.ts:17-20` forbids reading any
// identity or tier fact from a body, a query parameter or a header, and
// authorship is exactly that kind of fact.
//
// MENTIONS: this route does NOT re-validate `mentionedUserIds` against
// the work's membership itself. Migration 258's BEFORE INSERT trigger
// (`validate_work_room_message`) already walks the array and raises
// `room_message_recipient_not_participant` (SQLSTATE P0001) for any id
// that is not a participant — that is the one authority for "is this
// mention allowed", and it runs for every insert including this
// service-role one. Translating that single error into a 400 below is
// cheaper and more honest than a second, parallel check that could
// disagree with the trigger about who counts as a participant.
//
// PROHIBITION: this route imports NO part of the social wall feed's
// emitter module, and touches none of that module's public, closed-enum,
// best-effort-erroring table. None of that is acceptable for a private
// room message. See `lib/catalogue/diary.ts:8-19` and
// `app/api/works/[workId]/notes/route.ts:32-38` for the same warning
// stated against the diary's own one-and-only app-authored kind — this
// comment deliberately avoids repeating those two names verbatim so a
// grep for them over this file finds nothing to flag.

type RouteCtx = { params: Promise<{ workId: string }> }

const MESSAGE_MAX_LENGTH = 4000
const MESSAGE_MENTION_MAX = 25

const MessageBodySchema = z
  .object({
    text: z.string().trim().min(1).max(MESSAGE_MAX_LENGTH),
    mentionedUserIds: z.array(z.string().uuid()).max(MESSAGE_MENTION_MAX).optional(),
  })
  .strict()

export async function POST(request: Request, { params }: RouteCtx) {
  const { workId } = await params

  const supabase = await createApiClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  // A chat message is typed in real time and the Room is the most
  // active surface in the product — 30 per minute per user is generous
  // for a real conversation and still bounds a scripted flood.
  // failClosed: true because an unlimited messaging channel during a
  // limiter outage is worse than a false 429.
  if (await checkRateLimit(`work-room-message:${user.id}`, { maxAttempts: 30, windowMs: 60 * 1000, failClosed: true })) {
    return NextResponse.json({ error: 'Too many requests. Please slow down.' }, { status: 429 })
  }

  const access = await resolveWorkAccess(createWorkAccessDeps(supabase), workId, user.id, 'contribute')
  if (!access.granted) {
    return NextResponse.json({ error: access.reason }, { status: access.status })
  }

  const raw = await request.json().catch(() => null)
  const parsed = MessageBodySchema.safeParse(raw)
  if (!parsed.success) {
    return NextResponse.json(
      { error: `A message must be 1-${MESSAGE_MAX_LENGTH} characters, with at most ${MESSAGE_MENTION_MAX} mentions` },
      { status: 400 }
    )
  }

  const service = createServiceClient()
  const { data: inserted, error } = await service
    .from('work_room_messages')
    .insert({
      work_id: workId,
      author_user_id: user.id,
      body: parsed.data.text,
      mentioned_user_ids: parsed.data.mentionedUserIds ?? [],
    })
    .select()
    .single()

  if (error) {
    // The one validator's own refusal — see the MENTIONS note above.
    if (error.code === 'P0001') {
      return NextResponse.json({ error: 'A mentioned person is not in this room.' }, { status: 400 })
    }
    return NextResponse.json({ error: 'Could not send the message' }, { status: 500 })
  }
  if (!inserted) {
    return NextResponse.json({ error: 'Could not send the message' }, { status: 500 })
  }

  return NextResponse.json({ data: inserted }, { status: 201 })
}
