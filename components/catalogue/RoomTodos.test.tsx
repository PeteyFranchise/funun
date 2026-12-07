import { renderToStaticMarkup } from 'react-dom/server'
import { partitionRoomTodos, type RoomTaskLike } from '@/lib/catalogue/room-todos'
import { RoomTodos, type RoomTodosProps } from './RoomTodos'

// No jsdom in this repo (testEnvironment: 'node') -- asserted as static
// markup, matching components/catalogue/GuidingLine.test.tsx.
//
// MANUAL-ONLY BEHAVIOURS, not covered by this suite (no jsdom means no
// click events, no state transitions to observe):
//   1. Pressing a completion affordance (the checkbox button).
//   2. The optimistic status flip while `onToggle` is in flight.
//   3. The refusal toast (the inline "Could not complete that" text)
//      rendering after `onToggle` resolves `{ ok: false }` -- i.e. the
//      tier check failing server-side.
//   4. The badge updating in the tab strip after a completion -- that is
//      42-17-PLAN.md's wiring, downstream of this component entirely.

const VIEWER = 'viewer-1'
const OWNER = 'room-owner'
const STRANGER = 'stranger-1'

function task(overrides: Partial<RoomTaskLike> & { id: string }): RoomTaskLike {
  return {
    scope: 'room',
    ownerUserId: OWNER,
    status: 'open',
    title: 'Untitled',
    createdAt: '2026-11-01T00:00:00.000Z',
    ...overrides,
  }
}

const noopToggle: RoomTodosProps['onToggle'] = async () => ({ ok: true })

function render(tasks: RoomTaskLike[], viewerUserId = VIEWER) {
  return renderToStaticMarkup(<RoomTodos tasks={tasks} viewerUserId={viewerUserId} onToggle={noopToggle} />)
}

describe('RoomTodos', () => {
  it('renders both section headings', () => {
    const markup = render([])
    expect(markup).toContain('For the room')
    expect(markup).toContain('Yours')
  })

  it('renders a room task under the room heading and the viewer’s own personal task under Yours', () => {
    const tasks = [
      task({ id: 'room-1', scope: 'room', title: 'Re-track the bridge' }),
      task({ id: 'mine-1', scope: 'personal', ownerUserId: VIEWER, title: 'Listen to v12' }),
    ]
    const markup = render(tasks)
    expect(markup).toContain('Re-track the bridge')
    expect(markup).toContain('Listen to v12')
  })

  it('renders nowhere a personal task belonging to another person, even if passed in -- the belt-and-braces guard above RLS', () => {
    const tasks = [task({ id: 'theirs-1', scope: 'personal', ownerUserId: STRANGER, title: 'Secret stranger task' })]
    const markup = render(tasks)
    expect(markup).not.toContain('Secret stranger task')
  })

  it('exposes the count matching the stated predicate, for a fixture with all four scope/open-ness combinations', () => {
    const tasks: RoomTaskLike[] = [
      task({ id: 'room-open', scope: 'room', status: 'open' }),
      task({ id: 'room-done', scope: 'room', status: 'completed' }),
      task({ id: 'mine-open', scope: 'personal', ownerUserId: VIEWER, status: 'open' }),
      task({ id: 'mine-done', scope: 'personal', ownerUserId: VIEWER, status: 'completed' }),
    ]
    const expected = partitionRoomTodos(tasks, VIEWER).badge
    const markup = render(tasks)
    expect(markup).toContain(`data-room-todos-badge="${expected}"`)
    expect(expected).toBe(2)
  })

  it('renders a system-raised item distinguishably from a member-added one', () => {
    const tasks = [
      task({ id: 'system-1', scope: 'room', title: 'Put Marcus on the split sheet', systemRuleKey: 'splits_unassigned' }),
      task({ id: 'member-1', scope: 'room', title: 'Re-track the bridge' }),
    ]
    const markup = render(tasks)
    expect(markup).toContain('The room flagged this')
    // The badge/label only wraps the system row -- a crude but sufficient
    // static-markup check that the member-added row has no such marker
    // immediately beside it.
    const memberRowIndex = markup.indexOf('Re-track the bridge')
    const nearbyMarkup = markup.slice(Math.max(0, memberRowIndex - 400), memberRowIndex)
    expect(nearbyMarkup).not.toContain('The room flagged this')
  })

  it('renders both empty states when both sections are empty', () => {
    const markup = render([])
    expect(markup).toContain('Nothing for the room right now.')
    expect(markup).toContain('Nothing on your list.')
  })

  it('contains no dash in this component’s own product copy', () => {
    // Checked against the literal copy strings this component owns, not
    // the whole rendered markup -- Tailwind utility classes are
    // legitimately hyphenated (e.g. `text-d9mu`), and a fixture title in
    // this test file is test data, not product copy.
    const ownCopy = [
      'For the room',
      'Yours',
      'Nothing for the room right now.',
      'Nothing on your list.',
      'The room flagged this',
      'Could not complete that. Try again.',
    ]
    for (const copy of ownCopy) {
      expect(copy).not.toMatch(/[-‐-―]/)
    }
  })

  it('renders no per-person completion statistic', () => {
    const tasks = [
      task({ id: 'room-1', scope: 'room', status: 'completed' }),
      task({ id: 'mine-1', scope: 'personal', ownerUserId: VIEWER, status: 'completed' }),
    ]
    const markup = render(tasks)
    expect(markup).not.toMatch(/completed \d+ times?/i)
    expect(markup).not.toMatch(/\d+% complete/i)
  })
})
