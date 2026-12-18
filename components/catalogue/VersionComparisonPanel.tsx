'use client'

import { useEffect, useRef, useState } from 'react'
import { formatTrackTimestamp } from '@/lib/catalogue/version-comments'
import { analyzePlaybackLevels } from '@/lib/catalogue/level-match'
import {
  clampComparisonPosition,
  comparisonResolutionLabel,
  defaultComparisonIds,
  type ComparisonVersionFacts,
} from '@/lib/catalogue/version-comparison'
import {
  DEFAULT_PLAYBACK_SPEED,
  PLAYBACK_SPEEDS,
  applyPlaybackShape,
  type PlaybackSpeed,
} from '@/lib/catalogue/take-transport'
import {
  PEAKS_BAR_COUNT,
  REST_BAR_HEIGHT_PERCENT,
  isValidPeaksPayload,
  levelMatchedPeaks,
} from '@/lib/catalogue/waveform'
import type { WorkVersionCommentView } from '@/types/catalogue'

// ─── d9 role mapping + the three-way state walk (42-25) ────────────────────
// Wears the role mapping from TimedTrackPlayer.tsx (42-21): d9ac for the
// doing/playback state (waveform progress, the playhead's played portion,
// the active playback-speed chip, the play button's hover ring, the level-
// match toggle while it is on — all of these are literally the audio engine
// doing something), d9ac2 for an unresolved comment marker (another
// person's authored content), d9mu for a resolved marker and for generic
// labels, and ink inversion for nothing in this file (there is no single
// money-adjacent accept action here — resolving a timed comment is the same
// generic action LyricCommentsPanel.tsx treats plainly).
//
// THE THREE-WAY WALK (T-42-127) — this panel exists to tell three things
// apart: take A, take B, and "this one is playing." Before this pass, A and
// B were never colour-coded against each other at all; only "listening"
// (the active side) got an accent tint. That is reused rather than
// invented:
//   - take A vs. take B:  POSITION. The grid is fixed — side A is always
//                          the left card, side B always the right — and
//                          each card's own "Side A"/"Side B" label makes it
//                          explicit regardless of position. Neither one
//                          gets a hue; d9 ships exactly two accents and the
//                          people accent (d9ac2) is reserved for another
//                          person's content, not for naming which column a
//                          take sits in (D-27: the people accent means
//                          people; borrowing it here would blur that).
//   - "this one is playing": the DOING accent (d9ac), on whichever side
//                          card is currently active/listening — it is
//                          literally the side the audio engine is sounding
//                          out of, the same category as the waveform fill
//                          and the active speed chip.
// Because A-vs-B is carried by position/label and "listening" is carried by
// the one accent reserved for playback, the three states cannot collide:
// a card is always identifiable as A or B by where it sits regardless of
// which one (if either) is currently lit up as "listening."

export type ComparableVersion = ComparisonVersionFacts & {
  description: string
  playbackUrl: string
  /** Percent-height bars (0-100), fixed cardinality 200, computed client-side at take creation; null means not extracted yet. */
  peaks?: number[] | null
}

type VersionComparisonPanelProps = {
  workId: string
  versions: ComparableVersion[]
  onClose: () => void
  onActivity: (playing: boolean, display: string) => void
  onCommentChanged: (versionId: string) => void
  refreshToken?: number
  workingVersionId?: string | null
  preferredVersionId?: string | null
  /** Static-render test seam; production loads canonical comments through the existing version routes. */
  initialComments?: Record<string, WorkVersionCommentView[]>
}

function rootComments(comments: WorkVersionCommentView[]): WorkVersionCommentView[] {
  return comments
    .filter(comment => comment.parentCommentId === null)
    .sort((a, b) => a.timestampMs - b.timestampMs)
}

export function VersionComparisonPanel({
  workId,
  versions,
  onClose,
  onActivity,
  onCommentChanged,
  refreshToken = 0,
  workingVersionId = null,
  preferredVersionId = null,
  initialComments,
}: VersionComparisonPanelProps) {
  const defaults = defaultComparisonIds(versions, workingVersionId, preferredVersionId)
  const [sideAId, setSideAId] = useState(defaults?.sideAId ?? versions[0]?.id ?? '')
  const [sideBId, setSideBId] = useState(defaults?.sideBId ?? versions[1]?.id ?? '')
  const [activeSide, setActiveSide] = useState<'a' | 'b'>('a')
  const [positionMs, setPositionMs] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [durations, setDurations] = useState<Record<string, number>>(() => Object.fromEntries(
    versions.map(version => [version.id, Math.max(0, Math.round((version.durationSeconds ?? 0) * 1000))])
  ))
  const [commentsByVersion, setCommentsByVersion] = useState<Record<string, WorkVersionCommentView[]>>(initialComments ?? {})
  const [selectedComment, setSelectedComment] = useState<{ versionId: string; commentId: string } | null>(null)
  const [loading, setLoading] = useState(initialComments === undefined)
  const [saving, setSaving] = useState(false)
  const [levelMatch, setLevelMatch] = useState<'off' | 'analyzing' | 'on'>('off')
  const [levelVolumes, setLevelVolumes] = useState({ a: 1, b: 1 })
  const [speed, setSpeed] = useState<PlaybackSpeed>(DEFAULT_PLAYBACK_SPEED)
  const [error, setError] = useState<string | null>(null)
  const audioRefs = useRef<Record<string, HTMLAudioElement | null>>({})

  const sideA = versions.find(version => version.id === sideAId) ?? versions[0]!
  const sideB = versions.find(version => version.id === sideBId) ?? versions[1]!
  const activeVersion = activeSide === 'a' ? sideA : sideB
  const activeDurationMs = Math.max(1000, durations[activeVersion.id] ?? Math.round((activeVersion.durationSeconds ?? 0) * 1000))
  const activeRoots = rootComments(commentsByVersion[activeVersion.id] ?? [])
  // D-02: the picture matches what is actually playing. Raw peaks are the
  // single source of truth; when level matching is on, the drawn array is
  // scaled by the same volume already applied to that side's <audio>.volume,
  // never a second, independent computation.
  const activeRawPeaks = isValidPeaksPayload(activeVersion.peaks) ? activeVersion.peaks : null
  const activeVolume = activeSide === 'a' ? levelVolumes.a : levelVolumes.b
  const drawnPeaks = activeRawPeaks === null
    ? null
    : levelMatch === 'on'
      ? levelMatchedPeaks(activeRawPeaks, activeVolume)
      : activeRawPeaks
  const selected = selectedComment
    ? (commentsByVersion[selectedComment.versionId] ?? []).find(comment => comment.id === selectedComment.commentId) ?? null
    : null
  const selectedVersion = selectedComment
    ? versions.find(version => version.id === selectedComment.versionId) ?? null
    : null
  const replies = selected
    ? (commentsByVersion[selected.versionId] ?? []).filter(comment => comment.parentCommentId === selected.id)
    : []

  useEffect(() => {
    if (initialComments !== undefined) return
    let cancelled = false
    setLoading(true)
    setError(null)
    void Promise.all([sideA.id, sideB.id].map(async versionId => {
      const response = await fetch(`/api/works/${encodeURIComponent(workId)}/versions/${encodeURIComponent(versionId)}/comments`, { cache: 'no-store' })
      const body = (await response.json().catch(() => ({}))) as { data?: WorkVersionCommentView[]; error?: string }
      if (!response.ok) throw new Error(body.error ?? 'Could not load version comments.')
      return [versionId, Array.isArray(body.data) ? body.data : []] as const
    })).then(entries => {
      if (!cancelled) setCommentsByVersion(current => ({ ...current, ...Object.fromEntries(entries) }))
    }).catch(cause => {
      if (!cancelled) setError(cause instanceof Error ? cause.message : 'Could not load version comments.')
    }).finally(() => {
      if (!cancelled) setLoading(false)
    })
    return () => { cancelled = true }
  }, [initialComments, refreshToken, sideA.id, sideB.id, workId])

  useEffect(() => () => {
    Object.values(audioRefs.current).forEach(audio => audio?.pause())
  }, [])

  useEffect(() => {
    const sideAAudio = audioRefs.current[sideA.id]
    const sideBAudio = audioRefs.current[sideB.id]
    if (sideAAudio) sideAAudio.volume = levelMatch === 'on' ? levelVolumes.a : 1
    if (sideBAudio) sideBAudio.volume = levelMatch === 'on' ? levelVolumes.b : 1
  }, [levelMatch, levelVolumes, sideA.id, sideB.id])

  // D-18/T-39-23: a side change swaps which <audio> element is bound to that
  // side (it remounts, keyed by version id), and a fresh media element does
  // not inherit the previous element's playbackRate/preservesPitch. Reapply
  // immediately once the new element exists, rather than waiting only on its
  // own onLoadedMetadata, so the control and the audio never disagree.
  useEffect(() => {
    for (const version of [sideA, sideB]) {
      const audio = audioRefs.current[version.id]
      if (audio) applyPlaybackShape(audio, speed)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sideA.id, sideB.id])

  function applyPosition(nextMs: number) {
    const next = clampComparisonPosition(nextMs, activeDurationMs / 1000)
    setPositionMs(next)
    for (const version of [sideA, sideB]) {
      const audio = audioRefs.current[version.id]
      if (!audio) continue
      const durationMs = durations[version.id] || Math.round((version.durationSeconds ?? 0) * 1000)
      audio.currentTime = clampComparisonPosition(next, durationMs > 0 ? durationMs / 1000 : null) / 1000
    }
  }

  async function setActive(nextSide: 'a' | 'b') {
    if (nextSide === activeSide) return
    const previousAudio = audioRefs.current[activeVersion.id]
    previousAudio?.pause()
    const nextVersion = nextSide === 'a' ? sideA : sideB
    const nextDuration = durations[nextVersion.id] || Math.round((nextVersion.durationSeconds ?? 0) * 1000)
    const nextPosition = clampComparisonPosition(positionMs, nextDuration > 0 ? nextDuration / 1000 : null)
    const nextAudio = audioRefs.current[nextVersion.id]
    if (nextAudio) nextAudio.currentTime = nextPosition / 1000
    setActiveSide(nextSide)
    setPositionMs(nextPosition)
    if (playing && nextAudio) {
      await nextAudio.play().catch(() => {
        setPlaying(false)
        setError('Playback could not continue automatically. Press play to resume.')
      })
    }
  }

  async function togglePlayback() {
    const audio = audioRefs.current[activeVersion.id]
    if (!audio) return
    if (audio.paused) {
      await audio.play().catch(() => setError('Playback could not start. Try again.'))
    } else {
      audio.pause()
    }
  }

  function changeSide(side: 'a' | 'b', versionId: string) {
    const wasActive = activeSide === side
    const oldVersion = side === 'a' ? sideA : sideB
    audioRefs.current[oldVersion.id]?.pause()
    if (selectedComment?.versionId === oldVersion.id) setSelectedComment(null)
    if (side === 'a') setSideAId(versionId)
    else setSideBId(versionId)
    setLevelMatch('off')
    setLevelVolumes({ a: 1, b: 1 })
    // D-17: nobody should open another take wondering why it drags — a side
    // change resets speed the same way it resets level match.
    setSpeed(DEFAULT_PLAYBACK_SPEED)
    if (wasActive) {
      setPlaying(false)
      const next = versions.find(version => version.id === versionId)
      setPositionMs(clampComparisonPosition(positionMs, next?.durationSeconds ?? null))
    }
  }

  async function toggleLevelMatch() {
    if (levelMatch === 'analyzing') return
    if (levelMatch === 'on') {
      setLevelMatch('off')
      setLevelVolumes({ a: 1, b: 1 })
      return
    }
    setLevelMatch('analyzing')
    setError(null)
    try {
      const volumes = await analyzePlaybackLevels(sideA.playbackUrl, sideB.playbackUrl)
      setLevelVolumes(volumes)
      setLevelMatch('on')
    } catch {
      setLevelMatch('off')
      setLevelVolumes({ a: 1, b: 1 })
      setError('Level matching is unavailable for these takes. You can still compare them normally.')
    }
  }

  function selectSpeed(nextSpeed: PlaybackSpeed) {
    setSpeed(nextSpeed)
    for (const version of [sideA, sideB]) {
      const audio = audioRefs.current[version.id]
      if (audio) applyPlaybackShape(audio, nextSpeed)
    }
  }

  function chooseMarker(comment: WorkVersionCommentView) {
    setSelectedComment({ versionId: comment.versionId, commentId: comment.id })
    applyPosition(comment.timestampMs)
  }

  async function updateResolution() {
    if (!selected || !selectedVersion || saving) return
    setSaving(true)
    setError(null)
    const response = await fetch(`/api/works/${encodeURIComponent(workId)}/versions/${encodeURIComponent(selected.versionId)}/comments/${encodeURIComponent(selected.id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ resolved: selected.resolvedAt === null }),
    })
    const body = (await response.json().catch(() => ({}))) as { error?: string }
    if (!response.ok) {
      setError(body.error ?? 'Could not update that comment.')
      setSaving(false)
      return
    }
    setCommentsByVersion(current => ({
      ...current,
      [selected.versionId]: (current[selected.versionId] ?? []).map(comment => comment.id === selected.id
        ? { ...comment, resolvedAt: selected.resolvedAt ? null : new Date().toISOString() }
        : comment),
    }))
    onCommentChanged(selected.versionId)
    setSaving(false)
  }

  const actionLabel = selected && selectedVersion
    ? comparisonResolutionLabel({
        resolved: selected.resolvedAt !== null,
        commentVersion: selectedVersion,
        listeningVersion: activeVersion,
      })
    : null

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="version-comparison-title"
      className="max-h-full w-full max-w-[780px] overflow-y-auto rounded-[14px] border border-d9hair bg-d9bg p-5 shadow-2xl"
    >
      {[sideA, sideB].map(version => (
        <audio
          key={version.id}
          ref={node => { audioRefs.current[version.id] = node }}
          src={version.playbackUrl}
          preload="metadata"
          onLoadedMetadata={event => {
            const seconds = event.currentTarget.duration
            if (Number.isFinite(seconds) && seconds >= 0) {
              setDurations(current => ({ ...current, [version.id]: Math.round(seconds * 1000) }))
              event.currentTarget.currentTime = clampComparisonPosition(positionMs, seconds) / 1000
            }
            // D-18: a new source commonly resets playback-adjacent element
            // properties, and this fires on every source swap, not only at
            // mount — the one call site that fixes the real defect.
            applyPlaybackShape(event.currentTarget, speed)
          }}
          onTimeUpdate={event => {
            if (version.id === activeVersion.id) setPositionMs(Math.round(event.currentTarget.currentTime * 1000))
          }}
          onPlay={() => {
            setPlaying(true)
            onActivity(true, version.display)
          }}
          onPause={() => {
            setPlaying(false)
            onActivity(false, version.display)
          }}
          onEnded={() => {
            setPlaying(false)
            onActivity(false, version.display)
          }}
          className="hidden"
        />
      ))}

      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[.16em] text-d9mu">A/B listening</p>
          <h2 id="version-comparison-title" className="mt-1 text-[20px] font-bold text-d9ink">Compare two takes</h2>
          <p className="mt-1 text-[11px] leading-5 text-d9mu">One playhead, each take&apos;s own comments. Switching keeps the same elapsed moment.</p>
        </div>
        <button type="button" onClick={onClose} aria-label="Close version comparison" className="text-[16px] text-d9mu hover:text-d9ink">✕</button>
      </div>

      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        {([['a', sideA, sideB.id], ['b', sideB, sideA.id]] as const).map(([side, version, otherId]) => (
          <div key={side} className={`rounded-[11px] border p-3 ${activeSide === side ? 'border-d9ac bg-d9ac/[.05]' : 'border-d9hair bg-d9sf'}`}>
            <div className="flex items-center justify-between gap-2">
              <label htmlFor={`comparison-${side}`} className="text-[10px] font-semibold uppercase tracking-[.12em] text-d9mu">Side {side.toUpperCase()}</label>
              {activeSide === side && <span className="text-[9px] font-semibold text-d9ac">Listening</span>}
            </div>
            <select
              id={`comparison-${side}`}
              value={version.id}
              onChange={event => changeSide(side, event.target.value)}
              className="mt-2 w-full rounded-[9px] border border-d9hair bg-d9bg px-3 py-2 text-[12px] font-semibold text-d9ink outline-none focus:border-d9ink"
            >
              {versions.map(option => (
                <option key={option.id} value={option.id} disabled={option.id === otherId}>
                  {option.display} · {option.description}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => void setActive(side)}
              disabled={activeSide === side}
              className="mt-2 text-[10px] font-semibold text-d9ink hover:opacity-70 disabled:text-d9mu"
            >
              {activeSide === side ? 'Current side' : `Switch to ${version.display}`}
            </button>
          </div>
        ))}
      </div>

      <div className="mt-5 flex items-center gap-3">
        <button
          type="button"
          onClick={() => void togglePlayback()}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-d9hair bg-d9sf text-d9ink hover:border-d9ac"
          aria-label={`${playing ? 'Pause' : 'Play'} ${activeVersion.display}`}
        >
          {playing ? 'Ⅱ' : '▶'}
        </button>
        <div className="min-w-0">
          <p className="truncate text-[13px] font-semibold text-d9ink">Listening to {activeVersion.display} · {activeVersion.description}</p>
          <p className="text-[10px] text-d9mu">{formatTrackTimestamp(positionMs)} / {formatTrackTimestamp(activeDurationMs)}</p>
        </div>
        <div className="ml-auto flex shrink-0 items-center gap-2">
          <div className="flex items-center gap-1 rounded-full border border-d9hair bg-d9sf p-0.5 text-[9px]" role="group" aria-label="Playback speed">
            {PLAYBACK_SPEEDS.map(step => (
              <button
                key={step}
                type="button"
                onClick={() => selectSpeed(step)}
                aria-pressed={speed === step}
                className={`rounded-full px-2 py-1 font-semibold ${speed === step ? 'bg-d9ac text-d9bg font-bold' : 'text-d9mu hover:text-d9ink'}`}
              >
                {step}×
              </button>
            ))}
          </div>
          <button
            type="button"
            disabled={levelMatch === 'analyzing'}
            onClick={() => void toggleLevelMatch()}
            aria-pressed={levelMatch === 'on'}
            className={`shrink-0 rounded-[8px] border px-3 py-2 text-[10px] font-semibold disabled:opacity-40 ${
              levelMatch === 'on' ? 'border-d9ac bg-d9ac/10 text-d9ac' : 'border-d9hair bg-d9sf text-d9mu hover:border-d9ac hover:text-d9ink'
            }`}
          >
            {levelMatch === 'analyzing' ? 'Analyzing levels…' : levelMatch === 'on' ? '≈ Level matched' : '≈ Level match'}
          </button>
        </div>
      </div>
      <p className="mt-2 text-right text-[9px] text-d9mu">Listening aid only—approximately balances playback without changing either file, and the picture on-screen matches it.</p>

      <div className="relative mt-4 h-[76px]" aria-label={`Comparison timeline for ${activeVersion.display}`}>
        <div
          aria-hidden="true"
          className={`absolute inset-x-0 top-0 flex h-11 items-center gap-0 sm:gap-px overflow-hidden${drawnPeaks === null ? ' animate-pulse' : ''}`}
        >
          {drawnPeaks !== null
            ? drawnPeaks.map((height, index) => (
                <span
                  key={index}
                  className={`min-w-px flex-1 rounded-full ${index / drawnPeaks.length <= positionMs / activeDurationMs ? 'bg-d9ac' : 'bg-theme-wave-unplayed'}`}
                  style={{ height: `${height}%` }}
                />
              ))
            : // Uniform and flat is the point — structurally impossible to
              // read as data, never a dimmer version of a real shape, and no
              // progress fill because there is no real shape for a playhead
              // to sweep across.
              Array.from({ length: PEAKS_BAR_COUNT }, (_, index) => (
                <span
                  key={index}
                  className="min-w-px flex-1 rounded-full bg-d9mu/20"
                  style={{ height: `${REST_BAR_HEIGHT_PERCENT}%` }}
                />
              ))}
        </div>
        <input
          type="range"
          min={0}
          max={activeDurationMs}
          step={100}
          value={Math.min(positionMs, activeDurationMs)}
          onChange={event => applyPosition(Number(event.target.value))}
          aria-label={`Seek both takes from ${formatTrackTimestamp(positionMs)}`}
          className="absolute inset-x-0 top-0 h-11 w-full cursor-pointer opacity-0"
        />
        {activeRoots.map(comment => (
          <button
            key={comment.id}
            type="button"
            onClick={() => chooseMarker(comment)}
            aria-label={`${comment.resolvedAt ? 'Resolved' : 'Open'} ${activeVersion.display} comment at ${formatTrackTimestamp(comment.timestampMs)}`}
            className={`absolute top-10 -translate-x-1/2 text-[11px] ${comment.resolvedAt ? 'text-d9mu' : 'text-d9ac2'}`}
            style={{ left: `${Math.min(100, (comment.timestampMs / activeDurationMs) * 100)}%` }}
          >●</button>
        ))}
      </div>

      <div className="mt-3 border-t border-d9hair pt-4">
        {loading ? (
          <p className="text-[11px] text-d9mu">Loading timed comments…</p>
        ) : selected && selectedVersion ? (
          <div>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[.12em] text-d9mu">
                  Comment from {selectedVersion.display} at {formatTrackTimestamp(selected.timestampMs)}
                </p>
                <p className="mt-1 text-[12px] leading-5 text-d9ink">{selected.body}</p>
                <p className="mt-1 text-[9px] text-d9mu">
                  {selected.author?.name ?? 'Former room member'}{replies.length > 0 ? ` · ${replies.length} ${replies.length === 1 ? 'reply' : 'replies'}` : ''}
                </p>
              </div>
              {selected.canResolve && actionLabel && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void updateResolution()}
                  className="rounded-[9px] border border-d9hair px-3 py-2 text-[10px] font-semibold text-d9ink hover:border-d9ink disabled:opacity-40"
                >
                  {saving ? 'Saving…' : actionLabel}
                </button>
              )}
            </div>
            {selected.versionId !== activeVersion.id && (
              <p className="mt-3 rounded-[4px] border border-d9hair bg-d9sf px-3 py-2 text-[10px] text-d9mu">
                You are hearing {activeVersion.display} at the same moment while reviewing this {selectedVersion.display} comment.
              </p>
            )}
          </div>
        ) : activeRoots.length > 0 ? (
          <p className="text-[11px] text-d9mu">Choose a {activeVersion.display} marker, then switch sides to hear whether the comment was addressed.</p>
        ) : (
          <p className="text-[11px] text-d9mu">{activeVersion.display} has no timed comments yet. Switch sides or return to the room to add one.</p>
        )}
        {error && <p role="alert" className="mt-3 text-[11px] text-rose-300">{error}</p>}
      </div>
    </div>
  )
}
