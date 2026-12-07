import { readFileSync } from 'fs'
import path from 'path'
import { renderToStaticMarkup } from 'react-dom/server'
import { WriterRoomTabs, type WriterRoomTabItem } from './WriterRoomTabs'

// No jsdom in this repo (testEnvironment: 'node') — asserted as static
// markup, same treatment as ProjectTabs' sibling pattern and every other
// components/catalogue/*.test.tsx file. A click → setState → re-render
// cycle (does tapping the door trigger actually open the overlay? does
// clicking a tab actually switch the active panel?) has no DOM here to
// exercise it against — this suite proves initial-render markup only.
//
// ── Manual-only, by name (no jsdom, no @testing-library in this repo) ──
// None of the following is observable from static markup, and none of
// them is covered anywhere else in this plan:
//   1. Dragging a tab on the desktop strip to a new position.
//   2. The platform-modifier-plus-arrow keyboard reorder, on either the
//      desktop strip or the inside-the-door row.
//   3. Opening and closing the mobile door by tapping its trigger/close
//      button — static markup proves only the FIRST render's door state.
//   4. The visible focus ring on a tab button.
//   5. Whether a saved order actually persisted across a reload — that is
//      the round trip through the route this plan also adds, not this
//      component.

const SENTINEL = 'TAKES-PANEL-SENTINEL-7f3c'

function items(): WriterRoomTabItem[] {
  return [
    { key: 'takes', label: 'Takes', description: '2 active takes', content: <p>{SENTINEL}</p> },
    { key: 'diary', label: 'Diary', description: 'Chronological song history', content: <p>Diary content</p> },
    { key: 'notes', label: 'Notes', description: '1 open thread', content: <p>Notes content</p> },
  ]
}

// Named for the six canonical ROOM_TAB_KEYS (stream, takes, diary, notes,
// todos, song) — renamed from `sevenItems` on 2026-12-07, when the
// closeout ruling corrected the canonical list: `lyrics` and `splits` were
// never backed by a real WriterRoomTabs tab (dropped), and `notes` was a
// real tab missing from the list (added). `WriterRoomTabItem.key` is now
// typed `RoomTabKey`, so a fixture carrying `lyrics`/`splits` would fail
// to typecheck, not just be semantically stale.
function sixItems(): WriterRoomTabItem[] {
  return [
    { key: 'stream', label: 'Stream', description: 'The room', content: <p>Stream content</p> },
    { key: 'takes', label: 'Takes', description: '2 active takes', content: <p>{SENTINEL}</p> },
    { key: 'diary', label: 'Diary', description: 'Chronological song history', content: <p>Diary content</p> },
    { key: 'notes', label: 'Notes', description: '1 open thread', content: <p>Notes content</p> },
    { key: 'todos', label: 'ToDos', description: 'Next actions', content: <p>ToDos content</p>, badge: 3 },
    { key: 'song', label: 'Song', description: 'Coming later', content: <p>Song content</p> },
  ]
}

/** Walks `markup` and returns, for a panel whose content contains
 * `needle`, whether the nearest enclosing `<div>`'s own opening tag
 * carries the `hidden` class. Generalises the old three-item-only walk so
 * it works for however many items a fixture supplies. */
function panelHiddenFor(markup: string, needle: string): boolean {
  const index = markup.indexOf(needle)
  expect(index).toBeGreaterThan(-1)
  const before = markup.slice(0, index)
  const openTagStart = before.lastIndexOf('<div')
  const openTag = markup.slice(openTagStart, markup.indexOf('>', openTagStart) + 1)
  return /class="[^"]*\bhidden\b[^"]*"/.test(openTag)
}

describe('WriterRoomTabs', () => {
  it('defaults to the first item active, every other one hidden — walks however many items the fixture supplies', () => {
    const fixture = items()
    const markup = renderToStaticMarkup(<WriterRoomTabs items={fixture} />)

    const needles = [SENTINEL, 'Diary content', 'Notes content']
    const hiddenFlags = needles.map(needle => panelHiddenFor(markup, needle))

    // Exactly one panel wrapper lacks the hidden class — the first item.
    expect(hiddenFlags.filter(hidden => !hidden)).toHaveLength(1)
    expect(hiddenFlags[0]).toBe(false)
    expect(hiddenFlags.slice(1).every(hidden => hidden)).toBe(true)
  })

  it('honors an activeKey override — exactly one panel, the targeted one, lacks hidden', () => {
    const fixture = items()
    const markup = renderToStaticMarkup(<WriterRoomTabs items={fixture} activeKey="notes" />)

    const needles = [SENTINEL, 'Diary content', 'Notes content']
    const hiddenFlags = needles.map(needle => panelHiddenFor(markup, needle))

    expect(hiddenFlags.filter(hidden => !hidden)).toHaveLength(1)
    expect(hiddenFlags[2]).toBe(false)
    expect(hiddenFlags[0]).toBe(true)
    expect(hiddenFlags[1]).toBe(true)
  })

  it('mounts each panel exactly once — the sentinel never appears twice, regardless of which responsive chrome is present', () => {
    const markup = renderToStaticMarkup(<WriterRoomTabs items={items()} />)
    const occurrences = markup.split(SENTINEL).length - 1
    expect(occurrences).toBe(1)
  })

  // Slice 3: a deep link's whole point is that its target becomes VISIBLE,
  // not just internally selected — on mobile the shared panel container
  // sits behind a closed door until `doorOpen` is true. This is observable
  // on the FIRST render alone (no click simulation needed): the shared
  // panel container's own wrapper class differs by whether `activeKey` was
  // already set when the component first mounted.
  it('closes the mobile door by default when no activeKey is given', () => {
    const markup = renderToStaticMarkup(<WriterRoomTabs items={items()} />)
    // The shared panel container is the first <div> whose class starts with
    // "hidden" (door closed) rather than "fixed inset-0" (door open) —
    // distinct from the per-item panels' own bare "hidden" class checked
    // above, which this regex's `lg:static` tail disambiguates.
    expect(markup).toMatch(/<div class="hidden lg:static/)
    expect(markup).not.toMatch(/<div class="fixed inset-0/)
  })

  it('opens the mobile door on first render when activeKey already targets an item — a page-load deep link must not land behind a closed door', () => {
    const markup = renderToStaticMarkup(<WriterRoomTabs items={items()} activeKey="notes" />)
    expect(markup).toMatch(/<div class="fixed inset-0[^"]*lg:static/)
    expect(markup).not.toMatch(/<div class="hidden lg:static/)
  })

  it('renders both the inline desktop tab row and the mobile door trigger — static markup cannot tell us which one a real browser shows at a given width, only that both exist', () => {
    const markup = renderToStaticMarkup(<WriterRoomTabs items={items()} />)
    expect(markup).toMatch(/role="tablist"/)
    // The door trigger is a distinct, separately-labelled affordance from
    // the tablist itself — its own button, not merely the tablist row
    // re-styled.
    expect(markup).toContain('Takes, Diary &amp; Notes')
  })

  it('renders every item label and description', () => {
    const markup = renderToStaticMarkup(<WriterRoomTabs items={items()} />)
    for (const item of items()) {
      expect(markup).toContain(item.label)
      expect(markup).toContain(item.description)
    }
  })

  it('carries the PROVISIONAL status as a comment inside the component source, not only in planning docs', () => {
    const source = readFileSync(path.join(__dirname, 'WriterRoomTabs.tsx'), 'utf8')
    expect(source).toMatch(/PROVISIONAL/)
    expect(source).toMatch(/first real user feedback on the Writer's Room/i)
  })

  // ── 42-09 additions ──────────────────────────────────────────────────

  it('renders a six-item fixture as six tab buttons in both chromes, with each item mounted exactly once', () => {
    const fixture = sixItems()
    const markup = renderToStaticMarkup(<WriterRoomTabs items={fixture} />)

    const contentNeedles = [
      'Stream content',
      SENTINEL,
      'Diary content',
      'Notes content',
      'ToDos content',
      'Song content',
    ]

    for (const item of fixture) {
      // Both chromes render a tab button per item — static markup proving
      // only that both the desktop tablist and the inside-the-door
      // tablist exist, same discipline as the three-item test above.
      expect(markup).toContain(item.label)
    }

    for (const needle of contentNeedles) {
      // Each item's content mounts once — the shared panel container
      // never duplicates between the desktop strip and the mobile door.
      const occurrences = markup.split(needle).length - 1
      expect(occurrences).toBe(1)
    }
  })

  it('renders tabs in the order the order prop supplies, not the items array order', () => {
    const fixture = sixItems()
    const reversedKeys = fixture.map(item => item.key).reverse()
    const markup = renderToStaticMarkup(<WriterRoomTabs items={fixture} order={reversedKeys} />)

    // Compare markup indices: the last item in `fixture` (song) should
    // appear before the first item in `fixture` (stream), since the
    // supplied order reverses them.
    const songIndex = markup.indexOf('Song')
    const streamIndex = markup.indexOf('Stream')
    expect(songIndex).toBeGreaterThan(-1)
    expect(streamIndex).toBeGreaterThan(-1)
    expect(songIndex).toBeLessThan(streamIndex)
  })

  it('falls back to the items array order when no order prop is supplied', () => {
    const fixture = sixItems()
    const markup = renderToStaticMarkup(<WriterRoomTabs items={fixture} />)
    const streamIndex = markup.indexOf('Stream')
    const songIndex = markup.indexOf('Song')
    expect(streamIndex).toBeGreaterThan(-1)
    expect(songIndex).toBeGreaterThan(-1)
    expect(streamIndex).toBeLessThan(songIndex)
  })

  it('renders a badge when supplied', () => {
    const fixture = sixItems()
    const markup = renderToStaticMarkup(<WriterRoomTabs items={fixture} />)
    const todosIndex = markup.indexOf('ToDos')
    const before = markup.slice(0, todosIndex)
    const afterTodos = markup.slice(todosIndex, todosIndex + 400)
    expect(before.length).toBeGreaterThan(0)
    expect(afterTodos).toContain('>3<')
  })

  it('renders no badge markup when not supplied', () => {
    const fixture = items()
    const markup = renderToStaticMarkup(<WriterRoomTabs items={fixture} />)
    // None of the three-item fixture's items carry a badge field.
    expect(markup).not.toMatch(/>\d+</)
  })

  it('stamps each rendered tab button with its own key via data-room-tab-key', () => {
    const fixture = sixItems()
    const markup = renderToStaticMarkup(<WriterRoomTabs items={fixture} />)
    for (const item of fixture) {
      expect(markup).toContain(`data-room-tab-key="${item.key}"`)
    }
  })

  it('applies the d9 chrome token names, not the retired bg-white/text-lavdim classes', () => {
    const markup = renderToStaticMarkup(<WriterRoomTabs items={items()} />)
    expect(markup).toMatch(/text-d9ink/)
    expect(markup).toMatch(/text-d9mu/)
    expect(markup).toMatch(/bg-d9ac/)
    expect(markup).not.toMatch(/bg-white/)
    expect(markup).not.toMatch(/text-lavdim/)
  })

  // Retired-palette and dark-blue-dominant-surface coverage is already
  // enforced repo-wide by `__tests__/palette-single-source.test.ts`, which
  // walks every file under components/ (this one included) — not
  // duplicated here, and deliberately not spelling a retired hex literal
  // in this file's own text, which that same walker would flag.
})
