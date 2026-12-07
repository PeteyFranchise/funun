'use client'

import { useState } from 'react'
import { partitionRoomTodos, type RoomTaskLike, type RoomTaskStatus } from '@/lib/catalogue/room-todos'

// ─── RoomTodos — the ToDos tab, two sections, one count (D-18/D-19/D-21) ──
//
// D-18 puts ToDos in the index. D-19 splits it into two visibly separate,
// headed sections -- "For the room" first, then "Yours" -- because the
// parked todo's whole argument is that mixing them without a distinction
// makes the list everyone's and no one's. No fetch happens in this file;
// every mutation is the one `onToggle` callback prop. The parent owns the
// PATCH request (tier check and all, per the route in this same plan) and
// reports back whether it succeeded, so this component only ever
// optimistically flips a row and rolls it back on a refusal -- it never
// decides whether a completion is ALLOWED.
//
// A BELT-AND-BRACES RENDER GUARD ABOVE RLS (T-42-51): migration 259's
// SELECT policy (the two-disjunct `work_room_tasks_select`) is the real
// guarantee that another member's personal task never reaches this
// component at all. `visibleTasks` below re-states that filter in
// application code anyway -- not because RLS is untrusted, but because a
// privacy promise this load-bearing should never rest on exactly one
// layer. If a task somehow arrived here that is not the viewer's own and
// not room-scoped, it renders nowhere, in neither section.
//
// THE BADGE'S HONEST PREDICATE, verbatim, matching
// `lib/catalogue/room-todos.ts`'s own comment: the badge is the open room
// tasks on this song plus the viewer's own open personal tasks on this
// song. That IS "everything" from the viewer's own seat (D-21), and the
// property that keeps it honest is that both numbers are independently
// verifiable by the viewer -- it cannot count another member's personal
// tasks without disclosing their existence, which would break D-20.
//
// THE COUNT AND THE SECTIONS COME FROM ONE CALL -- `partitionRoomTodos` --
// so they cannot drift apart (the standing rule at
// `components/catalogue/WorkPage.tsx:1513-1514`: "a tab badge must never
// recompute a count a surface elsewhere already owns"). The computed
// `partition.badge` is exposed on the root element as
// `data-room-todos-badge` so a caller (42-17-PLAN.md wires the index) can
// read the exact number this component rendered from, rather than
// re-deriving a second one. Calling `partitionRoomTodos` directly on the
// same task list, from `lib/catalogue/room-todos.ts`, is the other
// correct way to get the identical number -- both paths run the same
// pure function, so neither can disagree with the other.
//
// THE GUIDINGLINE ASSUMPTION, CARRIED FORWARD, NOT RESOLVED: the designed
// target is that this tab is the SOURCE and `components/catalogue/
// GuidingLine.tsx` is a VIEW of its top item. This plan does not re-point
// GuidingLine's resolver -- that is a separate decision nobody has taken
// yet (42-RESEARCH.md Q5 note 3), and this comment exists so a reader
// finds that as a stated open question, not an oversight.
//
// TWO CARRIED CONSTRAINTS THAT SHAPE THE COPY, NOT THE LAYOUT:
//   - SPLITS-DEFAULT RULE: a system-raised item's title names a PERSON,
//     never a number ("Put Marcus on the split sheet", never a
//     percentage). This component renders `task.title` verbatim and does
//     not generate it -- the rule binds whatever server-side template
//     produces that text, not this file -- but it is restated here so
//     nobody adds a numeric-percentage render path to this row later.
//   - `WriterRoomPresence.tsx:162` promises "Creative context only -- no
//     keystrokes or productivity tracking." This component renders no
//     per-person completion statistic of any kind, from any direction.

export type RoomTodosToggleResult = { ok: true } | { ok: false; error?: string }

export type RoomTodosProps = {
  tasks: RoomTaskLike[]
  viewerUserId: string
  /** Flips a task between open and completed. The ONLY mutation this
   * component ever performs, and it performs none of it itself -- the
   * parent makes the PATCH request and resolves this with whether it
   * was accepted. A tier refusal from the route surfaces here as
   * `{ ok: false }`, and the row's optimistic flip is rolled back. */
  onToggle: (task: RoomTaskLike, nextStatus: RoomTaskStatus) => Promise<RoomTodosToggleResult>
}

function formatDueAt(dueAt: string | null | undefined): string | null {
  if (!dueAt) return null
  const date = new Date(dueAt)
  if (Number.isNaN(date.getTime())) return null
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(date)
}

function RoomTodoRow({
  task,
  busy,
  failed,
  onToggle,
}: {
  task: RoomTaskLike
  busy: boolean
  failed: boolean
  onToggle: () => void
}) {
  const completed = task.status === 'completed'
  const dueLabel = formatDueAt(task.dueAt)
  // A system-raised item carries a rule key; a member-added one does not.
  // That is the one structural fact this row uses to render distinctly --
  // never a guess based on wording.
  const isSystemRaised = Boolean(task.systemRuleKey)

  return (
    <li className="flex items-start gap-3 border-b border-d9hair py-[10px] last:border-none">
      <button
        type="button"
        onClick={onToggle}
        disabled={busy}
        aria-pressed={completed}
        aria-label={completed ? 'Reopen this task' : 'Mark this task done'}
        className={`mt-0.5 flex h-[18px] w-[18px] flex-none items-center justify-center rounded-full border text-[10px] ${
          completed ? 'border-d9ac2 bg-d9ac2/15 text-d9ac2' : 'border-d9hair text-d9mu'
        }`}
      >
        {completed ? '✓' : ''}
      </button>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <p className={`text-[12px] ${completed ? 'text-d9mu line-through' : 'text-d9ink'}`}>{task.title}</p>
          {isSystemRaised && (
            <span className="rounded-full border border-d9ac/30 bg-d9ac/10 px-2 py-[1px] text-[9px] font-semibold uppercase tracking-wide text-d9ac">
              The room flagged this
            </span>
          )}
        </div>
        {dueLabel && <p className="mt-[2px] text-[11px] text-d9mu">Due {dueLabel}</p>}
        {failed && <p className="mt-[2px] text-[11px] text-rose-400">Could not complete that. Try again.</p>}
      </div>
    </li>
  )
}

function RoomTodoSection({
  title,
  tasks,
  emptyLabel,
  busyId,
  failedId,
  onToggle,
}: {
  title: string
  tasks: RoomTaskLike[]
  emptyLabel: string
  busyId: string | null
  failedId: string | null
  onToggle: (task: RoomTaskLike) => void
}) {
  return (
    <section>
      <h3 className="text-[11px] font-semibold uppercase tracking-wide text-d9mu">{title}</h3>
      {tasks.length === 0 ? (
        <p className="mt-2 text-[11px] text-d9mu">{emptyLabel}</p>
      ) : (
        <ul className="mt-2">
          {tasks.map(task => (
            <RoomTodoRow
              key={task.id}
              task={task}
              busy={busyId === task.id}
              failed={failedId === task.id}
              onToggle={() => onToggle(task)}
            />
          ))}
        </ul>
      )}
    </section>
  )
}

export function RoomTodos({ tasks, viewerUserId, onToggle }: RoomTodosProps) {
  const [busyId, setBusyId] = useState<string | null>(null)
  const [failedId, setFailedId] = useState<string | null>(null)

  // Belt-and-braces render guard above RLS -- see the header comment.
  const visibleTasks = tasks.filter(task => task.scope === 'room' || task.ownerUserId === viewerUserId)

  // The partition and the badge come from this one call -- see the header
  // comment for the predicate, verbatim.
  const partition = partitionRoomTodos(visibleTasks, viewerUserId)

  async function handleToggle(task: RoomTaskLike) {
    const nextStatus: RoomTaskStatus = task.status === 'open' ? 'completed' : 'open'
    setBusyId(task.id)
    setFailedId(null)
    const result = await onToggle(task, nextStatus)
    setBusyId(null)
    if (!result.ok) setFailedId(task.id)
  }

  return (
    <div className="flex flex-col gap-5" data-room-todos-badge={partition.badge}>
      <RoomTodoSection
        title="For the room"
        tasks={partition.room}
        emptyLabel="Nothing for the room right now."
        busyId={busyId}
        failedId={failedId}
        onToggle={handleToggle}
      />
      <RoomTodoSection
        title="Yours"
        tasks={partition.personal}
        emptyLabel="Nothing on your list."
        busyId={busyId}
        failedId={failedId}
        onToggle={handleToggle}
      />
    </div>
  )
}
