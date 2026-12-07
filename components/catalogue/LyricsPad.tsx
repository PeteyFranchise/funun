'use client'

import { Fragment, useCallback, useEffect, useRef, useState } from 'react'
import type { ClipboardEvent } from 'react'
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import {
  SortableContext,
  rectSortingStrategy,
  sortableKeyboardCoordinates,
  useSortable,
  arrayMove,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { BLOCK_TYPE_LABELS, BLOCK_TYPE_VALUES, deriveBlockNumerals, resolveRepeat } from '@/lib/catalogue/blocks'
import type { SectionLockView } from '@/lib/catalogue/room-collaboration'
import type { WriterRoomLayoutWidth } from '@/lib/catalogue/writer-room-layout'
import type { LyricBlock, LyricBlockType, WorkVocalState } from '@/types/catalogue'
import {
  LyricBlockCard,
  type LyricBlockAuthor,
  type LyricBlockLockState,
  type LyricBlockSinger,
} from './LyricBlockCard'
import { CopyLyricMenu } from './CopyLyricMenu'
import { clearTextDraft, readTextDraft, writeTextDraft } from '@/lib/catalogue/local-drafts'

// ─── The lyrics pad — sortable container, header, insert-anywhere ──────
// (sketch 006-A)
//
// This is the second half of what an artist owns — the hum evidences the
// melody, the pad evidences the words. Structure, positions and repeat
// links are consumed exactly as plan 02's pure module and plan 07's
// routes shaped them; nothing here recomputes a numeral, a repeat's
// text, or an export string (see LyricBlockCard.tsx and CopyLyricMenu.tsx
// for where those specific prohibitions live).
//
// Every mutation is a callback prop — this component performs no fetch.
// `onReorder` is awaited so a plan-07 409 (a real, expected outcome in a
// shared pad under concurrent editing) can revert the optimistic order
// rather than leave the pad showing a sequence the server never accepted.
//
// MODULES (261004-wr2 slice 4) — REVERSED IN PART (42-18, D-30, owner
// 2026-12-05): this component used to also interleave whole-song "room
// modules" (Versions/Diary/Studio Notes) between lyric blocks via a
// now-deleted modules prop and a private per-viewer `work_room_layouts`
// layout — the "hybrid grid." Slice 2 moved those three surfaces to
// WriterRoomTabs (see WorkPage.tsx's LAYOUT comment) and stopped
// supplying that prop, which left the interleaving branch permanently
// unreachable; slice 4 removed it for good. That half stays true: the
// modules prop is gone, module interleaving is NOT restored, and the
// whole-song surfaces remain tabs. See
// `.planning/deliberations/writers-room-canvas-vs-tabs.md`.
//
// What 42-18 restores is narrower than the old hybrid grid: PER-LYRIC-
// BLOCK WIDTH only (`onWidthChange`/`widthByBlockId` below), persisted
// through the same `work_room_layouts` row and the same PUT route the
// hybrid grid used, now re-scoped by `lib/catalogue/writer-room-layout.ts`
// to lyric widths alone (its own header has the module-key retirement
// reasoning). A block still renders exactly where its position puts it
// among the other lyric blocks — width changes how wide it draws, never
// what sits next to it or in what order.

export type LyricsPadBlock = LyricBlock & {
  /** The ✍ writer badge's display info. Null when unresolved or (per LyricBlockCard) suppressed on a repeat. Resolved upstream — this component does no user-id lookup of its own. */
  authorDisplay: LyricBlockAuthor | null
  /** The 🎤 declared singer cluster's display info, resolved from `performers` upstream. */
  singerDisplays: LyricBlockSinger[]
}

export type LyricsPadProps = {
  blocks: LyricsPadBlock[]
  draftOwnerId?: string
  vocalState: WorkVocalState
  onHum: () => void
  /** Debounced internally — see AUTOSAVE_DEBOUNCE_MS below — before this fires. */
  onTextChange: (blockId: string, text: string) => Promise<boolean>
  sectionLocks: Record<string, SectionLockView>
  onBeginEdit: (blockId: string, takeover?: boolean) => Promise<boolean>
  onEndEdit: (blockId: string) => Promise<void>
  onOpenHistory: (blockId: string, label: string, currentText: string) => void
  onOpenComments?: (blockId: string, label: string) => void
  onOpenSuggestions?: (blockId: string, label: string, currentText: string) => void
  suggestionCounts?: Record<string, number>
  /** Unresolved Studio Note count per block, keyed the same way as `suggestionCounts`. */
  unresolvedCommentCounts?: Record<string, number>
  onAddSinger: (blockId: string) => void
  onDetach: (blockId: string) => void
  /** Delete a section. The card confirms in place first when the block still holds words. */
  onRemoveBlock: (blockId: string) => void
  /** `index` undefined appends at the end (the bottom add-section row); a number inserts at that gap (a divider). */
  onInsertSingle: (blockType: LyricBlockType, index: number | undefined, customLabel?: string) => void
  onInsertRepeat: (sourceBlockId: string, index: number | undefined) => void
  /** Should reject (throw) on failure — a 409 reverts the optimistic order and surfaces the thrown message. */
  onReorder: (order: { id: string; position: number }[]) => Promise<void>
  /** Bulk paste on an empty pad — plan 07's `paste` creation shape, never one giant block. */
  onPasteImport: (text: string) => void
  /** D-30: per-block width preference, keyed by block id. A missing entry means full width — the familiar default. */
  widthByBlockId?: Record<string, WriterRoomLayoutWidth>
  /** Should reject (throw) on failure — same optimistic-update-and-revert contract as `onReorder`. */
  onWidthChange: (blockId: string, width: WriterRoomLayoutWidth) => Promise<void>
}

// Migration 138's edit trigger fires once per SAVE, not per keystroke —
// this debounce is what keeps the diary reading as section-level history
// ("Chorus edited by @peterzora · just now") instead of a wall of
// "lyrics changed" entries for every letter typed.
const AUTOSAVE_DEBOUNCE_MS = 600

function lyricDraftKey(ownerId: string, blockId: string): string {
  return `funun:user:${ownerId}:lyric-block:${blockId}:draft`
}

const ADD_SECTION_TYPES = BLOCK_TYPE_VALUES // sketch 006-A's own order: Verse, Pre-Chorus, Chorus, Bridge, Intro, Outro, Hook, Custom

// ─── Add-section chip row (sketch 006-A) ────────────────────────────────
// Custom-named sections never renumber (RENUMBERING RULE) — this is the
// one chip that asks for a label first, via an inline field rather than
// a native `window.prompt` (untestable, and out of step with this
// codebase's inline-form convention — see ChecklistAdmin.tsx).

function AddSectionChips({
  onPick,
  onPickCustom,
}: {
  onPick: (blockType: Exclude<LyricBlockType, 'custom'>) => void
  onPickCustom: (label: string) => void
}) {
  const [customOpen, setCustomOpen] = useState(false)
  const [customLabel, setCustomLabel] = useState('')

  return (
    <div className="flex flex-wrap items-center gap-[7px]">
      {ADD_SECTION_TYPES.map(blockType => {
        if (blockType === 'custom') {
          return (
            <span key="custom" className="inline-flex items-center gap-[6px]">
              {customOpen ? (
                <>
                  <input
                    value={customLabel}
                    onChange={event => setCustomLabel(event.target.value)}
                    placeholder="Section name"
                    className="w-28 rounded-full border border-d9hair bg-transparent px-[10px] py-[5px] text-[12px] text-d9ink outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const trimmed = customLabel.trim()
                      if (!trimmed) return
                      onPickCustom(trimmed)
                      setCustomLabel('')
                      setCustomOpen(false)
                    }}
                    className="rounded-full border border-d9hair px-[10px] py-[5px] text-[12px] font-semibold text-d9mu hover:text-d9ink"
                  >
                    Add
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => setCustomOpen(true)}
                  className="rounded-full border border-d9hair px-[13px] py-[6px] text-[12px] font-semibold text-d9mu hover:text-d9ink"
                >
                  ＋ Custom…
                </button>
              )}
            </span>
          )
        }
        return (
          <button
            key={blockType}
            type="button"
            onClick={() => onPick(blockType)}
            className="rounded-full border border-d9hair px-[13px] py-[6px] text-[12px] font-semibold text-d9mu hover:border-d9ac hover:text-d9ink"
          >
            ＋ {BLOCK_TYPE_LABELS[blockType]}
          </button>
        )
      })}
    </div>
  )
}

// ─── Insert-anywhere divider (INSERT-ANYWHERE RULE) ─────────────────────
// Revealed on hover (opacity), tappable on touch — a plus affordance that
// opens a mini chip row inserting exactly at this gap. "Chorus repeat" is
// offered FIRST once a chorus exists, ahead of the ordinary chips.
// Fallback ladder when a gap isn't the right tool: the end-of-song add-
// section row below the blocks, then dragging into place.

function InsertDivider({
  index,
  hasChorus,
  isOpen,
  onToggle,
  onInsertRepeat,
  onInsertSingle,
  onInsertCustom,
}: {
  index: number
  hasChorus: boolean
  isOpen: boolean
  onToggle: () => void
  onInsertRepeat: () => void
  onInsertSingle: (blockType: Exclude<LyricBlockType, 'custom'>) => void
  onInsertCustom: (label: string) => void
}) {
  return (
    <div className="group relative flex h-3 items-center justify-center">
      <button
        type="button"
        onClick={onToggle}
        aria-label={`Insert a section here (position ${index + 1})`}
        className="z-10 flex h-5 w-5 items-center justify-center rounded-full border border-d9hair bg-d9sf text-[12px] leading-none text-d9mu opacity-0 transition-opacity focus:opacity-100 group-hover:opacity-100 hover:text-d9ink"
      >
        +
      </button>
      {isOpen && (
        <div className="absolute top-full z-20 mt-1 flex flex-wrap items-center gap-[7px] rounded-[10px] border border-d9hair bg-d9sf p-2 shadow-2xl">
          {hasChorus && (
            <button
              type="button"
              onClick={onInsertRepeat}
              className="rounded-full border border-d9ac/50 px-[13px] py-[6px] text-[12px] font-semibold text-d9ac hover:text-d9ink"
            >
              ↺ Chorus repeat
            </button>
          )}
          <AddSectionChips onPick={onInsertSingle} onPickCustom={onInsertCustom} />
        </div>
      )}
    </div>
  )
}

// ─── Width affordance (D-30) ────────────────────────────────────────────
// Full or half, per lyric block. The active state is the plain ink token,
// not an accent fill — this is a presentation toggle, not a doing or
// people fact.

function WidthToggle({ width, onToggle }: { width: WriterRoomLayoutWidth; onToggle: () => void }) {
  const isHalf = width === 'half'
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={isHalf ? 'Make this section full width' : 'Make this section half width'}
      className={`rounded-full border px-[10px] py-[3px] text-[10px] font-semibold ${
        isHalf ? 'border-d9ink text-d9ink' : 'border-d9hair text-d9mu hover:text-d9ink'
      }`}
    >
      {isHalf ? '½ width' : 'Full width'}
    </button>
  )
}

// ─── The sortable wrapper — dnd-kit's useSortable feeding LyricBlockCard ─
// Same sensor/strategy shape as components/admin/ChecklistAdmin.tsx.

function SortableLyricBlock({
  sortableId,
  label,
  text,
  isRepeat,
  author,
  vocalState,
  singers,
  vocalDirection,
  lockState,
  onTextChange,
  onBeginEdit,
  onTakeOver,
  onEndEdit,
  onOpenHistory,
  onOpenComments,
  onOpenSuggestions,
  suggestionCount,
  unresolvedCommentCount,
  onAddSinger,
  onDetach,
  onRemove,
}: {
  sortableId: string
  label: string
  text: string
  isRepeat: boolean
  author: LyricBlockAuthor | null
  vocalState: WorkVocalState
  singers: LyricBlockSinger[]
  vocalDirection: string | null
  lockState: LyricBlockLockState
  onTextChange: (text: string) => void
  onBeginEdit: () => void
  onTakeOver: () => void
  onEndEdit: () => void
  onOpenHistory: () => void
  onOpenComments?: () => void
  onOpenSuggestions?: () => void
  suggestionCount: number
  unresolvedCommentCount?: number
  onAddSinger: () => void
  onDetach: () => void
  onRemove: () => void
}) {
  const { setNodeRef, setActivatorNodeRef, attributes, listeners, transform, transition, isDragging } = useSortable({
    id: sortableId,
  })
  const style = { transform: CSS.Transform.toString(transform), transition }

  return (
    <LyricBlockCard
      label={label}
      text={text}
      isRepeat={isRepeat}
      author={author}
      vocalState={vocalState}
      singers={singers}
      vocalDirection={vocalDirection}
      lockState={lockState}
      onTextChange={onTextChange}
      onBeginEdit={onBeginEdit}
      onTakeOver={onTakeOver}
      onEndEdit={onEndEdit}
      onOpenHistory={onOpenHistory}
      onOpenComments={onOpenComments}
      onOpenSuggestions={onOpenSuggestions}
      suggestionCount={suggestionCount}
      unresolvedCommentCount={unresolvedCommentCount}
      onAddSinger={onAddSinger}
      onDetach={onDetach}
      onRemove={onRemove}
      containerRef={setNodeRef}
      containerStyle={style}
      dragHandleRef={setActivatorNodeRef}
      dragHandleAttributes={attributes}
      dragHandleListeners={listeners}
      isDragging={isDragging}
    />
  )
}

// ─── LyricsPad ───────────────────────────────────────────────────────────

export function LyricsPad({
  blocks,
  draftOwnerId = 'viewer',
  vocalState,
  onHum,
  onTextChange,
  sectionLocks,
  onBeginEdit,
  onEndEdit,
  onOpenHistory,
  onOpenComments,
  onOpenSuggestions,
  suggestionCounts = {},
  unresolvedCommentCounts = {},
  onAddSinger,
  onDetach,
  onRemoveBlock,
  onInsertSingle,
  onInsertRepeat,
  onReorder,
  onPasteImport,
  widthByBlockId = {},
  onWidthChange,
}: LyricsPadProps) {
  const labeled = deriveBlockNumerals(blocks)
  const byId = new Map(blocks.map(block => [block.id, block]))

  const [order, setOrder] = useState<string[]>(() => labeled.map(block => block.id))
  const [reorderError, setReorderError] = useState<string | null>(null)
  const [openDivider, setOpenDivider] = useState<number | null>(null)
  const [widthOverride, setWidthOverride] = useState<Record<string, WriterRoomLayoutWidth>>({})
  const [widthError, setWidthError] = useState<string | null>(null)
  const [pendingText, setPendingText] = useState<Record<string, string>>({})
  const [acquiringBlockId, setAcquiringBlockId] = useState<string | null>(null)
  const [saveErrors, setSaveErrors] = useState<Record<string, string>>({})
  const pendingTextRef = useRef<Record<string, string>>({})
  const timersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({})

  // Resync the visual order whenever the SET of block ids actually
  // changes (an add, a delete, or an externally-applied reorder) — never
  // on every render, which would clobber an in-flight optimistic drag.
  const blockIdsKey = blocks.map(block => block.id).join(',')
  useEffect(() => {
    setOrder(labeled.map(block => block.id))
    // labeled is derived from blocks on every render; blockIdsKey is the
    // intentionally narrower dependency — see comment above.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blockIdsKey, draftOwnerId])

  useEffect(() => {
    const recovered: Record<string, string> = {}
    for (const block of blocks) {
      const draft = readTextDraft(lyricDraftKey(draftOwnerId, block.id))
      if (draft && draft.text !== block.text && draft.baseText === block.text) {
        recovered[block.id] = draft.text
        pendingTextRef.current[block.id] = draft.text
      }
    }
    if (Object.keys(recovered).length > 0) setPendingText(current => ({ ...current, ...recovered }))
    // Recovery is intentionally keyed to the set of sections, not every
    // server refresh; a stale local draft must not overwrite newer words.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blockIdsKey, draftOwnerId])

  // Drop a pending (debounced-but-not-yet-confirmed) text override once
  // the caller's own `blocks` prop catches up to it — keeps a slow
  // network from flashing a textarea back to stale text mid-debounce,
  // without holding a stale override forever if the caller's state moves
  // on for some other reason.
  useEffect(() => {
    setPendingText(prev => {
      let changed = false
      const next = { ...prev }
      for (const block of blocks) {
        if (next[block.id] !== undefined && next[block.id] === block.text) {
          delete next[block.id]
          delete pendingTextRef.current[block.id]
          clearTextDraft(lyricDraftKey(draftOwnerId, block.id))
          changed = true
        }
      }
      return changed ? next : prev
    })
  }, [blocks, draftOwnerId])

  useEffect(() => {
    const timers = timersRef.current
    return () => {
      Object.values(timers).forEach(clearTimeout)
    }
  }, [])

  // Drop a width override once the caller's own `widthByBlockId` prop
  // catches up to it — same shape as the pending-text drop above, kept
  // separate because width and text are independent save paths.
  useEffect(() => {
    setWidthOverride(prev => {
      let changed = false
      const next = { ...prev }
      for (const [blockId, width] of Object.entries(prev)) {
        if (widthByBlockId[blockId] === width) {
          delete next[blockId]
          changed = true
        }
      }
      return changed ? next : prev
    })
  }, [widthByBlockId])

  const widthFor = useCallback(
    (blockId: string): WriterRoomLayoutWidth => widthOverride[blockId] ?? widthByBlockId[blockId] ?? 'full',
    [widthByBlockId, widthOverride]
  )

  const handleWidthToggle = useCallback(
    async (blockId: string) => {
      const current = widthOverride[blockId] ?? widthByBlockId[blockId] ?? 'full'
      const next: WriterRoomLayoutWidth = current === 'half' ? 'full' : 'half'
      setWidthOverride(prevState => ({ ...prevState, [blockId]: next }))
      setWidthError(null)
      try {
        await onWidthChange(blockId, next)
      } catch (err) {
        setWidthOverride(prevState => ({ ...prevState, [blockId]: current }))
        setWidthError(err instanceof Error ? err.message : "Couldn't save the new width — try again.")
      }
    },
    [onWidthChange, widthByBlockId, widthOverride]
  )

  const saveBlockText = useCallback(
    async (blockId: string, text: string): Promise<boolean> => {
      try {
        const saved = await onTextChange(blockId, text)
        if (!saved) {
          setSaveErrors(current => ({
            ...current,
            [blockId]: 'This section changed hands before the save completed. Your words are still visible here so you can copy them.',
          }))
          return false
        }
        if (pendingTextRef.current[blockId] === text) {
          delete pendingTextRef.current[blockId]
          clearTextDraft(lyricDraftKey(draftOwnerId, blockId))
          setPendingText(current => {
            if (current[blockId] !== text) return current
            const next = { ...current }
            delete next[blockId]
            return next
          })
        }
        setSaveErrors(current => {
          if (!current[blockId]) return current
          const next = { ...current }
          delete next[blockId]
          return next
        })
        return true
      } catch {
        setSaveErrors(current => ({
          ...current,
          [blockId]: 'Could not save this section. Your words are still visible here so you can copy them.',
        }))
        return false
      }
    },
    [draftOwnerId, onTextChange]
  )

  const handleBlockTextChange = useCallback(
    (blockId: string, text: string) => {
      pendingTextRef.current[blockId] = text
      const baseText = blocks.find(block => block.id === blockId)?.text ?? ''
      writeTextDraft(lyricDraftKey(draftOwnerId, blockId), text, baseText)
      setPendingText(prev => ({ ...prev, [blockId]: text }))
      setSaveErrors(current => {
        if (!current[blockId]) return current
        const next = { ...current }
        delete next[blockId]
        return next
      })
      const existing = timersRef.current[blockId]
      if (existing) clearTimeout(existing)
      timersRef.current[blockId] = setTimeout(() => {
        void saveBlockText(blockId, text)
      }, AUTOSAVE_DEBOUNCE_MS)
    },
    [blocks, draftOwnerId, saveBlockText]
  )

  const handleBeginEditing = useCallback(
    async (blockId: string, takeover = false) => {
      setAcquiringBlockId(blockId)
      const granted = await onBeginEdit(blockId, takeover).catch(() => false)
      setAcquiringBlockId(current => (current === blockId ? null : current))
      if (!granted) {
        setSaveErrors(current => ({
          ...current,
          [blockId]: takeover
            ? 'Could not take over this section. Refresh and try again.'
            : 'Another writer reserved this section first. You can wait or choose Take over.',
        }))
      }
    },
    [onBeginEdit]
  )

  const handleEndEditing = useCallback(
    async (blockId: string) => {
      const timer = timersRef.current[blockId]
      if (timer) {
        clearTimeout(timer)
        delete timersRef.current[blockId]
      }
      const pending = pendingTextRef.current[blockId]
      const saved = pending === undefined ? true : await saveBlockText(blockId, pending)
      if (saved) await onEndEdit(blockId)
    },
    [onEndEdit, saveBlockText]
  )

  const handleOpenBlockHistory = useCallback(
    async (blockId: string, label: string, currentText: string) => {
      const timer = timersRef.current[blockId]
      if (timer) {
        clearTimeout(timer)
        delete timersRef.current[blockId]
      }

      const pending = pendingTextRef.current[blockId]
      if (pending !== undefined) {
        const saved = await saveBlockText(blockId, pending)
        if (!saved) return
      }
      if (sectionLocks[blockId]?.state === 'mine') await onEndEdit(blockId)
      onOpenHistory(blockId, label, pending ?? currentText)
    },
    [onEndEdit, onOpenHistory, saveBlockText, sectionLocks]
  )

  const handleOpenBlockComments = useCallback(
    async (blockId: string, label: string) => {
      if (!onOpenComments) return
      const timer = timersRef.current[blockId]
      if (timer) {
        clearTimeout(timer)
        delete timersRef.current[blockId]
      }

      const pending = pendingTextRef.current[blockId]
      if (pending !== undefined) {
        const saved = await saveBlockText(blockId, pending)
        if (!saved) return
      }
      if (sectionLocks[blockId]?.state === 'mine') await onEndEdit(blockId)
      onOpenComments(blockId, label)
    },
    [onEndEdit, onOpenComments, saveBlockText, sectionLocks]
  )

  const handleOpenBlockSuggestions = useCallback(
    async (blockId: string, label: string, currentText: string) => {
      if (!onOpenSuggestions) return
      const timer = timersRef.current[blockId]
      if (timer) {
        clearTimeout(timer)
        delete timersRef.current[blockId]
      }

      const pending = pendingTextRef.current[blockId]
      if (pending !== undefined) {
        const saved = await saveBlockText(blockId, pending)
        if (!saved) return
      }
      if (sectionLocks[blockId]?.state === 'mine') await onEndEdit(blockId)
      onOpenSuggestions(blockId, label, pending ?? currentText)
    },
    [onEndEdit, onOpenSuggestions, saveBlockText, sectionLocks]
  )

  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  )

  const orderedBlocks = order
    .map(id => labeled.find(block => block.id === id))
    .filter((block): block is (typeof labeled)[number] => Boolean(block))

  const hasChorus = blocks.some(block => block.block_type === 'chorus')
  const chorusBlocksInOrder = labeled.filter(block => block.block_type === 'chorus')
  const latestChorusId =
    chorusBlocksInOrder.length > 0 ? chorusBlocksInOrder[chorusBlocksInOrder.length - 1].id : null

  const handleDragEnd = useCallback(
    async (event: DragEndEvent) => {
      const { active, over } = event
      if (!over || active.id === over.id) return

      const oldIndex = order.indexOf(String(active.id))
      const newIndex = order.indexOf(String(over.id))
      if (oldIndex === -1 || newIndex === -1) return

      const snapshot = order
      const reordered = arrayMove(order, oldIndex, newIndex)
      setOrder(reordered)
      setReorderError(null)
      try {
        await onReorder(reordered.map((id, position) => ({ id, position })))
      } catch (err) {
        setOrder(snapshot)
        setReorderError(err instanceof Error ? err.message : "Couldn't save the new order — try again.")
      }
    },
    [onReorder, order]
  )

  const handlePaste = (event: ClipboardEvent<HTMLTextAreaElement>) => {
    const text = event.clipboardData.getData('text')
    if (!text.trim()) return
    event.preventDefault()
    onPasteImport(text)
  }

  const addSectionAt = (index: number | undefined) => ({
    onPick: (blockType: Exclude<LyricBlockType, 'custom'>) => {
      onInsertSingle(blockType, index)
      setOpenDivider(null)
    },
    onPickCustom: (label: string) => {
      onInsertSingle('custom', index, label)
      setOpenDivider(null)
    },
  })

  const bottomChips = addSectionAt(undefined)

  function renderLyricItem({
    block,
    canonicalIndex,
    sortableId,
  }: {
    block: (typeof labeled)[number]
    canonicalIndex: number
    sortableId: string
  }) {
    const resolved = resolveRepeat(block, byId)
    const dividerChips = addSectionAt(canonicalIndex)
    const text = resolved.isRepeat ? resolved.text : (pendingText[block.id] ?? resolved.text)
    const width = widthFor(block.id)

    return (
      <Fragment key={sortableId}>
        <div className="w-full">
          <InsertDivider
            index={canonicalIndex}
            hasChorus={hasChorus}
            isOpen={openDivider === canonicalIndex}
            onToggle={() => setOpenDivider(current => (current === canonicalIndex ? null : canonicalIndex))}
            onInsertRepeat={() => {
              if (latestChorusId) onInsertRepeat(latestChorusId, canonicalIndex)
              setOpenDivider(null)
            }}
            onInsertSingle={dividerChips.onPick}
            onInsertCustom={dividerChips.onPickCustom}
          />
        </div>
        {/* D-30: the mobile override (`w-full`) is present on every block,
            full or half — a half-width lyric block on a phone is
            unreadable, so the two-up split only applies from `lg:` up. */}
        <div data-writer-room-item className={`w-full ${width === 'half' ? 'lg:w-[calc(50%-6px)]' : 'lg:w-full'}`}>
          <div className="mb-1 flex justify-end">
            <WidthToggle width={width} onToggle={() => void handleWidthToggle(block.id)} />
          </div>
          <SortableLyricBlock
            sortableId={sortableId}
            label={block.label}
            text={text}
            isRepeat={resolved.isRepeat}
            author={block.authorDisplay}
            vocalState={vocalState}
            singers={block.singerDisplays}
            vocalDirection={block.vocal_direction ?? null}
            lockState={
              acquiringBlockId === block.id
                ? { state: 'acquiring' }
                : (sectionLocks[block.id] ?? { state: 'available' })
            }
            onTextChange={value => handleBlockTextChange(block.id, value)}
            onBeginEdit={() => void handleBeginEditing(block.id)}
            onTakeOver={() => void handleBeginEditing(block.id, true)}
            onEndEdit={() => void handleEndEditing(block.id)}
            onOpenHistory={() => void handleOpenBlockHistory(block.id, block.label, text)}
            onOpenComments={onOpenComments ? () => void handleOpenBlockComments(block.id, block.label) : undefined}
            onOpenSuggestions={onOpenSuggestions ? () => void handleOpenBlockSuggestions(block.id, block.label, text) : undefined}
            suggestionCount={suggestionCounts[block.id] ?? 0}
            unresolvedCommentCount={unresolvedCommentCounts[block.id] ?? 0}
            onAddSinger={() => onAddSinger(block.id)}
            onDetach={() => onDetach(block.id)}
            onRemove={() => onRemoveBlock(block.id)}
          />
        </div>
      </Fragment>
    )
  }

  return (
    <div>
      {/* Header — autosave status + the melody button. The work's TITLE
          input is deliberately NOT here: it lives once, in plan 11's
          WorkHeader, so a live rename input never exists twice on the
          same page. */}
      <div className="mb-[10px] flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-d9hair bg-d9sf px-4 py-[14px]">
        <div>
          <p className="text-[11px] text-d9mu">lyrics saving automatically · every edit timestamped</p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <CopyLyricMenu blocks={blocks} />
          {/* The hum stays one tap from the words — lyrics and melody
              are the two halves of what an artist owns. */}
          <button
            type="button"
            onClick={onHum}
            className="whitespace-nowrap rounded-[9px] border border-d9ac/40 bg-d9ac/10 px-[13px] py-[7px] text-[12px] font-semibold text-d9ac hover:text-d9ink"
          >
            🎙 Add the melody — hum it
          </button>
        </div>
      </div>

      {reorderError && (
        <p role="alert" className="mb-[8px] text-[11px] text-rose-400">
          {reorderError}
        </p>
      )}

      {widthError && (
        <p role="alert" className="mb-[8px] text-[11px] text-rose-400">
          {widthError}
        </p>
      )}

      {Object.entries(saveErrors).map(([blockId, message]) => (
        <p key={blockId} role="alert" className="mb-[8px] text-[11px] text-rose-300">
          {message}
        </p>
      ))}

      {orderedBlocks.length === 0 ? (
        <div className="mb-[9px] rounded-[12px] border border-d9hair bg-d9sf px-4 py-4">
          <textarea
            onPaste={handlePaste}
            placeholder="Paste a full lyric here to auto-split it into sections, or add one below —"
            rows={3}
            className="mb-3 w-full resize-none rounded-[10px] border border-d9hair bg-transparent px-3 py-2 text-[13px] text-d9ink outline-none placeholder:text-d9mu"
          />
          <p className="mb-[7px] text-[11px] text-d9mu">Add a section —</p>
          <AddSectionChips onPick={bottomChips.onPick} onPickCustom={bottomChips.onPickCustom} />
        </div>
      ) : (
        <>
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
            <SortableContext items={order} strategy={rectSortingStrategy}>
              {/* D-30's grid wrapper — the data attribute the superseded
                  WorkPage.test.tsx absence assertion once named, now a
                  presence: two-up width placement needs a container,
                  which the pre-42-18 plain sortable list did not have. */}
              <div data-writer-room-grid className="flex flex-wrap gap-3">
                {orderedBlocks.map((block, index) => renderLyricItem({
                  block,
                  canonicalIndex: index,
                  sortableId: block.id,
                }))}
              </div>
            </SortableContext>
          </DndContext>

          <p className="mb-[7px] mt-1 text-[11px] text-d9mu">Add a section —</p>
          <AddSectionChips onPick={bottomChips.onPick} onPickCustom={bottomChips.onPickCustom} />
        </>
      )}
    </div>
  )
}
