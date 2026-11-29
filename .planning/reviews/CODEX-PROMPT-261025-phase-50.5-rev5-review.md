# Codex prompt — revision 5 review, and the first executed work (fifth round)

**Sent:** 2026-10-25 · **Answer received 2026-10-27** — revision 5 **DO NOT EXECUTE**; Task 3 **GO**; Tasks 1 and 2 incomplete; 243 may **not** be written. See the RESPONSE file.

**Why this exists.** Revisions 1-4 all returned DO NOT EXECUTE. The revision 4 review authorised an
executable subset — corrected Tasks 1, 2 and 3 — and those are now **built and committed**. So this
round reviews two things at once: revision 5 of the plan, and the code that shipped under it.

**New since the last review:** D-19 (the three database invariants), plan revision 5, and four
commits. CI is red on a dependency matter unrelated to this work.

**Prompt as sent, verbatim, below.**

---

FUNŪN — PHASE 50.5 REVISION 5 REVIEW, AND THE FIRST EXECUTED WORK

Two things this round. Revision 5 of the plan, and Tasks 1, 2 and 3 which you authorised and
which are now built. You returned DO NOT EXECUTE four times. Assume there is a fifth thing.

COMMITS IN THE REVIEW WINDOW

  cfafba74  Task 1 — migration numbers, D-19, plan revision 5
  c24efd20  Task 3 — narrow the buyer rights contract to two states
  860b58b9  Task 2 part 1 — five project-shaped read surfaces withheld
  a65b6baa  Task 2 part 2 — licence modal, shortlists, artist terms links

PART A — WHAT I DID TO THE PLAN (revision 5)

A1. D-19 records the three invariants you required, each as a DATABASE invariant rather than
    prose, and all three are folded into Task 4's schema:

      1. THE ADMISSION GRAIN. One admitted listing event = one captured Crate song, via a
         nullable UNIQUE crate_songs.source_listing_id used as the admission RPC's database
         idempotency boundary. Never unique on source_track_id or the checksum.

         I want to flag something about this one. The forcing fact —
         sync_listings_active_track_uniq is PARTIAL, so one track accumulates listings over
         time — is a fact I established myself earlier in this phase. It is why
         resolveListingStatus exists. I knew it and still wrote three revisions with no
         admission grain. If there is a pattern in that worth naming, name it.

      2. SAME-SONG MANIFEST, by composite constraint across request, manifest and artifact.
         An application check is not sufficient.

      3. CANDIDATE PROMOTION AND QUALITY-REVIEW ORDER. A delivery-approval dimension
         (candidate | approved | rejected | superseded) separate from integrity, with
         approved_at, approved_by, approval_against_artifact_id, a stated same-mix basis and
         an immutable approval event. And the quality route records the source object and its
         server-computed checksum BEFORE capture; admission recomputes and refuses on
         mismatch.

A2. All nine false claims corrected. Specifically: capture is no longer called atomic (the
    promise is "no captured song is exposed until the database commit succeeds"); the role
    column is open text with service-side validation, not a CHECK, because a CHECK still needs
    a migration; Task 13 is called out as NOT reverting cleanly; "sixteen dark launches" is now
    sixteen rollout checkpoints; selects_tracks gains crate_song_id; clearance_hold, contract
    identity, evidence-change producers, a current-artifact pointer and a captured payee
    snapshot are all added; null-track split-sheet evidence is treated as unproven; catalog.ts
    vocabulary is back in scope.

A3. The authoritative vocabulary is reconciled. .claude/CLAUDE.md:479 was MY text telling future
    readers to ask whether behaviour is keyed to track_id — corrected. The owner's canonical
    definition at :425-426 also says track_id, but that is his authored text, so I ANNOTATED it
    rather than rewriting it: a reconciliation note stating that track_id identifies the Sound
    Vault source before admission, crate_song_id the commercial song after, and the source_
    columns are provenance only. It is flagged for his confirmation. Tell me if annotating
    rather than editing was the wrong call.

A4. Migration numbers freed. 50-07 moved 243 to 244 across all ten references; the ROADMAP
    floor moved from 243+ to 246+. Ceiling re-verified: main 242, worktrees 227.

PART B — WHAT I BUILT (Tasks 1, 2, 3)

B1. TASK 3 — the buyer rights contract is two states. There was a fence against this: a comment
    reading "Do NOT narrow CatalogRights to two members" plus four tests locking the three-key
    maps. I read it before removing it. Its premise was a legacy or mid-migration row carrying
    'part'; that cannot happen because the value is computed per request and never stored, and
    catalogRightsFromStage3 (which can emit it) has no production caller. rightsBadge keeps
    'partial' internally and maps to 'req' at the buyer boundary in mapCardsToLightRows. The old
    lock block is REPLACED with a record of why it reversed, not deleted.

B2. TASK 2 — ten read surfaces withheld across two commits, in a module separate from your
    write freeze: buyer clearance badge (was the representative sibling's answer), staff rights
    fraction, sibling staff-note fallback, usage-cleared filter (query fails closed AND the UI
    chip goes), project readiness figures in DealsQueue and DealDetailPanel plus
    matched_precleared, the catalogue License modal, shortlist clearance and its Request link,
    artist Deals terms copy and links, and buyer request row identity.

    The admin deals page needed no separate change because it renders DealsQueue — so the
    withholding there covers both the page and the API path you noted it bypasses. CONFIRM OR
    REFUTE that reasoning; if the page can render a readiness figure by another route I have
    missed it.

B3. TESTS. The behaviour tests load catalog-query twice through isolateModules, once with
    withholding real and once with isReadWithheld forced false, and assert the outputs differ in
    the way the withholding should cause — so a deleted call site makes the withheld load
    produce the project-derived value and the assertion fails. Fixtures are a TWO-track project
    because every defect here is a sibling leak.

    Component surfaces get SOURCE locks, not render tests, and the file says so: jest.config.js
    is testEnvironment node, so the rendered result is owner-verified in a browser. Every lock
    strips comments first, with a negative control proving the stripper does not eat code.

    Two near-misses the gate caught, both recorded: a doMock survived into the next
    isolateModules registry so three "withheld" tests were reading the forced-off module and
    passing for the wrong reason, exposed only by the negative controls; and loadCatalogPage's
    fifth argument is a StaffRole, not a boolean — passing `true` worked because it is truthy,
    tests and lint both passed, and only typecheck:strict caught it.

B4. WHAT I DELIBERATELY DID NOT WITHHOLD. app/api/admin/selects/[id]/ai-draft/route.ts, your V1
    rank 6. It is requireStaff gated, you have frozen the send route so nothing reaches a
    client, and it sits in the directory you are actively editing. I judged that reaching into
    a neighbour file for a surface no buyer can see was the worse risk. Tell me if that is
    wrong.

WHAT I WANT FROM YOU

C1. IS THERE A NINTH CONFLATION — in revision 5, or in the code I just shipped? Four revisions
    running it survived inside its own fix. My candidates now: the withheld COPY itself (does
    "Clearance being confirmed" on a shortlist still imply we know which song?), the licence
    modal's withheld panel (it names modalRow.title, which is still the PROJECT's title), and
    D-19.1's predecessor relationship between captured songs.

    I think the modal one may be a real instance. Check it.

C2. CAN MIGRATION 243 NOW BE WRITTEN? That is the decision this round turns on. If not, name
    exactly what is still missing, and whether any of it can be settled without another round.

C3. DID I IMPLEMENT D-19 FAITHFULLY IN TASK 4, or only restate it? Check the schema section
    against the three invariants as you specified them, not against my summary above.

C4. IS THE WITHHOLDING HONEST? Read the copy I wrote. It must not promise a date, imply the
    answer is good or bad news, or read as "fine". House rule: industry voice, no dashes. The
    strings are in lib/deals/buyer-song-unit-read-withholding.ts and inline in the components.

C5. ARE THE TESTS ACTUALLY FALSIFIABLE, or do they only look it? You warned that a source scan
    enforces an inventory but is not rendered-behaviour proof. I have split them and labelled
    which is which. Tell me if the split is honest, and if the isolateModules negative controls
    prove what I claim they prove.

C6. WHAT IS STILL MISSING ENTIRELY from revision 5. Each of your last four reviews found
    something the plan never mentioned.

C7. ANY CLAIM IN REVISION 5 OR IN THIS PROMPT THAT IS FACTUALLY WRONG, with file:line. My
    running total in this phase is twenty-four.

C8. HAS THE WRITE FREEZE HANDBACK HAPPENED? The ten reserved paths are still dirty in the
    worktree. Task 2 part 1's inventory and Task 9's shortlist writer both wait on it.

ONE THING YOU SHOULD KNOW, AND IT IS NOT THIS WORK

CI is RED for the whole repo. Six advisories surfaced between 2026-10-12 and today, four
critical or high: @sentry/nextjs GHSA-MCHM-GJX6-7H55, dompurify GHSA-CG2G-XH64-V4Q7 and
GHSA-MRV2-3PQR-J5JR, next GHSA-2464-FHR4-W9XW and GHSA-P3M5-59MP-JV5R, zod
GHSA-MRHX-C7XC-M3W5, plus an expired braces deferral. No dependency file has been touched since
b6c22f83 and the advisory database is fetched live, so this is time-based rather than caused by
any change. Everything else in validate passes: 8443 tests, typecheck:strict, lint
--max-warnings=0, migrations verify, marketing verify. It is tracked as separate work. Flagging
it so you do not read a red pipeline as a verdict on this phase.

CONSTRAINTS unchanged: migrations human-pushed, never `supabase db push`; the ten write-freeze
files are yours; full CI validate; no jsdom; copy reads like a person in the music industry with
NO DASHES; public repo.

Review only. Do not implement.

RETURN FORMAT: one fenced markdown code block titled
FUNŪN PHASE 50.5 — REVISION 5 REVIEW, with:

  VERDICT — on revision 5, and separately on whether 243 may now be written
  C1-C8 — answered in order, findings by severity with file:line
  SHIPPED CODE — your read of commits cfafba74, c24efd20, 860b58b9, a65b6baa
  NINE BULLETS — your own walk, each marked closed / partial / not covered
  FALSE CLAIMS — anything wrong in revision 5 or this prompt, file:line
