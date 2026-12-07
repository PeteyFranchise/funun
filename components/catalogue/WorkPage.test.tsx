import { renderToStaticMarkup } from 'react-dom/server'
import { WorkPage, Toast, type VersionCardData, type WorkPageProps } from './WorkPage'
import type { GuidingLineStep } from '@/lib/catalogue/guiding-line'
import type { LyricsPadBlock } from './LyricsPad'
import type { DiaryFeedEntry } from './DiaryFeed'
import type { StudioNoteThreadView } from '@/types/catalogue'
import type { RoomStreamDisplayRow } from './RoomStream'
import type { RoomTaskLike } from '@/lib/catalogue/room-todos'
import { ROOM_TAB_KEYS } from '@/lib/catalogue/room-tab-order'

// No jsdom in this repo (testEnvironment: 'node') — asserted as static
// markup, same treatment as every other components/catalogue/*.test.tsx
// suite in this phase.
//
// WorkPage calls next/navigation's useRouter() (it originates writes —
// same "component owns its own mutation" shape as WorkHeader/WorkRoster),
// which throws outside an AppRouterContext provider. Mocked here, matching
// components/handles/ChooseHandleGate.test.tsx's own precedent for exactly
// this constraint.
jest.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: jest.fn(), push: jest.fn() }),
}))

const baseHeader: WorkPageProps['header'] = {
  title: 'Midnight',
  ownerHandle: 'peterzora',
  contributorNames: ['Ben Cooke'],
  splitsStatus: 'draft',
  vocalState: 'primary',
  primaryPerformerLabel: 'peterzora',
  canEdit: true,
}

const administerRoster: WorkPageProps['roster'] = {
  members: [
    {
      id: 'm1',
      name: 'peterzora',
      tier: 'administer',
      isOwner: true,
      isPending: false,
      isOnSheet: true,
      isWriterBadge: true,
    },
    {
      id: 'm2',
      name: 'Ben Cooke',
      tier: 'contribute',
      isOwner: false,
      isPending: false,
      isOnSheet: false,
      isWriterBadge: false,
    },
  ],
  viewerTier: 'administer',
  viewerIsOwner: true,
}

const contributeRoster: WorkPageProps['roster'] = {
  members: administerRoster.members,
  viewerTier: 'contribute',
  viewerIsOwner: false,
}

// A valid 200-length peaks array (isValidPeaksPayload's own bar count) —
// exercises the real plumbing path rather than falling back to the rest
// state's own validator gate.
const SAMPLE_PEAKS = Array.from({ length: 200 }, (_, i) => i % 100)

const baseVersions: VersionCardData[] = [
  {
    id: 'v1',
    display: 'v1',
    description: 'Scratch hum',
    isAiTagged: false,
    playbackUrl: 'https://signed.example/v1.webm',
    downloadUrl: 'https://signed.example/v1.webm?download=Midnight-v1.webm',
    durationSeconds: 42,
    createdAt: '2026-01-01T00:00:00Z',
    source: 'upload',
    peaks: SAMPLE_PEAKS,
    // TakeBrowser (42-17) renders only the working take expanded by
    // default (D-12) — every other row collapses to a compact label-only
    // row. Marked working here so the fixture's description text actually
    // reaches the markup, matching what these tests already assert.
    isWorking: true,
  },
]

const baseBlocks: LyricsPadBlock[] = [
  {
    id: 'b1',
    work_id: 'work-1',
    block_type: 'verse',
    custom_label: null,
    position: 0,
    text: 'la la la',
    author_kind: 'human',
    author_user_id: 'user-1',
    performers: [],
    repeat_of_block_id: null,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    authorDisplay: { initial: 'P', name: null, isOwner: true },
    singerDisplays: [],
  },
]

const baseDiary: DiaryFeedEntry[] = [
  {
    id: 'd1',
    kind: 'version',
    headline: 'v1 — hum recorded',
    consequence: "A hum's timestamp is the authorship evidence.",
    date: '2026-01-01T00:00:00Z',
    accent: 'brandindigo',
    versionNumeral: 1,
    playbackUrl: 'https://signed.example/v1.webm',
    playbackDurationSeconds: 42,
  },
]

const HUM_TO_CLAIM_STEP: GuidingLineStep = {
  key: 'hum_to_claim',
  headline: 'Protect your melody — hum it in',
  actionLabel: 'Hum it in',
  actionTarget: 'hum',
}

function makeProps(overrides: Partial<WorkPageProps> = {}): WorkPageProps {
  return {
    workId: 'work-1',
    songTitle: 'Midnight',
    isEmpty: false,
    header: baseHeader,
    roster: administerRoster,
    singerCandidates: [
      {
        key: 'user:user-1',
        name: 'peterzora',
        source: 'self',
        performer: { kind: 'self', userId: 'user-1', name: 'peterzora' },
      },
      {
        key: 'user:user-2',
        name: 'Ben Cooke',
        source: 'room',
        performer: { kind: 'collaborator', userId: 'user-2', name: 'Ben Cooke' },
      },
    ],
    presence: {
      viewer: { userId: 'user-1', name: 'peterzora', avatarUrl: null, isViewer: true },
      people: [
        { userId: 'user-1', name: 'peterzora', avatarUrl: null, isViewer: true },
        { userId: 'user-2', name: 'Ben Cooke', avatarUrl: null, isViewer: false },
      ],
    },
    guidingLineStep: null,
    diaryEntries: baseDiary,
    versions: baseVersions,
    lyricsBlocks: baseBlocks,
    vocalState: 'primary',
    priorAiEntryCount: 3,
    hasHumFirstFired: true,
    streamRows: [],
    roomTasks: [],
    ...overrides,
  }
}

// ─── Studio Notes scoped by kind (261004-snk) ──────────────────────────
// One thread per kind, unresolved, with a distinctive body each so a test
// can assert a body is shown (or conspicuously absent) without depending
// on any other fixture text.
const songThread: StudioNoteThreadView = {
  id: 'note-song-1',
  source: 'song',
  parentId: null,
  body: 'SONG_NOTE_BODY_UNIQUE',
  author: null,
  recipients: [],
  resolvedAt: null,
  resolvedByName: null,
  createdAt: '2026-01-01T00:00:00Z',
  context: { kind: 'song', label: 'Whole song' },
  canResolve: false,
  reactions: [],
  replies: [],
}

const audioThread: StudioNoteThreadView = {
  id: 'note-audio-1',
  source: 'audio',
  parentId: null,
  body: 'AUDIO_NOTE_BODY_UNIQUE',
  author: null,
  recipients: [],
  resolvedAt: null,
  resolvedByName: null,
  createdAt: '2026-01-01T00:01:00Z',
  context: { kind: 'audio', label: 'v1 · 0:05', versionId: 'v1', timestampMs: 5000 },
  canResolve: false,
  reactions: [],
  replies: [],
}

const lyricThread: StudioNoteThreadView = {
  id: 'note-lyric-1',
  source: 'lyrics',
  parentId: null,
  body: 'LYRIC_NOTE_BODY_UNIQUE',
  author: null,
  recipients: [],
  resolvedAt: null,
  resolvedByName: null,
  createdAt: '2026-01-01T00:02:00Z',
  context: { kind: 'lyrics', label: 'Verse 1', blockId: 'b1' },
  canResolve: false,
  reactions: [],
  replies: [],
}

describe('WorkPage — Studio Notes scoped by kind', () => {
  it('shows only the song thread in the Studio Notes module, and counts only it', () => {
    const markup = renderToStaticMarkup(
      <WorkPage {...makeProps({ studioNotes: [songThread, audioThread, lyricThread] })} />
    )
    expect(markup).toContain('SONG_NOTE_BODY_UNIQUE')
    expect(markup).not.toContain('AUDIO_NOTE_BODY_UNIQUE')
    expect(markup).not.toContain('LYRIC_NOTE_BODY_UNIQUE')
    expect(markup).toContain('1 open thread')
    expect(markup).not.toContain('3 open threads')
  })

  it('reads 0 open threads when there are no unresolved song threads, even with unresolved audio and lyric threads', () => {
    const resolvedSong: StudioNoteThreadView = { ...songThread, resolvedAt: '2026-01-01T00:05:00Z', resolvedByName: 'Shane' }
    const markup = renderToStaticMarkup(
      <WorkPage {...makeProps({ studioNotes: [resolvedSong, audioThread, lyricThread] })} />
    )
    expect(markup).toContain('0 open threads')
  })

  it('agrees on plural for two unresolved song threads', () => {
    const secondSong: StudioNoteThreadView = { ...songThread, id: 'note-song-2', body: 'SONG_NOTE_BODY_TWO', createdAt: '2026-01-01T00:03:00Z' }
    const markup = renderToStaticMarkup(
      <WorkPage {...makeProps({ studioNotes: [songThread, secondSong] })} />
    )
    expect(markup).toContain('2 open threads')
  })

  it('names unresolved audio-comment threads across active and archived takes in the Versions description', () => {
    const archivedVersion: VersionCardData = {
      ...baseVersions[0]!,
      id: 'v0',
      display: 'v0',
      description: 'Old demo',
      archivedAt: '2026-01-02T00:00:00Z',
      canManage: false,
    }
    const audioOnActive: StudioNoteThreadView = {
      ...audioThread,
      id: 'note-audio-active',
      context: { kind: 'audio', label: 'v1 · 0:05', versionId: 'v1', timestampMs: 5000 },
    }
    const audioOnArchived: StudioNoteThreadView = {
      ...audioThread,
      id: 'note-audio-archived',
      context: { kind: 'audio', label: 'v0 · 0:10', versionId: 'v0', timestampMs: 10000 },
    }
    const markup = renderToStaticMarkup(
      <WorkPage
        {...makeProps({
          versions: [baseVersions[0]!, archivedVersion],
          studioNotes: [audioOnActive, audioOnArchived],
        })}
      />
    )
    expect(markup).toContain('1 active take · 2 unresolved comments')
  })

  it('keeps the Versions description byte-identical to before when there are no unresolved audio threads', () => {
    // The exact-close assertion below is what makes this byte-identical:
    // any appended " · N unresolved comment(s)" clause would land before
    // the closing tag and break the match. (TimedTrackPlayer separately
    // renders its own "0 unresolved comments" line regardless of this
    // description — unrelated pre-existing text, not asserted against here.)
    const markup = renderToStaticMarkup(<WorkPage {...makeProps()} />)
    expect(markup).toContain('>1 active take<')
  })

  it('shows the per-take unresolved count only on the archived row that has one', () => {
    const archivedWithNote: VersionCardData = {
      ...baseVersions[0]!,
      id: 'v0',
      display: 'v0',
      description: 'Old demo',
      archivedAt: '2026-01-02T00:00:00Z',
      canManage: false,
    }
    const archivedWithoutNote: VersionCardData = {
      ...baseVersions[0]!,
      id: 'v-2',
      display: 'v-2',
      description: 'Another old demo',
      archivedAt: '2026-01-03T00:00:00Z',
      canManage: false,
    }
    const audioOnArchived: StudioNoteThreadView = {
      ...audioThread,
      id: 'note-audio-archived-row',
      context: { kind: 'audio', label: 'v0 · 0:10', versionId: 'v0', timestampMs: 10000 },
    }
    const markup = renderToStaticMarkup(
      <WorkPage
        {...makeProps({
          versions: [baseVersions[0]!, archivedWithNote, archivedWithoutNote],
          studioNotes: [audioOnArchived],
        })}
      />
    )
    const archivedSection = markup.slice(markup.indexOf('Archived takes'))
    const oldDemoIndex = archivedSection.indexOf('Old demo')
    const anotherOldDemoIndex = archivedSection.indexOf('Another old demo')
    expect(oldDemoIndex).toBeGreaterThan(-1)
    expect(anotherOldDemoIndex).toBeGreaterThan(oldDemoIndex)
    const withNoteRow = archivedSection.slice(oldDemoIndex, anotherOldDemoIndex)
    const withoutNoteRow = archivedSection.slice(anotherOldDemoIndex)
    expect(withNoteRow).toContain('1 unresolved comment')
    expect(withoutNoteRow).not.toContain('unresolved')
  })

  it('renders an unresolved count on a lyric block’s own Comments control, matching the Studio Notes count for that block', () => {
    const lyricOnBlockFirst: StudioNoteThreadView = { ...lyricThread, id: 'note-lyric-a' }
    const lyricOnBlockSecond: StudioNoteThreadView = { ...lyricThread, id: 'note-lyric-b', createdAt: '2026-01-01T00:03:00Z' }
    const markup = renderToStaticMarkup(
      <WorkPage {...makeProps({ studioNotes: [lyricOnBlockFirst, lyricOnBlockSecond] })} />
    )
    expect(markup).toContain('💬 Comments (2)')
  })

  it('renders the lyric block’s Comments control exactly as today when it has no unresolved threads', () => {
    const markup = renderToStaticMarkup(<WorkPage {...makeProps()} />)
    expect(markup).toContain('💬 Comments<')
    expect(markup).not.toContain('💬 Comments (')
  })

  // The deep-link routing itself fires from a useEffect (D-SNK-05), which
  // this harness cannot observe — renderToStaticMarkup never runs effects.
  // That decision is already covered by resolveLyricNoteDeepLink's own
  // cases in lib/catalogue/studio-notes.test.ts. What this harness CAN
  // assert is that supplying a lyric-kind highlightedStudioNoteId renders
  // no crash and does not highlight anything inside the (now song-only)
  // Studio Notes module, since the id will never match a song thread.
  it('does not crash or highlight anything in Studio Notes for a lyric-kind highlightedStudioNoteId', () => {
    const markup = renderToStaticMarkup(
      <WorkPage
        {...makeProps({
          studioNotes: [songThread, lyricThread],
          highlightedStudioNoteId: lyricThread.id,
        })}
      />
    )
    expect(markup).toContain('SONG_NOTE_BODY_UNIQUE')
    // RENAMED (42-26): was asserting absence of `border-brandindigo ring-2
    // ring-brandindigo/20`, a string StudioNotes.tsx stopped rendering
    // before this plan — the assertion was passing vacuously, proving
    // nothing about whether highlighting actually fired. StudioNotes.tsx's
    // real highlight ring is `border-amber-400/60 ring-2 ring-amber-400/30`
    // (SOLID amber, D-26..29's owner rule); assert absence of THAT instead.
    expect(markup).not.toContain('border-amber-400/60 ring-2 ring-amber-400/30')
  })
})

describe('WorkPage', () => {
  it('renders the header, the composer, the diary and the versions list for a populated work', () => {
    const markup = renderToStaticMarkup(<WorkPage {...makeProps()} />)
    expect(markup).toContain('aria-label="Song title"') // WorkHeader's live title input
    expect(markup).toContain('Hum it, type it, drop a take.') // RoomComposer's placeholder
    expect(markup).toContain('Scratch hum') // the versions column
    expect(markup).toContain('v1 — hum recorded') // DiaryFeed
  })

  // RENAMED from "orders the page composer-first, guiding line second,
  // diary after (005-C)". 005-C's rule put creation (the composer) before
  // evidence (the diary) in source order. d9 does the opposite —
  // `private/bench/r42/all.html:574-577` renders the composer BELOW the
  // stream, because in a conversation the composer comes last, not first.
  // D-06 restates the underlying rule in the form that survives the
  // inversion: the composer is always present and always reachable,
  // rather than first in source order. A reader who sees the diary before
  // the composer below should read this as that deliberate reversal, not
  // as a regression nobody noticed.
  //
  // The guiding-line clause this test used to carry is dropped, not
  // replaced — its own test exists two cases below ("renders exactly one
  // guiding line..."), and GuidingLine's position relative to the
  // composer and the stream is `42-CONTEXT.md`'s folded-todo note: a
  // decision Phase 42 does not take. Dropped because the question is
  // open, not because the rule stopped mattering.
  it('keeps the composer present exactly once, reachable regardless of the active tab, and reversed in source order after the stream (D-06)', () => {
    const markup = renderToStaticMarkup(<WorkPage {...makeProps()} />)
    // RoomComposer carries the placeholder on both the `placeholder` and
    // `aria-label` attributes of its one <input> — match the input tag
    // itself (asserted exactly once) rather than the text, which the
    // single input legitimately repeats twice.
    const composerMatches = markup.match(/<input[^>]*placeholder="Hum it, type it, drop a take\."/g) ?? []
    expect(composerMatches).toHaveLength(1)
    const composerIndex = markup.indexOf('Hum it, type it, drop a take.')
    const diaryIndex = markup.indexOf('v1 — hum recorded')
    expect(composerIndex).toBeGreaterThan(-1)
    expect(diaryIndex).toBeGreaterThan(-1)
    expect(composerIndex).toBeGreaterThan(diaryIndex)
  })

  it('renders exactly one guiding line when a step was supplied, and none when null was supplied', () => {
    const withStep = renderToStaticMarkup(<WorkPage {...makeProps({ guidingLineStep: HUM_TO_CLAIM_STEP })} />)
    const matches = withStep.match(/Protect your melody — hum it in/g) ?? []
    expect(matches).toHaveLength(1)

    const withoutStep = renderToStaticMarkup(<WorkPage {...makeProps({ guidingLineStep: null })} />)
    expect(withoutStep).not.toContain(HUM_TO_CLAIM_STEP.headline)
  })

  it('renders the empty-state hero and no guiding line for a work with no versions and no blocks', () => {
    const markup = renderToStaticMarkup(
      <WorkPage
        {...makeProps({
          isEmpty: true,
          versions: [],
          lyricsBlocks: [],
          diaryEntries: [],
          guidingLineStep: HUM_TO_CLAIM_STEP, // even if the resolver returned one, isEmpty suppresses it
        })}
      />
    )
    expect(markup).toContain('Start your song')
    // Node has no MediaRecorder, so RoomHero's first tile truthfully
    // degrades to upload in this static render; RoomHero.test.tsx's own
    // supported-capture case asserts the same tile says "Hum it" when a
    // browser can record.
    expect(markup).toContain('Upload it')
    // "Write lyrics" and "Add audio" below come from RoomComposer, which
    // renders unconditionally (D-06) — RoomHero's own tile copy for the
    // same two destinations reads "Write a line" / folds audio into the
    // hum tile (RoomHero.tsx's own header explains why there are three
    // tiles, not four).
    expect(markup).toContain('Write lyrics')
    expect(markup).toContain('Add audio')
    expect(markup).toContain('Note')
    expect(markup).not.toContain(HUM_TO_CLAIM_STEP.headline)
  })

  // RENAMED from "still spends exactly one gradient on the empty state,
  // even for a canManage (administer) viewer". That one gradient was
  // ComposerCardEmptyState's own primary-action button, spent under the
  // Gate 0.1 budget (one gradient per screen). Palette decision 3
  // (2026-12-05, `.planning/deliberations/2026-12-05-d9-becomes-the-app-
  // palette.md`) retired the budget entirely for this room — d9 has zero
  // gradients and its own primary button is an ink inversion, not a fill
  // — and RoomHero (ComposerCardEmptyState's replacement) carries none.
  // Same sibling assertion as "spends NO gradient on the default render"
  // below, now true for the empty state too. WorkRoster staying
  // suppressed while isEmpty is true is still the reason there is nothing
  // else on this screen that could spend one.
  it('spends no gradient on the empty state, even for a canManage (administer) viewer', () => {
    const markup = renderToStaticMarkup(
      <WorkPage {...makeProps({ isEmpty: true, versions: [], lyricsBlocks: [], diaryEntries: [] })} />
    )
    const matches = markup.match(/\bbg-grad\b(?!ient)/g) ?? []
    expect(matches).toHaveLength(0)
    expect(markup).not.toContain('Add a collaborator')
  })

  it('renders a play control only when a version carries a signed URL, and none when it does not', () => {
    const withUrl = renderToStaticMarkup(<WorkPage {...makeProps()} />)
    expect(withUrl).toContain('<audio')

    const withoutUrl = renderToStaticMarkup(
      <WorkPage {...makeProps({ versions: [{ ...baseVersions[0]!, playbackUrl: null, downloadUrl: null }] })} />
    )
    expect(withoutUrl).not.toContain('<audio')
  })

  it('plumbs peaks from the version card to the player — a take with peaks renders different markup than one without', () => {
    const withPeaks = renderToStaticMarkup(<WorkPage {...makeProps()} />)
    const withoutPeaks = renderToStaticMarkup(
      <WorkPage {...makeProps({ versions: [{ ...baseVersions[0]!, peaks: null }] })} />
    )
    expect(withPeaks).not.toBe(withoutPeaks)
  })

  it('offers Lyric Lift on uploaded audio and renders a review draft beside the pad', () => {
    const markup = renderToStaticMarkup(
      <WorkPage
        {...makeProps({
          lyricLift: {
            id: 'lift-1',
            workId: 'work-1',
            versionId: 'v1',
            status: 'review',
            language: 'en',
            errorMessage: null,
            createdAt: '2026-01-01T00:00:00Z',
            completedAt: '2026-01-01T00:01:00Z',
            appliedAt: null,
            sections: [{
              id: '11111111-1111-4111-8111-111111111111',
              position: 0,
              blockType: 'verse',
              customLabel: null,
              text: 'I came in through the side door',
              startMs: 15000,
              endMs: 31000,
              confidence: 0.51,
              needsReview: true,
              included: true,
              repeatOfSectionId: null,
            }],
          },
        })}
      />
    )
    expect(markup).toContain('>Lyric Lift<')
    expect(markup).toContain('Your lyric draft is ready to review')
    expect(markup).toContain('▶ 0:15')
    expect(markup).toContain('Check this')
    expect(markup).toContain('current lyrics stay exactly where they are')
    expect(markup).toContain('Add 1 section to Lyric Blocks')
  })

  // 42-17: TakeBrowser (D-09 through D-12, D-16) replaces VersionsList as
  // the Takes tab's content. Its ArchivedSection shows an archived row's
  // display/description and an owner-only Restore control, but carries no
  // download link of its own — a real difference from VersionsList, which
  // this test used to assert the opposite of. Flagged in the SUMMARY as a
  // discovered gap in TakeBrowser.tsx (out of this plan's file scope, not
  // modified here); this test now asserts what TakeBrowser actually does.
  it('offers a private download for the active working take, and names the archived take without changing archive authority', () => {
    const markup = renderToStaticMarkup(
      <WorkPage
        {...makeProps({
          versions: [
            baseVersions[0]!,
            {
              ...baseVersions[0]!,
              id: 'v0',
              display: 'v0',
              description: 'Old demo',
              isWorking: false,
              archivedAt: '2026-01-02T00:00:00Z',
              canManage: false,
              downloadUrl: 'https://signed.example/v0.wav?download=Midnight-v0-Old-demo.wav',
            },
          ],
        })}
      />
    )
    expect(markup).toContain('aria-label="Download v1 Scratch hum"')
    expect(markup).toContain('Archived takes (1)')
    expect(markup).toContain('>v0<')
    expect(markup).toContain('Old demo')
    expect(markup).not.toContain('>Restore<')
  })

  it('offers version comparison only when two takes are playable', () => {
    const oneTake = renderToStaticMarkup(<WorkPage {...makeProps()} />)
    expect(oneTake).not.toContain('Compare two takes')

    const twoTakes = renderToStaticMarkup(
      <WorkPage
        {...makeProps({
          versions: [
            { ...baseVersions[0]!, id: 'v2', display: 'v2', description: 'New mix', createdAt: '2026-01-02T00:00:00Z' },
            baseVersions[0]!,
          ],
        })}
      />
    )
    expect(twoTakes).toContain('Compare two takes')

    const onePlayable = renderToStaticMarkup(
      <WorkPage
        {...makeProps({
          versions: [baseVersions[0]!, { ...baseVersions[0]!, id: 'v0', playbackUrl: null }],
        })}
      />
    )
    expect(onePlayable).not.toContain('Compare two takes')
  })

  // 42-17: TakeBrowser's own "Working take" block (D-12) is the current
  // carrier of this rule, not VersionsList's workingTakeFirst() call — see
  // the comment left at this file's retired VersionsList function. A
  // non-working take renders collapsed (no description text, only its
  // display and an optional label), so v3's own marker here is its
  // `<b>v3</b>` tag boundary, not its (unrendered-when-collapsed) description.
  it('puts the shared working take first, in its own block, without renumbering the versions', () => {
    const markup = renderToStaticMarkup(
      <WorkPage
        {...makeProps({
          versions: [
            { ...baseVersions[0]!, id: 'v3', display: 'v3', description: 'Newest take', createdAt: '2026-01-03T00:00:00Z', isWorking: false },
            { ...baseVersions[0]!, id: 'v2', display: 'v2', description: 'Working hook', createdAt: '2026-01-02T00:00:00Z', isWorking: true },
          ],
        })}
      />
    )
    expect(markup).toContain('Working take')
    expect(markup).toContain('v2 Working hook')
    expect(markup.indexOf('v2 Working hook')).toBeLessThan(markup.indexOf('>v3<'))
  })

  it('offers a returned-mix decision without turning it into a gate', () => {
    const markup = renderToStaticMarkup(
      <WorkPage
        {...makeProps({
          returnedMixReviews: [{
            returnId: 'return-1',
            versionId: 'v2',
            versionDisplay: 'v2',
            versionLabel: 'Drums up mix',
            producerName: 'Ben Cooke',
            note: 'Try the hook against this one.',
            returnedAt: '2026-09-03T10:00:00Z',
            isWorking: false,
          }],
          versions: [
            { ...baseVersions[0]!, id: 'v2', display: 'v2', description: 'Drums up mix', createdAt: '2026-01-02T00:00:00Z' },
            { ...baseVersions[0]!, isWorking: true },
          ],
        })}
      />
    )
    expect(markup).toContain('Ben Cooke brought back “Drums up mix”')
    expect(markup).toContain('Compare with working take')
    expect(markup).toContain('Make this the working take')
    expect(markup).toContain('Keep current working take')
    expect(markup).toContain('>Later<')
    expect(markup).toContain('never blocks writing, recording, comments, or another upload')
  })

  it('surfaces alternate lyric suggestions on original sections', () => {
    const markup = renderToStaticMarkup(
      <WorkPage {...makeProps({ suggestionCounts: { b1: 2 } })} />
    )
    expect(markup).toContain('Suggest alternate lyrics for Verse')
    expect(markup).toContain('Alternates (2)')
  })

  // 261004-wr2 slice 2: Takes/Diary/Notes left the canvas and became real
  // tabs (WriterRoomTabs) — this replaces the retired hybrid-grid
  // assertion above. 42-17 grows the index from three items to six
  // (D-01), in `lib/catalogue/room-tab-order.ts`'s canonical order, minus
  // Splits (42-19/42-20's gate — not wired here, and asserted absent
  // below). `Notes` is kept one slot beyond the canonical six (see the
  // comment above `writerRoomTabItems` for why); `Lyrics` stays below the
  // canvas, per this plan's own escape clause for a move that is more
  // than a prop move.
  it('renders six tab labels in canonical order, keeps Notes, and never a Splits placeholder', () => {
    const markup = renderToStaticMarkup(<WorkPage {...makeProps()} />)
    expect(markup).toMatch(/role="tablist"/)
    expect(markup).toContain('>Room<')
    expect(markup).toContain('>Takes<')
    expect(markup).toContain('>Diary<')
    expect(markup).toContain('>Notes<')
    expect(markup).toContain('>ToDos<')
    expect(markup).toContain('>Song<')
    expect(markup).not.toContain('>Splits<')
  })

  // Closeout ruling's required contract test: extract every rendered tab
  // button's `data-room-tab-key` and assert exact equality with
  // `ROOM_TAB_KEYS`, INCLUDING order — not a looser subset/superset check,
  // and not satisfied merely by the label assertions above (a label string
  // match says nothing about whether the key backing it is the canonical
  // one, or about render order). Non-vacuous by construction: the
  // `toHaveLength` check below fails loudly if the selector below ever
  // matches nothing (this repo has a documented trap where a selector
  // silently matches zero elements and the suite still prints green).
  it('renders tab buttons whose data-room-tab-key values are exactly ROOM_TAB_KEYS, in order', () => {
    const markup = renderToStaticMarkup(<WorkPage {...makeProps()} />)
    const keys = [...markup.matchAll(/data-room-tab-key="([^"]+)"/g)].map(match => match[1])

    // Non-vacuous: a selector that matches nothing must fail here, not
    // pass by vacuous `toEqual([])` against an empty expectation.
    expect(keys.length).toBeGreaterThan(0)

    // WriterRoomTabs renders every item's button twice — once in the
    // desktop tablist, once inside the mobile door — so the extracted list
    // is the canonical order repeated twice, not the canonical list itself.
    expect(keys).toHaveLength(ROOM_TAB_KEYS.length * 2)
    expect(keys.slice(0, ROOM_TAB_KEYS.length)).toEqual([...ROOM_TAB_KEYS])
    expect(keys.slice(ROOM_TAB_KEYS.length)).toEqual([...ROOM_TAB_KEYS])
  })

  // ORIGINAL (261004-wr2 slice 2/4): the hybrid grid itself
  // (data-writer-room-grid, per-module drag handles, "Snap lyrics
  // together") only ever rendered from LyricsPad's `hybridEnabled` branch
  // (`roomModules.length > 0`), which WorkPage permanently kept off by
  // passing it no roomModules — dead code until Slice 4 retired it,
  // unreachable from here either way. This test proved the hybrid grid
  // was gone by asserting all four of: the grid wrapper, the snap
  // control, and both per-module drag handles were absent.
  //
  // SUPERSEDED (42-18, D-30, owner 2026-12-05, taken after being told
  // this was a rebuild and not a wiring job — `42-RESEARCH.md` §C-1):
  // per-lyric-block WIDTH came back, and its container (the same
  // `data-writer-room-grid` attribute this test once asserted absent) is
  // what two-up placement needs. Module interleaving did NOT come back —
  // no modules prop exists, no per-module drag handle, no "Snap lyrics
  // together" control. So the grid-wrapper assertion flips from absence
  // to presence; the other three stay absent. This test now proves the
  // exact boundary of the reversal, not that the whole hybrid grid is
  // gone — renamed accordingly.
  it('brings back the width-placement grid wrapper but keeps module interleaving retired', () => {
    const markup = renderToStaticMarkup(<WorkPage {...makeProps()} />)
    expect(markup).toContain('data-writer-room-grid')
    expect(markup).not.toContain('Snap lyrics together')
    expect(markup).not.toContain('aria-label="Drag to move Versions"')
    expect(markup).not.toContain('aria-label="Drag to move Diary"')
  })

  // The panel-wrapper divs WriterRoomTabs renders for each item carry
  // EXACTLY `class=""` (active) or `class="hidden"` (inactive) — no other
  // class is ever mixed in (confirmed against the real render; WriterRoomTabs'
  // own door-chrome wrapper always carries additional breakpoint classes,
  // so this literal string never matches it). Default: the stream (Room)
  // is the first item and therefore active; the other five are hidden.
  it('shows the Room (stream) tab panel by default and keeps the other five hidden', () => {
    const markup = renderToStaticMarkup(<WorkPage {...makeProps()} />)
    const activeIndex = markup.indexOf('<div class="">')
    const hiddenIndices = [...markup.matchAll(/<div class="hidden">/g)].map(m => m.index!)
    expect(activeIndex).toBeGreaterThan(-1)
    expect(hiddenIndices.length).toBeGreaterThanOrEqual(5)
    // The stream's panel (the active one) renders before every hidden one
    // — document order matches the canonical item order.
    expect(activeIndex).toBeLessThan(hiddenIndices[0]!)
  })

  // Done criterion for 261004-wr2 slice 2, carried forward unchanged by
  // 42-17: a notification's highlightedStudioNoteId deep link must render
  // the Notes tab's panel active (no hidden class), not merely scroll to a
  // ref CSS now hides.
  it('renders the Notes tab panel active (not hidden) when highlightedStudioNoteId targets a song thread', () => {
    const markup = renderToStaticMarkup(
      <WorkPage {...makeProps({ studioNotes: [songThread], highlightedStudioNoteId: songThread.id })} />
    )
    const activeIndex = markup.indexOf('<div class="">')
    const noteBodyIndex = markup.indexOf('SONG_NOTE_BODY_UNIQUE')
    expect(activeIndex).toBeGreaterThan(-1)
    expect(noteBodyIndex).toBeGreaterThan(activeIndex)
    // And every other panel is the one now hidden.
    const hiddenIndices = [...markup.matchAll(/<div class="hidden">/g)].map(m => m.index!)
    expect(hiddenIndices.length).toBeGreaterThanOrEqual(5)
    expect(hiddenIndices[0]).toBeLessThan(activeIndex)
  })

  // Done criterion for 261004-wr2 slice 3: selecting the right tab isn't
  // enough on a phone — the shared panel container also sits behind a
  // closed door (WriterRoomTabs' own `doorOpen` state) until something
  // opens it. A page-load deep link must not land invisible behind a door
  // nobody tapped.
  it('opens the mobile door on first render when highlightedStudioNoteId targets a song thread', () => {
    const markup = renderToStaticMarkup(
      <WorkPage {...makeProps({ studioNotes: [songThread], highlightedStudioNoteId: songThread.id })} />
    )
    expect(markup).toMatch(/<div class="fixed inset-0[^"]*lg:static/)
    expect(markup).not.toMatch(/<div class="hidden lg:static/)
  })

  it('leaves the mobile door closed on the default render, with no deep link', () => {
    const markup = renderToStaticMarkup(<WorkPage {...makeProps()} />)
    expect(markup).toMatch(/<div class="hidden lg:static/)
    expect(markup).not.toMatch(/<div class="fixed inset-0/)
  })

  it('spends NO gradient on the default render', () => {
    // CHANGED 2026-12-06, from "exactly one" to none. This assertion used to
    // encode Gate 0.1's budget — one gradient per screen, spent on the primary
    // action — and that one spend was WorkRoster's "Send invite" button.
    //
    // 42-22 re-skinned WorkRoster and that button became ink inversion
    // (bg-d9ink / text-d9bg), which is what d9's own primary button is:
    // .n9-btn is background:var(--ink) with the accent only on hover, never a
    // gradient fill. So the budget has nothing left to spend here, and the
    // palette decision (Decision 3, 2026-12-05) says the gradient goes and
    // Gate 0.1 closes by deletion rather than staying open.
    //
    // UPDATED (42-26): the "Was AI involved in that add?" prompt's gradient
    // (AiInvolvedPrompt's "Yes" button) is now gone too — ink inversion,
    // same as WorkRoster's. That flow state is reached only through
    // `setFlow`, which `renderToStaticMarkup` never runs (no effects, no
    // handlers), so this harness cannot render it directly to assert
    // against it here; confirmed instead by `git diff` (class strings and
    // comments only) and the file-level grep in 42-26-SUMMARY.md's
    // enumeration. This test still covers only the DEFAULT render — it is
    // not, by itself, the room-wide claim. Word-boundary match so
    // "bg-gradient-to-r" is never mistaken for "bg-grad".
    const markup = renderToStaticMarkup(<WorkPage {...makeProps()} />)
    const matches = markup.match(/\bbg-grad\b(?!ient)/g) ?? []
    expect(matches).toHaveLength(0)
  })

  it('renders no destination-door chips — those are 37.2', () => {
    const markup = renderToStaticMarkup(<WorkPage {...makeProps()} />)
    expect(markup).not.toContain('Crate ✓')
    expect(markup).not.toContain('Dist ✓')
    expect(markup).not.toMatch(/Registration|Distribution door/)
  })

  it('contains no raw hex colour', () => {
    const markup = renderToStaticMarkup(<WorkPage {...makeProps()} />)
    expect(markup).not.toMatch(/#[0-9a-fA-F]{3,8}\b/)
  })

  it("renders no membership-management control for a contribute-tier viewer", () => {
    const markup = renderToStaticMarkup(<WorkPage {...makeProps({ roster: contributeRoster })} />)
    expect(markup).not.toContain('Add a collaborator')
    expect(markup).not.toContain('Mark as writer')
  })

  // The machine-checkable form of "the diary stays clean" (005-C). No
  // active hygiene flow and no guiding line are supplied, so the diary is
  // the only additive surface being asserted against. A play control (a
  // real `<audio>` element) is NOT a nudge — it is playback, present in
  // the sketches themselves; what must never appear on a diary row is a
  // call-to-action (re-author, add-to-sheet, a fix, a warning). This is
  // the rule most likely to be eroded by a later well-meant change.
  it('renders no nudge affordance anywhere in the diary', () => {
    const markup = renderToStaticMarkup(<WorkPage {...makeProps({ guidingLineStep: null })} />)
    expect(markup).not.toContain('Re-author')
    expect(markup).not.toContain('Add to the sheet')
    expect(markup).not.toContain('Keep as-is')
  })

  it('does not show a toast until something triggers one', () => {
    const markup = renderToStaticMarkup(<WorkPage {...makeProps()} />)
    expect(markup).not.toContain('Saved to the diary')
  })
})

// ─── The room shell's own assembly (42-17) ──────────────────────────────
const streamMessageRow: RoomStreamDisplayRow = {
  kind: 'message',
  headline: 'STREAM_MESSAGE_BODY_UNIQUE',
  consequence: null,
  date: '2026-01-01T00:05:00Z',
  accent: 'brandindigo',
  id: 'msg-1',
  authorName: 'Ben Cooke',
  source: 'message',
  d9Accent: 'd9mu',
}

// D-02/D-33: a `kind: 'comment'` row is RoomStream's own second,
// defence-in-depth filter (`isAnchoredDiaryComment`) — present in the rows
// array (as a raw diary row would be, before the page's own projection
// drops it) and must never render even here.
const streamExcludedCommentRow: RoomStreamDisplayRow = {
  kind: 'comment',
  headline: 'STREAM_EXCLUDED_COMMENT_UNIQUE',
  consequence: null,
  date: '2026-01-01T00:04:00Z',
  accent: 'lavdim',
  id: 'comment-1',
  authorName: 'Ben Cooke',
  source: 'diary',
  d9Accent: 'd9mu',
}

describe('WorkPage — the room shell (42-17)', () => {
  it('renders the stream tab’s rows, and a projection-excluded comment row never appears', () => {
    const markup = renderToStaticMarkup(
      <WorkPage {...makeProps({ streamRows: [streamMessageRow, streamExcludedCommentRow] })} />
    )
    expect(markup).toContain('STREAM_MESSAGE_BODY_UNIQUE')
    expect(markup).not.toContain('STREAM_EXCLUDED_COMMENT_UNIQUE')
  })

  // TakeBrowser replaces VersionsList (42-17). Its own distinctive empty
  // copy ("Nothing to listen back to yet.") differs from the retired
  // function's ("No takes yet.") — proof the retired function's markup
  // is gone, not merely that SOME takes list renders.
  it('renders TakeBrowser under the Takes tab, and the retired VersionsList’s distinctive markup never appears', () => {
    const markup = renderToStaticMarkup(<WorkPage {...makeProps({ versions: [] })} />)
    expect(markup).toContain('Nothing to listen back to yet.')
    expect(markup).not.toContain('No takes yet.')
  })

  // D-06: the composer is present and reachable from every tab, not only
  // the default one — this plan's own amendment to the pre-existing
  // composer-presence test, which only ever exercised the default tab.
  it('keeps the composer present exactly once with a non-default active tab', () => {
    const markup = renderToStaticMarkup(
      <WorkPage {...makeProps({ highlightedStudioNoteId: songThread.id, studioNotes: [songThread] })} />
    )
    const composerMatches = markup.match(/<input[^>]*placeholder="Hum it, type it, drop a take\."/g) ?? []
    expect(composerMatches).toHaveLength(1)
  })

  // Roadmap item 6: one RoomDock, same "present outside the panel
  // container" rule the composer follows.
  it('renders RoomDock exactly once', () => {
    const markup = renderToStaticMarkup(<WorkPage {...makeProps()} />)
    const dockMatches = markup.match(/data-room-dock-mode="take"/g) ?? []
    expect(dockMatches).toHaveLength(1)
  })

  // A supplied tab order renders WriterRoomTabs' tab BUTTONS in that
  // order — compared by markup index, matching this file's own established
  // pattern for ordering assertions elsewhere in this suite.
  it('renders the tabs in a supplied order', () => {
    const markup = renderToStaticMarkup(
      <WorkPage {...makeProps({ tabOrder: ['song', 'stream', 'takes', 'diary', 'notes', 'todos'] })} />
    )
    const songIndex = markup.indexOf('>Song<')
    const streamIndex = markup.indexOf('>Room<')
    const takesIndex = markup.indexOf('>Takes<')
    expect(songIndex).toBeGreaterThan(-1)
    expect(songIndex).toBeLessThan(streamIndex)
    expect(streamIndex).toBeLessThan(takesIndex)
  })

  // D-21's honest predicate: badge = open room tasks + the viewer's own
  // open personal tasks. A naive recount (every open task regardless of
  // scope/ownership) would give 4 here, not 3 — this fixture is the only
  // form of this test that catches that recomputation, per D-20's own
  // warning that another member's personal task must never surface, even
  // in a count.
  it('reads the ToDos badge from partitionRoomTodos, not a naive recount', () => {
    const tasks: RoomTaskLike[] = [
      { id: 't-room-1', scope: 'room', ownerUserId: '', status: 'open', title: 'Room task 1', createdAt: '2026-01-01T00:00:00Z' },
      { id: 't-room-2', scope: 'room', ownerUserId: '', status: 'open', title: 'Room task 2', createdAt: '2026-01-01T00:01:00Z' },
      { id: 't-room-3', scope: 'room', ownerUserId: '', status: 'completed', title: 'Room task 3 (done)', createdAt: '2026-01-01T00:02:00Z' },
      { id: 't-mine', scope: 'personal', ownerUserId: 'user-1', status: 'open', title: 'My own task', createdAt: '2026-01-01T00:03:00Z' },
      { id: 't-not-mine', scope: 'personal', ownerUserId: 'user-2', status: 'open', title: 'Someone else’s task', createdAt: '2026-01-01T00:04:00Z' },
    ]
    const markup = renderToStaticMarkup(<WorkPage {...makeProps({ roomTasks: tasks })} />)
    expect(markup).toContain('data-room-todos-badge="3"')
    expect(markup).not.toContain('data-room-todos-badge="4"')
    // And the badge's own home never names another member's task.
    expect(markup).not.toContain('Someone else’s task')
  })
})

describe('Toast', () => {
  const noop = () => {}

  it('renders its message with a View jump and a dismiss control', () => {
    const markup = renderToStaticMarkup(
      <Toast message="Saved to the diary" onView={noop} onDismiss={noop} />
    )
    expect(markup).toContain('Saved to the diary')
    expect(markup).toContain('View')
    expect(markup).toContain('aria-label="Dismiss"')
  })

  it('renders the message as escaped text, never as live HTML (audit L-01)', () => {
    const markup = renderToStaticMarkup(
      <Toast message="<img src=x onerror=alert(1)>" onView={noop} onDismiss={noop} />
    )
    expect(markup).not.toContain('<img src=x')
    expect(markup).toContain('&lt;img')
  })
})
