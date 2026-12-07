import { renderToStaticMarkup } from 'react-dom/server'
import { WriterRoomSongPanel } from './WriterRoomSongPanel'

// No jsdom in this repo (testEnvironment: 'node') — asserted as static
// markup, same treatment as WriterRoomTabs.test.tsx's sibling pattern.

describe('WriterRoomSongPanel', () => {
  it('renders real explanatory copy, not a blank or ghosted panel', () => {
    const markup = renderToStaticMarkup(<WriterRoomSongPanel />)
    expect(markup.length).toBeGreaterThan(0)
    expect(markup).toMatch(/song builder/i)
  })

  it('carries no dash in its user-facing copy', () => {
    const markup = renderToStaticMarkup(<WriterRoomSongPanel />)
    // Em dash, en dash, or a hyphen used as a sentence-break dash (spaced
    // on both sides). A hyphen inside a single word (e.g. "stand-up") would
    // not match this and is not what the no-dashes voice rule targets.
    expect(markup).not.toMatch(/[–—]| - /)
  })

  it('does not write a roadmap date into the copy', () => {
    const markup = renderToStaticMarkup(<WriterRoomSongPanel />)
    // No four-digit year anywhere in the rendered text.
    expect(markup).not.toMatch(/\b(19|20)\d{2}\b/)
  })
})
