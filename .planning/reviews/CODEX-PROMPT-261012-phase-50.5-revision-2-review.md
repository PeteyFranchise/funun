# Codex prompt — adversarial review of Phase 50.5 plan, REVISION 2 (withholding-first)

**Sent:** 2026-10-12 · **Answer received** — verdict DO NOT EXECUTE, see the RESPONSE file.

**Why this exists.** Revision 1 of `50.5-01-PLAN.md` was reviewed **DO NOT EXECUTE** (see the
`CODEX-PROMPT/RESPONSE-261012-phase-50.5-plan-review` pair): 4 BLOCKER, 5 HIGH, 1 MEDIUM, 11
missing-work items, 8 false claims. The owner's instruction was *"now rewrite 50.5
withholding-first."* Revision 2 is committed at **`2c5acf7b`**. This is the second adversarial pass
on the same plan.

**The finding that drove the rewrite.** Codex found the fifth instance of the project/song
conflation **inside revision 1's own fix** — it kept `vault_project_id` on `buyer_shortlists` "as
denormalised grouping context" and constrained the `(project, track)` pair on `sync_listings` only,
so a shortlist could have held Project A paired with Project B's song. Question A below asks
specifically whether there is a sixth instance inside revision 2.

## Claims in this prompt, separated by how they are known

| # | claim | status |
|---|---|---|
| 1 | `tracks.id` is the PK (`001_initial_schema.sql:116`) and `project_id` a plain FK (`:117`); the only composite uniques in the migration history are antenna's `(opportunity_id, project_id)` at `001:296` and launchpad's at `028:59` — so **no composite FK target exists on `tracks`** | **VERIFIED in source** 2026-10-12, grepped across all migrations for `uniq`/`unique`/`constraint` on a `(project_id, id)` pair |
| 2 | `buyer_shortlists` is project-keyed: `vault_project_id` NOT NULL, `UNIQUE (org_id, vault_project_id)` (`083_buyer_shortlists.sql:45-51`) | **VERIFIED in source** |
| 3 | the deployed writer upserts `org_id` + `vault_project_id` + `created_by` and **no track id** (`app/api/buyer/shortlists/route.ts:80-84`), so `NOT NULL` on a new `track_id` breaks it at apply | **VERIFIED in source** |
| 4 | `project_license_terms` is `vault_project_id UUID PRIMARY KEY` (`081_license_requests_deals.sql:143-144`) | **VERIFIED in source** |
| 5 | `components/admin/DealsQueue.tsx:169` renders `· {row.projectReadinessScore}% ready` beside a deal whose subject is one song | **VERIFIED in source** |
| 6 | the production sample fixtures are gone from the live site (PR #187, merged `90a3c460`) | **VERIFIED** — live HTML checked, 0 invented artist names on `/sync` |
| 7 | the preflight was CLEAR at 2026-10-11T23:15Z, nine buyer tables at zero rows | **REPORTED** — owner-run, point-in-time, and the plan requires it re-run before the push |

**Prompt as sent, verbatim, below.**

---

FUNŪN — ADVERSARIAL REVIEW: Phase 50.5 plan, revision 2 (withholding-first rewrite)

You reviewed revision 1 of .planning/phases/50.5-buyer-song-unit/50.5-01-PLAN.md and
returned DO NOT EXECUTE: 4 BLOCKER, 5 HIGH, 1 MEDIUM, 11 missing-work items, 8 false
claims. Revision 2 is committed at 2c5acf7b. Read it and tell me whether it is now
executable, or what still blocks it.

WHAT I CHANGED, AND WHAT I AM CLAIMING

1. The order is inverted to your 8-step sequence. Withholding is Task 2, not an
   afterthought. Task 8 (free migration 243, correct downstream plans) moved to Task 1
   because you said it cannot remain last when it must free 243 before the migration
   is written.

2. The withholding list went from 3 surfaces to 10, per your expansion: buyer AND staff
   clearance badges, staff rightsDetail, project readiness percentages, matched_precleared,
   the usage-cleared filter, /sync/requests/new, shortlist Request links, project-level
   terms editing, simulated playback, Selects. Production sample fixtures are marked DONE
   — they shipped in PR #187, merged 90a3c460, and are gone from the live site.

3. The fifth instance of the conflation, which you found inside revision 1 itself, is
   corrected: a direct composite FK on EVERY table carrying both a project and a track
   id — sync_listings and buyer_shortlists — not just sync_listings. No generated column,
   no trigger.

4. tracks gets UNIQUE (project_id, id) in the same migration. I verified there is no
   composite unique on tracks anywhere in the migration history (tracks.id is the PK at
   001:116, project_id is a plain FK at 001:117; the only composite uniques in the repo
   are antenna's (opportunity_id, project_id) at 001:296 and launchpad's at 028:59), so
   your recommended composite FK had no target.

5. NOT NULL on buyer_shortlists.track_id is named as an OUTAGE, not an additive change,
   because the deployed writer at app/api/buyer/shortlists/route.ts:80-84 upserts
   org_id + vault_project_id + created_by and no track id. The plan requires the rollout
   decision (is Task 2's withholding of the shortlist Request path a sufficient
   feature-disable, or does this split into expand/contract?) to be written down in the
   plan rather than decided at the console. I did NOT decide it. Tell me if leaving that
   open is itself a blocker.

6. project_license_terms is RETIRED in 243 rather than kept as an adoptable default.

7. Cursor pagination is specified, with equivalence tests against trackExposure() and
   resolveListingStatus() for any view or RPC, so a view cannot become a second exposure
   authority.

8. The S5b cycle is resolved as you directed: S5b's clearance CORE runs in parallel, only
   its CONSUMERS wait. S5d is not blocked wholesale — its one-song payload and server-side
   enforcement are pulled into 50.5 Task 3 to close the alternate request path, and marked
   done in S5d rather than built twice.

9. The exposure work is a split, not a rename: trackExposure proves an admitted listing
   plus a bound audio path; the storage layer proves streamability; staff admission proves
   the recording is final — and the staff quality verdict binds to an audio artifact or
   fingerprint so replacing the audio invalidates or renews the review. Whether that needs
   a column is left as a design question inside Task 7, with a note that if it does, it
   belongs in 243 and Task 4 must know. Tell me if that dependency is too loose to execute.

10. Finding 9 (new, not in revision 1): components/admin/DealsQueue.tsx:169 renders
    `· {row.projectReadinessScore}% ready` beside a deal whose subject is one song. It is
    in both the withholding list and Task 8.

WHAT I WANT FROM YOU

A. Is there a SIXTH instance of the project/song conflation inside revision 2? You found
   one inside revision 1's own fix. Look specifically at the catalogue row shape in Task 5,
   terms-match.ts in Task 6, and anything in Task 8 that still routes a song answer through
   a project lookup.

B. Does the withholding list still have holes? Name any surface, route, renderer or API
   response that answers a song question from a project-shaped fact and is not in Task 2's
   table. I missed more than half the list last time, so assume I missed some again.

C. Is the test strategy in Task 2 actually falsifiable? It claims each flag forced on makes
   the suite fail. This repo has a known trap: bracketed Jest paths parse as regex character
   classes and silently match zero tests, and there is no jsdom, so component tests cannot
   observe interaction state. Can a behavioural withholding test be written here at all, or
   does the absence of jsdom mean some of these can only be owner-verified in a browser?

D. The ordering question I am least sure of: Tasks 2 and 3 ship before the migration, and
   Tasks 5-8 are built against a schema that does not exist yet. Is that buildable, or does
   something in 5-8 need 243 applied before it can even be written?

E. Any claim in revision 2 that is factually wrong about this codebase. Last time 8 of mine
   were. Cite file:line.

RETURN FORMAT: one fenced markdown code block, titled
FUNŪN PHASE 50.5 REVISION 2 REVIEW, with a verdict line (EXECUTABLE / EXECUTABLE WITH
CHANGES / DO NOT EXECUTE), then findings by severity with file:line citations, then a
separate list of any false claims in the plan.
