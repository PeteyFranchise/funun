import { readFileSync } from 'fs'
import path from 'path'

const commentsRoute = readFileSync(
  path.join(process.cwd(), 'app/api/works/[workId]/versions/[versionId]/comments/route.ts'),
  'utf8'
)
const resolutionRoute = readFileSync(
  path.join(process.cwd(), 'app/api/works/[workId]/versions/[versionId]/comments/[commentId]/route.ts'),
  'utf8'
)
const carryRoute = readFileSync(
  path.join(process.cwd(), 'app/api/works/[workId]/versions/[versionId]/comments/carry-forward/route.ts'),
  'utf8'
)
const workPage = readFileSync(path.join(process.cwd(), 'components/catalogue/WorkPage.tsx'), 'utf8')
// 42-17 retires WorkPage.tsx's own VersionsList in favour of TakeBrowser
// (D-09 through D-12, D-16) as the Takes tab's content — TimedTrackPlayer
// now mounts there, not directly in WorkPage.tsx.
const takeBrowser = readFileSync(path.join(process.cwd(), 'components/catalogue/TakeBrowser.tsx'), 'utf8')

describe("Writer's Room timed track comments API and wiring", () => {
  it('checks contribution access and scopes reads and writes to one work version', () => {
    expect(commentsRoute).toContain("resolveWorkAccess(createWorkAccessDeps(supabase), workId, user.id, 'contribute')")
    expect(commentsRoute).toContain(".eq('version_id', versionId)")
    expect(commentsRoute).toContain('CommentBodySchema.safeParse')
    expect(commentsRoute).toContain("supabase.rpc('create_work_version_comment'")
  })

  it('limits mentions to room participants and creates an exact-time deep link', () => {
    expect(commentsRoute).toContain('resolveMentionedUserIds(parsed.data.body, participants)')
    expect(commentsRoute).toContain("type: 'writer_room_track_mention'")
    expect(commentsRoute).toContain('?version=${versionId}&comment=${inserted.id}&t=${inserted.timestamp_ms}')
    expect(commentsRoute).toContain('.filter(recipientId => recipientId !== user.id)')
  })

  it('keeps resolution and carry choices behind scoped RPCs', () => {
    expect(resolutionRoute).toContain(".eq('version_id', versionId)")
    expect(resolutionRoute).toContain("supabase.rpc('set_work_version_comment_resolution'")
    // .guid() is zod 3's .uuid() semantics; see the lyric-snapshots lock.
    expect(carryRoute).toContain('sourceCommentIds: z.array(z.string().guid()).max(100)')
    expect(carryRoute).toContain("supabase.rpc('review_work_version_comment_carry'")
  })

  it('broadcasts version ids only, never remote comment bodies', () => {
    expect(workPage).toContain("broadcast('track_comment_changed', { versionId })")
    expect(workPage).toContain("hint.kind === 'track_comment_changed'")
    expect(takeBrowser).toContain('<TimedTrackPlayer')
  })

  it('carries a span both ways through the validated RPC only', () => {
    expect(commentsRoute).toContain('end_timestamp_ms')
    expect(commentsRoute).toContain('needs_reposition')
    expect(commentsRoute).toContain('endTimestampMs')
    expect(commentsRoute).toContain('p_end_timestamp_ms')
    expect(commentsRoute).toContain("supabase.rpc('create_work_version_comment'")
    expect(commentsRoute).not.toMatch(/\.from\('work_version_comments'\)[\s\S]*?\.(insert|update)\(/)
  })

  // WR-03 from the Phase 39 code review. The client sends a span only when
  // there is no replyingToId and calls that a hard invariant, but nothing below
  // the client enforced it. Migration 225 makes it a CHECK so no write path can
  // bypass it; this refinement turns what would otherwise surface as a raw
  // constraint violation into an honest 400.
  it('rejects a reply that carries a span at the edge, not only in the database', () => {
    expect(commentsRoute).toContain('A reply cannot carry a span')
    expect(commentsRoute).toMatch(
      /data\.endTimestampMs == null \|\| data\.parentCommentId == null/
    )
  })
})
