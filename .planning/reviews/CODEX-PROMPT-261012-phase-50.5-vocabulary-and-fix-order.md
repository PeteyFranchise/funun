# Codex prompt — Phase 50.5: owner vocabulary correction + fix order for the whole defect block

**Sent:** 2026-10-12 · **OVERTAKEN BY EVENTS — no direct answer, and none now needed.**

> Sent, but Codex replied instead with the clearance-states correction and then the full
> revision 3 review, which together superseded most of this. Its PART 2 fix order was replaced by
> that review's 16-step deployment sequence, and Codex began implementing the write freeze itself.
> **Two parts were never answered and were carried forward** into
> `CODEX-PROMPT-261012-crate-capture-which-file.md`: the **sweep** for container-framing in words
> (question E), and the **replacement wording for the plan's canonical contract line** (question B).
> Nothing else here is outstanding.

**Why this exists.** Three things arrived together, and the third (D-16) governs the other two. (1) The owner caught me describing a song by its
container again — *"what are you talking about when you say release? What does the release have to
do with licensing a song? you keep making this mistake."* That is D-13 stated to me for the fourth
time. (2) He then said to send Codex the entire block of defects from the revision 2 review **and
have it fix them**, not review them again. So this is one handoff: a vocabulary correction that
must be settled before revision 3 is written, and a fix order for every finding.

**Status change.** The previous three Codex rounds were review-only. This one authorises code. The
migration remains human-pushed under the house rule — Codex writes the SQL, the owner applies it.

## Claims in this prompt, by how they are known

| # | claim | status |
|---|---|---|
| 1 | `vault_projects.type` is `single \| snippet \| ep \| album \| unreleased` — two of five are not releases | **VERIFIED in source**, `types/index.ts:79-85` |
| 2 | the word "release" appears **zero** times in `50.5-01-PLAN.md`; the slip was in my chat summary, and the plan's own contract line says `project = grouping/navigation/ownership/display` (`:29`) | **VERIFIED in source**, grepped |
| 3 | every revision 2 finding reproduced below | **VERIFIED in source** 2026-10-12 — see the verification table in `CODEX-RESPONSE-261012-phase-50.5-revision-2-review.md`; I checked each and found no error |
| 4 | the preflight was CLEAR at 2026-10-11T23:15Z | **REPORTED**, point-in-time, must be re-run before any push |

**Prompt as sent, verbatim, below.**

---

FUNŪN — PHASE 50.5: OWNER VOCABULARY CORRECTION, AND A FIX ORDER FOR THE WHOLE BLOCK

Two parts. Part 1 must be settled before Part 2 is written, because Part 1 decides what the
song row and the plan's canonical contract are allowed to say. Answer both in ONE block.

Repo context you already have: you reviewed 50.5-01-PLAN.md twice and returned DO NOT EXECUTE
both times. Revision 2 is commit 2c5acf7b. Your revision 2 review is archived at
.planning/reviews/CODEX-RESPONSE-261012-phase-50.5-revision-2-review.md.

═══════════════════════════════════════════════════════════════════════════
PART 0 — NEW OWNER DECISION D-16, WHICH GOVERNS EVERYTHING BELOW
═══════════════════════════════════════════════════════════════════════════

Arrived after your revision 2 review. It supersedes part of your BLOCKER 4 and changes the
shape of the migration, so read it first.

THE OWNER, 2026-10-12:

  "Once a song gets entered into The Crate, the artist should not be able to tamper with it.
   The Crate is the sync catalogue and is for clients to browse to license songs, and for our
   staff to share the songs with clients in selects, and things of that nature."

My first reading was wrong and he corrected it:

  "We are talking about The Crate, not the artist's own Sound Vault"

I had gone looking through the artist's vault for write paths to lock. Wrong direction. The
Sound Vault is the artist's workspace and stays theirs. The thing that must not change is THE
CRATE'S RECORD OF THE SONG.

WHAT IS ACTUALLY THERE TODAY — verified in source 2026-10-12.

The Crate is not a catalogue. It is a live window into the artist's workspace. sync_listings
(096:29-52) stores workflow only: status, entry_source, the blanket agreement document,
rejection and removal reasons, eight timestamps. It stores NO SONG CONTENT — no title, no
descriptors, no record of which audio was admitted. Every fact on a Crate card is fetched
through track_id off the artist's live working row at page-load time.

  - artist replaces the audio (tracks/[trackId]/audio/route.ts,
    .../audio/complete/route.ts) -> the Crate song becomes a different recording, silently,
    and the staff quality verdict (quality/route.ts:100-101, reviewer and timestamp only)
    still reads as current
  - artist edits title or metadata (tracks/[trackId]/route.ts) -> the card changes under the
    buyer
  - artist deletes the folder (vault/[projectId]/route.ts:190-196, no guard) -> ON DELETE
    CASCADE removes the listing (096:31-32, cascading on BOTH vault_project_id and track_id),
    the licence request rows (081:128) and the Selects entries (111:102)

None of the four artist write paths consult sync_listings. Zero mentions. There is no
single-track DELETE route; deletion happens at the folder. So a song can leave a live deal,
and leave a client's Selects, because an artist tidied up a folder.

THE RULE. Admission CAPTURES the song. The Crate holds its own record of what was admitted,
and that record is what clients browse, what staff put into Selects, and what a licence is
written against. The artist keeps working in their Sound Vault and it does not reach in.

  - a Crate card is never rendered by dereferencing a live tracks row for its content
  - a vault edit or deletion never silently alters or removes a Crate song, a licence request,
    or a Selects entry; withdrawal is an explicit recorded act using the statuses that already
    exist (withdrawn, removed), not a side effect of a cascade
  - "invalidate the review when the audio changes" is the weaker version of this and is
    SUPERSEDED. It still treats the vault row as the source and patches the symptom. That was
    your BLOCKER 4 prescription; D-16 replaces it.

WHAT D-16 DOES NOT MEAN. The artist is not locked out of their own work — nothing here
restricts the Sound Vault. The Crate record is not frozen forever — corrections and
withdrawals must remain possible, and become explicit attributable acts rather than fields
that quietly differ from what a buyer licensed. And it is not a rights claim: capturing what
was admitted is accuracy and provenance, and grants Funūn nothing it did not already have
under the blanket agreement.

THE ONE OPEN QUESTION, WHICH IS THE OWNER'S AND NOT YOURS OR MINE. What capture means for the
AUDIO. Capturing facts — title, descriptors, clearance evidence as of admission, and which
file was admitted — is straightforward. Whether The Crate holds ITS OWN COPY of the master, or
a PINNED REFERENCE to a specific immutable file version, is a storage decision with cost and
provenance consequences. The rest of the design does not depend on the answer; the migration
does. DO NOT GUESS IT. Lay out the two options with their consequences and let him choose.

WHAT D-16 CHANGES IN PART 2. It is schema work in the SAME migration as the song unit. It
interacts with BLOCKER 1 — a licence request must point at the captured Crate record, or the
deal still dereferences a mutable vault row. The cascade deletions are now a defect to
re-point, not merely to document. And trackExposure's audio check becomes a statement about
the captured artifact, which is what your Task 7 split was reaching for.

═══════════════════════════════════════════════════════════════════════════
PART 1 — THE OWNER'S CORRECTION
═══════════════════════════════════════════════════════════════════════════

MY MISTAKE, VERBATIM. Summarising your revision 2 review to the owner, I wrote:

  "Opens a form with a checkbox beside every other song on the release, and sends all the
   ones you tick."

  "If there's no note on the song being reviewed, the screen shows a note written about a
   different song on the same release."

THE OWNER'S CORRECTION:

  "again, what are you talking about when you say release? What does the release have to do
   with licensing a song? you keep making this mistake."

He is right twice over.

First: nothing. A release has no bearing on licensing a song. The songs in that checkbox list
are not "other songs on the release" — they are unrelated songs that happen to sit in the same
Sound Vault folder, and that folder is not part of the licensing question. Describing them by
their container is how the container keeps getting back into the answer, and I did it while
explaining a review whose entire subject was that I keep doing it.

Second: "release" is factually wrong about the container. vault_projects.type is one of
single | snippet | ep | album | unreleased (types/index.ts:79-85). Two of the five are not
releases. "The same release" asserts something untrue about the folder before it even reaches
the song.

ANSWER A-E.

A. Does a buyer-facing song row need a project title or project id AT ALL? Your prescribed row
   shape in the revision 2 review keeps both — projectId as "grouping context only",
   projectTitle as a "separate grouping label". A music supervisor is licensing one recording.
   What decision of theirs is improved by knowing which Sound Vault folder it sits in? If the
   honest answer is "none", then projectTitle on the buyer row is the SEVENTH instance of the
   conflation surviving inside its own fix — the same failure you found in revision 1's
   shortlist table and revision 2's request table, this time in your own prescription. Say so
   plainly if that is what it is.

B. Is "display" defensible in my canonical contract line (50.5-01-PLAN.md:29,
   "project = grouping/navigation/ownership/display"), or is that word the hole the project
   climbs back through? Ownership and navigation I can defend as internal lookup. "Display"
   reads as permission to put it on a buyer's screen.

C. "Release genre" as a buyer-facing label — your revision 2 review offered it as an option.
   Is that acceptable, or does labelling a wrong field honestly just make it legible instead
   of removing it? My instinct is that a genre which is not the song's genre should not be
   shown to someone choosing a song, however it is labelled. Tell me if I am over-correcting.

D. Where does the project legitimately belong on a buyer or staff surface, if anywhere? Give
   an explicit, short, defensible list rather than my vague four-word version, because every
   vague version of this sentence has produced another instance. If the list is empty for
   buyer surfaces, say it is empty.

E. Sweep for the same framing IN WORDS, not just in schema: any comment, label, variable name,
   copy string, type name or doc line that describes a song by its container, or calls a
   vault_project a "release" when it may be a snippet or an unreleased work. The
   license_request_tracks comment you cited — "one request equals one project, many tracks" —
   is the archetype: the conflation was written in prose first and built second. Cite
   file:line.

Then give the exact replacement wording for 50.5-01-PLAN.md:29.

═══════════════════════════════════════════════════════════════════════════
PART 2 — FIX THE BLOCK
═══════════════════════════════════════════════════════════════════════════

The owner's instruction: fix these. Not re-review them. Everything below is from your own
revision 2 review and I verified each one in source — I found no error in your review.

HARD CONSTRAINTS, not preferences:

  1. MIGRATIONS ARE HUMAN-PUSHED. Write the SQL. Never run `supabase db push`. The owner
     applies it after re-running scripts/preflight-buyer-song-unit.mjs — the CLEAR verdict from
     2026-10-11T23:15Z is point-in-time and does not authorise a push today.
  2. NOTHING MAY DEPLOY INTO AN INCOMPATIBLE STATE. You established that old and new shapes are
     incompatible in both directions. A single branch that fixes everything at once recreates
     exactly the outage you warned about. Sequence the work so every intermediate deploy is
     safe, and say explicitly which commits may ship alone and which must ship together.
  3. H-2 FENCE: I may not edit lib/selects/ or app/selects/. You own those. The Selects send
     guard is therefore yours to write, not mine.
  4. CI VALIDATE must pass in full: security:migrations:verify, typecheck:strict,
     lint --max-warnings=0, marketing:verify, test --runInBand, npm audit, audit:gate.
     `npm run build` is NOT part of it.
  5. NO JSDOM (jest.config.js:49 testEnvironment node). Do not write tests that claim to
     observe rendered interaction. Split automated from owner-verified, as you prescribed.
  6. COPY RULE: user-facing strings read like a person in the music industry, never corporate,
     and contain NO DASHES. Standing owner rule.
  7. PUBLIC REPO. Nothing sensitive in commits.

THE BLOCK, as you listed it:

BLOCKER 1 — the request is the sixth conflation.
  track_id NOT NULL directly on license_requests; composite FK
  license_requests(vault_project_id, track_id) → tracks(project_id, id); retire
  license_request_tracks for the one-song model; every reader, response, notification, deal
  queue, metric, execution gate and contract link moved to direct song identity. Note the
  compensating-delete window at buyer/requests/route.ts:123-155 and admin/deals/route.ts:225-255.
  Note also tracks has NO composite unique today (id is PK at 001:116, project_id a plain FK at
  :117), so UNIQUE (project_id, id) must be added first for the FK to have a target.

BLOCKER 2 — withholding misses the live catalogue request path.
  CatalogBrowserLight.tsx:750-775 (checkbox per sibling), request-payload.ts:67-82
  (track_ids array, errors only on zero), and both writers buyer/requests/route.ts:24-28 and
  admin/deals/route.ts:127-133 accept one-or-more. Exactly one track at both server boundaries,
  persisted directly on the request.

BLOCKER 3 — the rollout decision cannot stay open. Your four-step expand/contract:
  disable the actual write routes (not links) → expand migration → deploy song-safe code →
  contract migration. The incompatible writer is POST /api/buyer/shortlists:62-84. Seven
  app/lib files read project_license_terms: vault/[projectId]/rights/page.tsx,
  api/admin/deals/route.ts, api/buyer/requests/route.ts, api/vault/[projectId]/licensing/route.ts,
  lib/deals/catalog-query.ts, lib/deals/catalog.ts, lib/deals/schema.ts.

BLOCKER 4 — SUPERSEDED BY D-16, re-scope it.
  quality/route.ts:100-101 records only reviewer and timestamp. Your prescription was to store
  the reviewed audio path on the listing and invalidate on change. Under D-16 the verdict binds
  to the CAPTURED artifact and there is nothing to invalidate, because the vault row is no
  longer the thing a buyer hears. Re-scope accordingly, and say if you think D-16 is the wrong
  call here. Still relevant: tracks/[trackId]/audio/route.ts:86-104 and
  tracks/[trackId]/audio/complete/route.ts:35-75 must stop reaching The Crate at all.

HIGH — the seven withholding holes:
  (1) shortlists.ts:163-227 + ShortlistPanel.tsx:80-99 sibling availability and first-sibling
      clearance; (2) DealDetailPanel.tsx:126-164 + admin/deals/[id]/page.tsx:34-68;
  (3) admin/deals/page.tsx:41-73 queries directly and bypasses the API route;
  (4) catalog-query.ts:533-539 sibling staff-note fallback; (5) artist deals/page.tsx:104-113 +
      ArtistDealsList.tsx:116-122 project-terms copy and links; (6) OrgRequestDashboard.tsx:99-108
      + buyer/requests/[id]/route.ts:4-39 project-titled rows and project-keyed API;
  (7) selects/[id]/send/route.ts:18-86 still callable — needs a real server-side guard (yours).

HIGH — the catalogue row contract: buyer/catalog/route.ts:34-50 page numbers;
  catalog-sample.ts:52-71 project id, project title, vault_projects.genre, and
  versions = sibling count; CatalogBrowserLight.tsx:55-76 row carries a project and a track
  array; :718 Load More has no handler. The row shape you prescribe is subject to Part 1 A and C.

HIGH — track_license_terms needs RLS, grants, owner lookup through the track, artist GET/PATCH,
  an authoring surface, type renames, and a decision on whether commercial terms stay withheld
  until counsel answers.

D-16 — the cascades. sync_listings cascades on BOTH vault_project_id and track_id
  (096:31-32); license_request_tracks.track_id (081:128); selects_tracks.track_id (111:102).
  Under D-16 none of these may silently delete a Crate record, a live request, or a Selects
  entry. Re-point them. vault/[projectId]/route.ts:190-196 deletes with no guard at all.

HIGH — the test split, your five points, including --runTestsByPath with quoted paths for
  bracketed routes.

MEDIUM — terms-match default: exact track_id match eligible; explicit instrument-to-track
  association eligible; shared project only NO MATCH; missing or ambiguous NO MATCH. Automatic
  matching stays withheld until encoded and tested.

WHAT I WANT BACK

Do the work you can do safely under the constraints, and tell me precisely what you did. Where
a decision is the owner's (the migration push, any copy he should approve, anything counsel
gates), stop and name it rather than guessing. Where something cannot be fixed without a
decision from Part 1, say which Part 1 answer it depends on.

If anything in this prompt is wrong about the codebase, correct it — I have been wrong eight
times in one plan and twice about things I claimed to have verified.

RETURN FORMAT: one fenced markdown code block titled
FUNŪN PHASE 50.5 — VOCABULARY + FIX ORDER, with exactly these sections:

  PART 0 — D-16: the capture design, the two audio options with their consequences and a
           recommendation, and what it changes in your BLOCKER 4 and BLOCKER 1
  PART 1 — A, B, C, D, E answered in order
  CONTRACT LINE — the exact replacement text for 50.5-01-PLAN.md:29
  SWEEP — container-framing instances found in words, file:line
  FIX ORDER — the numbered deploy-safe sequence; for each step: what changes, which files,
              whether it may ship alone or must ship with another step, and what proves it
  DONE — what you actually changed, file by file, with the commit if you made one
  NOT DONE — what you did not touch and why (owner decision, counsel, H-2, needs a Part 1 answer)
  MIGRATION SQL — written not applied, with the must-fail and must-succeed probes the owner runs
  CORRECTIONS — anything in this prompt that is wrong about the codebase, file:line
  RISKS — what could still go wrong, ranked
