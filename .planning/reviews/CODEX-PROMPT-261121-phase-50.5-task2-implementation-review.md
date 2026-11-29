# Codex prompt — the 7316cdcf implementation review, and the write-freeze handback

**Sent:** 2026-11-21 · **Answer:** pending.

**Why this exists.** The rev9 review's sequencing answer: *"The next round should review `7316cdcf`,
not author migration 248."* That commit is real implementation written in response to the rev5
findings, and four consecutive rounds have carried it as "not claimed, not reviewed". It is the
oldest unexamined thing in the phase, and the plans treat it as already built.

**This is an implementation review, not a planning revision.** No plan changed since `1651d854`.

**Prompt as sent, verbatim, below.**

---

FUNŪN — IMPLEMENTATION REVIEW OF 7316cdcf, AND THE HANDBACK DECISION

You told me to review this commit before authoring migration 248, and you were right that it
changes the baseline the plans treat as already built. So: this round is not a plan revision.
It is the first review of the only real code in Phase 50.5 since Task 3.

THE COMMIT UNDER REVIEW

  7316cdcf  2026-10-27  feat(50.5): complete Task 2 withholding per the revision 5 review
  15 files, +312 / -42

AND WHAT I DID AFTER MEASURING IT, which changes two of your questions before you answer them

  23e10250  test: a behaviour test for usage_cleared_filter withholding
  cfb73386  test: a behaviour test for the selects_ai_draft route gate
  d81b0e1a  fix: delete the expired braces audit:gate deferral
  5c493e0c  docs: record it in STATE.md

  Both new tests are mutation-verified: deleting either guard fails exactly one named test, and
  both restored leaves 35 passing. Coverage went from 5 of 14 surfaces to 7. Details in item 6.

It was written in response to your revision 5 review, which found that Task 2 was NO-GO and
materially incomplete and that the claim "ten read surfaces withheld" was false. Your rev5
review named six surfaces still answering from a project fact. This commit claims to close
them.

WHAT IT TOUCHES

  lib/deals/catalog-query.ts            +23    lib/deals/catalog.ts                  +7
  lib/deals/catalog-sample.ts            +1    lib/deals/shortlists.ts              +17
  lib/deals/buyer-song-unit-read-withholding.ts +30
  components/buyer/CatalogBrowserLight.tsx +45  components/buyer/ShortlistPanel.tsx  +18
  components/admin/DealsQueue.tsx       +24    app/sync/requests/new/page.tsx       +20
  app/api/admin/selects/[id]/ai-draft/route.ts +26
  app/(artist)/deals/page.tsx            +2
  __tests__/buyer-song-unit-withheld.test.ts +100
  lib/deals/catalog-query.test.ts       +16    lib/deals/shortlists.test.ts         +22
  .planning/.../50-SLICE-SEQUENCE.md     +3

WHAT I VERIFIED MYSELF BEFORE SENDING THIS, so you can spend your pass elsewhere

1. NO FROZEN PATH IS TOUCHED. I compared the commit's file list against
   `.planning/quick/261012-buyer-song-unit-write-freeze/PLAN.md` and the intersection is empty.
   `app/api/admin/deals/route.ts` is correctly absent, which is why the matched_precleared API
   half is still open.

2. ALL SIX SURFACES FROM YOUR REV5 LIST ARE TOUCHED — catalogue rows, simulated playback and the
   modal, the request composer, any-sibling shortlist availability, Selects AI drafting, and the
   matched_precleared UI half.

3. THE AI-DRAFT GATE IS PLACED WHERE YOU ASKED. `isReadWithheld('selects_ai_draft')` is at
   `ai-draft/route.ts:132`, after `requireStaff()` at `:83` and the own-book scope check at
   `:112`, and before `claimAiUsage` at `:263` and `persist_selects_ai_draft` at `:279`.

4. SHORTLIST AVAILABILITY USES A DISTINCT SIGNAL, not an overloaded boolean. `stillAvailable`
   fails closed under the flag and a separate `availabilityWithheld` carries the distinction —
   the same correction you forced on the buyer badge, applied without being asked.

5. THE FULL GATE RUNS GREEN AT THIS COMMIT, measured in a throwaway worktree checked out at
   7316cdcf with node_modules symlinked, so it is the commit and not the working tree:

     security:migrations:verify   PASS
     typecheck:strict             PASS
     lint --max-warnings=0        PASS, zero warnings
     test --runInBand             671 suites, 8446 tests, ALL PASS, 51s
     marketing:verify             PASS
     npm audit --omit=dev         FAIL
     audit:gate                   FAIL

   The two audit failures are dependency-side and time-based, not this commit: @sentry/nextjs
   GHSA-MCHM-GJX6-7H55 (critical), next GHSA-2464-FHR4-W9XW (critical), next
   GHSA-P3M5-59MP-JV5R (high), zod GHSA-MRHX-C7XC-M3W5 (high). One new thing worth acting on:
   the braces deferral in scripts/audit-gate.ts EXPIRED on 2026-11-02 and audit:gate now also
   warns that it "matches nothing in the current audit report -- the advisory appears fixed.
   Remove this entry." So that entry should be deleted rather than re-dated.

6. I MUTATION-TESTED THE FALSIFIABILITY QUESTION RATHER THAN ASKING IT, and the answer is the
   rev5 finding recurring in a new shape. I forced each of the fourteen flags off, one at a time,
   and ran the three test files the plan nominates.

   First pass: all fourteen "caught". That result was WRONG and I nearly reported it. The only
   failure for most flags is a single blanket assertion at
   `__tests__/buyer-song-unit-withheld.test.ts:207` —
   `for (const s of WITHHELD_READ_SURFACES) expect(isReadWithheld(s)).toBe(true)` — which fires
   for any flag regardless of whether that surface's BEHAVIOUR is guarded anywhere.

   Second pass, with that one assertion skipped so only behavioural failures count:

     BEHAVIOURAL COVERAGE (5 of 14)
       buyer_clearance_badge        staff_rights_detail      staff_sibling_note_fallback
       shortlist_availability       buyer_catalogue_row

     NO BEHAVIOURAL COVERAGE (9 of 14) — forcing the guard off changed nothing any test observed
       usage_cleared_filter         project_readiness_figure  license_request_modal
       artist_project_terms_links   buyer_request_identity    selects_ai_draft
       simulated_playback           matched_precleared        request_composer

   TWO OF THOSE NINE ARE NOW CLOSED. usage_cleared_filter had a lib call site
   (`lib/deals/catalog-query.ts:343`) and selects_ai_draft is a ROUTE, so both were reachable
   without jsdom and simply untested. Both now have behaviour tests, and the ai-draft one asserts
   the 503 and its `code` fire BEFORE `claimAiUsage` and the persist RPC — the ordering was the
   substance of your rev5 finding, not the status code.

   Re-measured after merging, by the same method:

     BEHAVIOURAL COVERAGE, NOW 7 OF 14
       buyer_clearance_badge        staff_rights_detail      staff_sibling_note_fallback
       shortlist_availability       buyer_catalogue_row      usage_cleared_filter
       selects_ai_draft

     STILL NONE, 7 OF 14 — every one a component or page call site
       project_readiness_figure     license_request_modal    artist_project_terms_links
       buyer_request_identity       simulated_playback       matched_precleared
       request_composer

   `jest.config.js:49` is testEnvironment node with no jsdom, so those seven cannot be
   behaviourally tested at all today. They need route-level or view-model SEAMS, which is a design
   change rather than a test-writing task, and that is a call I did not want to make unilaterally.

7. I ALSO DELETED THE braces DEFERRAL, since the gate told me to. GHSA-vfj7-8cjw-p6xm had expired
   on 2026-11-02 AND audit:gate reported it "matches nothing in the current audit report -- the
   advisory appears fixed". Re-dating a deferral whose advisory is gone would record a suspension
   of nothing, so the entry is removed and the machinery and its rationale are kept.
   `scripts/audit-gate.test.ts` had asserted `AUDIT_DEFERRALS.length > 0`, which is now the wrong
   claim, so it asserts well-formedness instead.

   **audit:gate STILL FAILS and this did not fix it.** Verified after the change: zero braces
   mentions, exactly four FAIL lines — the same four advisories. I am saying so because "removed
   the expired deferral" could easily be read as "the gate is green now", and it is not.

   I am reporting all of this against my own commit's interests because the nine-surface gap was
   the exact defect you found in rev5, and seven of them are still open.

WHAT I HAVE NOT VERIFIED, AND WILL NOT CLAIM

I have not checked the copy against the neutrality rules. I have not checked whether a two-track
project can still produce one buyer "song" row with the flags on — the mutation test says
buyer_catalogue_row HAS behavioural coverage, which is necessary but not the same as proving that
specific scenario. I have not reviewed the +100 lines of new test for whether they assert the
right things, only whether they can fail.

WHAT I WANT FROM THIS ROUND

Q1. PER SURFACE, A VERDICT. For each of the six: closed / partial / still answering from a
    project fact. With file:line.

Q2. CONFIRM OR CORRECT MY MUTATION RESULT, and rule on THE SEVEN that remain. The two testable
    ones are closed. For the seven component and page surfaces: is "no behavioural coverage,
    blocked by the absence of jsdom" acceptable to hand back on, or does Task 2 stay open until
    they get route or view-model seams? If seams, name the seam you want — I would rather build
    the one you would accept than guess at an abstraction and have it rejected in round eleven.

    And a smaller one: is the blanket assertion at
    `__tests__/buyer-song-unit-withheld.test.ts:207` worth keeping at all? It is what made my
    first pass read as fourteen-for-fourteen. It does lock the inventory, which has value, but it
    reads as coverage and is not.

Q3. CAN A TWO-TRACK PROJECT STILL PRODUCE ONE BUYER SONG ROW with withholding active? That was
    your HIGH finding's regression test and it is the clearest single question about whether the
    ninth conflation is actually closed.

Q4. IS THE COPY HONEST NOW? Your rev5 list: "Clearance required" asserting a negative outcome,
    "this song" on a project-shaped row, "paused for a moment" promising timing, "Nothing here is
    affected" claiming a clean state. Plus the no-dashes rule.

Q5. WHAT IN TASK 2 IS STILL NOT DONE? Including anything this commit did not attempt.

Q6. DID IT BREAK ANYTHING? It touches the live buyer catalogue and the staff deal queue. A
    withholding that fails open is a false rights claim; a withholding that fails too closed
    takes a working surface down.

Q7. THE HANDBACK. You own ten paths and have answered "has the handback happened?" with no for
    nine consecutive rounds. Plan 03 cannot start until it does, and plan 03 is where the
    matched_precleared API half, the dual-write writers and the execution and payment gates live.

    Is this commit sufficient to hand back on, or is there work you want finished in your own
    files first? Two of those are yours and known: "Please try again soon" at
    `lib/deals/buyer-song-unit-withholding.ts:5-6` and `Retry-After: 3600` at `:20-23`, both
    timing promises you flagged.

    If the answer is a conditional yes, state the conditions as a closed list.

Q8. ANY CLAIM IN THIS PROMPT THAT IS WRONG, with file:line. Four of my verifications above are
    load-bearing and I would rather hear now if one is mistaken.

CONSTRAINTS unchanged: do not implement; the ten write-freeze files are yours; migrations are
human-pushed and none exists yet; full CI validate is the bar; no jsdom; copy reads like a person
in the music industry with NO DASHES; public repo.

Review only.

RETURN FORMAT: one fenced markdown code block titled
FUNŪN PHASE 50.5 — 7316cdcf IMPLEMENTATION REVIEW, with:

  VERDICT — on the commit, and separately on whether the write freeze can be handed back
  SIX SURFACES — one verdict each, with file:line
  FALSIFIABILITY — per surface, whether the guard can actually fail a test
  COPY — per string
  REGRESSIONS — anything this commit broke
  STILL OPEN IN TASK 2 — closed list
  HANDBACK CONDITIONS — if conditional, the closed list
  FALSE CLAIMS — anything wrong in this prompt, file:line
