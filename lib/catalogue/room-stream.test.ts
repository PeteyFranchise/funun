import {
  projectRoomStream,
  isAnchoredDiaryComment,
  resolveD9Accent,
  type RoomDiaryRowLike,
  type RoomMessageRowLike,
  type RoomTaskRowLike,
} from '@/lib/catalogue/room-stream'
import { DIARY_KIND_ACCENT, type DiaryEventContext } from '@/lib/catalogue/diary'

const EMPTY_CONTEXT: DiaryEventContext = { names: {}, versionNumerals: {} }

function diaryRow(overrides: Partial<RoomDiaryRowLike> = {}): RoomDiaryRowLike {
  return {
    id: 'evt-1',
    work_id: 'work-1',
    kind: 'version',
    actor_user_id: 'u-1',
    payload: { versionId: 'v-1', source: 'upload', label: null },
    created_at: '2026-12-01T10:00:00.000Z',
    ...overrides,
  }
}

function messageRow(overrides: Partial<RoomMessageRowLike> = {}): RoomMessageRowLike {
  return {
    id: 'msg-1',
    work_id: 'work-1',
    author_user_id: 'u-1',
    body: 'hey, listen to this',
    created_at: '2026-12-01T09:00:00.000Z',
    ...overrides,
  }
}

function taskRow(overrides: Partial<RoomTaskRowLike> = {}): RoomTaskRowLike {
  return {
    id: 'task-1',
    work_id: 'work-1',
    title: 'Get the split sheet signed',
    scope: 'room',
    owner_user_id: null,
    created_by: 'u-1',
    created_at: '2026-12-01T08:00:00.000Z',
    ...overrides,
  }
}

function project(input: {
  diaryRows?: RoomDiaryRowLike[]
  messageRows?: RoomMessageRowLike[]
  taskRows?: RoomTaskRowLike[]
  context?: DiaryEventContext
  viewerUserId?: string
}) {
  return projectRoomStream({
    diaryRows: input.diaryRows ?? [],
    messageRows: input.messageRows ?? [],
    taskRows: input.taskRows ?? [],
    context: input.context ?? EMPTY_CONTEXT,
    viewerUserId: input.viewerUserId ?? 'viewer-1',
  })
}

describe('lib/catalogue/room-stream — projectRoomStream', () => {
  it('unions a diary row and a message row, ordered newest created_at first', () => {
    const diary = diaryRow({ id: 'evt-1', created_at: '2026-12-01T10:00:00.000Z' })
    const message = messageRow({ id: 'msg-1', created_at: '2026-12-01T09:00:00.000Z' })
    const rows = project({ diaryRows: [diary], messageRows: [message] })

    expect(rows.map(r => r.id)).toEqual(['evt-1', 'msg-1'])
  })

  it('a newer message sorts ahead of an older diary row', () => {
    const diary = diaryRow({ id: 'evt-old', created_at: '2026-12-01T08:00:00.000Z' })
    const message = messageRow({ id: 'msg-new', created_at: '2026-12-01T12:00:00.000Z' })
    const rows = project({ diaryRows: [diary], messageRows: [message] })

    expect(rows.map(r => r.id)).toEqual(['msg-new', 'evt-old'])
  })

  describe('D-02 / D-33 — anchored comments never post', () => {
    it.each(['opened', 'resolved', 'reopened'])(
      'drops a comment-kind diary row for operation=%s',
      operation => {
        const row = diaryRow({
          kind: 'comment',
          payload: { blockId: 'b-1', blockType: 'verse', customLabel: null, operation },
        })
        const rows = project({ diaryRows: [row] })
        expect(rows).toHaveLength(0)
      }
    )

    it('isAnchoredDiaryComment is true only for the comment kind', () => {
      expect(isAnchoredDiaryComment('comment')).toBe(true)
      expect(isAnchoredDiaryComment('version')).toBe(false)
      expect(isAnchoredDiaryComment('roster')).toBe(false)
    })

    it('a non-comment diary row still projects normally', () => {
      const rows = project({ diaryRows: [diaryRow({ kind: 'version' })] })
      expect(rows).toHaveLength(1)
      expect(rows[0].kind).toBe('version')
    })
  })

  it('an unrecognised diary kind degrades to a neutral row instead of throwing', () => {
    const row = diaryRow({ kind: 'some_future_kind_v99', payload: { anything: true } })
    expect(() => project({ diaryRows: [row] })).not.toThrow()
    const rows = project({ diaryRows: [row] })
    expect(rows).toHaveLength(1)
    expect(rows[0].kind).toBe('some_future_kind_v99')
    expect(rows[0].consequence).toBeNull()
  })

  describe('D-20 — personal tasks never appear', () => {
    it('a room-scoped task emits exactly one announcement row', () => {
      const rows = project({ taskRows: [taskRow({ scope: 'room' })] })
      expect(rows).toHaveLength(1)
      expect(rows[0].source).toBe('task')
    })

    it('a personal task emits nothing for another viewer', () => {
      const rows = project({
        taskRows: [taskRow({ scope: 'personal', owner_user_id: 'owner-1' })],
        viewerUserId: 'someone-else',
      })
      expect(rows).toHaveLength(0)
    })

    it('a personal task emits nothing even for its own owner', () => {
      const rows = project({
        taskRows: [taskRow({ scope: 'personal', owner_user_id: 'owner-1' })],
        viewerUserId: 'owner-1',
      })
      expect(rows).toHaveLength(0)
    })
  })

  describe('D-05 — announce once, ordered by created_at, never updated_at', () => {
    it('a task whose status changed after creation still emits exactly one row', () => {
      const row = taskRow({ id: 'task-changed', created_at: '2026-12-01T08:00:00.000Z' })
      const rows = project({ taskRows: [row] })
      expect(rows).toHaveLength(1)
      expect(rows[0].date).toBe('2026-12-01T08:00:00.000Z')
    })

    it('a far-newer updated_at never moves a task row to the top of the stream', () => {
      const oldTask = {
        ...taskRow({ id: 'task-old', created_at: '2026-12-01T01:00:00.000Z' }),
        // Simulates a DB row that also carries updated_at — this module must
        // never read it for ordering.
        updated_at: '2026-12-05T23:59:59.000Z',
      }
      const newerMessage = messageRow({ id: 'msg-newer', created_at: '2026-12-02T00:00:00.000Z' })
      const rows = project({ taskRows: [oldTask], messageRows: [newerMessage] })
      expect(rows.map(r => r.id)).toEqual(['msg-newer', 'task-old'])
    })
  })

  it('a diary row carrying playbackUrl and playbackDurationSeconds passes them through unchanged', () => {
    const row = diaryRow({
      playbackUrl: 'https://signed.example/audio.mp3',
      playbackDurationSeconds: 182,
    })
    const rows = project({ diaryRows: [row] })
    expect(rows[0].playbackUrl).toBe('https://signed.example/audio.mp3')
    expect(rows[0].playbackDurationSeconds).toBe(182)
  })

  it('a diary row with no playback fields carries null through, not undefined-shaped crashes', () => {
    const rows = project({ diaryRows: [diaryRow()] })
    expect(rows[0].playbackUrl).toBeNull()
    expect(rows[0].playbackDurationSeconds).toBeNull()
  })
})

describe('lib/catalogue/room-stream — D-27 d9 semantic accent', () => {
  it('a version row maps to the doing accent', () => {
    expect(resolveD9Accent({ kind: 'version', source: 'diary', authorUserId: 'u-1' }, 'viewer-1')).toBe('d9ac')
  })

  it('a roster row maps to the people accent', () => {
    expect(resolveD9Accent({ kind: 'roster', source: 'diary', authorUserId: 'u-1' }, 'viewer-1')).toBe('d9ac2')
  })

  it('a sheet row maps to the people accent', () => {
    expect(resolveD9Accent({ kind: 'sheet', source: 'diary', authorUserId: 'u-1' }, 'viewer-1')).toBe('d9ac2')
  })

  it('every other kind maps to the muted token', () => {
    expect(resolveD9Accent({ kind: 'lyric_edit', source: 'diary', authorUserId: 'u-1' }, 'viewer-1')).toBe('d9mu')
    expect(resolveD9Accent({ kind: 'task', source: 'task', authorUserId: 'u-1' }, 'viewer-1')).toBe('d9mu')
  })

  it('a message authored by the viewer maps to the people accent', () => {
    expect(resolveD9Accent({ kind: 'message', source: 'message', authorUserId: 'viewer-1' }, 'viewer-1')).toBe(
      'd9ac2'
    )
  })

  it('a message authored by someone else does not map to the people accent', () => {
    expect(resolveD9Accent({ kind: 'message', source: 'message', authorUserId: 'someone-else' }, 'viewer-1')).toBe(
      'd9mu'
    )
  })

  it('the projection computes d9Accent per row without a second pass by the caller', () => {
    const rows = project({
      diaryRows: [diaryRow({ kind: 'version' })],
      messageRows: [messageRow({ author_user_id: 'viewer-1' })],
    })
    const versionRow = rows.find(r => r.source === 'diary')
    const messageRowResult = rows.find(r => r.source === 'message')
    expect(versionRow?.d9Accent).toBe('d9ac')
    expect(messageRowResult?.d9Accent).toBe('d9ac2')
  })

  it('DIARY_KIND_ACCENT.sheet is unchanged — the Diary tab keeps rendering its own map', () => {
    expect(DIARY_KIND_ACCENT.sheet).toBe('money')
  })
})
