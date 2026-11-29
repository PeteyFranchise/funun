---
phase: 261004-sas
plan: 01
type: execute
wave: 1
depends_on: []
files_modified:
  - app/(auth)/signup/page.tsx
  - lib/onboarding/first-sign-in.ts
  - lib/onboarding/first-sign-in.test.ts
  - app/(artist)/vault/page.tsx
  - app/(artist)/vault/new/song/page.tsx
  - components/onboarding/SubmitSongFlow.tsx
  - components/onboarding/SubmitSongSummary.tsx
  - lib/onboarding/submit-song-copy.ts
  - lib/onboarding/submit-song-copy.test.ts
  - .planning/todos/pending/2026-09-26-submit-a-song-onboarding-questionnaire.md
autonomous: false
requirements: [QUICK-261004-SAS]

must_haves:
  truths:
    - "A freshly signed-up artist who arrives via the Crate-CTA deep link lands on a screen where they can hum/upload/write a song BEFORE any question is shown -- gated only by the existing invite-only signup wall, never by the questionnaire itself."
    - "Every one of the six questions (Q1,Q2,Q3,Q6,AI-disclosure,vocal-check) is individually skippable; skipping advances without blocking and without silently discarding anything already saved."
    - "Q3's third response ('Not yet') produces a REAL living-draft split sheet redrafted to equal shares (via planWriterPromotion), never a contribution-based percentage -- verified by reading lib/catalogue/splits.ts's locked invariant, not assumed."
    - "AI-disclosure teaching (Q4/Q5) reuses the existing AiEntryFlow component and its server-composed receipt verbatim -- no second, parallel eligibility computation is written."
    - "The final summary screen always names all four doors (Crate / Release Report / Registration / Distribution) regardless of the Crate verdict -- the ineligible case is never a dead end."
    - "No migration is created or modified. Every persisted answer (collaborator, split-sheet promotion, ai_entries row, vocal_state, diary note) writes through an existing, already-hardened endpoint."
    - "The flow introduces zero new catalogue-component edits -- app/(artist)/vault/works/[workId]/page.tsx, components/catalogue/WorkPage.tsx, WorkHeader.tsx, WorkRoster.tsx and GuidingLine.tsx are untouched, avoiding collision with the two quick tasks already queued against them (261004-pvr, 261004-wrr/-wr2)."
  artifacts:
    - app/(artist)/vault/new/song/page.tsx
    - components/onboarding/SubmitSongFlow.tsx
    - components/onboarding/SubmitSongSummary.tsx
    - lib/onboarding/submit-song-copy.ts
    - lib/onboarding/submit-song-copy.test.ts
  key_links:
    - "Marketing Crate CTA -> /signup?next=%2Fvault%2Fnew%2Fsong&intent=submit_song -> lib/auth/postSignInPath.ts's safeNext() (existing, tested) -> /vault/new/song after email confirmation"
    - "/vault/new/song -> POST /api/works (existing) -> work.id -> HumCaptureButton / a new minimal file-upload control -> POST .../versions/upload-intent + .../complete (existing) -> work_versions row"
    - "Q2/Q3 answers -> POST /api/collaborators + POST /api/works/[workId]/members (+/[memberId]/promote for self) -> planWriterPromotion() -> split_sheets/split_sheet_parties (all existing, zero new backend code)"
    - "Q4/Q5 answers -> <AiEntryFlow workId priorAiEntryCount=0> (existing, untouched) -> POST /api/works/[workId]/ai-entries -> resolveCrateConsequence()/composeReceipt() -> the SAME receipt rendered on SubmitSongSummary"
    - "Finish or skip-to-end -> POST /api/onboarding/complete (existing, idempotent) -> user_profiles.first_sign_in_completed_at -> FirstSignInWelcome never re-renders"
---

<objective>
Build the "Submit a song" onboarding questionnaire: a brand-new artist (most often arriving
from the marketing site's Crate CTA) signs up, is told on the signup screen itself that this
creates a private vault and not a submission, and lands on a NEW first-run surface where they
can hum/upload/write their song before a single question appears. Six short, individually
skippable questions follow (room/finish-state, who else is on it, whether splits are agreed, AI
provenance, a vocal-specific AI check, and where they eventually want the song to go), each one
wired to a REAL product action through existing endpoints -- never a cosmetic form that discards
what the artist typed. A final screen states, in plain language, where the song lives, what is
missing, and the Crate verdict (eligible / not yet / not eligible-with-reason), while always
keeping Release Report, Registration, and Distribution visible as equally first-class doors.

Purpose: teach the two real Crate disqualifiers (wholly-AI master, AI vocal with no human take)
at the moment of upload rather than at the moment of an avoidable staff rejection (per the note
below -- `/api/sync-library/submit` checks neither readiness nor AI-eligibility today), get a
real collaborator and split-sheet shape started honestly (equal shares, never a guessed
contribution split), and do all of it without ever gating the upload on a question -- the
condition the owner named as non-negotiable.

Output: a new guided first-song route, a reusable pure copy/routing module, a four-doors summary
screen, and two small, additive edits to the existing first-run welcome and signup screen. No new
table, no new column, no new server-side write path -- every persisted fact in this plan reuses
an endpoint that already exists and is already hardened.
</objective>

<execution_context>
@$HOME/.claude/gsd-core/workflows/execute-plan.md
@$HOME/.claude/gsd-core/templates/summary.md
</execution_context>

<context>
@./.claude/CLAUDE.md
@.planning/todos/pending/2026-09-26-submit-a-song-onboarding-questionnaire.md
@docs/architecture/ACCOUNT-TYPES.md
@lib/onboarding/first-sign-in.ts
@lib/catalogue/splits.ts
@lib/catalogue/ai-entries.ts
@lib/catalogue/splits-io.ts
@app/api/works/route.ts
@app/api/works/[workId]/members/route.ts
@app/api/works/[workId]/members/[memberId]/promote/route.ts
@components/catalogue/AiEntryFlow.tsx
@components/catalogue/HumCaptureButton.tsx

## Verified facts this plan rests on (file:line) -- and the brief's claims that changed

Every row below was confirmed against the running source in this session, not inferred from the
todo. Rows marked CORRECTED are places the todo's or the owner-decision brief's literal wording
does not survive contact with the schema; the plan below implements the corrected version.

| Claim | Status | Evidence |
|---|---|---|
| `/vault/new` is a two-door chooser (`Door = 'choose'\|'song'\|'release'`) | TRUE, unmodified by this plan | `app/(artist)/vault/new/page.tsx:26-299` |
| Crate submission is `/api/sync-library/submit`, ungated on readiness or AI-eligibility | TRUE | `app/api/sync-library/submit/route.ts:1-157` -- auth + ownership only, no readiness/AI check anywhere in the file |
| Re-upload to a track is destructive (fresh `randomUUID()` path, pointer swap, old object deleted) | TRUE, mechanism corrected | NOT `uploadTrackAudio` (dead code, `lib/storage/index.ts` -- zero live callers, comments only) -- the live mechanism is `lib/vault/track-audio.ts`'s `buildTrackAudioPath()` plus `app/api/vault/[projectId]/tracks/[trackId]/audio/{route,complete}/route.ts` |
| Versions/master live on the WORK side (`work_versions`, "none replaces another") | TRUE | `supabase/migrations/135_works_core.sql:159-171` -- `work_versions` is INSERT-only, no "current master" column, just accumulation |
| Readiness and Crate-eligibility are independent; a 100%-ready song can be Crate-ineligible | TRUE | `lib/vault/readiness.ts` (389 lines, read in full) has zero AI/provenance references; `resolveCrateConsequence()` (`lib/catalogue/ai-entries.ts:213-247`) returns `eligible:false` for a wholly-AI master or an AI vocal with no human source regardless of score |
| Splits default to EQUAL shares; the system never proposes a contribution-based percentage | TRUE | `lib/catalogue/splits.ts:1-33` (module header, verbatim) and `equalShares()`/`equalRedraft()` (`:126-157`) -- no function in the module accepts a contribution signal |
| `SampleFlagToggle` already wires to SampleClear end-to-end; Question 7 is correctly cut | TRUE, not re-verified deeply this session (todo's own verification stands; out of scope here) | Not re-read; Q7 stays cut per owner instruction regardless |
| A first-run flow already exists (`buildFirstSignInWelcome`, one-time, server-driven) | TRUE | `lib/onboarding/first-sign-in.ts:1-56`, rendered by `app/(artist)/vault/page.tsx:512-519,655` inside `<FirstSignInWelcome>`; completion is `POST /api/onboarding/complete` -> `user_profiles.first_sign_in_completed_at` (`app/api/onboarding/complete/route.ts:1-27`) |
| **CORRECTED** -- "Q1 'it's done' routes directly into the Release Report (a `vault_projects` row)" | **Only partially buildable today** | `works.graduated_project_id` exists but is an unwritten **37.2+ seam** -- its own migration comment states "NOTHING in 37.1 writes it" (`supabase/migrations/135_works_core.sql:96-108`). No promotion/graduation code exists anywhere (`grep -rl "graduat"` returns only Song Passport/membership/ai-entries files, none of which move a work into a vault_project). A track cannot receive audio without an existing `vault_projects` parent (`tracks.project_id` FK), and there is no cross-container file-copy mechanism. **This plan keeps every song a `work` first, regardless of Q1's answer**, and treats "it's done" as a taught next-step CTA into the existing, UNMODIFIED 🚀 release door at `/vault/new` (where the artist uploads the master a second time into the Release pipeline) rather than an automatic migration of data between tables. This is the one deliberate deviation from the todo's literal routing language, made because the alternative requires inventing an unreviewed cross-table copy feature, not because the literal routing was judged "too hard." |
| `ai_entries` is WORK-scoped only (`work_id` FK); `vault_projects`/`tracks` have no AI-disclosure columns at all | TRUE | `supabase/migrations/135_works_core.sql:232-292` (`ai_entries.work_id ... NOT NULL`); no `ai_`/`is_ai`/`wholly_ai` columns anywhere in `supabase/migrations/*.sql` or `types/index.ts` | 
| `POST /api/works` already creates the owner's `work_members` row AND an empty living-draft `split_sheets` row in one transaction-like sequence (rolls back the work on partial failure) | TRUE | `app/api/works/route.ts:70-149` |
| The owner is NOT automatically a writer on their own sheet -- "nobody is on the splits until someone is promoted" | TRUE | `app/api/works/route.ts:110-113` comment, verbatim |
| A route already exists to promote the OWNER's own `work_members` row (not just an invited collaborator) to writer, redrafting to equal shares | TRUE -- directly resolves must-resolve D | `app/api/works/[workId]/members/[memberId]/promote/route.ts:68-91` comment: *"the owner can now add THEMSELVES as a writer from the roster (they wrote the song)"* |
| A collaborator can be added to the roster with just a name (no email required) | TRUE | `app/api/collaborators/route.ts:80-84` -- only `name` is required; `sanitizeCollaborator()` makes `email` optional |
| Adding an existing collaborator to a work with `is_writer:true` redrafts the sheet to equal shares in the same call | TRUE | `app/api/works/[workId]/members/route.ts:185-222` (`planWriterPromotion`, `equalRedraft`) |
| `AiEntryFlow` is a self-contained, work-scoped component that already branches conversational-vs-form via `isFirstEverAiEntry(priorAiEntryCount)` | TRUE | `components/catalogue/AiEntryFlow.tsx:1-93` -- props are `workId, songTitle, priorAiEntryCount, defaultComponent?, versionId?, humanSourceVersionId?, existingTakes?, onFiled?, onHumCaptured?, onCancel?` -- no WorkPage-internal coupling |
| `HumCaptureButton` is self-contained (`workId`, `onCaptured`, `onUnsupported`) | TRUE | `components/catalogue/HumCaptureButton.tsx:1-50` |
| `PATCH /api/works/[workId]` already accepts `vocal_state` | TRUE | `app/api/works/[workId]/route.ts:21` (`vocal_state: z.enum(VOCAL_STATE_VALUES).optional()`) |
| `POST /api/works/[workId]/notes` already writes a free-text (1-2000 char) diary annotation, contribute-tier gated | TRUE | `app/api/works/[workId]/notes/route.ts:42-56` |
| **Funūn is currently invite-only** -- a visitor with no invite/waitlist approval hitting `/signup` sees a waitlist join form, not a real signup | TRUE, important context not in the brief | `app/(auth)/signup/page.tsx:435-474` (`gateState === 'form' && !deepLink`: *"Funūn is invite-only — for now."*) |
| `?next=` on `/signup` already safely carries a same-origin deep link through email confirmation to the post-auth destination | TRUE -- this is the mechanism this plan reuses for the Crate-CTA deep link | `lib/auth/postSignInPath.ts:32-59` (`safeNext()`); already used today for Writer's Room collaborator invites (`app/api/works/[workId]/members/route.ts:267`) |
| The actual marketing "Submit a song" CTA / hero-C / Crate-section source was NOT located in this Next.js checkout | UNVERIFIABLE in this repo | `app/page.tsx` is a 27-line redirect-only file; no marketing HTML/CTA source found under `app/`, `components/`, or `public/`. A `CNAME` (`www.funun.studio`) and `lib/marketing/rootRewrite.ts` suggest the public marketing surface may be served separately from this app's own routes. **This plan does not edit any marketing page** -- it defines the query-param contract (`?next=%2Fvault%2Fnew%2Fsong&intent=submit_song`) the CTA must use, and flags locating/updating that CTA as a follow-up outside this plan's file list. |
| Two quick tasks are already staged against catalogue files this plan must avoid | TRUE | `.planning/quick/261004-pvr-work-page-provenance-row/` touches `app/(artist)/vault/works/[workId]/page.tsx` (blocking decision gate, not yet executed); `.planning/quick/261004-wrr-writers-room-restyle-part1/` touches `components/catalogue/{GuidingLine,WorkHeader,WorkRoster}.tsx`; `.planning/quick/261004-wr2-writers-room-canvas-vs-tabs/` is a staged multi-wave scope doc over the same component family. **This plan's entire footprint is new files plus four small, non-overlapping edits** (signup page, first-sign-in.ts + test, vault/page.tsx's one call site) -- zero lines in any file either of those three quick tasks lists. |

## Architecture decision this plan is built on

Every song created through this flow becomes a `work` (via the existing, unmodified `POST
/api/works`) regardless of how Q1 is answered. This is not a stylistic preference -- it is the
only sequenceable way to honor "the song goes in first, questions after" (owner condition 2):
a `track` row cannot exist without a `vault_projects` parent, a `work_version` row cannot exist
without a `works` parent, and there is no third, parentless place to park an uploaded file. Since
graduation/promotion from `works` to `vault_projects` does not exist yet (see the CORRECTED row
above), starting in the work model is also the only path that keeps every later question (AI
disclosure, splits) backed by a real, already-built table (`ai_entries`, `split_sheets`) instead
of inventing new columns on `tracks`/`vault_projects` that nothing else would ever read.

## Three items still pending the owner (Task 1 resolves these before implementation)

1. Q3's first two response lines ("Agreed and written down" / "Agreed out loud, nothing signed")
   are DRAFTS from the todo, explicitly not yet owner-directed. **The third response is LOCKED
   verbatim and must not be altered:** *"No stress — we got you. 🤝 We'll start a split sheet on
   this song at even shares. Nothing's locked: you and whoever you wrote it with set the numbers
   when you're ready."*
2. The draft copy for "Agreed and written down" ("Bring it in and it rides with the song from
   here") implies an upload action that does not exist for works today -- there is no
   `work_documents` table or route, only `work_versions` (audio) and `ai_entries`. This plan's
   default, pending confirmation: both of the first two responses log a free-text diary note via
   the existing `POST /api/works/[workId]/notes` (e.g. "Splits agreed in writing, outside Funūn,
   per the artist") rather than promising a document upload the product cannot accept yet.
3. The marketing CTA's actual source file was not found in this checkout (see table above).

## Why Q4/Q5 are not new UI

Sketch 002 (banked in `.claude/skills/sketch-findings-funun/`) already decided: *"conversational
(B) for the account's FIRST-EVER AI entry, then the two-door form (A) forever after."* A work
created by this flow has `priorAiEntryCount === 0` by construction, so mounting the existing
`<AiEntryFlow>` unmodified automatically opens in the already-decided conversational pacing. Q4
("did any of this come out of a tool?") is a plain Yes/No gate in front of it; "yes" mounts
`AiEntryFlow`, whose own component picker covers `vocal` -- making Q5 (the BGV clause) a
continuation of the SAME flow, not a second, parallel implementation of `resolveCrateConsequence`.

## Q5's "only if the song has vocals" gate

`works.vocal_state` defaults to `'primary'` on every new work (migration 135) -- a brand-new work
does NOT default to "no vocals," so filename/upload metadata cannot answer this honestly. This
plan asks a direct one-tap vocal check immediately before the AI-disclosure step and persists the
answer via the existing `PATCH /api/works/[workId]` (`vocal_state`), the same field `WorkHeader`
already reads/writes -- reuse, not a new signal.
</context>

<source_audit>

| Source | Item | Coverage |
|---|---|---|
| TODO (owner's shape) | Song lands in private vault before any submission framing | COVERED -- Task 2 (signup copy), Task 3 (capture-first route) |
| TODO | Condition 1 -- all four doors stay open, same guidance energy on failure | COVERED -- Task 5 (`SubmitSongSummary` always renders all four) |
| TODO | Condition 2 -- upload goes in first, every question skippable, never gates the upload | COVERED -- Task 3 (capture step is the route's first screen; every question in Task 4/5 has a Skip control) |
| TODO | Condition 3 -- readiness != Crate-eligibility, never implied as one gate | COVERED -- `SubmitSongSummary` never renders a readiness score; Crate verdict comes only from `resolveCrateConsequence`/`composeReceipt` |
| TODO | Q1 (routing, corrected 2026-09-26 middle-answer fix) | COVERED, with architecture correction -- Task 4 (see Context's architecture-decision note) |
| TODO | Q2 (collaborators) | COVERED -- Task 4, real `/api/collaborators` + `/api/works/[workId]/members` writes |
| TODO | Q3 (splits agreed) + the owner-directed third response | COVERED -- Task 4; third response copy is locked verbatim; first two are placeholders pending Task 1's decision |
| TODO | Q4 (AI provenance, disqualifier 1) | COVERED -- Task 5, via `AiEntryFlow` |
| TODO | Q5 (BGV clause, disqualifier 2), vocals-only gate | COVERED -- Task 5, vocal-state check + `AiEntryFlow` |
| TODO | Q6 (destination intent) | COVERED -- Task 4, copy/teaching only, deliberately not persisted (no column exists, none invented) |
| TODO | Q7 (sample flag) | CUT per owner instruction -- confirmed already live on `SampleFlagToggle`/Document Stage, untouched by this plan |
| OWNER DECISION 2026-10-04 | Signup-first flow | COVERED -- Task 1 confirms copy, Task 2 implements |
| OWNER DECISION | Signup screen carries the "private vault, not submission" promise | COVERED -- Task 2 |
| OWNER DECISION | Q3 first two responses are placeholders pending final copy; third is locked | COVERED -- Task 1 (decision gate), Task 4 (implementation honors the lock) |
| MUST-RESOLVE A | Where the questionnaire physically lives | COVERED -- Context's architecture decision + Task 3 (new route, not a fork of the existing first-run gate) |
| MUST-RESOLVE B | Can Q1 be inferred | COVERED -- Context ("Q1's... gate"); answer is no, stays an explicit skippable question |
| MUST-RESOLVE C | What persists, where, is a migration needed | COVERED -- Context's verified-facts table + must_haves; **no migration** |
| MUST-RESOLVE D | Does Q3's third answer create a real split sheet | COVERED -- Context (self-promotion route) + Task 4 |
| MUST-RESOLVE E | The four doors in the failure case | COVERED -- Task 5 |
| NOTE FOR THE REPORT | Is this questionnaire the only thing standing between an artist and an avoidable Crate rejection | ADDRESSED in the planner's report-back (see conversation), not a code change -- `/api/sync-library/submit` is explicitly left unmodified per constraints |
| CONSTRAINT | No new dependency | COVERED -- zero new npm packages anywhere in this plan |
| CONSTRAINT | Full Verification Gate; no `npm run build`; `audit:gate` | COVERED -- Task 6 |
| CONSTRAINT | Never `git add -A`; parallel session git hygiene | COVERED -- every task's action |
| CONSTRAINT | Two queued builds against catalogue components -- note collisions | COVERED -- Context's verified-facts table (last row); zero file overlap by design |

No gaps. One scope correction (Q1's "it's done" cannot literally write a `vault_projects` row
today without inventing a cross-table copy feature -- the plan substitutes a taught next-step CTA
into the existing, unmodified release door) and three items left for the owner's direct
confirmation (Task 1) rather than guessed at.

</source_audit>

<tasks>

<task type="checkpoint:decision" gate="blocking">
  <name>Task 1 (blocking gate): Confirm the three pending-owner items before building</name>
  <action>
    Do not start Task 2 until the owner answers all three sub-decisions below. Record the
    resume-signal answer verbatim in this plan's SUMMARY.
  </action>
  <decision>
    Three small, independent confirmations needed before implementation:
    (1) Q3's first two response lines -- ship the todo's drafts as-is, or does the owner have
    final copy? (2) Given there is no work-side document-upload mechanism, should "Agreed and
    written down" / "Agreed out loud, nothing signed" log a free-text diary note via the
    existing notes endpoint (this plan's proposed default) instead of implying a PDF upload
    that does not exist? (3) Is the marketing CTA's source file out of scope for this plan (this
    plan defines the query-param contract only), or does the owner want it located/updated too?
  </decision>
  <context>
    The owner's brief explicitly asked that these drafts be planned as placeholders and marked
    clearly -- this gate is that marking, made concrete before any code is written, following
    this repo's own standing practice of a blocking decision checkpoint for anything the plan
    cannot honestly default (see `.planning/quick/261004-pvr-work-page-provenance-row/
    261004-pvr-PLAN.md` Task 1 for the identical pattern on a different question).

    The third Q3 response ("No stress — we got you. 🤝 We'll start a split sheet on this song at
    even shares...") is NOT part of this decision -- it is owner-locked and ships verbatim
    regardless of how (1)-(3) resolve.
  </context>
  <options>
    <option id="ship-drafts-with-notes">
      <name>Ship the todo's drafts, fulfilled via a diary note (this plan's default)</name>
      <pros>Unblocks implementation immediately; "bring it in" becomes an honest, timestamped
      diary annotation using an endpoint that already exists, rather than a document-upload
      promise with no backing mechanism; marketing CTA stays explicitly out of scope, documented
      as a follow-up.</pros>
      <cons>The copy still reads slightly like "bring in the document," which a careful reader
      could interpret as more than a note -- worth a final copy pass even under this option.</cons>
    </option>
    <option id="owner-supplies-copy">
      <name>Owner supplies final copy for all three before Task 4 is implemented</name>
      <pros>No risk of shipping language the owner has not reviewed.</pros>
      <cons>Blocks Task 4 until the owner responds; Tasks 2/3 (which do not depend on Q3 copy)
      can still proceed in parallel if the owner prefers to unblock partially.</cons>
    </option>
  </options>
  <resume-signal>Reply with the chosen option id, plus final copy for (1) and a yes/no for (3).</resume-signal>
</task>

<task type="auto" tdd="true">
  <name>Task 2: Signup screen carries the promise; first-run welcome becomes work-aware</name>
  <files>
    app/(auth)/signup/page.tsx,
    lib/onboarding/first-sign-in.ts,
    lib/onboarding/first-sign-in.test.ts,
    app/(artist)/vault/page.tsx
  </files>
  <behavior>
    - `buildFirstSignInWelcome()`, extended: given `hasOwnedWork: true` and `latestOwnedWork: {
      id, title }`, the 'artist' branch returns `primary: { label: 'Continue my song', href:
      '/vault/works/{id}' }` instead of the "Start my first song" / `/vault/new/song` pair --
      an artist who already started (even if they never finished the welcome) is never offered a
      second "start" button that would create a duplicate work.
    - Given `hasOwnedWork: false` (today's common case for a true first-timer), the 'artist'
      branch's `primary.href` changes from `/vault/new` to `/vault/new/song`, with body copy
      updated to mention adding the song first ("Start with one song... we'll ask a few quick
      questions after").
    - `secondary` ("Set up my rights" -> /settings) is unchanged in both cases.
    - The `collaborator` branch (claimed-collaborator welcome) is completely unchanged -- this
      task touches only the `artist`-kind return value.
  </behavior>
  <action>
Re-read `lib/onboarding/first-sign-in.ts`, `lib/onboarding/first-sign-in.test.ts`, and the
calling site at `app/(artist)/vault/page.tsx:512-519` fresh before editing (this plan's line
numbers are from this planning pass).

**Step A -- extend `FirstSignInInput` and the 'artist' branch.** Add two fields to
`FirstSignInInput`: `hasOwnedWork: boolean` and `latestOwnedWork: { id: string; title: string } |
null`. In the function body, before the final `return` (the 'artist' kind), branch on
`input.hasOwnedWork`: when true, return `primary: { label: 'Continue my song', href:
'/vault/works/${input.latestOwnedWork!.id}' }`; when false, return `primary: { label: 'Start my
first song', href: '/vault/new/song' }` (same label text as today, new href) with the body copy
line updated per `<behavior>`. Keep `secondary` identical in both branches. Do not touch the
`collaborator` branch at all.

**Step B -- update `app/(artist)/vault/page.tsx`'s one call site (currently `:512-519`).** It
already fetches `ownedWorks` (line ~258) ordered `created_at` descending for the catalogue shelf
-- reuse that array with zero new queries: pass `hasOwnedWork: ownedWorks.length > 0` and
`latestOwnedWork: ownedWorks[0] ? { id: ownedWorks[0].id, title: ownedWorks[0].title } : null`
into the `buildFirstSignInWelcome()` call. `ownedWorks` is `[]` in `DEMO` mode exactly as it is
today, so the demo path's behavior is unchanged (always `hasOwnedWork: false`).

**Step C -- update `lib/onboarding/first-sign-in.test.ts`** to cover the new branch: an eligible,
not-yet-completed artist with `hasOwnedWork: true` gets the "Continue my song" primary pointing
at the right work id; the existing "artist, no prior work" case is updated to expect
`/vault/new/song` instead of `/vault/new`; the `collaborator` and `not eligible`/`already
completed` cases are unchanged (confirm they still pass untouched).

**Step D -- signup screen copy (`app/(auth)/signup/page.tsx`).** Add `const intent =
searchParams.get('intent')` beside the existing `const next = searchParams.get('next')` read (top
of `SignUpFlow`, near line 71). Define `const submitSongIntent = intent === 'submit_song'` --
an exact-match allowlist comparison, never echoed verbatim into the DOM or into any URL this
component builds, so there is no injection surface from this new param. In the `gateState ===
'allowed'` render branch (currently `:476-595`), the existing `writerRoomInvite` sub-head
ternary already branches on one special case -- extend it to a three-way branch: `writerRoomInvite
? 'Create your account to join the song' : submitSongIntent ? 'Create your account' :
'Create your account'` for the H1 (unchanged visually) and, for the sub-head paragraph currently
reading `'Start building your Sound Vault.'` when neither special case applies, add:
`submitSongIntent ? "This goes straight into your own private Sound Vault — not a submission.
You decide if and when it's ready for The Crate." : 'Start building your Sound Vault.'`. This is
the "signup screen carries the promise" requirement -- do not add any other copy change, and do
not alter the `gateState === 'form' && !deepLink` invite-only gate screen at all (that screen's
behavior and copy are unrelated to this plan and must not change).

Run `npm run typecheck:strict` and `npm run lint` after each file; both must stay clean at every
step, not just at the end.
  </action>
  <verify>
    <automated>npx jest lib/onboarding/first-sign-in.test.ts</automated>
  </verify>
  <done>
    `lib/onboarding/first-sign-in.test.ts` passes with the new branch covered; the signup page
    shows the private-vault promise only when `?intent=submit_song` is present; the invite-only
    gate screen is byte-identical to before this task.
  </done>
</task>

<task type="auto" tdd="true">
  <name>Task 3: The new route and the capture-first step (upload before any question)</name>
  <files>
    app/(artist)/vault/new/song/page.tsx,
    components/onboarding/SubmitSongFlow.tsx
  </files>
  <behavior>
    - On mount, if no work has been created yet for this session, `SubmitSongFlow` shows ONLY a
      capture screen: a title field (optional, matching `/vault/new`'s existing song door), a
      `HumCaptureButton`, and a plain `<input type="file">` control for an audio upload, plus a
      "Skip for now — I'll add it later" link. No question of any kind renders at this step.
    - Submitting a title (or clicking past it) calls `POST /api/works` (optional title) exactly
      once per flow instance -- a page refresh does not create a second work if one already
      exists in local state.
    - A captured hum or uploaded file creates a `work_version` via the existing
      `uploadWorkVersion` client helper / `HumCaptureButton`'s own `onCaptured` callback -- this
      step never re-implements the upload mechanics.
    - Once a work exists (whether or not a version was added), the flow advances to the question
      sequence (Task 4) automatically -- never a second manual "continue" click required beyond
      what capture itself already needed.
  </behavior>
  <action>
**Step A -- `app/(artist)/vault/new/song/page.tsx`.** A thin server component, mirroring
`app/(artist)/vault/new/page.tsx`'s own auth posture (no new auth logic to write -- this route
sits under the `(artist)` route group, already covered by `middleware.ts`'s session check). It
renders a page shell (reuse the same `max-w-xl` container/back-link pattern as
`app/(artist)/vault/new/page.tsx:104-107`) and mounts `<SubmitSongFlow />`, a client component.
Do not add any new middleware rule -- the existing artist-route-group auth guard is sufficient
and this task must not touch `middleware.ts`.

**Step B -- `components/onboarding/SubmitSongFlow.tsx` (`'use client'`), capture step only for
this task** (the question sequence is Task 4, added to the same file in the next task so the
wizard's local state lives in one place). Local state: `step: 'capture' | 'questions' |
'ai_disclosure' | 'summary'` (only `'capture'` is wired in this task; the others are stubbed as
`null` renders so the file compiles and the route is reachable end-to-end at this task's done
state), `workId: string | null`, `songTitle: string`.

The capture screen: a title input (optional, same copy as `/vault/new`'s song door: "Title
(optional)"), then `<HumCaptureButton workId={...} onCaptured={...} />` -- but `HumCaptureButton`
requires a `workId`, so the work must be created FIRST, before the mic/upload controls can even
mount. Resolve this by creating the work as soon as the artist interacts with the title field (on
blur) or immediately on mount with a default/untitled work if they go straight for the mic/upload
without typing a title -- whichever happens first calls `POST /api/works` exactly once (guard
with a ref/flag so a double-fire from both triggers never creates two works). Once `workId` is
set, render `HumCaptureButton` and a plain file-input "Add audio" control (POST to
`/api/works/{workId}/versions/upload-intent` then `.../complete`, following the same two-step
pattern `uploadWorkVersion` encapsulates -- check whether `lib/catalogue/version-upload-client.ts`
exports a plain upload helper usable here without pulling in `AiEntryFlow`'s/`WorkPage`'s wider
dependency tree; if it does, reuse it directly rather than hand-rolling the two-step call). A
"Skip for now" link is always visible and advances `step` to `'questions'` without requiring any
capture -- satisfies "every question is skippable" one level up: capture itself is skippable too,
which the owner's condition 2 implies (it says questions must never gate the upload; it does not
say the upload is itself mandatory).

Do not import `ComposerCard`, `AiEntryFlow`, or any other `components/catalogue/*` file beyond
`HumCaptureButton` in this task -- keep the dependency surface minimal and avoid any import that
would make this file's behavior implicitly depend on files the two queued catalogue quick tasks
are editing.

**Step B's error handling:** if `POST /api/works` fails, show the same inline error pattern
`/vault/new/page.tsx` already uses (`songError` state, red bordered panel) -- do not silently
swallow a failed work creation.
  </action>
  <verify>
    <automated>npm run typecheck:strict</automated>
  </verify>
  <done>
    Visiting `/vault/new/song` while signed in shows a title field, a working hum button, a
    working file-upload control, and a "Skip for now" link, with no question visible anywhere on
    this screen; creating the work happens exactly once even if both title-blur and mic-tap fire
    in the same render pass.
  </done>
</task>

<task type="auto" tdd="true">
  <name>Task 4: The question sequence (Q1, Q2, Q3, Q6) wired to real actions</name>
  <files>
    components/onboarding/SubmitSongFlow.tsx,
    lib/onboarding/submit-song-copy.ts,
    lib/onboarding/submit-song-copy.test.ts
  </files>
  <behavior>
    - `lib/onboarding/submit-song-copy.ts` is pure (no Supabase client, no React, no fetch),
      mirroring `lib/catalogue/splits.ts`'s own documented split between decision logic and I/O.
    - `q1NextStepCopy(answer: 'done'|'close'|'writing'|'skipped'): { headline: string; releaseReportCta: boolean }`
      -- only `'done'` sets `releaseReportCta: true`; every other value (including `'skipped'`,
      the default when the artist skips) returns `releaseReportCta: false`.
    - `q3Response(answer: 'written'|'verbal'|'not_yet'): { headline: string; note: string | null }`
      -- the `'not_yet'` branch's `headline` is the owner-locked line verbatim (see `<context>`);
      `note` is non-null only for `'written'`/`'verbal'` (Task 1's decision determines the exact
      note text -- implement with the diary-note default unless Task 1 chose otherwise).
    - `q6DestinationLabel(answer: 'dsps'|'sync'|'registration'|'unsure'): string` -- plain labels,
      no persistence implied by the type (there is deliberately no `persist: boolean` field;
      nothing in this module writes anywhere).
    - Every function above returns the SAME output for the same input every time (pure) and is
      directly unit-tested with no mocks.
  </behavior>
  <action>
**Step A -- `lib/onboarding/submit-song-copy.ts`.** Write the three pure functions in
`<behavior>` plus their option-label constants (mirroring `lib/catalogue/ai-entries.ts`'s
`*_LABELS` record pattern). Use the EXACT option/response text from
`.planning/todos/pending/2026-09-26-submit-a-song-onboarding-questionnaire.md`'s Q1/Q2/Q3/Q6
tables, with Q3's three response lines exactly as given there (first two marked with a one-line
code comment noting they are placeholders per Task 1's decision, the third copied byte-for-byte
including the emoji). Do not add a Q2 "who else is on it" copy function if Task 4's own
collaborator-adding UI needs no separate copy table -- the three Q2 OPTIONS (not responses) can
live as a plain string array directly in the component if that is simpler; only add a pure
function here if there is real branching logic behind it (there is for Q1/Q3; there may not be
for Q2/Q6 beyond label lookup).

**Step B -- `lib/onboarding/submit-song-copy.test.ts`.** Cover every enum value of every function
in `<behavior>` directly -- table-driven tests, no fixtures beyond plain strings.

**Step C -- extend `SubmitSongFlow.tsx`'s `'questions'` step.** Render Q1 (three radio options +
skip), then Q2 ("Who else is on it?" -- three options), then Q3 (three options, Task 1's chosen
copy), then Q6 (checkbox/chip multi-select, "choose any"). Each question advances to the next on
answer OR on an explicit "Skip this question" link -- store every answer (or `'skipped'`) in
local component state; nothing is lost by skipping, it simply never triggers that question's side
effect below.

Wire the side effects, each firing ONLY once its question is actually answered (never on skip):

- **Q2, "a few people, and I know how to reach them"**: render a small sub-form (name, optional
  email) per person, max a handful -- for each, `POST /api/collaborators` (name, optional email)
  then `POST /api/works/{workId}/members` with `{ collaborator_id, tier: 'contribute', is_writer:
  false }` for now (writer promotion happens only from Q3's `'not_yet'` branch below, per
  Pitfall 3's "membership and splits are different facts" -- do not set `is_writer: true` here).
  **Q2, "tracking them down is the problem"**: no collaborator is added (there is nothing to add
  without at least a name) -- render the warm acknowledgment copy only; do NOT deep-link to any
  "collaborator discovery" feature (Phase 41 is roadmapped, not built -- verified via
  `.planning/STATE.md`'s own frontmatter, "current_phase: 31.2... Phase 41... has not been
  planned"). Point instead at the existing collaborator roster/add-by-name flow as the best
  currently-available option.

- **Q3, `'written'`/`'verbal'`**: `POST /api/works/{workId}/notes` with the text Task 1 decided
  (default: `"Splits agreed in writing, outside Funūn, per the artist, at onboarding."` /
  `"Splits agreed verbally, outside Funūn, per the artist, at onboarding."`). Do not call the
  promote endpoint for either of these branches -- an already-agreed split is explicitly NOT this
  product's default equal-share redraft; recording the fact is all this plan does for those two
  branches.

- **Q3, `'not_yet'`**: call `POST /api/works/{workId}/members/{ownerMemberId}/promote` for the
  signed-in artist's own `work_members` row (its id is returned by `POST /api/works`'s response
  -- re-check the response shape; if the owner's own member id is not already returned there,
  fetch it via `GET /api/works/{workId}` or the roster list before calling promote, and note that
  one extra read in the SUMMARY rather than silently assuming an id). Then, for every collaborator
  added under Q2 (if any), call `POST /api/works/{workId}/members/{memberId}/promote` for each in
  turn. All of this redrafts the SAME living-draft sheet to equal shares across however many
  parties ended up on it (one, if solo; more, if Q2 added people) -- this is the literal, honest
  fulfillment of the locked response's promise, via `planWriterPromotion`'s existing equal-share
  math, never a new computation.

- **Q6**: no network call. Store the answer in local state only, for the summary screen's copy.

- **Q1**: no network call either (see Context's architecture decision) -- store the answer for
  `q1NextStepCopy()` to read on the summary screen.

After Q6 (or any skip that reaches the end of this sub-sequence), advance `step` to
`'ai_disclosure'` (Task 5).
  </action>
  <verify>
    <automated>npx jest lib/onboarding/submit-song-copy.test.ts</automated>
  </verify>
  <done>
    All four questions render with working skip links; naming a collaborator under Q2 creates a
    real roster row and work membership; answering Q3 "Not yet" leaves a `split_sheets` row with
    parties redrafted to equal shares (verified by reading the row back, not just by the UI not
    erroring); answering "Agreed..." writes a diary note instead of implying a document upload.
  </done>
</task>

<task type="auto" tdd="true">
  <name>Task 5: AI disclosure (Q4/Q5) via the existing AiEntryFlow, and the four-doors summary</name>
  <files>
    components/onboarding/SubmitSongFlow.tsx,
    components/onboarding/SubmitSongSummary.tsx
  </files>
  <behavior>
    - The `'ai_disclosure'` step first asks a plain Yes/No gate ("Did any of this come out of an
      AI tool?") -- "No" skips straight to `'summary'` with no `ai_entries` row created and no
      `AiEntryFlow` ever mounted. "Yes" mounts `<AiEntryFlow workId songTitle priorAiEntryCount=0
      onFiled={...} onCancel={...} />` unmodified.
    - Immediately before this step, if `works.vocal_state` has not yet been explicitly set for
      this work, a one-tap check ("Does this song have vocals?" Yes/No/Instrumental) calls
      `PATCH /api/works/{workId}` with `vocal_state` ('primary' for Yes, 'instrumental' for the
      instrumental option; 'varies' is not offered here -- it is a nuance for the full composer,
      not this onboarding step). When the artist answers "Instrumental", `AiEntryFlow`'s
      component picker is still shown as-is (this plan does not patch `AiEntryFlow` to hide the
      `vocal` chip) but the surrounding copy does not ask the BGV question directly -- note this
      as a known, minor gap rather than silently claiming full parity with the catalogue's own
      instrumental-aware pad behavior.
    - `SubmitSongSummary` receives: the Q1 answer, the Q6 answer(s), whether any collaborators
      were added, the Q3 branch taken, and -- if `AiEntryFlow` fired -- its `AiEntryFlowResult`
      (`{ data, receipt, guidance }`). It renders the SAME `receipt.crateConsequence` /
      `receipt.citation` strings `AiEntryFlow`'s own `<ReceiptBlock>` renders -- never a second
      copy of that sentence written independently in this new component.
    - All four doors (Crate, Release Report, Registration, Distribution) are always rendered,
      with Crate's own line driven by the receipt (or, if Q4 was "No" / skipped, a simple
      "Nothing flagged — eligible on this question, pending staff review" line, since readiness
      is explicitly NOT the Crate gate and this plan must not imply otherwise). The other three
      doors render plain, static copy plus a link (Release Report -> `/vault/new` if Q1 was
      `'done'`, else no link, just the explanation; Registration -> the existing rights-guidance
      settings surface; Distribution -> the DDEX-readiness explanation only, since no export
      button exists yet for works -- do not add one here, that is a separate, larger Wave
      2/Catalogue feature).
    - Finishing (or explicitly clicking a "Skip the rest" control at any point in the whole flow)
      calls `POST /api/onboarding/complete` exactly once before navigating to
      `/vault/works/{workId}`.
  </behavior>
  <action>
**Step A -- the vocal-state check and the Yes/No AI gate**, added to `SubmitSongFlow.tsx`'s
`'ai_disclosure'` step per `<behavior>`. Fetch the work's current `vocal_state` if not already
held in local state (it was returned by `POST /api/works`'s response at Task 3/4 time, so this
should already be available without a new fetch -- confirm before adding one).

**Step B -- mount `<AiEntryFlow>`** exactly per its existing prop contract (`components/catalogue/
AiEntryFlow.tsx:52-93`) when the Yes/No gate answers "Yes". Pass `priorAiEntryCount={0}` literally
(a work this flow just created has filed nothing yet -- do not query for a count). `onFiled`
stores the `AiEntryFlowResult` in `SubmitSongFlow`'s state and advances to `'summary'`. `onCancel`
also advances to `'summary'` with no result stored (treat a cancel the same as "skipped" for
summary-rendering purposes).

**Step C -- `components/onboarding/SubmitSongSummary.tsx`** (new file, presentational, takes all
its data as props -- no fetch of its own). Implement the "three plain statements" from the todo
("What they see at the end"): where the song lives (always: "In your private vault — nobody at
Funūn can see it yet" + a link to `/vault/works/{workId}`), what's missing (if no version was
ever added across the whole flow, say so plainly and link back to the capture step; otherwise a
short "nothing missing yet — you can keep adding" line, since the full readiness checklist is a
Release Report concept this plan deliberately does not import here), and the four-doors block per
`<behavior>`.

**Step D -- wire the finish path.** A single "Done — take me to my song" primary action (and the
"Skip the rest" link available at every step above) both call `POST /api/onboarding/complete`
then `router.push('/vault/works/{workId}')`. Guard against double-firing (disable the button
while the request is in flight, matching `FirstSignInWelcome.tsx`'s own `busyHref` pattern).

**Step E -- confirm no regression on the plain door.** Manually verify `/vault/new`'s existing
🎵/🚀 doors are byte-unchanged (diff `app/(artist)/vault/new/page.tsx` against `main` -- it should
show zero lines touched by this plan).
  </action>
  <verify>
    <automated>npm run typecheck:strict</automated>
  </verify>
  <done>
    Answering "No" to the AI gate reaches the summary with no `ai_entries` row created; answering
    "Yes" and filing an entry through `AiEntryFlow` shows that entry's own receipt text verbatim
    on the summary screen; all four doors are visible regardless of the Crate verdict; finishing
    or skipping calls `/api/onboarding/complete` exactly once and lands on the work page.
  </done>
</task>

<task type="checkpoint:human-verify" gate="blocking">
  <name>Task 6: End-to-end walkthrough and the full CI verification gate</name>
  <action>
    First, close out the source todo: edit
    `.planning/todos/pending/2026-09-26-submit-a-song-onboarding-questionnaire.md` to add a short
    note at the top stating it was implemented by this plan (date, plan path, and a one-line
    summary of the one deviation -- Q1 "it's done" stays in the work model with a taught
    next-step CTA rather than an automatic `vault_projects` write, per this plan's Context
    section), then move the file to `.planning/todos/done/` (create that directory if it does not
    exist yet) rather than deleting it.

    Then run the full CI `validate` sequence from `.claude/CLAUDE.md`'s Verification Gate, in
    order: `npm run security:migrations:verify`, `npm run typecheck:strict`, `npm run lint` (must
    be zero warnings), `npm test -- --runInBand`, `npm audit --omit=dev --audit-level=moderate`,
    `npm run audit:gate`. Do NOT run `npm run build` (dev server is live on :3000). Re-verify the
    working tree's pre-existing unrelated modifications/untracked files are unchanged before
    staging (list them explicitly in the SUMMARY, as `261004-pvr-PLAN.md`'s Task 2 did) and never
    `git add -A` -- stage only this plan's exact file list by name (including the todo's old and
    new paths). Commit on a new branch, push, open a PR against `main` (protected; direct pushes
    are rejected). Then pause for the human checkpoint below.
  </action>
  <what-built>
    The full "Submit a song" onboarding questionnaire: signup copy, the work-aware first-run
    welcome, the capture-first new-song route, the six-question sequence wired to real
    collaborator/split/AI-disclosure actions, and the four-doors summary screen.
  </what-built>
  <how-to-verify>
    1. On the PR's preview branch, sign up a fresh test account via
       `/signup?next=%2Fvault%2Fnew%2Fsong&intent=submit_song` (invite-gated -- use an invite
       token or an already-allowed email per the existing gate) and confirm the 'allowed' screen
       shows the private-vault promise copy.
    2. After confirming the account and following the email link, confirm you land on
       `/vault/new/song` and can hum or upload BEFORE any question appears; confirm "Skip for
       now" also works with nothing captured.
    3. Walk Q1/Q2/Q3/Q6, adding one named collaborator under Q2 and answering Q3 "Not yet" --
       confirm (by opening the work's split sheet, e.g. via the roster UI or a direct query) that
       both parties now hold equal shares, not 100%/0%.
    4. Answer the AI gate "Yes", file one entry through `AiEntryFlow` (e.g. a performance-mode
       vocal entry with a human source), and confirm the summary screen's Crate line matches the
       receipt `AiEntryFlow` itself showed moments earlier, word for word.
    5. Confirm all four doors are visible on the summary regardless of the Crate verdict; confirm
       "Done" takes you to `/vault/works/{id}` and that revisiting `/vault` no longer shows the
       first-run welcome banner.
    6. Visit `/vault` as a SECOND fresh first-time account, start a song via the plain `/vault/
       new` door (not this flow) manually, confirm nothing in that door changed.
  </how-to-verify>
  <resume-signal>Type "approved" or describe issues.</resume-signal>
</task>

</tasks>

<threat_model>
## Trust Boundaries

| Boundary | Description |
|----------|-------------|
| unauthenticated visitor -> signup | Unchanged -- the existing invite-only gate (`app/(auth)/signup/page.tsx`) still fully governs who can create an account; this plan adds only a copy branch on an already-authorized screen state. |
| new artist -> work/collaborator/split/AI-entry writes | Every write in this plan goes through an EXISTING, already-hardened, ownership-scoped endpoint (`POST /api/works`, `POST /api/collaborators`, `POST /api/works/[workId]/members(+/promote)`, `POST /api/works/[workId]/notes`, `POST /api/works/[workId]/ai-entries`, `PATCH /api/works/[workId]`). No new server-side write path is introduced by this plan. |
| `?intent=` query param -> rendered copy | A new client-side-only input, compared by exact-match allowlist (`=== 'submit_song'`) and never echoed into the DOM, a URL, or a header -- there is no string-interpolation or injection surface from this value. |

## STRIDE Threat Register

| Threat ID | Category | Component | Severity | Disposition | Mitigation Plan |
|-----------|----------|-----------|----------|-------------|-----------------|
| T-261004-sas-01 | Tampering | `?intent=` / `?next=` on `/signup` | low | accept | `intent` only toggles copy (exact-match compare, never interpolated); `next` is unchanged, pre-existing, already validated by `safeNext()` (same-origin-only, rejects protocol-relative/backslash tricks) -- this plan adds no new `next` handling logic. |
| T-261004-sas-02 | Elevation of Privilege | `POST /api/works/[workId]/members/[memberId]/promote` called from the new onboarding flow for the owner's own member row | low | accept | Pre-existing route, unmodified; its own `resolveWorkAccess(..., 'administer')` gate already requires the caller to hold administer tier on the target work, which a freshly-created work's owner always does by construction (`POST /api/works` grants it in the same transaction). This plan is a new CALLER of an existing, already-reviewed authorization path, not a new path. |
| T-261004-sas-03 | Information Disclosure | Collaborator rows created from Q2 with only a first name, before the person has any account | low | accept | Identical exposure to the existing `/api/works/[workId]/members`'s own "new collaborator" branch, which this plan calls unmodified -- not a new disclosure this plan introduces. |
| T-261004-sas-04 | Repudiation | The diary note written for Q3's "written"/"verbal" branches, asserting an agreement the product never independently verifies | medium | accept | Named explicitly, matching this repo's `label-integrity-funun` doctrine: the note is an ARTIST ATTESTATION, not a verified fact, and this plan's copy (pending Task 1) must say "per the artist" rather than implying Funūn confirmed anything. The note is stored on the immutable diary (migration 138's REVOKE), so it cannot be silently edited later to look more authoritative than it was when written. |
| T-261004-sas-05 | Denial of Service | Capture-step double-fire creating two `works` rows for one session (title-blur and mic-tap racing) | low | mitigate | Task 3 explicitly requires a guard flag/ref so `POST /api/works` fires at most once per flow instance; verified by the human checkpoint (Task 6, step 2) rather than left to chance. |

</threat_model>

<verification>
- `npx jest lib/onboarding/first-sign-in.test.ts` passes (Task 2).
- `npx jest lib/onboarding/submit-song-copy.test.ts` passes (Task 4).
- `npm run typecheck:strict` passes across all new/edited files, zero `any`.
- `npm run lint` passes with zero warnings (`--max-warnings=0`).
- `npm run security:migrations:verify` passes trivially -- no migration is added or touched by
  this plan; confirm `git diff --stat supabase/migrations/` is empty before committing.
- `npm test -- --runInBand` passes in full (no regressions in `/vault/new`, `AiEntryFlow`,
  `HumCaptureButton`, or any `lib/catalogue/*` test this plan does not touch).
- `npm audit --omit=dev --audit-level=moderate` and `npm run audit:gate` pass.
- Manual: Task 6's full walkthrough, including the two-account check that the plain `/vault/new`
  door is unaffected.
</verification>

<success_criteria>
- A fresh, invited artist can go from the Crate-CTA-style deep link to a real song in their
  private vault without ever being blocked by a question, and every question is skippable in
  practice, not just in copy.
- Q3's "Not yet" branch produces a verifiably equal-share living-draft split sheet, reusing
  `planWriterPromotion` -- never a new percentage computation.
- The AI-disclosure teaching on the summary screen is word-for-word the same receipt
  `AiEntryFlow` already produces elsewhere in the product.
- All four doors are visible in every Crate outcome, including ineligible.
- Zero new tables, columns, or migrations. Zero new server-side write endpoints.
- Zero lines changed in `app/(artist)/vault/works/[workId]/page.tsx`, `components/catalogue/
  WorkPage.tsx`, `WorkHeader.tsx`, `WorkRoster.tsx`, or `GuidingLine.tsx` -- no collision with
  261004-pvr or 261004-wrr/-wr2.
- Full CI validate-job gate is green; a PR against `main` is open.
- The three items left pending in Task 1 are resolved and recorded, not silently guessed.
</success_criteria>

<output>
Create `.planning/quick/261004-sas-submit-a-song-questionnaire/261004-sas-SUMMARY.md` when done.
</output>
