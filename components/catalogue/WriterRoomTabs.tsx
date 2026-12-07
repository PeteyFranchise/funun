'use client'

import { useState } from 'react'
import type { KeyboardEvent, ReactNode } from 'react'
import {
  DndContext,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
} from '@dnd-kit/core'
import type { DragEndEvent, DraggableAttributes } from '@dnd-kit/core'
import type { SyntheticListenerMap } from '@dnd-kit/core/dist/hooks/utilities'
import { SortableContext, horizontalListSortingStrategy, useSortable, arrayMove } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import type { RoomTabKey } from '@/lib/catalogue/room-tab-order'

// ─── Writer's Room — the whole-song tab shell ─────────────────────────
//
// Part of 261004-wr2 (canvas-vs-tabs). Takes/Diary/Notes are whole-song
// surfaces that used to be interleaved into the lyric canvas as
// `WriterRoomModule`s with no block anchor — see
// `.planning/deliberations/writers-room-canvas-vs-tabs.md` for the sort
// this component exists to carry out. As of Slice 2, `WorkPage.tsx` wires
// this component to real `VersionsList`/`DiaryFeed`/`StudioNotes` content
// and three existing deep links (the Toast "View ↓", the composer's Note
// verb, the notification bell's `highlightedStudioNoteId`) — see that
// file's `writerRoomTabItems` and the comment above its `openDiaryTab`/
// `openStudioNotes` functions. `LyricsPad.tsx` stays untouched; its now-dead
// `roomModules` machinery is Slice 4's cleanup, not this file's concern.
//
// 42-09: the shell grew from three items to seven (D-01 makes the tabs the
// index behind the feed) and the "none of these is a placeholder" rule
// below is unchanged, not relaxed — what changed is which tabs now have
// real content to justify their place. The stream is real (D-01/D-04),
// ToDos is real (D-18), Splits ships behind a rights review (D-31), and
// Song gets a real explanatory panel rather than a ghost (D-24,
// `WriterRoomSongPanel.tsx`). A reader who finds seven tabs where this
// comment once said three should see that the rule survived, not that it
// was dropped.
//
// ── MOBILE PRESENTATION: PROVISIONAL, NOT RATIFIED ────────────────────
// The mobile model below — one continuous lyric canvas, with Takes/Diary/
// Notes behind a SINGLE door rather than a permanently-visible tab strip —
// was decided provisionally on 2026-10-04, with the owner's explicit
// delegation to ship it and learn from real usage rather than wait for a
// ruling. It is NOT ratified. The sort itself (which three items belong in
// this whole-song group) is the stable part; only the choice of a door over
// a tab strip on a narrow viewport is open.
//
// Revisit trigger: first real user feedback on the Writer's Room. If a
// phone user finds the door awkward, flip the mobile chrome back to an
// always-inline, stacks-full-width tab row — a single-file change confined
// to this component (swap the `lg:hidden` door trigger + overlay wrapper for
// a `lg:`-unconditional tab row, same shared panel container underneath),
// with zero effect on `WorkPage.tsx`'s wiring, which only ever deals in
// `items`/`activeKey` and has no opinion on how this component presents
// them.
//
// No sheet/drawer/dialog library exists in this project (only
// `@dnd-kit/*` is installed) and no JS viewport-detection hook (the kind
// that wraps the browser's media-query API) exists anywhere — every
// responsive split in this codebase, including this one, is a Tailwind
// breakpoint class, never JS viewport detection.
// The overlay chrome below re-implements `FlowOverlay`'s backdrop class
// (`components/catalogue/WorkPage.tsx:317-328`, which points back here)
// locally rather than importing it — that function is private to its file.
// Both now read `bg-d9bg/80` exactly (42-26); if one moves, move the other.
//
// 42-09 reorder model: below `lg` the tab row renders inside a closed door
// with no direct manipulation (dragging a finger across a door's contents
// is not a gesture anyone expects to reorder anything), so drag is wired
// ONLY on the desktop strip. The platform-modifier-plus-arrow keyboard path
// below is therefore not an accessibility extra — it is the ONLY reorder
// path on a phone, and it is wired identically on both the desktop strip's
// buttons and the inside-the-door row's buttons, which already share the
// same `tabButton` renderer.

export type WriterRoomTabItem = {
  /**
   * Checked against `lib/catalogue/room-tab-order.ts`'s `RoomTabKey`, the
   * single source of truth for which tabs exist — not an arbitrary
   * string. A caller passing a key `ROOM_TAB_KEYS` doesn't carry (or
   * omitting one it does) fails to typecheck here rather than rendering a
   * tab button nothing else recognizes.
   */
  key: RoomTabKey
  label: string
  description: string
  content: ReactNode
  /**
   * Optional count the tab renders next to its label (ToDos uses this).
   * This component only RENDERS the number — it never computes one. The
   * standing rule, stated at `WorkPage.tsx:1513-1514`: "a tab badge must
   * never recompute a count a surface elsewhere already owns"
   * (label-integrity-funun).
   */
  badge?: number
}

function orderItems(items: WriterRoomTabItem[], order: string[] | undefined): WriterRoomTabItem[] {
  if (!order || order.length === 0) return items
  // Typed explicitly as `Map<string, ...>`, not inferred as
  // `Map<RoomTabKey, ...>`: `order` is a reconciled-elsewhere `string[]`
  // (see the prop comment below), and a plain string key must still look
  // up a `RoomTabKey`-keyed item without a widening error.
  const remaining = new Map<string, WriterRoomTabItem>(items.map(item => [item.key, item]))
  const ordered: WriterRoomTabItem[] = []
  for (const key of order) {
    const item = remaining.get(key)
    if (!item) continue
    ordered.push(item)
    remaining.delete(key)
  }
  // Anything the supplied order didn't mention keeps its original relative
  // position, appended at the end — this is a defensive fallback for a
  // momentary items/order mismatch, never a substitute for reconciliation.
  // `lib/catalogue/room-tab-order.ts` owns reconciling a saved order
  // against the current tab set; this component only ever APPLIES an
  // already-reconciled order.
  for (const item of items) {
    if (remaining.has(item.key)) ordered.push(item)
  }
  return ordered
}

export function WriterRoomTabs({
  items,
  /**
   * Outside-triggered selection — mirrors LyricsPad's `expandedRoomModuleKey`
   * precedent for a deep link landing on a specific item. A REQUEST, not a
   * permanent override: the first time a given value appears it moves the
   * tab, and any click after that wins, even while this prop keeps holding
   * the same value. See the sync logic below for how that distinction is
   * made.
   */
  activeKey,
  /**
   * The viewer's reconciled tab order (D-22 — follows the person, not the
   * device). Already reconciled by the caller against the current tab set;
   * this component applies it and never recomputes it. Falls back to
   * `items`'s own array order when absent.
   */
  order,
  /**
   * Fires with the new full key order after either reorder path completes.
   * This component performs no fetch — every mutation is a callback prop,
   * the same discipline `LyricsPad.tsx` states for its own reorder: "Every
   * mutation is a callback prop — this component performs no fetch."
   */
  onReorder,
}: {
  items: WriterRoomTabItem[]
  activeKey?: string | null
  order?: string[]
  onReorder?: (order: string[]) => void
}) {
  const [clickedKey, setClickedKey] = useState<string | undefined>(() => activeKey ?? items[0]?.key)
  // Opens with the door already open when the FIRST render already carries
  // a deep link (e.g. a notification id in the URL on page load) — a mobile
  // reader should see the target immediately, not have to find and tap the
  // trigger themselves. Harmless on desktop: `lg:flex` below always
  // overrides this regardless of its value.
  const [doorOpen, setDoorOpen] = useState<boolean>(() => activeKey != null)

  // `syncedActiveKey` records the last `activeKey` value already applied to
  // `clickedKey`/`doorOpen`. Comparing it against the current `activeKey`
  // on every render is what distinguishes "activeKey changed to a NEW
  // value" (a fresh deep link — move the tab, open the door) from
  // "activeKey is merely still set to what it was" (a caller like
  // WorkPage.tsx that has no natural "release" signal for every deep link
  // and leaves the prop pinned — do NOT fight whatever the user clicked or
  // closed since). Without this distinction, re-applying `activeKey` on
  // every render is exactly the permanent-override bug this fixes: once
  // set, the user could never click away, and on mobile could never close
  // the door either.
  //
  // The adjustment happens DURING render, not inside a `useEffect` — React's
  // documented pattern for "adjusting state when a prop changes"
  // (https://react.dev/learn/you-might-not-need-an-effect#adjusting-some-state-when-a-prop-changes).
  // React detects the state update mid-render and re-renders with the new
  // state before committing anything to the DOM, so the corrected tab is
  // what paints on the first frame — there is no separate effect-driven
  // render after the old tab was already visible, so there is nothing to
  // flicker between.
  const [syncedActiveKey, setSyncedActiveKey] = useState<string | null | undefined>(activeKey)
  if (activeKey !== syncedActiveKey) {
    setSyncedActiveKey(activeKey)
    if (activeKey != null) {
      setClickedKey(activeKey)
      // A deep link's whole point is that its target becomes VISIBLE, not
      // just internally selected. On mobile, the shared panel container is
      // behind a closed door until `doorOpen` is true — open it too, or a
      // Takes/Diary/Notes deep link (the composer's "Note" verb, the
      // notification bell, the Toast "View ↓") would silently pick the
      // right tab behind a door nobody opened.
      setDoorOpen(true)
    }
  }

  const active = clickedKey
  const orderedItems = orderItems(items, order)
  // Widened to `string[]` on purpose: `onReorder` and the dnd-kit/keyboard
  // handlers below all traffic in plain strings (matching `order`'s own
  // prop type), while each item's own `key` field stays the stricter
  // `RoomTabKey`.
  const orderedKeys: string[] = orderedItems.map(item => item.key)

  function selectTab(key: string) {
    setClickedKey(key)
  }

  // Platform-modifier (Cmd on Mac, Ctrl elsewhere) plus Left/Right arrow
  // moves the focused tab one position and reports the new order. This is
  // the ONLY reorder path below the large breakpoint, so it is wired on
  // every tab button this component renders — the desktop strip's and the
  // inside-the-door row's alike, since both reuse `tabButton` below. Plain
  // (unmodified) arrow keys are left alone; this component doesn't
  // implement roving-tabindex tab-strip navigation, so there is nothing to
  // collide with.
  function handleTabKeyDown(event: KeyboardEvent<HTMLButtonElement>, key: string) {
    const modifierPressed = event.metaKey || event.ctrlKey
    if (!modifierPressed) return
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
    event.preventDefault()
    const fromIndex = orderedKeys.indexOf(key)
    if (fromIndex === -1) return
    const toIndex = event.key === 'ArrowLeft' ? fromIndex - 1 : fromIndex + 1
    if (toIndex < 0 || toIndex >= orderedKeys.length) return
    onReorder?.(arrayMove(orderedKeys, fromIndex, toIndex))
  }

  function handleDragEnd(event: DragEndEvent) {
    const { active: dragged, over } = event
    if (!over || dragged.id === over.id) return
    const fromIndex = orderedKeys.indexOf(String(dragged.id))
    const toIndex = orderedKeys.indexOf(String(over.id))
    if (fromIndex === -1 || toIndex === -1) return
    onReorder?.(arrayMove(orderedKeys, fromIndex, toIndex))
  }

  // Pointer-only: the whole button is the drag handle, with no visible
  // handle at rest (the roadmap's item 5 is explicit the strip looks
  // unchanged until it is actually being dragged). The modifier-plus-arrow
  // handler above covers keyboard reordering on its own, so dnd-kit's own
  // keyboard sensor is deliberately not registered here — registering it
  // too would give plain arrow keys a second, competing meaning.
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }))

  function tabButton(item: WriterRoomTabItem, dragProps?: {
    setNodeRef: (node: HTMLElement | null) => void
    style: { transform: string | undefined; transition: string | undefined }
    attributes: DraggableAttributes
    listeners: SyntheticListenerMap | undefined
  }) {
    const on = active === item.key
    return (
      <button
        key={item.key}
        ref={dragProps?.setNodeRef}
        style={dragProps?.style}
        {...(dragProps?.attributes ?? {})}
        {...(dragProps?.listeners ?? {})}
        type="button"
        role="tab"
        aria-selected={on}
        data-room-tab-key={item.key}
        onClick={() => selectTab(item.key)}
        onKeyDown={event => handleTabKeyDown(event, item.key)}
        className={`relative -mb-px flex flex-col items-start gap-0.5 px-4 py-2.5 text-left text-sm font-medium transition ${
          on ? 'text-d9ink' : 'text-d9mu hover:text-d9ink'
        }`}
      >
        <span className="flex items-center gap-1.5">
          {item.label}
          {item.badge !== undefined && (
            <span className="rounded-full border border-d9hair px-1.5 text-[10px] font-semibold text-d9mu">
              {item.badge}
            </span>
          )}
        </span>
        <span className="text-[11px] text-d9mu">{item.description}</span>
        {/* The active indicator: a 2px underline in the doing accent
            (d9ac), borrowed from d9's carousel dots (D-26). Under d9 there
            is no gradient to budget against — Decision 3 of
            .planning/deliberations/2026-12-05-d9-becomes-the-app-palette.md
            removes the gradient entirely, and d9's own primary action is
            ink inversion (`background: var(--ink); color: var(--bg)`), not
            an accent fill. The one-emphatic-thing-per-screen rule this
            indicator used to defend against double-spending survives as
            the ink-inverted primary action instead, which is self-limiting
            the same way — there is nothing left here to budget. */}
        {on && <span className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-d9ac" />}
      </button>
    )
  }

  function SortableTabButton({ item }: { item: WriterRoomTabItem }) {
    const { setNodeRef, attributes, listeners, transform, transition } = useSortable({ id: item.key })
    return tabButton(item, {
      setNodeRef,
      style: { transform: CSS.Transform.toString(transform), transition },
      attributes,
      listeners,
    })
  }

  const doorTabButtons = orderedItems.map(item => tabButton(item))

  return (
    <div>
      {/* Desktop chrome: the tab row renders inline, always visible at lg
          and above. Drag reorder is wired here only — the mobile door
          below has no direct manipulation, per the comment at the top of
          this file. */}
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
        <SortableContext items={orderedKeys} strategy={horizontalListSortingStrategy}>
          <div role="tablist" className="hidden items-center gap-1 border-b border-d9hair lg:flex">
            {orderedItems.map(item => (
              <SortableTabButton key={item.key} item={item} />
            ))}
          </div>
        </SortableContext>
      </DndContext>

      {/* Mobile chrome: a single trigger door, replacing the tab strip
          below lg. Tapping it reveals the SAME panel container below,
          wrapped in the overlay treatment — see the shared panel wrapper's
          classes. */}
      <button
        type="button"
        onClick={() => setDoorOpen(true)}
        className="flex w-full items-center justify-between rounded-[12px] border border-d9hair bg-d9sf px-4 py-3 text-left text-sm font-medium text-d9ink lg:hidden"
      >
        <span>Takes, Diary &amp; Notes</span>
        <span className="text-d9mu">→</span>
      </button>

      {/*
        The one, shared panel container. It mounts every item's content
        exactly once — never duplicated between a desktop layout and a
        mobile one (ProjectTabs' own precedent, `components/vault/
        ProjectTabs.tsx:62`). Only its OWN wrapper chrome differs by
        breakpoint and `doorOpen`:
          - below lg, closed: hidden entirely (`hidden`)
          - below lg, open: the FlowOverlay-style full-screen treatment
            re-implemented locally (`fixed inset-0 z-40 ... bg-d9bg/80`)
          - lg and above: always a normal, inline block, regardless of
            `doorOpen` — desktop never sees the overlay chrome.
      */}
      <div
        className={`${
          doorOpen ? 'fixed inset-0 z-40 flex items-center justify-center bg-d9bg/80 px-6 py-10' : 'hidden'
        } lg:static lg:z-auto lg:flex lg:items-stretch lg:justify-start lg:bg-transparent lg:px-0 lg:py-0`}
      >
        <div className="max-h-full w-full max-w-lg overflow-y-auto rounded-card border border-d9hair bg-d9sf p-5 lg:max-h-none lg:w-full lg:max-w-none lg:overflow-visible lg:rounded-none lg:border-0 lg:bg-transparent lg:p-0 lg:pt-6">
          {/* Inside-the-door tab row: only meaningful on mobile, where the
              desktop tablist above is hidden. Reuses the same buttons, with
              no drag wiring — the keyboard path above is reachable from
              here too, since `tabButton`'s `onKeyDown` is shared. */}
          <div role="tablist" className="mb-4 flex items-center gap-1 lg:hidden">
            {doorTabButtons}
          </div>

          <button
            type="button"
            onClick={() => setDoorOpen(false)}
            className="mb-4 text-sm text-d9mu hover:text-d9ink lg:hidden"
          >
            ✕ Close
          </button>

          {orderedItems.map(item => (
            <div key={item.key} className={active === item.key ? '' : 'hidden'}>
              {item.content}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
