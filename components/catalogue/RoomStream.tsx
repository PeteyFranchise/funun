'use client'

import { useEffect, useId, useRef, useState } from 'react'
import type { RoomStreamRow } from '@/lib/catalogue/room-stream'
import { isAnchoredDiaryComment } from '@/lib/catalogue/room-stream'
import { claimActivePlayer, releaseActivePlayer, isActivePlayer } from '@/lib/catalogue/take-transport'

// ─── RoomStream — the Room tab, rendered in d9's conversation language ──
//
// D-01: the stream IS the feed. This component performs NO fetch and NO
// projection — `lib/catalogue/room-stream.ts`'s `projectRoomStream()`
// already decided what a row is and in what order; every row here
// arrives already mapped, and every mutation (deleting a message) is a
// callback prop. That is `DiaryFeed.tsx`'s and `LyricsPad.tsx`'s shared
// discipline, and it is what makes this component testable at all in a
// repo with no jsdom (`testEnvironment: 'node'`) — a pure render of
// server-shaped props needs nothing mounted to assert against.
//
// D-02 / D-33, LOCKED TWICE: `isAnchoredDiaryComment()` already drops
// every `kind: 'comment'` row inside the projection module, before this
// component ever sees it. `isCommentRow()` below is NOT redundant with
// that — it is the second, defence-in-depth statement of the same
// promise, in the same shape D-20's file header insists on for task
// scope: "this filter is the second ... statement of the same promise,
// and it must never be the ONLY statement of it." If a future caller
// ever hands this component a raw row that skipped the projection, a
// lyric comment still never renders into the Room.
//
// THE THREAD COLUMN IS ~521px, AND THAT IS LOAD-BEARING (D-29). The
// derivation, from `private/bench/r42/all.html:23-26`: d9 renders the
// thread in the hero's right column of a 1200px container with 24px
// padding on each side (1200 - 48 = 1152px of content), split 1.05fr to
// 0.95fr with a 56px gap (1152 - 56 = 1096px split 1.05:0.95, giving the
// right column roughly 1096 * 0.95 / 2 ≈ 521px). Build it wider and the
// 32px avatars read too small — the defect the first mockup actually
// shipped. `THREAD_MAX_WIDTH` below is that number; do not "round it up"
// without re-deriving it.
//
// FOUR ROW SHAPES, each decided by what the row already carries rather
// than any flag this component invents:
//   - a `message` row, by someone else           -> MessageBubble (left)
//   - a `message` row, authored by the viewer     -> MessageBubble (right)
//   - a `version` diary row                       -> VoiceNoteBubble
//   - everything else (diary, task)                -> SystemPill
// "Own message" is read off `d9Accent`, never a prop the caller invents:
// `resolveD9Accent()` (`room-stream.ts` D-27) returns `'d9ac2'` for a
// message row ONLY when its author is the viewer, and for no other
// `message`-kind row — so `row.kind === 'message' && row.d9Accent ===
// 'd9ac2'` is a safe, already-computed signal, not a re-derivation.
//
// PLAYBACK goes through `lib/catalogue/take-transport.ts`'s single
// active-player registry, and ONLY through it — no React context, no
// local play-state hook. `releaseActivePlayer` is a no-op unless the id
// currently holds, which is what stops a stale unmount from stealing the
// claim of whichever player took over after it; re-implementing that
// locally would silently reopen the one-spacebar-toggles-every-take bug
// that registry exists to close.
//
// NO RAW-HTML-INJECTING RENDER ESCAPE HATCH, ANYWHERE IN THIS FILE —
// checked by this plan's own done criteria via a grep that must find
// nothing, which is why neither the hatch's name nor the Markdown
// renderer's package name is spelled out in this comment. React escapes
// by default and a message body (`row.headline` for a `message` row) is
// untrusted text typed by another member. That Markdown renderer is a
// dependency elsewhere in this repo and must NOT be pointed at a chat
// body here without an explicit allow-list decision nobody has taken.

/**
 * `RoomStreamRow` plus the one field the projection module does not, and
 * should not, carry: a `version` row's waveform peaks. This mirrors
 * `DiaryFeedEntry`'s own pattern (`DiaryFeed.tsx:87-94`) of extending the
 * pure projection's view type with fields the PAGE merges on after
 * signing/reading — `room-stream.ts`'s header is explicit that passing a
 * richer row than its own loose input types is always fine, and this is
 * that same looseness applied on the way out. Absent → the waveform
 * renders with no played/unplayed split, just empty bars.
 */
export type RoomStreamDisplayRow = RoomStreamRow & {
  peaks?: number[] | null
}

export type RoomStreamProps = {
  rows: RoomStreamDisplayRow[]
  /** Absent -> no delete affordance renders on any row, including the viewer's own. */
  onDeleteMessage?: (id: string) => void
}

// D-29 — see the file header for the full derivation. The number is
// spent directly as `max-w-[521px]` on the root element below, since
// Tailwind's arbitrary-value classes must be literal at build time and
// cannot be interpolated from a constant.

function isCommentRow(row: RoomStreamDisplayRow): boolean {
  return isAnchoredDiaryComment(row.kind)
}

function initialsFor(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

function formatRowTime(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
}

function formatDuration(seconds: number | null | undefined): string {
  if (seconds == null || !Number.isFinite(seconds)) return '0:00'
  const total = Math.max(0, Math.round(seconds))
  const m = Math.floor(total / 60)
  const s = total % 60
  return `${m}:${s.toString().padStart(2, '0')}`
}

function Avatar({ name }: { name: string }) {
  return (
    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-d9hair bg-d9sf text-[11px] font-semibold text-d9ink">
      {initialsFor(name)}
    </div>
  )
}

function RowMeta({ name, date }: { name: string; date: string }) {
  return (
    <div className="flex items-center gap-[6px] text-[11px] text-d9mu">
      <span className="font-semibold text-d9ink">{name}</span>
      <time dateTime={date}>{formatRowTime(date)}</time>
    </div>
  )
}

// ─── Delete affordance — the viewer's own message only ──────────────────
// Direct manipulation of the viewer's own content, the same category
// DiaryFeed.tsx's NoteRemoveControl is — not a nudge, never on a row the
// viewer did not author. Two-step confirm, same shape as that control.

function DeleteAffordance({ id, onDelete }: { id: string; onDelete: (id: string) => void }) {
  const [confirming, setConfirming] = useState(false)
  if (confirming) {
    return (
      <span className="text-[11px]">
        <span className="text-d9mu">Remove?</span>{' '}
        <button type="button" onClick={() => onDelete(id)} className="font-semibold text-rose-400 hover:text-rose-300">
          Yes
        </button>{' '}
        <button type="button" onClick={() => setConfirming(false)} className="text-d9mu hover:text-d9ink">
          Cancel
        </button>
      </span>
    )
  }
  return (
    <button type="button" onClick={() => setConfirming(true)} className="text-[11px] text-d9mu hover:text-rose-400">
      Remove
    </button>
  )
}

// ─── A message bubble — left for someone else, right (mirrored) for you ─

function MessageBubble({
  row,
  isOwn,
  onDelete,
}: {
  row: RoomStreamDisplayRow
  isOwn: boolean
  onDelete?: (id: string) => void
}) {
  // D-28: 22px radius, one 4px tail corner. Mirrored for your own bubble
  // (tail bottom-right) vs. someone else's (tail bottom-left).
  const bubbleClass = isOwn
    ? 'rounded-[22px_22px_4px_22px] border border-d9ac2/[0.18] bg-d9ac2/[0.08] px-[18px] py-[14px] text-[15px] leading-[1.5] text-d9ink'
    : 'rounded-[22px_22px_22px_4px] border border-d9hair bg-d9sf px-[18px] py-[14px] text-[15px] leading-[1.5] text-d9ink'

  return (
    <div className={`flex items-end gap-[10px] ${isOwn ? 'flex-row-reverse' : ''}`}>
      <Avatar name={row.authorName} />
      <div className={`flex max-w-[86%] flex-col gap-[4px] ${isOwn ? 'items-end' : 'items-start'}`}>
        <RowMeta name={row.authorName} date={row.date} />
        <div className={bubbleClass}>{row.headline}</div>
        {isOwn && onDelete && <DeleteAffordance id={row.id} onDelete={onDelete} />}
      </div>
    </div>
  )
}

// ─── A voice note — min-width 210px, play + waveform + duration ─────────

function VoiceNoteBubble({ row }: { row: RoomStreamDisplayRow }) {
  const playerId = useId()
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const [isPlaying, setIsPlaying] = useState(false)
  const [progress, setProgress] = useState(0)

  useEffect(() => {
    return () => releaseActivePlayer(playerId)
  }, [playerId])

  function togglePlay() {
    const audio = audioRef.current
    if (!audio) return
    if (isActivePlayer(playerId) && !audio.paused) {
      audio.pause()
      return
    }
    claimActivePlayer(playerId)
    audio.play().catch(() => {})
  }

  function handleTimeUpdate() {
    const audio = audioRef.current
    if (!audio || !audio.duration) return
    setProgress(audio.currentTime / audio.duration)
  }

  const peaks = row.peaks ?? []
  const playedBars = Math.round(progress * peaks.length)

  return (
    <div className="flex items-end gap-[10px]">
      <Avatar name={row.authorName} />
      <div className="flex max-w-[86%] flex-col gap-[4px]">
        <RowMeta name={row.authorName} date={row.date} />
        <div className="flex min-w-[210px] items-center gap-[12px] rounded-[22px_22px_22px_4px] border border-d9hair bg-d9sf px-[18px] py-[14px]">
          {row.playbackUrl && (
            <button
              type="button"
              onClick={togglePlay}
              aria-label={isPlaying ? 'Pause' : 'Play'}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-d9ac text-d9bg"
            >
              {isPlaying ? '❙❙' : '▶'}
            </button>
          )}
          <div className="flex h-[28px] flex-1 items-end gap-[2px]" aria-hidden="true">
            {peaks.map((peak, i) => (
              <span
                key={i}
                className={`min-w-[2px] flex-1 rounded-[2px] ${i < playedBars ? 'bg-d9ac' : 'bg-theme-wave-unplayed'}`}
                style={{ height: `${Math.max(8, Math.min(100, peak))}%` }}
              />
            ))}
          </div>
          <span className="tnum shrink-0 text-[11px] text-d9mu">{formatDuration(row.playbackDurationSeconds)}</span>
          {row.playbackUrl && (
            <audio
              ref={audioRef}
              src={row.playbackUrl}
              className="hidden"
              onPlay={() => setIsPlaying(true)}
              onPause={() => setIsPlaying(false)}
              onEnded={() => {
                setIsPlaying(false)
                releaseActivePlayer(playerId)
              }}
              onTimeUpdate={handleTimeUpdate}
            />
          )}
        </div>
      </div>
    </div>
  )
}

// ─── A system pill — centred, tabular numerals for split percentages ────

function SystemPill({ row }: { row: RoomStreamDisplayRow }) {
  const text = row.consequence ? `${row.headline} · ${row.consequence}` : row.headline
  return (
    <div className="flex justify-center">
      {/* `.tnum` is globals.css's existing tabular-nums helper — reused,
          never redeclared, per this plan's instruction. */}
      <span className="tnum rounded-full border border-d9hair px-[12px] py-[5px] text-[12px] text-d9mu">{text}</span>
    </div>
  )
}

// ─── One row, dispatched by shape ────────────────────────────────────────

function RoomStreamRowView({
  row,
  onDeleteMessage,
}: {
  row: RoomStreamDisplayRow
  onDeleteMessage?: (id: string) => void
}) {
  if (row.kind === 'message') {
    const isOwn = row.d9Accent === 'd9ac2'
    return <MessageBubble row={row} isOwn={isOwn} onDelete={onDeleteMessage} />
  }
  if (row.kind === 'version') {
    return <VoiceNoteBubble row={row} />
  }
  return <SystemPill row={row} />
}

// ─── RoomStream ──────────────────────────────────────────────────────────

export function RoomStream({ rows, onDeleteMessage }: RoomStreamProps) {
  const visible = rows.filter(row => !isCommentRow(row))
  return (
    <div className="mx-auto grid max-w-[521px] gap-[14px] px-4 py-[18px]">
      {visible.map(row => (
        <RoomStreamRowView key={row.id} row={row} onDeleteMessage={onDeleteMessage} />
      ))}
    </div>
  )
}
