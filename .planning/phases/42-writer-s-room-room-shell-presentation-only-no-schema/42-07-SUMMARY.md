---
phase: 42-writer-s-room-room-shell-presentation-only-no-schema
plan: 07
subsystem: database
tags: [postgres, rls, security-definer, share-links, audit-log, gdpr]

requires:
  - phase: 42-writer-s-room-room-shell-presentation-only-no-schema
    provides: migration ceiling allocation (256-261) from 42-MIGRATION-LEDGER.md
provides:
  - "work_version_share_links: anonymous-playback share links scoped to exactly one work_version by composite FK, with a DEFINER resolver"
  - "work_version_share_link_opens: H3's full access log, zero-policy RLS, append-only grants, with a batched DEFINER prune function"
affects: [42-08 (apply/probe these migrations), 42-14 (geo-header verification + retention cron), 42-15 (IP-keyed rate limit on the redeem path)]

tech-stack:
  added: []
  patterns:
    - "Composite FK (version_id, work_id) -> work_versions(id, work_id) to scope a child row to exactly one work's version, reusing migration 224's unique key rather than re-adding it"
    - "One identical RAISE EXCEPTION message for every refusal class in a DEFINER resolver, to make absent/revoked/expired indistinguishable (the 404-over-403 rule)"
    - "RLS enabled with ZERO policies plus table-level REVOKE from all four roles (including service_role) then a narrow GRANT back, for a table holding personal data"
    - "Batched physical-row-identifier (ctid) delete for an unbounded table's prune function, looped by a bounded-batch cron route"

key-files:
  created:
    - supabase/migrations/260_work_version_share_links.sql
    - supabase/migrations/261_work_version_share_link_opens.sql
    - __tests__/migration-260-share-links.test.ts
    - __tests__/migration-261-share-link-opens.test.ts
  modified: []

key-decisions:
  - "D-13: anonymous playback, no sign-in, no claim column, no membership grant"
  - "D-14: stream only, never the file — no permission column (one legal value)"
  - "D-15: 7-day default expiry, sharer picks 1/7/30"
  - "D-17: full access log with timestamp + coarse location, stricter RLS/grants than the share-link table, no auth.users reference anywhere"
  - "Retention (30 days) and lawful basis (legitimate interest) are recorded as OWNER-GATED proposals, not ratified by this plan"

patterns-established:
  - "Pattern: human-gated migration header + BEGIN/COMMIT + owner-run read-only probe footer with paired must-fail/must-succeed checks, matching migrations 218/247"

requirements-completed: [WRM-11, WRM-12, WRM-14]

coverage:
  - id: D1
    description: "work_version_share_links scopes every link to one version of one work via a composite FK, stores only a 64-char token hash, and carries no claim/permission/membership columns"
    requirement: "WRM-11"
    verification:
      - kind: unit
        ref: "__tests__/migration-260-share-links.test.ts#scopes every link to one version of one work with a composite FK"
        status: pass
      - kind: unit
        ref: "__tests__/migration-260-share-links.test.ts#grants nothing and claims nothing: no claim column, no permission column, no membership insert"
        status: pass
    human_judgment: false
  - id: D2
    description: "resolve_work_version_share_link raises one identical error for an absent, a revoked, and an expired link (token-enumeration resistance), runs as SECURITY DEFINER, and is callable only by service_role"
    requirement: "WRM-11"
    verification:
      - kind: unit
        ref: "__tests__/migration-260-share-links.test.ts#raises exactly one distinct exception message for all refusal classes (D-17/H3 indistinguishability)"
        status: pass
      - kind: unit
        ref: "__tests__/migration-260-share-links.test.ts#revokes EXECUTE on the resolver from every browser role before granting it to service_role only"
        status: pass
    human_judgment: false
  - id: D3
    description: "work_version_share_link_opens is the H3 audit trail: RLS on with zero policies, table-level REVOKE from all four roles then SELECT+INSERT only to service_role, no UPDATE/DELETE grant anywhere, no auth.users reference"
    requirement: "WRM-14"
    verification:
      - kind: unit
        ref: "__tests__/migration-261-share-link-opens.test.ts#enables RLS and creates ZERO policies on this table"
        status: pass
      - kind: unit
        ref: "__tests__/migration-261-share-link-opens.test.ts#never grants UPDATE or DELETE on this table to any role, in the executable SQL"
        status: pass
      - kind: unit
        ref: "__tests__/migration-261-share-link-opens.test.ts#never references auth.users anywhere in the table"
        status: pass
    human_judgment: false
  - id: D4
    description: "A batched DEFINER prune function ships with migration 261, with its stated retention interval matching the interval actually enforced"
    requirement: "WRM-14"
    verification:
      - kind: unit
        ref: "__tests__/migration-261-share-link-opens.test.ts#states the same retention interval in the function body and the table comment"
        status: pass
    human_judgment: false
  - id: D5
    description: "The retention period and the lawful basis for deriving coarse location from IP are recorded as explicitly OWNER-GATED, not silently ratified"
    human_judgment: true
    rationale: "These are compliance/business decisions the plan is scoped to surface, not resolve. A human (the owner) must confirm or change the proposed 30-day retention and legitimate-interest framing; no test can validate a policy choice."

duration: 55min
completed: 2026-12-05
status: complete
---

# Phase 42 Plan 07: Take Share-Link Schema and Access Log Summary

**Migrations 260 and 261 — anonymous-playback share links scoped to one work_version by a composite FK, and a zero-policy, append-only access log with a batched prune function — give H3 a schema-tier answer for every clause of its remedy.**

## Performance

- **Duration:** 55 min
- **Started:** 2026-12-05T15:22:00Z
- **Completed:** 2026-12-05T16:17:00Z
- **Tasks:** 3
- **Files modified:** 4 (all created)

## Accomplishments
- `work_version_share_links` (migration 260): anonymous-playback links with a 64-character token hash, UNIQUE, CHECK-length enforced; scoped to exactly one work_version via composite FK `(version_id, work_id) -> work_versions(id, work_id)`, reusing the unique key migration 224 already added for `work_version_pins` rather than re-deriving it
- A DEFINER resolver, `resolve_work_version_share_link`, raising one identical `share_link_unavailable` error for an absent, a revoked, and an expired link, re-checking the composite scope by joining back to `work_versions` at read time, and callable only by `service_role`
- Three things deliberately NOT copied from `idea_share_links` (169), each with the label-integrity reason stated in-file: no `claimed_by`/`claimed_at`, no `permission` column, no membership insert of any kind
- `work_version_share_link_opens` (migration 261): H3's full access log — timestamp plus coarse (never IP) location, no column referencing `auth.users`, RLS on with ZERO policies, table-level `REVOKE ALL` from all four roles including `service_role`, then `SELECT, INSERT` granted back to `service_role` only (no `UPDATE`, no `DELETE`)
- A second DEFINER function, `list_work_version_share_link_opens`, for the artist's own read, intended to be called only after `resolveWorkAccess()` — deliberately not exposed via an `authenticated` SELECT policy
- A batched (physical-row-identifier / `ctid`) DEFINER prune function, `prune_work_version_share_link_opens`, shipped with this migration rather than after it, with its 30-day interval stated identically in both the function body and the table comment
- Two text-lock test suites (20 assertions total, all passing) locking the file's text against drift — not runtime behavior, which is 42-08's job
- Neither migration was applied to any database; both carry the HUMAN-GATED header and an owner-run, read-only probe footer

## Task Commits

Each task was committed atomically:

1. **Task 1: Migration 260 — work_version_share_links and its DEFINER resolver** - `e9a8ae14` (feat)
2. **Task 2: Migration 261 — the access log and its prune function** - `4f357bc9` (feat)
3. **Task 3: Text locks for 260 and 261** - `dc240c11` (test)

_No TDD tasks in this plan — these are schema files, locked by text-lock tests written after the migration, per the plan's own instruction that text locks prove the file, not the database._

## Files Created/Modified
- `supabase/migrations/260_work_version_share_links.sql` - table, composite FK, DEFINER resolver, RLS/grants, owner-run probe footer
- `supabase/migrations/261_work_version_share_link_opens.sql` - table, DEFINER artist-read function, DEFINER batched prune function, zero-policy RLS/grants, owner-run probe footer
- `__tests__/migration-260-share-links.test.ts` - text lock for migration 260
- `__tests__/migration-261-share-link-opens.test.ts` - text lock for migration 261

## Decisions Made
- Used the number allocation exactly as `42-MIGRATION-LEDGER.md` records it: 260 and 261 were free on disk (confirmed `ls supabase/migrations/` had no 256-261 files at start of this session's worktree checkout), so no renumbering was needed.
- Included `audio_ext` alongside `audio_path` in the resolver's return shape (the plan said "the stored audio path"): a signed URL or `Content-Type` cannot be served from `audio_path` alone, and `work_versions.audio_ext` is NOT NULL on every row, so returning it costs nothing and avoids a second round trip in 42-08's playback route.
- The retention interval (30 days) and the lawful-basis framing (legitimate interest) are written into migration 261 as explicitly OWNER-GATED proposals, matching `42-MIGRATION-LEDGER.md`'s "Open assumptions" section verbatim — not ratified by this plan, per the task instructions.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Test regex false-positives from the migrations' own explanatory prose**
- **Found during:** Task 3 (writing the text locks)
- **Issue:** Both migrations' human-gated headers and in-line comments explain, in English, what each file deliberately omits (e.g., "no UPDATE, no DELETE", "no claimed_by column"). A naive `migration.not.toContain('claimed_by')` / `migration.not.toMatch(/GRANT[^;]*UPDATE[^;]*.../)` matched that explanatory prose and produced false test failures — the files were correct; the tests were wrong.
- **Fix:** Added a `stripComments()` helper (matching the one in `scripts/verify-beta-security-migrations.mjs`) to both test files and ran the structural negative assertions against the comment-stripped executable SQL only, keeping the full-text checks only where prose genuinely needs checking (e.g., the public-repository header, which must exist as prose).
- **Files modified:** `__tests__/migration-260-share-links.test.ts`, `__tests__/migration-261-share-link-opens.test.ts`
- **Verification:** `npx jest __tests__/migration-260-share-links.test.ts __tests__/migration-261-share-link-opens.test.ts` — 20/20 passing
- **Committed in:** `dc240c11` (Task 3 commit; the files were never committed in a broken state)

**2. [Rule 1 - Bug] Retention-interval test matched the wrong string boundary**
- **Found during:** Task 3
- **Issue:** The table comment on migration 261 is a single-quoted SQL string that itself contains plain-English semicolons (e.g., "...RLS on with ZERO policies; table-level REVOKE..."). The first test draft located the end of the `COMMENT ON TABLE ...` statement with `indexOf(';', commentStart)`, which matched that in-string punctuation instead of the actual statement terminator, truncating the comparison before the `RETENTION: 30 days` text.
- **Fix:** Changed the boundary search to `indexOf("';", commentStart)` (closing quote plus terminator), which correctly captures the full comment text.
- **Files modified:** `__tests__/migration-261-share-link-opens.test.ts`
- **Verification:** Same test run as above
- **Committed in:** `dc240c11`

**3. [Rule 1 - Bug] A placeholder-but-realistic geo value in the probe footer**
- **Found during:** writing migration 261's probe footer, caught before commit by re-reading the plan's public-repository paragraph
- **Issue:** The probe footer's example UPDATE statement used `geo_country = 'US'` — a real-looking two-letter country code — which is exactly the kind of "sample geo data" the plan's header paragraph forbids anywhere in this file.
- **Fix:** Replaced the literal with `'<any 2-letter code>'`, matching the placeholder convention used everywhere else in both probe footers.
- **Files modified:** `supabase/migrations/261_work_version_share_link_opens.sql`
- **Verification:** `grep -nE '\b([0-9]{1,3}\.){3}[0-9]{1,3}\b'` across all four new files returns nothing; manual re-read confirms no sample geo/IP/token value remains
- **Committed in:** `4f357bc9` (Task 2 commit; fixed before the initial commit, not as a follow-up)

**4. [Rule 3 - Blocking] This worktree had no `node_modules` of its own**
- **Found during:** attempting to run `npx jest` per the plan's `<verify>` block
- **Issue:** The worktree at `scratchpad/w2-07` had no local `node_modules`, so `npx jest` failed immediately with a `ts-jest` preset-not-found error rather than running (or worse, silently resolving dependencies from a parent directory with a mismatched version — the documented `zod4` false-baseline trap).
- **Fix:** Ran `npm ci --prefer-offline` inside this worktree only (never touching the main checkout or any sibling worktree). This installed 1081 packages locally in ~18s with no destructive operation on shared state.
- **Files modified:** none tracked by git (`node_modules/` is gitignored)
- **Verification:** `npx jest` and `npm run security:migrations:verify` both ran correctly afterward
- **Committed in:** not committed (gitignored, no commit needed)

---

**Total deviations:** 4 auto-fixed (3 Rule 1 bug fixes in test/documentation correctness, 1 Rule 3 blocking dependency fix). **Impact on plan:** None of these touched the migrations' actual schema, grants, or RLS shape as specified — all four were either test-authoring mistakes caught before commit or environment setup. No scope creep.

## Issues Encountered
- `npm run security:migrations:verify` does not gate migrations 260/261 specifically (it is scoped to migrations 214-218 and a specific harness directory) — it ran and passed, confirming no regression to the migrations it does check, but it is not evidence either way about 260/261's own correctness. That evidence comes from the text locks and the owner-run probe footers.
- `42-RESEARCH.md`'s line citation for `lib/security/rate-limit.ts` (`:63-75`) does not match where `getClientIp` actually lives in the current file (`:129-141`); the function's behavior matches the plan's description exactly, so this is treated as a stale line reference in the plan/research doc, not a defect in this plan's output. Flagging here since the task instructions require every claim to carry a `file:line` actually read.

## User Setup Required
None - no external service configuration required. Both migrations carry a HUMAN-GATED header; applying them to any database is explicitly deferred to `42-08-PLAN.md`, which also carries the owner-run probe execution.

## Next Phase Readiness
- `42-08-PLAN.md` can now apply migrations 260 and 261 and execute both owner-run probe footers against a disposable row set.
- `42-14-PLAN.md` still needs to verify whether `x-vercel-ip-country` / `x-vercel-ip-region` are actually populated on the project's Vercel plan before anything depends on `geo_country`/`geo_region` being non-null in practice; this plan's schema already makes NULL the honest, expected case.
- `42-15-PLAN.md` still owns the IP-keyed rate limiter on the redeem path (T-42-26's second half) — not addressed here, which is correct per the threat register's own disposition.
- The owner still needs to confirm or revise the two OPEN items recorded in `42-MIGRATION-LEDGER.md`: the 30-day retention period and the legitimate-interest lawful-basis framing for migration 261. Both are written into the migration as explicit proposals, not silent defaults.

---
*Phase: 42-writer-s-room-room-shell-presentation-only-no-schema*
*Completed: 2026-12-05*

## Self-Check: PASSED

All four created files confirmed present on disk; all three task commit hashes (`e9a8ae14`, `4f357bc9`, `dc240c11`) confirmed present in `git log --oneline --all`.
