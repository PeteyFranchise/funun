'use client'

import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'
import type { RealtimeChannel } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/client'
import {
  buildRoomPresenceViews,
  PRESENCE_HEARTBEAT_MS,
  roomActivityLabel,
  type RoomActivity,
  type RoomPresencePerson,
  type RoomPresenceView,
} from '@/lib/catalogue/room-presence'

type ConnectionState = 'connecting' | 'live' | 'offline'

type LiveEvent =
  | 'lock_changed'
  | 'lyric_saved'
  | 'comment_changed'
  | 'suggestion_changed'
  | 'track_comment_changed'
  | 'message_posted'

export type WriterRoomLiveHandle = {
  broadcast: (
    event: LiveEvent,
    payload: { blockId: string } | { versionId: string } | { messageId: string }
  ) => Promise<boolean>
}

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(part => part[0]?.toUpperCase())
    .join('') || '?'
}
export const WriterRoomPresence = forwardRef<WriterRoomLiveHandle, {
  workId: string
  viewer: RoomPresencePerson
  people: RoomPresencePerson[]
  activity: RoomActivity
  // Method-shorthand signature, not an arrow-function property: TS checks a
  // method's parameter types bivariantly, so WorkPage.tsx's existing
  // `handleLiveHint` — typed over the original five events — stays
  // assignable here without WorkPage.tsx being touched in this plan (see
  // the <verification> note that it stays unmodified). An arrow-function
  // property type would be checked contravariantly under
  // `strictFunctionTypes` and reject that assignment.
  onLiveHint?(event: LiveEvent, payload: unknown): void
  onResync?: () => void
  /** Test-only seam. There is no jsdom in this repo (HumFirstMoment.test.tsx
   * documents the same constraint), so a click cannot be simulated to reach
   * the expanded grid in a static-markup test. Defaults to collapsed, which
   * is the only value any production call site should ever pass. */
  initialExpanded?: boolean
}>(function WriterRoomPresence({
  workId,
  viewer,
  people,
  activity,
  onLiveHint,
  onResync,
  initialExpanded = false,
}, ref) {
  const [connection, setConnection] = useState<ConnectionState>('connecting')
  const [present, setPresent] = useState<RoomPresenceView[]>([{ ...viewer, activity }])
  // Collapsed by default (roadmap item 4) — the pill opens into the avatar
  // grid rather than carrying the full card on every visit. Purely a
  // presentation toggle, unrelated to the play-state ownership rule that
  // governs RoomDock.
  const [expanded, setExpanded] = useState(initialExpanded)
  const channelRef = useRef<RealtimeChannel | null>(null)
  const activityRef = useRef(activity)
  const liveHintRef = useRef(onLiveHint)
  const resyncRef = useRef(onResync)

  useEffect(() => {
    liveHintRef.current = onLiveHint
    resyncRef.current = onResync
  }, [onLiveHint, onResync])

  useImperativeHandle(ref, () => ({
    async broadcast(event, payload) {
      const channel = channelRef.current
      if (!channel) return false
      const result = await channel.send({ type: 'broadcast', event, payload })
      return result === 'ok'
    },
  }), [])

  useEffect(() => {
    activityRef.current = activity
    if (channelRef.current && document.visibilityState === 'visible') {
      void channelRef.current.track({
        kind: activity.kind,
        label: activity.label,
        updated_at: new Date().toISOString(),
      })
    }
  }, [activity])

  useEffect(() => {
    const supabase = createClient()
    // ─── Why this stays the presence topic, not a new one ─────────────────
    // `public.writer_room_topic_work_id(text)` (migration 143:5-15) is
    // IMMUTABLE and returns the work id ONLY for a topic string matching the
    // presence form below, else NULL — and `realtime.messages`' RLS policies
    // (migration 144:186-221) deny on NULL. A stream-specific topic would
    // return NULL from that parser and fail closed until a migration widened
    // the IMMUTABLE regex. The parser already admits both the presence and
    // broadcast extensions on this exact string, so reusing it for the
    // stream's live hint is the authorized path, not a shortcut around one.
    // (Also considered and rejected: `postgres_changes` on a new message
    // table. Only `dm_messages` and `notifications` are in the
    // `supabase_realtime` publication — two hits across every migration,
    // 014 and 036 — so that path costs its own publication migration.
    // Broadcast over this topic is cheaper and already authorized.)
    const channel = supabase.channel(`writers-room:${workId}:presence`, {
      config: {
        private: true,
        presence: { key: viewer.userId },
        broadcast: { ack: true, self: false },
      },
    })
    channelRef.current = channel

    const publish = () => {
      const current = activityRef.current
      void channel.track({
        kind: current.kind,
        label: current.label,
        updated_at: new Date().toISOString(),
      })
    }
    const sync = () => {
      const views = buildRoomPresenceViews(channel.presenceState() as Record<string, unknown[]>, people)
      setPresent(views.length > 0 ? views : [{ ...viewer, activity: activityRef.current }])
    }

    channel.on('presence', { event: 'sync' }, sync)
    channel.on('broadcast', { event: 'lock_changed' }, ({ payload }) => {
      liveHintRef.current?.('lock_changed', payload)
    })
    channel.on('broadcast', { event: 'lyric_saved' }, ({ payload }) => {
      liveHintRef.current?.('lyric_saved', payload)
    })
    channel.on('broadcast', { event: 'comment_changed' }, ({ payload }) => {
      liveHintRef.current?.('comment_changed', payload)
    })
    channel.on('broadcast', { event: 'track_comment_changed' }, ({ payload }) => {
      liveHintRef.current?.('track_comment_changed', payload)
    })
    channel.on('broadcast', { event: 'suggestion_changed' }, ({ payload }) => {
      liveHintRef.current?.('suggestion_changed', payload)
    })
    // Sixth event (42-13): a live hint that a message was posted to the
    // stream, forwarded the same way as the other five — a hint, not the
    // payload of record. The authoritative read of the message stays
    // server-side; this only tells a mounted room to go refetch.
    channel.on('broadcast', { event: 'message_posted' }, ({ payload }) => {
      liveHintRef.current?.('message_posted', payload)
    })

    void supabase.auth.getSession().then(async ({ data }) => {
      if (!data.session) {
        setConnection('offline')
        return
      }
      await supabase.realtime.setAuth(data.session.access_token)
      channel.subscribe(status => {
        if (status === 'SUBSCRIBED') {
          setConnection('live')
          publish()
          resyncRef.current?.()
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
          setConnection('offline')
        }
      })
    })

    const onVisibility = () => {
      if (document.visibilityState === 'visible') publish()
      else void channel.untrack()
    }
    document.addEventListener('visibilitychange', onVisibility)
    const heartbeatId = setInterval(() => {
      if (document.visibilityState === 'visible') publish()
    }, PRESENCE_HEARTBEAT_MS)
    const staleSweepId = setInterval(sync, 5_000)

    return () => {
      channelRef.current = null
      document.removeEventListener('visibilitychange', onVisibility)
      clearInterval(heartbeatId)
      clearInterval(staleSweepId)
      void channel.untrack()
      void supabase.removeChannel(channel)
    }
  }, [people, viewer, workId])

  const connectionDot = (
    <span className="flex items-center gap-1.5 text-[10px] text-d9mu">
      <span className={`h-1.5 w-1.5 rounded-full ${connection === 'live' ? 'bg-emerald-400' : 'bg-d9mu/50'}`} />
      {connection === 'live' ? 'Live' : connection === 'offline' ? 'Reconnecting…' : 'Connecting…'}
    </span>
  )

  // ─── D-23: no add-to-room affordance here, in either state ────────────
  // The bench's presence grid renders an add cell inline (`addBtn`/
  // `addCell`); this component deliberately does not. Add-to-room belongs
  // to the roster (`WorkRoster.tsx`), which already carries it and already
  // keeps room access and song ownership separate from each other. The
  // rule this protects: presence shows who is here, the roster changes
  // membership — someone just added shows as not yet in the room, and
  // nobody currently present can be removed from this widget.
  return (
    <section aria-label="Writer's Room presence" className="mt-4 rounded-[12px] border border-d9hair bg-d9sf px-4 py-3">
      <button
        type="button"
        onClick={() => setExpanded(current => !current)}
        aria-expanded={expanded}
        className="flex w-full items-center justify-between gap-2 text-left"
      >
        <span className="text-[12px] font-semibold text-d9ink">
          In the Writer&apos;s Room <span className="text-d9mu">({present.length})</span>
        </span>
        {connectionDot}
      </button>
      {expanded && (
        <>
          <p className="mt-0.5 text-[10px] text-d9mu">
            Creative context only. No keystrokes, no productivity tracking.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {present.map(person => (
              <div key={person.userId} className="flex items-center gap-2 rounded-full border border-d9hair bg-d9bg px-2 py-1.5">
                {person.avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={person.avatarUrl} alt="" className="h-6 w-6 rounded-full object-cover" />
                ) : (
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-d9ac2/10 text-[9px] font-bold text-d9ac2">
                    {initials(person.name)}
                  </span>
                )}
                <span>
                  <span className="block text-[10px] font-semibold leading-tight text-d9ink">
                    {person.name}{person.isViewer ? ' (you)' : ''}
                  </span>
                  <span className="block text-[9px] leading-tight text-d9mu">{roomActivityLabel(person.activity)}</span>
                </span>
              </div>
            ))}
          </div>
        </>
      )}
    </section>
  )
})
