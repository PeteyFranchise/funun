'use client'

import { useRef, useState, type FormEvent } from 'react'
import { CollaboratorPicker } from '@/components/collaborators/CollaboratorPicker'
import type { CollaboratorProfile } from '@/lib/collaborators'
import {
  canManageMembership,
  WORK_TIER_LABELS,
  WORK_TIER_VALUES,
  type WorkTier,
} from '@/lib/catalogue/membership'
import { LearnWhy } from '@/components/ui/LearnWhy'
import {
  PRIMARY_WRITER_DESIGNATIONS,
  WRITER_DESIGNATIONS,
  WRITER_DESIGNATION_LABELS,
  WRITER_DESIGNATION_PLAIN,
  type WriterDesignation,
} from '@/lib/catalogue/designation'

// ─── WorkRoster — who is on the song, and who is on the sheet ──────────
// (S-02, doctrine — plan 11.)
//
// PITFALL 3 (doctrine, verbatim): being ON THE WORK and being ON THE
// SPLITS are different facts. Membership grants access; the sheet grants
// ownership. This component is the interface expression of that line —
// it renders membership and the split sheet as two clearly separate
// groupings with a plain-words sentence naming the difference, because
// collapsing them into one list would reintroduce exactly the confusion
// the separation exists to prevent. Nothing in this file renders a
// percentage input or a percentage suggestion, anywhere (CAT-Q1a).
//
// This is a persistent panel with its own network calls (matching
// WorkHeader.tsx's shape, not ComposerCard.tsx's pure-callback one): it
// POSTs to plan 05's `/api/works/[workId]/members` to add someone, and to
// this plan's own `/api/works/[workId]/members/[memberId]/promote` (a
// small addition alongside plan 05's route — see that file's header
// comment) to promote an EXISTING member to writer.
//
// ─── d9 role mapping (42-22) ─────────────────────────────────────────
// Reuses the role table from TimedTrackPlayer.tsx's header (42-21) rather
// than re-deriving it. In this file: member names, the writer-badge (✍)
// and the split-sheet writer chips take the people accent (d9ac2) — all
// three identify a person or their authored standing. The "Pending —
// hasn't signed up yet" flag takes the attention amber, SOLID (not
// dashed) per the owner's 2026-12-06 rule — it is a condition the roster
// found about that person's account, not a mode anyone switched on.
// Section toggles (Who's on this song / Split sheet / Add a collaborator),
// the "Mark as writer" and "+ Add yourself as a writer" actions, and every
// other button/label get no accent — plain d9ink/d9mu — since they are
// neither playback, nor another person's authored content, nor a modal
// state. The three former-gradient primary actions (role-pick chip, Copy
// invite link, the add-collaborator submit) become ink inversion.
//
// STATE WALK (T-42-111) — every state this component renders, and what
// still distinguishes it after the re-skin:
//   owner vs. member            — distinguished by BEHAVIOUR only, both
//                                  before and after this pass: the owner's
//                                  row never shows "Mark as writer" (that
//                                  promotes a collaborator), and only the
//                                  owner sees the self-add control in the
//                                  split-sheet section. No colour ever
//                                  carried this distinction, so giving every
//                                  member name the same people accent does
//                                  not erase a distinction the UI used to
//                                  draw — there wasn't one to erase.
//   on the sheet vs. not         — the writer-badge (✍) and the split-sheet
//                                  chip render ONLY for writersOnSheet;
//                                  everyone else simply lacks them. Unchanged
//                                  by the re-skin; still structural, not a
//                                  colour swap on the same element.
//   present vs. pending          — the ONLY state that was colour-coded
//                                  before (money/money2) and still is after
//                                  (amber-400, solid): a pending invitee's
//                                  badge stays visually distinct from a
//                                  present member's plain name, and stays
//                                  distinct from both d9 accents.
//   performer badge (🎤)         — same as writer-badge: presence/absence,
//                                  not colour, carries the fact.
// None of these four facts render in the same colour as a different fact
// after this pass, so the access/ownership line this component draws is
// unchanged.

export type WorkRosterMember = {
  /** work_members.id */
  id: string
  /** Global My Roster identity; null only for the work owner. */
  collaboratorId?: string | null
  name: string
  /** Profile avatar URL when this person is a User Account with one set, else null (initials fallback). Display only. */
  avatarUrl?: string | null
  tier: WorkTier
  isOwner: boolean
  /** True when work_members.user_id is still null — invited, not yet signed up. */
  isPending: boolean
  /** True when this person is currently a party on the work's living-draft split sheet. */
  isOnSheet: boolean
  /** The writer's DDEX/PRO designation when on the sheet (lib/catalogue/designation.ts), else null/undefined. Display only. */
  writerDesignation?: WriterDesignation | null
  /**
   * ✍ badge — matches the pad's own badge vocabulary (PERFORMER RULE:
   * "whoever typed; moves splits"). Supplied by the caller, since only
   * the pad's per-block author data can compute it; this component
   * renders whatever it is given and infers nothing of its own.
   */
  isWriterBadge?: boolean
  /**
   * 🎤 badge — matches the pad's declared-performer vocabulary. Supplied
   * by the caller once per-version/per-block performer credits are
   * wired up (a later plan); defaults to false so this component works
   * correctly before that wiring exists.
   */
  isSingerBadge?: boolean
}

export type WorkRosterProps = {
  workId: string
  members: WorkRosterMember[]
  /** The viewer's own tier, or null when they hold no work_members row (the owner may not). */
  viewerTier: WorkTier | null
  viewerIsOwner: boolean
  onMemberAdded?: (member: WorkRosterMember) => void
  onWriterPromoted?: (memberId: string) => void
}

type AddMemberResponse = {
  data?: {
    member: { id: string; tier: WorkTier; user_id: string | null; collaborator_id: string | null }
    collaborator: { id: string; name: string; email: string | null }
    admission: 'direct' | 'invite-required'
    inviteLink: string | null
    inviteError: string | null
    splits: { changed: boolean } | null
  }
  error?: string
}

type PromoteResponse = { data?: { changed: boolean }; error?: string }

type AddFormState = 'form' | 'sending' | 'done' | 'error'

const INPUT_CLASS =
  'w-full rounded-lg border border-d9hair bg-d9sf px-3 py-2 text-[13.5px] text-d9ink placeholder:text-d9mu/60 transition focus:border-d9ink focus:outline-none'

// ─── Designation picker — captured at the moment a writer is added ──────
// The DDEX/PRO role (Composer / Lyricist / both, plus the rarer arranger /
// adapter / translator behind "More roles"). Plain-language up front ("what
// did you write"), the formal designation is what's stored + mapped. A
// "Skip" promotes with no role — an honest "not stated", never a fabricated
// Composer — since the owner may not know a collaborator's exact role yet.
const SECONDARY_DESIGNATIONS = WRITER_DESIGNATIONS.filter(
  d => !PRIMARY_WRITER_DESIGNATIONS.includes(d)
)

function DesignationPicker({
  onPick,
  onCancel,
  busy,
}: {
  onPick: (designation: WriterDesignation | null) => void
  onCancel: () => void
  busy: boolean
}) {
  const [showMore, setShowMore] = useState(false)
  const chip =
    'rounded-lg bg-d9ink px-3 py-1.5 text-[11.5px] font-semibold text-d9bg hover:opacity-90 disabled:opacity-40'
  return (
    <div className="mt-2 rounded-[9px] border border-d9hair bg-d9sf px-3 py-2.5">
      <p className="text-[11.5px] font-semibold text-d9ink">What did you write?</p>
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        {PRIMARY_WRITER_DESIGNATIONS.map(d => (
          <button key={d} type="button" disabled={busy} onClick={() => onPick(d)} className={chip}>
            {WRITER_DESIGNATION_PLAIN[d]}
          </button>
        ))}
        {showMore ? (
          SECONDARY_DESIGNATIONS.map(d => (
            <button key={d} type="button" disabled={busy} onClick={() => onPick(d)} className={chip}>
              {WRITER_DESIGNATION_LABELS[d]}
            </button>
          ))
        ) : (
          <button type="button" onClick={() => setShowMore(true)} className="text-[11px] text-d9mu hover:text-d9ink">
            More roles…
          </button>
        )}
      </div>
      <div className="mt-2 flex items-center gap-3">
        <button
          type="button"
          disabled={busy}
          onClick={() => onPick(null)}
          className="text-[11px] text-d9mu hover:text-d9ink disabled:opacity-40"
        >
          Skip — not sure yet
        </button>
        <button type="button" onClick={onCancel} className="text-[11px] text-d9mu hover:text-d9ink">
          Cancel
        </button>
      </div>
    </div>
  )
}

// Two-letter monogram fallback when a member has no avatar (invited
// collaborators who haven't signed up have no profile photo yet).
function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  return parts.slice(0, 2).map(w => w[0]?.toUpperCase() ?? '').join('') || '?'
}

export function WorkRoster({
  workId,
  members,
  viewerTier,
  viewerIsOwner,
  onMemberAdded,
  onWriterPromoted,
}: WorkRosterProps) {
  // canManageMembership() (lib/catalogue/membership.ts, plan 04) is the
  // one predicate — never reimplemented here. The gate below is
  // presentation only: plan 05's route (and this plan's own promote
  // route) independently require the administer tier server-side, so
  // hiding a control here is never the actual protection.
  const canManage = canManageMembership(viewerTier ?? 'contribute', viewerIsOwner)

  const [list, setList] = useState<WorkRosterMember[]>(members)
  const [addState, setAddState] = useState<AddFormState>('form')
  const [firstName, setFirstName] = useState('')
  const [email, setEmail] = useState('')
  const [tier, setTier] = useState<WorkTier>('contribute')
  const [selectedCollaborator, setSelectedCollaborator] = useState<CollaboratorProfile | null>(null)
  const [addError, setAddError] = useState<string | null>(null)
  const [inviteLink, setInviteLink] = useState('')
  const [admission, setAdmission] = useState<'direct' | 'invite-required' | null>(null)
  const [inviteError, setInviteError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [promotingId, setPromotingId] = useState<string | null>(null)
  const [promotionMessage, setPromotionMessage] = useState<string | null>(null)
  // The member currently choosing their DDEX/PRO designation before the
  // promotion completes (member id, or null when no picker is open).
  const [choosingWriterFor, setChoosingWriterFor] = useState<string | null>(null)
  const [openSection, setOpenSection] = useState<'members' | 'splits' | 'add' | null>(null)

  const linkInputRef = useRef<HTMLInputElement | null>(null)

  const writersOnSheet = list.filter(m => m.isOnSheet)
  // The owner's own row — the one member who has no per-row "Mark as writer"
  // button (that control is for promoting collaborators). When the owner
  // isn't yet on the sheet, the split-sheet section offers them a self-add.
  const ownerMember = list.find(m => m.isOwner)

  function toggleSection(section: 'members' | 'splits' | 'add') {
    setOpenSection(current => (current === section ? null : section))
  }

  function resetAddForm() {
    setAddState('form')
    setFirstName('')
    setEmail('')
    setTier('contribute')
    setSelectedCollaborator(null)
    setAddError(null)
    setInviteLink('')
    setAdmission(null)
    setInviteError(null)
    setCopied(false)
  }

  async function handleAddSubmit(e: FormEvent) {
    e.preventDefault()
    if (addState === 'sending') return
    setAddState('sending')
    setAddError(null)
    try {
      const res = await fetch(`/api/works/${workId}/members`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        // is_writer is ALWAYS false here — the add form never carries a
        // writer checkbox. Marking someone a writer is a separate,
        // explicit action on an existing member (below), never a field
        // bundled into adding them. Adding a member and granting a share
        // are different decisions made at different moments; a combined
        // form makes the second one accidental.
        body: JSON.stringify({
          ...(selectedCollaborator
            ? { collaborator_id: selectedCollaborator.id }
            : { first_name: firstName.trim(), email: email.trim() }),
          tier,
          is_writer: false,
        }),
      })
      const json = (await res.json().catch(() => ({}))) as AddMemberResponse

      if (!res.ok || !json.data) {
        setAddError(json.error ?? 'Could not add collaborator')
        setAddState('error')
        return
      }

      const {
        member,
        collaborator,
        admission: admissionKind,
        inviteLink: link,
        inviteError: deliveryError,
      } = json.data
      const added: WorkRosterMember = {
        id: member.id,
        collaboratorId: member.collaborator_id,
        name: collaborator.name,
        tier: member.tier,
        isOwner: false,
        isPending: !member.user_id,
        isOnSheet: false,
        isWriterBadge: false,
        isSingerBadge: false,
      }
      setList(prev => [...prev, added])
      onMemberAdded?.(added)
      setInviteLink(link ?? '')
      setAdmission(admissionKind)
      setInviteError(deliveryError)
      setAddState('done')
    } catch {
      setAddError('Network error — try again')
      setAddState('error')
    }
  }

  async function handleCopyLink() {
    if (!navigator.clipboard) return
    try {
      await navigator.clipboard.writeText(inviteLink)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // Selection fallback — the input is readOnly and select-on-click below.
    }
  }

  async function handlePromote(member: WorkRosterMember, designation: WriterDesignation | null) {
    if (!canManage || member.isOnSheet || promotingId) return
    // Captured before the optimistic update: a first writer is a sole
    // writer (no split to draft), a later one triggers the equal redraft.
    const priorWriterCount = list.filter(m => m.isOnSheet).length
    setPromotingId(member.id)
    setPromotionMessage(null)
    try {
      const res = await fetch(`/api/works/${workId}/members/${member.id}/promote`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ designation }),
      })
      const json = (await res.json().catch(() => ({}))) as PromoteResponse
      if (res.ok) {
        setChoosingWriterFor(null)
        setList(prev =>
          prev.map(m =>
            m.id === member.id ? { ...m, isOnSheet: true, isWriterBadge: true, writerDesignation: designation } : m
          )
        )
        // CAT-Q1a, in words, never a number: equal is the default, and
        // writers move it from there themselves if they choose. This
        // component never states, computes, or displays what the new
        // share actually is. The sole-writer case is stated honestly — there
        // is no split to "redraft to equal" when there is only one writer.
        setPromotionMessage(
          priorWriterCount === 0
            ? `${member.name} is now the only writer on the sheet.`
            : `${member.name} was added to the split sheet — redrafted to equal shares.`
        )
        onWriterPromoted?.(member.id)
      } else {
        setPromotionMessage(json.error ?? 'Could not promote — try again')
      }
    } catch {
      setPromotionMessage('Network error — try again')
    } finally {
      setPromotingId(null)
    }
  }

  return (
    <div className="rounded-[12px] border border-d9hair bg-d9sf px-4 py-3">
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="People and ownership">
        <button
          type="button"
          aria-expanded={openSection === 'members'}
          aria-controls="work-roster-members"
          onClick={() => toggleSection('members')}
          className={`rounded-[9px] border px-3 py-2 text-[11.5px] font-semibold transition-colors ${
            openSection === 'members'
              ? 'border-d9ink bg-d9ink/10 text-d9ink'
              : 'border-d9hair bg-d9ink/[.04] text-d9mu hover:text-d9ink'
          }`}
        >
          Who&apos;s on this song · {list.length} {openSection === 'members' ? '⌃' : '⌄'}
        </button>
        <button
          type="button"
          aria-expanded={openSection === 'splits'}
          aria-controls="work-roster-splits"
          onClick={() => toggleSection('splits')}
          className={`rounded-[9px] border px-3 py-2 text-[11.5px] font-semibold transition-colors ${
            openSection === 'splits'
              ? 'border-d9ink bg-d9ink/10 text-d9ink'
              : 'border-d9hair bg-d9ink/[.04] text-d9mu hover:text-d9ink'
          }`}
        >
          Split sheet · {writersOnSheet.length === 0 ? 'Draft' : `${writersOnSheet.length} ${writersOnSheet.length === 1 ? 'writer' : 'writers'}`} {openSection === 'splits' ? '⌃' : '⌄'}
        </button>
        {canManage && (
          <button
            type="button"
            aria-expanded={openSection === 'add'}
            aria-controls="work-roster-add"
            onClick={() => toggleSection('add')}
            className={`rounded-[9px] border px-3 py-2 text-[11.5px] font-semibold transition-colors ${
              openSection === 'add'
                ? 'border-d9ink bg-d9ink/10 text-d9ink'
                : 'border-d9hair bg-d9ink/[.04] text-d9mu hover:text-d9ink'
            }`}
          >
            Add a collaborator {openSection === 'add' ? '−' : '＋'}
          </button>
        )}
        <span className="ml-auto text-[10px] text-d9mu">Room access and song ownership stay separate.</span>
      </div>

      {/* ─── Grouping 1: membership — tier + status per person. ────────── */}
      <section id="work-roster-members" hidden={openSection !== 'members'} className="mt-3 border-t border-d9hair pt-3">
        <ul className="flex flex-col gap-2">
          {list.map(member => (
            <li
              key={member.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-[9px] border border-d9hair bg-d9sf px-3 py-2 transition-colors hover:bg-d9ink/[.06]"
            >
            <div className="flex min-w-0 items-center gap-2">
              <span
                className={`grid h-[34px] w-[34px] flex-none place-items-center overflow-hidden rounded-full bg-d9ink/10 bg-cover bg-center text-[11px] font-bold text-d9ac2${member.isPending ? ' opacity-55 grayscale' : ''}`}
                style={member.avatarUrl ? { backgroundImage: `url('${member.avatarUrl}')` } : undefined}
                aria-hidden="true"
              >
                {!member.avatarUrl && initialsOf(member.name)}
              </span>
              <div className="flex min-w-0 items-center">
                <span className="truncate text-[13px] font-semibold text-d9ac2">{member.name}</span>
              </div>
            </div>
            <div className="ml-auto flex flex-none items-center gap-[6px]">
              {/* ✍ / 🎤 — same badge vocabulary as the pad, so one person
                  reads the same in both places. Right-aligned so the plate
                  reads name-left / credit-right. */}
              {member.isWriterBadge && (
                <span aria-label="Writer" title="Writer">
                  ✍
                </span>
              )}
              {member.isSingerBadge && (
                <span aria-label="Performer" title="Performer">
                  🎤
                </span>
              )}
              {member.isPending && (
                // A pending invitee has no user id yet. Migration 136's
                // claim bridge backfills work_members.user_id the moment
                // they sign up — this state resolves itself with no
                // manual reconciliation, so it is shown plainly rather
                // than as an error or a stuck-looking spinner. SOLID amber:
                // a condition this roster found about the account, not a
                // mode anyone toggled (owner, 2026-12-06).
                <span className="rounded-full border border-amber-400/30 bg-amber-400/10 px-2 py-0.5 text-[10px] font-bold text-amber-400">
                  Pending — hasn&apos;t signed up yet
                </span>
              )}
            </div>

            {canManage && !member.isOwner && !member.isOnSheet && choosingWriterFor !== member.id && (
              <button
                type="button"
                onClick={() => setChoosingWriterFor(member.id)}
                disabled={promotingId === member.id}
                className="rounded-lg border border-d9hair bg-d9ink/[.06] px-3 py-1.5 text-[11.5px] font-semibold text-d9mu hover:text-d9ink disabled:opacity-40"
              >
                {promotingId === member.id ? 'Promoting…' : 'Mark as writer'}
              </button>
            )}

            {choosingWriterFor === member.id && (
              <div className="w-full">
                <DesignationPicker
                  onPick={d => handlePromote(member, d)}
                  onCancel={() => setChoosingWriterFor(null)}
                  busy={promotingId === member.id}
                />
              </div>
            )}
            </li>
          ))}
        </ul>

        {promotionMessage && <p className="mt-2 text-[11.5px] text-emerald-300">{promotionMessage}</p>}
      </section>

      {/* ─── Grouping 2: the living split sheet — a separate fact. ─────── */}
      <section id="work-roster-splits" hidden={openSection !== 'splits'} className="mt-3 border-t border-d9hair pt-3">
        <b className="text-[12px] text-d9ink">On the split sheet</b>
        <p className="mt-1 text-[11px] text-d9mu">
          Being on the work means you can add to it. Being on the sheet means you own part of
          it — the two are different facts, on purpose.
        </p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {writersOnSheet.length === 0 ? (
            <span className="text-[11.5px] text-d9mu">No writers on the sheet yet.</span>
          ) : (
            writersOnSheet.map(w => (
              <span
                key={w.id}
                className="inline-flex items-center gap-1.5 rounded-full border border-d9hair bg-d9ac2/[.08] px-[9px] py-1 text-[10px] font-bold text-d9ac2"
              >
                {w.name}
                {w.writerDesignation && (
                  <span className="font-medium text-d9mu">· {WRITER_DESIGNATION_LABELS[w.writerDesignation]}</span>
                )}
              </span>
            ))
          )}
        </div>

        {/* The owner's self-add — the split sheet is the ownership section,
            so the owner's "I wrote this" claim belongs here, not in the
            access-oriented "Add a collaborator" form below. Shown only to
            the owner, only while they are not already on the sheet. */}
        {viewerIsOwner && ownerMember && !ownerMember.isOnSheet && (
          <div className="mt-3">
            {choosingWriterFor === ownerMember.id ? (
              <DesignationPicker
                onPick={d => handlePromote(ownerMember, d)}
                onCancel={() => setChoosingWriterFor(null)}
                busy={promotingId === ownerMember.id}
              />
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setChoosingWriterFor(ownerMember.id)}
                  disabled={promotingId === ownerMember.id}
                  className="rounded-lg border border-d9hair bg-d9ink/[.06] px-3 py-1.5 text-[12px] font-semibold text-d9mu hover:text-d9ink disabled:opacity-40"
                >
                  {promotingId === ownerMember.id ? 'Adding…' : '+ Add yourself as a writer'}
                </button>
                <p className="mt-2 text-[11px] text-d9mu">
                  You wrote this — put yourself on the split sheet. You&apos;ll hold the whole song
                  until other writers are added; then it splits equally between you, unless you
                  change it.
                </p>
                <div className="mt-2">
                  <LearnWhy label="What makes someone a writer?">
                    <p className="text-[11px] text-d9mu">
                      A writer is anyone who created the music or the lyrics — a composer, a
                      lyricist, or both. These are the people who own the song, not everyone who
                      helped make it. It&apos;s what your contracts, your PRO (ASCAP/BMI), and your
                      registrations read from, so add a writer only for real songwriting. Session
                      help, feedback, or access to the file isn&apos;t writing — keep those as
                      collaborators.
                    </p>
                  </LearnWhy>
                </div>
              </>
            )}
          </div>
        )}
      </section>

      {/* ─── Add a collaborator — My Roster is the first path. The manual
          first-name + email fields remain the fallback for someone genuinely
          new, matching the standalone quick-invite field shape. ───────── */}
      {canManage && (
        <section id="work-roster-add" hidden={openSection !== 'add'} className="mt-3 border-t border-d9hair pt-3">
          <b className="text-[12px] text-d9ink">Add a collaborator</b>

          {addState === 'done' ? (
            <div className="mt-2 space-y-3">
              {admission === 'direct' ? (
                <p className="rounded-lg border border-emerald-400/20 bg-emerald-400/10 p-3 text-[12.5px] text-emerald-200">
                  Added to the Writer&apos;s Room. They can open this song now—no signup email needed.
                </p>
              ) : (
                <>
                  <p className="rounded-lg border border-d9hair bg-d9sf p-3 text-[12.5px] text-d9ink">
                    {inviteError
                      ? `Added as pending, but the invite could not be sent: ${inviteError}`
                      : 'Invite ready. Share this link if the email doesn’t land.'}
                  </p>
                  {inviteLink && (
                    <div>
                      <label htmlFor="work-roster-invite-link" className="mb-1 block text-[11px] font-semibold text-d9mu">
                        Invite link
                      </label>
                      <input
                        id="work-roster-invite-link"
                        ref={linkInputRef}
                        type="text"
                        readOnly
                        value={inviteLink}
                        onFocus={e => e.currentTarget.select()}
                        onClick={e => e.currentTarget.select()}
                        className={INPUT_CLASS}
                      />
                    </div>
                  )}
                </>
              )}
              <div className="flex items-center gap-3">
                {inviteLink && (
                  <button
                    type="button"
                    onClick={handleCopyLink}
                    className="rounded-lg bg-d9ink px-3 py-1.5 text-[12px] font-semibold text-d9bg shadow-cta"
                  >
                    {copied ? 'Copied ✓' : 'Copy invite link'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={resetAddForm}
                  className="text-[12px] text-d9mu hover:text-d9ink"
                >
                  Add another
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleAddSubmit} className="mt-2 space-y-3">
              {addError && (
                <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-2.5 text-[12.5px] text-rose-200">
                  {addError}
                </p>
              )}

              <div className="rounded-lg border border-d9hair bg-d9sf p-3">
                <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-d9mu">
                  Add from My Roster
                </p>
                {selectedCollaborator ? (
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-[13px] font-semibold text-d9ac2">{selectedCollaborator.name}</p>
                      <p className="text-[11px] text-d9mu">
                        {selectedCollaborator.claimed_by
                          ? 'Funūn member — access will be immediate'
                          : 'Not signed up yet — an invite will be sent'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedCollaborator(null)}
                      className="text-[11px] text-d9mu hover:text-d9ink"
                    >
                      Choose someone else
                    </button>
                  </div>
                ) : (
                  <CollaboratorPicker
                    onSelect={setSelectedCollaborator}
                    excludeIds={list
                      .map(member => member.collaboratorId)
                      .filter((id): id is string => Boolean(id))}
                  />
                )}
              </div>

              {!selectedCollaborator && (
                <>
                  <p className="text-center text-[11px] font-semibold uppercase tracking-wide text-d9mu">
                    Or invite someone new
                  </p>
                  <div>
                    <label htmlFor="work-roster-first-name" className="mb-1 block text-[11px] font-semibold text-d9mu">
                      First name
                    </label>
                    <input
                      id="work-roster-first-name"
                      type="text"
                      required
                      value={firstName}
                      onChange={e => setFirstName(e.target.value)}
                      placeholder="e.g. Jordan"
                      className={INPUT_CLASS}
                    />
                  </div>

                  <div>
                    <label htmlFor="work-roster-email" className="mb-1 block text-[11px] font-semibold text-d9mu">
                      Email
                    </label>
                    <input
                      id="work-roster-email"
                      type="email"
                      required
                      value={email}
                      onChange={e => setEmail(e.target.value)}
                      placeholder="name@example.com"
                      className={INPUT_CLASS}
                    />
                  </div>
                </>
              )}

              <div>
                <label htmlFor="work-roster-tier" className="mb-1 block text-[11px] font-semibold text-d9mu">
                  Tier
                </label>
                <select
                  id="work-roster-tier"
                  value={tier}
                  onChange={e => setTier(e.target.value as WorkTier)}
                  className={INPUT_CLASS}
                >
                  {WORK_TIER_VALUES.map(t => (
                    <option key={t} value={t}>
                      {WORK_TIER_LABELS[t]}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="submit"
                disabled={addState === 'sending'}
                className="rounded-lg bg-d9ink px-3 py-1.5 text-[12px] font-semibold text-d9bg shadow-cta disabled:opacity-40"
              >
                {addState === 'sending'
                  ? 'Adding…'
                  : selectedCollaborator?.claimed_by
                    ? "Add to Writer's Room"
                    : 'Send invite'}
              </button>
            </form>
          )}
        </section>
      )}
    </div>
  )
}
