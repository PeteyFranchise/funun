import { NextResponse } from 'next/server'
import { z } from 'zod'
import { createApiClient, createServiceClient } from '@/lib/supabase/server'
import { resolveWorkAccess, createWorkAccessDeps } from '@/lib/catalogue/access'
import { canAdminister, type WorkTier } from '@/lib/catalogue/membership'
import { checkRateLimit } from '@/lib/security/rate-limit'

// ─── PATCH / DELETE /api/works/[workId]/tasks/[taskId] ────────────────────
//
// The numbered guardrail list, following `notes/[eventId]/route.ts:21-28`.
// The service role bypasses RLS, so EVERY one of these is load-bearing —
// none of them is a courtesy check:
//   1. authenticated                                (401 otherwise)
//   2. a member of THIS work                        (resolveWorkAccess 'contribute')
//   3. the row's stored required_tier is met by the  (fetched from the DB,
//      CALLER'S ACTUAL TIER, fetched fresh             never the request)
//   4. for a personal task, the owner is the caller  (404, not 403 -- see below)
//   5. the row belongs to THIS work                  (path can't reach across works)
//   6. every mutation restates 2-5 as a WHERE filter, not just a pre-check
//
// THE TIER CHECK IS THE SUBSTANCE OF THIS FILE. `required_tier` is read off
// the stored row (set once, at creation, by the POST route) and compared
// against the caller's ACTUAL tier, fetched from the database through
// `resolveWorkAccess` on every single request -- never a tier the request
// body supplies. `WorkTier` is `contribute` or `administer`
// (`lib/catalogue/membership.ts:27`); `canAdminister` (`:42`) is the only
// predicate this file needs, because `resolveWorkAccess` itself has
// already proven the caller can at least contribute by the time either
// handler reaches the tier comparison below.
//
// D-20'S PROMISE LIVES IN THE OWNER FILTER, RESTATED AS A WHERE CLAUSE ON
// EVERY WRITE -- not just checked once and trusted. A personal task that
// is not yours and a task that does not exist return the SAME 404 payload
// (`notes/[eventId]/route.ts:60-63`'s precedent): never confirm the
// existence of a task the caller cannot see.
//
// THE IMMUTABLE-FIELD SCHEMA below permits only `status`, `title` and
// `dueAt`. Scope, owner, rule key and required tier are set at creation
// and are never client-editable -- a PATCH naming one of them is a 400.
// The row's own scope and owner are what D-20's promise rests on: a
// client able to flip `scope` from `personal` to `room` would publish
// somebody's private reminder to every member of the room.
//
// `updated_at` is set on every write here -- migration 259 carries no
// trigger for it, so this route owns it.
//
// Same prohibitions as the POST route: no write ever touches
// `lyric_blocks` (migration 135's author_user_id is the fact that moves
// splits), and nothing here emits a stream announcement -- the stream
// derives a task's row from `created_at` alone (`room-stream.ts`), so a
// status change here can never re-announce.

type RouteCtx = { params: Promise<{ workId: string; taskId: string }> }

type StoredTask = {
  id: string
  work_id: string
  scope: 'room' | 'personal'
  owner_user_id: string | null
  required_tier: WorkTier
}

const TASK_TITLE_MAX_LENGTH = 200
const TASK_NOT_FOUND = { error: 'Task not found.' } as const

const PatchTaskSchema = z
  .object({
    status: z.enum(['open', 'completed']).optional(),
    title: z.string().trim().min(1).max(TASK_TITLE_MAX_LENGTH).optional(),
    dueAt: z.string().datetime().nullable().optional(),
  })
  .strict()

async function loadTask(
  service: ReturnType<typeof createServiceClient>,
  workId: string,
  taskId: string
): Promise<StoredTask | null> {
  const { data } = await service
    .from('work_room_tasks')
    .select('id, work_id, scope, owner_user_id, required_tier')
    .eq('id', taskId)
    .maybeSingle()

  if (!data || data.work_id !== workId) return null
  return data as StoredTask
}

/** A caller may act on `task` when either it's a room task (any member who
 * passed `resolveWorkAccess` may act, subject to the tier check below) or
 * it's a personal task they themselves own. Any other personal task is
 * indistinguishable, from this function's answer, from a task that does
 * not exist -- the 404-over-403 rule for every not-yours class. */
function isVisibleToCaller(task: StoredTask, userId: string): boolean {
  return task.scope === 'room' || task.owner_user_id === userId
}

/** The tier check: the caller's ACTUAL tier (fetched from the database by
 * `resolveWorkAccess`, never from the request) must meet the task's
 * STORED required tier. `resolveWorkAccess` already proved `contribute` to
 * reach this point, so the only interesting case is a task that requires
 * `administer`. */
function meetsRequiredTier(task: StoredTask, tier: WorkTier): boolean {
  return task.required_tier !== 'administer' || canAdminister(tier)
}

export async function PATCH(request: Request, { params }: RouteCtx) {
  const { workId, taskId } = await params

  const supabase = await createApiClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  if (await checkRateLimit(`work-room-task-patch:${user.id}`, { maxAttempts: 120, windowMs: 15 * 60 * 1000, failClosed: true })) {
    return NextResponse.json({ error: 'Too many requests. Please slow down.' }, { status: 429 })
  }

  const access = await resolveWorkAccess(createWorkAccessDeps(supabase), workId, user.id, 'contribute')
  if (!access.granted) {
    return NextResponse.json({ error: access.reason }, { status: access.status })
  }

  const raw = await request.json().catch(() => null)
  const parsed = PatchTaskSchema.safeParse(raw)
  if (!parsed.success) {
    return NextResponse.json({ error: 'Only status, title and due date can be changed.' }, { status: 400 })
  }

  const service = createServiceClient()
  const task = await loadTask(service, workId, taskId)
  if (!task || !isVisibleToCaller(task, user.id)) {
    return NextResponse.json(TASK_NOT_FOUND, { status: 404 })
  }

  if (!meetsRequiredTier(task, access.tier)) {
    return NextResponse.json({ error: 'This action requires the administer tier.' }, { status: 403 })
  }

  const { status, title, dueAt } = parsed.data
  const update: Record<string, unknown> = { updated_at: new Date().toISOString() }
  if (status !== undefined) {
    update.status = status
    update.completed_at = status === 'completed' ? new Date().toISOString() : null
  }
  if (title !== undefined) update.title = title
  if (dueAt !== undefined) update.due_at = dueAt

  // Every guardrail already proven above is restated here as a WHERE
  // filter, so a race between the load and this write can only ever
  // narrow what gets touched, never widen it.
  let query = service.from('work_room_tasks').update(update).eq('id', taskId).eq('work_id', workId)
  if (task.scope === 'personal') query = query.eq('owner_user_id', user.id)

  const { data: updated, error } = await query.select().maybeSingle()
  if (error || !updated) {
    return NextResponse.json({ error: 'Request could not be completed.' }, { status: 500 })
  }

  return NextResponse.json({ data: updated })
}

export async function DELETE(_request: Request, { params }: RouteCtx) {
  const { workId, taskId } = await params

  const supabase = await createApiClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  if (await checkRateLimit(`work-room-task-delete:${user.id}`, { maxAttempts: 120, windowMs: 15 * 60 * 1000, failClosed: true })) {
    return NextResponse.json({ error: 'Too many requests. Please slow down.' }, { status: 429 })
  }

  const access = await resolveWorkAccess(createWorkAccessDeps(supabase), workId, user.id, 'contribute')
  if (!access.granted) {
    return NextResponse.json({ error: access.reason }, { status: access.status })
  }

  const service = createServiceClient()
  const task = await loadTask(service, workId, taskId)
  if (!task || !isVisibleToCaller(task, user.id)) {
    return NextResponse.json(TASK_NOT_FOUND, { status: 404 })
  }

  if (!meetsRequiredTier(task, access.tier)) {
    return NextResponse.json({ error: 'This action requires the administer tier.' }, { status: 403 })
  }

  let query = service.from('work_room_tasks').delete().eq('id', taskId).eq('work_id', workId)
  if (task.scope === 'personal') query = query.eq('owner_user_id', user.id)

  const { error } = await query
  if (error) return NextResponse.json({ error: 'Request could not be completed.' }, { status: 500 })

  return NextResponse.json({ ok: true })
}
