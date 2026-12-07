'use client'

import { useEffect, useMemo, useState } from 'react'
import type {
  LyricCommentParticipant,
  StudioNoteContext,
  StudioNoteThreadView,
} from '@/types/catalogue'
import { studioNoteMatchesFilter } from '@/lib/catalogue/studio-notes'
import { clearTextDraft, readTextDraft, writeTextDraft } from '@/lib/catalogue/local-drafts'
import { MicroReactionBar } from './MicroReactionBar'

// ─── d9 role mapping (42-23) ──────────────────────────────────────────
// This file wears the d9 tokens from TimedTrackPlayer.tsx's header
// (42-21) — see that file for the fuller role table. Studio Notes is a
// conversation surface, so it follows the SAME treatment the Writer's
// Room stream uses for its own conversation rows
// (`lib/catalogue/room-stream.ts`'s D-27 split, surfaced in
// RoomStream.tsx once 42-10 lands): a note from someone else is plain
// surface chrome (d9sf + a d9hair hairline); a note the viewer themself
// authored carries the people accent (d9ac2), because it is literally the
// viewer's own voice in the room; resolved status is the muted token
// (d9mu / lower opacity), never an accent, so "resolved" never competes
// visually with "mine." A note the page scrolled to via a deep link
// (`highlightedNoteId`) is a SOLID amber ring — the song found this note
// and is pointing at it, the same "condition found" amber TimedTrackPlayer
// uses for a flagged marker, not the dashed "mode you turned on" amber.
//
// NOTE (42-23): `components/catalogue/RoomStream.tsx` does not exist yet
// in this tree — 42-10 (which creates it) has not executed. This header
// points at `lib/catalogue/room-stream.ts`'s existing D-27 semantic map
// instead, since that is the real, present source of the shared
// treatment. Once 42-10 ships RoomStream.tsx, point this comment at it
// directly, per the original plan's intent.

type NoteFilter = 'all' | 'mine' | 'open' | 'resolved'

type StudioNotesProps = {
  workId: string
  viewerUserId: string
  notes: StudioNoteThreadView[]
  participants: LyricCommentParticipant[]
  composerOpen: boolean
  onComposerOpenChange: (open: boolean) => void
  highlightedNoteId?: string | null
  onChanged: () => void
}

function timeAgo(iso: string): string {
  const seconds = Math.max(0, (Date.now() - Date.parse(iso)) / 1000)
  if (seconds < 3600) return `${Math.max(1, Math.floor(seconds / 60))}m ago`
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`
  if (seconds < 604800) return `${Math.floor(seconds / 86400)}d ago`
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .map(part => part[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()
}

function formatTimestamp(milliseconds: number): string {
  const seconds = Math.max(0, Math.floor(milliseconds / 1000))
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

function MentionText({ body, recipients }: { body: string; recipients: LyricCommentParticipant[] }) {
  const handles = new Set(recipients.flatMap(recipient => recipient.handle ? [recipient.handle.toLowerCase()] : []))
  return (
    <>
      {body.split(/(@[A-Za-z0-9]+(?:[_-][A-Za-z0-9]+)*)/g).map((part, index) => {
        const handle = part.startsWith('@') ? part.slice(1).toLowerCase() : ''
        return handle && handles.has(handle)
          ? <strong key={`${part}-${index}`} className="text-d9ac2">{part}</strong>
          : <span key={`${part}-${index}`}>{part}</span>
      })}
    </>
  )
}

function Avatar({ person }: { person: LyricCommentParticipant | null }) {
  const name = person?.name ?? 'Former member'
  return (
    <span
      className="flex h-8 w-8 flex-none items-center justify-center rounded-full bg-d9ac2/15 bg-cover bg-center text-[9px] font-black text-d9ac2"
      style={person?.avatarUrl ? { backgroundImage: `url(${JSON.stringify(person.avatarUrl)})` } : undefined}
      aria-hidden="true"
    >
      {!person?.avatarUrl ? initials(name) : null}
    </span>
  )
}

function contextRequest(context: StudioNoteContext) {
  if (context.kind === 'audio') return { versionId: context.versionId, timestampMs: context.timestampMs }
  if (context.kind === 'lyrics') return { blockId: context.blockId }
  return {}
}

function NoteComposer({
  workId,
  participants,
  viewerUserId,
  replyTo,
  onCancel,
  onChanged,
}: {
  workId: string
  participants: LyricCommentParticipant[]
  viewerUserId: string
  replyTo: StudioNoteThreadView | null
  onCancel: () => void
  onChanged: () => void
}) {
  // A new note is always a song note; a reply keeps inheriting its parent's
  // source, which this module only ever shows as 'song' now that the
  // audio/lyric creation paths live at their own anchors (D-SNK-02).
  const source = replyTo?.source ?? 'song'
  const [recipientIds, setRecipientIds] = useState<string[]>(replyTo?.author ? [replyTo.author.userId] : [])
  const draftKey = `funun:user:${viewerUserId}:work:${workId}:studio-note:${replyTo?.id ?? 'new'}`
  const [body, setBody] = useState(() => readTextDraft(draftKey)?.text ?? '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const selectableParticipants = participants.filter(person => person.userId !== viewerUserId)

  function toggleRecipient(person: LyricCommentParticipant) {
    setRecipientIds(current => current.includes(person.userId)
      ? current.filter(id => id !== person.userId)
      : [...current, person.userId])
    if (person.handle && !body.toLowerCase().includes(`@${person.handle.toLowerCase()}`)) {
      const next = `${body}${body && !/\s$/.test(body) ? ' ' : ''}@${person.handle} `
      setBody(next)
      writeTextDraft(draftKey, next)
    }
  }

  function selectEveryone() {
    const ids = selectableParticipants.map(person => person.userId)
    const allSelected = ids.length > 0 && ids.every(id => recipientIds.includes(id))
    setRecipientIds(allSelected ? [] : ids)
  }

  async function submit() {
    if (!body.trim() || saving) return
    setSaving(true)
    setError(null)
    const response = await fetch(`/api/works/${workId}/studio-notes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        source,
        body: body.trim(),
        recipientUserIds: recipientIds,
        parentId: replyTo?.id ?? null,
      }),
    })
    const result = (await response.json().catch(() => ({}))) as { error?: string }
    setSaving(false)
    if (!response.ok) {
      setError(result.error ?? 'Could not leave that note.')
      return
    }
    clearTextDraft(draftKey)
    setBody('')
    onCancel()
    onChanged()
  }

  return (
    <div className="rounded-[11px] border border-d9hair bg-d9sf p-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[12px] font-semibold text-d9ink">{replyTo ? `Reply to ${replyTo.author?.name ?? 'this note'}` : 'Leave a studio note'}</p>
          <p className="mt-0.5 text-[10px] text-d9mu">Creative context only—nothing here changes the song.</p>
        </div>
        <button type="button" onClick={onCancel} aria-label="Close note composer" className="text-d9mu hover:text-d9ink">×</button>
      </div>

      {replyTo ? <p className="mt-3 text-[10px] font-semibold text-d9mu">{replyTo.context.label}</p> : null}

      {!replyTo && selectableParticipants.length > 0 ? (
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <span className="text-[9px] text-d9mu">For:</span>
          {selectableParticipants.map(person => (
            <button key={person.userId} type="button" onClick={() => toggleRecipient(person)} aria-pressed={recipientIds.includes(person.userId)} className={`rounded-full border px-2 py-1 text-[9px] ${recipientIds.includes(person.userId) ? 'border-d9ac2 bg-d9ac2/15 text-d9ac2' : 'border-d9hair text-d9mu hover:text-d9ink'}`}>
              @{person.handle ?? person.name}
            </button>
          ))}
          {selectableParticipants.length > 1 ? <button type="button" onClick={selectEveryone} className="rounded-full border border-d9hair px-2 py-1 text-[9px] text-d9mu hover:text-d9ink">@everyone</button> : null}
        </div>
      ) : null}

      <textarea
        value={body}
        onChange={event => {
          setBody(event.target.value)
          writeTextDraft(draftKey, event.target.value)
        }}
        rows={3}
        maxLength={2000}
        autoFocus
        placeholder={replyTo ? 'Write a reply…' : 'What should they hear, try, or remember?'}
        className="mt-3 w-full resize-none rounded-[9px] border border-d9hair bg-d9sf px-3 py-2 text-[11px] leading-5 text-d9ink outline-none placeholder:text-d9mu focus:border-d9ink"
      />
      {error ? <p role="alert" className="mt-2 text-[10px] text-red-300">{error}</p> : null}
      <div className="mt-2 flex items-center justify-between gap-3">
        <span className="text-[9px] text-d9mu">Draft saves automatically</span>
        <button type="button" disabled={saving || !body.trim()} onClick={() => void submit()} className="rounded-[8px] bg-d9ink px-3 py-1.5 text-[10px] font-semibold text-d9bg disabled:opacity-40">
          {saving ? 'Leaving…' : replyTo ? 'Post reply' : 'Leave note'}
        </button>
      </div>
    </div>
  )
}

function NoteThread({
  workId,
  note,
  viewerUserId,
  participants,
  busyKey,
  onBusy,
  onChanged,
  highlightedNoteId,
}: {
  workId: string
  note: StudioNoteThreadView
  viewerUserId: string
  participants: LyricCommentParticipant[]
  busyKey: string | null
  onBusy: (key: string | null) => void
  onChanged: () => void
  highlightedNoteId?: string | null
}) {
  const [replying, setReplying] = useState(false)
  const [resolutionError, setResolutionError] = useState<string | null>(null)

  async function resolve() {
    const key = `resolve:${note.source}:${note.id}`
    if (busyKey) return
    onBusy(key)
    setResolutionError(null)
    const response = await fetch(`/api/works/${workId}/studio-notes/${note.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        source: note.source,
        resolved: note.resolvedAt === null,
        ...contextRequest(note.context),
      }),
    })
    const result = (await response.json().catch(() => ({}))) as { error?: string }
    onBusy(null)
    if (response.ok) onChanged()
    else setResolutionError(result.error ?? 'Could not update this thread.')
  }

  const addressed = note.recipients.length > 0
    ? `to ${note.recipients.map(person => `@${person.handle ?? person.name}`).join(', ')}`
    : 'for the room'

  // d9 role (42-23): a note the VIEWER authored carries the people accent
  // (their own voice in the room); a note from someone else is plain
  // surface chrome. The deep-link highlight is a SOLID amber ring —
  // the page found this note and is pointing at it — and takes priority
  // over both, since it is the one state actively steering the eye.
  const isOwn = note.author?.userId === viewerUserId
  const isHighlighted = highlightedNoteId === note.id
  const threadBorderClass = isHighlighted
    ? 'border-amber-400/60 ring-2 ring-amber-400/30'
    : isOwn
      ? 'border-d9ac2/50'
      : 'border-d9hair'

  return (
    <article id={`studio-note-${note.id}`} className={`rounded-[10px] border bg-d9sf p-3 ${threadBorderClass} ${note.resolvedAt ? 'opacity-65' : ''}`}>
      <div className="flex items-start justify-between gap-3">
        <span className="flex min-w-0 items-center gap-2">
          <Avatar person={note.author} />
          <span className="min-w-0">
            <b className="block truncate text-[11px] text-d9ink">{note.author?.name ?? 'Former member'}</b>
            <span className="block truncate text-[9px] text-d9mu">{addressed} · {timeAgo(note.createdAt)}</span>
          </span>
        </span>
        <span className="shrink-0 rounded-full border border-d9hair px-2 py-1 text-[8px] font-semibold text-d9mu">{note.context.label}</span>
      </div>
      <p className="mt-2 whitespace-pre-wrap text-[11px] leading-5 text-d9ink"><MentionText body={note.body} recipients={note.recipients} /></p>
      <MicroReactionBar workId={workId} source={note.source} noteId={note.id} reactions={note.reactions} onChanged={onChanged} />

      {note.replies.length > 0 ? (
        <div className="mt-3 space-y-2 border-l border-d9hair pl-3">
          {note.replies.map(reply => {
            const replyIsOwn = reply.author?.userId === viewerUserId
            const replyIsHighlighted = highlightedNoteId === reply.id
            const replyBorderClass = replyIsHighlighted
              ? 'border-amber-400/60 ring-2 ring-amber-400/30'
              : replyIsOwn
                ? 'border-d9ac2/50'
                : 'border-transparent'
            return (
              <div id={`studio-note-${reply.id}`} key={reply.id} className={`rounded-[8px] border bg-d9sf px-2.5 py-2 ${replyBorderClass}`}>
                <p className="text-[9px] text-d9mu"><b className="text-d9ink">{reply.author?.name ?? 'Former member'}</b> · {timeAgo(reply.createdAt)}</p>
                <p className="mt-1 whitespace-pre-wrap text-[10px] leading-5 text-d9ink"><MentionText body={reply.body} recipients={reply.recipients} /></p>
                <MicroReactionBar workId={workId} source={reply.source} noteId={reply.id} reactions={reply.reactions} onChanged={onChanged} />
              </div>
            )
          })}
        </div>
      ) : null}

      <div className="mt-2 flex flex-wrap items-center gap-3 border-t border-d9hair pt-2 text-[9px]">
        {!note.resolvedAt ? <button type="button" onClick={() => setReplying(open => !open)} className="text-d9mu hover:text-d9ink">Reply</button> : null}
        {note.canResolve ? (
          <button type="button" disabled={busyKey !== null} onClick={() => void resolve()} className="font-semibold text-d9ink hover:opacity-70 disabled:opacity-40">
            {busyKey === `resolve:${note.source}:${note.id}` ? 'Saving…' : note.resolvedAt ? 'Reopen' : 'Resolve'}
          </button>
        ) : null}
        {note.context.kind === 'audio' ? <a href={`?version=${note.context.versionId}&comment=${note.id}&t=${note.context.timestampMs}`} className="text-d9mu hover:text-d9ink">▶ Play from {formatTimestamp(note.context.timestampMs)}</a> : null}
        {note.context.kind === 'lyrics' ? <a href={`#lyric-${note.context.blockId}`} className="text-d9mu hover:text-d9ink">Open lyric section</a> : null}
        {note.resolvedAt ? <span className="ml-auto text-d9mu">Resolved{note.resolvedByName ? ` by ${note.resolvedByName}` : ''}</span> : null}
      </div>
      {resolutionError ? <p role="alert" className="mt-2 text-[9px] text-red-300">{resolutionError}</p> : null}

      {replying ? (
        <div className="mt-3">
          <NoteComposer
            workId={workId}
            participants={participants}
            viewerUserId={viewerUserId}
            replyTo={note}
            onCancel={() => setReplying(false)}
            onChanged={onChanged}
          />
        </div>
      ) : null}
    </article>
  )
}

export function StudioNotes({
  workId,
  viewerUserId,
  notes,
  participants,
  composerOpen,
  onComposerOpenChange,
  highlightedNoteId = null,
  onChanged,
}: StudioNotesProps) {
  const [filter, setFilter] = useState<NoteFilter>('open')
  const [showAll, setShowAll] = useState(false)
  const [busyKey, setBusyKey] = useState<string | null>(null)

  useEffect(() => {
    if (composerOpen) setFilter('open')
  }, [composerOpen])

  useEffect(() => {
    if (!highlightedNoteId) return
    const thread = notes.find(note => note.id === highlightedNoteId || note.replies.some(reply => reply.id === highlightedNoteId))
    if (!thread) return
    setFilter(thread.resolvedAt ? 'resolved' : 'open')
    setShowAll(true)
    const frame = window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        document.getElementById(`studio-note-${highlightedNoteId}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      })
    })
    return () => window.cancelAnimationFrame(frame)
  }, [highlightedNoteId, notes])

  const counts = useMemo(() => ({
    all: notes.length,
    mine: notes.filter(note => studioNoteMatchesFilter(note, 'mine', viewerUserId)).length,
    open: notes.filter(note => note.resolvedAt === null).length,
    resolved: notes.filter(note => note.resolvedAt !== null).length,
  }), [notes, viewerUserId])
  const filtered = notes.filter(note => studioNoteMatchesFilter(note, filter, viewerUserId))
  const visible = showAll ? filtered : filtered.slice(0, 6)

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-[10px] text-d9mu">Leave direction, ask a question, or mark a moment for the room.</p>
        {!composerOpen ? <button type="button" onClick={() => onComposerOpenChange(true)} className="rounded-[8px] bg-d9ink px-3 py-1.5 text-[10px] font-semibold text-d9bg hover:opacity-90">＋ Leave a note</button> : null}
      </div>

      {composerOpen ? (
        <div className="mt-3">
          <NoteComposer
            workId={workId}
            participants={participants}
            viewerUserId={viewerUserId}
            replyTo={null}
            onCancel={() => onComposerOpenChange(false)}
            onChanged={onChanged}
          />
        </div>
      ) : null}

      <div className="mt-3 flex flex-wrap items-center gap-1.5" aria-label="Filter Studio Notes">
        {(['all', 'mine', 'open', 'resolved'] as NoteFilter[]).map(option => (
          <button key={option} type="button" onClick={() => { setFilter(option); setShowAll(false) }} aria-pressed={filter === option} className={`rounded-full border px-2.5 py-1 text-[9px] ${filter === option ? 'border-d9ink bg-d9ink/10 text-d9ink' : 'border-d9hair text-d9mu hover:text-d9ink'}`}>
            {option === 'all' ? 'All' : option === 'mine' ? 'For me' : option === 'open' ? 'Open' : 'Resolved'} · {counts[option]}
          </button>
        ))}
      </div>

      {visible.length > 0 ? (
        <div className="mt-3 space-y-2">
          {visible.map(note => (
            <NoteThread
              key={`${note.source}:${note.id}`}
              workId={workId}
              note={note}
              viewerUserId={viewerUserId}
              participants={participants}
              busyKey={busyKey}
              onBusy={setBusyKey}
              onChanged={onChanged}
              highlightedNoteId={highlightedNoteId}
            />
          ))}
        </div>
      ) : <p className="mt-4 text-[10px] text-d9mu">No {filter === 'all' ? '' : `${filter} `}notes yet.</p>}

      {filtered.length > 6 ? <button type="button" onClick={() => setShowAll(value => !value)} className="mt-3 text-[10px] font-semibold text-d9ink hover:opacity-70">{showAll ? 'Show less' : `Show all ${filtered.length}`}</button> : null}
    </div>
  )
}
