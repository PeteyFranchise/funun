'use client'

import { useCallback } from 'react'
import { formatTrackTimestamp } from '@/lib/catalogue/version-comments'
import {
  activePlayerId,
  claimActivePlayer,
  isActivePlayer,
  releaseActivePlayer,
} from '@/lib/catalogue/take-transport'
import type { WorkVersion } from '@/types/catalogue'

// ─── RoomDock — the persistent transport bar, take mode only ──────────────
//
// Roadmap item 6, re-derived. `.planning/deliberations/2026-12-05-writers-room-
// 43-44-rederivation.md` reframes the musical counter (bars, tempo, metre, key)
// as a SECOND MODE of this dock, not a new element — one dock, two readouts.
// This file ships with exactly one legal mode value, 'take', so the discriminator
// below has room to grow without being dead generality today. Phase 43 adds
// 'song' and its bar/tempo/metre/key readout; Phase 44 supplies the data behind
// it. Rendering either readout now, with nothing wired to it, is the placeholder
// defect `WriterRoomTabs.tsx:20-22` exists to prevent — so this file renders
// neither.
export type RoomDockMode = 'take'

// ─── Ownership of play state ────────────────────────────────────────────────
// This component reads `activePlayerId()` / `isActivePlayer()` and calls
// `claimActivePlayer()` / `releaseActivePlayer()` from `take-transport.ts`,
// and does not mirror what is playing into local component state, a
// reducer, or a context provider. `take-transport.ts:107-123` is already the single-active-
// player authority for the whole room, and `releaseActivePlayer` is
// deliberately a no-op unless the caller's id currently holds the claim —
// written so a stale unmount can never steal the claim a different player
// took over after it. A dock that kept its own idea of "what is playing"
// would be a second authority, and two authorities is how one spacebar ends
// up toggling two things.

const DOCK_PLAYER_ID = 'room-dock'

export type RoomDockTake = Pick<WorkVersion, 'id' | 'label' | 'source' | 'duration_seconds'>

export function RoomDock({
  mode,
  take,
  onTogglePlay,
}: {
  /** Exactly one legal value in this phase. See the comment on `RoomDockMode`. */
  mode: RoomDockMode
  /** The room decides which take is current, not this component — see
   * `42-17-PLAN.md`, which wires this prop from the room's working take. */
  take: RoomDockTake | null
  onTogglePlay?: (take: RoomDockTake) => void
}) {
  const handleTogglePlay = useCallback(() => {
    if (!take) return
    if (isActivePlayer(DOCK_PLAYER_ID)) {
      releaseActivePlayer(DOCK_PLAYER_ID)
    } else {
      claimActivePlayer(DOCK_PLAYER_ID)
    }
    onTogglePlay?.(take)
  }, [take, onTogglePlay])

  const isPlaying = take !== null && isActivePlayer(DOCK_PLAYER_ID) && activePlayerId() === DOCK_PLAYER_ID

  return (
    <div
      role="group"
      aria-label="Playback"
      data-room-dock-mode={mode}
      className="sticky bottom-0 z-20 flex items-center gap-3 border-t border-d9hair bg-d9sf px-4 py-3"
    >
      {take ? (
        <>
          <button
            type="button"
            onClick={handleTogglePlay}
            aria-label={isPlaying ? 'Pause' : 'Play'}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-d9hair text-[12px] text-d9ink hover:border-d9ac"
          >
            {isPlaying ? '❙❙' : '▶'}
          </button>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[11px] font-semibold text-d9ink">{take.label ?? 'The working take'}</p>
            <p className="text-[9px] text-d9mu">
              {take.duration_seconds !== null ? formatTrackTimestamp(take.duration_seconds * 1000) : 'Length not known yet'}
            </p>
          </div>
        </>
      ) : (
        <p className="text-[11px] text-d9mu">No working take yet. Add one in Takes to play it here.</p>
      )}
    </div>
  )
}
