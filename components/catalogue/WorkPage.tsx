'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { RoomComposer } from './RoomComposer'
import { RoomHero, type RoomHeroActivation, type RoomHeroDestinationTab } from './RoomHero'
import { GuidingLine } from './GuidingLine'
import { DiaryFeed, type DiaryFeedEntry } from './DiaryFeed'
import { WorkHeader } from './WorkHeader'
import { WorkRoster, type WorkRosterMember } from './WorkRoster'
import { LyricsPad, type LyricsPadBlock } from './LyricsPad'
import { WriterRoomTabs, type WriterRoomTabItem } from './WriterRoomTabs'
import { LyricCommentsPanel } from './LyricCommentsPanel'
import { LyricSuggestionPanel } from './LyricSuggestionPanel'
import { LyricHistoryPanel } from './LyricHistoryPanel'
import { HumCaptureButton } from './HumCaptureButton'
import { HumFirstMoment } from './HumFirstMoment'
import { ReauthorPrompt } from './ReauthorPrompt'
import { AiEntryFlow, type AiEntryFlowResult } from './AiEntryFlow'
import { WriterRoomPresence, type WriterRoomLiveHandle } from './WriterRoomPresence'
import { SongPassportPanel } from './SongPassportPanel'
import { SingerPicker } from './SingerPicker'
import { ExistingTakePicker } from './ExistingTakePicker'
import { VersionComparisonPanel, type ComparableVersion } from './VersionComparisonPanel'
import { RecordOverBeatStudio } from './RecordOverBeatStudio'
import { ReturnedMixReviewCard, type ReturnedMixReviewItem } from './ReturnedMixReviewCard'
import { ProducerHandoffTimeline, type ProducerHandoffTimelineItem } from './ProducerHandoffTimeline'
import { LyricLiftPanel } from './LyricLiftPanel'
import { StudioNotes } from './StudioNotes'
import { RoomStream, type RoomStreamDisplayRow } from './RoomStream'
import { TakeBrowser } from './TakeBrowser'
import { RoomTodos, type RoomTodosToggleResult } from './RoomTodos'
import { RoomDock, type RoomDockTake } from './RoomDock'
import { WriterRoomSongPanel } from './WriterRoomSongPanel'
import { partitionRoomTodos, type RoomTaskLike, type RoomTaskStatus } from '@/lib/catalogue/room-todos'
import { ROOM_TAB_ORDER_VERSION } from '@/lib/catalogue/room-tab-order'
import { pickSupportedMimeType } from '@/lib/catalogue/hum-capture'
import { AUDIO_FILE_ACCEPT } from '@/lib/catalogue/audio-mime'
import { uploadWorkVersion } from '@/lib/catalogue/version-upload-client'
import { deriveBlockNumerals } from '@/lib/catalogue/blocks'
import {
  countUnresolvedAudioNotesByVersion,
  countUnresolvedLyricNotesByBlock,
  resolveLyricNoteDeepLink,
  selectSongStudioNotes,
} from '@/lib/catalogue/studio-notes'
import type { GuidingLineStep } from '@/lib/catalogue/guiding-line'
import type { RoomActivity, RoomActivityKind, RoomPresencePerson } from '@/lib/catalogue/room-presence'
import {
  activeLocksByBlock,
  normalizeCollaborationHint,
  normalizeLyricSectionLock,
  sectionLockView,
  type LyricSectionLock,
} from '@/lib/catalogue/room-collaboration'
import { AI_ENTRY_COMPONENT_LABELS, type AiEntryComponent } from '@/lib/catalogue/ai-entries'
import { eligibleEarlierTakes } from '@/lib/catalogue/human-source-takes'
import type { WorkTier } from '@/lib/catalogue/membership'
// workingTakeFirst import retired with VersionsList (42-17) — see the
// comment left in its place for why the helper itself stays untouched.
import type {
  LyricBlock,
  LyricBlockCommentView,
  LyricBlockSnapshotView,
  LyricBlockSuggestionView,
  LyricBlockType,
  LyricCommentParticipant,
  PerformerRef,
  StudioNoteThreadView,
  WorkVocalState,
} from '@/types/catalogue'
import type { SongPassportView } from '@/lib/song-passport/view'
import type { SingerCandidate } from '@/lib/catalogue/singer-options'
import type { ReturnedMixReviewOutcome } from '@/lib/catalogue/returned-mix-review'
import type { LyricLiftView } from '@/lib/catalogue/lyric-lift'
import {
  lyricIdFromLayoutKey,
  reconcileWriterRoomLayout,
  setWriterRoomItemWidth,
  type WriterRoomLayout,
  type WriterRoomLayoutWidth,
} from '@/lib/catalogue/writer-room-layout'

// ─── WorkPage — the composer room, assembled (37-12) ───────────────────
// The client shell every plan-08-through-11 component mounts into, and
// the ONLY place any of them mount. This component never fetches to
// RENDER anything — every prop below comes from
// app/(artist)/vault/works/[workId]/page.tsx's own server-side load. It
// DOES originate writes (the four verbs, the pad's edits, the roster's
// own mutations run inside WorkHeader/WorkRoster themselves) — that is
// the same "component owns its own mutation" shape those two components
// already established in plan 11, not a violation of the page/component
// fetch boundary, which is about READS.
//
// LAYOUT (261004-wr2 slice 2 — supersedes the 2026-09-04 hybrid-grid note
// this replaced; PARTIALLY REVERSED by 42-18/D-30, see below): Takes,
// Diary, and Notes are whole-song surfaces with no lyric-block anchor
// (see `.planning/deliberations/writers-room-canvas-vs-tabs.md`) and now
// render through WriterRoomTabs, above the lyric canvas. The canvas
// itself holds lyric blocks ONLY — no module is interleaved between them,
// and that part of slice 2/4's decision is NOT reversed.
//
// 42-18/D-30 revives one narrow piece of what slice 4 removed:
// per-lyric-block WIDTH, via the same private per-viewer
// `work_room_layouts` row LyricsPad's now-deleted modules branch used to
// write, re-scoped by `lib/catalogue/writer-room-layout.ts` to lyric
// widths only. `roomLayout` below is read and reconciled against the
// live block list, and `onWidthChange` persists a width change through
// the existing `app/api/works/[workId]/layout` PUT — unmodified by this
// plan. Nothing about module placement comes back; only width does.
//
// ORDER (005-C's rule, structural): WorkHeader, presence + compact people
// controls, then the composer, then AT MOST one GuidingLine, then the
// Takes/Diary/Notes tabs, then the lyric canvas. Creation still leads;
// reference surfaces move only inside their own tabs and never become
// gates in front of writing.
//
// HYGIENE MOMENTS fire INSIDE the add flows (005-C), never beside them —
// the small state machine below (`Flow`) is what makes that true: there
// is no separate "hygiene chore" screen, only transitions an add flow
// walks through on its way back to a quiet page.

export type VersionCardData = {
  id: string
  /** "v4" — deriveVersionNumerals()'s own display string, from the server. */
  display: string
  description: string
  label?: string | null
  /** An ai_entries row exists at level='version' pointing at this take. */
  isAiTagged: boolean
  /** Signed server-side (plan 06) — this component never constructs one. */
  playbackUrl: string | null
  /** Same private signed object with a safe Content-Disposition filename. */
  downloadUrl?: string | null
  durationSeconds: number | null
  createdAt: string
  source?: 'hum' | 'upload' | 'recording'
  archivedAt?: string | null
  canManage?: boolean
  recordingSessionStatus?: 'draft' | 'saved' | null
  isWorking?: boolean
  /** Percent-height bars (0-100), fixed cardinality 200, computed client-side at take creation; null means the player backfills it on first open. */
  peaks?: number[] | null
  /** D-10/D-32: the shared "do not lose this" flag. UI word is "Starred" — see `TakeBrowser.tsx`. */
  isKeeper?: boolean
}

export type WorkPageProps = {
  workId: string
  songTitle: string
  /** No versions AND no blocks — the empty-state pitch renders instead of the composer + guiding line. */
  isEmpty: boolean
  header: {
    title: string
    ownerHandle: string
    contributorNames: string[]
    splitsStatus: string
    vocalState: WorkVocalState
    primaryPerformerLabel: string | null
    canEdit: boolean
  }
  roster: {
    members: WorkRosterMember[]
    viewerTier: WorkTier | null
    viewerIsOwner: boolean
  }
  /** Specific people available to the vocal-plan picker; does not grant any access or credit by itself. */
  singerCandidates: SingerCandidate[]
  presence: {
    viewer: RoomPresencePerson
    people: RoomPresencePerson[]
  }
  /** Whole-song, audio-moment, and lyric-section discussions in one facade. */
  studioNotes?: StudioNoteThreadView[]
  /** Current room members eligible for explicit @ notifications. */
  studioNoteParticipants?: LyricCommentParticipant[]
  /** resolveGuidingLine()'s own return — a single step or null, already resolved server-side. */
  guidingLineStep: GuidingLineStep | null
  diaryEntries: DiaryFeedEntry[]
  versions: VersionCardData[]
  /** Unreviewed producer returns only. Review is optional and never gates the room. */
  returnedMixReviews?: ReturnedMixReviewItem[]
  /** Current and prior production rounds, newest first. Every action remains optional. */
  producerHandoffs?: ProducerHandoffTimelineItem[]
  highlightedHandoffId?: string | null
  /** Notification deep-link target; expands and reveals the matching Studio Note. */
  highlightedStudioNoteId?: string | null
  lyricsBlocks: LyricsPadBlock[]
  suggestionCounts?: Record<string, number>
  vocalState: WorkVocalState
  /** Account-wide — isFirstEverAiEntry()'s own input, fed straight through to AiEntryFlow. */
  priorAiEntryCount: number
  /** True once the hum-first moment has already run for THIS song (cookie, or this work already has an AI entry on record). */
  hasHumFirstFired: boolean
  /** undefined keeps the feature entirely absent; null renders the owner-start state. */
  songPassport?: SongPassportView | null
  /** Latest queued, review-ready, or failed transcription draft for this room. */
  lyricLift?: LyricLiftView | null
  /** Private per-viewer lyric-block width preference (42-18/D-30; see the
   * LAYOUT comment above). Reconciled against the live block list and
   * forwarded to LyricsPad as `widthByBlockId`; a width change persists
   * through `onWidthChange`'s PUT to `work_room_layouts`. */
  roomLayout?: WriterRoomLayout | null
  /** D-01: one more projection of the same diary/messages/tasks pass the
   * page already runs. Pure presentation — this component performs no
   * projection of its own. */
  streamRows: RoomStreamDisplayRow[]
  /** Room tasks plus the viewer's own personal ones (D-20), already
   * resolved server-side by migration 259's RLS policy. */
  roomTasks: RoomTaskLike[]
  /** The viewer's reconciled tab order (D-22). Absent falls back to the
   * canonical default — `WriterRoomTabs` and `reconcileRoomTabOrder` both
   * already handle that case. Typed as `string[]`, matching `WriterRoomTabs`'
   * own `order` prop (which stays `string[]` even though each item's `key`
   * is the stricter `RoomTabKey`) and `reconcileRoomTabOrder`'s already-
   * reconciled return value — this component applies an order, it never
   * recomputes or re-validates one. */
  tabOrder?: string[]
}

// ─── Guiding-line / hum-first cookies — the WRITE side ──────────────────
// See app/(artist)/vault/works/[workId]/page.tsx's own header comment for
// the full rationale (37.1 has no dedicated column/table for this state;
// cookies are the simplest durable place that needs no migration). THIS
// file is the only place that writes them — a Server Component can only
// read. Same shared-cookie shape as lib/selects/viewer-cookie.ts.
function dismissedCookieName(workId: string) {
  return `catalogue_gl_dismissed_${workId}`
}
function firedCookieName(workId: string) {
  return `catalogue_gl_fired_${workId}`
}
function humFirstCookieName(workId: string) {
  return `catalogue_hum_first_${workId}`
}

function readCookieList(name: string): string[] {
  if (typeof document === 'undefined') return []
  const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`))
  if (!match) return []
  try {
    return decodeURIComponent(match[1]!)
      .split(',')
      .filter(Boolean)
  } catch {
    return []
  }
}

function appendCookieValue(name: string, value: string) {
  if (typeof document === 'undefined') return
  const current = readCookieList(name)
  if (current.includes(value)) return
  const next = [...current, value]
  document.cookie = `${name}=${encodeURIComponent(next.join(','))};path=/;max-age=31536000;samesite=lax`
}

function setHumFirstCookie(workId: string) {
  if (typeof document === 'undefined') return
  document.cookie = `${humFirstCookieName(workId)}=1;path=/;max-age=31536000;samesite=lax`
}

function createLockSessionId(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6]! & 0x0f) | 0x40
  bytes[8] = (bytes[8]! & 0x3f) | 0x80
  const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

// ─── The flow state machine — every hygiene moment lives here ──────────

type Flow =
  | { kind: 'hum' }
  | { kind: 'hum-first'; pendingVersionId: string | null }
  | { kind: 'ai-question'; versionId: string | null }
  | { kind: 'ai-entry'; versionId: string | null; humanSourceVersionId: string | null }
  | { kind: 'reauthor'; headline: string; component: AiEntryComponent }
  | { kind: 'add-singer'; blockId: string }
  | { kind: 'existing-take'; targetVersionId: string | null }
  | { kind: 'compare-versions'; preferredVersionId?: string }
  | { kind: 'record-over'; version: VersionCardData & { playbackUrl: string } }
  | { kind: 'lyric-lift-offer'; versionId: string }

type LyricHistoryState = {
  blockId: string
  label: string
  currentText: string
  snapshots: LyricBlockSnapshotView[]
  loading: boolean
  error: string | null
  restoringId: string | null
}

type LyricCommentsState = {
  blockId: string
  label: string
  comments: LyricBlockCommentView[]
  participants: LyricCommentParticipant[]
  loading: boolean
  error: string | null
  saving: boolean
  resolvingId: string | null
}

type LyricSuggestionsState = {
  blockId: string
  label: string
  currentText: string
  suggestions: LyricBlockSuggestionView[]
  participants: LyricCommentParticipant[]
  loading: boolean
  saving: boolean
  error: string | null
}

// The overlay backdrop class below is re-implemented (not imported — this
// function is private to this file) by `components/catalogue/
// WriterRoomTabs.tsx`'s mobile door-open wrapper, which points back at this
// comment. Both copies move together or the room has two overlay
// treatments (42-26, T-42-131).
function FlowOverlay({ children }: { children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-d9bg/80 px-6 py-10">
      {children}
    </div>
  )
}

// A tiny confirmation toast — plain text, self-dismissing, with a jump to
// where the thing landed. Deliberately NOT the SelectsPlayer toast, which
// renders through an HTML sink (the audit's L-01); this takes a string and
// renders it as a text node.
export function Toast({
  message,
  onView,
  onDismiss,
}: {
  message: string
  onView: () => void
  onDismiss: () => void
}) {
  return (
    <div className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2">
      <div
        role="status"
        className="flex items-center gap-3 rounded-[11px] border border-d9hair bg-d9sf px-4 py-2.5 shadow-2xl"
      >
        <span className="text-[12px] text-d9ink">{message}</span>
        <button
          type="button"
          onClick={onView}
          className="text-[12px] font-semibold text-d9ink hover:text-d9mu"
        >
          View ↓
        </button>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss"
          className="text-[13px] leading-none text-d9mu hover:text-d9ink"
        >
          ✕
        </button>
      </div>
    </div>
  )
}

// VersionsList was retired by 42-17: TakeBrowser (D-09 through D-12, D-16)
// replaces it as the Takes tab's content. `workingTakeFirst`
// (`lib/catalogue/take-workflow.ts:40`) is deliberately left in place and
// untouched, along with its three tests — it is still correct for the old
// flat list this function rendered, and this phase retires the list, not
// the helper. It now has no production caller in this file; a later
// cleanup pass can decide its fate deliberately rather than by discovery.

function AiInvolvedPrompt({ onYes, onNo }: { onYes: () => void; onNo: () => void }) {
  return (
    <FlowOverlay>
      <div className="w-full max-w-[380px] rounded-[12px] border border-d9hair bg-d9bg px-6 py-6 text-center">
        <p className="mb-1 text-[13px] font-semibold text-d9ink">Was AI involved in that add?</p>
        <p className="mb-4 text-[11px] text-d9mu">
          Asked here, once, as part of adding — never a separate chore.
        </p>
        <div className="flex items-center justify-center gap-2">
          {/* The one gradient usage in this file. Primary action becomes ink
              inversion, matching 42-25's accept/dismiss pairing
              (bg-d9ink/text-d9bg for accept, plain muted outline for
              dismiss) rather than a second accent fill. */}
          <button
            type="button"
            onClick={onYes}
            className="rounded-[9px] bg-d9ink px-[13px] py-[7px] text-[12px] font-semibold text-d9bg"
          >
            Yes
          </button>
          <button
            type="button"
            onClick={onNo}
            className="rounded-[9px] border border-d9hair px-[13px] py-[7px] text-[12px] font-semibold text-d9mu hover:text-d9ink"
          >
            No
          </button>
        </div>
      </div>
    </FlowOverlay>
  )
}

export function WorkPage({
  workId,
  songTitle,
  isEmpty,
  header,
  roster,
  singerCandidates,
  presence,
  studioNotes = [],
  studioNoteParticipants = [],
  guidingLineStep,
  diaryEntries,
  versions,
  returnedMixReviews = [],
  producerHandoffs = [],
  highlightedHandoffId = null,
  highlightedStudioNoteId = null,
  lyricsBlocks,
  suggestionCounts = {},
  vocalState,
  priorAiEntryCount,
  hasHumFirstFired,
  songPassport,
  lyricLift = null,
  streamRows,
  roomTasks = [],
  tabOrder,
  roomLayout = null,
}: WorkPageProps) {
  const router = useRouter()

  const [flow, setFlow] = useState<Flow | null>(null)
  const [roomActivity, setRoomActivity] = useState<RoomActivity>(() => ({
    kind: 'in_room',
    label: null,
    updatedAt: new Date().toISOString(),
  }))
  const activityTimersRef = useRef<ReturnType<typeof setTimeout>[]>([])
  const liveRoomRef = useRef<WriterRoomLiveHandle | null>(null)
  const lockSessionRef = useRef<string | null>(null)
  const [liveLyricsBlocks, setLiveLyricsBlocks] = useState<LyricsPadBlock[]>(lyricsBlocks)
  const [sectionLocks, setSectionLocks] = useState<Record<string, LyricSectionLock>>({})
  const [activeLockBlockId, setActiveLockBlockId] = useState<string | null>(null)
  const [lyricHistory, setLyricHistory] = useState<LyricHistoryState | null>(null)
  const [lyricComments, setLyricComments] = useState<LyricCommentsState | null>(null)
  const [lyricSuggestions, setLyricSuggestions] = useState<LyricSuggestionsState | null>(null)
  const [liveSuggestionCounts, setLiveSuggestionCounts] = useState<Record<string, number>>(suggestionCounts)
  const [trackCommentRefreshes, setTrackCommentRefreshes] = useState<Record<string, number>>({})
  const [studioNoteComposerOpen, setStudioNoteComposerOpen] = useState(false)
  // 261004-wr2 slice 2: which whole-song tab a deep link should force open.
  // Computed here (not only in an effect) so the INITIAL render — including
  // Jest's effect-less renderToStaticMarkup — already shows the right tab
  // for a notification link landing on this page for the first time.
  const [writerRoomActiveTab, setWriterRoomActiveTab] = useState<string | null>(
    () => (highlightedStudioNoteId ? 'notes' : null)
  )
  const [activeLyricLift, setActiveLyricLift] = useState<LyricLiftView | null>(lyricLift)
  const [lyricLiftStartError, setLyricLiftStartError] = useState<string | null>(null)
  const [lyricLiftStartingVersionId, setLyricLiftStartingVersionId] = useState<string | null>(null)
  // D-22: the viewer's reconciled tab order. Optimistically updated on a
  // drag/keyboard reorder, reverted on a non-OK PUT response — the same
  // pattern LyricsPad's own `onReorder` establishes (awaiting the call so
  // a rejected order can be rolled back rather than leaving the UI
  // showing a sequence the server never accepted).
  const [tabOrderState, setTabOrderState] = useState<string[] | undefined>(tabOrder)
  const [tabOrderError, setTabOrderError] = useState<string | null>(null)
  const [roomTaskRows, setRoomTaskRows] = useState<RoomTaskLike[]>(roomTasks)
  // 42-18/D-30: the viewer's reconciled per-block width layout. Reconciled
  // on mount and whenever the live block set changes (add/delete) — never
  // on every render, same resync discipline LyricsPad's own `order` state
  // uses for the same reason (blocks is a new array reference each time).
  const [roomLayoutState, setRoomLayoutState] = useState<WriterRoomLayout>(() =>
    reconcileWriterRoomLayout(roomLayout, lyricsBlocks.map(block => block.id))
  )
  const handleLyricLiftChange = useCallback((next: LyricLiftView) => {
    setActiveLyricLift(next)
  }, [])

  useEffect(() => {
    setLiveLyricsBlocks(lyricsBlocks)
  }, [lyricsBlocks])

  useEffect(() => {
    setRoomLayoutState(prev => reconcileWriterRoomLayout(prev, liveLyricsBlocks.map(block => block.id)))
  }, [liveLyricsBlocks])

  const widthByBlockId = useMemo(() => {
    const map: Record<string, WriterRoomLayoutWidth> = {}
    for (const item of roomLayoutState.items) {
      const blockId = lyricIdFromLayoutKey(item.key)
      if (blockId) map[blockId] = item.width
    }
    return map
  }, [roomLayoutState])

  useEffect(() => {
    setLiveSuggestionCounts(suggestionCounts)
  }, [suggestionCounts])

  useEffect(() => {
    setActiveLyricLift(lyricLift)
  }, [lyricLift])

  useEffect(() => {
    setRoomTaskRows(roomTasks)
  }, [roomTasks])

  useEffect(() => {
    setTabOrderState(tabOrder)
  }, [tabOrder])

  const lockSessionId = useCallback(() => {
    lockSessionRef.current ??= createLockSessionId()
    return lockSessionRef.current
  }, [])

  const refreshSectionLocks = useCallback(async () => {
    const res = await fetch(`/api/works/${workId}/locks`, { cache: 'no-store' })
    if (!res.ok) return
    const body = (await res.json().catch(() => ({}))) as { data?: unknown[] }
    setSectionLocks(activeLocksByBlock(body.data ?? []))
  }, [workId])

  const refreshLyricBlock = useCallback(
    async (blockId: string) => {
      const res = await fetch(`/api/works/${workId}/blocks/${blockId}`, { cache: 'no-store' })
      if (!res.ok) return
      const body = (await res.json().catch(() => ({}))) as { data?: LyricBlock }
      if (!body.data) return
      setLiveLyricsBlocks(current =>
        current.map(block => (block.id === blockId ? { ...block, ...body.data } : block))
      )
      setLyricHistory(current =>
        current?.blockId === blockId ? { ...current, currentText: body.data!.text } : current
      )
      setLyricSuggestions(current => current?.blockId === blockId ? {
        ...current,
        currentText: body.data!.text,
        suggestions: current.suggestions.map(suggestion => ({
          ...suggestion,
          isStale: suggestion.status === 'pending' && suggestion.baseText !== body.data!.text,
        })),
      } : current)
    },
    [workId]
  )

  const fetchLyricComments = useCallback(
    async (blockId: string) => {
      const res = await fetch(`/api/works/${workId}/blocks/${blockId}/comments`, {
        cache: 'no-store',
      })
      const body = (await res.json().catch(() => ({}))) as {
        data?: LyricBlockCommentView[]
        participants?: LyricCommentParticipant[]
        error?: string
      }
      return {
        ok: res.ok,
        comments: res.ok && Array.isArray(body.data) ? body.data : [],
        participants: res.ok && Array.isArray(body.participants) ? body.participants : [],
        error: res.ok ? null : (body.error ?? 'Could not load comments for this section.'),
      }
    },
    [workId]
  )

  const refreshLyricComments = useCallback(
    async (blockId: string) => {
      const result = await fetchLyricComments(blockId)
      setLyricComments(current => {
        if (!current || current.blockId !== blockId) return current
        return {
          ...current,
          comments: result.comments,
          participants: result.participants,
          loading: false,
          error: result.error,
        }
      })
    },
    [fetchLyricComments]
  )

  const fetchLyricSuggestions = useCallback(async (blockId: string) => {
    const res = await fetch(`/api/works/${workId}/blocks/${blockId}/suggestions`, { cache: 'no-store' })
    const body = (await res.json().catch(() => ({}))) as {
      data?: LyricBlockSuggestionView[]
      participants?: LyricCommentParticipant[]
      currentText?: string
      error?: string
    }
    return {
      ok: res.ok,
      suggestions: res.ok && Array.isArray(body.data) ? body.data : [],
      participants: res.ok && Array.isArray(body.participants) ? body.participants : [],
      currentText: res.ok && typeof body.currentText === 'string' ? body.currentText : null,
      error: res.ok ? null : (body.error ?? 'Could not load alternate lyrics.'),
    }
  }, [workId])

  const refreshLyricSuggestions = useCallback(async (blockId: string) => {
    const result = await fetchLyricSuggestions(blockId)
    if (result.ok) {
      setLiveSuggestionCounts(current => ({
        ...current,
        [blockId]: result.suggestions.filter(suggestion => suggestion.status === 'pending').length,
      }))
    }
    setLyricSuggestions(current => {
      if (!current || current.blockId !== blockId) return current
      return {
        ...current,
        currentText: result.currentText ?? current.currentText,
        suggestions: result.suggestions,
        participants: result.participants,
        loading: false,
        error: result.error,
      }
    })
  }, [fetchLyricSuggestions])

  const handleLiveHint = useCallback(
    (
      kind: 'lock_changed' | 'lyric_saved' | 'comment_changed' | 'suggestion_changed' | 'track_comment_changed' | 'message_posted',
      payload: unknown
    ) => {
      const hint = normalizeCollaborationHint(kind, payload)
      if (!hint) return
      if (hint.kind === 'lock_changed') void refreshSectionLocks()
      else if (hint.kind === 'lyric_saved') void refreshLyricBlock(hint.blockId)
      else if (hint.kind === 'comment_changed') {
        void refreshLyricComments(hint.blockId)
        router.refresh()
      } else if (hint.kind === 'suggestion_changed') {
        void refreshLyricSuggestions(hint.blockId)
        void refreshLyricBlock(hint.blockId)
        router.refresh()
      } else if (hint.kind === 'track_comment_changed') {
        setTrackCommentRefreshes(current => ({
          ...current,
          [hint.versionId]: (current[hint.versionId] ?? 0) + 1,
        }))
      } else if (hint.kind === 'message_posted') {
        // The payload is a hint, never the record (42-17's amendment): the
        // message id only tells us to re-pull the server-projected stream,
        // which is what actually supplies the room's trusted content.
        router.refresh()
      }
    },
    [refreshLyricBlock, refreshLyricComments, refreshLyricSuggestions, refreshSectionLocks, router]
  )

  const handleRoomResync = useCallback(() => {
    void refreshSectionLocks()
    liveLyricsBlocks.forEach(block => void refreshLyricBlock(block.id))
    setTrackCommentRefreshes(current => Object.fromEntries(
      versions.map(version => [version.id, (current[version.id] ?? 0) + 1])
    ))
  }, [liveLyricsBlocks, refreshLyricBlock, refreshSectionLocks, versions])

  function announceTrackCommentChanged(versionId: string) {
    void liveRoomRef.current?.broadcast('track_comment_changed', { versionId })
  }

  useEffect(() => {
    void refreshSectionLocks()
    const expirySweep = setInterval(() => {
      setSectionLocks(current => activeLocksByBlock(Object.values(current)))
    }, 5_000)
    const canonicalReconciliation = setInterval(() => void refreshSectionLocks(), 10_000)
    return () => {
      clearInterval(expirySweep)
      clearInterval(canonicalReconciliation)
    }
  }, [refreshSectionLocks])

  useEffect(() => {
    if (!activeLockBlockId) return
    const renew = async () => {
      if (document.visibilityState !== 'visible') return
      const res = await fetch(`/api/works/${workId}/blocks/${activeLockBlockId}/lock`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ session_id: lockSessionId(), takeover: false }),
      })
      const body = (await res.json().catch(() => ({}))) as { data?: { lock?: unknown } }
      const lock = normalizeLyricSectionLock(body.data?.lock)
      if (!res.ok || !lock) {
        setActiveLockBlockId(current => (current === activeLockBlockId ? null : current))
        void refreshSectionLocks()
        return
      }
      setSectionLocks(current => ({ ...current, [activeLockBlockId]: lock }))
    }
    const renewal = setInterval(() => void renew(), 10_000)
    return () => clearInterval(renewal)
  }, [activeLockBlockId, lockSessionId, refreshSectionLocks, workId])

  function announceRoomActivity(kind: RoomActivityKind, label?: string) {
    activityTimersRef.current.forEach(clearTimeout)
    activityTimersRef.current = []
    setRoomActivity({ kind, label: label ?? null, updatedAt: new Date().toISOString() })

    if (kind === 'editing_lyrics' || kind === 'listening') {
      activityTimersRef.current.push(
        setTimeout(
          () => setRoomActivity({ kind: 'recently_active', label: null, updatedAt: new Date().toISOString() }),
          10_000
        ),
        setTimeout(
          () => setRoomActivity({ kind: 'in_room', label: null, updatedAt: new Date().toISOString() }),
          30_000
        )
      )
    }
  }

  useEffect(
    () => () => {
      activityTimersRef.current.forEach(clearTimeout)
    },
    []
  )
  const [humFirstFired, setHumFirstFiredState] = useState(hasHumFirstFired)
  // Capture support is asked of the platform (never the user agent) —
  // pickSupportedMimeType() (plan 09/lib/catalogue/hum-capture.ts). This
  // starts false (matching what the server can ever know) and is
  // corrected once, client-side, after mount — avoiding an SSR/hydration
  // mismatch at the cost of a one-frame flash on unsupported browsers,
  // which are rare.
  const [supportsCapture, setSupportsCapture] = useState(false)
  useEffect(() => {
    setSupportsCapture(pickSupportedMimeType() !== null)
  }, [])

  const lyricsRef = useRef<HTMLDivElement | null>(null)
  const lyricLiftRef = useRef<HTMLDivElement | null>(null)
  const rosterRef = useRef<HTMLDivElement | null>(null)
  const writerRoomTabsRef = useRef<HTMLDivElement | null>(null)
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const [audioUploadPhase, setAudioUploadPhase] = useState<'preparing' | 'uploading' | 'finalizing' | null>(null)
  const [audioUploadError, setAudioUploadError] = useState<string | null>(null)
  const [messagePostError, setMessagePostError] = useState<string | null>(null)

  // A brief, self-dismissing confirmation. A saved note lands in the diary,
  // which now sits below the pad and can be collapsed — without this it can
  // read as "vanished". Plain text only (no HTML sink — the audit's L-01).
  const [toast, setToast] = useState<string | null>(null)
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  function showToast(message: string) {
    setToast(message)
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current)
    toastTimerRef.current = setTimeout(() => setToast(null), 4000)
  }
  useEffect(
    () => () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current)
    },
    []
  )

  // Gate 1 of the guiding line's own cadence rule (lib/catalogue/
  // guiding-line.ts): a splits step must fire AT MOST ONCE per
  // contributor, ever — firing IS the cadence event, dismissal is only a
  // courtesy on top of it. The server can compute the step but cannot
  // write the "fired for" cookie mid-render (Server Components only
  // read); this effect is what actually records the firing, the moment
  // the step is shown.
  useEffect(() => {
    if (guidingLineStep?.key === 'splits' && guidingLineStep.contributorIdentity) {
      appendCookieValue(firedCookieName(workId), guidingLineStep.contributorIdentity)
    }
  }, [workId, guidingLineStep?.key, guidingLineStep?.contributorIdentity])

  function markHumFirstFired() {
    if (humFirstFired) return
    setHumFirstFiredState(true)
    setHumFirstCookie(workId)
  }

  function scrollToLyrics() {
    lyricsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  function scrollToRoster() {
    rosterRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  // 261004-wr2 slice 2: Takes/Diary/Notes are tabs now, not scroll targets.
  // Every deep link into one of them sets the active tab (WriterRoomTabs'
  // own `activeKey`) and brings the shared tab section into view, instead
  // of scrolling to a ref CSS now hides.
  //
  // `activeKey` is a REQUEST, not a permanent override (fixed in Slice 3 —
  // see WriterRoomTabs.tsx's own `syncedActiveKey` comment for the
  // mechanism): the first time `writerRoomActiveTab` changes to a new
  // value, WriterRoomTabs moves its internal tab (and, on mobile, opens its
  // door) to match; any tab the user clicks after that wins, even while
  // this value sits unchanged below. Composer close additionally clears the
  // value back to `null` for the one deep link with a natural "I'm done"
  // signal (see `onComposerOpenChange` below, in the Notes tab item) — not
  // because leaving it set would re-pin anything (it no longer can), but so
  // a later read of `writerRoomActiveTab` here (e.g. the scroll-into-view
  // effect below) doesn't act on a stale target. This still needs a browser
  // pass before merge (see the plan's own checkpoint:human-verify note for
  // this slice): confirm the Takes/Diary tabs stay clickable after one of
  // these deep links fires, and that a deep link while the mobile door is
  // closed actually opens it.
  function openDiaryTab() {
    setWriterRoomActiveTab('diary')
  }

  function openStudioNotes() {
    setStudioNoteComposerOpen(true)
    setWriterRoomActiveTab('notes')
  }

  useEffect(() => {
    if (!writerRoomActiveTab) return
    const frame = window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        writerRoomTabsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      })
    })
    return () => window.cancelAnimationFrame(frame)
  }, [writerRoomActiveTab])

  useEffect(() => {
    if (highlightedStudioNoteId) setWriterRoomActiveTab('notes')
  }, [highlightedStudioNoteId])

  // ─── The AI question, inline (005-C) — fires after an add, never as a
  // separate chore ───────────────────────────────────────────────────
  function requestAiQuestion(versionId: string | null) {
    setFlow({ kind: 'ai-question', versionId })
  }

  function handleAiYes(versionId: string | null) {
    if (!humFirstFired) {
      setFlow({ kind: 'hum-first', pendingVersionId: versionId })
    } else {
      setFlow({ kind: 'ai-entry', versionId, humanSourceVersionId: null })
    }
  }

  // ─── The ways into the song (RoomComposer/RoomHero, D-06/D-08) ────────
  // Still four of the original verbs, now reachable from RoomComposer
  // (every tab) and RoomHero (first visit only) instead of the retired
  // four-verb card and its empty-state pitch. `triggerAddAudio` keeps its
  // name and its two live call sites below it (RoomHero's
  // capture-unsupported degrade, RoomComposer's own file affordance) —
  // dropping the card never orphans Add audio (D-07).

  function handleHum() {
    setFlow({ kind: 'hum' })
  }

  function triggerAddAudio() {
    setAudioUploadError(null)
    fileInputRef.current?.click()
  }

  // The fifth way in, unique to RoomComposer: typing straight into the
  // room. 42-17 owns both ends of this event end to end (42-OPEN-ITEMS
  // item 7's cross-plan handoff rule): after a successful POST, this
  // function broadcasts `message_posted` carrying the returned message id
  // (never the body — the payload is a hint, not the record), AND refreshes
  // the posting browser's own stream directly. The broadcast is for every
  // OTHER open browser — the channel is configured `self: false`
  // (WriterRoomPresence.tsx), so this browser would never hear its own
  // send, which is why the refresh below does not depend on it.
  async function postRoomMessage(text: string) {
    setMessagePostError(null)
    try {
      const response = await fetch(`/api/works/${workId}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text }),
      })
      if (!response.ok) {
        const body = (await response.json().catch(() => ({}))) as { error?: string }
        setMessagePostError(body.error ?? 'Could not post that message.')
        return
      }
      const body = (await response.json().catch(() => ({}))) as { data?: { id?: string } }
      if (body.data?.id) {
        void liveRoomRef.current?.broadcast('message_posted', { messageId: body.data.id })
      }
      router.refresh()
    } catch {
      setMessagePostError('Could not post that message.')
    }
  }

  // RoomHero's two-part callback (D-08): start the tile's action and
  // light its destination tab, together, so the floor never moves under a
  // first-time visitor. 'lyrics' has no WriterRoomTabs entry — by design,
  // not by omission (see `RoomHero.tsx`'s header and `room-tab-order.ts`'s
  // header, both corrected 2026-12-07): the lyric canvas is a persistent
  // writing surface below the tab strip, never a reorderable tab — so
  // lighting it is a permanent no-op, not a placeholder; the action itself
  // (scrollToLyrics) is what actually takes the visitor there.
  function handleRoomHeroTileActivate({ action, tabKey }: RoomHeroActivation) {
    action()
    const tabKeyToLight: Record<RoomHeroDestinationTab, string | null> = {
      takes: 'takes',
      notes: 'notes',
      lyrics: null,
    }
    const nextTab = tabKeyToLight[tabKey]
    if (nextTab) setWriterRoomActiveTab(nextTab)
  }

  async function startLyricLift(versionId: string): Promise<boolean> {
    if (lyricLiftStartingVersionId) return false
    setLyricLiftStartingVersionId(versionId)
    setLyricLiftStartError(null)
    try {
      const response = await fetch(`/api/works/${workId}/versions/${versionId}/lyric-lift`, {
        method: 'POST',
      })
      const body = (await response.json().catch(() => ({}))) as { data?: LyricLiftView; error?: string }
      if (!response.ok || !body.data) {
        setLyricLiftStartError(body.error ?? 'Could not start Lyric Lift.')
        return false
      }
      setActiveLyricLift(body.data)
      window.requestAnimationFrame(() => lyricLiftRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }))
      return true
    } catch {
      setLyricLiftStartError('Could not reach Lyric Lift. Check your connection and try again.')
      return false
    } finally {
      setLyricLiftStartingVersionId(null)
    }
  }

  async function handleFileChosen(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setAudioUploadError(null)
    try {
      const version = await uploadWorkVersion({
        workId,
        file,
        fileName: file.name,
        source: 'upload',
        onPhase: setAudioUploadPhase,
      })
      router.refresh()
      setFlow({ kind: 'lyric-lift-offer', versionId: version.id })
    } catch (cause) {
      setAudioUploadError(
        cause instanceof Error && cause.message ? cause.message : 'Could not upload that audio file. Please try again.'
      )
    } finally {
      setAudioUploadPhase(null)
    }
  }

  async function handleTakeManaged(versionId: string, archived: boolean) {
    const response = await fetch(`/api/works/${workId}/versions/${versionId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ archived }),
    })
    const body = (await response.json().catch(() => ({}))) as { error?: string }
    if (!response.ok) {
      showToast(body.error ?? `Could not ${archived ? 'archive' : 'restore'} that take.`)
      return
    }
    router.refresh()
    showToast(archived ? 'Take archived — its history is still safe' : 'Take restored')
  }

  async function handleTakeRenamed(versionId: string, label: string): Promise<{ ok: boolean; error?: string }> {
    const response = await fetch(`/api/works/${workId}/versions/${versionId}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ label }),
    })
    const body = (await response.json().catch(() => ({}))) as { error?: string }
    if (!response.ok) return { ok: false, error: body.error ?? 'Could not rename that take.' }
    showToast(label.trim() ? 'Take renamed' : 'Take name cleared')
    router.refresh()
    return { ok: true }
  }

  async function handleWorkingTake(versionId: string): Promise<{ ok: boolean; error?: string }> {
    const response = await fetch(`/api/works/${workId}/versions/${versionId}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ working: true }),
    })
    const body = (await response.json().catch(() => ({}))) as { error?: string }
    if (!response.ok) return { ok: false, error: body.error ?? 'Could not choose that working take.' }
    showToast('Working take updated — this is a creative choice, not a master approval')
    router.refresh()
    return { ok: true }
  }

  // D-10: the keeper flag is a shared "do not lose this" fact, open to any
  // contribute-tier member — wired straight to the version route's
  // dedicated PATCH branch (`{ isKeeper }`, never combined with another key).
  async function handleKeeperToggle(versionId: string, isKeeper: boolean): Promise<{ ok: boolean; error?: string }> {
    const response = await fetch(`/api/works/${workId}/versions/${versionId}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ isKeeper }),
    })
    const body = (await response.json().catch(() => ({}))) as { error?: string }
    if (!response.ok) return { ok: false, error: body.error ?? 'Could not update the star.' }
    router.refresh()
    return { ok: true }
  }

  // The stream's own delete affordance — the viewer's own message only,
  // same category as the Diary's note-remove control (direct manipulation
  // of the viewer's own content, never a nudge).
  async function handleDeleteRoomMessage(messageId: string) {
    const res = await fetch(`/api/works/${workId}/messages/${messageId}`, { method: 'DELETE' })
    if (res.ok) router.refresh()
  }

  // D-18: completing a ToDo is the one mutation this component performs
  // for RoomTodos — it owns no decision about whether the flip is
  // allowed, only reports what the route decided. Optimistic flip,
  // reverted below (in RoomTodos itself) on a non-OK result.
  async function handleRoomTaskToggle(task: RoomTaskLike, nextStatus: RoomTaskStatus): Promise<RoomTodosToggleResult> {
    const response = await fetch(`/api/works/${workId}/tasks/${task.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: nextStatus }),
    })
    if (!response.ok) {
      const body = (await response.json().catch(() => ({}))) as { error?: string }
      return { ok: false, error: body.error ?? 'Could not update that task.' }
    }
    setRoomTaskRows(current => current.map(row => (row.id === task.id ? { ...row, status: nextStatus } : row)))
    router.refresh()
    return { ok: true }
  }

  // D-22: the viewer's tab order follows them, not the room — PUT, then
  // optimistic-update-and-revert, same shape LyricsPad's own `onReorder`
  // establishes for exactly this reason (a rejected order must never leave
  // the UI showing a sequence the server never accepted).
  async function handleTabReorder(nextOrder: string[]) {
    const snapshot = tabOrderState
    setTabOrderState(nextOrder)
    setTabOrderError(null)
    try {
      const response = await fetch('/api/profile/writer-room-tab-order', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ version: ROOM_TAB_ORDER_VERSION, order: nextOrder }),
      })
      if (!response.ok) {
        const body = (await response.json().catch(() => ({}))) as { error?: string }
        throw new Error(body.error ?? "Couldn't save the new tab order — try again.")
      }
    } catch (err) {
      setTabOrderState(snapshot)
      setTabOrderError(err instanceof Error ? err.message : "Couldn't save the new tab order — try again.")
    }
  }

  async function handleReturnedMixReview(
    returnId: string,
    outcome: ReturnedMixReviewOutcome
  ): Promise<{ ok: boolean; error?: string }> {
    const response = await fetch(`/api/producer-returns/${returnId}/review`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ outcome }),
    })
    const body = (await response.json().catch(() => ({}))) as { error?: string }
    if (!response.ok) return { ok: false, error: body.error ?? 'Could not save this returned-mix review.' }
    showToast(outcome === 'made_working'
      ? 'Returned mix is now the working take — not a master approval'
      : 'Review saved — the returned take remains available')
    router.refresh()
    return { ok: true }
  }

  // ─── The pad's mutations — every one PATCHes/POSTs plan 07's routes,
  // then refreshes the server data (numerals, the diary, the guiding
  // line all come from the server; a local guess would drift) ────────

  async function postBlocks(body: Record<string, unknown>) {
    const res = await fetch(`/api/works/${workId}/blocks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    if (res.ok) router.refresh()
  }

  function handleInsertSingle(blockType: LyricBlockType, index: number | undefined, customLabel?: string) {
    void postBlocks({ kind: 'single', block_type: blockType, index, custom_label: customLabel })
  }

  function handleInsertRepeat(sourceBlockId: string, index: number | undefined) {
    const source = liveLyricsBlocks.find(b => b.id === sourceBlockId)
    if (!source) return
    void postBlocks({ kind: 'repeat', block_type: source.block_type, source_block_id: sourceBlockId, index })
  }

  function handlePasteImport(text: string) {
    void postBlocks({ kind: 'paste', text })
  }

  async function handleBeginSectionEdit(blockId: string, takeover = false): Promise<boolean> {
    const res = await fetch(`/api/works/${workId}/blocks/${blockId}/lock`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ session_id: lockSessionId(), takeover }),
    })
    const body = (await res.json().catch(() => ({}))) as {
      data?: { granted?: boolean; lock?: unknown }
    }
    const lock = normalizeLyricSectionLock(body.data?.lock)
    if (lock) setSectionLocks(current => ({ ...current, [blockId]: lock }))
    if (!res.ok || body.data?.granted !== true || !lock) return false

    setActiveLockBlockId(blockId)
    const block = deriveBlockNumerals(liveLyricsBlocks).find(candidate => candidate.id === blockId)
    announceRoomActivity('editing_lyrics', block?.label)
    void liveRoomRef.current?.broadcast('lock_changed', { blockId })
    return true
  }

  async function handleEndSectionEdit(blockId: string): Promise<void> {
    const sessionId = lockSessionRef.current
    if (!sessionId) return
    const res = await fetch(`/api/works/${workId}/blocks/${blockId}/lock`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ session_id: sessionId }),
    })
    if (!res.ok) return
    setSectionLocks(current => {
      if (current[blockId]?.sessionId !== sessionId) return current
      const next = { ...current }
      delete next[blockId]
      return next
    })
    setActiveLockBlockId(current => (current === blockId ? null : current))
    announceRoomActivity('recently_active')
    void liveRoomRef.current?.broadcast('lock_changed', { blockId })
  }

  async function handleTextChange(blockId: string, text: string): Promise<boolean> {
    const sessionId = lockSessionRef.current
    if (!sessionId) return false
    const res = await fetch(`/api/works/${workId}/blocks/${blockId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, lock_session_id: sessionId }),
    })
    const body = (await res.json().catch(() => ({}))) as { data?: LyricBlock }
    if (!res.ok || !body.data) {
      if (res.status === 409) {
        setActiveLockBlockId(current => (current === blockId ? null : current))
        void refreshSectionLocks()
      }
      return false
    }
    const updated = body.data
    setLiveLyricsBlocks(current =>
      current.map(block => (block.id === blockId ? { ...block, ...updated } : block))
    )
    const block = deriveBlockNumerals(liveLyricsBlocks).find(candidate => candidate.id === blockId)
    announceRoomActivity('editing_lyrics', block?.label)
    void liveRoomRef.current?.broadcast('lyric_saved', { blockId })
    return true
  }

  async function handleOpenLyricHistory(blockId: string, label: string, currentText: string) {
    setLyricComments(null)
    setLyricSuggestions(null)
    setLyricHistory({
      blockId,
      label,
      currentText,
      snapshots: [],
      loading: true,
      error: null,
      restoringId: null,
    })

    const res = await fetch(`/api/works/${workId}/blocks/${blockId}/snapshots`, { cache: 'no-store' })
    const body = (await res.json().catch(() => ({}))) as {
      data?: LyricBlockSnapshotView[]
      currentText?: string
      error?: string
    }
    setLyricHistory(current => {
      if (!current || current.blockId !== blockId) return current
      return {
        ...current,
        currentText: res.ok && typeof body.currentText === 'string' ? body.currentText : current.currentText,
        snapshots: res.ok && Array.isArray(body.data) ? body.data : [],
        loading: false,
        error: res.ok ? null : (body.error ?? 'Could not load this section’s recovery history.'),
      }
    })
  }

  const handleOpenLyricComments = useCallback(
    async (blockId: string, label: string) => {
      setLyricHistory(null)
      setLyricSuggestions(null)
      setLyricComments({
        blockId,
        label,
        comments: [],
        participants: [],
        loading: true,
        error: null,
        saving: false,
        resolvingId: null,
      })
      await refreshLyricComments(blockId)
    },
    [refreshLyricComments]
  )

  // A historical `?studioNote=` link for a lyric-kind note used to land on
  // the Studio Notes module; that module is now song-scoped (D-SNK-02), so
  // route a lyric id to the block's own comments panel instead. Song ids
  // keep flowing to StudioNotes untouched via highlightedStudioNoteId below;
  // audio notes never use this link form.
  useEffect(() => {
    if (!highlightedStudioNoteId) return
    const lyricTarget = resolveLyricNoteDeepLink(studioNotes, highlightedStudioNoteId)
    if (lyricTarget) void handleOpenLyricComments(lyricTarget.blockId, lyricTarget.label)
  }, [highlightedStudioNoteId, studioNotes, handleOpenLyricComments])

  async function handleOpenLyricSuggestions(blockId: string, label: string, currentText: string) {
    setLyricHistory(null)
    setLyricComments(null)
    setLyricSuggestions({
      blockId,
      label,
      currentText,
      suggestions: [],
      participants: [],
      loading: true,
      saving: false,
      error: null,
    })
    await refreshLyricSuggestions(blockId)
  }

  async function handleCreateLyricSuggestion(proposedText: string, note: string | null): Promise<boolean> {
    const panel = lyricSuggestions
    if (!panel) return false
    setLyricSuggestions(current => current ? { ...current, saving: true, error: null } : current)
    try {
      const res = await fetch(`/api/works/${workId}/blocks/${panel.blockId}/suggestions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ proposedText, note }),
      })
      const body = (await res.json().catch(() => ({}))) as { error?: string }
      if (!res.ok) {
        setLyricSuggestions(current => current ? {
          ...current,
          saving: false,
          error: body.error ?? 'Could not share alternate lyrics.',
        } : current)
        return false
      }
      await refreshLyricSuggestions(panel.blockId)
      setLyricSuggestions(current => current ? { ...current, saving: false } : current)
      void liveRoomRef.current?.broadcast('suggestion_changed', { blockId: panel.blockId })
      showToast(`${panel.label} alternate shared`)
      return true
    } catch {
      setLyricSuggestions(current => current ? {
        ...current,
        saving: false,
        error: 'Could not share alternate lyrics. Try again.',
      } : current)
      return false
    }
  }

  async function handleLyricSuggestionDecision(
    suggestionId: string,
    action: 'accept' | 'decline'
  ): Promise<boolean> {
    const panel = lyricSuggestions
    if (!panel) return false
    setLyricSuggestions(current => current ? { ...current, saving: true, error: null } : current)
    try {
      const res = await fetch(
        `/api/works/${workId}/blocks/${panel.blockId}/suggestions/${suggestionId}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action }),
        }
      )
      const body = (await res.json().catch(() => ({}))) as { error?: string }
      if (!res.ok) {
        const friendlyError = res.status === 409 && body.error?.includes('lyric_block_busy')
          ? 'Someone is editing this section. Wait until they finish, then accept the alternate.'
          : res.status === 409 && body.error?.includes('suggestion_stale')
            ? 'The lyric changed after this suggestion was made. Keep it for reference or create a fresh alternate.'
            : res.status === 409 && body.error?.includes('suggestion_author_unavailable')
              ? 'The writer who made this suggestion is no longer available, so it cannot be assigned as the canonical lyric.'
            : body.error ?? 'Could not update this alternate.'
        setLyricSuggestions(current => current ? { ...current, saving: false, error: friendlyError } : current)
        return false
      }

      await refreshLyricSuggestions(panel.blockId)
      if (action === 'accept') await refreshLyricBlock(panel.blockId)
      setLyricSuggestions(current => current ? { ...current, saving: false } : current)
      void liveRoomRef.current?.broadcast('suggestion_changed', { blockId: panel.blockId })
      if (action === 'accept') void liveRoomRef.current?.broadcast('lyric_saved', { blockId: panel.blockId })
      router.refresh()
      showToast(action === 'accept'
        ? `${panel.label} updated — the previous lyric is safe in History`
        : 'Alternate kept in the record and marked not used')
      return true
    } catch {
      setLyricSuggestions(current => current ? {
        ...current,
        saving: false,
        error: 'Could not update this alternate. Your current lyric is unchanged.',
      } : current)
      return false
    }
  }

  async function handleSubmitLyricComment(
    body: string,
    parentCommentId: string | null
  ): Promise<boolean> {
    const panel = lyricComments
    if (!panel) return false
    setLyricComments(current => current ? { ...current, saving: true, error: null } : current)
    try {
      const res = await fetch(`/api/works/${workId}/blocks/${panel.blockId}/comments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ body, parentCommentId }),
      })
      const response = (await res.json().catch(() => ({}))) as { error?: string }
      if (!res.ok) {
        setLyricComments(current => current ? {
          ...current,
          saving: false,
          error: response.error ?? 'Could not post this comment.',
        } : current)
        return false
      }
      await refreshLyricComments(panel.blockId)
      setLyricComments(current => current ? { ...current, saving: false } : current)
      void liveRoomRef.current?.broadcast('comment_changed', { blockId: panel.blockId })
      router.refresh()
      return true
    } catch {
      setLyricComments(current => current ? {
        ...current,
        saving: false,
        error: 'Could not post this comment. Try again.',
      } : current)
      return false
    }
  }

  async function handleSetLyricCommentResolved(
    commentId: string,
    resolved: boolean
  ): Promise<boolean> {
    const panel = lyricComments
    if (!panel) return false
    setLyricComments(current => current ? { ...current, resolvingId: commentId, error: null } : current)
    try {
      const res = await fetch(
        `/api/works/${workId}/blocks/${panel.blockId}/comments/${commentId}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ resolved }),
        }
      )
      const response = (await res.json().catch(() => ({}))) as { error?: string }
      if (!res.ok) {
        setLyricComments(current => current ? {
          ...current,
          resolvingId: null,
          error: response.error ?? 'Could not update this comment thread.',
        } : current)
        return false
      }
      await refreshLyricComments(panel.blockId)
      setLyricComments(current => current ? { ...current, resolvingId: null } : current)
      void liveRoomRef.current?.broadcast('comment_changed', { blockId: panel.blockId })
      router.refresh()
      return true
    } catch {
      setLyricComments(current => current ? {
        ...current,
        resolvingId: null,
        error: 'Could not update this comment thread. Try again.',
      } : current)
      return false
    }
  }

  async function handleRestoreLyricSnapshot(snapshotId: string) {
    const history = lyricHistory
    if (!history) return

    setLyricHistory(current => current ? { ...current, restoringId: snapshotId, error: null } : current)
    const acquired = await handleBeginSectionEdit(history.blockId)
    if (!acquired) {
      setLyricHistory(current => current ? {
        ...current,
        restoringId: null,
        error: 'Another writer is editing this section. Wait until it is free, then restore.',
      } : current)
      return
    }

    const sessionId = lockSessionRef.current
    if (!sessionId) {
      await handleEndSectionEdit(history.blockId).catch(() => undefined)
      setLyricHistory(current => current ? {
        ...current,
        restoringId: null,
        error: 'Could not reserve this section for the restore.',
      } : current)
      return
    }

    try {
      const res = await fetch(
        `/api/works/${workId}/blocks/${history.blockId}/snapshots/${snapshotId}/restore`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ session_id: sessionId }),
        }
      )
      const body = (await res.json().catch(() => ({}))) as { data?: LyricBlock; error?: string }
      if (!res.ok || !body.data) {
        setLyricHistory(current => current ? {
          ...current,
          restoringId: null,
          error: body.error ?? 'Could not restore this lyric version.',
        } : current)
        return
      }

      const restored = body.data
      setLiveLyricsBlocks(current =>
        current.map(block => (block.id === history.blockId ? { ...block, ...restored } : block))
      )
      void liveRoomRef.current?.broadcast('lyric_saved', { blockId: history.blockId })
      router.refresh()
      setLyricHistory(null)
      showToast(`${history.label} restored — the version it replaced is still in history`)
    } catch {
      setLyricHistory(current => current ? {
        ...current,
        restoringId: null,
        error: 'Could not restore this lyric version. Your current words are unchanged.',
      } : current)
    } finally {
      await handleEndSectionEdit(history.blockId).catch(() => undefined)
    }
  }

  async function handleDetach(blockId: string) {
    const res = await fetch(`/api/works/${workId}/blocks/${blockId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ detach: true }),
    })
    if (res.ok) router.refresh()
  }

  async function handleRemoveNote(eventId: string) {
    // Only a note, only your own — the route re-checks both. A clean
    // removal: refresh re-pulls the diary without it, and a toast confirms
    // so it doesn't read as a silent disappearance.
    const res = await fetch(`/api/works/${workId}/notes/${eventId}`, { method: 'DELETE' })
    if (res.ok) {
      router.refresh()
      showToast('Note removed')
    }
  }

  async function handleRemoveBlock(blockId: string) {
    // Plan-07's DELETE renumbers the survivors and, via migration 135's
    // ON DELETE SET NULL, turns any repeat of this block into an ordinary
    // empty block — the refresh re-pulls both, so no local guess is made.
    const res = await fetch(`/api/works/${workId}/blocks/${blockId}`, {
      method: 'DELETE',
    })
    if (res.ok) router.refresh()
  }

  async function handleReorder(order: { id: string; position: number }[]) {
    const res = await fetch(`/api/works/${workId}/blocks/reorder`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ order }),
    })
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { error?: string }
      throw new Error(body.error ?? "Couldn't save the new order — try again.")
    }
    const byId = new Map(liveLyricsBlocks.map(block => [block.id, block] as const))
    setLiveLyricsBlocks(order.flatMap(({ id, position }) => {
      const block = byId.get(id)
      return block ? [{ ...block, position }] : []
    }))
  }

  // 42-18/D-30: persists one block's width through the existing layout
  // PUT, unmodified by this plan. Mirrors `handleReorder`'s shape —
  // LyricsPad holds the optimistic update and reverts it on a thrown
  // error; this function only needs to fetch and, on success, commit the
  // new layout into state so `widthByBlockId` catches up.
  async function handleWidthChange(blockId: string, width: WriterRoomLayoutWidth) {
    const nextLayout = setWriterRoomItemWidth(roomLayoutState, blockId, width)
    const res = await fetch(`/api/works/${workId}/layout`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(nextLayout),
    })
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { error?: string }
      throw new Error(body.error ?? "Couldn't save the new width — try again.")
    }
    setRoomLayoutState(nextLayout)
  }

  async function patchVocalPlan(blockId: string, patch: { performers?: PerformerRef[]; vocal_direction?: string | null }) {
    const res = await fetch(`/api/works/${workId}/blocks/${blockId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    })
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { error?: string }
      throw new Error(body.error ?? 'Could not save the vocal plan.')
    }
    setFlow(null)
    router.refresh()
  }

  // ─── Guiding line ───────────────────────────────────────────────────

  function handleGuidingLineDoIt(step: GuidingLineStep) {
    if (step.actionTarget === 'hum') {
      handleHum()
    } else if (step.actionTarget === 'splits') {
      scrollToRoster()
    }
  }

  function handleGuidingLineDismiss(step: GuidingLineStep) {
    // Splits dismissals are namespaced per contributor — see
    // lib/catalogue/guiding-line.ts's own `splits:${identityKey}` check.
    const key =
      step.key === 'splits' && step.contributorIdentity ? `splits:${step.contributorIdentity}` : step.key
    appendCookieValue(dismissedCookieName(workId), key)
    router.refresh()
  }

  const lockViews = Object.fromEntries(
    liveLyricsBlocks.map(block => [
      block.id,
      sectionLockView(
        sectionLocks[block.id],
        presence.viewer.userId,
        lockSessionRef.current,
        presence.people
      ),
    ])
  )
  const activeSingerBlock =
    flow?.kind === 'add-singer'
      ? liveLyricsBlocks.find(block => block.id === flow.blockId) ?? null
      : null
  const comparableVersions: ComparableVersion[] = versions.flatMap(version => version.playbackUrl && !version.archivedAt
    ? [{
        id: version.id,
        display: version.display,
        description: version.description,
        playbackUrl: version.playbackUrl,
        durationSeconds: version.durationSeconds,
        createdAt: version.createdAt,
        peaks: version.peaks ?? null,
      }]
    : [])
  const activeVersionCount = versions.filter(version => !version.archivedAt).length
  // Studio Notes now lists song-kind threads only (D-SNK-01, D-SNK-02); the
  // aggregated `studioNotes` list stays available below for the Versions and
  // lyric-block counts, which still need all three kinds.
  const songStudioNotes = useMemo(() => selectSongStudioNotes(studioNotes), [studioNotes])
  const openStudioNoteCount = songStudioNotes.filter(note => note.resolvedAt === null).length
  // The allowlist is every take rendered, active AND archived — because
  // archived rows display their own number too (D-SNK-03). 42-17 checked
  // this against TakeBrowser (which replaces VersionsList as the Takes
  // tab's content): TakeBrowser's own `rows` prop is this same `versions`
  // array, and its ArchivedSection renders every archived row from it
  // unfiltered (`TakeBrowser.tsx:481,575`) — the same set VersionsList
  // rendered. `allRenderedVersionIds` below stays `versions.map(...)`
  // unmodified; the sets agree.
  const allRenderedVersionIds = useMemo(() => versions.map(version => version.id), [versions])
  const unresolvedAudioByVersion = useMemo(
    () => countUnresolvedAudioNotesByVersion(studioNotes, allRenderedVersionIds),
    [studioNotes, allRenderedVersionIds]
  )
  const unresolvedAudioTotal = useMemo(
    () => Object.values(unresolvedAudioByVersion).reduce((sum, count) => sum + count, 0),
    [unresolvedAudioByVersion]
  )
  const unresolvedLyricByBlock = useMemo(() => countUnresolvedLyricNotesByBlock(studioNotes), [studioNotes])
  const versionsDescription = `${activeVersionCount} active ${activeVersionCount === 1 ? 'take' : 'takes'}`
    + (unresolvedAudioTotal > 0 ? ` · ${unresolvedAudioTotal} unresolved ${unresolvedAudioTotal === 1 ? 'comment' : 'comments'}` : '')
  const workingVersionId = versions.find(version => version.isWorking && !version.archivedAt)?.id ?? null
  const workingVersion = workingVersionId ? versions.find(version => version.id === workingVersionId) ?? null : null
  // RoomDockTake is a `Pick<WorkVersion, ...>` (snake_case, the server
  // row's own shape) — VersionCardData is this component's own camelCase
  // presentation type. Adapted here rather than widening RoomDock.tsx's
  // prop, which this plan does not otherwise touch.
  const dockTake: RoomDockTake | null = workingVersion
    ? {
        id: workingVersion.id,
        label: workingVersion.label ?? null,
        source: workingVersion.source ?? 'upload',
        duration_seconds: workingVersion.durationSeconds,
      }
    : null
  // D-18/D-21: the ToDos tab's own count comes from `partitionRoomTodos`,
  // the one call that produces both the sections and the badge, so the
  // badge can never drift from what the tab itself renders
  // (label-integrity-funun — the standing rule, below).
  const roomTodosPartition = useMemo(
    () => partitionRoomTodos(roomTaskRows, presence.viewer.userId),
    [roomTaskRows, presence.viewer.userId]
  )
  // ─── THE STANDING RULE (label-integrity-funun) ─────────────────────────
  // A tab badge must never recompute a count a surface elsewhere already
  // owns. The ToDos tab owns `roomTodosPartition.badge`; this file's own
  // job is only ever to read it, never to re-derive it.
  //
  // 261004-wr2 slice 2, then 42-17 (D-01): these items are whole-song
  // surfaces with no lyric-block anchor (see the deliberation cited in the
  // LAYOUT comment above). This array is, as of the 2026-12-07 closeout
  // fix, EXACTLY `lib/catalogue/room-tab-order.ts`'s `ROOM_TAB_KEYS` —
  // `stream`, `takes`, `diary`, `notes`, `todos`, `song` — no more, no
  // fewer, and `WriterRoomTabItem.key` is typed `RoomTabKey` so the two
  // can't drift silently again. `lyrics` is left where it already is,
  // below the canvas: moving the whole writing surface (locks, comments,
  // suggestions, the pad's own state) into a tab is more than a prop move,
  // so this stays a persistent surface below `<WriterRoomTabs>`, never a
  // tab of its own — see `RoomHero.tsx`'s header for the same point from
  // the hero-tile side.
  //
  // `notes` (StudioNotes' whole-song threads) WAS missing from
  // `ROOM_TAB_KEYS` before the fix (CONTEXT.md's original seven-tab list
  // never named it) even though this array has always rendered it as a
  // real tab — that mismatch is exactly what let a saved order containing
  // `notes` silently lose it on every read. `ROOM_TAB_KEYS` now carries
  // it. RoomComposer's and RoomHero's "Leave a note" verb and the
  // `highlightedStudioNoteId` notification deep link are unaffected;
  // neither ever depended on the stale list.
  //
  // The Diary and Notes items below are STILL the original statement this
  // comment used to make alone: moved verbatim out of the old roomModules
  // array into WriterRoomTabs' own item shape, same JSX, same derived
  // descriptions/counts, reused unmodified. Only Takes (now TakeBrowser,
  // not VersionsList) and the three genuinely new items (stream, todos,
  // song) are new content; the standing badge rule above binds every item
  // in this array, old and new alike.
  const writerRoomTabItems: WriterRoomTabItem[] = [
    {
      key: 'stream',
      label: 'Room',
      description: 'The conversation — chat, takes, tasks, as they happen',
      content: (
        <RoomStream
          rows={streamRows}
          onDeleteMessage={messageId => void handleDeleteRoomMessage(messageId)}
        />
      ),
    },
    {
      key: 'takes',
      label: 'Takes',
      description: versionsDescription,
      content: (
        <TakeBrowser
          workId={workId}
          rows={versions}
          workingVersionId={workingVersionId}
          onActivity={(playing, label) => announceRoomActivity(playing ? 'listening' : 'recently_active', label)}
          commentRefreshes={trackCommentRefreshes}
          onCommentChanged={announceTrackCommentChanged}
          onCompare={() => setFlow({ kind: 'compare-versions' })}
          onRecordOver={version => setFlow({ kind: 'record-over', version })}
          onPullLyrics={versionId => void startLyricLift(versionId)}
          onTakeManaged={handleTakeManaged}
          onTakeRenamed={handleTakeRenamed}
          onWorkingTake={handleWorkingTake}
          onKeeperToggle={handleKeeperToggle}
          draftOwnerId={presence.viewer.userId}
          unresolvedAudioByVersion={unresolvedAudioByVersion}
        />
      ),
    },
    {
      key: 'diary',
      label: 'Diary',
      description: 'Chronological song history',
      content: (
        <DiaryFeed
          entries={diaryEntries}
          layout="compact"
          collapseAfter={6}
          onRemoveNote={eventId => void handleRemoveNote(eventId)}
        />
      ),
    },
    {
      key: 'notes',
      label: 'Notes',
      description: `${openStudioNoteCount} open ${openStudioNoteCount === 1 ? 'thread' : 'threads'}`,
      content: (
        <StudioNotes
          workId={workId}
          viewerUserId={presence.viewer.userId}
          notes={songStudioNotes}
          participants={studioNoteParticipants}
          composerOpen={studioNoteComposerOpen}
          onComposerOpenChange={open => {
            setStudioNoteComposerOpen(open)
            // Clear this value back to null on an explicit close — the one
            // deep-link trigger here with a natural "I'm done" signal to
            // hook. See the openDiaryTab/openStudioNotes comment above:
            // WriterRoomTabs no longer treats a value staying set as a
            // reason to keep fighting the user, but clearing it here still
            // keeps this component's own `writerRoomActiveTab` honest for
            // its scroll-into-view effect, instead of describing a target
            // that's no longer the point.
            if (!open) setWriterRoomActiveTab(current => (current === 'notes' ? null : current))
          }}
          highlightedNoteId={highlightedStudioNoteId}
          onChanged={() => {
            announceRoomActivity('recently_active')
            router.refresh()
          }}
        />
      ),
    },
    {
      key: 'todos',
      label: 'ToDos',
      description: `${roomTodosPartition.room.length + roomTodosPartition.personal.length} total`,
      badge: roomTodosPartition.badge,
      content: (
        <RoomTodos
          tasks={roomTaskRows}
          viewerUserId={presence.viewer.userId}
          onToggle={handleRoomTaskToggle}
        />
      ),
    },
    {
      key: 'song',
      label: 'Song',
      description: 'The whole song, coming together',
      content: <WriterRoomSongPanel />,
    },
  ]

  return (
    <div>
      <WorkHeader
        workId={workId}
        title={header.title}
        ownerHandle={header.ownerHandle}
        contributorNames={header.contributorNames}
        splitsStatus={header.splitsStatus}
        vocalState={header.vocalState}
        primaryPerformerLabel={header.primaryPerformerLabel}
        canEdit={header.canEdit}
        // Both PATCHes fire a diary row via migration 138's own triggers
        // (rename / vocal-state is not diaried itself, but the pad's
        // inheritance-affecting facts downstream may read stale without a
        // refresh) — refresh rather than hand-patch, per this plan's own
        // rule that anything the database derives is the server's to say.
        onTitleChange={() => router.refresh()}
        onVocalStateChange={() => router.refresh()}
      />

      <WriterRoomPresence
        ref={liveRoomRef}
        workId={workId}
        viewer={presence.viewer}
        people={presence.people}
        activity={roomActivity}
        onLiveHint={handleLiveHint}
        onResync={handleRoomResync}
      />

      {/* Compact by default and close to live presence: room access,
          ownership, and invitations are available without occupying the
          whole creative surface. Only one section expands at a time. */}
      {!isEmpty && (
        <div ref={rosterRef} className="mt-4">
          <WorkRoster
            workId={workId}
            members={roster.members}
            viewerTier={roster.viewerTier}
            viewerIsOwner={roster.viewerIsOwner}
            onMemberAdded={() => router.refresh()}
            onWriterPromoted={() => router.refresh()}
          />
        </div>
      )}

      {songPassport !== undefined && (
        <SongPassportPanel
          workId={workId}
          passport={songPassport}
          viewerIsOwner={roster.viewerIsOwner}
          recordingVersions={versions.map(version => ({ id: version.id, label: `${version.display} ${version.description}`.trim() }))}
          songTitle={songTitle}
        />
      )}

      {/* D-06/D-08 replace 005-C's "composer-first" card: RoomHero is the
          first-visit pitch (empty state only), RoomComposer is the
          always-present add affordance rendered once below the panel
          container (see that render, further down this file). AT MOST one
          guiding line stays here, in a populated room, same as before —
          its source and contract are unchanged (carried assumption,
          GuidingLine.tsx's own header). */}
      <div className="mt-4">
        {isEmpty ? (
          <RoomHero
            onHumYourIdea={handleHum}
            onStartWithLyrics={scrollToLyrics}
            onNote={openStudioNotes}
            supportsCapture={supportsCapture}
            onAddAudio={triggerAddAudio}
            onTileActivate={handleRoomHeroTileActivate}
          />
        ) : (
          <GuidingLine
            step={guidingLineStep}
            onDoIt={handleGuidingLineDoIt}
            onDismiss={handleGuidingLineDismiss}
          />
        )}
        {audioUploadPhase && (
          <p role="status" className="mt-2 text-[11px] text-d9mu">
            {audioUploadPhase === 'preparing'
              ? 'Preparing your upload…'
              : audioUploadPhase === 'uploading'
                ? 'Uploading audio…'
                : 'Saving the take…'}
          </p>
        )}
        {audioUploadError && (
          <p role="alert" className="mt-2 text-[11px] text-red-300">
            {audioUploadError}
          </p>
        )}
        {lyricLiftStartError && (
          <p role="alert" className="mt-2 text-[11px] text-red-300">
            {lyricLiftStartError}
          </p>
        )}
        <ReturnedMixReviewCard
          items={returnedMixReviews}
          canCompare={comparableVersions.length >= 2}
          hasWorkingTake={versions.some(version => version.isWorking && !version.archivedAt)}
          onCompare={versionId => setFlow({ kind: 'compare-versions', preferredVersionId: versionId })}
          onReview={handleReturnedMixReview}
        />
        <ProducerHandoffTimeline
          items={producerHandoffs}
          highlightedHandoffId={highlightedHandoffId}
          onCompare={(_handoffId, versionId) => setFlow({ kind: 'compare-versions', preferredVersionId: versionId })}
        />
      </div>

      {activeLyricLift && (
        <div ref={lyricLiftRef}>
          <LyricLiftPanel
            workId={workId}
            lift={activeLyricLift}
            sourceVersion={versions.find(version => version.id === activeLyricLift.versionId) ?? null}
            hasExistingLyrics={liveLyricsBlocks.length > 0}
            onChange={handleLyricLiftChange}
            onApplied={(applied, importedCount) => {
              setActiveLyricLift(applied)
              router.refresh()
              showToast(`${importedCount} ${importedCount === 1 ? 'section' : 'sections'} added — review writer credits when you’re ready`)
            }}
            onDiscarded={() => {
              setActiveLyricLift(null)
              showToast('Lyric draft discarded — the recording is still here')
            }}
          />
        </div>
      )}

      {/* 261004-wr2 slice 2: Takes, Diary, and Notes — whole-song surfaces
          with no lyric-block anchor — get their own tab strip here, above
          the canvas, instead of being interleaved between lyric blocks. */}
      <div ref={writerRoomTabsRef} className="mt-6">
        <WriterRoomTabs
          items={writerRoomTabItems}
          activeKey={writerRoomActiveTab}
          order={tabOrderState}
          onReorder={nextOrder => void handleTabReorder(nextOrder)}
        />
        {tabOrderError && (
          <p role="alert" className="mt-2 text-[11px] text-red-300">
            {tabOrderError}
          </p>
        )}
      </div>

      {/* Roadmap item 6: ONE RoomDock, rendered here — below the panel
          container, outside writerRoomTabItems — so the transport is
          present and reachable regardless of which tab is active, same
          reasoning as the composer immediately below it. 'take' is this
          phase's only legal mode (RoomDock.tsx); the room's current
          working take, outside the archived axis, is what it reads. */}
      <div className="mt-4">
        <RoomDock
          mode="take"
          take={dockTake}
          onTogglePlay={() => announceRoomActivity('listening', workingVersion?.display)}
        />
      </div>

      {/* D-06: ONE RoomComposer, rendered here — below the panel
          container, outside writerRoomTabItems — so it is present
          regardless of which tab is active. Mounting it per tab would
          give each mount its own draft state (RoomComposer.tsx's own
          header comment); mounting it once here is what keeps a draft
          alive across a tab change. This is also why the 005-C
          composer-first ordering test in WorkPage.test.tsx had to invert:
          d9 puts the composer after the stream in source order, not
          before it (see that test's own comment for the citation). */}
      <div className="mt-4">
        <RoomComposer
          onSubmitMessage={text => void postRoomMessage(text)}
          onHum={handleHum}
          onAddAudio={triggerAddAudio}
          onWriteLyrics={scrollToLyrics}
          onNote={openStudioNotes}
          supportsCapture={supportsCapture}
        />
        {messagePostError && (
          <p role="alert" className="mt-2 text-center text-[11px] text-red-300">
            {messagePostError}
          </p>
        )}
      </div>

      {/* The lyric canvas: blocks only, no interleaved modules. Lyric
          reorder keeps its own authoritative persistence path (plan 07's
          reorder RPC); Diary chronology and Takes order are unaffected by
          anything presentation-only here. */}
      <div ref={lyricsRef} className="mt-6">
        <p className="mb-2 text-[13px] font-semibold text-d9ink">Writing surface</p>
        <LyricsPad
          blocks={liveLyricsBlocks}
          draftOwnerId={presence.viewer.userId}
          vocalState={vocalState}
          onHum={handleHum}
          onTextChange={handleTextChange}
          sectionLocks={lockViews}
          onBeginEdit={handleBeginSectionEdit}
          onEndEdit={handleEndSectionEdit}
          onOpenHistory={(blockId, label, currentText) => void handleOpenLyricHistory(blockId, label, currentText)}
          onOpenComments={(blockId, label) => void handleOpenLyricComments(blockId, label)}
          onOpenSuggestions={(blockId, label, currentText) => void handleOpenLyricSuggestions(blockId, label, currentText)}
          suggestionCounts={liveSuggestionCounts}
          unresolvedCommentCounts={unresolvedLyricByBlock}
          onRemoveBlock={blockId => void handleRemoveBlock(blockId)}
          onAddSinger={blockId => setFlow({ kind: 'add-singer', blockId })}
          onDetach={blockId => void handleDetach(blockId)}
          onInsertSingle={handleInsertSingle}
          onInsertRepeat={handleInsertRepeat}
          onReorder={handleReorder}
          onPasteImport={handlePasteImport}
          widthByBlockId={widthByBlockId}
          onWidthChange={handleWidthChange}
        />
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept={AUDIO_FILE_ACCEPT}
        className="hidden"
        disabled={audioUploadPhase !== null}
        onChange={e => void handleFileChosen(e)}
      />

      {/* ── The hygiene moments — every one fires INSIDE an add flow ─── */}

      {flow?.kind === 'hum' && (
        <FlowOverlay>
          <div className="w-full max-w-[380px] rounded-[12px] border border-d9hair bg-d9bg px-6 py-6 text-center">
            <p className="mb-4 text-[13px] font-semibold text-d9ink">Hum it in</p>
            <HumCaptureButton
              workId={workId}
              onCaptured={version => {
                router.refresh()
                requestAiQuestion(version.id)
              }}
            />
            <button
              type="button"
              onClick={() => setFlow(null)}
              className="mt-4 border-0 bg-transparent p-0 text-[11px] text-d9mu hover:text-d9ink"
            >
              Cancel
            </button>
          </div>
        </FlowOverlay>
      )}

      {flow?.kind === 'lyric-lift-offer' && (
        <FlowOverlay>
          <div className="w-full max-w-[430px] rounded-[12px] border border-d9hair bg-d9bg px-6 py-6">
            <p className="text-[10px] font-bold uppercase tracking-[.14em] text-d9mu">Lyric Lift</p>
            <p className="mt-2 text-[14px] font-semibold text-d9ink">Use Lyric Lift to pull lyrics from this recording?</p>
            <p className="mt-2 text-[11px] leading-5 text-d9mu">
              Lyric Lift will transcribe them, organize the likely sections, and place a draft beside your Lyric Blocks for you to review. Nothing is added or credited until you approve it.
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={lyricLiftStartingVersionId === flow.versionId}
                onClick={() => void (async () => {
                  await startLyricLift(flow.versionId)
                  requestAiQuestion(flow.versionId)
                })()}
                className="rounded-[9px] bg-d9ink px-4 py-2 text-[11px] font-semibold text-d9bg disabled:opacity-40"
              >
                {lyricLiftStartingVersionId === flow.versionId ? 'Starting Lyric Lift…' : 'Start Lyric Lift'}
              </button>
              <button type="button" onClick={() => requestAiQuestion(flow.versionId)} className="text-[11px] text-d9mu hover:text-d9ink">
                Not now
              </button>
            </div>
          </div>
        </FlowOverlay>
      )}

      {flow?.kind === 'ai-question' && (
        <AiInvolvedPrompt onYes={() => handleAiYes(flow.versionId)} onNo={() => setFlow(null)} />
      )}

      {/* The once-per-song deliberate minute (003-B) — mounted before this
          song's FIRST AI entry, gated by `humFirstFired` above, never
          again after. */}
      {flow?.kind === 'hum-first' && (
        <HumFirstMoment
          workId={workId}
          songTitle={songTitle}
          onCaptured={version => {
            markHumFirstFired()
            router.refresh()
            setFlow({ kind: 'ai-entry', versionId: flow.pendingVersionId, humanSourceVersionId: version.id })
          }}
          onAttachExisting={() => {
            setFlow({ kind: 'existing-take', targetVersionId: flow.pendingVersionId })
          }}
          onSkip={() => {
            markHumFirstFired()
            setFlow({ kind: 'ai-entry', versionId: flow.pendingVersionId, humanSourceVersionId: null })
          }}
        />
      )}

      {flow?.kind === 'existing-take' && (
        <FlowOverlay>
          <ExistingTakePicker
            takes={eligibleEarlierTakes(versions, flow.targetVersionId)}
            onSelect={humanSourceVersionId => {
              markHumFirstFired()
              setFlow({
                kind: 'ai-entry',
                versionId: flow.targetVersionId,
                humanSourceVersionId,
              })
            }}
            onBack={() => setFlow({ kind: 'hum-first', pendingVersionId: flow.targetVersionId })}
          />
        </FlowOverlay>
      )}

      {flow?.kind === 'ai-entry' && (
        <FlowOverlay>
          <div className="w-full max-w-[480px]">
            <AiEntryFlow
              workId={workId}
              songTitle={songTitle}
              priorAiEntryCount={priorAiEntryCount}
              versionId={flow.versionId}
              humanSourceVersionId={flow.humanSourceVersionId}
              existingTakes={versions}
              onFiled={(result: AiEntryFlowResult) => {
                router.refresh()
                if (result.guidance) {
                  // The re-author moment, mounted where the artist meets
                  // THIS entry (right after filing it) — never stapled
                  // onto a diary row (DiaryFeed's own header comment). The
                  // headline uses the LABEL, not the raw component value —
                  // same translated vocabulary AiEntryFlow.tsx's own
                  // two-door chips already render outside its receipt
                  // block, never a second, ad hoc rendering of the enum.
                  setFlow({
                    kind: 'reauthor',
                    headline: `${AI_ENTRY_COMPONENT_LABELS[result.data.component]} — this song's newest AI contribution`,
                    component: result.data.component,
                  })
                } else {
                  setFlow(null)
                }
              }}
              onCancel={() => setFlow(null)}
            />
          </div>
        </FlowOverlay>
      )}

      {flow?.kind === 'reauthor' && (
        <FlowOverlay>
          <div className="w-full max-w-[420px]">
            <ReauthorPrompt
              entryHeadline={flow.headline}
              onReauthor={() => {
                const component = flow.component
                setFlow(null)
                if (component === 'lyric') scrollToLyrics()
                else handleHum()
              }}
              onKeepAsIs={() => setFlow(null)}
            />
          </div>
        </FlowOverlay>
      )}

      {activeSingerBlock && (
        <FlowOverlay>
          <SingerPicker
            candidates={singerCandidates}
            currentPerformers={activeSingerBlock.performers}
            currentDirection={activeSingerBlock.vocal_direction ?? null}
            initialMode={
              activeSingerBlock.vocal_direction && activeSingerBlock.performers.length === 0
                ? 'direction'
                : 'person'
            }
            onSavePerformers={performers => patchVocalPlan(activeSingerBlock.id, { performers })}
            onSaveDirection={direction => patchVocalPlan(activeSingerBlock.id, { vocal_direction: direction })}
            onCancel={() => setFlow(null)}
          />
        </FlowOverlay>
      )}

      {flow?.kind === 'compare-versions' && comparableVersions.length >= 2 && (
        <FlowOverlay>
          <VersionComparisonPanel
            workId={workId}
            versions={comparableVersions}
            workingVersionId={versions.find(version => version.isWorking)?.id ?? null}
            preferredVersionId={flow.preferredVersionId ?? null}
            onClose={() => setFlow(null)}
            onActivity={(playing, display) => announceRoomActivity(
              playing ? 'listening' : 'recently_active',
              playing ? `${display} comparison` : undefined
            )}
            onCommentChanged={announceTrackCommentChanged}
            refreshToken={Object.values(trackCommentRefreshes).reduce((total, value) => total + value, 0)}
          />
        </FlowOverlay>
      )}

      {flow?.kind === 'record-over' && (
        <FlowOverlay>
          <RecordOverBeatStudio
            workId={workId}
            baseVersionId={flow.version.id}
            baseDisplay={flow.version.display}
            baseDescription={flow.version.description}
            playbackUrl={flow.version.playbackUrl}
            handoffRecipients={presence.people
              .filter(person => person.userId !== presence.viewer.userId)
              .map(person => ({ userId: person.userId, name: person.name }))}
            onSaved={() => {
              setFlow(null)
              router.refresh()
            }}
            onClose={() => {
              setFlow(null)
              router.refresh()
            }}
          />
        </FlowOverlay>
      )}

      {lyricHistory && (
        <FlowOverlay>
          <LyricHistoryPanel
            label={lyricHistory.label}
            currentText={lyricHistory.currentText}
            snapshots={lyricHistory.snapshots}
            loading={lyricHistory.loading}
            error={lyricHistory.error}
            restoringId={lyricHistory.restoringId}
            onRestore={snapshotId => void handleRestoreLyricSnapshot(snapshotId)}
            onClose={() => setLyricHistory(null)}
          />
        </FlowOverlay>
      )}

      {lyricComments && (
        <FlowOverlay>
          <LyricCommentsPanel
            workId={workId}
            label={lyricComments.label}
            comments={lyricComments.comments}
            participants={lyricComments.participants}
            loading={lyricComments.loading}
            error={lyricComments.error}
            saving={lyricComments.saving}
            resolvingId={lyricComments.resolvingId}
            onSubmit={handleSubmitLyricComment}
            onSetResolved={handleSetLyricCommentResolved}
            onReactionChanged={() => void refreshLyricComments(lyricComments.blockId)}
            onClose={() => setLyricComments(null)}
          />
        </FlowOverlay>
      )}

      {lyricSuggestions && (
        <FlowOverlay>
          <LyricSuggestionPanel
            label={lyricSuggestions.label}
            currentText={lyricSuggestions.currentText}
            suggestions={lyricSuggestions.suggestions}
            participants={lyricSuggestions.participants}
            loading={lyricSuggestions.loading}
            saving={lyricSuggestions.saving}
            error={lyricSuggestions.error}
            onCreate={handleCreateLyricSuggestion}
            onDecision={handleLyricSuggestionDecision}
            onClose={() => setLyricSuggestions(null)}
          />
        </FlowOverlay>
      )}

      {toast && (
        <Toast
          message={toast}
          onView={() => {
            openDiaryTab()
            setToast(null)
          }}
          onDismiss={() => setToast(null)}
        />
      )}
    </div>
  )
}
