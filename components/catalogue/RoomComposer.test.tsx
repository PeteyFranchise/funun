import { renderToStaticMarkup } from 'react-dom/server'
import { RoomComposer } from './RoomComposer'

// No jsdom in this repo (testEnvironment: 'node') — asserted as static
// markup, same treatment as ComposerCard.test.tsx and RoomStream.tsx's
// sibling suites.

describe('RoomComposer', () => {
  const noop = () => {}

  it('renders the input with the exact d9 placeholder', () => {
    const markup = renderToStaticMarkup(
      <RoomComposer onSubmitMessage={noop} onHum={noop} onAddAudio={noop} onWriteLyrics={noop} onNote={noop} supportsCapture />
    )
    expect(markup).toContain('placeholder="Hum it, type it, drop a take."')
  })

  it('renders exactly one input element, so a double mount is visible', () => {
    const markup = renderToStaticMarkup(
      <RoomComposer onSubmitMessage={noop} onHum={noop} onAddAudio={noop} onWriteLyrics={noop} onNote={noop} supportsCapture />
    )
    const matches = markup.match(/<input\b/g) ?? []
    expect(matches).toHaveLength(1)
  })

  it('renders all five affordances when capture is supported: type, mic, file, lyrics, note', () => {
    const markup = renderToStaticMarkup(
      <RoomComposer onSubmitMessage={noop} onHum={noop} onAddAudio={noop} onWriteLyrics={noop} onNote={noop} supportsCapture />
    )
    expect(markup).toContain('placeholder="Hum it, type it, drop a take."') // type
    expect(markup).toContain('aria-label="Hum a melody"') // mic
    expect(markup).toContain('aria-label="Add audio"') // file
    expect(markup).toContain('aria-label="Write lyrics"') // lyrics
    expect(markup).toContain('aria-label="Note"') // note
  })

  it('degrades the mic to the upload path when capture is unsupported, without dropping it or leaving a dead mic', () => {
    const markup = renderToStaticMarkup(
      <RoomComposer onSubmitMessage={noop} onHum={noop} onAddAudio={noop} onWriteLyrics={noop} onNote={noop} supportsCapture={false} />
    )
    expect(markup).not.toContain('aria-label="Hum a melody"')
    expect(markup).toContain('aria-label="Upload a take"')
    // "Add audio" (the unrelated, separate affordance) still renders on its own.
    expect(markup).toContain('aria-label="Add audio"')
  })

  it('performs no fetch — every action is a callback prop', () => {
    const source = RoomComposer.toString()
    expect(source).not.toMatch(/\bfetch\s*\(/)
  })

  it('contains no raw hex colour', () => {
    const markup = renderToStaticMarkup(
      <RoomComposer onSubmitMessage={noop} onHum={noop} onAddAudio={noop} onWriteLyrics={noop} onNote={noop} supportsCapture />
    )
    expect(markup).not.toMatch(/#[0-9a-fA-F]{3,8}\b/)
  })

  it('contains no dash in any user-facing string', () => {
    const markup = renderToStaticMarkup(
      <RoomComposer onSubmitMessage={noop} onHum={noop} onAddAudio={noop} onWriteLyrics={noop} onNote={noop} supportsCapture={false} />
    )
    // The composer's placeholder and aria-labels are the only user-facing
    // text here; neither an em dash nor an en dash belongs in any of them
    // (the voice rule, CLAUDE.md / CONTEXT.md). Unicode range, not the
    // ASCII hyphen className attributes are full of.
    expect(markup).not.toMatch(/[‒-―]/)
  })
})
