// ─── The Writer's Room stream — a pure union-and-sort projection ───────
//
// Three row sources (the diary, the room's chat messages, the room's tasks)
// become ONE ordered announcement feed. Pure module, no I/O, matching the
// discipline `lib/catalogue/diary.ts` keeps for itself: no fetch, no
// Supabase client, never throws.
//
// D-01: the stream is the feed, the tabs are the index. One row per object
// at creation, interleaved by `created_at`.
//
// D-02 / D-33: `isAnchoredDiaryComment()` below drops every diary row whose
// kind is `'comment'`, explicitly and by name. `supabase/migrations/146_*.sql`
// installs two triggers on `work_lyric_block_comments`
// (`capture_work_lyric_comment_opened` and `capture_work_lyric_comment_resolution`,
// 146:240-290) that already emit `kind='comment'` for the open, resolve and
// reopen operations, and `describeDiaryEvent()` already renders all three
// (`lib/catalogue/diary.ts:302-330`). Without this filter the first lyric
// comment on a song floods the room — that is not theoretical, it is what
// 146 already does on every INSERT into that table.
//
// D-20: a personal task never reaches this module's output. The projection
// drops every task row whose `scope` is not `'room'`, unconditionally —
// including for the task's own owner. The privacy boundary is RLS
// (migration 259's two-disjunct SELECT policy), not this filter; this
// filter is the second, defence-in-depth statement of the same promise,
// and it must never be the ONLY statement of it.
//
// D-05 — READ THIS BEFORE ADDING A FIELD: this file deliberately reads no
// row-mutation timestamp (the column `work_room_tasks` carries for its own
// bookkeeping) anywhere. A task changing status, or a message being
// edited, updates its own row and never posts again — the stream orders
// everything by `created_at` and nothing else. The NUDGE-CADENCE RULE fires
// its splits nudge once per new contributor per song, never per edit; a
// projection that re-sorted on a state change would re-nag in the most
// visible place in the product. If a future field adds a "last activity"
// concept, it must be a NEW field with a NEW name, never a reuse of that
// mutation-timestamp column for ordering.
//
// D-03 — what this module is NOT: a system of record. Evidence lives in
// `work_diary_events`, which carries one SELECT policy, no UPDATE policy
// and no DELETE policy, and whose own header (migration 138:18-31) says
// *"There is deliberately no UPDATE policy and no DELETE policy anywhere
// in this phase, and none may be added. WHY: A DIARY ENTRY IS EVIDENCE."*
// The message and task halves of this union are the deletable, prunable
// halves — this module reads all three sources and writes none of them.
//
// Composition, not re-implementation: every diary row is mapped through
// `describeDiaryEvent()` (`lib/catalogue/diary.ts:177`). This module
// contains no per-kind switch of its own — that would duplicate 410 tested
// lines and lose the "unknown kind degrades to a neutral row" guarantee
// `diary.ts:400-408` already provides.

import { describeDiaryEvent, type DiaryEntryView, type DiaryEventContext } from '@/lib/catalogue/diary'

// ─── Row shapes — one per source, deliberately loose ───────────────────
//
// Each type below is modelled on `DiaryEventRowLike`'s own looseness
// (`diary.ts:66-73`): just enough shape for this module to do its job, so
// an unknown future column on any of these three tables cannot break a
// build. None of these types is exact — passing a richer row (with extra
// columns this module never reads) is always fine.

/** A `work_diary_events` row, plus the two playback fields the page mints
 * after signing (`DiaryFeedEntry`, `components/catalogue/DiaryFeed.tsx:59-81`)
 * and merges onto the row before this module ever sees it. Never read or
 * written here except to pass through unchanged. */
export type RoomDiaryRowLike = {
  id: string
  work_id: string
  kind: string
  actor_user_id: string | null
  payload: unknown
  created_at: string
  /** `version` kind only. Absent -> no player renders. */
  playbackUrl?: string | null
  /** `version` kind only. */
  playbackDurationSeconds?: number | null
}

/** A `work_room_messages` row (migration 258). */
export type RoomMessageRowLike = {
  id: string
  work_id: string
  author_user_id: string | null
  body: string
  mentioned_user_ids?: unknown
  created_at: string
}

/** A `work_room_tasks` row (migration 259). Deliberately missing the row's
 * own mutation-tracking column and `status` from this type's required shape
 * — this module orders by `created_at` only and never reads either. `scope`
 * and `owner_user_id` are the D-20 privacy pairing; everything else is
 * unused here. */
export type RoomTaskRowLike = {
  id: string
  work_id: string
  title: string
  scope: string
  owner_user_id: string | null
  created_by?: string | null
  created_at: string
}

// ─── D-02 / D-33 — the named, exported exclusion predicate ──────────────

/**
 * D-02 / D-33: true for the one diary kind that is ABOUT a position inside
 * another object (a timed take comment, a per-block lyric comment) rather
 * than an object in its own right. Migration 146 emits `kind='comment'`
 * from two triggers (`capture_work_lyric_comment_opened` at `146:240`,
 * `capture_work_lyric_comment_resolution` at `146:274`) for all three
 * operations `describeDiaryEvent` renders (opened/resolved/reopened).
 * Anchored comments stay anchored to their block or timestamp; they never
 * post to the room's feed.
 */
export function isAnchoredDiaryComment(kind: string): boolean {
  return kind === 'comment'
}

// ─── The view type — extends DiaryEntryView, adds only what a stream row
// needs beyond it ────────────────────────────────────────────────────────

/** Which of the three sources produced this row. Never recomputed from the
 * row's content — set once, at projection time. */
export type RoomStreamRowSource = 'diary' | 'message' | 'task'

/** D-27's semantic split, token NAMES only (never raw hex) — see the accent
 * section below for the full doc comment and the Phase 42.1 pointer. */
export type D9Accent = 'd9ac' | 'd9ac2' | 'd9mu'

export type RoomStreamRow = DiaryEntryView & {
  /** Stable React key. */
  id: string
  /** The author's resolved display name, via the same `context.names` map
   * `describeDiaryEvent` already resolves ids through. Never a lookup this
   * module performs itself beyond that map. */
  authorName: string
  /** Which source table this row came from. */
  source: RoomStreamRowSource
  /** `version`-kind diary rows only. Carried through unchanged. */
  playbackUrl?: string | null
  /** `version`-kind diary rows only. Carried through unchanged. */
  playbackDurationSeconds?: number | null
  /** D-27's semantic accent for this row, computed once here. See below. */
  d9Accent: D9Accent
}

function displayNameFor(context: DiaryEventContext, id: string | null | undefined): string {
  if (!id) return 'Someone'
  return context.names[id] ?? 'Someone'
}

// ─── D-27 — the d9 semantic accent map ──────────────────────────────────
//
// D-27: the two d9 accents are semantic, not per-kind decoration. `d9ac` is
// the DOING colour (playback, the mic); `d9ac2` is the PEOPLE colour
// (mentions, role badges, your own messages). This is an ADDITIVE map,
// parallel to `DIARY_KIND_ACCENT` (`lib/catalogue/diary.ts:102-117`), which
// this module does NOT modify and does NOT import for this purpose — the
// Diary tab keeps rendering from its own map, unchanged, in this phase.
//
// Why a parallel map instead of editing `DIARY_KIND_ACCENT` in place:
// Decision 4 of `.planning/deliberations/2026-12-05-d9-becomes-the-app-palette.md`
// retires the `money` token name app-wide, and `DIARY_KIND_ACCENT.sheet`
// currently points at `'money'` — but retiring `money` app-wide is Phase
// 42.1, not this phase, and that one rename touches 24 other files. A
// room-scoped parallel map re-points the stream's own rendering without
// touching any of them.
//
// WHAT PHASE 42.1 MUST DO: once the canonical (non-`d9`-prefixed) token
// names exist app-wide, delete this map and this function, and re-point
// `DIARY_KIND_ACCENT` at the same semantic split directly. This duplication
// is a stated transition, not an accident — do not let it outlive 42.1.

const D9_DOING_KINDS = new Set(['version'])
const D9_PEOPLE_KINDS = new Set(['roster', 'sheet'])

/**
 * D-27: resolves one row's d9 accent. A `version` row is DOING (`d9ac`); a
 * `roster` or `sheet` row is PEOPLE (`d9ac2`); a message authored by the
 * viewer is also PEOPLE, because it is literally the viewer's own voice in
 * the room; everything else — including a message from anyone else, and
 * every task — is the muted token (`d9mu`).
 */
export function resolveD9Accent(
  row: { kind: string; source: RoomStreamRowSource; authorUserId: string | null },
  viewerUserId: string
): D9Accent {
  if (D9_DOING_KINDS.has(row.kind)) return 'd9ac'
  if (D9_PEOPLE_KINDS.has(row.kind)) return 'd9ac2'
  if (row.source === 'message' && row.authorUserId != null && row.authorUserId === viewerUserId) {
    return 'd9ac2'
  }
  return 'd9mu'
}

// ─── The projection ──────────────────────────────────────────────────────

export type RoomStreamInput = {
  diaryRows: RoomDiaryRowLike[]
  messageRows: RoomMessageRowLike[]
  taskRows: RoomTaskRowLike[]
  context: DiaryEventContext
  viewerUserId: string
}

/**
 * Projects the three row sources into one feed, ordered newest first by
 * `created_at`, with the row `id` as the tie-break so the order is total.
 * Both new tables (`work_room_messages`, `work_room_tasks`) carry
 * `created_at` and a UUID `id`, so a keyset cursor over `(created_at, id)`
 * can be added later without a migration — see `42-RESEARCH.md` Open
 * Question 4. This function ships a single bounded page by decision; it
 * does not paginate.
 */
export function projectRoomStream(input: RoomStreamInput): RoomStreamRow[] {
  const { diaryRows, messageRows, taskRows, context, viewerUserId } = input

  const diaryEntries: RoomStreamRow[] = diaryRows
    .filter(row => !isAnchoredDiaryComment(row.kind))
    .map(row => {
      const view = describeDiaryEvent(row, context)
      const authorUserId = row.actor_user_id
      return {
        ...view,
        id: row.id,
        authorName: displayNameFor(context, authorUserId),
        source: 'diary' as const,
        playbackUrl: row.playbackUrl ?? null,
        playbackDurationSeconds: row.playbackDurationSeconds ?? null,
        d9Accent: resolveD9Accent({ kind: view.kind, source: 'diary', authorUserId }, viewerUserId),
      }
    })

  const messageEntries: RoomStreamRow[] = messageRows.map(row => {
    const authorUserId = row.author_user_id
    return {
      kind: 'message',
      headline: row.body,
      consequence: null,
      date: row.created_at,
      accent: 'brandindigo',
      id: row.id,
      authorName: displayNameFor(context, authorUserId),
      source: 'message' as const,
      d9Accent: resolveD9Accent({ kind: 'message', source: 'message', authorUserId }, viewerUserId),
    }
  })

  // D-20: drop every non-room-scoped task, unconditionally — including for
  // the owner's own view. See the file header.
  const taskEntries: RoomStreamRow[] = taskRows
    .filter(row => row.scope === 'room')
    .map(row => {
      const authorUserId = row.created_by ?? null
      return {
        kind: 'task',
        headline: row.title,
        consequence: null,
        date: row.created_at,
        accent: 'lavdim',
        id: row.id,
        authorName: displayNameFor(context, authorUserId),
        source: 'task' as const,
        d9Accent: resolveD9Accent({ kind: 'task', source: 'task', authorUserId }, viewerUserId),
      }
    })

  return [...diaryEntries, ...messageEntries, ...taskEntries].sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? 1 : -1
    return a.id < b.id ? 1 : a.id > b.id ? -1 : 0
  })
}
