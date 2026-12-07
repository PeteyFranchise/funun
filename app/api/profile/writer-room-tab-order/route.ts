import { NextResponse } from 'next/server'
import { createApiClient, createServiceClient } from '@/lib/supabase/server'
import {
  parseSavedRoomTabOrder,
  reconcileRoomTabOrder,
  ROOM_TAB_ORDER_VERSION,
} from '@/lib/catalogue/room-tab-order'

// PUT /api/profile/writer-room-tab-order — private presentation state only.
// The authenticated identity supplies the row to update; the body cannot
// name an account (the schema is `.strict()`, so an unrecognised `user_id`
// field fails validation rather than being honoured or silently dropped).
//
// Deliberately no per-work access check (the helper `app/api/works/
// [workId]/layout/route.ts` calls) — this preference is not scoped to a
// work. D-22's whole point is that the order is the same in every room, so
// there is no work to check access against.
//
// The write targets `public.user_profiles.writer_room_tab_order`, which
// carries no `authenticated` grant (migration 257). It is read and written
// only by server code after verifying the session, so the write goes
// through the service role once the session user id is known. Scoped by
// `id` equal to the session user, via UPDATE, never an upsert that could
// create a profile row.
//
// No GET: `42-17-PLAN.md`'s server page reads the column directly in its
// existing parallel pass, so a GET here would be dead weight.
export async function PUT(request: Request) {
  const supabase = await createApiClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const body = await request.json().catch(() => null)
  const parsed = parseSavedRoomTabOrder(body)
  if (!parsed) {
    return NextResponse.json({ error: 'Invalid tab order' }, { status: 400 })
  }

  const reconciled = reconcileRoomTabOrder(parsed)
  const toStore = { version: ROOM_TAB_ORDER_VERSION, order: reconciled }

  const service = createServiceClient()
  const { data, error } = await service
    .from('user_profiles')
    .update({ writer_room_tab_order: toStore })
    .eq('id', user.id)
    .select('writer_room_tab_order')
    .single()

  if (error || !data) {
    return NextResponse.json({ error: 'Could not save the tab order' }, { status: 500 })
  }

  return NextResponse.json({ data: data.writer_room_tab_order })
}
