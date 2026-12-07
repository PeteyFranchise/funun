// ─── Room ToDos — the two-section partition and the badge predicate ───────
//
// D-21 says the badge "counts everything, room and personal." D-20 says "a
// personal task never posts to the stream" and personal tasks are private
// to their owner. Those two are reconcilable exactly once, and the honest
// predicate — written here verbatim, and locked by the stranger's-task test
// in `room-todos.test.ts` — is:
//
//   badge = (open room tasks on this song) + (the viewer's own open personal tasks on this song)
//
// That IS "everything" from the viewer's own seat, and the property that
// keeps it honest is that both numbers are independently verifiable by the
// viewer. It cannot count another member's personal tasks without
// disclosing their existence (label-integrity-funun; see also T-42-07).
//
// `song_passport_tasks` (migration 151:308-309) carries a discipline this
// module inherits: task status is operational only and must not drive
// readiness. Readiness changes only when the underlying fact, evidence, or
// approval reaches its qualifying state. Completing a ToDo here never
// changes anything about the song's rights.
//
// The partition and the badge come from one function call
// (`partitionRoomTodos`) so the badge cannot drift from the sections it
// summarizes — the standing rule at `components/catalogue/WorkPage.tsx:1513-1514`:
// "a tab badge must never recompute a count a surface elsewhere already owns."
// The ToDos tab owns the count; the badge reads it.

export type RoomTaskScope = 'room' | 'personal'
export type RoomTaskStatus = 'open' | 'completed'

/** Minimal structural shape, loose about anything else — same discipline
 * `DiaryEventRowLike` keeps (`lib/catalogue/diary.ts:66`). */
export type RoomTaskLike = {
  id: string
  scope: RoomTaskScope
  ownerUserId: string
  status: RoomTaskStatus
  title: string
  dueAt?: string | null
  /** Present for a system-generated task (e.g. a folded-in parked todo); absent for one a person created directly. */
  systemRuleKey?: string | null
  createdAt: string
}

export type RoomTodosPartition<T> = {
  /** Every room-scoped task, regardless of who created it. */
  room: T[]
  /** Only the viewer's own personal-scoped tasks. Another member's personal
   * task is excluded here, and from `room`, entirely. */
  personal: T[]
  /** Open room tasks plus the viewer's own open personal tasks. Nothing else. */
  badge: number
}

function isOpen<T extends RoomTaskLike>(task: T): boolean {
  return task.status === 'open'
}

/**
 * Splits tasks into the room section and the viewer's own personal section,
 * and computes the badge from those same two sections so it cannot drift
 * from what the tab renders.
 */
export function partitionRoomTodos<T extends RoomTaskLike>(
  tasks: T[],
  viewerUserId: string
): RoomTodosPartition<T> {
  const room = tasks.filter(task => task.scope === 'room')
  const personal = tasks.filter(task => task.scope === 'personal' && task.ownerUserId === viewerUserId)
  const badge = room.filter(isOpen).length + personal.filter(isOpen).length
  return { room, personal, badge }
}
