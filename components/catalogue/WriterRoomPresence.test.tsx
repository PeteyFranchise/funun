import { renderToStaticMarkup } from 'react-dom/server'
import { WriterRoomPresence } from './WriterRoomPresence'

// ─── Manual-only behaviours, not covered by this static-markup suite ──────
// 1. Collapsing and expanding the pill by clicking it.
// 2. A second browser joining the room and appearing in the grid.
// 3. The live hint arriving over the broadcast channel when a message
//    posts, lock changes, or any of the other five event types fires.
// 4. Reconnection behaviour after a dropped socket.
//
// ─── Carried assumption (42-RESEARCH.md A6) ────────────────────────────────
// Reusing the `:presence` topic for the sixth broadcast event (a message
// being posted) has not been tested at volume. The channel already carries
// five event types and a sixth is incremental, but a chatty room is new
// load on that topic. This is observable in beta, and it is an assumption
// rather than a finding — carried forward, not resolved by this suite.

const viewer = { userId: 'peter', name: 'Peter Zora', avatarUrl: null, isViewer: true }
const activity = { kind: 'editing_lyrics' as const, label: 'Verse 1', updatedAt: '2026-09-01T00:00:00Z' }

function render(initialExpanded?: boolean) {
  return renderToStaticMarkup(
    <WriterRoomPresence
      workId="00000000-0000-4000-8000-000000000001"
      viewer={viewer}
      people={[viewer]}
      activity={activity}
      initialExpanded={initialExpanded}
    />
  )
}

describe('WriterRoomPresence', () => {
  it('has the section label and leaks no raw work id', () => {
    const markup = render()
    expect(markup).toContain("Writer&#x27;s Room presence")
    expect(markup).toContain('In the Writer&#x27;s Room')
    expect(markup).not.toContain('00000000-0000-4000-8000-000000000001')
  })

  it('renders the collapsed pill with the connection indicator visible, and nothing else', () => {
    const markup = render(false)

    // Collapsed by default: the avatar grid and the promise line are not
    // rendered, but the connection indicator — the one thing that matters
    // while shut — is.
    expect(markup).not.toContain('Peter Zora (you)')
    expect(markup).not.toContain('no keystrokes')
    expect(markup).toMatch(/Connecting…|Live|Reconnecting…/)
  })

  it('shows the viewer with privacy-safe creative context once expanded', () => {
    const markup = render(true)
    expect(markup).toContain('Peter Zora (you)')
    expect(markup).toContain('Editing Verse 1')
    expect(markup).toContain('No keystrokes, no productivity tracking')
  })

  it('renders a single presence section, never two, in either state', () => {
    for (const initialExpanded of [false, true]) {
      const markup = render(initialExpanded)
      expect(markup.match(/aria-label="Writer&#x27;s Room presence"/g)?.length).toBe(1)
    }
  })

  it('never renders an add-to-room affordance, in either state', () => {
    for (const initialExpanded of [false, true]) {
      const markup = render(initialExpanded).toLowerCase()
      expect(markup).not.toMatch(/add.*(to the )?room|add a (writer|collaborator|member)/)
    }
  })

  it('renders the promise line with no dash of any kind', () => {
    const markup = render(true)
    const match = markup.match(/Creative context only\.[^<]*/)
    expect(match).not.toBeNull()
    expect(match?.[0]).not.toMatch(/[-–—]/)
  })
})
