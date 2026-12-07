'use client'

import type { RoomTabKey } from '@/lib/catalogue/room-tab-order'

// ─── RoomHero — first visit, tiles that name their destination (D-08) ──
//
// Replaces ComposerCardEmptyState.tsx:100-154 for a work with no versions
// and no lyrics blocks. D-08 is two behaviours, and the second is the
// subtle one:
//   1. Each tile NAMES the tab its result will live in, in the tile's own
//      copy. A hum lands in Takes; writing lands in Lyrics. The room
//      teaches its own structure by being used.
//   2. Tapping a tile OPENS THE REAL ACTION IN PLACE and lights the
//      destination tab. The floor does not move under a first-time
//      visitor — the tile's callback both starts the action and selects
//      the tab, never one and then the other.
//
// `onTileActivate` carries both values the second behaviour needs in one
// payload — the action to start and the tab key to light — rather than
// two separate callbacks a caller could invoke out of order or drop one
// half of. `WriterRoomTabs` already accepts an `activeKey` override; the
// caller (WorkPage) is what wires the tab key to it, not this component.
//
// THREE TILES, NOT FOUR. The retired card offered Hum, Write lyrics, Add
// audio, and Note as four separate tiles. Add audio and Hum both resolve
// to the same destination (Takes), and this component's own test asserts
// "the number of tiles equals the number of distinct destinations" — a
// tile without a named destination must be visible as a failure, which
// only holds if no two tiles share one. So Add audio is folded into the
// Hum tile exactly as it always was for the capture-unsupported case
// (ComposerCardEmptyState's own primary action already did this), and Add
// audio stays reachable as its own, always-present affordance on
// RoomComposer instead (the truth this plan's frontmatter states outright:
// "Add audio is still reachable after the four-verb card is gone").
//
// `supportsCapture` carries the same degrade ComposerCardEmptyState
// performed: under static render (no MediaRecorder in this repo's node
// test environment) the first tile truthfully says upload rather than
// hum, same contract `WorkPage.test.tsx:396-400` already documents.
//
// Palette decision 3 (2026-12-05) retired the app's one-gradient-per-screen
// budget for this room — d9 has zero gradients (`grep -c gradient` against
// `d9.css` returns 0) and its own primary button is an ink inversion, not
// a fill. This hero carries NO gradient, unlike the component it replaces.
//
// No fetch. Every action is a callback prop.
//
// ── 2026-12-07 closeout fix: a checkable destination union ─────────────
// This type used to be a hand-written union (`'takes' | 'lyrics' | 'notes'`)
// with no link to `lib/catalogue/room-tab-order.ts`'s `ROOM_TAB_KEYS` — the
// single source of truth for which tabs exist. That drift is exactly what
// let `ROOM_TAB_KEYS` lose `lyrics` (correctly — it is a canvas, not a
// tab, see `WorkPage.tsx`'s `writerRoomTabItems` comment) without this
// file's tile ever failing to typecheck, even though it still named
// `lyrics` as a tab destination.
//
// `RoomHeroTabDestination` is `Extract<RoomTabKey, 'takes' | 'notes'>`
// instead of a second hand-typed union: if `takes` or `notes` is ever
// renamed or removed from `ROOM_TAB_KEYS`, this narrows and the tile below
// that still names the dropped literal fails to typecheck, instead of
// silently pointing at a tab that no longer exists. `lyrics` stays a
// hand-added member for exactly the one destination that is deliberately
// NOT a `RoomTabKey` — the persistent lyric canvas below the tab strip
// (`WorkPage.tsx`'s `<LyricsPad>` mount, after `<WriterRoomTabs>`, outside
// the panel container).
type RoomHeroTabDestination = Extract<RoomTabKey, 'takes' | 'notes'>

export type RoomHeroDestinationTab = RoomHeroTabDestination | 'lyrics'

export type RoomHeroActivation = {
  action: () => void
  tabKey: RoomHeroDestinationTab
}

export type RoomHeroProps = {
  onHumYourIdea: () => void
  onStartWithLyrics: () => void
  onNote: () => void
  /**
   * Same degrade as the primary tile: when this browser cannot record,
   * the primary tile routes here instead of offering a mic that will
   * never open.
   */
  onAddAudio: () => void
  supportsCapture: boolean
  /** Starts the tile's action and lights its destination tab, together. */
  onTileActivate: (activation: RoomHeroActivation) => void
}

type RoomHeroTile = {
  key: 'hum' | 'lyrics' | 'note'
  glyph: string
  label: string
  destinationLabel: string
  tabKey: RoomHeroDestinationTab
  action: () => void
}

export function RoomHero({
  onHumYourIdea,
  onStartWithLyrics,
  onNote,
  onAddAudio,
  supportsCapture,
  onTileActivate,
}: RoomHeroProps) {
  const tiles: RoomHeroTile[] = [
    supportsCapture
      ? { key: 'hum', glyph: '🎙', label: 'Hum it', destinationLabel: 'Lands in Takes', tabKey: 'takes', action: onHumYourIdea }
      : { key: 'hum', glyph: '⬆', label: 'Upload it', destinationLabel: 'Lands in Takes', tabKey: 'takes', action: onAddAudio },
    { key: 'lyrics', glyph: '✎', label: 'Write a line', destinationLabel: 'Opens the lyric canvas', tabKey: 'lyrics', action: onStartWithLyrics },
    { key: 'note', glyph: '💬', label: 'Leave a note', destinationLabel: 'Lands in Notes', tabKey: 'notes', action: onNote },
  ]

  return (
    <div className="rounded-[18px_18px_18px_4px] border border-d9hair bg-d9sf px-[22px] py-[22px] text-center">
      <b className="text-[15px] text-d9ink">Start your song</b>
      <p className="mx-auto mb-3 mt-[5px] max-w-[420px] text-[11px] text-d9mu">
        Hum a melody, write a line, or leave a note. Every one finds its own place in the room.
      </p>
      <div className="mx-auto grid max-w-[520px] grid-cols-3 gap-2">
        {tiles.map(tile => (
          <button
            key={tile.key}
            type="button"
            onClick={() => onTileActivate({ action: tile.action, tabKey: tile.tabKey })}
            className="flex flex-col items-center justify-center gap-[6px] rounded-[9px] border border-d9hair bg-d9bg px-[13px] py-[10px] text-[12px] font-semibold text-d9ink hover:border-d9ac2/50"
          >
            <span aria-hidden="true" className="text-[15px]">{tile.glyph}</span>
            <span>{tile.label}</span>
            <span className="text-[10px] font-normal text-d9mu">{tile.destinationLabel}</span>
          </button>
        ))}
      </div>
    </div>
  )
}

// ─── Manual-only behaviours (no jsdom in this repo, testEnvironment: 'node') ──
// 1. Tapping a tile.
// 2. The action opening in place (the hum capture flow, the lyrics scroll,
//    the note composer) rather than navigating away first.
// 3. The destination tab lighting at the moment the tile is tapped.
// 4. Whether the first visit reads as an invitation rather than a form, at
//    a real viewport with d9's type and spacing.
