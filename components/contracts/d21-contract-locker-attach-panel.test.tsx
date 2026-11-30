import { renderToStaticMarkup } from 'react-dom/server'
import { ContractLocker, type ContractRow } from './ContractLocker'
import { buildAttachBody } from '@/lib/split-sheets/attachment'

jest.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: jest.fn(), push: jest.fn() }),
}))

// ─── D-21 — the THIRD attach surface ────────────────────────────────────
// .planning/deliberations/2026-11-29-split-sheets-name-their-songs.md
//
// The D-21 branch fixed AttachSheetPanel.tsx and LinkSplitSheet.tsx but
// missed this one: the Contract Locker's AttachPanel (rendered inside
// VerifyPanel for any unattached executed split sheet) posted
// `{ vault_project_id }` with no `track_id` at all. Once the route started
// 400ing on a missing track_id, every attach from this panel would have
// failed. This test proves the panel now offers a song picker, gates
// Attach on a song being chosen, and sends track_id in the same shape
// every other surface uses.
//
// No jsdom in this repo (jest.config.js: testEnvironment 'node'), so
// interaction cannot be driven — the same constraint the other two D-21
// surfaces' test file documents. The first render is the proof: which
// option carries `selected`, and whether Attach is disabled before
// anything is clicked.

const UNATTACHED_ROW: ContractRow = {
  id: 'doc-1',
  type: 'split_sheet',
  label: 'Split Sheet',
  projectTitle: '',
  status: 'signed',
  source: 'generated',
  detail: 'Unattached · not linked to a release yet',
  needsFixing: false,
  splitTotal: null,
  writers: null,
  signedAt: null,
  unattached: true,
  splitSheetId: 'sheet-1',
}

const PROJECTS = [
  {
    id: 'proj-1',
    title: 'Nightshift EP',
    tracks: [
      { id: 'track-1', title: 'Nightshift' },
      { id: 'track-2', title: 'Daybreak' },
    ],
  },
]

function render(projects = PROJECTS) {
  return renderToStaticMarkup(
    <ContractLocker rows={[UNATTACHED_ROW]} projects={projects} showCreate={false} showAsk={false} />
  )
}

describe('D-21: Contract Locker AttachPanel (the third attach surface)', () => {
  it('offers a song picker, not just a project picker', () => {
    const markup = render()
    expect(markup).toContain('Pick the song this sheet covers')
    expect(markup).toContain('Nightshift')
    expect(markup).toContain('Daybreak')
  })

  it('names no song on first render, so nothing is preselected', () => {
    const markup = render()
    expect(markup).not.toMatch(/<option[^>]*value="track-1"[^>]*selected/)
    expect(markup).not.toMatch(/<option[^>]*value="track-2"[^>]*selected/)
  })

  /** Finds the <button>...</button> whose visible text is exactly `label`. */
  function findButtonByExactText(markup: string, label: string): string | null {
    const matches = markup.match(/<button[^>]*>[^<]*<\/button>/g) ?? []
    return matches.find(b => b.replace(/^<button[^>]*>/, '').replace(/<\/button>$/, '') === label) ?? null
  }

  // react-dom/server renders a true boolean `disabled` prop as the literal
  // attribute `disabled=""`. Checking for the bare substring `disabled` is
  // NOT safe here: this button's own className is `disabled:opacity-50`
  // (a Tailwind variant), which contains that substring regardless of
  // whether the prop is actually set — a `.toContain('disabled')` assertion
  // against the whole button markup would pass even with the attribute
  // completely removed. isActuallyDisabled checks the real attribute.
  function isActuallyDisabled(buttonMarkup: string): boolean {
    return /\sdisabled=""/.test(buttonMarkup) || /\sdisabled(?=[\s>])/.test(buttonMarkup)
  }

  it('leaves Attach disabled until a song is named', () => {
    const markup = render()
    const attachButton = findButtonByExactText(markup, 'Attach')
    expect(attachButton).not.toBeNull()
    expect(isActuallyDisabled(attachButton!)).toBe(true)
  })

  it('says what to do when the release has no songs, rather than falling back to whole-release', () => {
    const markup = render([{ id: 'proj-1', title: 'Nightshift EP', tracks: [] }])
    expect(markup).toContain('Add a song to this release first')
    expect(markup).not.toContain('whole release')
    const attachButton = findButtonByExactText(markup, 'Attach')
    expect(attachButton).not.toBeNull()
    expect(isActuallyDisabled(attachButton!)).toBe(true)
  })

  it('never offers a whole-release option', () => {
    const markup = render()
    expect(markup).not.toContain('whole release')
    expect(markup).not.toContain('Whole release')
  })

  // The static-markup render above proves the UI shape; this proves the
  // exact request body the panel's attach() call constructs once a song
  // IS chosen — the same buildAttachBody() every other attach surface now
  // shares, so track_id can no longer be dropped by omission at this third
  // call site the way it was before this fix.
  it('the shared request-body builder the panel uses always carries track_id', () => {
    const body = buildAttachBody('proj-1', 'track-1')
    expect(body).toEqual({ vault_project_id: 'proj-1', track_id: 'track-1' })
  })
})
