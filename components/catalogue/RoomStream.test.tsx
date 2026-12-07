import { renderToStaticMarkup } from 'react-dom/server'
import { RoomStream, type RoomStreamDisplayRow } from './RoomStream'
import { projectRoomStream, type RoomDiaryRowLike, type RoomMessageRowLike } from '@/lib/catalogue/room-stream'
import type { DiaryEventContext } from '@/lib/catalogue/diary'

// No jsdom in this repo (testEnvironment: 'node') — asserted as static
// markup, same treatment as every other components/catalogue/*.test.tsx
// suite in this phase.
//
// MANUAL-ONLY BEHAVIOURS — not observable from static markup, and not
// covered by this suite. Per 42-RESEARCH.md, named here rather than
// implied as covered:
//   1. Pressing play on a voice note.
//   2. The active-player handover between two voice-note rows.
//   3. The arrival stagger animation on new rows.
//   4. The typing indicator.
//   5. Scroll position behaviour on new arrivals.
//   6. Whether the 521px thread column actually reads correctly at a
//      real viewport width.

const VIEWER_ID = 'viewer-1'
const OTHER_ID = 'other-1'

const context: DiaryEventContext = {
  names: { [VIEWER_ID]: 'You', [OTHER_ID]: 'Jonah Vale' },
  versionNumerals: { 'v1': 1 },
}

function projectedRows(overrides: {
  diaryRows?: RoomDiaryRowLike[]
  messageRows?: RoomMessageRowLike[]
} = {}): RoomStreamDisplayRow[] {
  return projectRoomStream({
    diaryRows: overrides.diaryRows ?? [],
    messageRows: overrides.messageRows ?? [],
    taskRows: [],
    context,
    viewerUserId: VIEWER_ID,
  })
}

describe('RoomStream', () => {
  it('renders a left bubble for someone else\'s message and a right-mirrored bubble for your own', () => {
    const rows = projectedRows({
      messageRows: [
        { id: 'm-other', work_id: 'w1', author_user_id: OTHER_ID, body: 'Played it twice, send it over?', created_at: '2026-12-06T09:12:00Z' },
        { id: 'm-own', work_id: 'w1', author_user_id: VIEWER_ID, body: 'Already in the Sound Vault.', created_at: '2026-12-06T09:14:00Z' },
      ],
    })
    const markup = renderToStaticMarkup(<RoomStream rows={rows} />)
    expect(markup).toContain('Played it twice, send it over?')
    expect(markup).toContain('Already in the Sound Vault.')
    // Someone else's bubble carries the "other" tail radius; your own
    // carries the mirrored one — D-28's one 4px tail corner, on opposite
    // corners.
    expect(markup).toContain('rounded-[22px_22px_22px_4px]')
    expect(markup).toContain('rounded-[22px_22px_4px_22px]')
  })

  it('renders a voice note with its duration and a bar count matching its peaks', () => {
    const peaks = [20, 40, 60, 80, 100, 30, 50]
    const rows: RoomStreamDisplayRow[] = projectedRows({
      diaryRows: [
        {
          id: 'd-version',
          work_id: 'w1',
          kind: 'version',
          actor_user_id: OTHER_ID,
          payload: { versionId: 'v1', source: 'hum', label: null },
          created_at: '2026-12-06T23:41:00Z',
          playbackUrl: 'https://example.test/take.mp3',
          playbackDurationSeconds: 14,
        },
      ],
    }).map(row => (row.kind === 'version' ? { ...row, peaks } : row))

    const markup = renderToStaticMarkup(<RoomStream rows={rows} />)
    expect(markup).toContain('0:14')
    // One <span> bar per peak, inside the waveform's aria-hidden group.
    const barMatches = markup.match(/min-w-\[2px\]/g) ?? []
    expect(barMatches).toHaveLength(peaks.length)
  })

  it('renders a system pill with the tabular-numerals helper class', () => {
    const rows = projectedRows({
      diaryRows: [
        {
          id: 'd-sheet',
          work_id: 'w1',
          kind: 'sheet',
          actor_user_id: OTHER_ID,
          payload: { name: 'Maya Reyes' },
          created_at: '2026-12-06T10:00:00Z',
        },
      ],
    })
    const markup = renderToStaticMarkup(<RoomStream rows={rows} />)
    expect(markup).toContain('tnum')
    expect(markup).toContain('rounded-full')
    expect(markup).toContain('Maya Reyes joined the split sheet')
  })

  it('never renders a row the projection excluded (D-02 / D-33, module tier)', () => {
    const rows = projectedRows({
      diaryRows: [
        {
          id: 'd-comment',
          work_id: 'w1',
          kind: 'comment',
          actor_user_id: OTHER_ID,
          payload: { commentId: 'c1', blockId: 'b1', blockType: 'verse', customLabel: null, operation: 'opened' },
          created_at: '2026-12-06T11:00:00Z',
        },
      ],
      messageRows: [
        { id: 'm-1', work_id: 'w1', author_user_id: OTHER_ID, body: 'Visible message', created_at: '2026-12-06T11:05:00Z' },
      ],
    })
    // The projection itself already dropped the comment row.
    expect(rows.some(row => row.kind === 'comment')).toBe(false)
    const markup = renderToStaticMarkup(<RoomStream rows={rows} />)
    expect(markup).toContain('Visible message')
    expect(markup).not.toContain('opened a comment')
  })

  it('also excludes a kind: "comment" row at the component tier, even if handed one directly (D-02 / D-33, second statement)', () => {
    // Bypasses projectRoomStream entirely — proves this component does
    // not rely SOLELY on the upstream filter.
    const smuggledCommentRow: RoomStreamDisplayRow = {
      id: 'smuggled',
      kind: 'comment',
      headline: 'Someone opened a comment on Verse 1',
      consequence: 'Creative discussion only.',
      date: '2026-12-06T12:00:00Z',
      accent: 'brandindigo',
      authorName: 'Jonah Vale',
      source: 'diary',
      d9Accent: 'd9mu',
    }
    const markup = renderToStaticMarkup(<RoomStream rows={[smuggledCommentRow]} />)
    expect(markup).not.toContain('Someone opened a comment on Verse 1')
  })

  it('renders the delete affordance for your own message and not for another person\'s', () => {
    const rows = projectedRows({
      messageRows: [
        { id: 'm-other', work_id: 'w1', author_user_id: OTHER_ID, body: 'Not mine', created_at: '2026-12-06T13:00:00Z' },
        { id: 'm-own', work_id: 'w1', author_user_id: VIEWER_ID, body: 'Mine to remove', created_at: '2026-12-06T13:01:00Z' },
      ],
    })
    const markup = renderToStaticMarkup(<RoomStream rows={rows} onDeleteMessage={() => {}} />)
    expect(markup.match(/Remove/g) ?? []).toHaveLength(1)
  })

  it('renders no delete affordance anywhere when no onDeleteMessage is supplied', () => {
    const rows = projectedRows({
      messageRows: [{ id: 'm-own', work_id: 'w1', author_user_id: VIEWER_ID, body: 'Mine', created_at: '2026-12-06T13:01:00Z' }],
    })
    const markup = renderToStaticMarkup(<RoomStream rows={rows} />)
    expect(markup).not.toContain('Remove')
  })
})
