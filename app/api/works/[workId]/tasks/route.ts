import { NextResponse } from 'next/server'
import { z } from 'zod'
import { createApiClient, createServiceClient } from '@/lib/supabase/server'
import { resolveWorkAccess, createWorkAccessDeps } from '@/lib/catalogue/access'
import { checkRateLimit } from '@/lib/security/rate-limit'

// ─── POST /api/works/[workId]/tasks — add a ToDo (D-18) ──────────────────
//
// Four gates in order, following `notes/route.ts:50-90`: session,
// `checkRateLimit`, `resolveWorkAccess` at the contribute tier, then a
// strict body. Writes go through `createServiceClient()` because migration
// 259 grants `authenticated` SELECT only — every guardrail below is the
// only check standing between a request and the row, so each one matters.
//
// THREE FIELDS THE CLIENT MAY NEVER SUPPLY, each with a reason worth
// keeping in this file rather than only in the plan that wrote it:
//
//   - the OWNER of a personal task. It is always `user.id`, never a value
//     read from the body. The strict schema below has no `ownerUserId`
//     field at all, so a body naming one is rejected outright by Zod
//     before this route ever has a chance to "correct" it — accepting an
//     owner from the client would let one person plant a private task in
//     someone else's list, which is worse than it sounds because that
//     list is exactly what D-20 promises only they can see.
//   - the RULE KEY. A system-raised item (`rule_key` set) is raised by
//     server logic elsewhere, never by this route — there is no
//     `ruleKey` field in the schema, so a body naming one is a 400. A
//     client-supplied rule key would let a member mint something the UI
//     presents as the platform's own judgement.
//   - the REQUIRED TIER. `lib/catalogue/access.ts:17-20` is a standing
//     rule: "no route may read a tier from a request body, a query
//     parameter or a header. The tier is a database fact, fetched here,
//     every time." There is no `requiredTier` field in the schema. A
//     member-added task of either scope needs only `contribute` to
//     complete — creating a ToDo is itself a contribute action, and scope
//     does not raise that bar — so `required_tier` is always written as
//     `'contribute'` here. A system item's tier is derived from its rule
//     key at the point something server-side raises it, which is not this
//     route.
//
// DO NOT TOUCH `lyric_blocks`, IN THIS ROUTE OR ANYWHERE IN THIS PLAN.
// `lyric_blocks.author_user_id` is documented in migration 135 as "the
// fact that MOVES SPLITS", set from the authenticated caller on every
// insert. The 43/44 re-derivation names this risk by name: "The ToDos tab
// and the stream make it newly easy to add 'something to the song' from a
// surface that has no business minting authorship." In a rights product
// that is a money bug, not a docs bug. A future "add a lyric from a task"
// feature request has to argue with this comment and with migration 259's
// own header before it can touch that table from here.
//
// THIS ROUTE EMITS NOTHING. A task's stream announcement is derived by
// `lib/catalogue/room-stream.ts` from the task row itself, keyed on
// `created_at` — there is no announcement row to write, which is what
// makes D-05 structural: a status change cannot re-announce because
// there was never a stored announcement to duplicate in the first place.
// The prohibition this replaces: no future announce-on-update path may be
// added to this table, because the NUDGE-CADENCE RULE fires its splits
// nudge once per new contributor per song, never per edit — a feed that
// re-announced a task whenever its status changed would re-nag exactly
// what that rule was built to silence, in the most visible place in the
// product.

type RouteCtx = { params: Promise<{ workId: string }> }

const TASK_TITLE_MAX_LENGTH = 200

const CreateTaskSchema = z
  .object({
    title: z.string().trim().min(1).max(TASK_TITLE_MAX_LENGTH),
    scope: z.enum(['room', 'personal']),
    dueAt: z.string().datetime().nullable().optional(),
  })
  .strict()

export async function POST(request: Request, { params }: RouteCtx) {
  const { workId } = await params

  const supabase = await createApiClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  if (await checkRateLimit(`work-room-task:${user.id}`, { maxAttempts: 60, windowMs: 15 * 60 * 1000, failClosed: true })) {
    return NextResponse.json({ error: 'Too many requests. Please slow down.' }, { status: 429 })
  }

  // Adding a ToDo is a CONTRIBUTE capability — either tier may write one.
  const access = await resolveWorkAccess(createWorkAccessDeps(supabase), workId, user.id, 'contribute')
  if (!access.granted) {
    return NextResponse.json({ error: access.reason }, { status: access.status })
  }

  const raw = await request.json().catch(() => null)
  const parsed = CreateTaskSchema.safeParse(raw)
  if (!parsed.success) {
    return NextResponse.json(
      { error: `A task title must be 1-${TASK_TITLE_MAX_LENGTH} characters, and scope must be room or personal.` },
      { status: 400 }
    )
  }

  const { title, scope, dueAt } = parsed.data

  const service = createServiceClient()
  const { data: inserted, error } = await service
    .from('work_room_tasks')
    .insert({
      work_id: workId,
      title,
      scope,
      // D-20's pairing, restated here rather than left to the table's
      // CHECK alone: a room task names no owner; a personal task's owner
      // is always the caller, never a body value.
      owner_user_id: scope === 'personal' ? user.id : null,
      // Member-added, never system-raised — see the header comment above.
      required_tier: 'contribute',
      rule_key: null,
      created_by: user.id,
      due_at: dueAt ?? null,
    })
    .select()
    .single()

  if (error || !inserted) {
    return NextResponse.json({ error: 'Could not add that task' }, { status: 500 })
  }

  return NextResponse.json({ data: inserted }, { status: 201 })
}
