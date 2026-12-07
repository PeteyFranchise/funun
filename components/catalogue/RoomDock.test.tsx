import { renderToStaticMarkup } from 'react-dom/server'
import { RoomDock, type RoomDockMode } from './RoomDock'

// ─── Manual-only behaviours, not covered by this static-markup suite ──────
// 1. Pressing play in the dock and hearing audio actually start.
// 2. The handover when a take-list row claims the player out from under the
//    dock (or the reverse) — exercises `take-transport.ts`'s single-active-
//    player registry across two real components.
// 3. The spacebar reaching only the current holder, not every mounted
//    player on the page.
// 4. Whether the dock stays docked at the bottom of the viewport while a
//    tab's panel scrolls underneath it.

// Type-level check: the mode union has exactly one member in this phase.
// If a second value is ever added to `RoomDockMode` without updating this
// check, the file fails to typecheck rather than silently passing.
type AssertExactlyOneMode = Exclude<RoomDockMode, 'take'> extends never
  ? ('take' extends RoomDockMode ? true : false)
  : false
const modeUnionHasExactlyOneMember: AssertExactlyOneMode = true

const take = {
  id: '00000000-0000-4000-8000-000000000002',
  label: 'Acoustic idea',
  source: 'upload' as const,
  duration_seconds: 125,
}

describe('RoomDock', () => {
  it('passes the type-level single-mode check', () => {
    expect(modeUnionHasExactlyOneMember).toBe(true)
  })

  it('renders the dock with a take supplied', () => {
    const markup = renderToStaticMarkup(<RoomDock mode="take" take={take} />)
    expect(markup).toContain('Acoustic idea')
    expect(markup).toContain('Playback')
  })

  it('renders an honest empty state with no take', () => {
    const markup = renderToStaticMarkup(<RoomDock mode="take" take={null} />)
    expect(markup).toContain('No working take yet')
  })

  it('never renders a bar, tempo, metre or key readout', () => {
    const markup = renderToStaticMarkup(<RoomDock mode="take" take={take} />)
    expect(markup.toLowerCase()).not.toMatch(/\btempo\b|\bmetre\b|\bmeter\b|\bkey\b|\bbars?\b/)
  })
})
