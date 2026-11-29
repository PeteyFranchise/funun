---
phase: 261004-ttq
plan: 01
type: execute
wave: 1
depends_on: []
files_modified:
  - supabase/migrations/229_team_tier_leads.sql
  - __tests__/migration-229.test.ts
  - lib/team-tier/qualification.ts
  - lib/team-tier/qualification.test.ts
  - lib/team-tier/notify-staff.ts
  - lib/team-tier/notify-staff.test.ts
  - app/api/team-tier-leads/route.ts
  - app/api/team-tier-leads/route.test.ts
  - app/team-fit/page.tsx
  - components/team-tier/TeamFitQuestionnaire.tsx
  - app/(admin)/admin/team-tier-leads/page.tsx
  - components/nav/AdminNav.tsx
  - .planning/todos/pending/2026-09-26-team-tier-qualification-questionnaire.md
autonomous: false
requirements: [QUICK-261004-TTQ]

must_haves:
  truths:
    - "A visitor with NO Funūn account can complete all three questions at /team-fit and reach exactly one of two endings -- nothing here requires signup, and nothing here creates a Client Partner, writes to buyer_orgs/buyer_members, or routes through any buyer/Crate room (D-must-resolve, per owner ruling)."
    - "The >10-seats / not-sure ending never promises more than this build actually does: a durable team_tier_leads row plus a real in-app notification (lib/notifications, not a single arbitrary pick) to EVERY staff member holding 'bd' or 'leadership' -- never one hardcoded/first-found recipient, which is the exact bug Phase 34's ROADMAP entry names as already live elsewhere (resolveLeadershipFallback's un-ordered .limit(1))."
    - "The 10-or-fewer ending never claims self-serve Team signup exists today (it does not -- Phase 47, ROADMAP.md:3416, is unbuilt) -- it names Team as the right fit and points at the one real action available during invite-only beta: requesting an invite at the existing, unmodified /signup, with the onboarding-help promise kept open rather than dropped."
    - "Every submission is durably recorded in team_tier_leads regardless of whether the staff notification email actually sends -- sendEmail() (lib/email/index.ts) no-ops with {ok:false} when RESEND_API_KEY/RESEND_FROM_EMAIL are unset, and this plan's own in-app notification path must not silently depend on email succeeding to be considered 'delivered'."
    - "Staff holding 'bd' or 'leadership' can see every submission, newest first, at a real built page (/admin/team-tier-leads) -- not a promised surface that does not exist, and not folded into /admin/crate-requests (confirmed buyer/Client-Partner-activity room, not Member-lead intake)."
    - "Q2's catalogue-size bands and the 'not sure -> BD' default routing ship exactly as the todo's own drafts/recommendation, each marked with an explicit code comment that they are provisional pending the owner -- never silently presented as final."
    - "team_tier_leads has zero RLS policies and a full REVOKE ALL from PUBLIC/anon/authenticated (migration 089/097 shape) -- every read and write goes through a service-role API route, never a direct client Supabase call."
  artifacts:
    - supabase/migrations/229_team_tier_leads.sql
    - lib/team-tier/qualification.ts
    - lib/team-tier/notify-staff.ts
    - app/api/team-tier-leads/route.ts
    - app/team-fit/page.tsx
    - app/(admin)/admin/team-tier-leads/page.tsx
  key_links:
    - "/team-fit (public, unauthenticated -- outside middleware.ts's isProtected list) -> TeamFitQuestionnaire -> POST /api/team-tier-leads -> sanitizeTeamTierLead() -> resolveRouting(seatAnswer) computed server-side (never trusts a client-submitted outcome) -> createServiceClient().from('team_tier_leads').insert(...) -> notifyTeamTierLeadStaff() (best-effort, fan-out, never blocks the response) -> { routingOutcome } -> client renders the matching honest ending."
    - "notifyTeamTierLeadStaff() -> funun_staff rows where staff_roles @> ['bd'|'leadership'] OR legacy staff_role column matches -> service.auth.admin.getUserById() per recipient -> createNotification() (lib/notifications, in-app row + best-effort email copy) per recipient, each wrapped so one failure never blocks the others or the API response."
    - "/admin/team-tier-leads -> requireStaffPage(['leadership','bd']) -> createServiceClient().from('team_tier_leads').select(...).order('created_at', {ascending:false}) -> plain list, zero claim/pipeline UI (explicitly Phase 34 territory, not built here)."
    - "Migration 229 (number re-verified at execution time) -> owner reviews and runs `supabase db push` -> table exists in production -> the two paths above go live. The executor NEVER runs `supabase db push`."
---

<objective>
Build the Team-tier qualification questionnaire the owner approved 2026-10-04: three short
questions (seat count for routing, catalogue size for sizing, pain points for color), served at a
new public page that requires no account, ending honestly in one of exactly two outcomes --
routed to a real person for groups bigger than Team, or pointed at the one real action available
today for groups that fit Team (requesting an invite, since self-serve Team signup does not exist
yet). Nothing here creates a Client Partner, touches `buyer_orgs`/`buyer_members`, or borrows the
buyer-side Crate Requests room.

Purpose: today there is no way to act on "more than ten seats" or "ten or fewer" at all -- not
because the rule is hard, but because the lead has nowhere to live, nobody is attached to look at
it, and the self-serve branch's destination does not exist. This plan builds the smallest honest
version of both endings rather than leaving the rule undigitized or, worse, shipping a label that
promises a conversation or a signup this product cannot yet deliver.

Output: a new `team_tier_leads` table (migration only -- human-gated, never pushed by the
executor), the pure routing/copy/sanitizing logic, a fan-out staff notification (never a single
arbitrary pick), the public `/team-fit` page, and a minimal staff-only list page at
`/admin/team-tier-leads`.
</objective>

<execution_context>
@$HOME/.claude/gsd-core/workflows/execute-plan.md
@$HOME/.claude/gsd-core/templates/summary.md
</execution_context>

<context>
@./.claude/CLAUDE.md
@.planning/todos/pending/2026-09-26-team-tier-qualification-questionnaire.md
@docs/architecture/ACCOUNT-TYPES.md
@.claude/skills/label-integrity-funun/SKILL.md
@middleware.ts
@lib/admin/staff-role.ts
@lib/admin/gate.ts
@lib/staff/leadershipFallback.ts
@lib/staff/notifications.ts
@lib/notifications/index.ts
@app/api/sync/register/route.ts
@app/api/sync/register/route.test.ts
@app/api/waitlist/route.ts
@lib/invites/schema.ts
@lib/security/rate-limit.ts
@supabase/migrations/097_artist_invites_and_waitlist.sql
@__tests__/migration-095.test.ts
@app/(admin)/admin/member-onboarding/page.tsx
@components/nav/AdminNav.tsx

## Verified facts this plan rests on (file:line) -- and where the todo's own claims changed

Every row was re-verified against running source this session, not assumed from the todo. Rows
marked FALSE are where the todo's "RESOLVED" language does not survive contact with the current
tree -- flagged per this repo's own standing rule to verify before planning, not just before
executing.

| Claim | Status | Evidence |
|---|---|---|
| No contact route, no lead capture, no confirmed staff mailbox for a Member lead exists today | TRUE | `grep` for `hello@/bd@/ae@funun.studio` outside test fixtures returns nothing; no table or route reads/writes a Member-tier lead anywhere in `app/`/`lib/` |
| `/admin/lead-engine` is retired and redirects to `/admin/crate-requests` | TRUE | `app/(admin)/admin/lead-engine/page.tsx:1-12` -- bare `redirect('/admin/crate-requests')` |
| `/admin/crate-requests` is the **buyer** room (Client Partner / Crate activity), not Member-sales | TRUE | `app/(admin)/admin/crate-requests/page.tsx:1-33` -- "What your clients are doing in The Crate", staff-gated via `getStaffRole`, data is `buyer_orgs`-scoped per its own comment ("own-book-scoped for AE/BD") |
| `isAssignedToOrg`/`assignedAeId` attach staff to a `buyer_orgs` row, not a Member | TRUE | `lib/client-partners/room-data.ts:48,125`; `buyer_orgs`/`buyer_members` created in `supabase/migrations/080_buyer_orgs_members.sql:61,75` |
| `StaffRole` has nine values including `bd`; no Member-lead assignment model exists anywhere | TRUE | `lib/admin/staff-role.ts:24-33` (nine-value union, `bd` present); zero hits for any Member-lead `assigned_*`/liaison column |
| Phase 34 ("Lead Intake & BDT First Contact") is roadmapped but **0 plans, not discussed** -- and is itself scoped to **buyer** self-registration, not Member leads | TRUE | `.planning/ROADMAP.md:1424-1448` -- "A new buyer company that signs up..."; "Status: ... Not yet discussed/planned"; this plan must not depend on or pre-build any part of it |
| `resolveLeadershipFallback` picks exactly ONE arbitrary leadership row (`.limit(1)`, no ordering) -- the ROADMAP itself names this "a live bug" | TRUE, and why this plan fans out instead of picking one | `lib/staff/leadershipFallback.ts:17-33`; `.planning/ROADMAP.md:1424` calls the `.limit(1)` pattern a live bug |
| Self-serve Team signup does not exist; Phase 47 is unbuilt; beta is fully invite-gated for every tier | TRUE | `.planning/ROADMAP.md:3416-3423` -- "No trial exists... most people won't pass that gate anyway" (owner, 2026-09-26) |
| **FALSE** -- the todo's "RESOLVED 2026-09-26" claim that the Team-tier CTA shipped as "See if Team fits" and was "verified in the rendered DOM" | **FALSE as current state** | The commit claiming this (`c2b1ec23`) touched **only the todo file itself**, zero lines of any marketing source. The actual production artifact (`assets/marketing/landing.html:1368`) reads `cta:'Request an invite'` for the Team tier today, identical to Writer and Studio. A later, undocumented-in-the-todo owner decision explicitly supersedes it: a comment captured in commit `d5d462ec` (`assets/marketing/landing.html` diff, found via `git log -S`) reads verbatim: *"OWNER 2026-09-29 supersedes the 2026-09-26 'See if Team fits' wording: during beta NOBODY can open an account, so all three CTAs read 'Request an invite'... Entourage keeps 'Talk to us'; there a person genuinely replies."* That comment was later stripped from the shipped artifact as internal-decision cruft (commit `927eb457`, "retire 7 one-off strips") but the **behavior it describes is exactly what ships today** -- Team's CTA is "Request an invite", not "Talk to us" and not "See if Team fits". The source bench file (`private/bench/marketing.html`) is gitignored, so this reconstruction comes entirely from `git log -S` across `assets/marketing/landing.html`'s tracked history, not from the gitignored file itself. |
| Consequence of the above | Design decision, not a todo literal | This plan does **not** wire any marketing-site CTA to `/team-fit` -- today's live Team CTA already says "Request an invite" and links straight to `/signup`, so there is no "Talk to us" click to intercept. `/team-fit` ships as a complete, working, directly-linkable surface; wiring an actual marketing CTA to it is a separate follow-up (same posture the sibling 261004-sas plan took for its own un-locatable marketing CTA), and requires the separate, heavier `private/bench/marketing.html` -> `npm run marketing:build` -> `npm run marketing:verify` re-freeze pipeline, which this plan does not touch. |
| A new top-level route outside `/vault`, `/dashboard`, `/settings`, `/collaborators`, `/split-sheets`, `/launchpad`, `/w`, `/admin`, `/signin`, `/signup`, `/forgot-password` is public by construction -- no middleware edit needed for `/team-fit` | TRUE | `middleware.ts:170-187` (`isProtected` list), confirmed exhaustive by reading the whole function, not just the list |
| `funun_staff` has no email column; staff email must be resolved via `service.auth.admin.getUserById()`/`listUsers()` | TRUE | `supabase/migrations/089_funun_staff_and_audit.sql:32-39` (columns: `id, user_id, staff_role, display_name, title, phone, avatar_url` -- no email); precedent resolution at `app/api/sync/register/route.ts:41-46` |
| `funun_staff.staff_roles TEXT[]` (multi-role, authoritative) coexists with the legacy singular `staff_role` column; a query must check both | TRUE | `supabase/migrations/119_staff_roles_multi.sql:26`; `lib/admin/staff-role.ts:1-20` documents the same precedence for `app_metadata` reads |
| `team_tier_leads` would collide with nothing any parallel worktree is touching | TRUE | `find .claude/worktrees/*/app -iname "*team-tier*"` and `-iname "*team-fit*"` return empty across all five active worktrees; migration ceiling is 228 in every worktree checked, none at 229+ |
| `components/catalogue/*` (the Writer's Room refactor merging now) is untouched by this plan | TRUE | Zero files in this plan's `files_modified` list fall under `components/catalogue/` |
| `security:migrations:verify` only validates four hardcoded past migrations (214-217) by filename | TRUE | `scripts/verify-beta-security-migrations.mjs:9-33` -- a fixed `candidates` array; a new migration 229 is invisible to this script and cannot fail it |

## Why no liaison/assignment column (must-resolve B)

Phase 34 is the real, owner-SOP-backed design for "pick up or assign a liaison" -- and it is
**unbuilt and buyer-scoped**. Adding an `assigned_to`/`liaison_id` column to `team_tier_leads` now
would (a) invent a Member-lead ownership model Phase 34 may later define differently, and (b) be
exactly the kind of column a later reader would trust as "someone owns this" when nothing writes
or enforces it -- the precise shape label-integrity-funun's SKILL.md calls out ("Add the axis the
name implied" only when the system genuinely needs it; otherwise don't overload a word). The
smallest honest thing: no ownership column at all. Visibility (the admin list) plus a real
fan-out notification to every `bd`+`leadership` staff member is what makes "someone will follow
up" true, without pretending a liaison model exists.
</context>

<source_audit>

| Source | Item | Coverage |
|---|---|---|
| THE RULE | >10 seats -> BD/Entourage conversation; <=10 -> self-serve Team + onboarding offer | COVERED -- `resolveRouting()` (Task 2), both endings (Task 5) |
| THE RULE | Exactly three questions: seats, catalogue size, pain points | COVERED -- Task 5 (Q1/Q2/Q3); no fourth question added |
| MUST-RESOLVE A | Where does a Member lead live | COVERED -- new `team_tier_leads` table (Task 1), migration explicitly flagged human-gated |
| MUST-RESOLVE B | How does a BD person get attached, without a CRM | COVERED -- Task 3's fan-out notification to every `bd`+`leadership` staff member; no ownership/liaison column (see Context) |
| MUST-RESOLVE C | Where answers surface for staff | COVERED -- Task 6, new `/admin/team-tier-leads` list + nav entry; explicitly NOT folded into `/admin/crate-requests` |
| MUST-RESOLVE D | Both endings honest during invite-only beta | COVERED -- Task 5's exact copy; verified against Phase 47/beta-gate reality, not the stale "See if Team fits shipped" claim |
| MUST-RESOLVE E | Does the questionnaire require an account | COVERED -- Context + Task 4/5: no account required; a lightweight name+email capture happens ONLY on the BD branch, because that is the only branch that promises a human follow-up, and a promise with no reachable contact would itself be a label-integrity violation |
| FLAG (not decided) | Q2 catalogue-size bands | SHIPPED as the todo's own draft, marked provisional in code (Task 2) -- not silently ratified |
| FLAG (not decided) | "Not sure yet" routing | SHIPPED as the todo's own recommendation (routes to BD), marked provisional in code (Task 2) -- not silently ratified |
| LABEL INTEGRITY | Every button/heading/ending true in both outcomes and true during beta | COVERED -- Task 5's copy audit in-task; no column/label asserts more than this build backs (see "Why no liaison/assignment column" above) |
| CONSTRAINT | Nothing creates a Client Partner / touches `buyer_orgs`/`buyer_members` / routes through buyer rooms | COVERED -- new, independent table; zero reads/writes to `buyer_orgs`/`buyer_members` anywhere in this plan's files |
| CONSTRAINT | Never write "Team Member" without "Funūn"; never call the tier a "Team account" | COVERED -- Task 5/6 copy audit; "Funūn Team Member" used in full wherever staff are described, "Team tier" / "Team" used only for the pricing tier |
| CONSTRAINT | No new dependency | COVERED -- zero new npm packages |
| CONSTRAINT | Full Verification Gate; no `npm run build`; `audit:gate` | COVERED -- Task 7 |
| CONSTRAINT | Never `git add -A`; parallel-session git hygiene | COVERED -- every task's action names its exact file list |
| CONSTRAINT | `components/catalogue/*` collision flag | COVERED -- Context's verified-facts table; zero overlap |
| REPORT-BACK | Any todo claim that came back FALSE | ADDRESSED -- the "See if Team fits" shipped/verified claim, documented in Context's verified-facts table and in Task 7's todo close-out |

No gaps. Two items (catalogue bands, "not sure" routing) ship as clearly-marked defaults per the
owner's own instruction to plan with drafts rather than block on them; both are called out again
in this plan's final report.

</source_audit>

<tasks>

<task type="auto">
  <name>Task 1: `team_tier_leads` migration (human-gated, never pushed by the executor)</name>
  <files>
    supabase/migrations/229_team_tier_leads.sql,
    __tests__/migration-229.test.ts
  </files>
  <action>
Before writing the file, re-run `ls supabase/migrations/ | tail -5` -- this plan was written
against a ceiling of 228 (confirmed in the main tree and every active worktree), but parallel
sessions are known to move this number (see CLAUDE.md's "Parallel sessions make state stale").
Use the next free integer; if it is not 229, rename both files in this task's `<files>` list
accordingly and say so in the SUMMARY.

Author `supabase/migrations/229_team_tier_leads.sql` (or the re-verified number) creating ONE new
table, reapplying the exact zero-RLS-policy + REVOKE ALL shape of migration 097's
`artist_waitlist`/`artist_invites` (`ENABLE ROW LEVEL SECURITY` with ZERO `CREATE POLICY`
statements, then `REVOKE ALL ON public.team_tier_leads FROM PUBLIC, anon, authenticated;` --
reachable only via the service role; every read/write in later tasks uses
`createServiceClient()`, never `createApiClient()`). Columns:

- `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`
- `created_at TIMESTAMPTZ NOT NULL DEFAULT now()`
- `seat_answer TEXT NOT NULL CHECK (seat_answer IN ('me_or_a_few', 'small_team', 'more_than_ten', 'not_sure'))` -- must exactly match `SEAT_ANSWER_VALUES` in Task 2's `lib/team-tier/qualification.ts` (single source of truth; write Task 2 first if sequencing is easier, but the CHECK list and the TS union must be identical)
- `catalogue_answer TEXT NOT NULL CHECK (catalogue_answer IN ('under_25', 'from_25_to_200', 'from_200_to_1000', 'over_1000'))` -- add a SQL comment directly above this column: these bands are the todo's own draft (`.planning/todos/pending/2026-09-26-team-tier-qualification-questionnaire.md`), not owner-final; do not silently present them as settled
- `pain_points TEXT[] NOT NULL DEFAULT '{}'::text[] CHECK (array_length(pain_points, 1) IS NULL OR array_length(pain_points, 1) <= 2) CHECK (pain_points <@ ARRAY['chasing_details','unsigned_splits','readiness_unclear','scattered_files','registrations_unclear','finding_sync','something_else']::text[])` -- two separate named CHECK constraints (length cap, then element allowlist) read better than one compound expression; name them `team_tier_leads_pain_points_max_two` and `team_tier_leads_pain_points_allowlist`
- `pain_points_other TEXT` (nullable, no CHECK here -- length is enforced by the sanitizer in Task 2, matching this repo's `sanitizeWaitlistEntry` convention of capping in TypeScript rather than SQL for free-text fields)
- `routing_outcome TEXT NOT NULL CHECK (routing_outcome IN ('bd', 'self_serve'))` -- NEVER accept this column's value from a client; it is always computed server-side by `resolveRouting(seat_answer)` (Task 2) immediately before insert
- `contact_name TEXT` (nullable)
- `contact_email TEXT` (nullable)
- `submitted_by_user_id UUID REFERENCES auth.users ON DELETE SET NULL` (nullable -- populated only when the submitter happens to have an active session; this questionnaire never requires one)
- A named CHECK `team_tier_leads_bd_requires_contact`: `routing_outcome <> 'bd' OR (contact_name IS NOT NULL AND contact_email IS NOT NULL)` -- defense in depth so a future caller cannot insert a 'bd'-routed row with nobody to contact, which would be exactly the label-integrity failure this plan is designed to avoid (an ending that promises a reply with no reachable person behind it)

Add `CREATE INDEX IF NOT EXISTS idx_team_tier_leads_created_at ON public.team_tier_leads (created_at DESC);` for the admin list's ordering.

Add a `COMMENT ON TABLE public.team_tier_leads IS '...'` summarizing: service-role-only via
zero-RLS-policy + REVOKE ALL; `routing_outcome` is server-derived, never client-supplied;
`catalogue_answer` bands and the 'not_sure'->'bd' default are provisional per the 2026-09-26 todo,
pending the owner. Include the literal phrase `HUMAN-GATED` and the literal phrase
`supabase db push` somewhere in the file's header comment, exactly like migrations 095/097 --
this is the convention-enforced marker meaning an executor must never push this migration; the
owner reviews and pushes it. End the file with `NOTIFY pgrst, 'reload schema';`.

Write `__tests__/migration-229.test.ts` mirroring `__tests__/migration-095.test.ts`'s exact
shape: `readFileSync` the raw SQL, then assert (via `toContain`/`toMatch`, no SQL execution) --
the table name, every CHECK's value list, the `REVOKE ALL ... FROM PUBLIC, anon, authenticated`
line, zero `CREATE POLICY` statements anywhere in the file, the `HUMAN-GATED` + `supabase db push`
phrases, and the trailing `NOTIFY pgrst, 'reload schema';`.
  </action>
  <verify>
    <automated>npx jest __tests__/migration-229.test.ts</automated>
  </verify>
  <done>
    The migration file exists, is never executed by this plan, and its text-based test passes;
    `git diff --stat supabase/migrations/` shows exactly one new file and no edits to any
    existing migration.
  </done>
</task>

<task type="auto" tdd="true">
  <name>Task 2: Pure qualification logic -- routing, vocabulary, copy, sanitizer</name>
  <files>
    lib/team-tier/qualification.ts,
    lib/team-tier/qualification.test.ts
  </files>
  <behavior>
    - `SEAT_ANSWER_VALUES`/`CATALOGUE_ANSWER_VALUES`/`PAIN_POINT_VALUES` as const tuples +
      `*_LABELS` records, mirroring `lib/metadata/schema.ts`'s `_VALUES`/`_LABELS` convention,
      using the todo's exact option text verbatim (see action for the mapping).
    - `resolveRouting(seatAnswer: SeatAnswer): 'bd' | 'self_serve'` -- pure, total function.
      `'more_than_ten'` and `'not_sure'` both return `'bd'`; `'me_or_a_few'` and `'small_team'`
      both return `'self_serve'`. Same input always returns the same output.
    - `sanitizeTeamTierLead(input: unknown): { ok: true; value: TeamTierLeadInput } | { ok: false; error: string }`
      -- reads only `seatAnswer`, `catalogueAnswer`, `painPoints` (array, max 2, each must be a
      `PainPoint`), `painPointsOther` (trimmed, capped at 500 chars, nullable), `contactName`
      (trimmed, capped at 200 chars), `contactEmail` (trimmed, lowercased, capped at 254 chars,
      regex-validated) off an unknown input -- any other key is silently dropped (mass-assignment
      defense, mirrors `sanitizeWaitlistEntry`). Requires `seatAnswer` and `catalogueAnswer` to be
      present and valid; `painPoints`/`painPointsOther` are optional (default `[]`/`null`).
      `contactName`/`contactEmail` are required ONLY when `resolveRouting(seatAnswer) === 'bd'`
      (the function computes this internally to decide whether to enforce the requirement) --
      return `{ ok: false, error: '...' }` if the BD branch is missing either.
    - `bdEndingCopy()` / `selfServeEndingCopy()` -- pure functions returning `{ headline: string; body: string; cta?: { label: string; href: string } }`. Exact text in the action below; both
      must be literally true during invite-only beta (no claim of an automated workspace, no
      claim of instant self-serve signup).
    - Every exported function is directly unit-tested with no mocks (pure, no I/O, no React).
  </behavior>
  <action>
Create `lib/team-tier/qualification.ts`. Use the project's `_VALUES`/`_LABELS` convention exactly
(see `lib/metadata/schema.ts` for the shape). Map the todo's exact option text to slugs:

Q1 (`SEAT_ANSWER_VALUES`): `me_or_a_few` = "Just me and one or two others"; `small_team` = "A
small team — three to ten"; `more_than_ten` = "More than ten"; `not_sure` = "Not sure yet, it
changes".

Q2 (`CATALOGUE_ANSWER_VALUES`) -- add a code comment directly above this const: *"DRAFT bands
from the 2026-09-26 todo; owner has not set final cutoffs -- do not treat as settled."*
`under_25` = "Under 25 songs"; `from_25_to_200` = "25 to 200"; `from_200_to_1000` = "200 to
1,000"; `over_1000` = "More than 1,000".

Q3 (`PAIN_POINT_VALUES`): `chasing_details` = "Chasing people for their details";
`unsigned_splits` = "Splits that never get signed"; `readiness_unclear` = "Not knowing what's
actually ready to release"; `scattered_files` = "Masters and files scattered across drives";
`registrations_unclear` = "Registrations nobody is sure got done"; `finding_sync` = "Finding sync
and placement opportunities"; `something_else` = "Something else".

`resolveRouting()` -- add a code comment directly above it: *"'not_sure' -> 'bd' is the todo's
own recommendation ('a missed Entourage lead costs more than a conversation that turns out to be
small'), not an owner ruling -- flagged, not silently finalized."*

`bdEndingCopy()` returns exactly: `headline: "This is bigger than Team."`, `body: "Entourage is
built for groups like yours. We've got your answers on file — someone from Funūn will follow
up by email."` (no `cta` -- there is nothing to click through to; the promise is a human reply,
not a page). This sentence must stay true given what Task 3 actually builds (a real, durable row
plus a real fan-out notification to every bd/leadership staff member) -- if Task 3's mechanism
changes, revisit this copy, not the other way around.

`selfServeEndingCopy()` returns exactly: `headline: "Team's built for a group your size."`,
`body: "We're invite-only right now, so the next step is requesting an invite — mention your
team when you do, and we'll follow up about onboarding once you're in."`, `cta: { label: "Request
an invite", href: "/signup" }`. Do not add a `?next=`/`?intent=` param here -- the sibling
261004-sas plan is independently modifying `app/(auth)/signup/page.tsx` today; this plan's own
summary screen carries the full honest message before the click-through, so the link stays a
plain, unmodified `/signup` and there is zero risk of colliding with that concurrent edit.

Write `sanitizeTeamTierLead()` mirroring `lib/invites/schema.ts`'s `sanitizeWaitlistEntry()`
structure exactly (read it first): a local `EMAIL_REGEX`/`EMAIL_MAX_LENGTH`/`NAME_MAX_LENGTH`
(do not import from `lib/invites/schema.ts` -- keep this module dependency-free from other `lib/`
domains). Return the discriminated result type; never throw.

Write `lib/team-tier/qualification.test.ts` covering: every enum value of `resolveRouting()`
(table-driven); `sanitizeTeamTierLead()` accepting a valid self-serve submission with no contact
info; accepting a valid BD submission WITH contact info; rejecting a BD-routed submission missing
`contactEmail`; rejecting more than 2 pain points; rejecting an invalid `painPoints` member;
rejecting a malformed email; dropping an unknown extra key (mass-assignment); both copy functions
returning their exact literal strings (a snapshot-style equality check, not a substring match --
this is the actual promise the product makes, so the test should fail loudly if the wording
drifts).
  </action>
  <verify>
    <automated>npx jest lib/team-tier/qualification.test.ts</automated>
  </verify>
  <done>
    All tests pass; `resolveRouting()`, `sanitizeTeamTierLead()`, and both ending-copy functions
    are pure, directly testable, and used verbatim (not re-implemented) by Tasks 4 and 5.
  </done>
</task>

<task type="auto" tdd="true">
  <name>Task 3: Staff fan-out notification -- no single arbitrary recipient, no CRM</name>
  <files>
    lib/team-tier/notify-staff.ts,
    lib/team-tier/notify-staff.test.ts
  </files>
  <behavior>
    - `buildTeamTierLeadNotification(args: { recipientId: string; leadId: string; seatAnswerLabel: string }): NotificationPayload`
      -- pure, mirrors `lib/staff/notifications.ts`'s `buildAeAssignedNotification()` shape
      exactly. `type: 'team_tier_lead'`, `title`: "New Team-tier lead: {seatAnswerLabel}", `link:
      '/admin/team-tier-leads'` (the list, not a detail page -- none exists, and inventing one is
      out of scope).
    - `resolveTeamTierBdStaff(service): Promise<{ userId: string }[]>` -- queries
      `funun_staff.select('user_id, staff_role, staff_roles')`, computes each row's effective
      role set as `staff_roles?.length ? staff_roles : [staff_role]` (mirrors
      `lib/admin/staff-role.ts`'s own multi-role-then-legacy precedence, applied to the TABLE
      rather than `app_metadata`), filters to rows whose effective set intersects
      `['bd','leadership']`, dedupes by `user_id`. Fail-closed to `[]` on any query error --
      never throws.
    - `notifyTeamTierLeadStaff(service, lead): Promise<void>` -- orchestrator. Resolves staff via
      `resolveTeamTierBdStaff()`; for EACH recipient (never just the first), resolves their email
      via `service.auth.admin.getUserById()` (swallow per-recipient lookup failures to `null`,
      matching `app/api/sync/register/route.ts`'s `routeLead()` exactly), then calls
      `createNotification()` with `email`/`sendEmailCopy: !!email`. Every recipient's
      notification is wrapped in its OWN try/catch so one bad lookup or one failed insert never
      blocks the others -- this is the fan-out fix for the single-arbitrary-recipient bug the
      ROADMAP names in `resolveLeadershipFallback`. The whole function never throws (best-effort,
      called after the lead row is already durably inserted -- a notification failure must never
      undo or appear to undo the submission).
  </behavior>
  <action>
Read `lib/staff/notifications.ts`, `lib/staff/leadershipFallback.ts`, `lib/notifications/index.ts`,
and `app/api/sync/register/route.ts`'s `routeLead()` function fresh before writing (this plan's
line numbers are from this planning pass). Write the three functions in `<behavior>` in
`lib/team-tier/notify-staff.ts`. Import `createNotification` from `@/lib/notifications` and
`StaffRole` from `@/lib/admin/staff-role` (type-only, for the effective-role-set intersection
check). Do not import anything from `lib/client-partners/` or `lib/buyers/` -- this module must
have zero dependency on the buyer-side model.

Write `lib/team-tier/notify-staff.test.ts` mirroring `app/api/sync/register/route.test.ts`'s
mocking convention (`jest.mock('@/lib/notifications', ...)`, a hand-built fake Supabase client
object with `.from()`/`.auth.admin.getUserById()` returning controllable promises -- read that
test file's setup block and reuse its shape rather than inventing a new one). Cover: a staff
roster with one legacy `staff_role='bd'` row and one multi-role `staff_roles=['leadership','ae']`
row both get notified; a role-irrelevant row (`staff_role='it'`) does not; a `getUserById` failure
for one recipient does not prevent the other recipient's notification from firing; a
`funun_staff` query error resolves to zero recipients (never throws); `buildTeamTierLeadNotification()`'s
literal output shape.
  </action>
  <verify>
    <automated>npx jest lib/team-tier/notify-staff.test.ts</automated>
  </verify>
  <done>
    Every staff member holding `bd` or `leadership` (via either the legacy or multi-role column)
    gets notified; no single arbitrary pick; one bad lookup never silently drops every other
    recipient; the function never throws.
  </done>
</task>

<task type="auto" tdd="true">
  <name>Task 4: `POST /api/team-tier-leads` -- the public, unauthenticated submission route</name>
  <files>
    app/api/team-tier-leads/route.ts,
    app/api/team-tier-leads/route.test.ts
  </files>
  <behavior>
    - Public, no session required (mirrors `app/api/waitlist/route.ts` and
      `app/api/sync/register/route.ts`'s "first genuinely public write path" shape). Rate-limited
      on `ip:{ip}` via `checkRateLimit(..., { failClosed: true })` -- this is a fan-out write
      (triggers a staff notification per recipient), which `lib/security/rate-limit.ts`'s own
      header comment names as exactly the case that should fail closed, unlike the lower-stakes
      waitlist route.
    - Validates the body via `sanitizeTeamTierLead()` (Task 2); 400 on failure, same error
      message shape as `/api/waitlist`.
    - Computes `routingOutcome` via `resolveRouting()` (Task 2) -- the request body's own field of
      the same name, if present, is never read.
    - If a session exists (checked via `createApiClient()`, best-effort, never required), the
      insert's `submitted_by_user_id` is populated; an anonymous caller leaves it null. This is
      the one piece of forward-compatibility for a future signed-in entry point (e.g. a Settings
      page) without building that entry point now.
    - Inserts into `team_tier_leads` via `createServiceClient()`; on insert error, returns 500
      with a generic message (never leaks SQL detail).
    - Calls `notifyTeamTierLeadStaff()` (Task 3) as a best-effort side effect AFTER the insert
      succeeds, wrapped so its failure never changes the response -- the lead is already durably
      saved by the time this runs.
    - Returns `{ ok: true, routingOutcome }` -- 201. Never echoes back `contactEmail`/`contactName`
      (no reason for the client to need them back; keeps the response minimal).
  </behavior>
  <action>
Read `app/api/sync/register/route.ts` in full -- this route's shape (rate limit -> sanitize ->
insert -> best-effort fan-out -> response) is the direct template; follow its structure task for
task rather than inventing a different shape. Key difference: this route fans out to MULTIPLE
recipients (Task 3's `notifyTeamTierLeadStaff`), not `routeLead()`'s single recipient, and only
fires the notification at all when `routingOutcome === 'bd'` (a self-serve-routed lead has nobody
to notify -- there is no liaison/ownership model to feed, per this plan's Context section).

Write `app/api/team-tier-leads/route.ts`. Use `getClientIp`/`checkRateLimit` from
`@/lib/security/rate-limit`, `createServiceClient`/`createApiClient` from
`@/lib/supabase/server`, `sanitizeTeamTierLead`/`resolveRouting` from
`@/lib/team-tier/qualification`, `notifyTeamTierLeadStaff` from `@/lib/team-tier/notify-staff`.

Write `app/api/team-tier-leads/route.test.ts` mirroring `app/api/sync/register/route.test.ts`'s
jest-mock harness (`jest.mock` for `@/lib/supabase/server`, `@/lib/team-tier/notify-staff`,
`@/lib/security/rate-limit`). Cover: 201 + correct insert shape for a self-serve answer (no
notification call fires); 201 + correct insert shape for a BD answer (notification call fires
exactly once with the inserted row's id); 400 on an invalid payload (missing `seatAnswer`); 400 on
a BD-routed payload missing contact info; 429 when the rate limiter signals over-limit; 500 (not a
silent 201) when the insert itself errors; confirm `routingOutcome` in the response always matches
server-computed `resolveRouting(seatAnswer)` even when the request body includes a different,
spoofed `routingOutcome` field.
  </action>
  <verify>
    <automated>npx jest app/api/team-tier-leads/route.test.ts</automated>
  </verify>
  <done>
    A valid self-serve submission inserts a row and fires no staff notification; a valid BD
    submission inserts a row AND fires the fan-out notification; invalid/missing contact info on
    the BD branch is rejected with 400; a client-supplied `routingOutcome` is always ignored in
    favor of the server computation.
  </done>
</task>

<task type="auto">
  <name>Task 5: The public `/team-fit` questionnaire -- three questions, two honest endings</name>
  <files>
    app/team-fit/page.tsx,
    components/team-tier/TeamFitQuestionnaire.tsx
  </files>
  <action>
**Step A -- `app/team-fit/page.tsx`.** A thin page shell (no auth check -- `/team-fit` is outside
every prefix in `middleware.ts`'s `isProtected` list, confirmed in this plan's Context; do not add
one). Mount `<TeamFitQuestionnaire />` (client component) inside a simple centered container
matching this app's existing public-page visual language (reuse the same container pattern
`app/(auth)/signup/page.tsx` or `app/(artist)/vault/new/page.tsx` uses for a `max-w-xl` centered
card -- check either for the exact class names before inventing new ones). Page `<h1>`: "See if
Team fits."

**Step B -- `components/team-tier/TeamFitQuestionnaire.tsx`** (`'use client'`). Local state:
`step: 'q1' | 'q2' | 'q3' | 'contact' | 'done'`, `seatAnswer`, `catalogueAnswer`, `painPoints:
string[]` (max 2, clicking a third option when two are already selected is a no-op, not an error
-- do not let the array silently grow past 2), `painPointsOther`, `contactName`, `contactEmail`,
`submitting: boolean`, `result: { ok: true; routingOutcome: 'bd' | 'self_serve' } | { ok: false;
error: string } | null`.

Render Q1 first (`SEAT_ANSWER_VALUES`/`_LABELS` from `lib/team-tier/qualification`, radio-style
options), then Q2 (`CATALOGUE_ANSWER_VALUES`/`_LABELS`, radio-style), then Q3 (`PAIN_POINT_VALUES`/
`_LABELS` as a multi-select chip list capped at 2, plus a free-text input shown only when
`something_else` is selected OR always available as an optional "Anything else?" box -- either is
acceptable; pick whichever matches this component's own simplest implementation and note the
choice in the SUMMARY). Q1 and Q2 are required to advance; Q3 is optional (0 or 1 or 2 selections,
free text optional) -- clicking "Continue" with nothing selected on Q3 is valid.

After Q3, call `resolveRouting(seatAnswer)` (the SAME pure function the server uses -- this is a
UX-sequencing decision only, not a security boundary, since the server independently recomputes
and never trusts a client value) to decide the next step: if `'bd'`, render the `'contact'` step
("One more thing — where should we send the reply?" with Name + Email inputs, both required to
submit); if `'self_serve'`, skip straight to submission (no contact step -- nothing to collect,
per this plan's Context on why contact capture is BD-only).

On submit (from either the contact step or directly after Q3 for the self-serve branch), POST to
`/api/team-tier-leads` with `{ seatAnswer, catalogueAnswer, painPoints, painPointsOther,
contactName, contactEmail }` (omit `contactName`/`contactEmail` entirely for the self-serve
branch rather than sending empty strings). Disable the submit control while `submitting` is true
(guard against a double-fire, matching the `busyHref` pattern other onboarding components in this
repo use). On success, set `step: 'done'` and `result`; on failure, show an inline error and leave
the form editable (do not silently discard answers already filled in).

Render the `'done'` step using `bdEndingCopy()`/`selfServeEndingCopy()` (Task 2) keyed by
`result.routingOutcome` from the SERVER'S response, not the locally-computed preview value --
this is the one place client and server values could in principle disagree (e.g. if the pure
function is ever changed in one place and not the other), and the server's answer must always
win for what's actually displayed.

Do not import anything from `components/catalogue/` -- this component has no reason to touch that
tree and must not create an accidental dependency on files the Writer's Room refactor is
currently merging.
  </action>
  <verify>
    <automated>npm run typecheck:strict</automated>
  </verify>
  <done>
    Visiting `/team-fit` while signed OUT shows Q1 with no account prompt anywhere; answering
    "More than ten" or "Not sure yet, it changes" reaches the contact step before submission and
    the BD ending after; answering either smaller option skips the contact step and reaches the
    self-serve ending with a working "Request an invite" link to `/signup`; both endings render
    the exact copy from Task 2, not a re-typed copy of it.
  </done>
</task>

<task type="auto">
  <name>Task 6: Staff-only visibility -- `/admin/team-tier-leads` + nav entry</name>
  <files>
    app/(admin)/admin/team-tier-leads/page.tsx,
    components/nav/AdminNav.tsx
  </files>
  <action>
**Step A -- `app/(admin)/admin/team-tier-leads/page.tsx`.** Mirror
`app/(admin)/admin/member-onboarding/page.tsx`'s exact shape: `export const dynamic =
'force-dynamic'`; `await requireStaffPage(['leadership', 'bd'])` (a narrower set than
`OPERATIONAL_STAFF_ROLES` -- this is sales-sensitive prospect data, not something `legal`/
`accounting`/`marketing`/`anr`/`ae` need by default; if a broader audience turns out to be wanted
later, that is the owner's call, not a default to assume now); `createServiceClient()`; select
`id, created_at, seat_answer, catalogue_answer, pain_points, pain_points_other, routing_outcome,
contact_name, contact_email` from `team_tier_leads`, ordered `created_at` descending, limited to
500. Render a plain list (no client component needed -- this is read-only): each row shows the
submission date, the seat/catalogue labels (resolve slugs to the `_LABELS` records from
`lib/team-tier/qualification`, never render the raw slug), the pain points (resolved to labels) +
free text if present, the routing outcome as a plain badge ("Routed to BD" / "Self-serve"), and
contact name/email when present (omit the contact block entirely for self-serve rows -- there is
nothing there by design, not a missing-data bug). No claim/assign/pipeline controls -- that is
explicitly Phase 34 territory and is not built here.

**Step B -- `components/nav/AdminNav.tsx`.** Add exactly one row to the `ITEMS` array, in the
same relative position as other leadership/bd-relevant items (near `Client Partners`/`Crate
Requests`, not buried at the bottom): `{ href: '/admin/team-tier-leads', label: 'Team-Tier Leads',
match: '/admin/team-tier-leads', Icon: InvitesIcon, show: r => r === 'leadership' || r === 'bd' }`
-- reuse the existing `InvitesIcon` import already in this file rather than creating a new icon
component. Do not touch any other row.
  </action>
  <verify>
    <automated>npm run typecheck:strict</automated>
  </verify>
  <done>
    A `leadership` or `bd` staff member sees "Team-Tier Leads" in the sidebar and, on visiting it,
    sees every submission newest-first with resolved labels, not raw slugs; a staff member with
    only `ae`/`anr`/`it`/`legal`/`tms`/`accounting`/`marketing` is redirected away by
    `requireStaffPage` and never sees the nav row either.
  </done>
</task>

<task type="checkpoint:human-verify" gate="blocking">
  <name>Task 7: End-to-end walkthrough, full CI Verification Gate, migration push, PR</name>
  <action>
First, close out the source todo: edit
`.planning/todos/pending/2026-09-26-team-tier-qualification-questionnaire.md` to add a short note
at the top (date, this plan's path, one line stating what was built) AND a correction note
documenting that the "RESOLVED 2026-09-26 ... See if Team fits ... verified in the rendered DOM"
section did not actually ship to the tracked marketing artifact, and was itself superseded by an
owner decision on 2026-09-29 that reverted all three Member-tier CTAs to "Request an invite"
during beta (cite this plan's Context verified-facts table). Then move the file to
`.planning/todos/done/` (create that directory if it does not exist).

Then run the full CI `validate` sequence from `.claude/CLAUDE.md`'s Verification Gate, in exact
order: `npm run security:migrations:verify`, `npm run typecheck:strict`, `npm run lint` (zero
warnings), `npm test -- --runInBand`, `npm audit --omit=dev --audit-level=moderate`, `npm run
audit:gate`. Do NOT run `npm run build` (a dev server is live on :3000). Before staging, run `git
status --porcelain` and explicitly list any pre-existing unrelated modifications/untracked files
in the SUMMARY (parallel worktrees are active) -- never `git add -A`; stage only this plan's exact
file list by name (including both the todo's old and new paths). Commit on a new branch, push,
open a PR against `main` (protected; direct pushes are rejected). Then pause for the checkpoint
below.
  </action>
  <what-built>
    The full Team-tier qualification questionnaire: a new `team_tier_leads` migration (unpushed),
    pure routing/copy/sanitizing logic, a fan-out staff notification, the public `/team-fit`
    three-question flow with two honest endings, and a minimal staff-only list page at
    `/admin/team-tier-leads`.
  </what-built>
  <how-to-verify>
    1. Confirm the migration is NOT applied yet (`\d team_tier_leads` in the production DB should
       fail/not exist) -- it must stay owner-gated.
    2. Review `supabase/migrations/229_team_tier_leads.sql` (or its re-verified number) and, if
       approved, run `supabase db push` yourself (never the executor) against the project's
       Supabase instance.
    3. After pushing, visit `/team-fit` signed OUT. Answer Q1 "More than ten", Q2 any catalogue
       size, Q3 pick two pain points, fill the contact step with a real name/email you control,
       submit. Confirm the "This is bigger than Team" ending renders.
    4. As a `leadership` or `bd` staff account, visit `/admin/team-tier-leads` and confirm the
       submission from step 3 appears with resolved labels (not raw slugs) and your contact info.
    5. Check your email (or Resend's dashboard) for the staff notification; separately check the
       in-app notification bell for the staff account used in step 4 -- confirm the in-app
       notification landed even if you want to test the email path is unconfigured in this
       environment (the lead must already be visible in step 4 regardless of either).
    6. Repeat step 3 answering Q1 "Just me and one or two others" -- confirm NO contact step
       appears, the "Team's built for a group your size" ending renders with a working "Request
       an invite" link to `/signup`, and confirm this submission does NOT trigger a staff
       notification (check the same staff account's notification bell shows nothing new).
    7. Confirm `/team-fit` works identically with no Funūn account at all (private/incognito
       window, never signed in) -- no redirect, no signup prompt before the questions.
    8. As a staff account with only `ae`, confirm `/admin/team-tier-leads` redirects away and the
       "Team-Tier Leads" nav row does not render for them.
  </how-to-verify>
  <resume-signal>Type "approved" or describe issues.</resume-signal>
</task>

</tasks>

<threat_model>
## Trust Boundaries

| Boundary | Description |
|----------|-------------|
| anonymous visitor -> `POST /api/team-tier-leads` | A new, genuinely public, unauthenticated write path (no session required) -- the first one in this `lib/team-tier/` domain. |
| `/team-fit` public page -> staff notification fan-out | A visitor's answer can trigger an in-app + email notification to every `bd`/`leadership` staff member -- an unauthenticated action with a real side effect on staff attention, not just on the visitor's own data. |
| staff (`bd`/`leadership`) -> `/admin/team-tier-leads` | Prospect contact info (name/email) and qualifying answers become staff-readable. |

## STRIDE Threat Register

| Threat ID | Category | Component | Severity | Disposition | Mitigation Plan |
|-----------|----------|-----------|----------|-------------|-----------------|
| T-261004-ttq-01 | Tampering | `POST /api/team-tier-leads` body's `routingOutcome` (if a client sends one) | low | mitigate | `resolveRouting(seatAnswer)` is always computed server-side immediately before insert; the request body's own `routingOutcome` field, if present, is never read (Task 4). Worst case of a tampered `seatAnswer` is a visitor mis-describing their OWN team size -- no privilege or cross-account access is at stake. |
| T-261004-ttq-02 | Denial of Service | `POST /api/team-tier-leads` -- unauthenticated, fans out to multiple staff notifications per BD-routed submission | medium | mitigate | `checkRateLimit('ip:'+ip, { failClosed: true })` (Task 4) -- `failClosed` because this is exactly the "fan-out write" case `lib/security/rate-limit.ts`'s own documentation calls out, unlike the lower-stakes waitlist route's fail-open default. A limiter outage blocks submissions rather than becoming an unlimited staff-notification channel. |
| T-261004-ttq-03 | Information Disclosure | `/admin/team-tier-leads` exposes prospect name/email/pain-points to staff | low | mitigate | Restricted to `requireStaffPage(['leadership','bd'])` -- deliberately narrower than `OPERATIONAL_STAFF_ROLES`; `legal`/`accounting`/`marketing`/`anr`/`ae`/`it` staff cannot reach the page or see it in nav (Task 6). |
| T-261004-ttq-04 | Elevation of Privilege | `team_tier_leads` table access | low | accept | Zero RLS policies + `REVOKE ALL ... FROM PUBLIC, anon, authenticated` (Task 1) -- reachable only via the service role inside server-side routes/pages; no direct client query is possible by construction. |
| T-261004-ttq-05 | Repudiation | `contact_name`/`contact_email` are unverified self-reported attestations -- anyone can type any name/email | low | accept | This is a lead-capture form, not an authorization decision (mirrors `buyer_orgs.contact_*`'s identical, already-accepted posture per migration 095's own comment); the value is never used to grant access, only to attempt a reply. Matches `label-integrity-funun`'s framework: the field's NAME ("contact email") claims only "where to try replying", never "a verified identity" -- no reader should infer more than that. |
| T-261004-ttq-SC | Tampering | npm/pip/cargo installs | n/a | n/a | No new package of any kind is introduced by this plan. |

</threat_model>

<verification>
- `npx jest __tests__/migration-229.test.ts` passes (Task 1).
- `npx jest lib/team-tier/qualification.test.ts` passes (Task 2).
- `npx jest lib/team-tier/notify-staff.test.ts` passes (Task 3).
- `npx jest app/api/team-tier-leads/route.test.ts` passes (Task 4).
- `npm run typecheck:strict` passes across all new/edited files.
- `npm run lint` passes with zero warnings (`--max-warnings=0`).
- `npm run security:migrations:verify` passes (migration 229 is invisible to this script's
  hardcoded 214-217 candidate list, per this plan's Context verified-facts table).
- `npm test -- --runInBand` passes in full (no regression in any existing suite, including the
  sibling 261004-sas plan's own test files if it has landed first).
- `npm audit --omit=dev --audit-level=moderate` and `npm run audit:gate` pass.
- Manual: Task 7's full walkthrough, including the two-notification-bell check (BD fires, self
  serve does not) and the restricted-nav check for a non-bd/leadership staff role.
</verification>

<success_criteria>
- A visitor with no account can complete the three-question flow at `/team-fit` and reach one of
  exactly two endings, both literally true given what this plan built and given the current
  invite-only beta state.
- The >10/not-sure ending is backed by a durable row plus a real fan-out notification to every
  `bd`+`leadership` staff member -- never a single arbitrary pick.
- The <=10 ending never claims self-serve Team signup exists; it points at the real, current
  action (request an invite) and keeps the onboarding-help offer open.
- Nothing in this feature creates a Client Partner, writes to `buyer_orgs`/`buyer_members`, or
  reuses `/admin/crate-requests`.
- `team_tier_leads` is zero-RLS-policy + REVOKE ALL, reachable only via service-role routes.
- The migration is authored but NOT pushed by the executor; Task 7's checkpoint is where the
  owner reviews and pushes it.
- Q2's bands and the "not sure" routing default are shipped exactly as marked-provisional drafts,
  not silently finalized.
- Zero lines changed in `components/catalogue/*`, `buyer_orgs`/`buyer_members`-reading code, or
  `app/(auth)/signup/page.tsx` -- no collision with the Writer's Room refactor or the concurrent
  261004-sas plan.
- Full CI validate-job gate is green; a PR against `main` is open.
- The todo's own "See if Team fits shipped" claim is corrected in its close-out note, not left
  standing as true.
</success_criteria>

<output>
Create `.planning/quick/261004-ttq-team-tier-questionnaire/261004-ttq-SUMMARY.md` when done.
</output>
