import { partitionRoomTodos, type RoomTaskLike } from './room-todos'

function task(overrides: Partial<RoomTaskLike> & { id: string; ownerUserId: string }): RoomTaskLike {
  return {
    scope: 'room',
    status: 'open',
    title: 'Untitled',
    createdAt: '2026-11-01T00:00:00.000Z',
    ...overrides,
  }
}

describe('room-todos partitionRoomTodos (D-19, D-20, D-21)', () => {
  it('puts room tasks in one section and ONLY the viewer\'s own personal tasks in the other', () => {
    const tasks: RoomTaskLike[] = [
      task({ id: 'r1', scope: 'room', ownerUserId: 'u-owner' }),
      task({ id: 'p1', scope: 'personal', ownerUserId: 'u-viewer' }),
      task({ id: 'p2', scope: 'personal', ownerUserId: 'u-other-1' }),
      task({ id: 'p3', scope: 'personal', ownerUserId: 'u-other-2' }),
    ]

    const result = partitionRoomTodos(tasks, 'u-viewer')

    expect(result.room.map(t => t.id)).toEqual(['r1'])
    expect(result.personal.map(t => t.id)).toEqual(['p1'])
    // Another member's personal task appears in neither section.
    const allIds = [...result.room, ...result.personal].map(t => t.id)
    expect(allIds).not.toContain('p2')
    expect(allIds).not.toContain('p3')
  })

  it('counts the badge as open room tasks plus the viewer\'s own open personal tasks', () => {
    const tasks: RoomTaskLike[] = [
      task({ id: 'r1', scope: 'room', ownerUserId: 'u-owner', status: 'open' }),
      task({ id: 'r2', scope: 'room', ownerUserId: 'u-owner', status: 'completed' }),
      task({ id: 'p1', scope: 'personal', ownerUserId: 'u-viewer', status: 'open' }),
      task({ id: 'p2', scope: 'personal', ownerUserId: 'u-viewer', status: 'completed' }),
    ]

    const result = partitionRoomTodos(tasks, 'u-viewer')
    expect(result.badge).toBe(2)
  })

  it('does not move the badge for another member\'s open personal task (D-20 vs D-21)', () => {
    const tasks: RoomTaskLike[] = [
      task({ id: 'r1', scope: 'room', ownerUserId: 'u-owner', status: 'open' }),
      task({ id: 'p1', scope: 'personal', ownerUserId: 'u-stranger', status: 'open' }),
    ]

    const withStranger = partitionRoomTodos(tasks, 'u-viewer')
    const withoutStranger = partitionRoomTodos([tasks[0]], 'u-viewer')
    expect(withStranger.badge).toBe(withoutStranger.badge)
    expect(withStranger.badge).toBe(1)
  })

  it('computes the partition and the badge from the same function call', () => {
    const tasks: RoomTaskLike[] = [
      task({ id: 'r1', scope: 'room', ownerUserId: 'u-owner', status: 'open' }),
      task({ id: 'p1', scope: 'personal', ownerUserId: 'u-viewer', status: 'open' }),
    ]
    const result = partitionRoomTodos(tasks, 'u-viewer')
    expect(result.badge).toBe(result.room.filter(t => t.status === 'open').length
      + result.personal.filter(t => t.status === 'open').length)
  })

  it('returns a badge of 0 and two empty arrays, never undefined, for empty input', () => {
    const result = partitionRoomTodos([], 'u-viewer')
    expect(result.badge).toBe(0)
    expect(result.room).toEqual([])
    expect(result.personal).toEqual([])
  })
})
