import { renderToStaticMarkup } from 'react-dom/server'
import { AttachSheetPanel } from './AttachSheetPanel'
import { LinkSplitSheet } from '@/components/vault/LinkSplitSheet'

jest.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: jest.fn(), push: jest.fn() }),
}))

// ─── D-21 (2026-11-29) — the two attach surfaces ────────────────────────
// .planning/deliberations/2026-11-29-split-sheets-name-their-songs.md
//
// Both surfaces shipped with `useState<string>(WHOLE_RELEASE)`, so "this
// covers the whole release" was not the marked exception 18-03-PLAN.md asked
// for — it was what an artist who did not choose actually got. That is the
// path the decision calls out as manufacturing records the clearance
// authority will refuse.
//
// There is no jsdom in this repo, so interaction cannot be driven. It does
// not need to be: "the default" IS the first render, and server rendering
// shows it exactly — which option carries `selected`, and whether Attach is
// disabled before anything is clicked. That is a stronger claim than reading
// the source for a `useState` argument, because it exercises the component.

const TRACKS = [
  { id: 'track-1', title: 'Nightshift' },
  { id: 'track-2', title: 'Daybreak' },
]

function lockerSide(tracks = TRACKS) {
  return renderToStaticMarkup(
    <AttachSheetPanel
      sheetId="sheet-1"
      songName="Nightshift"
      source="funun"
      status="executed"
      projects={[{ id: 'proj-1', title: 'Nightshift EP', tracks }]}
      currentAttachments={[]}
    />
  )
}

function vaultSide(tracks = TRACKS) {
  return renderToStaticMarkup(
    <LinkSplitSheet
      projectId="proj-1"
      tracks={tracks}
      availableSheets={[{ id: 'sheet-1', songName: 'Nightshift', status: 'executed', source: 'funun' }]}
      attachedSheets={[]}
    />
  )
}

// react-dom/server renders a true boolean `disabled` prop as the literal
// attribute `disabled=""`. Checking for the bare substring `disabled`
// against the whole button markup is NOT safe: both Attach buttons' own
// className includes a `disabled:opacity-NN` Tailwind variant, which
// contains that substring regardless of whether the prop is actually set.
// Found by mutation-testing this exact check while fixing the Contract
// Locker's AttachPanel (the third attach surface) — `toContain('disabled')`
// passed even after the real disabled condition was removed.
function isActuallyDisabled(buttonMarkup: string): boolean {
  return /\sdisabled=""/.test(buttonMarkup) || /\sdisabled(?=[\s>])/.test(buttonMarkup)
}

describe.each([
  ['Locker-side AttachSheetPanel', lockerSide],
  ['Vault-side LinkSplitSheet', vaultSide],
])('D-21: %s', (_name, render) => {
  it('does not offer a whole-release option at all', () => {
    const markup = render()
    expect(markup).not.toContain('This covers the whole release')
    expect(markup).not.toContain('whole_release')
    expect(markup).not.toContain('Whole release')
  })

  it('names no song on first render, so nothing is preselected', () => {
    const markup = render()
    // The placeholder is what carries `selected` before the artist chooses.
    expect(markup).toContain('Pick the song this sheet covers')
    // And no real song is silently chosen on their behalf.
    expect(markup).not.toMatch(/<option[^>]*value="track-1"[^>]*selected/)
    expect(markup).not.toMatch(/<option[^>]*value="track-2"[^>]*selected/)
  })

  it('still offers every song on the release to choose from', () => {
    const markup = render()
    expect(markup).toContain('Nightshift')
    expect(markup).toContain('Daybreak')
  })

  it('leaves Attach disabled until a song is named', () => {
    const markup = render()
    const attachButton = markup.slice(markup.lastIndexOf('<button'))
    expect(attachButton).toContain('Attach')
    expect(isActuallyDisabled(attachButton)).toBe(true)
  })

  // A release with no songs yet cannot produce a valid attachment, and the old
  // surfaces answered that by silently hiding the song picker and leaving the
  // whole-release default in place — the one case where the retired shape was
  // unavoidable. It now says so instead.
  it('says what to do when the release has no songs, rather than falling back', () => {
    const markup = render([])
    expect(markup).toContain('Add a song to this release first')
    const attachButton = markup.slice(markup.lastIndexOf('<button'))
    expect(isActuallyDisabled(attachButton)).toBe(true)
  })
})

describe('D-21: a legacy null-track attachment is labelled honestly', () => {
  // Pre-D-21 rows still exist and cannot be auto-classified. Both surfaces
  // used to render them as "Whole release", which states a coverage claim the
  // row does not carry. They now say the row names no song.
  it('the Locker-side panel does not call an unnamed song a whole-release sheet', () => {
    const markup = renderToStaticMarkup(
      <AttachSheetPanel
        sheetId="sheet-1"
        songName="Nightshift"
        source="funun"
        status="executed"
        projects={[{ id: 'proj-1', title: 'Nightshift EP', tracks: TRACKS }]}
        currentAttachments={[
          {
            projectId: 'proj-1',
            projectTitle: 'Nightshift EP',
            trackId: null,
            trackTitle: null,
            possiblyTrackRemoved: false,
            conflict: false,
          },
        ]}
      />
    )
    expect(markup).toContain('No song named')
    expect(markup).not.toContain('Whole release')
  })

  it('the Vault-side panel does not either', () => {
    const markup = renderToStaticMarkup(
      <LinkSplitSheet
        projectId="proj-1"
        tracks={TRACKS}
        availableSheets={[]}
        attachedSheets={[
          {
            sheetId: 'sheet-1',
            songName: 'Nightshift',
            status: 'executed',
            source: 'funun',
            trackId: null,
            trackTitle: null,
            possiblyTrackRemoved: false,
            conflict: false,
          },
        ]}
      />
    )
    expect(markup).toContain('No song named')
    expect(markup).not.toContain('Whole release')
  })
})
