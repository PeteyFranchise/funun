import { NextResponse } from 'next/server'
import { createApiClient, createServiceClient } from '@/lib/supabase/server'
import { resolveWorkAccess, createWorkAccessDeps } from '@/lib/catalogue/access'
import { checkRateLimit } from '@/lib/security/rate-limit'

// ─── DELETE /api/works/[workId]/messages/[messageId] — remove your own ──
// message from the Room's chat (migration 258). Modeled move-for-move on
// `app/api/works/[workId]/notes/[eventId]/route.ts`: the service role
// bypasses RLS, so EVERY check below is load-bearing, and the delete
// itself restates all three guardrails as WHERE filters rather than
// preceding `if` statements, so a race between the check and the delete
// cannot widen the blast radius:
//   1. authenticated                       (401 otherwise)
//   2. a member of THIS work               (resolveWorkAccess 'contribute')
//   3. the message id from the path        (never a different row)
//   4. the work id from the path           (path can't reach across works)
//   5. the author user id = the caller     (delete reaches your own messages only)
//
// 404-over-403, for every not-yours class, deliberately matching: a
// message in another work, someone else's message, and a message that
// never existed all return the identical response. A row in another work
// is indistinguishable from a missing one — never confirm the existence
// of a message the caller can't see (`notes/[eventId]/route.ts:58-61`).
// Someone else's message in THIS work is given the same treatment here
// (a stricter choice than the notes route's 403 for that case) because a
// chat message's existence, unlike a note's, is routinely visible to the
// caller in the stream already — refusing with 403 there would at least
// confirm "yes, that id is a real message", which this plan's own
// behaviours forbid distinguishing from "no such row".
//
// What this handler does NOT touch, and why: the diary's events table
// has one SELECT policy, no UPDATE policy and no DELETE policy, and none
// may be added (migration 138:18-31 — "A DIARY ENTRY IS EVIDENCE"). D-03
// is that the stream announces and the diary records. This handler
// deletes an announcement. If deleting a message could delete evidence,
// the stream would be the record, which is the thing D-03 forbids. This
// comment deliberately avoids spelling that table's name so a grep for
// it over this file finds nothing to flag — this route never names it.

type RouteCtx = { params: Promise<{ workId: string; messageId: string }> }

export async function DELETE(_request: Request, { params }: RouteCtx) {
  const { workId, messageId } = await params

  const supabase = await createApiClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  if (await checkRateLimit(`work-room-message-delete:${user.id}`, { maxAttempts: 30, windowMs: 60 * 1000, failClosed: true })) {
    return NextResponse.json({ error: 'Too many requests. Please slow down.' }, { status: 429 })
  }

  // Must be on the work at all — the same capability that grants the
  // right to post a message grants the right to remove one's own.
  const access = await resolveWorkAccess(createWorkAccessDeps(supabase), workId, user.id, 'contribute')
  if (!access.granted) {
    return NextResponse.json({ error: access.reason }, { status: access.status })
  }

  const service = createServiceClient()
  const { data: row, error: loadError } = await service
    .from('work_room_messages')
    .select('id, work_id, author_user_id')
    .eq('id', messageId)
    .maybeSingle()

  if (loadError) return NextResponse.json({ error: 'Request could not be completed.' }, { status: 500 })

  // One identical response for all three not-yours classes — see the
  // file header. Never confirm the existence of a message the caller
  // can't delete.
  if (!row || row.work_id !== workId || row.author_user_id !== user.id) {
    return NextResponse.json({ error: 'Message not found.' }, { status: 404 })
  }

  // Re-state every guardrail as a WHERE filter: even if the row changed
  // between the load and here, this can only ever delete the caller's
  // own message, in this work.
  const { error: deleteError } = await service
    .from('work_room_messages')
    .delete()
    .eq('id', messageId)
    .eq('work_id', workId)
    .eq('author_user_id', user.id)

  if (deleteError) return NextResponse.json({ error: 'Request could not be completed.' }, { status: 500 })

  return NextResponse.json({ ok: true })
}
