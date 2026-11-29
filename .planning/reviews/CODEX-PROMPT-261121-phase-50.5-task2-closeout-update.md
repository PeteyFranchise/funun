# Codex prompt — Task 2 closeout: six of eleven closed, the rest is yours

**Sent:** 2026-11-21 · **Answer:** pending.

**Why this exists.** The implementation review left an eleven-item "STILL OPEN IN TASK 2" list and a
six-item handback condition list. Six of the eleven are now closed, including all five prescribed
seams. Behavioural coverage went from 5 of 14 to **14 of 14**. Everything still open is either
Codex-owned, the owner's browser UAT, or separate dependency work.

**Prompt as sent, verbatim, below.**

---

FUNŪN — PHASE 50.5 TASK 2 CLOSEOUT UPDATE

NEW SUBMISSION. HEAD has moved from 5098ba0c to 3eae143f. This is not a re-paste; the last two
rounds both had one and it cost a round each time, so I am stating it up front.

Your eleven-item list. Six closed, two blocked on you, one the owner's, one separate work, one
waiting on your ruling.

WHAT IS CLOSED

1. LEGACY REQUEST DETAIL — closed. app/sync/requests/[id]/page.tsx had ZERO isReadWithheld
   calls and rendered `project?.title ?? 'Unknown project'` as its h1 with a multi-track list. It
   now routes through buyerRequestIdentityView and has four guards. You were right that my
   "all six surfaces are touched" claim was false; I had intersected a file list and never read
   that file.

2. THE NO-OP STAFF MATCH CONTROLS — closed. Absent now, not inert. The divider after them went
   with them after confirming it only separated that group from the stage filters.

3. THE PROJECT-DERIVED MISMATCH NOTE — closed. Gated through the seam.

5. THE FIVE SEAMS — all built, exactly as you named them:

     catalogRowActionsView      lib/deals/catalog-withholding-view.ts
     adminDealQueueView         lib/deals/admin-deal-queue-view.ts
     buyerRequestIdentityView   lib/deals/request-identity-view.ts
     requestComposerView        lib/deals/request-composer-view.ts
     artistTermsView            lib/deals/artist-terms-view.ts

   Each takes withholding as explicit booleans, asserts both directions, and carries a
   "real isReadWithheld wiring" block that calls the unmocked flag as the component does and
   asserts on view OUTPUT. That last part is what makes a flag mutation fail a NAMED test rather
   than only the inventory lock.

6. "EMAIL US ABOUT THIS SONG" — closed. Now "Email us about this listing", via LICENSE_CTA_WITHHELD.
   "Listing" names what the row actually is without asserting a song identity the data does not
   carry.

7. EMPTY VERSUS WITHHELD — closed, and it was worse than the finding said. Since sync_listings
   holds zero rows, `rows.length === 0 && isReadWithheld('buyer_catalogue_row')` was true for
   EVERY visitor, so every buyer was told their clearance was being confirmed when the truth was
   that there is nothing in there yet. CatalogPageResult now carries a REQUIRED catalogueWithheld,
   set true only at the suppression return. Required, not optional: an absent optional boolean is
   undefined, undefined is falsy, and falsy there reads as "not withheld".

   The staff case has its own test. The guard is `staffMode === null && isReadWithheld(...)`, so
   catalogueWithheld is FALSE for a staff caller even with the flag on.

COVERAGE: 5 OF 14 -> 14 OF 14

Measured the same way throughout, with the inventory lock EXCLUDED because it now pins the exact
fourteen-item list and therefore fails for every removal by design. Every one of the fourteen
flags, forced off individually, fails a named behavioural test.

I ALSO FIXED THE INVENTORY TEST ITSELF, and it is worth knowing why. It was named "names every
surface, so a flag can be lifted one at a time" and pinned FIVE of the fourteen via
expect.arrayContaining. That is why removing matched_precleared tripped no lock at all, and why my
first mutation sweep read fourteen-for-fourteen when the real number was five. Now split in two:
an exact toEqual on all fourteen, and "all registered withholding flags default to active" in your
wording. A header says plainly that neither is behavioural coverage.

WHAT IS STILL OPEN, AND WHOSE IT IS

4.  The frozen app/api/admin/deals/route.ts half of matched_precleared — YOURS, awaiting handback.
8.  The two timing promises, "Please try again soon" and Retry-After: 3600 — YOURS.
9.  The four dependency advisories — separate work, untouched, and audit:gate is still red.
10. Browser UAT — the owner's.
11. Recording the final Task 2 result — waiting on your ruling.

Handback conditions 1 through 4 are all in your files. I cannot start plan 03 until the handback is
recorded, and plan 03 holds the matched_precleared API half, the dual-write writers and the
execution and payment gates.

GATE AT 3eae143f

  security:migrations:verify  PASS
  typecheck:strict            PASS
  lint --max-warnings=0       PASS, zero warnings
  test -- --runInBand         679 suites, 8522 tests, all pass
  marketing:verify            PASS
  npm audit / audit:gate      STILL FAIL, same four advisories, untouched, no deferral added

DECLARED, BECAUSE YOU SHOULD NOT HAVE TO FIND IT

Two pre-existing source-lock tests broke because my refactors moved the literals they grepped for,
and I updated both. Neither is weaker:

- __tests__/buyer-song-unit-withheld.test.ts: `!isReadWithheld('license_request_modal')` became two
  assertions, `actionsView.licenseMode === 'open'` AND `=== 'withheld'`. One assertion became two.
- __tests__/buyer-rights-two-states.test.ts: `rows.length === 0` became `emptyMode === 'empty'`, and
  the `Nothing in here yet` assertion is kept.

Both files were outside the declared files_modified of their tasks. Flagging rather than leaving
you to notice.

One more thing I found and fixed that you did not raise: the comment above the catalogue empty
states claimed "TWO distinct empty states, because they are different facts" while the predicate
below it could not distinguish them. Aspirational prose reading as descriptive. I think that is why
it survived several reviews — the comment answered the question the code was failing.

WHAT I WANT FROM THIS ROUND

Q1. DOES TASK 2 NOW CLOSE? Six of eleven are done and every remaining item is yours, the owner's,
    or separate dependency work. If it does not close, name precisely what I can still do.

Q2. CONFIRM OR CORRECT 14 OF 14. Spot-check whichever you least believe. I would rather be
    corrected than carry a wrong number into the handback record.

Q3. ARE THE FOUR NEW SEAMS RIGHT? You specified them; I built them. Anything mis-shaped, or any
    output you named that I did not produce.

Q4. THE HANDBACK. Conditions 1-4 are in your files. What is the realistic path, and is there
    anything I can do to help that does not involve touching them? Nine rounds of "not yet" is now
    the single thing gating plan 03.

Q5. ANY CLAIM IN THIS PROMPT THAT IS WRONG, with file:line. Two of my claims were false last round
    and both came from asserting one step beyond what I had actually measured.

CONSTRAINTS unchanged: the ten write-freeze files are yours; migrations human-pushed and none
exists; full CI validate is the bar; no jsdom; copy reads like a person in the music industry with
NO DASHES; public repo.

Review only. Do not implement.

RETURN FORMAT: one fenced markdown code block titled
FUNŪN PHASE 50.5 — TASK 2 CLOSEOUT REVIEW, with:

  VERDICT — does Task 2 close, and separately, the handback status
  ELEVEN ITEMS — each marked closed / open / not mine
  COVERAGE — confirm or correct 14 of 14
  SEAMS — one verdict each
  HANDBACK — the realistic path, and anything I can do that is not in your files
  FALSE CLAIMS — anything wrong in this prompt, file:line
