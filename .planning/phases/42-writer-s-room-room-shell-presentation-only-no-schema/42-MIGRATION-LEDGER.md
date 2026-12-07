# Phase 42 Migration Ledger

This is the single source every later Phase 42 migration plan reads its number from.
If the ceiling moves before merge, this ledger moves first and every migration file
plus its text-lock test references are renamed to match. A text-lock test reads its
migration by path, so a rename without a test update is a silent zero-assertion pass.

## Task 1 — Execution base verification

Observed on **2026-12-05T15:20:08Z**, branch `phase-42-execution`:

| Check | Required | Observed | Result |
|---|---|---|---|
| `git rev-list --count HEAD..origin/main` | `0` | `0` | PASS |
| Installed zod major (resolved package metadata, `node -e "require('zod/package.json').version"`) | `4` | `4.6.7` | PASS |
| `node_modules` present in this directory | present | present | PASS |
| Highest numbered file in `supabase/migrations` | `>= 255` | `255_pre_c2a_split_sheet_transactional_rpcs.sql` (preceded by `254_split_sheet_attachments_name_their_songs.sql`, `253_crate_backfill_writer.sql`, `252_crate_capture_writer.sql`, `251_crate_quality_review_writer.sql`) | PASS (255) |

All four checks pass. This checkout is a correct base for Phase 42: the branch is not behind
`origin/main`, zod resolves to the 4.x line this phase's schemas target, `node_modules` belongs
to this directory (not a parent's), and the migration ceiling is 255, making 256 the next free
number.

## Task 2 — Revalidation and number allocation

Revalidation re-run at the same timestamp, against the three mandatory inputs:

1. **`supabase/migrations` directory listing on the current base** — confirmed above: ceiling
   is 255 (`255_pre_c2a_split_sheet_transactional_rpcs.sql`). No file numbered 256 or higher
   exists on disk.
2. **`.planning/STATE.md`'s applied-in-production ledger** — 248, 251, 252, 253 are recorded as
   applied by hand on 2026-11-28. None of these conflict with 256-261; they are all below the
   ceiling already accounted for in check 1.
3. **Every in-flight claimed number at or above 256** — searched `.planning/phases/` for any
   plan other than this phase's own claiming a number in that range.
   - **Named claimant: the 50.5 contract migration.** `50.5C2a-PLAN.md` deliberately leaves this
     migration unnumbered (its own text, found at the "MEDIUM 8" ruling: *"250 is retired, and
     the contract has no number yet... There is no longer any [fixed number]"*). The same file's
     "MEDIUM 15" ruling confirms the pre-C2a RPC slice **already consumed migration 255**
     (Task 1 shipped 2026-12-01, commit `d30296cf`), and that slice's Task 2 — the route
     rewrite — has not started. The contract migration's earliest possible slot is therefore
     256, the same number Phase 42 wants for its first migration.
   - No other plan under `.planning/phases/` (checked `50.5-01-PLAN.md` archive, `50.5C-PLAN.md`,
     `50.5C-READINESS.md`) claims a fixed number at or above 256; all references found are to
     the unnumbered-contract situation above, not to a competing fixed allocation.
   - **Verified at planning time, restated here:** `origin/main` carries 254
     (`254_split_sheet_attachments_name_their_songs.sql`) and 255
     (`255_pre_c2a_split_sheet_transactional_rpcs.sql`), so C2a's pre-work already consumed its
     numbers and 256 is free for Phase 42 to claim first. The upstream claim "C2a holds 256" is
     stale (`42-RESEARCH.md` §C-2).

**This allocation is first-claimed, not exclusively reserved.** If the 50.5 contract migration
lands before Phase 42 merges, it will take 256 and every number below in this table shifts up by
one at merge time, per the rule stated below.

### Number allocation

| Number | File name | Table / column | Plan that writes it |
|---|---|---|---|
| 256 | `256_*` | `is_keeper` on `work_versions`, its partial index, and the forward repair of migration 239's provenance-guard text | `42-05-PLAN.md` |
| 257 | `257_*` | `writer_room_tab_order` JSONB on `user_profiles` | `42-05-PLAN.md` |
| 258 | `258_*` | `work_room_messages` — the room's chat table | `42-06-PLAN.md` |
| 259 | `259_*` | `work_room_tasks` — the ToDos table | `42-06-PLAN.md` |
| 260 | `260_*` | `work_version_share_links` and its SECURITY DEFINER resolve function | `42-07-PLAN.md` |
| 261 | `261_*` | `work_version_share_link_opens` and its prune function | `42-07-PLAN.md` |

Restated as a flat list (same allocation, for grep-ability):

- 256 — `is_keeper` on `work_versions`, its partial index, and the forward repair of migration
  239's provenance-guard text. Written by `42-05-PLAN.md`.
- 257 — `writer_room_tab_order` JSONB on `user_profiles`. Written by `42-05-PLAN.md`.
- 258 — `work_room_messages`, the room's chat table. Written by `42-06-PLAN.md`.
- 259 — `work_room_tasks`, the ToDos table. Written by `42-06-PLAN.md`.
- 260 — `work_version_share_links` and its SECURITY DEFINER resolve function. Written by
  `42-07-PLAN.md`.
- 261 — `work_version_share_link_opens` and its prune function. Written by `42-07-PLAN.md`.

### The rule this ledger enforces

If the ceiling moves before merge — because the 50.5 contract migration lands first, or any
other migration is applied to `origin/main` ahead of Phase 42's merge — **the ledger moves
first.** Every migration file in this phase plus every text-lock test reference to it is renamed
to match the new numbers, in the same commit that updates this table. A text-lock test reads its
migration by file path; a rename without a matching test update produces a silent
zero-assertion pass — the test still runs, still goes green, and asserts nothing about the file
that actually ships.

## Open assumptions — owner-gated and platform-gated

These are recorded OPEN. None are resolved by this plan.

### 1. Access-log retention period (owner-gated)

**Proposed default:** 30 days, matching `supabase/migrations/218_auth_diagnostic_events.sql`.

**Owner:** this is an owner decision, not the planner's. Not resolved here.

### 2. Lawful basis for deriving coarse location from a request IP (owner-gated)

**Proposed framing:** legitimate interest in protecting unreleased material.

**Owner:** a compliance question, not a technical one. Not resolved here.

### 3. Whether `x-vercel-ip-country` / `x-vercel-ip-region` are populated on this Vercel plan (platform-gated)

`42-RESEARCH.md` found zero in-repo usages of any `x-vercel-ip-*` header, so the coarse-location
column this phase introduces may be unexercised at runtime if the plan does not populate these
headers. `42-14-PLAN.md` carries the task that verifies this directly and implements graceful-
null behaviour if the headers are absent. Not resolved here.

---

## RULING 2026-12-06 — Phase 42 keeps 256–261, and why the preflight missed the clash

**42-01's claimant scan was wrong.** It searched for a claimant on numbers ≥256, found Phase 50.5's
*unnumbered* contract migration, recorded "the only named claimant does not hold 256", and stopped.
But `50.5C2-DECOMPOSITION.md` separately assigned **256 to C2a, 257 to C2b and 258 to C2c** — three
numbers, in a file the scan had read. **Stopping at the first claimant is the defect.**

`42-08` Task 1 caught it, which is what that blocking checkpoint exists for. Nothing was applied.

**Owner deferred the decision to Codex, which ruled Phase 42 keeps 256–261**, on Phase 50.5's own
stated rule: *"Numbers are allocated at merge time against the production ceiling, never reserved
ahead."* That rule had already shifted C2a twice (254→255, then 255→256); this is the third time.
Phase 42 had written six files and six test suites; 50.5 had a plan entry and no artifact.

Prompt and ruling: `.planning/reviews/CODEX-PROMPT-261206-migration-256-collision.md` and
`CODEX-RESPONSE-261206-migration-256-collision.md`.

**262 is NOT reserved for anyone.** Codex was explicit: do not replace one speculative contiguous
reservation with another. C2a/C2b/C2c allocate at implementation.

### Full claimant inventory, rerun 2026-12-06 — every claimant per number, not the first

| number | live claimants |
|---|---|
| 256 | Phase 42 only (`42-05`). `STATE.md`'s 2026-12-01 entry is superseded in place. |
| 257 | Phase 42 only (`42-05`) |
| 258 | Phase 42 only (`42-06`) |
| 259 | Phase 42 only (`42-06`) |
| 260 | Phase 42 only (`42-07`) |
| 261 | Phase 42 only (`42-07`) |

Phase 50.5's remaining mentions are historical shift-notes and supersession banners, kept
deliberately — Codex directed that history be bannered, not rewritten.

**This clears 42-08 Task 1 to resume.** It does NOT authorise applying anything: the ruling says so
in its own words, and the apply is the owner's, at Tasks 2 and 3.

---

## 262 and 263 — written 2026-12-07, NOT APPLIED

**Claimant scan rerun immediately before creation**, as the 256 collision ruling
required. Not a single-name grep — the failure mode last time was stopping at the
first claimant found:

| check | result |
|---|---|
| highest file, this branch | 261 |
| highest file, **all branches** (`--diff-filter=A` across history) | 261 |
| numbered claims in `.planning/`, 255+ | nothing at 262 or above |
| `STATE.md` | explicitly *"262 is NOT reserved; rerun the full claimant scan"* |
| the three quick-plans using **unnumbered** migration language | all shipped/applied/superseded, citing existing low numbers — the shape that caused the 256 collision, checked rather than assumed |

**262 and 263 are free.** Two migrations, not one, per the ruling: independent
policy changes, and **if 263 fails, 262 still stands as a complete privacy
correction.**

### 262 — `share_link_opens_drop_geo`

Drops `geo_country` and `geo_region`; drops and recreates
`list_work_version_share_link_opens(UUID)` at a three-column return type —
**`CREATE OR REPLACE` cannot change a return type**, so a replace would fail at
apply; repairs the live table and function comments.

The repaired comment removes three claims 261 still asserts: the stale *"owner to
confirm"* retention, the never-established legitimate-interest basis, and
*"prunable only through"* — too absolute, since the table owner retains
UPDATE/DELETE and a parent deletion cascades.

### 263 — `share_links_parent_prune`

`prune_work_version_share_links(INT)`. Deletes a link only when terminal **and**
unreferenced. **Carries no interval of its own** — the single executable retention
period stays in `prune_work_version_share_link_opens()`, inherited as a dependency
rather than copied where it could drift.

Two things recorded in the function comment because the SQL cannot show them:

1. **Termination depends on the resolver refusing dead tokens.** Verified against
   production 2026-12-06, `distinct_payloads = 1`. Loosening it would make
   `NOT EXISTS` unsettleable and break pruning silently.
2. **The future mint route must insert the open BEFORE returning a signed URL**
   and treat an FK violation as `share_link_unavailable` — a link can expire and be
   pruned between resolution and logging.

### A test of mine was wrong before it was right

263's lock first asserted no `30 days` anywhere in executable SQL. It failed — on
the `COMMENT ON FUNCTION` body, a SQL string literal that comment-stripping does
not remove. **The migration was correct; the predicate was too broad.** Naming the
period in documentation is right; an interval in the *logic* would be the second
copy. Rescoped to the function body, plus a must-match arm asserting
`expires_at <= now()` survives, so the test cannot pass by the function losing its
terminality check.

### Both are HUMAN-GATED

Headers say so; footers carry owner-run probes — **A1-A5** for 262 (including a
must-SUCCEED positive control) and **B1-B9** for 263 (three must-RETAIN arms, a
must-DELETE control, and a composition check that the two prune functions work
together). Apply order: **262 then 263.** Cron order, once built: **opens first,
parents second.**

### APPLIED 2026-12-07 — owner-run, both verified behaviourally

`supabase db push --linked`, 262 then 263, no errors. **Production ceiling is now
263.** Every probe run against the live database, not read off the files.

**262 — A1 to A5, all pass:**

| probe | result |
|---|---|
| A1 geo columns remaining | **0** |
| A2 function return shape | `TABLE(id uuid, share_link_id uuid, opened_at timestamptz)` — no geo |
| **A3 positive control** | **0 rows returned, no error — the function RUNS** |
| A4 execute grantees | `postgres`, `service_role` only. No PUBLIC, anon or authenticated |
| A5 live comment | **PASS repaired** — no lawful-basis claim, no "owner to confirm" |

**A3 is why this is a real gate.** A1, A2 and A4 would every one of them pass if
the function had been dropped and never recreated. Only A3 distinguishes "recreated
correctly" from "gone".

**263 — B1 to B9, all pass:**

| probe | result |
|---|---|
| prune returned | **1** — exactly the terminal unreferenced link |
| B1 live link, no opens | PASS retained |
| B2 **expired** link WITH an open | PASS retained — the cascade guard |
| B3 **revoked** link WITH an open | PASS retained |
| **B4 terminal link, NO opens** | **PASS deleted** — the positive control |
| **B5 that link once its last open ages out** | **PASS now collected** |
| B6 batch size 0 / 50001 | PASS, both refused `22023` |
| B7 batch limit of 1 | PASS deleted exactly 1 |
| B8 execute grantees | `service_role`, `postgres` only |
| **B9 resolver still refuses** | **PASS — `distinct_payloads = 1`** |

**B1 through B3 would all pass against an empty function body.** B4 proves it
collects at all; **B5 proves the two prune functions COMPOSE** — a link held by its
open becomes eligible the moment that open ages out, which is the entire design.

**B9 is the one nobody would think to run.** 262 touched
`list_work_version_share_link_opens`, not the resolver, so the dependency was
almost certainly intact — but 263 terminates only because a dead link cannot accrue
new opens, nothing in its SQL shows that, and "almost certainly" is how the 256
collision got through. Re-verified after the apply: revoked, expired and
never-issued all return `[P0001] share_link_unavailable`, indistinguishable.

### What is now true, and what is still not built

**True:** the access log stores a timestamp and nothing else about the opener. Dead
links are collectable without ever erasing retained audit history early. One
executable retention period exists in this database.

**Not built, and deliberately so:** no mint route, no revoke route, no retention
cron. `prune_work_version_share_links()` and
`prune_work_version_share_link_opens()` both exist and neither is called by
anything. **A prune function is not an operating purge job** — the scheduled
invocation must be implemented, deployed and observed before any writer is
activated.

**The constraint that binds the route nobody has written yet:** it must insert the
open BEFORE minting or returning a signed URL, and treat a foreign-key violation as
`share_link_unavailable`. A link can expire and be pruned between resolution and
logging. A route that mints first and logs afterward is incorrect.
