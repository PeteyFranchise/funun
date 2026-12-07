'use client'

import { useState } from 'react'
import {
  groupTakesByDay,
  recentTakes,
  searchByLabel,
  starredTakes,
  filterBySource,
  type TakeBrowserItem,
  type TakeSource,
} from '@/lib/catalogue/take-browser'
import { TimedTrackPlayer } from './TimedTrackPlayer'

// ─── TakeBrowser — the Takes tab's browser (D-09 through D-12, D-16) ──────
//
// Replaces the flat pill row that stops working around six takes. Driven
// entirely by lib/catalogue/take-browser.ts's pure predicates; this file
// does no fetching and no sorting of its own -- every mutation reaches the
// parent through a callback prop, exactly like the private VersionsList it
// will eventually replace (components/catalogue/WorkPage.tsx:333, swapped
// in by 42-17-PLAN.md, not this plan).
//
// LAYOUT, in D-12's order: the working take in its own block above the
// list (never folded in as the list's first row -- that would make
// "Recent" false the moment a newer take lands), then the Recent/Starred
// toggle + source chips + search, then the day-grouped list, then the
// archived region and the live-links section.
//
// ROW TYPE: deliberately not importing WorkPage.tsx's own version-card row
// type here -- that would create a cycle, since WorkPage.tsx is the file
// that will import this component. TakeBrowserRow is a structural subset
// instead; TakeBrowser.test.tsx carries a compile-time assertion that
// WorkPage.tsx's row type satisfies it, so drift is caught at typecheck
// time without a runtime import cycle.
//
// NAMING (D-32): the column is `is_keeper`; the UI word is "Starred". This
// file's prop and row field stay named `isKeeper`, after the column --
// never renamed to match the UI word, so a reader cannot assume they are
// two different facts.
//
// ONE PLAYER AT A TIME: TimedTrackPlayer already claims/releases through
// lib/catalogue/take-transport.ts's module-level registry on its own. This
// component tracks which ROW is expanded (a presentation choice, not a
// playback one) but holds no play-state of its own -- it only decides
// which TimedTrackPlayer instances are mounted.

export type TakeBrowserRow = TakeBrowserItem & {
  /** deriveVersionNumerals()'s own display string, from the server, e.g. "v4". */
  display: string
  description: string
  isAiTagged: boolean
  playbackUrl: string | null
  downloadUrl?: string | null
  durationSeconds: number | null
  canManage?: boolean
  isWorking?: boolean
  recordingSessionStatus?: 'draft' | 'saved' | null
  /** Percent-height bars (0-100), fixed cardinality 200; null backfills on first open. */
  peaks?: number[] | null
}

export type TakeBrowserLiveLink = {
  id: string
  url: string
  /** D-15: 7 days default, sharer picks 1 / 7 / 30. */
  expiresAt: string
  revokedAt?: string | null
}

export type TakeBrowserProps = {
  workId: string
  rows: TakeBrowserRow[]
  /** The room's current working take id, or null. */
  workingVersionId: string | null
  onActivity: (playing: boolean, label?: string) => void
  commentRefreshes: Record<string, number>
  onCommentChanged: (versionId: string) => void
  onCompare: () => void
  onRecordOver: (row: TakeBrowserRow & { playbackUrl: string }) => void
  onPullLyrics: (versionId: string) => void
  onTakeManaged: (versionId: string, archived: boolean) => Promise<void>
  onTakeRenamed: (versionId: string, label: string) => Promise<{ ok: boolean; error?: string }>
  onWorkingTake: (versionId: string) => Promise<{ ok: boolean; error?: string }>
  /** Wired by the parent to the keeper PATCH branch (D-10). */
  onKeeperToggle: (versionId: string, isKeeper: boolean) => Promise<{ ok: boolean; error?: string }>
  draftOwnerId: string
  /** Unresolved audio-comment count per version id. */
  unresolvedAudioByVersion?: Record<string, number>
  /** D-16: live share links for this work, listed collapsed inside this tab. */
  liveLinks?: TakeBrowserLiveLink[]
  onRevokeLiveLink?: (linkId: string) => Promise<void>
}

const SOURCE_CHIPS: readonly { value: TakeSource; label: string }[] = [
  { value: 'hum', label: 'Hum' },
  { value: 'upload', label: 'Upload' },
  { value: 'recording', label: 'Recording' },
]

function starAriaLabel(row: TakeBrowserRow): string {
  // T-42-58: the star is a shared fact, not a personal bookmark. The
  // accessible label says so explicitly rather than reading like a
  // per-viewer favorite.
  return row.isKeeper
    ? `${row.display} is starred for the room. Everyone here sees this. Click to unstar.`
    : `Star ${row.display} for the room, a shared do not lose this that everyone here will see.`
}

function formatDayHeading(day: string): string {
  const parsed = new Date(`${day}T00:00:00Z`)
  if (Number.isNaN(parsed.getTime())) return day
  return parsed.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' })
}

function formatRelativeExpiry(iso: string): string {
  const ms = new Date(iso).getTime() - Date.now()
  if (Number.isNaN(ms)) return 'unknown expiry'
  if (ms <= 0) return 'expired'
  const hours = ms / (1000 * 60 * 60)
  if (hours < 24) return `expires in ${Math.max(1, Math.round(hours))}h`
  const days = Math.round(hours / 24)
  return `expires in ${days} day${days === 1 ? '' : 's'}`
}

function recordOverLabelFor(row: TakeBrowserRow): string {
  if (row.recordingSessionStatus === 'draft') return '↻ Resume vocal draft'
  if (row.recordingSessionStatus === 'saved') return '✎ Edit vocal session'
  return '● Record over this beat'
}

// ─── The star ───────────────────────────────────────────────────────────

function StarToggle({
  row,
  onToggle,
}: {
  row: TakeBrowserRow
  onToggle: (versionId: string, isKeeper: boolean) => void
}) {
  const keeper = row.isKeeper === true
  return (
    <button
      type="button"
      aria-pressed={keeper}
      aria-label={starAriaLabel(row)}
      onClick={() => onToggle(row.id, !keeper)}
      className={`text-[14px] ${keeper ? 'text-d9ac' : 'text-d9mu hover:text-d9ink'}`}
    >
      {keeper ? '★' : '☆'}
    </button>
  )
}

// ─── Compact row (collapsed) / expanded (the full player) ────────────────

function CompactRow({
  row,
  onExpand,
  onKeeperToggle,
}: {
  row: TakeBrowserRow
  onExpand: () => void
  onKeeperToggle: (versionId: string, isKeeper: boolean) => void
}) {
  const minutes = row.durationSeconds != null ? Math.floor(row.durationSeconds / 60) : null
  const seconds = row.durationSeconds != null ? Math.round(row.durationSeconds % 60) : null
  return (
    <div className="flex items-center justify-between gap-[10px] border-b border-d9hair px-[14px] py-[9px] last:border-none">
      <button
        type="button"
        onClick={onExpand}
        className="flex min-w-0 flex-1 items-center gap-[10px] text-left"
      >
        <b className="shrink-0 text-[12px] text-d9ink">{row.display}</b>
        {row.label && <span className="min-w-0 truncate text-[11px] text-d9mu">{row.label}</span>}
        {row.source && <span className="shrink-0 text-[10px] text-d9mu">{row.source}</span>}
        {minutes != null && seconds != null && (
          <span className="shrink-0 text-[10px] text-d9mu">
            {minutes}:{seconds.toString().padStart(2, '0')}
          </span>
        )}
      </button>
      <StarToggle row={row} onToggle={onKeeperToggle} />
    </div>
  )
}

function ExpandedTake({
  workId,
  row,
  isLatest,
  refreshToken,
  draftOwnerId,
  onActivity,
  onCommentChanged,
  onRecordOver,
  onPullLyrics,
  onTakeManaged,
  onTakeRenamed,
  onWorkingTake,
  onKeeperToggle,
}: {
  workId: string
  row: TakeBrowserRow
  isLatest: boolean
  refreshToken: number
  draftOwnerId: string
  onActivity: (playing: boolean, label?: string) => void
  onCommentChanged: (versionId: string) => void
  onRecordOver: (row: TakeBrowserRow & { playbackUrl: string }) => void
  onPullLyrics: (versionId: string) => void
  onTakeManaged: (versionId: string, archived: boolean) => Promise<void>
  onTakeRenamed: (versionId: string, label: string) => Promise<{ ok: boolean; error?: string }>
  onWorkingTake: (versionId: string) => Promise<{ ok: boolean; error?: string }>
  onKeeperToggle: (versionId: string, isKeeper: boolean) => void
}) {
  return (
    <div className="border-b border-d9hair px-[14px] py-[9px] last:border-none">
      <div className="mb-[6px] flex items-center justify-end">
        <StarToggle row={row} onToggle={onKeeperToggle} />
      </div>
      {row.playbackUrl ? (
        <TimedTrackPlayer
          workId={workId}
          versionId={row.id}
          display={row.display}
          description={row.description}
          label={row.label ?? null}
          playbackUrl={row.playbackUrl}
          downloadUrl={row.downloadUrl ?? null}
          durationSeconds={row.durationSeconds}
          peaks={row.peaks ?? null}
          isLatest={isLatest}
          isWorking={Boolean(row.isWorking)}
          isAiTagged={row.isAiTagged}
          refreshToken={refreshToken}
          onActivity={playing => onActivity(playing, playing ? row.display : undefined)}
          onCommentChanged={() => onCommentChanged(row.id)}
          onRecordOver={() => onRecordOver({ ...row, playbackUrl: row.playbackUrl! })}
          onPullLyrics={row.source === 'upload' ? () => onPullLyrics(row.id) : undefined}
          onArchive={row.canManage ? () => onTakeManaged(row.id, true) : undefined}
          onRename={label => onTakeRenamed(row.id, label)}
          onMakeWorking={() => onWorkingTake(row.id)}
          recordOverLabel={recordOverLabelFor(row)}
          draftOwnerId={draftOwnerId}
        />
      ) : (
        <p className="text-[10px] text-d9mu">Playback is unavailable for this take.</p>
      )}
    </div>
  )
}

// ─── Day groups ─────────────────────────────────────────────────────────

function DayGroupSection({
  day,
  takes,
  expandedId,
  latestVersionId,
  workId,
  refreshToken,
  ...handlers
}: {
  day: string
  takes: TakeBrowserRow[]
  expandedId: string | null
  latestVersionId: string | null
  workId: string
  refreshToken: Record<string, number>
  draftOwnerId: string
  onExpand: (id: string | null) => void
  onActivity: (playing: boolean, label?: string) => void
  onCommentChanged: (versionId: string) => void
  onRecordOver: (row: TakeBrowserRow & { playbackUrl: string }) => void
  onPullLyrics: (versionId: string) => void
  onTakeManaged: (versionId: string, archived: boolean) => Promise<void>
  onTakeRenamed: (versionId: string, label: string) => Promise<{ ok: boolean; error?: string }>
  onWorkingTake: (versionId: string) => Promise<{ ok: boolean; error?: string }>
  onKeeperToggle: (versionId: string, isKeeper: boolean) => void
}) {
  return (
    <div className="mb-[10px]">
      <p className="mb-[4px] px-[2px] text-[10px] font-semibold uppercase tracking-wide text-d9mu">
        {formatDayHeading(day)}
      </p>
      <div className="rounded-[12px] border border-d9hair bg-d9sf">
        {takes.map(row =>
          expandedId === row.id ? (
            <ExpandedTake
              key={row.id}
              workId={workId}
              row={row}
              isLatest={row.id === latestVersionId}
              refreshToken={refreshToken[row.id] ?? 0}
              draftOwnerId={handlers.draftOwnerId}
              onActivity={handlers.onActivity}
              onCommentChanged={handlers.onCommentChanged}
              onRecordOver={handlers.onRecordOver}
              onPullLyrics={handlers.onPullLyrics}
              onTakeManaged={handlers.onTakeManaged}
              onTakeRenamed={handlers.onTakeRenamed}
              onWorkingTake={handlers.onWorkingTake}
              onKeeperToggle={handlers.onKeeperToggle}
            />
          ) : (
            <CompactRow
              key={row.id}
              row={row}
              onExpand={() => handlers.onExpand(expandedId === row.id ? null : row.id)}
              onKeeperToggle={handlers.onKeeperToggle}
            />
          )
        )}
      </div>
    </div>
  )
}

// ─── Archived region (its own labelled region, never re-admitted upstream) ─

function ArchivedSection({
  rows,
  unresolvedAudioByVersion,
  onRestore,
}: {
  rows: TakeBrowserRow[]
  /** Per-version unresolved audio-comment count — an archived take has no
   * player, so this section is the only place its own unresolved comments
   * surface (matches the retired VersionsList's own behaviour). */
  unresolvedAudioByVersion: Record<string, number>
  onRestore: (versionId: string) => void
}) {
  if (rows.length === 0) return null
  return (
    <details className="mt-[10px] rounded-[10px] border border-d9hair bg-d9sf/60 px-[14px] py-[10px]">
      <summary className="cursor-pointer text-[10px] font-semibold text-d9mu">
        Archived takes ({rows.length})
      </summary>
      <div className="mt-[8px] space-y-[8px] border-t border-d9hair pt-[8px]">
        {rows.map(row => {
          const unresolvedCount = unresolvedAudioByVersion[row.id] ?? 0
          return (
            <div key={row.id} className="flex items-center justify-between gap-[10px] rounded-[8px] bg-d9bg/40 px-[10px] py-[7px]">
              <span className="min-w-0 truncate text-[10px] text-d9ink">
                <b>{row.display}</b> {row.description}
              </span>
              <span className="flex shrink-0 items-center gap-[10px]">
                {unresolvedCount > 0 && (
                  <span className="text-[10px] text-d9ac" title="Restore this take to open its comments">
                    {unresolvedCount} unresolved {unresolvedCount === 1 ? 'comment' : 'comments'}
                  </span>
                )}
                {row.canManage && (
                  <button
                    type="button"
                    onClick={() => onRestore(row.id)}
                    className="shrink-0 text-[10px] font-semibold text-d9ac hover:text-d9ink"
                  >
                    Restore
                  </button>
                )}
              </span>
            </div>
          )
        })}
      </div>
    </details>
  )
}

// ─── Live share links (D-16): collapsed section inside this tab, not a ───
// fourth tab.

function LiveLinksSection({
  links,
  onRevoke,
}: {
  links: TakeBrowserLiveLink[]
  onRevoke?: (linkId: string) => void
}) {
  const active = links.filter(link => !link.revokedAt)
  return (
    <details className="mt-[10px] rounded-[10px] border border-d9hair bg-d9sf/60 px-[14px] py-[10px]">
      <summary className="cursor-pointer text-[10px] font-semibold text-d9mu">
        Live links ({active.length})
      </summary>
      <div className="mt-[8px] space-y-[8px] border-t border-d9hair pt-[8px]">
        {active.length === 0 ? (
          <p className="text-[10px] text-d9mu">No live links out right now.</p>
        ) : (
          active.map(link => (
            <div key={link.id} className="flex items-center justify-between gap-[10px] rounded-[8px] bg-d9bg/40 px-[10px] py-[7px]">
              <span className="min-w-0 truncate text-[10px] text-d9ink">{link.url}</span>
              <span className="flex shrink-0 items-center gap-[10px]">
                <span className="text-[10px] text-d9mu">{formatRelativeExpiry(link.expiresAt)}</span>
                {onRevoke && (
                  <button
                    type="button"
                    onClick={() => onRevoke(link.id)}
                    className="text-[10px] font-semibold text-d9mu hover:text-rose-400"
                  >
                    Revoke
                  </button>
                )}
              </span>
            </div>
          ))
        )}
      </div>
    </details>
  )
}

// ─── Controls: Recent/Starred, source chips, search ───────────────────

function ViewToggle({ view, onChange }: { view: 'recent' | 'starred'; onChange: (view: 'recent' | 'starred') => void }) {
  return (
    <div className="flex items-center gap-[6px]">
      {(['recent', 'starred'] as const).map(option => (
        <button
          key={option}
          type="button"
          aria-pressed={view === option}
          onClick={() => onChange(option)}
          className={`rounded-full border px-[11px] py-[5px] text-[11px] font-semibold ${
            view === option ? 'border-d9ink bg-d9ink/10 text-d9ink' : 'border-d9hair text-d9mu hover:text-d9ink'
          }`}
        >
          {option === 'recent' ? 'Recent' : 'Starred'}
        </button>
      ))}
    </div>
  )
}

function SourceChips({
  active,
  onChange,
}: {
  active: TakeSource | null
  onChange: (source: TakeSource | null) => void
}) {
  return (
    <div className="flex items-center gap-[6px]">
      {SOURCE_CHIPS.map(chip => (
        <button
          key={chip.value}
          type="button"
          aria-pressed={active === chip.value}
          onClick={() => onChange(active === chip.value ? null : chip.value)}
          className={`rounded-full border px-[10px] py-[4px] text-[10px] font-semibold ${
            active === chip.value ? 'border-d9ac bg-d9ac/10 text-d9ac' : 'border-d9hair text-d9mu hover:text-d9ink'
          }`}
        >
          {chip.label}
        </button>
      ))}
    </div>
  )
}

// ─── TakeBrowser ────────────────────────────────────────────────────────

export function TakeBrowser({
  workId,
  rows,
  workingVersionId,
  onActivity,
  commentRefreshes,
  onCommentChanged,
  onCompare,
  onRecordOver,
  onPullLyrics,
  onTakeManaged,
  onTakeRenamed,
  onWorkingTake,
  onKeeperToggle,
  draftOwnerId,
  unresolvedAudioByVersion = {},
  liveLinks = [],
  onRevokeLiveLink,
}: TakeBrowserProps) {
  const [view, setView] = useState<'recent' | 'starred'>('recent')
  const [sourceFilter, setSourceFilter] = useState<TakeSource | null>(null)
  const [query, setQuery] = useState('')
  const [expandedId, setExpandedId] = useState<string | null>(null)

  if (rows.length === 0) {
    // D-12 locked copy -- keep it verbatim, and keep the standing voice
    // rule (confident, casual, insider, no dashes) across every string here.
    return <p className="text-[11px] text-d9mu">Nothing to listen back to yet.</p>
  }

  const working = rows.find(row => row.id === workingVersionId && !row.archivedAt) ?? null
  const archived = rows.filter(row => row.archivedAt)
  const latestVersionId = recentTakes(rows, workingVersionId)[0]?.id ?? working?.id ?? null
  const comparable = rows.filter(row => !row.archivedAt && row.playbackUrl).length

  const baseList = view === 'recent' ? recentTakes(rows, workingVersionId) : starredTakes(rows, workingVersionId)
  const bySource = sourceFilter ? filterBySource(baseList, sourceFilter) : baseList
  const filtered = query.trim() ? searchByLabel(bySource, query) : bySource
  const dayGroups = groupTakesByDay(filtered)

  function handleKeeperToggle(versionId: string, isKeeper: boolean) {
    void onKeeperToggle(versionId, isKeeper)
  }

  function handleRestore(versionId: string) {
    void onTakeManaged(versionId, false)
  }

  return (
    <div className="flex flex-col gap-[10px]">
      {working && (
        <div className="rounded-[12px] border border-d9ac/30 bg-d9ac/[.04]">
          <div className="flex items-center justify-between px-[14px] pt-[10px]">
            <span className="text-[10px] font-semibold uppercase tracking-wide text-d9ac">Working take</span>
          </div>
          <ExpandedTake
            workId={workId}
            row={working}
            isLatest={working.id === latestVersionId}
            refreshToken={commentRefreshes[working.id] ?? 0}
            draftOwnerId={draftOwnerId}
            onActivity={onActivity}
            onCommentChanged={onCommentChanged}
            onRecordOver={onRecordOver}
            onPullLyrics={onPullLyrics}
            onTakeManaged={onTakeManaged}
            onTakeRenamed={onTakeRenamed}
            onWorkingTake={onWorkingTake}
            onKeeperToggle={handleKeeperToggle}
          />
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-[10px]">
        <ViewToggle view={view} onChange={setView} />
        <SourceChips active={sourceFilter} onChange={setSourceFilter} />
      </div>

      <input
        type="search"
        value={query}
        onChange={event => setQuery(event.target.value)}
        aria-label="Search takes by label"
        placeholder="Search by label…"
        className="w-full rounded-[9px] border border-d9hair bg-d9sf px-[11px] py-[7px] text-[12px] text-d9ink outline-none placeholder:text-d9mu"
      />

      {comparable >= 2 && (
        <button
          type="button"
          onClick={onCompare}
          className="rounded-[9px] border border-d9hair bg-d9sf px-[12px] py-[8px] text-[11px] font-semibold text-d9ac hover:border-d9ac hover:text-d9ink"
        >
          ⇄ Compare two takes
        </button>
      )}

      {dayGroups.length === 0 ? (
        <p className="text-[11px] text-d9mu">
          {view === 'starred' ? 'Nothing starred yet.' : 'No takes match that search.'}
        </p>
      ) : (
        dayGroups.map(group => (
          <DayGroupSection
            key={group.day}
            day={group.day}
            takes={group.takes}
            expandedId={expandedId}
            latestVersionId={latestVersionId}
            workId={workId}
            refreshToken={commentRefreshes}
            draftOwnerId={draftOwnerId}
            onExpand={setExpandedId}
            onActivity={onActivity}
            onCommentChanged={onCommentChanged}
            onRecordOver={onRecordOver}
            onPullLyrics={onPullLyrics}
            onTakeManaged={onTakeManaged}
            onTakeRenamed={onTakeRenamed}
            onWorkingTake={onWorkingTake}
            onKeeperToggle={handleKeeperToggle}
          />
        ))
      )}

      <ArchivedSection rows={archived} unresolvedAudioByVersion={unresolvedAudioByVersion} onRestore={handleRestore} />
      <LiveLinksSection links={liveLinks} onRevoke={onRevokeLiveLink ? id => void onRevokeLiveLink(id) : undefined} />
    </div>
  )
}
