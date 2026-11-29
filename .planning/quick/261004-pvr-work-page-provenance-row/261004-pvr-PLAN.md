---
phase: 261004-pvr
plan: 01
type: execute
wave: 1
depends_on: []
files_modified:
  - app/(artist)/vault/works/[workId]/page.tsx
  - lib/catalogue/origin-row.ts
  - lib/catalogue/origin-row.test.ts
  - .planning/todos/pending/2026-10-04-work-page-provenance-row.md
autonomous: false
requirements: [QUICK-261004-PVR]

must_haves:
  truths:
    - "A signed-in work viewer who is granted idea_access (owner or idea_members row) on at least one of the work's origin ideas sees a 'From an idea' row: idea title, a relative 'captured-at' timestamp, and a working 'View original' link into /ideas."
    - "If Task 1's decision is 'gate to idea access' (Option B): a signed-in work viewer with NO idea_access on any origin idea sees no provenance row at all -- not an empty shell, no title/timestamp leak."
    - "If Task 1's decision is 'status quo' (Option A): every work viewer sees the row exactly as today, just restyled to bench tokens with a timestamp added -- no gating code is added."
    - "No migration, new table, or new column is introduced -- the feature is additive TypeScript/JSX over tables, RPCs and indexes that already exist (idx_ideas_promoted_work, idea_access_level(), resolveIdeaAccess())."
    - "The row's classes are all tailwind.config.ts token utilities -- no retired lavender rgba literal and no raw dark-blue hex survive in the diff."
  artifacts:
    - lib/catalogue/origin-row.ts
    - lib/catalogue/origin-row.test.ts
  key_links:
    - "page.tsx's existing originIdeas fetch (currently lines ~397-409) -> lib/ideas/access.ts's resolveIdeaAccess() -> lib/catalogue/origin-row.ts's pure pickVisibleOriginIdeas()/timeAgo() -> the restyled render block (currently lines ~868-880)"
    - "resolveIdeaAccess() -> migration 169's idea_access_level() / the ideas_select and idea_members_select RLS policies -- the single existing authorization source of truth this task reuses rather than reimplements"
---

<objective>
Finish the work-page provenance row ("FROM AN IDEA" per the bench) that the Writer's
Room restyle (261004-wrr) cut as a todo on the belief that it needed a work->idea
reverse lookup "that doesn't exist yet."

**That belief is false and this plan corrects it before doing anything else.** The
reverse lookup, the service-role fetch, and a rendered provenance block already ship on
`main` today (`app/(artist)/vault/works/[workId]/page.tsx`, added by commit `c69916b4`,
2026-09-03 -- five weeks before the 261004-wrr session that re-described it as missing).
What is genuinely missing, verified against the live code in this plan: a relative
timestamp (the data is fetched, never rendered), the bench's visual treatment (current
classes are a plausible-but-different ad hoc style), and -- the real gap, unaddressed by
either the original 2026-09-03 build or the 2026-10-04 todo -- an explicit answer to
"who is allowed to see the originating idea's title," which today is answered
implicitly (everyone with work access, including a collaborator added to the work long
after promotion and with zero relationship to the idea) rather than deliberately.

Purpose: close the actual gap (timestamp, bench styling, an owner-decided access rule)
without rebuilding what already works, and leave a correct record of what shipped in
2026-09-03 for the next planner who reads the todo.

Output: a restyled, access-decided provenance row on the Writer's Room page; two new
pure, unit-tested helper functions; the stale todo corrected or closed.
</objective>

<execution_context>
@$HOME/.claude/gsd-core/workflows/execute-plan.md
@$HOME/.claude/gsd-core/templates/summary.md
</execution_context>

<context>
@./.claude/CLAUDE.md
@lib/ideas/access.ts
@lib/ideas/schema.ts
@lib/catalogue/access.ts
@tailwind.config.ts

## Verified facts this plan rests on (file:line) -- and the brief's claims that were false

Every claim below was confirmed against the actual source in this session, not inferred
from the todo or the bench. Where a claim in the captured todo
(`.planning/todos/pending/2026-10-04-work-page-provenance-row.md`) or the 261004-wrr
SUMMARY turned out false, it is marked so explicitly.

| Claim | Status | Evidence |
|---|---|---|
| `promotedWorkId: string \| null` exists on the idea record; `IdeaState` includes `'promoted'` | TRUE | `lib/ideas/schema.ts:44` and `:8` |
| Ideas are server-persisted (not browser/client storage) | TRUE | `supabase/migrations/169_ideas_inbox.sql:6-34` -- `public.ideas` table, RLS-enabled |
| `promoted_work_id` needs an index; "likely" one if not already present | **FALSE** | `supabase/migrations/169_ideas_inbox.sql:30` -- `CREATE INDEX idx_ideas_promoted_work ON public.ideas (promoted_work_id) WHERE promoted_work_id IS NOT NULL` already exists, added 2026-09-03. **No migration is needed by this plan**, for either access option below. |
| "There is no query that, given a work id, finds the idea whose `promotedWorkId` equals it" (todo, and 261004-wrr SUMMARY: "it needs a work->idea reverse lookup that doesn't exist yet") | **FALSE** | `app/(artist)/vault/works/[workId]/page.tsx:397-409` already runs exactly this query (`service.from('ideas').select('id, title, captured_at').eq('promoted_work_id', workId)...`), merged with a second source via `idea_work_version_links`, deduped, sorted ascending by `captured_at`. Added by commit `c69916b4` ("Build Ideas and Lyric Lift with security hardening"), 2026-09-03 -- five weeks before the todo that describes it as absent. |
| "There is nothing to render in an origin row" / origin row needs a new prop into `WorkPage`/`WorkHeader` | **FALSE** | `app/(artist)/vault/works/[workId]/page.tsx:868-880` already renders a "Started as an idea" block, sibling to (not a prop of) `<WorkPage>`, between `<Topbar>` and `<WorkPage>` -- i.e. already positioned just below the page header, matching the bench. No `WorkHeader`/`WorkPage` prop change is needed; adding one now would be pure plumbing churn over code that already has full server-side data access at its render site. |
| `WorkHeader` exists as its own component (not inline in `WorkPage.tsx`) | TRUE | `components/catalogue/WorkHeader.tsx` (284 lines), imported and rendered by `components/catalogue/WorkPage.tsx` |
| Current render shows idea title(s) but never the fetched timestamp | TRUE (the real gap) | `captured_at` is selected at `page.tsx:399,404` but `originIdeas.map(idea => idea.title)` at `:873` never reads it |
| A work can legitimately have >1 origin idea (not just a defensive merge that never fires) | TRUE -- upgraded from the original plan's assumption | `promote_idea_to_work()` (`supabase/migrations/169_ideas_inbox.sql:222-307`) accepts an optional `p_target_work_id`; `app/api/ideas/[ideaId]/promote/route.ts:7,19` exposes `targetWorkId` as a live, client-reachable field. Each call sets `ideas.promoted_work_id = target_work_id` for the idea being promoted/merged -- so an existing work that receives two separate promotions over time legitimately accumulates two distinct origin ideas, each possibly owned/visible to a different person. The row must handle 0, 1, or several visible origin ideas, not assume exactly one. |
| A relative-time helper already exists somewhere reusable | FALSE as a *shared* helper, TRUE as a *convention* | No exported/shared formatter exists. The established, **documented** convention in this exact subsystem is a byte-identical local copy per consumer: `components/profile/ActivityFeed.tsx:12-17` (original), explicitly re-copied (not imported) at `components/catalogue/DiaryFeed.tsx:103-108`, whose own comment (`:16`) states why: "`timeAgo()` below is a deliberate local copy ... not an import." This plan follows that convention rather than introducing a shared formatter. |
| `.origin`'s bench colour literals | Read and translated, not copied | `private/bench/index.html` `.origin` rule: `border:1px solid var(--border)` (under the bench's own `data-ground="neutral"`, `--border` is `rgba(255,255,255,.08)` -- byte-identical to this project's `hair` token) + `background:rgba(199,203,247,.03)` (a **retired-lavender literal that survives the neutral ground switch** -- per this project's established mapping, `rgba(199,203,247,.N)` (any) translates to `lav/[.N]`, never copied verbatim); `.tag{color:var(--lav-dim)}` -> `lavdim`; `.spark{color:var(--fg)}` -> `white`; `.when{color:var(--lav-dim)}` -> `lavdim`; `.go{color:var(--indigo)}`/`:hover{color:var(--fg)}` -> `brandindigo` / `hover:text-white`. Token source: `tailwind.config.ts:14-23`. |
| A parallel branch (#138, `studio-notes-scope-by-kind`) is in CI and will land before execution | **STALE as of this planning pass** | `git log --oneline -1 main` = `5b4c0945` = PR #138's merge commit; `gh pr view 138` reports `state: MERGED`, `baseRefName: main`. #138 is already on `main`. Re-verify with `git fetch origin main && git log -1 origin/main` before executing anyway -- a session can run hours after planning. |
| No existing `page.tsx` in this repo has an automated test | TRUE | `find app -iname "page.test.ts*"` returns zero matches anywhere in the repo. Server Component pages here are verified by typecheck + lint + human-check, never jsdom-rendered (`jest.config.js:49`, `testEnvironment: 'node'`); decision/formatting LOGIC is pulled into `lib/` and unit-tested there instead (`lib/catalogue/access.ts`'s own header comment states this split explicitly: "the DECISION is pure and is the thing worth testing ... the WRAPPER is thin I/O ... contains nothing worth testing"). Task 2 below follows that exact precedent rather than attempting to unit-test `page.tsx` directly or skip automated coverage. |

## THE ACCESS QUESTION -- read before Task 1

`app/(artist)/vault/works/[workId]/page.tsx:397` fetches `originIdeas` with
`createServiceClient()` -- the service-role client, which bypasses every RLS policy on
`public.ideas`, including `ideas_select`'s own gate
(`supabase/migrations/169_ideas_inbox.sql:175-177`, which otherwise restricts a row to
its owner or an `idea_members` row via `idea_access_level()`). The render at `:868-880`
then shows every fetched idea's `title` to **any viewer who passes `resolveWorkAccess`
at the 'contribute' tier** (`lib/catalogue/access.ts:112-123`) -- a fact about the
*work*, with no check at all against the viewer's relationship to the *idea*.

Two facts make this a live, not theoretical, question:

1. **Work membership and idea membership are added by different, disconnected code
   paths.** `app/api/works/[workId]/members/route.ts` adds a work collaborator from the
   user's own `collaborators` address book -- it has no idea in scope and makes no
   `idea_members` check or insert. A collaborator added to a work six months after
   promotion, who never saw the originating idea, sees its title today.
2. **An idea can be merged into a work its promoter does not own.**
   `promote_idea_to_work(p_target_work_id=...)` only requires the actor to hold
   `administer` tier on the target work, not ownership of it (migration
   169:260-266) -- so the target work's actual owner, and every other existing
   collaborator on it, can see a stranger's idea title surface in their own room.

`resolveWorkAccess`/`decideWorkAccess` (`lib/catalogue/access.ts`) is this codebase's
single enforced answer to "may this person act on this work" -- and it deliberately
never asks about idea membership, by design (its own header comment: "Creative access
is an identity-and-membership decision only"). Nothing in the codebase currently
decides "may this person see this idea's title on a work page," which is a narrower
question than work access. Task 1 makes that decision explicit instead of leaving it
implicit in what the service-role query happens to return.

**This plan does not pick an answer. Task 1 is the owner's decision**, per this
repo's own standing rule on unresolved access questions in a rights product -- the two
concrete options, each cheap and requiring no migration:

- **Option A -- status quo.** Keep the row visible to every viewer who has work access,
  regardless of idea membership. Zero new queries; today's exposure (idea `title` and,
  after this plan, a timestamp -- never the private `note`/`transcript`, which stay
  unfetched) continues unchanged, just restyled.
- **Option B -- gate to idea access.** Before rendering, check each origin idea with
  the existing `resolveIdeaAccess(supabase, ideaId, user.id)` helper
  (`lib/ideas/access.ts:6-19` -- already used by the promote route, already respects
  RLS, already tested by nothing new this plan needs to write) and show only the
  ideas the current viewer is the owner of or a member of. A viewer with no granted
  idea sees no row at all.

</context>

<source_audit>

| Source | Item | Coverage |
|---|---|---|
| TODO (brief) | Reverse lookup work->idea | **ALREADY SHIPPED** -- corrected in `<context>`, nothing to build |
| TODO (brief) | Pass resolved idea into WorkPage/WorkHeader as new prop | **SCOPED OUT** -- unnecessary; render site already has full server data access as a `page.tsx` sibling of `<WorkPage>`; threading through props is churn with no behavioral benefit |
| TODO (brief) | Port `.origin`'s visual treatment using project tokens | COVERED -- Task 2 |
| BRIEF | Relative timestamp | COVERED -- Task 2 (`timeAgo`, deliberate local copy per established convention) |
| BRIEF (must_resolve) | Who is allowed to see the originating idea | COVERED -- Task 1 (owner decision), Task 2 (implements the chosen option) |
| CONSTRAINT | No new dependency; reuse existing components/patterns | COVERED -- reuses `resolveIdeaAccess`, `idx_ideas_promoted_work`, the `timeAgo`-local-copy convention, and the pure-decision/thin-wrapper split from `lib/catalogue/access.ts`; no new component |
| CONSTRAINT | Check for existing relative-time helper before building one | COVERED -- `<context>`; none shared, convention is local copy, followed |
| CONSTRAINT | PR #138 merge-timing note | COVERED -- `<context>` notes it is already merged into `main`; Task 2's action re-verifies at execution time regardless |
| CONSTRAINT | Never `git add -A`; parallel session git hygiene | COVERED -- every task's action |
| CONSTRAINT | Full Verification Gate; no `npm run build`; `audit:gate` not `npm audit --audit-level=high` | COVERED -- Task 2 |
| CONSTRAINT | Ship through a PR against `main` | COVERED -- Task 2 |

No gaps. One scope correction (the reverse lookup/prop items were already satisfied by
existing code) and one scope addition the brief did not anticipate (multi-idea
visibility filtering, required because `p_target_work_id` makes >1 origin idea per
work a real, reachable case -- see `<context>`).

</source_audit>

<tasks>

<task type="checkpoint:decision" gate="blocking">
  <name>Task 1 (blocking gate): Decide who may see the work-page provenance row</name>
  <action>
    This is a BLOCKING decision gate, not implementation work. Do not start Task 2 until
    the owner picks an option below. Present the decision and the two options to the
    owner, record the resume-signal answer verbatim in this plan's SUMMARY, and only
    proceed to Task 2 once an option is chosen.
  </action>
  <decision>
    Should the work-page provenance row ("From an idea") be visible to every work
    viewer regardless of idea membership (Option A, today's shipped behavior), or
    gated so only a viewer with idea access (owner or `idea_members` row) sees it
    (Option B)?
  </decision>
  <context>
    This block already ships on `main` (`app/(artist)/vault/works/[workId]/page.tsx:868-880`,
    live since 2026-09-03) and currently shows the originating idea's `title` to
    *anyone with work access* -- not anyone with idea access. Those are different
    sets of people: a collaborator can be added to a work long after promotion with
    zero relationship to the idea (`app/api/works/[workId]/members/route.ts` adds
    work members from the `collaborators` address book, with no idea check at all),
    and an idea can be merged into a work its promoter does not own
    (`promote_idea_to_work(p_target_work_id=...)` only requires `administer` tier on
    the target work, not ownership of it -- `supabase/migrations/169_ideas_inbox.sql:260-266`,
    exposed live via `app/api/ideas/[ideaId]/promote/route.ts`).

    Only the idea's `title` and a timestamp are ever involved (the private `note` and
    `transcript` fields are never fetched by this row, in either option) -- so the
    exposure is bounded, but a title is free-text the idea's owner chose and may not
    want a later-added collaborator, or a work owner who didn't start the idea, to see.

    Neither option requires a migration. Both are cheap: Option A is literally today's
    code, restyled. Option B adds one reusable, already-written, RLS-respecting check
    (`resolveIdeaAccess`, `lib/ideas/access.ts`) per origin idea (at most 5, almost
    always 1) before rendering.
  </context>
  <options>
    <option id="status-quo">
      <name>Option A -- status quo (visible to all work viewers)</name>
      <pros>Zero new authorization logic to review or maintain; matches what has
      already been live for five weeks with no reported incident; title-only
      exposure is modest.</pros>
      <cons>A collaborator with no relationship to the idea, or a work owner who
      received a merge from someone else's idea, sees that idea's title and (after
      this plan) its timestamp. Not something this plan introduces, but something it
      would knowingly ship forward without a decision on record.</cons>
    </option>
    <option id="gate-to-idea-access">
      <name>Option B -- gate to idea access (owner's suggested default if undecided)</name>
      <pros>Matches "only the person who promoted it sees the row" exactly where the
      viewer has no idea relationship; reuses an existing, already-correct helper;
      closes the merge-into-an-owned-work exposure the brief did not originally know
      about.</pros>
      <cons>A work collaborator who *does* have a real relationship to the idea but
      lost their `idea_members` row after promotion (e.g. removed from the idea later)
      would stop seeing the provenance row even though they remain a work
      collaborator -- an edge case, not expected to occur in the current UI since
      nothing currently removes an idea member post-promotion.</cons>
    </option>
  </options>
  <resume-signal>Reply "status-quo" or "gate-to-idea-access".</resume-signal>
</task>

<task type="auto" tdd="true">
  <name>Task 2: Restyle the provenance row to the bench, add the timestamp, implement the decided access rule</name>
  <files>
    lib/catalogue/origin-row.ts,
    lib/catalogue/origin-row.test.ts,
    app/(artist)/vault/works/[workId]/page.tsx
  </files>
  <behavior>
    - `timeAgo(iso)`: `< 1m` -> `"1m ago"` (floor clamped to 1, matching
      `ActivityFeed.tsx`/`DiaryFeed.tsx`'s existing clamp); `< 1h` -> `"Nm ago"`;
      `< 1d` -> `"Nh ago"`; `< 7d` -> `"Nd ago"`; `>= 7d` -> a `"Mon D, YYYY"` date
      string (byte-identical bucket behavior to the existing local copies).
    - `pickVisibleOriginIdeas(ideas, grantedIds)`: returns only the ideas whose `id`
      is in `grantedIds`, preserving input order; an empty `grantedIds` set returns
      an empty array; a `grantedIds` set containing ids not present in `ideas` does
      not add anything.
    - Type-level: both functions are plain exported functions taking only data (no
      Supabase client, no React) -- confirmed by the test file importing zero
      `@supabase/*` and zero `react` modules.
  </behavior>
  <action>
Re-verify the PR #138 merge status first (`git fetch origin main --quiet && git log
-1 origin/main` should still show `5b4c0945` or a descendant of it) and re-read
`app/(artist)/vault/works/[workId]/page.tsx` fresh before editing -- its line numbers
are cited above from this planning pass and a session hours later may find them
shifted.

**Step A -- create `lib/catalogue/origin-row.ts`.** Export `timeAgo(iso: string): string`
as a deliberate local copy of `ActivityFeed.tsx`/`DiaryFeed.tsx`'s existing `timeAgo`
body (same bucket thresholds, same clamp, same trailing `toLocaleDateString` fallback)
-- add a one-line comment stating it is a deliberate copy per that file's own
precedent, not an import, consistent with why those two copies already exist
independently of each other. Export `pickVisibleOriginIdeas<T extends { id: string }>(ideas: T[], grantedIds: Set<string>): T[]`
as a pure filter with no I/O. This file imports nothing from `@/lib/supabase/*` and
nothing from `react` -- it exists specifically so the access *decision* and the
*formatting* are unit-testable without a Supabase mock or a DOM, mirroring
`lib/catalogue/access.ts`'s own documented pure-decision/thin-wrapper split.

**Step B -- write `lib/catalogue/origin-row.test.ts`** covering the `<behavior>` cases
above directly (no Supabase, no React, no mocks -- plain function calls on fixture
data and ISO strings relative to a fixed `Date.now()` stub if needed for the bucket
boundaries).

**Step C -- wire into `app/(artist)/vault/works/[workId]/page.tsx`.** Leave the
existing `originIdeas` fetch (the merge of `promoted_work_id` + `idea_work_version_links`
sources, currently around lines 397-409) untouched -- it is correct and, per this
plan's research, is the only path that correctly surfaces a work that has accumulated
more than one origin idea via repeated merges.

If Task 1's decision was **"gate-to-idea-access"**: import `resolveIdeaAccess` from
`@/lib/ideas/access` and `pickVisibleOriginIdeas`/`timeAgo` from
`@/lib/catalogue/origin-row`. Immediately after `originIdeas` is computed, resolve
access for every entry in parallel against the *session* client (`supabase`, not
`service` -- `resolveIdeaAccess` already respects this table's RLS, which is the
point), build a `Set` of granted idea ids, and derive
`visibleOriginIdeas = pickVisibleOriginIdeas(originIdeas, grantedIds)`.

If Task 1's decision was **"status-quo"**: skip the `resolveIdeaAccess` calls
entirely; `visibleOriginIdeas` is simply `originIdeas` (rename only, no gating). Add a
one-line comment at the render site recording that this was a deliberate owner
decision made in this plan's Task 1, dated, so a future reader does not have to
re-derive it from a chat log.

Then replace the existing render block (currently lines 868-880) to key off
`visibleOriginIdeas` instead of `originIdeas`, matching the bench's `.origin` rule
translated by token name (never by literal) per the mapping already worked out in
`<context>`: a `rounded-[10px] border border-hair bg-lav/[.03]` container (flex,
wrapping, `gap-[9px]`, `px-[13px] py-[9px]`); an uppercase `text-[9px] font-bold
tracking-[0.08em] text-lavdim` tag reading "From an idea"; the joined titles of
`visibleOriginIdeas` (unchanged join logic: `.map(idea => idea.title).join(' · ')`) in
`text-[12px] font-semibold text-white`; a `text-[11px] text-lavdim` relative timestamp
from `timeAgo(visibleOriginIdeas[0].captured_at)` (the query's own snake_case column
name -- do not rename it to `capturedAt` in transit; the earliest visible idea,
matching the array's existing ascending sort); and an `ml-auto text-[11px] font-semibold
text-brandindigo hover:text-white` link to `/ideas?idea=${visibleOriginIdeas[0]?.id}`
reading "View original →". Guard the whole block on `visibleOriginIdeas.length > 0`
(replacing the current `(originIdeas ?? []).length > 0` guard) so an empty result --
whether because there was never an origin idea, or because gating hid every one --
renders nothing, not an empty shell.

Do not touch `components/catalogue/WorkPage.tsx` or `components/catalogue/WorkHeader.tsx`
-- this block stays exactly where it already is, a sibling of `<WorkPage>` in the
server component, not a prop of either.

**Step D -- correct the stale record.** Edit
`.planning/todos/pending/2026-10-04-work-page-provenance-row.md`: add a short note at
the top stating the "what is missing" section was wrong (the reverse lookup and
render already shipped 2026-09-03) and that this todo was closed by this plan on
2026-10-04, then move the file to `.planning/todos/done/` (create that directory if it
does not exist) rather than deleting it -- the corrected record has value for whoever
reads 261004-wrr's SUMMARY next and wonders why it disagrees with the code.

**Step E -- run the full CI validate sequence** (`.claude/CLAUDE.md`'s Verification
Gate, verbatim): `npm run security:migrations:verify`, `npm run typecheck:strict`,
`npm run lint`, `npm test -- --runInBand`, `npm audit --omit=dev --audit-level=moderate`,
`npm run audit:gate`. Do not run `npm run build` (dev server is live on :3000 and it is
not part of CI's `validate` job).

**Git hygiene:** at plan start, 10 tracked files are modified and 8 are untracked, in a
tree unrelated to this plan's files (`app/(auth)/AuthBanner.tsx`, `app/help/page.tsx`,
`app/r/[projectId]/page.tsx`, `assets/marketing/*`, `components/buyer/BuyerTopNav.tsx`,
`components/nav/ArtistNav.tsx`, `components/nav/WorkspaceNav.tsx`,
`scripts/marketing-artifact.test.ts`, `scripts/marketing-assets.ts`, plus 8 untracked
paths under `.planning/` and `components/brand/`). Re-verify both counts are unchanged
before committing. **Never `git add -A`** -- stage only
`lib/catalogue/origin-row.ts`, `lib/catalogue/origin-row.test.ts`,
`app/(artist)/vault/works/[workId]/page.tsx`, the todo file's old and new paths, by
exact name. Commit on a new branch, push, and open a PR against `main` (protected;
direct pushes are rejected) -- the PR body must state which Task 1 option shipped and
link this plan.
  </action>
  <verify>
    <automated>npx jest lib/catalogue/origin-row.test.ts</automated>
  </verify>
  <done>
    `lib/catalogue/origin-row.ts`/`.test.ts` exist and pass; the Writer's Room page
    renders the restyled "From an idea" row with a visible relative timestamp and a
    working "View original" link; the row's visibility matches Task 1's chosen
    option exactly (ungated for Option A, filtered through `resolveIdeaAccess` for
    Option B); the todo file is corrected and moved to `.planning/todos/done/`; every
    CI validate-job command passes; a PR against `main` is open.
  </done>
</task>

<task type="checkpoint:human-verify" gate="blocking">
  <name>Task 3: Checkpoint — verify the provenance row's content, style, and access rule</name>
  <action>Pause for human verification. The developer runs the app and walks the steps in how-to-verify below; do not mark this plan complete until they reply with the resume-signal.</action>
  <what-built>
    The restyled, access-decided "From an idea" provenance row on a promoted work's
    page, plus a corrected record of what was already shipped.
  </what-built>
  <how-to-verify>
    1. On the PR's preview/branch, with the dev server running, sign in as the owner
       of a work that was promoted from an idea and visit
       `http://localhost:3000/vault/works/<that workId>`.
    2. Confirm the row reads "From an idea", shows the idea's title, a relative
       timestamp ("Nm/h/d ago" or a date if older than a week), and a "View
       original →" link that opens `/ideas` with that idea selected.
    3. Confirm the row's visual treatment reads as a quiet hairline-bordered strip
       (not a bright `lav/25` card) -- the grey `lavdim` tag/timestamp, white title,
       indigo link -- sitting just below the top bar, above the rest of the room.
    4. If Task 1's decision was "gate-to-idea-access": this is the one check that
       cannot be automated without a second authenticated account, consistent with
       this project's standing practice of verifying cross-account visibility
       organically rather than fabricating test accounts -- note for the record
       (not required to block merge) that confirming a *non-idea-member* work
       collaborator sees no row is still owed as an organic check once a real
       second collaborator exists on a promoted work.
  </how-to-verify>
  <resume-signal>Type "approved" or describe issues.</resume-signal>
</task>

</tasks>

<threat_model>
## Trust Boundaries

| Boundary | Description |
|----------|-------------|
| work viewer -> idea content | A viewer who cleared `resolveWorkAccess` at the 'contribute' tier (a work-level fact) reaches rendered idea data (`title`, `captured_at`) that migration 169's own RLS otherwise gates on idea-level ownership/membership -- the service-role fetch deliberately crosses that boundary today. |
| idea owner input -> rendered text | `idea.title` is free-text the idea's owner chose (via `normalizeIdeaTitle`, up to 200 chars) and is rendered verbatim to whichever viewers this plan's Task 1 decision allows. |

## STRIDE Threat Register

| Threat ID | Category | Component | Severity | Disposition | Mitigation Plan |
|-----------|----------|-----------|----------|-------------|-----------------|
| T-261004-pvr-01 | Information Disclosure | `app/(artist)/vault/works/[workId]/page.tsx` provenance render, reading via `createServiceClient()` | medium | mitigate | Task 1 makes the exposure an explicit, owner-made decision rather than an implicit side effect of using the service-role client; if "gate-to-idea-access" is chosen, Task 2 filters every rendered idea through the existing RLS-respecting `resolveIdeaAccess()` before render, so a viewer with no idea relationship sees nothing. If "status-quo" is chosen, the exposure is unchanged from what has shipped since 2026-09-03, now on the record rather than undocumented. |
| T-261004-pvr-02 | Information Disclosure | `promote_idea_to_work(p_target_work_id=...)` merging an idea into a work the promoter does not own | low | accept | Out of this plan's scope (it is the promotion RPC, not the render) -- the provenance row (Task 2) is the only consumer this plan controls, and it inherits whichever access rule Task 1 decides. Flagging the RPC's own merge-authorization posture for a future phase is out of scope here; noted so it is not lost. |
| T-261004-pvr-03 | Tampering | `idea=` query param on `/ideas?idea=<id>` ("View original" link target) | low | accept | Pre-existing route, unmodified by this plan; its own RLS (`idea_access_level()`) governs whether the destination page shows anything for a given viewer, independent of this row's own gating choice. |

</threat_model>

<verification>
- `npx jest lib/catalogue/origin-row.test.ts` passes.
- `npm run typecheck:strict` passes (new file, new imports in `page.tsx`, no `any`).
- `npm run lint` passes with zero warnings.
- `npm run security:migrations:verify` passes (no migration added or touched).
- `grep -rn "rgba(199,203,247" "app/(artist)/vault/works/[workId]/page.tsx" lib/catalogue/origin-row.ts` returns no matches (the retired-lavender literal, translated by token name per `<context>`, never copied in).
- `__tests__/palette-single-source.test.ts` still passes.
- Manual: the "From an idea" row renders with a real relative timestamp and the correct visibility for the chosen Task 1 option (human-check task).
</verification>

<success_criteria>
- The provenance row matches the bench's `.origin` treatment using only
  `tailwind.config.ts` tokens.
- A relative timestamp renders where today nothing does.
- The row's visibility is a deliberate, owner-made decision (Task 1), implemented
  exactly as decided (Task 2), not an accidental side effect of a service-role query.
- No migration was added. `lib/catalogue/origin-row.ts` is unit-tested in isolation
  per this repo's existing pure-decision/thin-wrapper convention.
- The stale "reverse lookup doesn't exist" claim is corrected in the todo record, not
  left to mislead the next planner.
- Full CI validate-job gate is green; a PR against `main` is open.
</success_criteria>

<output>
Create `.planning/quick/261004-pvr-work-page-provenance-row/261004-pvr-SUMMARY.md` when done.
</output>
