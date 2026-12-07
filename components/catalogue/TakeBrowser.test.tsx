import { renderToStaticMarkup } from 'react-dom/server'
import type { VersionCardData } from './WorkPage'
import { TakeBrowser, type TakeBrowserRow } from './TakeBrowser'

// No jsdom in this repo (testEnvironment: 'node') — asserted as static
// markup only, same treatment as ComposerCard.test.tsx and
// DiaryFeed.test.tsx. The following behaviours are MANUAL-ONLY and are not,
// and cannot be, observed from static markup:
//   1. Expanding a compact row into the full player.
//   2. The active-player handover between the working block and a list row.
//   3. Pressing the star and seeing it change for another member.
//   4. Typing in the search field and watching the list narrow.
//   5. Revoking a live link.
//   6. Collapsing/expanding a day group.

const noop = () => {}
const asyncOk = async () => ({ ok: true })
const asyncVoid = async () => {}

function row(overrides: Partial<TakeBrowserRow> & { id: string; display: string; createdAt: string }): TakeBrowserRow {
  return {
    description: 'take',
    isAiTagged: false,
    playbackUrl: null,
    durationSeconds: 90,
    ...overrides,
  }
}

function baseProps(rows: TakeBrowserRow[], workingVersionId: string | null = null) {
  return {
    workId: 'work-1',
    rows,
    workingVersionId,
    onActivity: noop,
    commentRefreshes: {},
    onCommentChanged: noop,
    onCompare: noop,
    onRecordOver: noop,
    onPullLyrics: noop,
    onTakeManaged: asyncVoid,
    onTakeRenamed: asyncOk,
    onWorkingTake: asyncOk,
    onKeeperToggle: asyncOk,
    draftOwnerId: 'viewer-1',
  }
}

describe('TakeBrowser', () => {
  it('renders the specified empty-state copy when there are no takes', () => {
    const markup = renderToStaticMarkup(<TakeBrowser {...baseProps([])} />)
    expect(markup).toContain('Nothing to listen back to yet.')
  })

  it('renders the working take in its own block, expanded, with its numeral absent from the list region', () => {
    const rows: TakeBrowserRow[] = [
      row({
        id: 'v-working',
        display: 'v5',
        description: 'Full take',
        createdAt: '2026-12-05T10:00:00Z',
        isWorking: true,
        source: 'recording',
        playbackUrl: 'https://cdn.local/working.mp3',
        isKeeper: true,
      }),
      row({ id: 'v-a', display: 'v4', description: 'Rough', createdAt: '2026-12-05T09:00:00Z', source: 'upload', label: 'Rough mix', isKeeper: true }),
      row({ id: 'v-b', display: 'v3', description: 'Hum idea', createdAt: '2026-12-04T09:00:00Z', source: 'hum', playbackUrl: 'https://cdn.local/b.mp3' }),
    ]
    const markup = renderToStaticMarkup(<TakeBrowser {...baseProps(rows, 'v-working')} />)

    // The working block mounts the full player for v5 (TimedTrackPlayer
    // renders `{display} {description}`).
    expect(markup).toContain('v5 Full take')
    expect(markup).toContain('Working take')

    // v5's numeral never appears as a compact-row's bold tag -- the only
    // place a numeral can render in the list region.
    expect(markup).not.toContain('text-d9ink">v5</b>')

    // v4 and v3 DO render as compact rows in the list region.
    expect(markup).toContain('text-d9ink">v4</b>')
    expect(markup).toContain('text-d9ink">v3</b>')
  })

  it('renders the Recent and Starred controls, three source chips, and the search input', () => {
    const rows: TakeBrowserRow[] = [
      row({ id: 'v-a', display: 'v1', createdAt: '2026-12-05T09:00:00Z', source: 'upload' }),
    ]
    const markup = renderToStaticMarkup(<TakeBrowser {...baseProps(rows)} />)
    expect(markup).toContain('>Recent<')
    expect(markup).toContain('>Starred<')
    expect(markup).toContain('>Hum<')
    expect(markup).toContain('>Upload<')
    expect(markup).toContain('>Recording<')
    expect(markup).toContain('aria-label="Search takes by label"')
  })

  it('groups takes by day for a two-day fixture', () => {
    const rows: TakeBrowserRow[] = [
      row({ id: 'v-a', display: 'v2', createdAt: '2026-12-05T09:00:00Z', source: 'upload' }),
      row({ id: 'v-b', display: 'v1', createdAt: '2026-12-04T09:00:00Z', source: 'hum' }),
    ]
    const markup = renderToStaticMarkup(<TakeBrowser {...baseProps(rows)} />)
    expect(markup).toContain('December 5, 2026')
    expect(markup).toContain('December 4, 2026')
  })

  it('renders a compact row collapsed and the working row expanded', () => {
    const rows: TakeBrowserRow[] = [
      row({ id: 'v-working', display: 'v2', description: 'Full take', createdAt: '2026-12-05T10:00:00Z', isWorking: true, playbackUrl: 'https://cdn.local/w.mp3' }),
      row({ id: 'v-a', display: 'v1', createdAt: '2026-12-05T09:00:00Z', source: 'upload' }),
    ]
    const markup = renderToStaticMarkup(<TakeBrowser {...baseProps(rows, 'v-working')} />)
    // The working block is expanded (full player markup).
    expect(markup).toContain('v2 Full take')
    // The list row is collapsed -- its compact bold tag renders, and the
    // "unavailable" fallback / full player markup for it does not.
    expect(markup).toContain('text-d9ink">v1</b>')
    expect(markup).not.toContain('v1 take')
  })

  it('renders the star on every row with an accessible label stating it is shared', () => {
    const rows: TakeBrowserRow[] = [
      row({ id: 'v-working', display: 'v2', description: 'Full take', createdAt: '2026-12-05T10:00:00Z', isWorking: true, playbackUrl: 'https://cdn.local/w.mp3', isKeeper: true }),
      row({ id: 'v-a', display: 'v1', createdAt: '2026-12-05T09:00:00Z', source: 'upload', isKeeper: false }),
    ]
    const markup = renderToStaticMarkup(<TakeBrowser {...baseProps(rows, 'v-working')} />)
    expect(markup).toContain('v2 is starred for the room. Everyone here sees this.')
    expect(markup).toContain('Star v1 for the room, a shared do not lose this that everyone here will see.')
  })

  it('renders the live links section collapsed by default', () => {
    const rows: TakeBrowserRow[] = [row({ id: 'v-a', display: 'v1', createdAt: '2026-12-05T09:00:00Z' })]
    const markup = renderToStaticMarkup(
      <TakeBrowser
        {...baseProps(rows)}
        liveLinks={[{ id: 'link-1', url: 'https://funun.studio/s/abc123', expiresAt: '2026-12-10T00:00:00Z' }]}
      />
    )
    expect(markup).toContain('<details')
    expect(markup).toContain('Live links (1)')
    expect(markup).not.toContain('open=""')
  })

  it('labels the archived region and keeps it separate from Recent/Starred', () => {
    const rows: TakeBrowserRow[] = [
      row({ id: 'v-a', display: 'v2', createdAt: '2026-12-05T09:00:00Z' }),
      row({ id: 'v-old', display: 'v1', description: 'old take', createdAt: '2026-12-01T09:00:00Z', archivedAt: '2026-12-02T00:00:00Z' }),
    ]
    const markup = renderToStaticMarkup(<TakeBrowser {...baseProps(rows)} />)
    expect(markup).toContain('Archived takes (1)')
    // The archived take's numeral never renders inside a day-group compact
    // row -- it is excluded from Recent/Starred entirely.
    expect(markup).not.toContain('text-d9ink">v1</b>')
  })

  // 42-17: `unresolvedAudioByVersion` was accepted by this component's
  // prop type but never destructured or rendered — a real "the archived
  // take has no player, so this is the only place its own unresolved
  // comments surface" promise (matching the retired VersionsList's own
  // behaviour) that was silently dropped. Fixed alongside this plan's
  // integration work, which is what made the gap visible for the first
  // time in production data.
  it('shows the per-take unresolved audio-comment count only on the archived row that has one', () => {
    const rows: TakeBrowserRow[] = [
      row({ id: 'v-a', display: 'v2', createdAt: '2026-12-05T09:00:00Z' }),
      row({ id: 'v-old', display: 'v1', description: 'old take', createdAt: '2026-12-01T09:00:00Z', archivedAt: '2026-12-02T00:00:00Z' }),
      row({ id: 'v-older', display: 'v0', description: 'older take', createdAt: '2026-11-01T09:00:00Z', archivedAt: '2026-11-02T00:00:00Z' }),
    ]
    const markup = renderToStaticMarkup(
      <TakeBrowser {...baseProps(rows)} unresolvedAudioByVersion={{ 'v-old': 3 }} />
    )
    const archivedSection = markup.slice(markup.indexOf('Archived takes'))
    expect(archivedSection).toContain('3 unresolved comments')
    const oldIndex = archivedSection.indexOf('old take')
    const olderIndex = archivedSection.indexOf('older take')
    expect(archivedSection.slice(oldIndex, olderIndex)).toContain('unresolved')
    expect(archivedSection.slice(olderIndex)).not.toContain('unresolved')
  })

  // Compile-time only: if VersionCardData drifts from what TakeBrowserRow
  // needs, this fails typecheck, not this test's assertion. A `type`-only
  // import above avoids any runtime import cycle with WorkPage.tsx, which
  // will import TakeBrowser's runtime component (42-17).
  it('VersionCardData satisfies TakeBrowserRow', () => {
    const assertAssignable = (v: VersionCardData): TakeBrowserRow => v
    expect(typeof assertAssignable).toBe('function')
  })
})
