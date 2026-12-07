import { renderToStaticMarkup } from 'react-dom/server'
import { RoomHero, type RoomHeroActivation } from './RoomHero'

// No jsdom in this repo (testEnvironment: 'node') — asserted as static
// markup, same treatment as ComposerCard.test.tsx.
//
// The behaviour "the hero renders only when the work is empty, not
// alongside a populated room" is a WorkPage-level decision (RoomHero has
// no isEmpty concept of its own — it always renders when mounted) and is
// covered by WorkPage.test.tsx's existing empty-state and default-render
// tests, not here.

describe('RoomHero', () => {
  const noop = () => {}
  const noopActivate = (_: RoomHeroActivation) => {}

  it('renders all three tiles', () => {
    const markup = renderToStaticMarkup(
      <RoomHero onHumYourIdea={noop} onStartWithLyrics={noop} onNote={noop} onAddAudio={noop} supportsCapture onTileActivate={noopActivate} />
    )
    expect(markup).toContain('Hum it')
    expect(markup).toContain('Write a line')
    expect(markup).toContain('Leave a note')
  })

  it("names every tile's destination in its own copy — the two real tabs say \"Lands in\", the lyric canvas (not a tab) says \"Opens\"", () => {
    const markup = renderToStaticMarkup(
      <RoomHero onHumYourIdea={noop} onStartWithLyrics={noop} onNote={noop} onAddAudio={noop} supportsCapture onTileActivate={noopActivate} />
    )
    expect(markup).toContain('Lands in Takes')
    expect(markup).toContain('Opens the lyric canvas')
    expect(markup).toContain('Lands in Notes')
  })

  it('renders exactly as many tiles as distinct destinations, so a tile without one would be visible', () => {
    const markup = renderToStaticMarkup(
      <RoomHero onHumYourIdea={noop} onStartWithLyrics={noop} onNote={noop} onAddAudio={noop} supportsCapture onTileActivate={noopActivate} />
    )
    const tileCount = (markup.match(/<button\b/g) ?? []).length
    const destinations = new Set(markup.match(/Lands in \w+|Opens the lyric canvas/g) ?? [])
    expect(tileCount).toBe(3)
    expect(destinations.size).toBe(tileCount)
  })

  it('degrades the first tile to the upload path when capture is unsupported', () => {
    const markup = renderToStaticMarkup(
      <RoomHero onHumYourIdea={noop} onStartWithLyrics={noop} onNote={noop} onAddAudio={noop} supportsCapture={false} onTileActivate={noopActivate} />
    )
    expect(markup).not.toContain('Hum it')
    expect(markup).toContain('Upload it')
    expect(markup).toContain('Lands in Takes')
  })

  it('performs no fetch — every action is a callback prop', () => {
    const source = RoomHero.toString()
    expect(source).not.toMatch(/\bfetch\s*\(/)
  })

  it('spends no gradient (palette decision 3 retired it for this room)', () => {
    const markup = renderToStaticMarkup(
      <RoomHero onHumYourIdea={noop} onStartWithLyrics={noop} onNote={noop} onAddAudio={noop} supportsCapture onTileActivate={noopActivate} />
    )
    expect(markup).not.toMatch(/\bbg-grad\b(?!ient)/)
  })

  it('contains no raw hex colour', () => {
    const markup = renderToStaticMarkup(
      <RoomHero onHumYourIdea={noop} onStartWithLyrics={noop} onNote={noop} onAddAudio={noop} supportsCapture onTileActivate={noopActivate} />
    )
    expect(markup).not.toMatch(/#[0-9a-fA-F]{3,8}\b/)
  })

  it('contains no dash in any user-facing string', () => {
    const markup = renderToStaticMarkup(
      <RoomHero onHumYourIdea={noop} onStartWithLyrics={noop} onNote={noop} onAddAudio={noop} supportsCapture={false} onTileActivate={noopActivate} />
    )
    expect(markup).not.toMatch(/[‒-―]/)
  })
})
