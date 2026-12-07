'use client'

import { useEffect, useState } from 'react'
import type { CSSProperties } from 'react'
import type { SectionLockView } from '@/lib/catalogue/room-collaboration'
import type { WorkVocalState } from '@/types/catalogue'

// ─── The section card (sketch 006-A) ───────────────────────────────────
// Structure blocks: a grip, an uppercase indigo section label, a badge
// cluster, and the lyric body below a hairline divider. Presentational
// only — every action is a callback prop, this component performs no
// fetch and owns no debounce (LyricsPad.tsx debounces before it PATCHes).
//
// `label` comes from `deriveBlockNumerals()` (lib/catalogue/blocks.ts,
// plan 02) as a prop, never computed here — RENUMBERING RULE: a numeral
// is derived from position among same-type siblings, and a component that
// recomputed its own would diverge from the export and the diary the
// moment two same-type blocks are on screen at once.
//
// d9 role mapping (42-23) — reuses TimedTrackPlayer.tsx's header (42-21).
// This file carried six gradient usages (the two OWNER/COLLABORATOR
// gradient constants below, each defined once and referenced via one
// ternary at the avatar call site) — the most of any file in the room —
// and Decision 3 removes all of them. The avatar is now a solid fill, not
// a gradient: see WRITER BADGE STATE WALK below for why it lands on the
// people accent (d9ac2) for both the owner and a collaborator, uniformly,
// rather than inventing a second hue to keep the sketch's owner/
// collaborator colour split — d9 ships exactly two accents, and a writer
// credit is a people fact either way (lyric_blocks.author_user_id is the
// column migration 135 documents as "the fact that MOVES SPLITS"). The
// owner/collaborator distinction that mattered (whose name shows beside
// the avatar) survives unchanged in WriterBadge's own logic below — colour
// was never carrying that distinction, the conditional name text was.
//
// The primary action in this file (the "Remove" confirm's "Yes") is
// deliberately NOT ink-inverted — it is a destructive confirmation and
// keeps the rose status colour, the same triad (emerald/rose/amber) used
// everywhere else in this card. There is no gradient CTA in this
// component to convert to ink inversion; this file's "primary action" is
// the lock-state and remove-confirm chips, already resolved by the status
// triad.
//
// WRITER BADGE STATE WALK (42-23, owner credit, not decoration):
//   - owner, non-repeat: avatar only (AvatarDot), people accent (d9ac2).
//   - collaborator, non-repeat: name text (d9mu) + avatar (d9ac2) — the
//     name is what distinguishes "not the owner," never colour.
//   - repeat (either): WriterBadge is not rendered at all — attribution
//     stays with the source block (REPEAT RULE, line ~335-337 below,
//     unchanged by this pass). Confirmed by `!isRepeat && author &&
//     <WriterBadge author={author} />` just above the singer cluster.
//   - singer cluster avatars reuse the SAME AvatarDot, because a declared
//     singer is also a people fact (who performs), not a second category.
// Every state above keeps the avatar's fill (d9ac2/20 bg, d9ac2 text,
// bordered in the card's own surface token) visually distinct from the
// card's chrome (d9sf surface, d9hair hairlines, d9ink/d9mu text) — a
// reader sees the badge as an attribution, not as a label painted on the
// container.

export type LyricBlockAuthor = {
  /** One or two glyphs to show inside the avatar circle. */
  initial: string
  /** Display name, shown beside the avatar for a collaborator (sketch shows "Ben" beside Ben's avatar, nothing beside the owner's). */
  name: string | null
  /** Owner gets the indigo-to-fuchsia avatar; a collaborator gets the green-to-blue variant (sketch's `.av` vs `.av.b`). */
  isOwner: boolean
}

export type LyricBlockSinger = {
  key: string
  initial: string
  name: string | null
  isOwner: boolean
}

export type LyricBlockLockState = SectionLockView | { state: 'acquiring' }

export type LyricBlockCardProps = {
  /** The derived display label, e.g. "Verse 2", "Chorus" (lone), or a custom label — from `deriveBlockNumerals()`. Never computed here. */
  label: string
  /**
   * The text to render. For an ordinary block this is the block's own
   * `text`; for a linked repeat this is `resolveRepeat()`'s resolved text
   * — the source's words, never assembled or looked up by this component.
   */
  text: string
  /** True when this block links to another (REPEAT RULE). */
  isRepeat: boolean
  /**
   * The ✍ writer badge — automatic, whoever typed. Null when the block is
   * a repeat (attribution stays with the original writer, so this
   * component suppresses its own author affordance entirely rather than
   * showing a second, misleading claim) or when no author is known yet.
   */
  author: LyricBlockAuthor | null
  /** DEFAULT-PERFORMER RULE's three states. `instrumental` removes every who-sings affordance below, on every block — not cosmetic: an instrumental work's blocks are pure structure in producer vocabulary and there is nothing to ask. */
  vocalState: WorkVocalState
  /** The 🎤 declared singer cluster. Empty means "inherits the work's primary performer" for display — this component does not resolve that inheritance itself, it is handed the resolved list (or an empty one) by its caller. */
  singers: LyricBlockSinger[]
  /** Uncast creative direction, distinct from every named singer and credit. */
  vocalDirection?: string | null
  /** Fires on every keystroke in the (non-repeat) lyric body — LyricsPad debounces before it PATCHes. */
  onTextChange: (text: string) => void
  /** Text editing opens only after the server grants this tab a short section lease. */
  lockState?: LyricBlockLockState
  onBeginEdit?: () => void
  onTakeOver?: () => void
  /** LyricsPad flushes the pending save before releasing the lease. */
  onEndEdit?: () => void
  /** Opens immutable recovery points for this section. Linked repeats use their source's history instead. */
  onOpenHistory?: () => void
  /** Opens the private creative discussion attached to this original section. */
  onOpenComments?: () => void
  /** Opens non-destructive alternate lyric proposals for this original section. */
  onOpenSuggestions?: () => void
  /** Pending proposals only; historical accepted/declined suggestions stay inside the panel. */
  suggestionCount?: number
  /** Unresolved Studio Note threads anchored to this block. Mirrors `suggestionCount`'s shape and placement. */
  unresolvedCommentCount?: number
  /** "＋🎤 who sings this?" — opens the singer picker. Owned entirely by the caller. */
  onAddSinger: () => void
  /** "Detach to vary" — copy-on-write, only ever shown on a repeat. */
  onDetach: () => void
  /**
   * Remove this section entirely (DELETE). The card confirms in place
   * first whenever the block still holds words — an empty just-added
   * block, or a repeat (whose words live on its source), removes on a
   * single click, so clearing out spare sections stays one tap while a
   * written verse is never lost to a stray click.
   */
  onRemove: () => void
  /** dnd-kit's `setNodeRef` for the sortable wrapper, forwarded from LyricsPad. */
  containerRef?: (node: HTMLDivElement | null) => void
  /** dnd-kit's transform/transition style, forwarded from LyricsPad. */
  containerStyle?: CSSProperties
  /** dnd-kit's `setActivatorNodeRef`, applied to the grip button so only the grip (not the whole card) starts a drag. */
  dragHandleRef?: (node: HTMLButtonElement | null) => void
  /**
   * dnd-kit's `DraggableAttributes`/`SyntheticListenerMap`, spread onto
   * the grip button as-is. Typed as `object` (not dnd-kit's own types)
   * so this component stays framework-decoupled — it just spreads
   * whatever LyricsPad's `useSortable()` call hands it.
   */
  dragHandleAttributes?: object
  dragHandleListeners?: object
  isDragging?: boolean
  /** Personal presentation width in the hybrid room; never changes lyric content or song order. */
  layoutWidth?: 'full' | 'half'
  onToggleLayoutWidth?: () => void
}

// `isOwner` no longer selects a colour (see the WRITER BADGE STATE WALK
// above) — the owner/collaborator distinction that matters is the name
// text beside the avatar, which WriterBadge still branches on below. The
// prop is dropped here rather than kept-but-unused, per noUnusedParameters.
function AvatarDot({ initial, name }: { initial: string; name: string | null }) {
  return (
    <span
      title={name ?? undefined}
      className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-d9sf bg-d9ac2/20 text-[9px] font-extrabold text-d9ac2"
    >
      {initial}
    </span>
  )
}

function WriterBadge({ author }: { author: LyricBlockAuthor }) {
  return (
    <span className="flex items-center gap-1">
      {!author.isOwner && author.name && <span className="text-[11px] text-d9mu">{author.name}</span>}
      <AvatarDot initial={author.initial} name={author.name} />
    </span>
  )
}

function SingerCluster({
  singers,
  vocalDirection,
  onAddSinger,
}: {
  singers: LyricBlockSinger[]
  vocalDirection: string | null
  onAddSinger: () => void
}) {
  if (singers.length === 0 && !vocalDirection) {
    return (
      <button
        type="button"
        onClick={onAddSinger}
        className="whitespace-nowrap text-[11px] text-d9mu hover:text-d9ink"
      >
        ＋🎤 who sings this?
      </button>
    )
  }

  if (singers.length === 0 && vocalDirection) {
    return (
      <span className="flex max-w-[250px] items-center gap-2">
        <span className="truncate text-[10.5px] text-d9mu">Voice: {vocalDirection}</span>
        <button
          type="button"
          onClick={onAddSinger}
          aria-label={`Assign a performer without replacing the direction: ${vocalDirection}`}
          className="shrink-0 whitespace-nowrap text-[10px] font-semibold text-d9ink hover:opacity-70"
        >
          Assign performer
        </button>
      </span>
    )
  }

  return (
    <button
      type="button"
      onClick={onAddSinger}
      aria-label="Edit this section's vocal plan"
      className="flex max-w-[210px] items-center gap-2 text-left text-[10.5px] text-d9mu hover:text-d9ink"
    >
      {singers.length > 0 && (
        <span className="flex shrink-0 items-center -space-x-1.5">
          {singers.map(singer => (
            <AvatarDot key={singer.key} initial={singer.initial} name={singer.name} />
          ))}
        </span>
      )}
      {vocalDirection && <span className="truncate">Voice: {vocalDirection}</span>}
    </button>
  )
}

export function LyricBlockCard({
  label,
  text,
  isRepeat,
  author,
  vocalState,
  singers,
  vocalDirection = null,
  onTextChange,
  lockState = { state: 'available' },
  onBeginEdit,
  onTakeOver,
  onEndEdit,
  onOpenHistory,
  onOpenComments,
  onOpenSuggestions,
  suggestionCount = 0,
  unresolvedCommentCount = 0,
  onAddSinger,
  onDetach,
  onRemove,
  containerRef,
  containerStyle,
  dragHandleRef,
  dragHandleAttributes,
  dragHandleListeners,
  isDragging,
  layoutWidth = 'full',
  onToggleLayoutWidth,
}: LyricBlockCardProps) {
  const showSingerAffordance = vocalState !== 'instrumental'
  const [confirmingRemove, setConfirmingRemove] = useState(false)
  const [confirmingTakeover, setConfirmingTakeover] = useState(false)

  useEffect(() => {
    if (lockState.state !== 'other') setConfirmingTakeover(false)
  }, [lockState.state])
  // Confirm only when there are words to lose. An empty just-added block or
  // a repeat (its words live on the source) removes on a single click.
  const removeNeedsConfirm = !isRepeat && text.trim().length > 0

  return (
    <div
      ref={containerRef}
      style={containerStyle}
      className={`mb-[9px] overflow-hidden rounded-[11px] border bg-d9sf transition-shadow ${
        isDragging ? 'border-d9ac/60 shadow-2xl' : 'border-d9hair'
      }`}
    >
      <div className="flex items-center gap-2 border-b border-d9hair px-3 py-2">
        <button
          ref={dragHandleRef}
          {...dragHandleAttributes}
          {...dragHandleListeners}
          type="button"
          aria-label={`Drag to reorder ${label}`}
          className="cursor-grab text-[13px] text-d9mu hover:text-d9ink active:cursor-grabbing"
        >
          ⠿
        </button>
        <span className="text-[11px] font-bold uppercase tracking-[.08em] text-d9ink">{label}</span>
        {onToggleLayoutWidth && (
          <button
            type="button"
            onClick={onToggleLayoutWidth}
            aria-label={layoutWidth === 'full' ? `Make ${label} half width` : `Make ${label} full width`}
            title={layoutWidth === 'full' ? 'Place beside another item' : 'Make full width'}
            className="rounded-full border border-d9hair px-2 py-0.5 text-[9px] font-semibold text-d9mu hover:border-d9ink hover:text-d9ink"
          >
            {layoutWidth === 'full' ? '½ width' : '↔ full'}
          </button>
        )}
        {isRepeat && (
          <span
            title="A linked repeat — editing the source updates every repeat"
            className="rounded-full bg-d9mu/10 px-[7px] py-[1px] text-[10px] font-semibold text-d9mu"
          >
            ↺ repeat
          </span>
        )}
        {/* SOFT-LOCK STATES (42-23) — three states that must stay
            unmistakably distinct, because two people editing the same
            block is a merge problem, not a colour problem: 'mine' is the
            status triad's emerald (you hold the lease); 'acquiring' is
            the muted token (a brief, automatic in-between, not yet a
            status); 'other' is the SOLID amber attention colour — a
            condition the song found and is telling you about, never the
            dashed "mode you turned on" amber. */}
        {!isRepeat && lockState.state === 'mine' && (
          <span className="rounded-full bg-emerald-400/10 px-[7px] py-[1px] text-[10px] font-semibold text-emerald-400">
            You&apos;re editing
          </span>
        )}
        {!isRepeat && lockState.state === 'acquiring' && (
          <span className="rounded-full bg-d9mu/10 px-[7px] py-[1px] text-[10px] font-semibold text-d9mu">
            Reserving…
          </span>
        )}
        {!isRepeat && lockState.state === 'other' && (
          <span className="rounded-full bg-amber-400/10 px-[7px] py-[1px] text-[10px] font-semibold text-amber-400">
            {lockState.holderName} is editing
          </span>
        )}
        <span className="ml-auto flex items-center gap-[10px]">
          {!isRepeat && onOpenSuggestions && (
            <button
              type="button"
              onMouseDown={event => event.preventDefault()}
              onClick={onOpenSuggestions}
              aria-label={`Suggest alternate lyrics for ${label}`}
              className="whitespace-nowrap text-[10px] font-semibold text-d9ink hover:opacity-70"
            >
              ⇄ Alternates{suggestionCount > 0 ? ` (${suggestionCount})` : ''}
            </button>
          )}
          {!isRepeat && onOpenComments && (
            <button
              type="button"
              onMouseDown={event => event.preventDefault()}
              onClick={onOpenComments}
              aria-label={`Open comments for ${label}${unresolvedCommentCount > 0 ? ` (${unresolvedCommentCount} unresolved)` : ''}`}
              className="whitespace-nowrap text-[10px] font-semibold text-d9mu hover:text-d9ink"
            >
              💬 Comments{unresolvedCommentCount > 0 ? ` (${unresolvedCommentCount})` : ''}
            </button>
          )}
          {!isRepeat && onOpenHistory && (
            <button
              type="button"
              onMouseDown={event => event.preventDefault()}
              onClick={onOpenHistory}
              aria-label={`Open recovery history for ${label}`}
              className="whitespace-nowrap text-[10px] font-semibold text-d9mu hover:text-d9ink"
            >
              ↶ History
            </button>
          )}
          {/* REPEAT RULE: attribution stays with the original writer — a
              repeat block never shows its own author affordance, which
              would otherwise read as a second, false authorship claim. */}
          {!isRepeat && author && <WriterBadge author={author} />}
          {showSingerAffordance && (
            <SingerCluster
              singers={singers}
              vocalDirection={vocalDirection}
              onAddSinger={onAddSinger}
            />
          )}
        </span>
        {/* Remove — far right, kept apart from the identity badges. The
            two-step confirm below only appears for a block that still
            holds words (removeNeedsConfirm), so spare empty sections
            clear on a single tap. */}
        {confirmingRemove ? (
          <span className="flex items-center gap-[7px] text-[11px]">
            <span className="text-d9mu">Remove?</span>
            <button
              type="button"
              onClick={onRemove}
              className="font-semibold text-rose-400 hover:text-rose-300"
            >
              Yes
            </button>
            <button
              type="button"
              onClick={() => setConfirmingRemove(false)}
              className="text-d9mu hover:text-d9ink"
            >
              Cancel
            </button>
          </span>
        ) : (
          <button
            type="button"
            onClick={() => (removeNeedsConfirm ? setConfirmingRemove(true) : onRemove())}
            aria-label={`Remove ${label}`}
            title="Remove this section"
            className="text-[13px] leading-none text-d9mu hover:text-rose-400"
          >
            ✕
          </button>
        )}
      </div>

      {isRepeat ? (
        // A linked repeat's own text is never editable here — its words
        // come from the source block. Dimmed to read as "borrowed," per
        // the sketch's repeat treatment.
        <div className="whitespace-pre-line px-[14px] py-[11px] text-[14px] leading-[1.85] text-d9mu">{text}</div>
      ) : (
        <>
          {lockState.state === 'other' && (
            <div className="mx-[14px] mt-[10px] rounded-[9px] border border-amber-400/30 bg-amber-400/[.06] px-3 py-2">
              <p className="text-[11px] text-amber-300">
                {lockState.holderName} is editing {label}. {onOpenSuggestions
                  ? 'You can wait, suggest an alternate, or intentionally take over.'
                  : 'You can wait or intentionally take over.'}
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                {onOpenSuggestions && (
                  <button
                    type="button"
                    onClick={onOpenSuggestions}
                    className="text-[10px] font-semibold text-d9ink hover:opacity-70"
                  >
                    Suggest an alternate
                  </button>
                )}
                {confirmingTakeover ? (
                  <>
                    <span className="text-[10px] text-d9mu">This may interrupt their edit.</span>
                    <button
                      type="button"
                      onClick={onTakeOver}
                      className="text-[10px] font-semibold text-amber-400 hover:text-d9ink"
                    >
                      Take over anyway
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmingTakeover(false)}
                      className="text-[10px] text-d9mu hover:text-d9ink"
                    >
                      Cancel
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmingTakeover(true)}
                    className="text-[10px] font-semibold text-amber-400 hover:text-d9ink"
                  >
                    Take over editing
                  </button>
                )}
              </div>
            </div>
          )}
          <textarea
            value={text}
            onChange={event => onTextChange(event.target.value)}
            onFocus={() => {
              if (lockState.state === 'available') onBeginEdit?.()
            }}
            onBlur={() => {
              if (lockState.state === 'mine') onEndEdit?.()
            }}
            readOnly={lockState.state !== 'mine'}
            aria-readonly={lockState.state !== 'mine'}
            rows={Math.max(2, text.split('\n').length)}
            className={`w-full resize-none whitespace-pre-line bg-transparent px-[14px] py-[11px] text-[14px] leading-[1.85] outline-none placeholder:text-d9mu ${
              lockState.state === 'mine' ? 'text-d9ink' : 'cursor-default text-d9ink'
            }`}
            placeholder="Start writing…"
          />
        </>
      )}

      {isRepeat && (
        <div className="border-t border-d9hair px-[14px] py-[7px]">
          <button type="button" onClick={onDetach} className="text-[11px] text-d9mu hover:text-d9ink">
            Detach to vary
          </button>
        </div>
      )}
    </div>
  )
}
