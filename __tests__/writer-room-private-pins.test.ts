import { readFileSync } from 'fs'
import path from 'path'

// ─── Why this test exists ──────────────────────────────────────────────
// D-11 says a pin never speaks to the room: no realtime event, no
// notification, no visible tell of any kind when somebody drops one. That
// constraint has no UI signal to catch a regression against — a pin that
// silently gained a broadcast call would look, to a human reviewer glancing
// at the room, identical to one that stayed silent. The only durable proof
// is a test that fails the moment the code learns a new capability: an
// import, a call, a literal channel name, or a sixth registration on the
// presence channel that a pin event could ride.

const collectionRouteSource = readFileSync(
  path.join(process.cwd(), 'app/api/works/[workId]/versions/[versionId]/pins/route.ts'),
  'utf8'
)
const deleteRouteSource = readFileSync(
  path.join(
    process.cwd(),
    'app/api/works/[workId]/versions/[versionId]/pins/[pinId]/route.ts'
  ),
  'utf8'
)
const presenceSource = readFileSync(
  path.join(process.cwd(), 'components/catalogue/WriterRoomPresence.tsx'),
  'utf8'
)
const playerSource = readFileSync(
  path.join(process.cwd(), 'components/catalogue/TimedTrackPlayer.tsx'),
  'utf8'
)

const pinSources: Array<[string, string]> = [
  ['pins/route.ts', collectionRouteSource],
  ['pins/[pinId]/route.ts', deleteRouteSource],
]

// Forbidden tokens live here, once, rather than inline in an assertion --
// so a third pin file added later is a one-line addition to `pinSources`
// above, not a new copy of these patterns.
const FORBIDDEN_BROADCAST_CALL = /broadcast\s*\(/
const FORBIDDEN_CHANNEL_SEND_CALL = /channel\.send\s*\(/
const FORBIDDEN_PRESENCE_COMPONENT = 'WriterRoomPresence'
const FORBIDDEN_NOTIFICATION_CALL = 'createNotification'
const FORBIDDEN_ROOM_CHANNEL_LITERAL = 'writers-room:'
const FORBIDDEN_SERVICE_CLIENT = 'createServiceClient'
const FORBIDDEN_OWNER_WIDENER = 'is_work_owner'
const FORBIDDEN_TIER_WIDENER = 'work_member_tier'

describe('a pin never speaks to the room (D-11 doctrine gate)', () => {
  describe('Group one — silence', () => {
    it.each(pinSources)('%s carries no realtime call, presence import, or notification call', (_name, source) => {
      expect(source).not.toMatch(FORBIDDEN_BROADCAST_CALL)
      expect(source).not.toMatch(FORBIDDEN_CHANNEL_SEND_CALL)
      expect(source).not.toContain(FORBIDDEN_PRESENCE_COMPONENT)
      expect(source).not.toContain(FORBIDDEN_NOTIFICATION_CALL)
      expect(source).not.toContain(FORBIDDEN_ROOM_CHANNEL_LITERAL)
    })
  })

  describe('Group two — the presence channel is untouched', () => {
    // 42-13 ADDED a sixth registration (`message_posted`) and re-pinned this
    // count from 5 to 6. Both were reverted on 2026-12-07: the event had no
    // sender and no consumer, so the re-pin made this guard certify a
    // registration that did nothing. The lesson is in the assertion shape
    // below, not the number -- a COUNT can only prove the surface did not
    // grow silently; it can never prove an event is live. The allowed-event
    // list says which events may speak, which is the thing this guard is
    // actually responsible for.
    // 42-17 re-adds the sixth registration (`message_posted`), in the SAME
    // change that ships a real sender (WorkPage's postRoomMessage
    // broadcasting after a successful POST) and a real consumer
    // (WorkPage's handleLiveHint refreshing the stream) — never before,
    // per the lesson this guard's own header records.
    const ALLOWED_BROADCAST_EVENTS = [
      'lock_changed',
      'lyric_saved',
      'comment_changed',
      'suggestion_changed',
      'track_comment_changed',
      'message_posted',
    ]

    it('registers only the allowed broadcast events, none of them pin-shaped', () => {
      const eventNames = [
        ...presenceSource.matchAll(/channel\.on\('broadcast',\s*\{\s*event:\s*'([^']+)'/g),
      ].map(match => match[1])

      // Non-empty, so a regex that silently stops matching cannot pass.
      expect(eventNames.length).toBeGreaterThan(0)
      expect([...eventNames].sort()).toEqual([...ALLOWED_BROADCAST_EVENTS].sort())
      eventNames.forEach(eventName => {
        expect(eventName.toLowerCase()).not.toContain('pin')
      })
    })
  })

  describe('Group three — the access model', () => {
    it('the collection route gates on contribute-tier room access', () => {
      expect(collectionRouteSource).toContain('resolveWorkAccess')
      expect(collectionRouteSource).toContain("'contribute'")
    })

    it.each(pinSources)('%s never reaches for a service-role client or a membership-widened read', (_name, source) => {
      expect(source).not.toContain(FORBIDDEN_SERVICE_CLIENT)
      expect(source).not.toContain(FORBIDDEN_OWNER_WIDENER)
      expect(source).not.toContain(FORBIDDEN_TIER_WIDENER)
    })
  })

  // ─── Group four — the player ────────────────────────────────────────
  // The player opens no channel of its own; it reports comment activity
  // upward through onCommentChanged, and WorkPage's
  // announceTrackCommentChanged turns THAT into a room-wide broadcast (see
  // components/catalogue/WorkPage.tsx). So the only realistic way a pin
  // could reach the room is by riding that same callback — this group
  // pins the call-site count to the mutations that are legitimately
  // allowed to notify the room, so adding a pin handler to that list
  // breaks the suite.
  describe('Group four — the player reports nothing pin-shaped upward', () => {
    it('carries no realtime call, presence import, or notification call', () => {
      expect(playerSource).not.toMatch(FORBIDDEN_BROADCAST_CALL)
      expect(playerSource).not.toMatch(FORBIDDEN_CHANNEL_SEND_CALL)
      expect(playerSource).not.toContain(FORBIDDEN_PRESENCE_COMPONENT)
      expect(playerSource).not.toContain(FORBIDDEN_NOTIFICATION_CALL)
    })

    // Exactly three comment mutations are allowed to tell the room
    // something today: posting a comment, changing a thread's resolution,
    // and saving a carry-forward choice. A pin drop, a pin removal, and a
    // pin load must never be added to this list — and promotion needs no
    // entry of its own, because it already routes through the existing
    // post-a-comment call rather than adding a new one.
    const EXPECTED_ON_COMMENT_CHANGED_CALLS = 3

    it('calls onCommentChanged( exactly as many times as there are legitimate comment mutations', () => {
      const callSites = playerSource.match(/onCommentChanged\(/g) ?? []
      expect(callSites).toHaveLength(EXPECTED_ON_COMMENT_CHANGED_CALLS)
    })

    it('defines no pin-shaped event name', () => {
      expect(playerSource).not.toMatch(/pin[_-](changed|added)/i)
    })
  })
})
