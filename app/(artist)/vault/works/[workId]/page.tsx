import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { cookies } from 'next/headers'
import { createServerClient, createServiceClient } from '@/lib/supabase/server'
import { Topbar } from '@/components/layout/Topbar'
import { resolveWorkAccess, createWorkAccessDeps } from '@/lib/catalogue/access'
import { isSongPassportAvailableForWork, type SongPassportCohortClient } from '@/lib/song-passport/feature'
import { loadSongPassportView } from '@/lib/song-passport/repository'
import { loadWorkSplits } from '@/lib/catalogue/splits-io'
import * as CatalogueAudio from '@/lib/catalogue/audio'
import { deriveVersionNumerals, presentVersion } from '@/lib/catalogue/versions'
import { deriveBlockNumerals } from '@/lib/catalogue/blocks'
import { describeDiaryEvent, type DiaryEventContext, type DiaryEventRowLike } from '@/lib/catalogue/diary'
import * as CatalogueGuidingLine from '@/lib/catalogue/guiding-line'
import type { GuidingLineSnapshot } from '@/lib/catalogue/guiding-line'
import { buildSingerCandidates } from '@/lib/catalogue/singer-options'
import {
  safeAudioDownloadName,
  type ProducerFeedbackResponse,
  type ProducerFeedbackSnapshot,
} from '@/lib/catalogue/producer-handoff'
import { safeTakeDownloadName } from '@/lib/catalogue/take-workflow'
import { loadOpenLyricLiftView } from '@/lib/catalogue/lyric-lift-service'
import { parseWriterRoomLayout } from '@/lib/catalogue/writer-room-layout'
import { presentStudioNotes } from '@/lib/catalogue/studio-notes'
import { projectRoomStream, type RoomDiaryRowLike, type RoomMessageRowLike, type RoomTaskRowLike, type RoomStreamRow } from '@/lib/catalogue/room-stream'
import { parseSavedRoomTabOrder, reconcileRoomTabOrder, type RoomTabKey } from '@/lib/catalogue/room-tab-order'
import type { RoomTaskLike } from '@/lib/catalogue/room-todos'
import { loadCommentProfiles } from '@/lib/catalogue/comment-participants.server'
import { writersMissingFromSheet, identityKey, type PartyIdentity, type WorkMember as SplitsWorkMember } from '@/lib/catalogue/splits'
import { pickVisibleOriginIdeas, timeAgo } from '@/lib/catalogue/origin-row'
import { resolveIdeaAccess } from '@/lib/ideas/access'
import { WorkPage, type VersionCardData } from '@/components/catalogue/WorkPage'
import type { WorkRosterMember } from '@/components/catalogue/WorkRoster'
import type { LyricsPadBlock } from '@/components/catalogue/LyricsPad'
import type { LyricBlockAuthor, LyricBlockSinger } from '@/components/catalogue/LyricBlockCard'
import type { DiaryFeedEntry } from '@/components/catalogue/DiaryFeed'
import type { ReturnedMixReviewItem } from '@/components/catalogue/ReturnedMixReviewCard'
import type {
  ProducerHandoffTimelineItem,
  ProducerHandoffTimelineReturn,
} from '@/components/catalogue/ProducerHandoffTimeline'
import type { RoomPresencePerson } from '@/lib/catalogue/room-presence'
import type {
  Work,
  WorkMember as WorkMemberRow,
  WorkVersion,
  LyricBlock,
  AiEntry,
  WorkDiaryEvent,
  PerformerRef,
  LyricBlockComment,
  LyricCommentParticipant,
  StudioNoteThreadView,
  WorkNoteReaction,
  WorkStudioNote,
  WorkVersionComment,
} from '@/types/catalogue'

export const dynamic = 'force-dynamic'

// A generous but bounded first page — the diary's own volume view
// (pagination beyond this) is 37.2's job (see the threat model's
// T-37-77). This page renders one page of history, newest first.
const DIARY_PAGE_SIZE = 60

// ─── Guiding-line / hum-first state — cookies, not a migration ─────────
// The guiding-line resolver (lib/catalogue/guiding-line.ts) needs three
// durable facts this phase has nowhere else to put without a schema
// change: which
// steps this viewer has dismissed for this work, which contributors the
// splits nudge has already fired for, and whether the hum-first moment has
// already run for this song. 37.1 ships no dedicated column or table for
// any of the three — CONTEXT.md's own open item defers that to 37.2,
// alongside the destination doors, which will want their own per-work
// state too. Cookies are the simplest durable place that needs no
// migration: this Server Component only READS them (Server Components
// cannot set a cookie mid-render); components/catalogue/WorkPage.tsx (the
// client shell) is the one place that WRITES them, via document.cookie,
// after a dismiss / a hum-first completion, then calls router.refresh()
// so this page re-reads the update on the next render. Same shared-cookie
// SSR-reads/client-writes shape as lib/selects/viewer-cookie.ts.
function dismissedCookieName(workId: string) {
  return `catalogue_gl_dismissed_${workId}`
}
function firedCookieName(workId: string) {
  return `catalogue_gl_fired_${workId}`
}
function humFirstCookieName(workId: string) {
  return `catalogue_hum_first_${workId}`
}

function parseCookieList(raw: string | undefined): string[] {
  if (!raw) return []
  return raw
    .split(',')
    .map(v => {
      try {
        return decodeURIComponent(v)
      } catch {
        return ''
      }
    })
    .filter(Boolean)
}

function initialOf(name: string | null | undefined): string {
  const trimmed = (name ?? '').trim()
  return trimmed ? trimmed[0]!.toUpperCase() : '?'
}

export default async function WorkComposerPage({
  params,
  searchParams,
}: {
  params: Promise<{ workId: string }>
  searchParams: Promise<{ handoff?: string; studioNote?: string }>
}) {
  const { workId } = await params
  const { handoff: highlightedHandoffId, studioNote: highlightedStudioNoteId } = await searchParams

  const supabase = await createServerClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) redirect('/signin')

  // ─── Access FIRST, before anything else is loaded ────────────────────
  // A work the viewer is not on must be indistinguishable from a work
  // that does not exist — decideWorkAccess() (lib/catalogue/access.ts)
  // returns 404, never 403, for exactly that case, so the not-found path
  // is used here rather than an explanatory error page. 'contribute' is
  // the minimum tier this page requires: both tiers may view and add to
  // a work (migration 136's posture); only membership management
  // (WorkRoster's own internal gate) needs the administer tier.
  const access = await resolveWorkAccess(createWorkAccessDeps(supabase), workId, user.id, 'contribute')
  if (!access.granted) {
    if (access.status === 401) redirect('/signin')
    notFound()
  }

  // ─── One parallel pass — every entity this page needs ────────────────
  const [workRes, versionsRes, blocksRes, membersRes, aiEntriesRes, diaryRes, aiAccountCountRes, singerRosterRes, suggestionCountsRes, recordingSessionsRes, handoffsRes, returnsRes, returnReviewsRes, receiptsRes, handoffProgressRes, handoffNudgesRes, handoffActivityRes, roomLayoutRes, studioNotesRes, audioNotesRes, lyricNotesRes, noteReactionsRes, roomMessagesRes, roomTasksRes] =
    await Promise.all([
      supabase.from('works').select('*').eq('id', workId).maybeSingle(),
      supabase
        .from('work_versions')
        .select('*')
        .eq('work_id', workId)
        .order('created_at', { ascending: true }),
      supabase
        .from('lyric_blocks')
        .select('*')
        .eq('work_id', workId)
        .order('position', { ascending: true }),
      supabase
        .from('work_members')
        .select('*')
        .eq('work_id', workId)
        .order('created_at', { ascending: true }),
      supabase
        .from('ai_entries')
        .select('*')
        .eq('work_id', workId)
        .order('created_at', { ascending: true }),
      supabase
        .from('work_diary_events')
        .select('*')
        .eq('work_id', workId)
        .order('created_at', { ascending: false })
        .limit(DIARY_PAGE_SIZE),
      // Account-wide, not work-scoped: AiEntryFlow's conversational-vs-
      // two-door split (isFirstEverAiEntry()) is a per-ACCOUNT pacing
      // decision, not a per-song one — a veteran's second song still gets
      // the fast form on their very first entry there.
      supabase.from('ai_entries').select('id', { count: 'exact', head: true }).eq('created_by', user.id),
      // My Roster is broader than this room. A singer may be cast without
      // ever receiving room access or becoming a writer on this work.
      supabase
        .from('collaborators')
        .select('id, name, claimed_by')
        .eq('user_id', user.id)
        .is('archived_at', null)
        .order('name', { ascending: true }),
      supabase
        .from('work_lyric_block_suggestions')
        .select('block_id')
        .eq('work_id', workId)
        .eq('status', 'pending')
        .limit(1000),
      supabase
        .from('work_recording_sessions')
        .select('base_version_id, rendered_version_id, status')
        .eq('work_id', workId)
        .eq('created_by', user.id),
      supabase
        .from('work_recording_handoffs')
        .select('id, rough_version_id, recipient_user_id, created_by, vocal_path, vocal_size, note, round_label, bpm, musical_key, reference_url, feedback_snapshot, created_at')
        .eq('work_id', workId)
        .order('created_at', { ascending: false })
        .limit(25),
      supabase
        .from('work_recording_handoff_returns')
        .select('id, handoff_id, version_id, created_by, note, round_label, feedback_responses, created_at')
        .eq('work_id', workId)
        .order('created_at', { ascending: false })
        .limit(25),
      supabase
        .from('work_recording_handoff_return_reviews')
        .select('return_id, outcome, reviewed_at')
        .eq('work_id', workId)
        .limit(100),
      supabase
        .from('work_recording_handoff_receipts')
        .select('handoff_id, acknowledged_at')
        .eq('work_id', workId)
        .limit(100),
      supabase
        .from('work_recording_handoff_progress')
        .select('handoff_id, working_at')
        .eq('work_id', workId)
        .limit(100),
      supabase
        .from('work_recording_handoff_nudges')
        .select('handoff_id, created_at')
        .eq('work_id', workId)
        .order('created_at', { ascending: false })
        .limit(100),
      supabase
        .from('work_recording_handoff_activity')
        .select('handoff_id, actor_user_id, kind, version_id, last_at')
        .eq('work_id', workId)
        .order('last_at', { ascending: false })
        .limit(100),
      supabase
        .from('work_room_layouts')
        .select('layout')
        .eq('work_id', workId)
        .eq('user_id', user.id)
        .maybeSingle(),
      supabase
        .from('work_studio_notes')
        .select('id, work_id, parent_note_id, author_user_id, body, mentioned_user_ids, resolved_at, resolved_by_user_id, created_at')
        .eq('work_id', workId)
        .order('created_at', { ascending: true })
        .limit(500),
      supabase
        .from('work_version_comments')
        .select('id, work_id, version_id, parent_comment_id, author_user_id, body, timestamp_ms, mentioned_user_ids, resolved_at, resolved_by_user_id, carried_from_version_id, carried_from_comment_id, created_at')
        .eq('work_id', workId)
        .order('created_at', { ascending: true })
        .limit(500),
      supabase
        .from('work_lyric_block_comments')
        .select('id, work_id, block_id, parent_comment_id, author_user_id, body, mentioned_user_ids, resolved_at, resolved_by_user_id, created_at')
        .eq('work_id', workId)
        .order('created_at', { ascending: true })
        .limit(500),
      supabase
        .from('work_note_reactions')
        .select('id, work_id, source, note_id, user_id, reaction, created_at')
        .eq('work_id', workId)
        .order('created_at', { ascending: true })
        .limit(2000),
      // ─── The Room's stream — two more projections of this same pass ────
      // Both through the request-scoped client, so migration 258's
      // owner-or-member SELECT policy and migration 259's two-disjunct
      // policy (room tasks + the viewer's own personal ones) apply. No
      // belt-and-braces filter is added below for either read — the
      // privacy boundary is the database policy, and
      // lib/catalogue/room-stream.ts's projection is the second, tested
      // statement of the same promise (T-42-88).
      supabase
        .from('work_room_messages')
        .select('*')
        .eq('work_id', workId)
        .order('created_at', { ascending: false })
        .limit(DIARY_PAGE_SIZE),
      // Migration 259's policy already scopes this to the room's tasks
      // plus only the viewer's own personal ones — no filter here.
      supabase
        .from('work_room_tasks')
        .select('*')
        .eq('work_id', workId)
        .order('created_at', { ascending: false }),
    ])

  const workRow = workRes.data as Work | null
  if (!workRow) notFound() // defensive — access was already granted above
  // Re-bound to a non-null alias: TypeScript's control-flow narrowing does
  // not persist into the function declarations below that close over
  // `work` (a closure could in principle run after further reassignment),
  // even though this binding is a `const` that is never reassigned again.
  const work: Work = workRow

  const versions = (versionsRes.data ?? []) as WorkVersion[]
  const blocks = (blocksRes.data ?? []) as LyricBlock[]
  const members = (membersRes.data ?? []) as WorkMemberRow[]
  const aiEntries = (aiEntriesRes.data ?? []) as AiEntry[]
  const diaryRows = (diaryRes.data ?? []) as WorkDiaryEvent[]
  const roomLayout = parseWriterRoomLayout((roomLayoutRes.data as { layout?: unknown } | null)?.layout)
  const studioNoteRows = (studioNotesRes.data ?? []) as WorkStudioNote[]
  const roomMessageRows = (roomMessagesRes.data ?? []) as RoomMessageRowLike[]
  // `work_room_tasks`' own raw (snake_case) row shape — RoomTaskRowLike is
  // the loose projection input; `RoomTaskLike` (camelCase) below is what
  // RoomTodos/partitionRoomTodos need, built from the same rows.
  const roomTaskRows = (roomTasksRes.data ?? []) as (RoomTaskRowLike & {
    status: 'open' | 'completed'
    due_at: string | null
    rule_key: string | null
  })[]
  const audioNoteRows = (audioNotesRes.data ?? []) as WorkVersionComment[]
  const lyricNoteRows = (lyricNotesRes.data ?? []) as LyricBlockComment[]
  const noteReactionRows = (noteReactionsRes.data ?? []) as WorkNoteReaction[]
  const priorAiEntryCount = aiAccountCountRes.count ?? 0
  const singerRoster = (singerRosterRes.data ?? []) as {
    id: string
    name: string
    claimed_by: string | null
  }[]
  const suggestionCounts: Record<string, number> = {}
  for (const row of ((suggestionCountsRes.data ?? []) as { block_id: string }[])) {
    suggestionCounts[row.block_id] = (suggestionCounts[row.block_id] ?? 0) + 1
  }
  const recordingSessions = (recordingSessionsRes.data ?? []) as {
    base_version_id: string
    rendered_version_id: string | null
    status: 'draft' | 'saved'
  }[]
  const handoffs = (handoffsRes.data ?? []) as {
    id: string
    rough_version_id: string
    recipient_user_id: string | null
    created_by: string
    vocal_path: string
    vocal_size: number | null
    note: string | null
    round_label: string | null
    bpm: number | null
    musical_key: string | null
    reference_url: string | null
    feedback_snapshot: ProducerFeedbackSnapshot[]
    created_at: string
  }[]
  const returnedMixes = (returnsRes.data ?? []) as {
    id: string
    handoff_id: string
    version_id: string
    created_by: string | null
    note: string | null
    round_label: string | null
    feedback_responses: ProducerFeedbackResponse[]
    created_at: string
  }[]
  const returnReviews = (returnReviewsRes.data ?? []) as {
    return_id: string
    outcome: 'made_working' | 'kept_current'
    reviewed_at: string
  }[]
  const reviewedReturnIds = new Set(returnReviews.map(review => review.return_id))
  const receipts = (receiptsRes.data ?? []) as { handoff_id: string; acknowledged_at: string }[]
  const handoffProgress = (handoffProgressRes.data ?? []) as { handoff_id: string; working_at: string }[]
  const handoffNudges = (handoffNudgesRes.data ?? []) as { handoff_id: string; created_at: string }[]
  const handoffActivity = (handoffActivityRes.data ?? []) as {
    handoff_id: string
    actor_user_id: string
    kind: 'listened' | 'compared'
    version_id: string | null
    last_at: string
  }[]

  // ─── Display names — collaborator rows + the owner's own profile ─────
  const collaboratorIds = Array.from(
    new Set(members.map(m => m.collaborator_id).filter((id): id is string => Boolean(id)))
  )
  // Claimed collaborators (signed up → have a user_id) carry a profile
  // avatar; invited-but-unclaimed ones don't. The owner's avatar comes
  // from their own profile row (queried alongside their handle/name).
  const memberUserIds = Array.from(
    new Set(
      members
        .map(m => m.user_id)
        .filter((id): id is string => Boolean(id) && id !== work.user_id)
    )
  )
  const [{ data: collabRows }, { data: ownerProfile }, { data: memberAvatarRows }] = await Promise.all([
    collaboratorIds.length > 0
      ? supabase.from('collaborators').select('id, name').in('id', collaboratorIds)
      : Promise.resolve({ data: [] as { id: string; name: string }[] }),
    supabase.from('user_profiles').select('handle, artist_name, avatar_url').eq('id', work.user_id).maybeSingle(),
    memberUserIds.length > 0
      ? supabase.from('user_profiles').select('id, avatar_url').in('id', memberUserIds)
      : Promise.resolve({ data: [] as { id: string; avatar_url: string | null }[] }),
  ])
  const collabNameById = new Map((collabRows ?? []).map(c => [c.id, c.name]))
  const memberAvatarById = new Map(
    (memberAvatarRows ?? []).map(r => [r.id, r.avatar_url ?? null] as const)
  )
  const ownerHandle = ownerProfile?.handle || ownerProfile?.artist_name || 'artist'
  const ownerDisplayName = ownerProfile?.artist_name || ownerHandle

  function nameForMember(m: WorkMemberRow): string {
    if (!m.collaborator_id) return ownerDisplayName // the owner's own row
    return collabNameById.get(m.collaborator_id) ?? 'A collaborator'
  }

  // Avatar for a roster row: the owner's and a claimed collaborator's come
  // from their profiles; anyone still pending has none (initials monogram).
  function avatarFor(m: WorkMemberRow): string | null {
    if (!m.collaborator_id) return ownerProfile?.avatar_url ?? null
    if (m.user_id) return memberAvatarById.get(m.user_id) ?? null
    return null
  }

  // Every id describeDiaryEvent() or the pad's badges might need a
  // display name for — the owner's own user id, and every member's
  // collaborator id AND user id (once claimed, both point at the same
  // person, so both keys resolve to the same name).
  const namesById: Record<string, string> = { [work.user_id]: ownerDisplayName }
  for (const m of members) {
    const name = nameForMember(m)
    if (m.collaborator_id) namesById[m.collaborator_id] = name
    if (m.user_id) namesById[m.user_id] = name
  }

  // ─── The one service-role read besides URL signing (plan 05) ─────────
  // Precondition satisfied two statements above: access is already
  // resolved. This exists instead of a fourth RLS policy on the
  // recursion-sensitive split_sheets/split_sheet_parties pair — migration
  // 137's own header records why.
  const service = createServiceClient()
  const [{ data: promotedOriginIdeas }, { data: originLinks }, { data: tabOrderRow }] = await Promise.all([
    service.from('ideas').select('id, title, captured_at').eq('promoted_work_id', workId).order('captured_at', { ascending: true }).limit(5),
    service.from('idea_work_version_links').select('idea_id').eq('work_id', workId).limit(20),
    // The viewer's saved tab order (D-22). Same precondition as this
    // block's own header: access is already resolved. The column carries
    // no `authenticated` grant (migration 257), so it is read here,
    // through the service client, rather than through the session one.
    service.from('user_profiles').select('writer_room_tab_order').eq('id', user.id).maybeSingle(),
  ])
  const reconciledTabOrder: RoomTabKey[] = reconcileRoomTabOrder(
    parseSavedRoomTabOrder((tabOrderRow as { writer_room_tab_order?: unknown } | null)?.writer_room_tab_order)
  )
  const linkedIdeaIds = Array.from(new Set((originLinks ?? []).map(link => link.idea_id)))
  const { data: linkedOriginIdeas } = linkedIdeaIds.length > 0
    ? await service.from('ideas').select('id, title, captured_at').in('id', linkedIdeaIds)
    : { data: [] }
  const originIdeas = Array.from(new Map(
    [...(promotedOriginIdeas ?? []), ...(linkedOriginIdeas ?? [])].map(idea => [idea.id, idea])
  ).values()).sort((left, right) => left.captured_at.localeCompare(right.captured_at)).slice(0, 5)
  // ─── Provenance row access gate (owner decision, 2026-10-04) ──────────
  // The fetch above runs on `service` (service-role, bypasses migration
  // 169's `ideas_select` RLS) because it needs to find an idea by its
  // promoted_work_id/link regardless of who currently owns the WORK. But
  // showing an idea's title is a decision about the IDEA, not the work:
  // `resolveWorkAccess`'s 'contribute' tier (already checked above) says
  // nothing about whether this viewer may see any given idea's title. A
  // work collaborator added long after promotion, or a work owner who
  // received someone else's idea via promote_idea_to_work(p_target_work_id),
  // has no relationship to the idea at all. The owner decided (2026-10-04,
  // quick task 261004-pvr) to gate the row to idea access: only a viewer
  // who is the idea's owner or an idea_members row (resolveIdeaAccess(),
  // already RLS-respecting, already used by the promote route) sees it.
  // Resolved against the session client, not `service` — the point is to
  // reapply the RLS the fetch above bypassed.
  const originIdeaAccess = await Promise.all(
    originIdeas.map(idea => resolveIdeaAccess(supabase, idea.id, user.id))
  )
  const grantedOriginIdeaIds = new Set(
    originIdeas.filter((_, i) => originIdeaAccess[i]?.granted).map(idea => idea.id)
  )
  const visibleOriginIdeas = pickVisibleOriginIdeas(originIdeas, grantedOriginIdeaIds)
  const splitsSheet = await loadWorkSplits(service, workId)
  const lyricLift = await loadOpenLyricLiftView(service, workId)
  const songPassportAvailable = await isSongPassportAvailableForWork(service as unknown as SongPassportCohortClient, workId, user.id)
  const songPassport = songPassportAvailable
    ? await loadSongPassportView(service, {
        workId,
        viewerUserId: user.id,
        viewerTier: access.tier,
        viewerIsOwner: access.isOwner,
      })
    : undefined
  const sheetParties: PartyIdentity[] =
    splitsSheet?.parties.map(p => ({ collaboratorId: p.collaboratorId, userId: p.userId, name: p.name })) ?? []

  // ─── Signed playback URLs — ONE batch call, short TTL ─────────────────
  // A per-version signing loop would turn this page's render into N
  // storage calls; plan 06's batch URL signer (imported as a namespace so
  // its name appears exactly once in this file, at the call site below)
  // mints every URL this page and its diary need in a single request.
  const paths = [...versions.map(v => v.audio_path), ...handoffs.map(handoff => handoff.vocal_path)]
  const signedByPath = await CatalogueAudio.signVersionUrls(paths)
  const versionsById = new Map(versions.map(version => [version.id, version]))
  const handoffDownloads = new Map<string, { roughUrl: string | null; vocalUrl: string | null }>()
  function asDownload(url: string | null | undefined, fileName: string): string | null {
    if (!url) return null
    try {
      const download = new URL(url)
      download.searchParams.set('download', fileName)
      return download.toString()
    } catch {
      return null
    }
  }
  handoffs.forEach(handoff => {
    const rough = versionsById.get(handoff.rough_version_id)
    if (!rough) return
    handoffDownloads.set(handoff.id, {
      roughUrl: asDownload(signedByPath[rough.audio_path], safeAudioDownloadName(work.title, 'rough-mix')),
      vocalUrl: asDownload(signedByPath[handoff.vocal_path], safeAudioDownloadName(work.title, 'dry-vocal')),
    })
  })

  // ─── Derived presentation — server-side, so the numbers a component
  // renders are byte-identical to what an export would produce ─────────
  // Block numerals and repeat resolution are deliberately NOT re-derived
  // here: components/catalogue/LyricsPad.tsx (plan 08) already calls
  // deriveBlockNumerals()/resolveRepeat() itself over the raw blocks this
  // page hands it — duplicating that walk here would risk the two
  // derivations drifting apart. Version numerals, by contrast, ARE needed
  // here (the diary and the versions column both need them, and neither
  // owns its own copy of work_versions), so they are derived once, below.
  const versionsWithNumerals = deriveVersionNumerals(versions)
  const versionNumerals: Record<string, number> = {}
  for (const v of versionsWithNumerals) versionNumerals[v.id] = v.numeral

  function resolveAuthorDisplay(authorUserId: string | null): LyricBlockAuthor | null {
    if (!authorUserId) return null
    const isOwner = authorUserId === work.user_id
    return {
      initial: initialOf(isOwner ? ownerDisplayName : namesById[authorUserId]),
      name: isOwner ? null : namesById[authorUserId] ?? 'Collaborator',
      isOwner,
    }
  }

  function resolveSingerDisplays(performers: PerformerRef[]): LyricBlockSinger[] {
    return (performers ?? []).map((p, i) => {
      const uid = p.userId ?? null
      const isOwner = p.kind === 'self' || (uid !== null && uid === work.user_id)
      const resolvedName =
        p.kind === 'guest' ? p.name ?? 'Guest' : namesById[uid ?? p.collaboratorId ?? ''] ?? p.name ?? 'Collaborator'
      return {
        key: uid ?? p.collaboratorId ?? `${p.name ?? 'guest'}-${i}`,
        initial: initialOf(isOwner ? ownerDisplayName : resolvedName),
        name: isOwner ? null : resolvedName,
        isOwner,
      }
    })
  }

  // A linked repeat's own author affordance is suppressed entirely
  // (LyricBlockCard's own contract) — attribution stays with the source
  // block, so this page passes null rather than the repeating row's own
  // (empty) author_user_id.
  const lyricsPadBlocks: LyricsPadBlock[] = blocks.map(b => ({
    ...b,
    authorDisplay: b.repeat_of_block_id ? null : resolveAuthorDisplay(b.author_user_id),
    singerDisplays: resolveSingerDisplays(b.performers),
  }))

  // ─── The diary — describeDiaryEvent() does the describing; this page
  // only adds the two facts no diary row carries (a React key, and a
  // version's signed playback URL) ─────────────────────────────────────
  const diaryContext: DiaryEventContext = { names: namesById, versionNumerals }
  const diaryEntries: DiaryFeedEntry[] = diaryRows.map(row => {
    const typed = row as DiaryEventRowLike
    const view = describeDiaryEvent(typed, diaryContext)
    // Only a hand-authored note, and only the viewer's own, may be removed
    // — the delete route enforces the same two facts server-side.
    const canRemove = view.kind === 'note' && typed.actor_user_id === user.id
    if (view.kind === 'producer_handoff') {
      const payload = (row as { payload: { handoffId?: string; recipientUserId?: string; note?: string | null } }).payload
      const handoff = payload.handoffId ? handoffs.find(item => item.id === payload.handoffId) : undefined
      const downloads = payload.handoffId ? handoffDownloads.get(payload.handoffId) : undefined
      return {
        ...view,
        id: row.id,
        canRemove: false,
        handoff: handoff ? {
          recipientName: payload.recipientUserId ? namesById[payload.recipientUserId] ?? 'Room member' : 'Room member',
          note: handoff.note,
          roughUrl: downloads?.roughUrl ?? null,
          vocalUrl: downloads?.vocalUrl ?? null,
        } : undefined,
      }
    }
    if (view.kind === 'version') {
      const payload = (row as { payload: { versionId?: string } }).payload
      const version = payload.versionId ? versions.find(v => v.id === payload.versionId) : undefined
      return {
        ...view,
        id: row.id,
        canRemove,
        versionNumeral: version ? versionNumerals[version.id] ?? null : null,
        playbackUrl: version ? signedByPath[version.audio_path] ?? null : null,
        playbackDurationSeconds: version?.duration_seconds ?? null,
      }
    }
    return { ...view, id: row.id, canRemove }
  })

  // ─── The Room's stream (D-01) — one more projection of the same
  // diaryRows/messages/tasks this page already loaded above. Diary rows
  // are re-expressed as the stream module's own loose row shape, carrying
  // through the playbackUrl/playbackDurationSeconds this page already
  // computed per entry above (`diaryEntries[i]`) rather than re-deriving
  // them a second time. ────────────────────────────────────────────────
  const diaryRowsForStream: RoomDiaryRowLike[] = diaryRows.map((row, i) => {
    const entry = diaryEntries[i] as DiaryFeedEntry | undefined
    return {
      id: row.id,
      work_id: row.work_id,
      kind: row.kind,
      actor_user_id: row.actor_user_id,
      payload: row.payload,
      created_at: row.created_at,
      playbackUrl: entry?.playbackUrl ?? null,
      playbackDurationSeconds: entry?.playbackDurationSeconds ?? null,
    }
  })
  const streamRows: RoomStreamRow[] = projectRoomStream({
    diaryRows: diaryRowsForStream,
    messageRows: roomMessageRows,
    taskRows: roomTaskRows,
    context: diaryContext,
    viewerUserId: user.id,
  })

  // ─── Room tasks, camelCase, for RoomTodos/partitionRoomTodos — same raw
  // rows the stream above reads, mapped to the shape that module needs.
  // D-20: `ownerUserId` is coerced to '' for a room task (no owner), never
  // left undefined, matching `RoomTaskLike`'s required string field. ────
  const roomTasksForTodos: RoomTaskLike[] = roomTaskRows.map(task => ({
    id: task.id,
    scope: task.scope as 'room' | 'personal',
    ownerUserId: task.owner_user_id ?? '',
    status: task.status,
    title: task.title,
    dueAt: task.due_at,
    systemRuleKey: task.rule_key,
    createdAt: task.created_at,
  }))

  // ─── The versions column — newest first, matching sketch 001-C ───────
  const versionCards: VersionCardData[] = [...versionsWithNumerals].reverse().map(v => {
    const presentation = presentVersion(v)
    const isAiTagged = aiEntries.some(e => e.level === 'version' && e.version_id === v.id)
    const recordingSession = recordingSessions.find(session =>
      session.rendered_version_id === v.id || (session.status === 'draft' && session.base_version_id === v.id)
    )
    return {
      id: v.id,
      display: presentation.display,
      description: presentation.description,
      label: v.label,
      isAiTagged,
      playbackUrl: signedByPath[v.audio_path] ?? null,
      downloadUrl: asDownload(signedByPath[v.audio_path], safeTakeDownloadName({
        songTitle: work.title,
        versionDisplay: presentation.display,
        label: v.label,
        audioPath: v.audio_path,
      })),
      durationSeconds: v.duration_seconds,
      createdAt: v.created_at,
      source: v.source,
      archivedAt: v.archived_at ?? null,
      canManage: access.isOwner || v.user_id === user.id,
      recordingSessionStatus: recordingSession?.status ?? null,
      isWorking: work.working_version_id === v.id,
      isKeeper: Boolean(v.is_keeper),
      peaks: v.peaks ?? null,
    }
  })
  const versionCardsById = new Map(versionCards.map(version => [version.id, version]))
  const receiptByHandoff = new Map(receipts.map(receipt => [receipt.handoff_id, receipt.acknowledged_at]))
  const progressByHandoff = new Map(handoffProgress.map(progress => [progress.handoff_id, progress.working_at]))
  const latestNudgeByHandoff = new Map<string, string>()
  for (const nudge of handoffNudges) {
    if (!latestNudgeByHandoff.has(nudge.handoff_id)) latestNudgeByHandoff.set(nudge.handoff_id, nudge.created_at)
  }
  const reviewByReturn = new Map(returnReviews.map(review => [review.return_id, review]))
  const returnsByHandoff = new Map<string, typeof returnedMixes>()
  for (const returned of returnedMixes) {
    const current = returnsByHandoff.get(returned.handoff_id) ?? []
    current.push(returned)
    returnsByHandoff.set(returned.handoff_id, current)
  }
  const activityByHandoff = new Map<string, typeof handoffActivity>()
  for (const activity of handoffActivity) {
    const current = activityByHandoff.get(activity.handoff_id) ?? []
    current.push(activity)
    activityByHandoff.set(activity.handoff_id, current)
  }

  const producerHandoffItems: ProducerHandoffTimelineItem[] = handoffs.flatMap(handoff => {
    const roughVersion = versionsById.get(handoff.rough_version_id)
    const roughCard = versionCardsById.get(handoff.rough_version_id)
    if (!roughVersion || !roughCard) return []
    const timelineReturns: ProducerHandoffTimelineReturn[] = (returnsByHandoff.get(handoff.id) ?? []).flatMap(returned => {
      const returnVersion = versionsById.get(returned.version_id)
      const returnCard = versionCardsById.get(returned.version_id)
      if (!returnVersion || !returnCard) return []
      const review = reviewByReturn.get(returned.id)
      return [{
        returnId: returned.id,
        versionId: returned.version_id,
        versionDisplay: returnCard.display,
        label: returnCard.description,
        roundLabel: returned.round_label,
        note: returned.note,
        returnedAt: returned.created_at,
        playbackUrl: returnCard.playbackUrl,
        downloadUrl: returnCard.downloadUrl ?? null,
        audioExt: returnVersion.audio_ext,
        audioSize: returnVersion.audio_size,
        durationSeconds: returnVersion.duration_seconds,
        feedbackResponses: Array.isArray(returned.feedback_responses) ? returned.feedback_responses : [],
        review: review ? { outcome: review.outcome, reviewedAt: review.reviewed_at } : null,
      }]
    })
    const lastNudgeAt = latestNudgeByHandoff.get(handoff.id)
    const canNudge = timelineReturns.length === 0 && (
      !lastNudgeAt || Date.now() - new Date(lastNudgeAt).getTime() >= 24 * 60 * 60 * 1000
    )
    const activities = (activityByHandoff.get(handoff.id) ?? []).map(activity => ({
      actorName: namesById[activity.actor_user_id] ?? 'Room member',
      kind: activity.kind,
      versionDisplay: activity.version_id ? versionCardsById.get(activity.version_id)?.display ?? null : null,
      lastAt: activity.last_at,
    }))
    return [{
      id: handoff.id,
      workId: work.id,
      songTitle: work.title,
      senderId: handoff.created_by,
      senderName: namesById[handoff.created_by] ?? 'Room member',
      recipientId: handoff.recipient_user_id,
      recipientName: handoff.recipient_user_id ? namesById[handoff.recipient_user_id] ?? 'Room member' : 'Room member',
      viewerIsSender: handoff.created_by === user.id,
      viewerIsRecipient: handoff.recipient_user_id === user.id,
      sentAt: handoff.created_at,
      acknowledgedAt: receiptByHandoff.get(handoff.id) ?? null,
      workingAt: progressByHandoff.get(handoff.id) ?? null,
      canNudge,
      roundLabel: handoff.round_label,
      bpm: handoff.bpm,
      musicalKey: handoff.musical_key,
      referenceUrl: handoff.reference_url,
      direction: handoff.note,
      feedback: Array.isArray(handoff.feedback_snapshot) ? handoff.feedback_snapshot : [],
      rough: {
        versionId: roughVersion.id,
        versionDisplay: roughCard.display,
        label: roughCard.description,
        playbackUrl: roughCard.playbackUrl,
        downloadUrl: roughCard.downloadUrl ?? null,
        audioExt: roughVersion.audio_ext,
        audioSize: roughVersion.audio_size,
        durationSeconds: roughVersion.duration_seconds,
      },
      vocalDownloadUrl: handoffDownloads.get(handoff.id)?.vocalUrl ?? null,
      vocalSize: handoff.vocal_size,
      returns: timelineReturns,
      activities,
    }]
  })
  const returnedMixReviewItems: ReturnedMixReviewItem[] = returnedMixes.flatMap(returned => {
    if (reviewedReturnIds.has(returned.id)) return []
    const version = versionCardsById.get(returned.version_id)
    if (!version || version.archivedAt) return []
    return [{
      returnId: returned.id,
      versionId: returned.version_id,
      versionDisplay: version.display,
      versionLabel: version.description,
      producerName: returned.created_by ? namesById[returned.created_by] ?? 'Producer' : 'Producer',
      note: returned.note,
      returnedAt: returned.created_at,
      isWorking: Boolean(version.isWorking),
    }]
  })

  // ─── The guiding line's snapshot — assembled from data already fetched
  // above; the resolver itself performs no I/O of its own ──────────────
  const cookieStore = await cookies()
  const dismissedStepKeys = parseCookieList(cookieStore.get(dismissedCookieName(workId))?.value)
  const splitsNudgeFiredFor = parseCookieList(cookieStore.get(firedCookieName(workId))?.value)
  const humFirstFiredCookie = cookieStore.get(humFirstCookieName(workId))?.value === '1'

  function memberHasContributed(m: WorkMemberRow): boolean {
    // An unclaimed invitee (no user_id yet) cannot have authored anything
    // — every write in this codebase stamps the authenticated caller's own
    // id, and an invitee has none until they claim their roster row.
    if (!m.user_id) return false
    return blocks.some(b => b.author_user_id === m.user_id) || versions.some(v => v.user_id === m.user_id)
  }

  const partyMembers: SplitsWorkMember[] = members.map(m => ({
    collaboratorId: m.collaborator_id,
    userId: m.user_id,
    name: nameForMember(m),
    hasContributed: memberHasContributed(m),
  }))

  // loadWorkSplits() returns null for ANY status outside LIVING_DRAFT_STATUSES
  // ('pending_approval', 'approved', 'esign_pending', 'executed') as well as
  // for no sheet at all — it is deliberately a living-draft-only accessor
  // (see lib/catalogue/splits-io.ts's own doc comment), not a "this work has
  // no split sheet" signal. `sheetParties` above is already `[]` in every one
  // of those null cases, because the code has no authoritative party list to
  // read — NOT because the sheet is actually empty. Comparing contributors
  // against that invented empty list would report every contributing writer
  // as missing from a sheet that might be fully signed (the defect this
  // guards against — see 42-SPLIT-READ-FIX-SUMMARY.md). So `writersMissingFromSheet`
  // is only ever computed when `splitsSheet` is non-null; a null read passes
  // `[]` straight through, which both resolveSplitsStep() (lib/catalogue/
  // guiding-line.ts) and the fired-cadence write in WorkPage.tsx key off of —
  // an empty list here means the splits step can never be selected, so no
  // false nudge is shown and no cadence state is ever consumed for it.
  const authoritativeMissingWriters = splitsSheet ? writersMissingFromSheet(partyMembers, sheetParties) : []

  const guidingLineSnapshot: GuidingLineSnapshot = {
    versionCount: versions.length,
    blockCount: blocks.length,
    members: partyMembers,
    writersMissingFromSheet: authoritativeMissingWriters,
    unresolvedAiEntries: aiEntries.filter(e => e.mode === 'generate').length,
    dismissedStepKeys,
    splitsNudgeFiredFor,
    // 37.1 ships no per-artist reminder-setting surface — that pairs with
    // the destination doors in 37.2. Until it exists, the courtesy line
    // always shows (never silenced).
    splitReminderSetting: 'on',
    // Only the owner can put themselves on the sheet (the roster self-add is
    // owner-only), so only the owner gets the first-person "add yourself"
    // treatment; every other viewer sees the ordinary third-person nudge.
    viewerIdentityKey:
      user && user.id === work.user_id
        ? identityKey({ collaboratorId: null, userId: user.id, name: '' })
        : undefined,
  }

  const isEmpty = versions.length === 0 && blocks.length === 0
  // The empty state IS the guidance (sketch 005-C) — no guiding line is
  // resolved at all for a brand-new work, so the same "start with a hum"
  // sentence never appears twice on one screen.
  const guidingLineStep = isEmpty ? null : CatalogueGuidingLine.resolveGuidingLine(guidingLineSnapshot)

  // ─── The roster — membership vs. the living split sheet, two facts ───
  const rosterMembers: WorkRosterMember[] = members.map(m => {
    const isOwner = !m.collaborator_id
    // Match against the full sheet party (which carries the designation),
    // not the identity-only `sheetParties` used for the nudge math.
    const party = (splitsSheet?.parties ?? []).find(
      p =>
        (m.collaborator_id && p.collaboratorId === m.collaborator_id) ||
        (m.user_id && p.userId === m.user_id)
    )
    return {
      id: m.id,
      collaboratorId: m.collaborator_id,
      name: nameForMember(m),
      avatarUrl: avatarFor(m),
      tier: m.tier,
      isOwner,
      isPending: !isOwner && !m.user_id,
      isOnSheet: !!party,
      isWriterBadge: !!party,
      writerDesignation: party?.writerDesignation ?? null,
    }
  })

  const contributorNames = Array.from(
    new Set(members.filter(m => m.collaborator_id).map(nameForMember))
  )

  // Realtime payloads deliberately carry no identity details. This trusted,
  // access-checked server roster is the only source of names and avatars in
  // the live room panel. Pending invitees have no user session and therefore
  // cannot be present yet.
  const presenceByUserId = new Map<string, RoomPresencePerson>()
  for (const member of members) {
    if (!member.user_id) continue
    presenceByUserId.set(member.user_id, {
      userId: member.user_id,
      name: nameForMember(member),
      avatarUrl: avatarFor(member),
      isViewer: member.user_id === user.id,
    })
  }
  if (!presenceByUserId.has(work.user_id)) {
    presenceByUserId.set(work.user_id, {
      userId: work.user_id,
      name: ownerDisplayName,
      avatarUrl: ownerProfile?.avatar_url ?? null,
      isViewer: work.user_id === user.id,
    })
  }
  const presencePeople = Array.from(presenceByUserId.values())
  const presenceViewer = presenceByUserId.get(user.id) ?? {
    userId: user.id,
    name: namesById[user.id] ?? 'Collaborator',
    avatarUrl: memberAvatarById.get(user.id) ?? null,
    isViewer: true,
  }

  // Studio Notes is a read-time facade over the whole-song, timestamped
  // audio, and lyric-section stores. Load every identity referenced by those
  // rows once here so the client never guesses names from ids.
  const participantUserIds = Array.from(new Set([
    work.user_id,
    ...members.flatMap(member => member.user_id ? [member.user_id] : []),
  ]))
  const noteIdentityIds = Array.from(new Set([
    ...participantUserIds,
    ...studioNoteRows.flatMap(note => [
      note.author_user_id,
      note.resolved_by_user_id,
      ...note.mentioned_user_ids,
    ]),
    ...audioNoteRows.flatMap(note => [
      note.author_user_id,
      note.resolved_by_user_id,
      ...note.mentioned_user_ids,
    ]),
    ...lyricNoteRows.flatMap(note => [
      note.author_user_id,
      note.resolved_by_user_id,
      ...note.mentioned_user_ids,
    ]),
    ...noteReactionRows.map(reaction => reaction.user_id),
  ].filter((id): id is string => Boolean(id))))
  const noteProfiles = await loadCommentProfiles(noteIdentityIds)
  const studioNoteParticipants = participantUserIds
    .map(id => noteProfiles.get(id))
    .filter((person): person is LyricCommentParticipant => Boolean(person))
    .sort((left, right) => left.name.localeCompare(right.name))
  const studioNotes: StudioNoteThreadView[] = presentStudioNotes({
    songNotes: studioNoteRows,
    audioNotes: audioNoteRows,
    lyricNotes: lyricNoteRows,
    profiles: noteProfiles,
    versionLabels: new Map(versionCards.map(version => [version.id, `${version.display} ${version.description}`.trim()])),
    blockLabels: new Map(deriveBlockNumerals(blocks).map(block => [block.id, block.label])),
    viewerUserId: user.id,
    viewerIsOwner: access.isOwner,
    viewerCanAdminister: access.tier === 'administer',
    reactions: noteReactionRows,
  })
  const singerCandidates = buildSingerCandidates({
    viewer: { userId: user.id, name: presenceViewer.name },
    room: members.map(member => ({
      userId: member.user_id,
      collaboratorId: member.collaborator_id,
      name: nameForMember(member),
    })),
    roster: singerRoster.map(person => ({
      userId: person.claimed_by,
      collaboratorId: person.id,
      name: person.name,
    })),
  })

  function labelForPerformerRef(ref: PerformerRef | null): string | null {
    if (!ref) return null
    if (ref.kind === 'self') return ownerHandle
    if (ref.kind === 'guest') return ref.name ?? null
    const collabName = ref.collaboratorId ? collabNameById.get(ref.collaboratorId) : null
    return collabName ?? ref.name ?? null
  }

  // loadWorkSplits() only ever returns a LIVING-DRAFT sheet (status in
  // 'draft'/'countered') — the one accessor this plan is told to use. A
  // sheet this work's owner has since sent for approval, approved,
  // e-signed, or executed through the separate, pre-existing split-sheet
  // flow elsewhere in the app reads here as a null `splitsSheet`, not its
  // real lifecycle status. "No open draft" is the one word true for every
  // one of those cases AND for a work with no sheet at all — it does not
  // claim "none" (which a SIGNED sheet is not) or pretend to summarise the
  // full lifecycle (the Sound Vault list card already does that correctly,
  // off a separate read). That is a known, reviewed limitation of reusing
  // the single 37.1 living-draft accessor rather than adding a second
  // read, not an oversight — see this plan's own SUMMARY and the
  // 42-SPLIT-READ-FIX-SUMMARY.md closeout note.
  const splitsStatus = splitsSheet?.status ?? 'No open draft'

  return (
    <>
      <Topbar title={work.title} subtitle="Unreleased work — The Writer's Room">
        <Link href="/vault" className="text-sm text-white/60 transition hover:text-white">
          ← Sound Vault
        </Link>
      </Topbar>
      <div className="fnart-canon mx-auto max-w-5xl px-6 py-8 sm:px-9">
        {visibleOriginIdeas.length > 0 && (
          <div className="mb-5 flex flex-wrap items-center gap-[9px] rounded-[10px] border border-theme-border bg-theme-ink/[.03] px-[13px] py-[9px]">
            <span className="text-[9px] font-bold uppercase tracking-[0.08em] text-theme-ink-3">From an idea</span>
            <span className="text-[12px] font-semibold text-white">
              {visibleOriginIdeas.map(idea => idea.title).join(' · ')}
            </span>
            <span className="text-[11px] text-theme-ink-3">{timeAgo(visibleOriginIdeas[0]!.captured_at)}</span>
            <Link
              href={`/ideas?idea=${visibleOriginIdeas[0]?.id}`}
              className="ml-auto text-[11px] font-semibold text-theme-doing hover:text-white"
            >
              View original →
            </Link>
          </div>
        )}
        <WorkPage
          workId={work.id}
          songTitle={work.title}
          isEmpty={isEmpty}
          header={{
            title: work.title,
            ownerHandle,
            contributorNames,
            splitsStatus,
            vocalState: work.vocal_state,
            primaryPerformerLabel: labelForPerformerRef(work.primary_performer),
            canEdit: true, // both tiers may edit content — administer is membership-only (136's posture)
          }}
          roster={{
            members: rosterMembers,
            // `access` is narrowed to the granted branch here — every
            // `!access.granted` path above ends in `redirect()`/`notFound()`,
            // both typed `never`.
            viewerTier: access.tier,
            viewerIsOwner: access.isOwner,
          }}
          singerCandidates={singerCandidates}
          presence={{ viewer: presenceViewer, people: presencePeople }}
          studioNotes={studioNotes}
          studioNoteParticipants={studioNoteParticipants}
          guidingLineStep={guidingLineStep}
          diaryEntries={diaryEntries}
          versions={versionCards}
          returnedMixReviews={returnedMixReviewItems}
          producerHandoffs={producerHandoffItems}
          highlightedHandoffId={highlightedHandoffId ?? null}
          highlightedStudioNoteId={highlightedStudioNoteId ?? null}
          lyricsBlocks={lyricsPadBlocks}
          suggestionCounts={suggestionCounts}
          vocalState={work.vocal_state}
          priorAiEntryCount={priorAiEntryCount}
          hasHumFirstFired={humFirstFiredCookie || aiEntries.length > 0}
          songPassport={songPassport}
          lyricLift={lyricLift}
          roomLayout={roomLayout}
          streamRows={streamRows}
          roomTasks={roomTasksForTodos}
          tabOrder={reconciledTabOrder}
        />
      </div>
    </>
  )
}
