import { renderToStaticMarkup } from 'react-dom/server'
import { LyricBlockCard } from './LyricBlockCard'

// No jsdom in this repo (testEnvironment: 'node') — asserted as static
// markup, same treatment as ComposerCard.test.tsx and DiaryFeed.test.tsx.

const noop = () => {}

describe('LyricBlockCard', () => {
  it('renders exactly the label it was passed', () => {
    const markup = renderToStaticMarkup(
      <LyricBlockCard
        label="Verse 2"
        text="City lights"
        isRepeat={false}
        author={{ initial: 'P', name: '@peterzora', isOwner: true }}
        vocalState="primary"
        singers={[]}
        onTextChange={noop}
        onAddSinger={noop}
        onDetach={noop}
        onRemove={noop}
      />
    )
    expect(markup).toContain('Verse 2')
  })

  it('offers a remove control labelled for the section, without a destructive confirm on first paint', () => {
    const markup = renderToStaticMarkup(
      <LyricBlockCard
        label="Verse 2"
        text="City lights"
        isRepeat={false}
        author={{ initial: 'P', name: '@peterzora', isOwner: true }}
        vocalState="primary"
        singers={[]}
        onTextChange={noop}
        onAddSinger={noop}
        onDetach={noop}
        onRemove={noop}
      />
    )
    expect(markup).toContain('aria-label="Remove Verse 2"')
    // The two-step confirm is state, not first paint — a stray render never
    // shows a live "Yes" that could delete on one click.
    expect(markup).not.toContain('Remove?')
  })

  it('renders the source text and the repeat badge, and suppresses the author affordance, on a linked repeat', () => {
    const markup = renderToStaticMarkup(
      <LyricBlockCard
        label="Chorus 2"
        text="Meet me at midnight, where the wrong feels right"
        isRepeat
        author={{ initial: 'P', name: '@peterzora', isOwner: true }}
        vocalState="primary"
        singers={[]}
        onTextChange={noop}
        onAddSinger={noop}
        onDetach={noop}
        onRemove={noop}
      />
    )
    expect(markup).toContain('Meet me at midnight, where the wrong feels right')
    expect(markup).toContain('↺ repeat')
    expect(markup).toContain('Detach to vary')
    // Suppressed — attribution stays with the original writer, not this row.
    expect(markup).not.toContain('@peterzora')
  })

  it('renders no singer affordance at all on an instrumental work', () => {
    const markup = renderToStaticMarkup(
      <LyricBlockCard
        label="Intro"
        text=""
        isRepeat={false}
        author={{ initial: 'P', name: null, isOwner: true }}
        vocalState="instrumental"
        singers={[]}
        onTextChange={noop}
        onAddSinger={noop}
        onDetach={noop}
        onRemove={noop}
      />
    )
    expect(markup).not.toContain('who sings this?')
    expect(markup).not.toContain('🎤')
  })

  it('renders two singer avatars for a duet', () => {
    const markup = renderToStaticMarkup(
      <LyricBlockCard
        label="Bridge"
        text="lines"
        isRepeat={false}
        author={null}
        vocalState="varies"
        singers={[
          { key: 's1', initial: 'P', name: 'Pete', isOwner: true },
          { key: 's2', initial: 'B', name: 'Ben', isOwner: false },
        ]}
        onTextChange={noop}
        onAddSinger={noop}
        onDetach={noop}
        onRemove={noop}
      />
    )
    // No writer badge here (author is null), so every performer-credit
    // avatar dot belongs to the singer cluster — exactly two for a duet.
    // Named for the credit the avatar represents (who performs), not its
    // colour — matched on the d9 people-accent avatar shell.
    const avatarMatches = markup.match(/rounded-full border border-d9sf bg-d9ac2\/20/g) ?? []
    expect(avatarMatches.length).toBe(2)
    expect(markup).toContain('Pete')
    expect(markup).toContain('Ben')
  })

  it('offers the "who sings this?" affordance when the singer cluster is empty and the work is not instrumental', () => {
    const markup = renderToStaticMarkup(
      <LyricBlockCard
        label="Verse 1"
        text="lines"
        isRepeat={false}
        author={{ initial: 'P', name: null, isOwner: true }}
        vocalState="primary"
        singers={[]}
        onTextChange={noop}
        onAddSinger={noop}
        onDetach={noop}
        onRemove={noop}
      />
    )
    expect(markup).toContain('who sings this?')
  })

  it('shows uncast vocal direction without presenting it as a singer avatar', () => {
    const markup = renderToStaticMarkup(
      <LyricBlockCard
        label="Chorus 1"
        text="Lift"
        isRepeat={false}
        author={{ initial: 'P', name: null, isOwner: true }}
        vocalState="varies"
        singers={[]}
        vocalDirection="A gospel choir"
        onTextChange={noop}
        onAddSinger={noop}
        onDetach={noop}
        onRemove={noop}
      />
    )

    expect(markup).toContain('Voice: A gospel choir')
    expect(markup).toContain('Assign performer')
    expect(markup).toContain('without replacing the direction')
    // The one remaining credit-avatar is the writer badge (the author
    // credit), not a performer — there is no singer here to render one.
    const avatarMatches = markup.match(/rounded-full border border-d9sf bg-d9ac2\/20/g) ?? []
    expect(avatarMatches).toHaveLength(1) // the writer badge only
  })

  it('offers section history only when the caller provides the recovery action', () => {
    const markup = renderToStaticMarkup(
      <LyricBlockCard
        label="Verse 1"
        text="lines"
        isRepeat={false}
        author={{ initial: 'P', name: null, isOwner: true }}
        vocalState="primary"
        singers={[]}
        onTextChange={noop}
        onOpenHistory={noop}
        onAddSinger={noop}
        onDetach={noop}
        onRemove={noop}
      />
    )
    expect(markup).toContain('Open recovery history for Verse 1')
    expect(markup).toContain('↶ History')
  })

  it('offers private section comments only when the caller provides the discussion action', () => {
    const markup = renderToStaticMarkup(
      <LyricBlockCard
        label="Chorus"
        text="Hook"
        isRepeat={false}
        author={{ initial: 'P', name: null, isOwner: true }}
        vocalState="primary"
        singers={[]}
        onTextChange={noop}
        onOpenComments={noop}
        onAddSinger={noop}
        onDetach={noop}
        onRemove={noop}
      />
    )
    expect(markup).toContain('Open comments for Chorus')
    expect(markup).toContain('Comments')
  })

  it('renders an unresolved count on the existing Comments control when the block has unresolved Studio Notes threads', () => {
    const markup = renderToStaticMarkup(
      <LyricBlockCard
        label="Chorus"
        text="Hook"
        isRepeat={false}
        author={{ initial: 'P', name: null, isOwner: true }}
        vocalState="primary"
        singers={[]}
        onTextChange={noop}
        onOpenComments={noop}
        unresolvedCommentCount={2}
        onAddSinger={noop}
        onDetach={noop}
        onRemove={noop}
      />
    )
    expect(markup).toContain('💬 Comments (2)')
    expect(markup).toContain('aria-label="Open comments for Chorus (2 unresolved)"')
  })

  it('renders the Comments control exactly as today when the block has no unresolved threads', () => {
    const markup = renderToStaticMarkup(
      <LyricBlockCard
        label="Chorus"
        text="Hook"
        isRepeat={false}
        author={{ initial: 'P', name: null, isOwner: true }}
        vocalState="primary"
        singers={[]}
        onTextChange={noop}
        onOpenComments={noop}
        onAddSinger={noop}
        onDetach={noop}
        onRemove={noop}
      />
    )
    expect(markup).toContain('💬 Comments<')
    expect(markup).not.toContain('💬 Comments (')
    expect(markup).toContain('aria-label="Open comments for Chorus"')
  })

  it('renders no Comments control — and so no marker — on a repeat block, even with unresolved threads', () => {
    const markup = renderToStaticMarkup(
      <LyricBlockCard
        label="Chorus 2"
        text="Hook"
        isRepeat
        author={{ initial: 'P', name: null, isOwner: true }}
        vocalState="primary"
        singers={[]}
        onTextChange={noop}
        onOpenComments={noop}
        unresolvedCommentCount={3}
        onAddSinger={noop}
        onDetach={noop}
        onRemove={noop}
      />
    )
    expect(markup).not.toContain('💬 Comments')
  })

  it('offers alternate lyrics with the pending count only on an original section', () => {
    const markup = renderToStaticMarkup(
      <LyricBlockCard
        label="Chorus"
        text="Hold on"
        isRepeat={false}
        author={{ initial: 'P', name: null, isOwner: true }}
        vocalState="primary"
        singers={[]}
        onTextChange={noop}
        onOpenSuggestions={noop}
        suggestionCount={2}
        onAddSinger={noop}
        onDetach={noop}
        onRemove={noop}
      />
    )
    expect(markup).toContain('Suggest alternate lyrics for Chorus')
    expect(markup).toContain('Alternates (2)')
  })

  // ─── Writer badge — a credit, not decoration (42-23) ────────────────
  // lyric_blocks.author_user_id is the fact that moves splits (migration
  // 135); these assertions name the badge for the credit it represents,
  // not its hue, and confirm it reads as attribution rather than as a
  // label on the card's own chrome.

  it("renders the collaborator's writer badge as a distinct credit (name + avatar), never the card's own chrome colour", () => {
    const markup = renderToStaticMarkup(
      <LyricBlockCard
        label="Verse 1"
        text="lines"
        isRepeat={false}
        author={{ initial: 'B', name: 'Ben Cooke', isOwner: false }}
        vocalState="primary"
        singers={[]}
        onTextChange={noop}
        onAddSinger={noop}
        onDetach={noop}
        onRemove={noop}
      />
    )
    // The collaborator's name renders beside their avatar — the thing
    // that actually distinguishes "not the owner," not a colour swap.
    expect(markup).toContain('Ben Cooke')
    // The credit avatar carries the people accent, distinct from the
    // card's own surface/hairline chrome (d9sf/d9hair without the accent).
    expect(markup).toMatch(/bg-d9ac2\/20[^"]*text-d9ac2/)
  })

  it("suppresses the writer badge entirely on a repeat — attribution never moves to the repeat row", () => {
    const markup = renderToStaticMarkup(
      <LyricBlockCard
        label="Chorus 2"
        text="Meet me at midnight"
        isRepeat
        author={{ initial: 'B', name: 'Ben Cooke', isOwner: false }}
        vocalState="primary"
        singers={[]}
        onTextChange={noop}
        onAddSinger={noop}
        onDetach={noop}
        onRemove={noop}
      />
    )
    expect(markup).not.toContain('Ben Cooke')
    expect(markup).not.toMatch(/bg-d9ac2\/20/)
  })

  // ─── Soft-lock states — unmistakably distinct (42-23) ────────────────
  // Two people editing the same block is a merge problem, not a colour
  // problem — 'mine' (emerald), 'acquiring' (muted), and 'other' (solid
  // amber) must never collide.

  it("renders the 'other is editing' soft-lock as the solid attention amber, distinct from 'mine' and 'acquiring'", () => {
    const markup = renderToStaticMarkup(
      <LyricBlockCard
        label="Verse 1"
        text="lines"
        isRepeat={false}
        author={null}
        vocalState="primary"
        singers={[]}
        lockState={{ state: 'other', holderName: 'Ben' }}
        onTextChange={noop}
        onAddSinger={noop}
        onDetach={noop}
        onRemove={noop}
      />
    )
    expect(markup).toContain('Ben is editing')
    expect(markup).toContain('text-amber-400')
    expect(markup).not.toContain('text-emerald-400')
  })

  it("renders the 'mine' soft-lock as the status triad's emerald, not the attention amber", () => {
    const markup = renderToStaticMarkup(
      <LyricBlockCard
        label="Verse 1"
        text="lines"
        isRepeat={false}
        author={null}
        vocalState="primary"
        singers={[]}
        lockState={{ state: 'mine', holderName: 'Me' }}
        onTextChange={noop}
        onAddSinger={noop}
        onDetach={noop}
        onRemove={noop}
      />
    )
    expect(markup).toContain('editing')
    expect(markup).toContain('text-emerald-400')
    expect(markup).not.toContain('text-amber-400')
  })

  it('contains no raw hex colour and no inline style attribute carrying one', () => {
    const markup = renderToStaticMarkup(
      <LyricBlockCard
        label="Outro"
        text="fade"
        isRepeat={false}
        author={{ initial: 'P', name: null, isOwner: true }}
        vocalState="primary"
        singers={[{ key: 's1', initial: 'P', name: null, isOwner: true }]}
        onTextChange={noop}
        onAddSinger={noop}
        onDetach={noop}
        onRemove={noop}
      />
    )
    expect(markup).not.toMatch(/#[0-9a-fA-F]{3,8}\b/)
    expect(markup).not.toMatch(/style="[^"]*#/)
  })
})
