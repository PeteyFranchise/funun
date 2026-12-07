# Phase 42: Writer's Room — room shell - Research

**Researched:** 2026-12-05
**Domain:** Next.js 15 / React 18 client shell over Supabase Postgres; an announcement feed over an existing append-only evidence table; anonymous token-gated audio streaming; scoped design-token re-skin
**Confidence:** HIGH on the six questions asked (every answer is read from source with `file:line`); MEDIUM on the two places where a decision is still owner-gated and I recommend rather than report

> **Read `42-CONTEXT.md` and `42-RESCOPE-AGAINST-BENCH.md` first.** They carry the 29
> decisions and the boundary. This file does not restate them. It answers the six open
> technical questions, and it corrects **five factual claims** carried in CONTEXT.md and
> the 43/44 re-derivation that do not survive reading the source.

---

## Summary

The six questions have clean answers, and four of them are cheaper than CONTEXT.md assumes
while two are considerably more expensive.

**Cheaper than assumed.** The stream does not need a new events table: `work_diary_events`
(migration 138, now 14 kinds) already records every one of the four non-chat sources, and
`describeDiaryEvent()` (`lib/catalogue/diary.ts:174`) is already a pure row→`{headline,
consequence, date, accent}` mapper that the page already feeds with resolved names and
derived version numerals. `DiaryFeedEntry` already carries `playbackUrl` and
`playbackDurationSeconds` for `version` rows — which is d9's voice-note bubble. The
realtime channel the stream needs already exists and already admits `broadcast`. Tab order
has an exact in-repo home and an exact precedent. `is_favorite` is a two-line ALTER.

**More expensive than assumed.** (1) `½ width` is **not** a wiring job — the client branch
that rendered it was **deleted** by 261004-wr2 slice 4, so it must be rebuilt, and a shipped
test asserts its absence. (2) "d9 for the Writer's Room only" is **1,172 token usages plus
60 gradient usages inside `components/catalogue/` alone** — about 55% of the 2,136-usage
app-wide figure lives in this one directory, so the "room-only, port later" split saves far
less than it looks. (3) Light mode is **undesigned**: the r42 mockup is dark-only, and d9's
light variant changes **both accents' hues**, which invalidates the warm-test chip
separations measured on `#0e0d0b`.

**Primary recommendation:** the stream is a **union over `work_diary_events` plus exactly
one new table for chat**, rendered through the existing `describeDiaryEvent` mapper with a
kind filter; the skin is applied with **new, additive d9 token names** in Phase 42 and the
global tokens are converted to `var()` with channel triplets in 42.1; and **Phase 42 is
planned and branched from `origin/main`, not from `phase46-finding-handoff`**, which is 134
commits and 13 migrations behind and still on zod 3 while main is on zod 4.

---

## Project Constraints (from CLAUDE.md)

Directives the plan must satisfy, extracted verbatim in substance:

| Directive | Consequence for Phase 42 |
|---|---|
| **Verification Gate** — run every step CI's `validate` job runs before claiming green: `security:migrations:verify`, `typecheck:strict`, `lint` (`--max-warnings=0`), `npm test -- --runInBand`, `npm audit --omit=dev --audit-level=moderate`, `audit:gate`, `marketing:verify` | Every wave gate in the plan must list all seven. `lint` is load-bearing: a `react-hooks/exhaustive-deps` warning fails the build, and the stream + composer + dock are all effect-heavy |
| **`npm run build` is not part of validate and is unsafe under a live dev server** | Plans must not gate on `build`; use `typecheck:strict` |
| **`main` is protected; ship through a PR, never by pushing `main`** | Plus (verified, memory): the merge gate is a ruleset with a `code_scanning` rule at high-or-higher, so a green `validate` is not sufficient |
| **A plan is only as true as its claims about the code** — verify every factual claim with a `file:line`, mark anything unconfirmable UNVERIFIABLE | This document does that; §Corrections is what it found |
| **Absence claims require enumerating the search space** | Every absence claim below states what was searched |
| **No dashes in any user-facing string; copy voice is industry-cool, never corporate** | Applies to every new string: composer placeholder, ToDos section headings, share-page notice, empty states |
| **GSD workflow enforcement** — no direct repo edits outside a GSD command | Phase 42 executes via `/gsd-execute-phase` |
| **Repository is PUBLIC** | The share-link access log's schema, retention and notice text all land on the public internet. Do not commit sample IP or geo data in fixtures |
| **Migration behavioural verification** — text-lock tests cannot catch runtime SQL | Each of Phase 42's migrations needs a text-lock test **and** an owner-run production probe asking whether the privilege is GONE, not whether the statement ran |
| **Account vocabulary** — Member / limited guest / Funūn Team Member; Client Partner is a relationship | A share-link viewer is a **limited guest context**, not a Member. Say so in the plan's language |

**Note — CLAUDE.md's Technology Stack section is stale.** It states Next.js 15.0.0,
`@supabase/supabase-js` 2.45.0, `@supabase/auth-helpers-nextjs` 0.10.0, Zod 3.23.0, "up to
250MB per track". Verified actuals on `origin/main`: Next **^15.5.29**, supabase-js
**2.109.0**, **`@supabase/ssr` 0.10.0** (auth-helpers is not a dependency), zod **^4.6.7**,
and the Writer's Room per-take cap is **50MB** (`lib/catalogue/audio-mime.ts:17`).
`[VERIFIED: git show origin/main:package.json]`

---

## Corrections — five claims in the upstream docs that do not survive reading the source

These are listed first because two of them change the phase's size.

### C-1 — `½ width` is a REBUILD, not a wiring job. CONTEXT.md is wrong on this.

CONTEXT.md `## Migrations` says: *"**Not** `½ width` — 176 and its route already exist"*, and
the 43/44 re-derivation says *"**Only the client call is missing.** So `½ width` lyric
placement is a *wiring job and needs no migration*."*

The database half is true. The client half is not.

- `LyricsPad.tsx:49-57`: *"this component used to also interleave whole-song 'room modules'
  … via a `roomModules` prop and a private per-viewer `work_room_layouts` layout — the
  'hybrid grid.' Slice 2 moved those three surfaces to WriterRoomTabs … and stopped
  supplying `roomModules`, which left that branch permanently unreachable; **slice 4 removed
  it for good.** This component now renders lyric blocks ONLY — no module is, **or can be**,
  placed between them."*
- Confirmed by enumeration: `components/catalogue/LyricsPad.tsx` is 737 lines and contains
  **zero** occurrences of `half`, `'full'`, or any width prop (searched the whole file for
  `half|'full'|width`; the one hit is the prose "the second half" at `:37`).
- `WorkPage.tsx:181-186` types `roomLayout` as *"Accepted here only so the server page's
  existing prop keeps type-checking; WorkPage no longer reads or forwards it. **Slice 4 is
  where this prop, and the `work_room_layouts` persistence behind it, actually gets
  removed.**"*
- A shipped test **asserts the absence**: `WorkPage.test.tsx:587-600` —
  `expect(markup).not.toContain('data-writer-room-grid')` and
  `.not.toContain('Snap lyrics together')`.
- Enumerated the production callers of `lib/catalogue/writer-room-layout.ts`: the **only**
  one outside its own test is `parseWriterRoomLayout` at
  `app/(artist)/vault/works/[workId]/page.tsx:24,278`. `reconcileWriterRoomLayout`,
  `setWriterRoomItemWidth`, `snapWriterRoomLyrics`, `lyricOrderFromWriterRoomLayout` and
  `WRITER_ROOM_MODULE_KEYS` have **zero** production callers. Search space: every `.ts`/`.tsx`
  in the repo excluding `node_modules`, `.next` and `.claude/worktrees`.
- No client fetch to `/api/works/[workId]/layout` exists anywhere (same search space).

**So:** reviving `½ width` reverses a shipped decision (`canvas-vs-tabs`, slice 2/4), rebuilds
a deleted branch inside a 737-line component, and **changes a passing test that currently
proves it is gone**. It also needs a layout-schema decision: the existing
`WRITER_ROOM_MODULE_KEYS` are `module:versions|diary|notes` — three module keys for a
seven-tab index. `[VERIFIED: source read + caller enumeration]`

### C-2 — "C2a holds 256" is stale. 256 is FREE; 254 and 255 are taken.

`origin/main` migration numbers, enumerated exhaustively for 243–257:

| 243 | 244 | 245 | 246 | 247 | 248 | 249 | 250 | 251 | 252 | 253 | 254 | 255 | 256 | 257 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| absent | ✓ | ✓ | ✓ | ✓ | ✓ | absent | absent | ✓ | ✓ | ✓ | ✓ | ✓ | **free** | **free** |

254 is `254_split_sheet_attachments_name_their_songs.sql`, 255 is
`255_pre_c2a_split_sheet_transactional_rpcs.sql` — **C2a already consumed its numbers.**
And `50.5C2a-PLAN.md:157-166` rules: *"**The contract migration gets NO fixed number.** …
**C2a may use 254** after that revalidation"*, with 249 and 250 retired.

**So:** Phase 42 should claim **256 onward**, and must apply the revalidation mechanism
`50.5C2a-PLAN.md:171-177` mandates — recheck against the migration directory, the production
ledger, and every in-flight claimed number immediately before merge, renaming the file and
its test references if the ceiling moved. **The 50.5 contract slice's unnumbered migration
is the live collision risk**, because its "earliest possible" now falls at 256 too.
`[VERIFIED: git ls-tree origin/main + 50.5C2a-PLAN.md:150-177]`

### C-3 — the working branch is the wrong base: 134 commits and 13 migrations behind, and on zod 3 while main is on zod 4.

- `git rev-list --count HEAD..origin/main` → **134**.
- `supabase/migrations` max on `phase46-finding-handoff` → **242**; on `origin/main` → **255**.
- `origin/main` `package.json`: zod **^4.6.7**, next **^15.5.29**, sentry **^10.78.0**.
  Installed in this checkout: zod **3.25.76**.
- `scripts/audit-gate.ts` on main: *"The zod deferral (GHSA-MRHX-C7XC-M3W5) was removed on
  2026-11-28 when the upgrade actually landed."* The 2026-12-21 deferral-expiry risk recorded
  in memory is **closed on main**.
- `components/catalogue/` and `lib/catalogue/` are byte-identical between the branch and
  `origin/main` — the entire 134-commit delta in the phase's own surface is migrations. So
  rebasing costs nothing in merge conflict and buys the correct migration ceiling.

**So:** every zod schema Phase 42 writes targets **zod 4**. Note that
`writer-room-layout.ts:65-66` still uses `z.ZodIssueCode.custom` on main under zod 4 with CI
green, so that API survives — but new schemas should not copy a deprecated form.
`[VERIFIED: git rev-list / git ls-tree / git show origin/main:package.json / git diff --stat]`

### C-4 — "anchored comments never post to the stream" (D-02) is already false at the database tier.

Migration 146 adds a `'comment'` diary kind and **two triggers on
`work_lyric_block_comments`**: `capture_work_lyric_comment_opened` (146:240, fires on any
root-thread INSERT — `IF NEW.parent_comment_id IS NOT NULL THEN RETURN NEW` at :248-250) and
`capture_work_lyric_comment_resolution` (146:274, fires on any `resolved_at` change). So
opening, resolving and reopening a **per-block lyric comment** already writes a diary row,
and `describeDiaryEvent` already renders all three (`lib/catalogue/diary.ts:286-315`).

**So:** if the stream is a view over the diary, D-02 is violated **by construction** unless
the stream explicitly filters `kind = 'comment'`. That filter is a one-line change and it
must be a named, tested requirement, not an implementation detail — otherwise the first
lyric comment floods the room exactly as D-02 forbids. Timed take comments
(`work_version_comments`) are safe: no diary trigger exists for them (search space: every
`work_diary_events` INSERT across all 255 migrations — writers are 138, 145, 146, 161, 165,
166, 167, and none touches `work_version_comments`). `[VERIFIED: migration 146:229-305]`

### C-5 — the migration ledger in CONTEXT.md is missing two tables.

CONTEXT.md lists four: `is_favorite`, share-link table, access log, tab order. But D-04
("chat is back in scope") and D-18 ("ToDos joins the index") each need storage that does not
exist.

- **No chat/messages table for a work exists.** Search space: all **229** `CREATE TABLE`
  statements across `supabase/migrations/*.sql`, matched case-insensitively with and without
  the `public.` prefix, then filtered for `messag|chat|thread|convers|reply|feed|stream`.
  Hits: `dm_messages`, `dm_threads`, `dm_thread_reads` (Phase 12 DMs),
  `playbook_review_messages`/`_threads` (staff wiki), `idea_comments`,
  `work_lyric_block_comments`, `work_version_comments`, `work_studio_notes`. **None is a
  room-level message stream.**
- **No work-scoped task table exists.** Same enumeration filtered for `task|todo`. Hits:
  `onboarding_tasks` (AE handoff), `playbook_incident_tasks`,
  `playbook_workflow_run_tasks`, `song_passport_tasks`. The last one is work-scoped and
  nearly the right shape — and is **unusable**, see §6b.

**So the real count is five to six migration files, not four.** `[VERIFIED: exhaustive CREATE TABLE enumeration]`

---

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|---|---|---|---|
| Stream read (announcement rows) | **API / server component** | — | `app/(artist)/vault/works/[workId]/page.tsx` already loads 60 diary rows, resolves `namesById` and `versionNumerals`, and mints signed URLs. The stream is one more projection of that same pass |
| Stream write (chat message) | **API route** | Database (validation trigger) | Follows `notes/route.ts`: session → `resolveWorkAccess('contribute')` → rate limit → service-role insert. Author identity must never come from the body |
| Stream live update | **Browser (Realtime broadcast)** | — | The `writers-room:{workId}:presence` channel already exists with `broadcast: { ack: true, self: false }` and five event names |
| Tab index + ordering UI | **Browser** | API (persist) | `@dnd-kit/sortable` ^10.0.0 is already a dependency. Order is presentation |
| Tab order persistence | **Database (`user_profiles` column)** | API route (service role) | D-22 requires per-person, cross-device. 157/158 are the exact precedent |
| Take browser sort/filter/search | **Browser** | — | All inputs (`source`, `label`, `createdAt`, `isWorking`, `archivedAt`) already reach the client on `VersionCardData` |
| `is_favorite` / keeper toggle | **Database (RLS + guard trigger)** | API route | 239's `work_versions_update_owner_or_member` policy already admits any work member; the guard trigger decides which columns |
| Docked transport | **Browser** | — | `take-transport.ts`'s module-level `currentPlayerId` registry (`:106-123`) is already the single-active-player authority |
| Share-link mint / revoke | **API route** | Database (hash + expiry columns) | Plaintext token exists only in the 201 response |
| Share-link redeem + playback | **Server component (anonymous)** | Database (DEFINER validate RPC) | `app/r/[projectId]/page.tsx:81-93` is the precedent; signing must stay server-side because the bucket is private |
| Share-link access log write | **Server (service role only)** | Database (no client policy at all) | Personal data. Migration 218's posture: RLS on, zero policies, `service_role` gets SELECT+INSERT and nothing else |
| Access-log retention | **Database (DEFINER prune fn)** | Vercel cron | 218 + `app/api/cron/auth-diagnostics-retention/route.ts` + `vercel.json` is a complete, live three-part precedent |
| d9 skin | **CSS / Tailwind config** | — | Not a component concern; see §4 |

---

## Q1 — Where do the stream's rows come from?

### What `work_diary_events` actually is

Created in migration 138 (600 lines, exhaustively read). Shape at `138:66-75`:

```
id · work_id (FK works ON DELETE CASCADE, NOT NULL) · kind (TEXT, CHECK) ·
actor_user_id (FK auth.users, NULLABLE) · payload (JSONB NOT NULL DEFAULT '{}') · created_at
```

`idx_work_diary_events_work_id` on `(work_id, created_at DESC)` at `138:77`.

**It is append-only to every client, by doctrine and by grant.** `138:85-89` creates exactly
one policy — SELECT, for owner-or-member through migration 136's helper pair — and `138:91`
is `REVOKE INSERT, UPDATE, DELETE ... FROM authenticated, anon`. The header at `138:18-31`
states the rule and the reason: *"There is deliberately no UPDATE policy and no DELETE policy
anywhere in this phase, and none may be added. WHY: A DIARY ENTRY IS EVIDENCE."*

**The `kind` CHECK has been extended four times**, always by `DROP CONSTRAINT IF EXISTS` +
`ADD CONSTRAINT` restating the full list. Current list, 14 values (`167:96-101`):

```
version · lyric_edit · roster · sheet · ai_entry · rename · reorder · detach · note ·
comment · producer_handoff · producer_handoff_received · producer_mix_returned ·
producer_mix_reviewed
```

**Every kind but one arrives from a SECURITY DEFINER trigger.** Writers enumerated across all
255 migrations: 138 (nine triggers), 145 (`lyric_edit` restore), 146 (`comment` ×2), 161
(`lyric_edit` suggestion-accepted), 165/166/167 (the three producer kinds), plus
`reorder_lyric_blocks()` which emits from inside the RPC so one drag is one event
(`138:577-583`). The one exception is `kind='note'`, inserted by
`app/api/works/[workId]/notes/route.ts:77-86` through the service role.

**The doctrine on a second app-authored kind is explicit and twice-stated.** `138:108-114`:
*"THE ONE DELIBERATE EXCEPTION: kind 'note' has no trigger … It is the only app-authored
diary kind and it must stay the only one — the moment a second kind is written from app code,
the never-depends-on-discipline guarantee becomes a convention again."* Repeated at
`notes/route.ts:28-31` and `lib/catalogue/diary.ts:21-25`.

### What the Diary already reads

`lib/catalogue/diary.ts` is a **pure, I/O-free mapper**, 410 lines. `describeDiaryEvent(row,
context)` at `:174` returns, for all 14 kinds:

```ts
type DiaryEntryView = { kind, headline, consequence: string | null, date, accent }
```

`DiaryEventRowLike` at `:68` is deliberately loose (`kind: string`, `payload: unknown`) so an
unknown future kind **degrades** to `"Something changed on this song."` rather than crashing
(`:396-403`). `isTriggerSourced(kind)` at `:168` encodes the one-exception contract.

`DiaryFeedEntry` (`components/catalogue/DiaryFeed.tsx:59-81`) extends that with exactly what
a row cannot carry: a React `id`, `versionNumeral`, **`playbackUrl`**,
**`playbackDurationSeconds`**, a `handoff` sub-object, and `canRemove`.

**That is already d9's stream row.** `headline` → the bubble text; `consequence` → the dim
second line; `accent` → `--ac`/`--ac2`; `playbackUrl` + `playbackDurationSeconds` → the
`.n9-vn` voice-note bubble with its play button, wave and `.n9-dur`. The page already supplies
all of it: 60 rows DESC (`page.tsx:165-169`, `DIARY_PAGE_SIZE = 60` at `:62`), `namesById`
built at `:387-392`, and signed URLs from `signVersionUrls`.

### Do the four sources emit?

| Source | Emits a diary row? | Evidence |
|---|---|---|
| **Takes** | **Yes.** `kind='version'`, payload `{versionId, source, label}`, actor = `work_versions.user_id` | `138:135-160`, trigger `trg_capture_work_version` AFTER INSERT |
| **Lyric edits** | **Yes.** `kind='lyric_edit'`, operations `added`/`edited`/`removed` (+ `restored` from 145, `suggestion_accepted` from 161). Column-scoped so a reorder or detach does not double-log | `138:164-227`, `145:401`, `161:343` |
| **Split-sheet changes** | **Partly, and narrowly.** `kind='sheet'` fires **only** on `split_sheet_parties` INSERT, payload `operation: 'party_added'`, and returns early unless the parent sheet carries a `work_id` | `138:411-437`. **No trigger exists for a party removed, a percentage changed, or a sheet executed** — search space: all `work_diary_events` INSERT sites across all 255 migrations |
| **Tasks** | **No.** No work-scoped task table exists at all | §C-5 enumeration |
| **Chat** | **No.** No room message table exists at all | §C-5 enumeration |
| Studio Notes | **No.** `work_studio_notes` (migration 180) has exactly two triggers, `trg_validate_work_studio_note` (`180:99`) and `trg_validate_work_note_reaction` (`180:274`), both validators; the string `diary` appears nowhere in the file | `[VERIFIED: migration 180 read in full for `diary\|TRIGGER`]` |

### The three options, and the recommendation

**(a) Union over existing sources + one new table for chat.**
Read `work_diary_events` (already loaded), filter out `comment` per §C-4, union with a new
`work_room_messages`, sort by `created_at`, render both through one view type that extends
`DiaryEntryView`.

- *For:* reuses a 410-line tested mapper and the page's existing name/numeral/signing pass;
  adds one table; **preserves D-03 exactly** — the diary stays the immutable record and the
  message table is the only deletable, prunable half; preserves 138's one-app-authored-kind
  doctrine untouched; the "degrade on unknown kind" default means a future kind appears in
  the stream without a code change.
- *Against:* two queries and a merge sort. At `DIARY_PAGE_SIZE = 60` that is trivial; it
  needs a real cursor if the stream ever paginates deeply.

**(b) One new events table everything writes to.** **Rejected, and it cannot be built.** It
means either (i) making `work_diary_events` the stream, which requires a second app-authored
kind — the thing `138:108-114`, `notes/route.ts:28-31` and `diary.ts:21-25` each forbid in
writing — and which also collides head-on with D-03, because the diary has **no DELETE policy
and "none may be added"** while D-03 says the stream *"can be scrolled past, collapsed, or
someday pruned"*; or (ii) a new parallel events table that duplicates nine triggers'
worth of capture, which recreates the "never depends on discipline" hole 138 exists to close.

**(c) What the codebase already suggests, folded into (a).** Three things:

1. **`kind='note'` is the chat precedent, exactly.** `notes/route.ts` (service-role insert
   after `resolveWorkAccess('contribute')` + `checkRateLimit`) and
   `notes/[eventId]/route.ts` (DELETE, own-kind-and-own-author only, with all five guardrails
   **restated as WHERE filters** so a race cannot widen the blast radius) are the shape a
   message table's two routes should copy move for move.
2. **The realtime channel already exists and already admits broadcast.** `WriterRoomPresence.tsx:81-87`
   opens `supabase.channel('writers-room:${workId}:presence', { private: true, presence: {...},
   broadcast: { ack: true, self: false } })` and registers five broadcast events at
   `:103-117`, each forwarding to `liveHintRef.current?.(...)`. **A sixth event
   (`'message_posted'`) is a small, proven extension.**
3. **A new topic name would NOT work.** `public.writer_room_topic_work_id(text)`
   (`143:5-15`) is IMMUTABLE and returns the work id **only** for a topic matching
   `^writers-room:<uuid>:presence$`, else NULL — and `realtime.messages`' policies
   (`144:186-221`) deny on NULL. They do admit `extension IN ('presence','broadcast')`, so
   **reuse the existing `:presence` topic**; a `:stream` topic costs a migration to widen an
   IMMUTABLE regex. Separately: only `dm_messages` and `notifications` are in the
   `supabase_realtime` publication (search space: every `ALTER PUBLICATION supabase_realtime
   ADD TABLE` across all migrations — two hits, 014 and 036), so `postgres_changes` on a new
   table would cost its own publication migration. Broadcast is the cheaper and
   already-authorised path.

**RECOMMENDATION: (a), with (c)'s three reuses.** One new table, one new broadcast event, one
`kind='comment'` filter, zero changes to 138's doctrine.

### Chat table sketch

```sql
CREATE TABLE public.work_room_messages (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  work_id        UUID NOT NULL REFERENCES public.works(id) ON DELETE CASCADE,
  author_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  body           TEXT NOT NULL,
  mentioned_user_ids UUID[] NOT NULL DEFAULT '{}'::UUID[],
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (body = btrim(body) AND char_length(body) BETWEEN 1 AND 2000),
  CHECK (cardinality(mentioned_user_ids) <= 25)
);
CREATE INDEX idx_work_room_messages_work_created
  ON public.work_room_messages (work_id, created_at DESC);
```

Copy `work_studio_notes`' posture wholesale (`180:36-50`): RLS on; one SELECT policy on
owner-or-member through `is_work_owner` / `work_member_tier`; `REVOKE ALL ... FROM PUBLIC,
anon, authenticated` then a **column-scoped** `GRANT SELECT (...)` so a column added later is
invisible until granted; a `BEFORE INSERT` validator proving the author is a participant and
every mentioned id is too (`180:56-99`); writes via service role after the route resolves
access. **No diary trigger** — a chat message is not evidence, which is D-03 enforced at the
database tier. `[CITED: migration 180:15-99 as the template]`

### Announce-once (D-05) belongs in the database, not the client

The NUDGE-CADENCE risk is real and 138 already contains the pattern that defuses it: every
capture trigger is `AFTER INSERT` (one row, once) or carries an explicit column list plus a
`WHEN` guard so a state change does not re-fire (`138:218-227` for the edit trigger;
`138:246-249`'s non-null→null detach guard). A task table's announcement trigger must be
`AFTER INSERT` only, with **no** `AFTER UPDATE` counterpart. Put that in the migration's
comment, because a later "surely we should announce completion too" is exactly how the rule
erodes.

---

## Q2 — The take share-link schema and its access log

### H3's remedy, verbatim from `origin/main`

`.planning/ROADMAP.md:3252-3257` on `origin/main`:

> **H3 — Take links expose unreleased material if a bearer URL maps straight to Storage.**
> *(cross-cutting)* `app/api/ideas/[ideaId]/share-links/route.ts:8-46` ·
> `supabase/migrations/169_ideas_inbox.sql:312-339`. Scope every link to one version and
> permission, store **only a token hash**, enforce expiry/revocation on every request, issue a
> short-lived signed playback URL only after validation, separate streaming from download,
> keep an audit trail.

### The token shape to copy

`idea_share_links` (`169:48-60`):

```
id · idea_id (FK ON DELETE CASCADE) · token_hash TEXT NOT NULL UNIQUE ·
permission TEXT CHECK IN ('listen','comment','contribute') ·
created_by (FK auth.users ON DELETE CASCADE, NOT NULL) · expires_at TIMESTAMPTZ NOT NULL ·
claimed_by · claimed_at · revoked_at · created_at
CHECK (char_length(token_hash) = 64)
```

The mint, `app/api/ideas/[ideaId]/share-links/route.ts:22-31`:

```ts
const token = randomBytes(32).toString('base64url')
const tokenHash = createHash('sha256').update(token).digest('hex')   // 64 hex chars
const expiresAt = new Date(Date.now() + parsed.data.expiresInDays * 864e5).toISOString()
// insert via createServiceClient(); return `${origin}/ideas/join/${token}` once, in the 201
```

Zod body: `{ permission: z.enum([...]), expiresInDays: z.number().int().min(1).max(30).default(7) }`
— **D-15's 1/7/30 with a 7-day default fits inside this exact validator.** Revoke is a `DELETE`
handler setting `revoked_at`, scoped by `.eq('id').eq('idea_id').eq('created_by', user.id)`
(`:43-45`).

RLS and grants (`169:181-183, 209, 217`): one SELECT policy, `created_by = auth.uid()` — the
**sharer only**; `REVOKE ALL ... FROM PUBLIC, anon, authenticated` then `GRANT SELECT` back.

### What to NOT copy

`claim_idea_share_link(p_token_hash, p_user)` (`169:314-342`) is **claim-to-join**: it takes
`FOR UPDATE` on the link row, rejects revoked/expired, rejects a claim by a second user, then
**inserts an `idea_members` row** and stamps `claimed_by`. D-13 is anonymous playback, so:

- **Drop `claimed_by` / `claimed_at` entirely.** A single-use claim column on a link meant for
  "anyone with the link" is a label that asserts single use while the data permits many —
  keeping it would be a §Label-Integrity defect on day one.
- **Drop `permission`.** D-14 is stream-only, one permission. A `permission` column with one
  legal value invites a second value nobody designed.
- **Replace the member-granting RPC with a pure validator** that grants nothing and writes
  nothing to membership.

### The anonymous playback precedent, and its one problem

`app/r/[projectId]/page.tsx:81-93` is the pattern: an app-level gate (`is_public`) is the
authorization for a `createServiceClient()` call that batch-mints signed URLs, because the
bucket is private so a raw storage path can never play in `<audio src>`.

**The problem to fix rather than copy: the TTL.** That page mints `createSignedUrls(paths, 60
* 60 * 2)` — **two hours** — and `lib/catalogue/audio.ts:30` makes the same two hours the
Writer's Room default (`DEFAULT_SIGNED_URL_TTL_SECONDS`). H3 says *"short-lived"*. A two-hour
bearer URL for an **unreleased** take, handed to an anonymous viewer, survives revocation for
two hours and is forwardable. **Recommend 60–120 seconds** for the share path, minted
per-request after validation, with a dedicated TTL constant rather than the room default.

**Second storage fact that matters.** `buildVersionPath()`
(`lib/catalogue/audio-mime.ts:126-133`) returns `{workId}/{versionId}.{ext}` with
**deliberately no owner-id prefix**, and its comment records that migration 004's
`storage.objects` policies check the first folder segment against the caller's own auth id.
So **storage RLS is inert for work versions** — route-tier authorization is the only gate, and
an anonymous share path has no RLS backstop at all. Every check must be in the server
component / RPC.

### Proposed schema

```sql
-- 1. The link — one version, hash only, no claim, no permission axis.
CREATE TABLE public.work_version_share_links (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  work_id       UUID NOT NULL,
  version_id    UUID NOT NULL,
  token_hash    TEXT NOT NULL UNIQUE CHECK (char_length(token_hash) = 64),
  created_by    UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  expires_at    TIMESTAMPTZ NOT NULL,
  revoked_at    TIMESTAMPTZ,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- Composite, not two independent FKs: a link whose version belongs to another
  -- work is incoherent, and separate FKs would each pass while permitting it.
  -- work_versions_id_work_id_key already exists (migration 224:379-380).
  CONSTRAINT work_version_share_links_version_fk
    FOREIGN KEY (version_id, work_id)
    REFERENCES public.work_versions (id, work_id) ON DELETE CASCADE
);
CREATE INDEX idx_wvsl_owner ON public.work_version_share_links (created_by, created_at DESC);
CREATE INDEX idx_wvsl_live  ON public.work_version_share_links (work_id, expires_at)
  WHERE revoked_at IS NULL;
```

The composite FK is not invention — `work_versions_id_work_id_key UNIQUE (id, work_id)` was
added by `224:379-380` **for exactly this reason**, and `work_version_pins` (`224:382-391`)
uses it with the comment: *"Composite, not two independent keys: a pin whose version belongs
to some OTHER work is incoherent, and separate FKs to works(id) and work_versions(id) would
each pass while permitting exactly that."* `[VERIFIED: migration 224:379-391]`

```sql
-- 2. The access log — personal data. Posture copied from migration 218.
CREATE TABLE public.work_version_share_link_opens (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  share_link_id   UUID NOT NULL REFERENCES public.work_version_share_links(id) ON DELETE CASCADE,
  opened_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- COARSE LOCATION ONLY, AND NEVER THE IP ITSELF. Two-letter country and an
  -- optional region code, derived at request time and then discarded. NULL means
  -- "the request carried no usable geo signal", never "somewhere unknown".
  geo_country     TEXT CHECK (geo_country IS NULL OR geo_country ~ '^[A-Z]{2}$'),
  geo_region      TEXT CHECK (geo_region IS NULL OR char_length(geo_region) BETWEEN 1 AND 8)
);
CREATE INDEX idx_wvslo_link ON public.work_version_share_link_opens (share_link_id, opened_at DESC);
```

### RLS posture for the log, and why it is stricter

**The repo's own most recent personal-data decision stores no IP at all.** Migration 218's
header: *"This table intentionally contains no user ID, email, IP, user-agent, URL, provider
message, credential, or token."* That is the posture to inherit. **Store the derived country
and region; never persist the IP.** `getClientIp(request)` already exists at
`lib/security/rate-limit.ts:63-75` with a documented spoofing-resistant preference for
`x-real-ip` over the **last** `x-forwarded-for` hop — use it for rate limiting, not for
storage. No `x-vercel-ip-*` header is read anywhere in the repo today (search space: every
`.ts`/`.tsx` for `x-vercel-ip|geo\.country|request\.geo` — zero hits), so geo resolution is
net-new and should be one small server helper.

Grants, copied from `218:42-43`:

```sql
ALTER TABLE public.work_version_share_link_opens ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.work_version_share_link_opens
  FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT ON TABLE public.work_version_share_link_opens TO service_role;
```

Three things that posture buys, and that a looser one does not:

1. **RLS on with zero policies** means the table is unreachable by `anon` and `authenticated`
   *no matter what a future grant says* — the fail-closed default, and the same structure
   verified against production for the 20 `funun_crate_evidence` tables on 2026-11-28
   (`STATE.md:110-121`).
2. **`service_role` gets SELECT+INSERT only** — no UPDATE, no DELETE. Deletion happens through
   the DEFINER prune function, which runs as the function owner. That is what makes the log
   append-only *and* prunable without granting a mutable privilege.
3. **Revoke-then-grant, at table level.** This is the mechanism the 230/231/235 post-mortems
   say must be checked. A column-level REVOKE over an ambient table grant is a **no-op**
   (`239:70-80`, `231`'s post-mortem). Table-level revoke-then-grant has no such shadowing.

**D-17 obligation 5, stated as a schema fact:** nothing in the opens table references
`auth.users`. A room member who opens a share link produces a row with a country and a
timestamp and **no identity** — so it is structurally impossible to surface as presence or
activity about that member. That is the promise `WriterRoomPresence.tsx:162` makes (*"Creative
context only — no keystrokes or productivity tracking"*) kept by construction rather than by
discipline.

**The artist's own read** (D-17 obligation 4: *"the artist should see their own song's log"*)
goes through a `SECURITY DEFINER` function granted to `service_role`, called by a server
component after `resolveWorkAccess`. Do **not** add a SELECT policy for `authenticated` — that
reopens the table to direct PostgREST.

### Retention — the precedent is complete and live

Three parts, all verified present:

1. `prune_auth_diagnostic_events()` — `SECURITY DEFINER SET search_path = ''`, deletes
   `WHERE created_at < now() - interval '30 days'`, returns the row count, `REVOKE ALL ...
   FROM PUBLIC, anon, authenticated, service_role` then `GRANT EXECUTE ... TO service_role`
   (`218:46-67`).
2. `app/api/cron/auth-diagnostics-retention/route.ts` — `Bearer ${process.env.CRON_SECRET}`
   check, one `.rpc()` call, and a **`PGRST202` branch that returns `ok: true, activated:
   false`** so an application deploy may precede the human-gated migration. Copy that branch;
   Phase 42's migrations are human-gated too.
3. `vercel.json` — `{ "path": "/api/cron/auth-diagnostics-retention", "schedule": "30 4 * * *" }`.

`cleanup_rate_limit_hits` (125:62-88) adds the **batching** pattern worth copying for an
unbounded table: `DELETE ... WHERE ctid IN (SELECT ctid ... ORDER BY expires_at LIMIT
p_batch_size)`, with the route looping to `MAX_BATCHES = 10` and breaking early
(`app/api/cron/cleanup-rate-limits/route.ts:4-30`).

**Note the cron budget.** `vercel.json` already carries **eight** crons, one of them `* * * * *`.
Adding two more (share-link purge, access-log purge) is cheap only if the plan limit allows;
**prefer one combined `/api/cron/share-link-retention` route** calling two RPCs. Retention
period: D-17 obligation 1 requires a **stated** period. 30 days matches 218 and is the
defensible default; it is an owner decision, not mine to make.

### The viewer notice (D-17 obligation 2)

*"The share page must say that opens are recorded — a one-line notice, before playback, not
buried."* Two hard constraints on the copy: **no dashes** (standing rule), and it must render
**above the player in DOM order**, not in a footer, because a static-markup test is the only
test this repo can write for it (no jsdom — see §Validation Architecture). Assert the notice
string appears at a lower index than the `<audio>` element, which is exactly the technique
`WorkPage.test.tsx:367-375` already uses for composer-first ordering.

---

## Q3 — Where does a user-level tab-order preference live?

### Why `work_room_layouts` cannot hold it — confirmed

`176:12-21`: `PRIMARY KEY (work_id, user_id)`. The key is the whole objection: a row is
scoped to one work *and* one user, so storing tab order there makes it **per-room** order,
which the discussion explicitly rejected. The table's own comment (`176:48-49`) also fences
it: *"Private per-user Writer's Room presentation state. Never authoritative for lyrics,
versions, Diary evidence, room access, or ownership."* `[VERIFIED: migration 176 read in full]`

### Search space, stated

Enumerated every candidate for user-level preference storage:

1. All **229** `CREATE TABLE` statements across `supabase/migrations/*.sql`, filtered for
   `profile|pref|setting|user_`. Four hits: `artist_profiles`, `industry_profiles`,
   `playbook_user_preferences`, `user_profiles`.
2. Every column named `*preferences*` / `*prefs*` / `*settings*` of type JSONB/TEXT/BOOLEAN
   across all migrations. **Zero hits** — there is no generic settings blob anywhere.
3. Every `ADD COLUMN` on `artist_profiles` and on `user_profiles`, via a multiline regex over
   all migrations (`grep -o` misses these, which is how a first pass undercounted).
4. All `GRANT`/`REVOKE` statements naming `user_profiles`, multiline.

### The finding that resolves it: `artist_profiles` IS `user_profiles`

The history is confusing and the plan must get it right:

- `026:15` creates a `user_profiles` (rights identity: pro, ipi, publisher, phone, address).
- `053:6` restores it.
- `073:38` **drops** it: `DROP TABLE IF EXISTS public.user_profiles CASCADE`.
- `076:86` **renames**: `ALTER TABLE artist_profiles RENAME TO user_profiles`, OID-preserving
  so *"RLS policies, triggers, FKs …, indexes, and **the table's own grants** all follow
  automatically"* (`076:15-19`), with a `security_invoker` compat view.
- `077:39` drops the compat view.

**So there is exactly one profile table today: `public.user_profiles`, formerly
`artist_profiles`.** Its combined column set includes `pro`, `ipi`, `handle`, `member_type`,
`legal_*`, `mailing_address`, `is_public`, `profile_visibility`, `allow_resharing`,
`first_sign_in_completed_at`, `rights_setup_remind_at`, `stripe_connect_*`, `isni`, `gs1_*`.

**And it carries a live table-level REVOKE.** `040:83` `REVOKE SELECT ON artist_profiles FROM
authenticated, anon` + a 28-column allowlist; `040:113` `REVOKE UPDATE ... ` + a 17-column
allowlist. That survived the rename by OID. Which means the precondition the 230/231/235
post-mortems insist on is **genuinely satisfied here**: a new column on `user_profiles` is
private *by omission of a grant*, not by a column REVOKE that would be a no-op.

082's comment states the resulting doctrine: *"isni starts PRIVATE by default (no grant)
exactly like every other column added since 040 that wasn't explicitly re-granted."*
(One caveat for the plan: `082:29` says *"user_profiles had table-level SELECT revoked in
migration 040"* — 040's statements name `artist_profiles`. Same table, pre-rename. Not an
error, but it reads like one, so cite 040 + 076 together.)

### The exact precedent for a user-level UI-state column

Two of them, both on this table, both server-owned:

- `157:7` `ADD COLUMN first_sign_in_completed_at TIMESTAMPTZ`, with a backfill so existing
  accounts are unaffected, and the comment at `157:15-16`: *"Private server-owned timestamp.
  NULL means the new user account should receive its one-time contextual Sound Vault
  welcome."* Then `157:19-20`: *"The value is deliberately absent from the
  authenticated/anon column grants. It is read and written only by server code after
  verifying auth.getUser()."*
- `158:7` `ADD COLUMN rights_setup_remind_at TIMESTAMPTZ` with the same posture, and a
  comment that explicitly disclaims authority: *"Never gates creative access or readiness."*

### RECOMMENDATION

**A JSONB column on `public.user_profiles`, written only by a service-role route.**

```sql
ALTER TABLE public.user_profiles
  ADD COLUMN writer_room_tab_order JSONB;

COMMENT ON COLUMN public.user_profiles.writer_room_tab_order IS
  'Private server-owned presentation preference: this person''s preferred Writer''s Room tab
   order, the same on every device and in every room (Phase 42 D-22). Presentation only. It
   never changes which tabs exist, which a person may open, room access, or anything a tab
   contains. NULL means the default order. Deliberately carries no authenticated or anon
   column grant (migration 040''s table-level REVOKE is in force, so a new column is private
   by omission) and is written only by a user-scoped server route.';
```

Rejected alternatives, with reasons:

| Option | Why not |
|---|---|
| `playbook_user_preferences` (`206:259`) | Right **shape** (`user_id` PK, one row per person, typed columns, `updated_at`), wrong **domain** — Playbook is the internal staff wiki and the table is RLS-scoped inside 206's staff model. Borrowing it would put a Member's room preference in a Funūn Team Member table. Cite it as the shape precedent, do not use it |
| A new `member_ui_preferences` table | Defensible and the cleanest long-term home, but it is a whole table, its own RLS, its own route and its own test for one JSONB value. Worth it only if the plan expects a second user-level preference in the same phase |
| `localStorage` | Ruled out by D-22 |
| `work_room_layouts` | Silently converts the decision to per-room — the rejected option |

**Validation.** Mirror `WriterRoomLayoutSchema`'s discipline (`writer-room-layout.ts:55-73`):
a `version` literal, a bounded `items` array, an allowlisted key `z.enum([...tab keys])`, and
a `superRefine` rejecting duplicates. The tab-key enum is the load-bearing part: an
unrecognised key must be **dropped on read** (a reconcile step), because the tab set will
change in 43 and 44 and a stale saved order must not blank a tab.

**Mobile caveat is already structural.** `WriterRoomTabs.tsx:159-166` renders a door
(`lg:hidden`), not a strip, below `lg`; the inside-the-door tab row is at `:188`. Order
therefore applies to the list inside the door and there is no direct manipulation there — so
the keyboard/explicit path is not an accessibility extra, it is the **only** reorder path on a
phone. And `:43-45` records that *"No sheet/drawer/dialog library exists in this project (only
`@dnd-kit/*` is installed) and no `matchMedia`/`useMediaQuery` hook exists anywhere — every
responsive split in this codebase … is a Tailwind breakpoint class, never JS viewport
detection."* Honour that.

---

## Q4 — How does d9's skin scope to ONE room without forking the token system?

### The mechanism question has a definite answer, and it is not the obvious one

**The Tailwind theme colours are literal hex, not `var()` references.**
`tailwind.config.ts:12-24` declares `card: '#121214'`, `lav: '#d4d4d8'`, `hair:
'rgba(255,255,255,.08)'` and so on. `app/globals.css:8-26` declares a **parallel** set of raw
CSS variables (`--card: #121214`, `--lav: #d4d4d8`) whose own comment says they exist to
*"Mirror the Tailwind theme so raw CSS … can reference the same palette."*

**The two sets are independent.** `bg-card` compiles to `background-color:#121214`, a literal.
So **a scoped CSS-custom-property block on a wrapper cannot re-skin a single existing
Tailwind utility.** Overriding `--card` inside `.d9 { }` changes nothing for `bg-card`. This
is the single fact that decides the whole question, and it is easy to get wrong because the
bench *looks* like it proves the mechanism.

### What the bench actually proves — and what it does not

`private/bench/r42/all.html:12-19` scopes everything on `.d9`:

```css
.d9 { --bg:#0e0d0b; --sf:#1a1815; --ink:#ece6da; --mu:#8a8273; --ac:#ff9a3c; --ac2:#3cc8ff;
      --line:color-mix(in srgb, var(--ink) 11%, transparent); --r:22px; --sq:4px; ... }
```

…and every rule is `.d9 .thread { background: color-mix(in srgb, var(--sf) 55%, var(--bg)) }`
(`:29`), `.d9 .tab.on { color: var(--ink) }` (`:53`), and so on. **It uses no Tailwind at
all.** The mockup proves the *visual*; the *integration mechanism* is unanswered by it.

d9's own production CSS does use the scoped-override pattern, and this is the strongest
citation available. `core.css:18`:

```css
.r3-scope.global { --bg: var(--g-bg); --sf: var(--g-sf); --ink: var(--g-ink);
                   --mu: var(--g-mu); --ac: var(--g-ac); --ac2: var(--g-ac2); }
```

with the comment *"palette override: wins over each direction's own defaults"*, and
`.dir { background: var(--bg); color: var(--ink) }` at `:19`. So **d9 ships exactly one
variant layer that remaps custom properties on a wrapper class** — which is the pattern to
adopt, and the reason the global tokens must become `var()` eventually.

### The three options, measured

**(a) Convert the global Tailwind tokens to `var()`, then scope.**
`card: 'rgb(var(--card-rgb) / <alpha-value>)'` etc., with root values unchanged and a scoped
`.d9 { --card-rgb: 26 24 21 }` block. Every existing utility inside the wrapper re-skins for
free, and this is **also the enabling step for 42.1**.

*The pitfall that makes this a 42.1 job, measured:* slash-opacity utilities break with a bare
`var()` hex. Counted across `app/`, `components/`, `lib/`:

| token | `-token/NN` usages |
|---|---|
| `brandindigo/*` | **197** |
| `lav/*` | 53 |
| `money/*` | 51 |
| `brandfuchsia/*` | 22 |
| `lavdim/*` | 11 |
| `ink/*` | 10 |
| `card/*` | 7 |
| `card2/*` | 4 |
| `money2/*` | 1 |
| `hair/*`, `hairstrong/*` | 0 |
| **total** | **356** |

All 356 require the `<alpha-value>` channel-triplet form, which means the vars must hold
`26 24 21`, not `#1a1815` — and the raw-CSS consumers in `globals.css` then need a second,
hex-shaped set or an `rgb()` wrapper. That is a real, careful, app-wide refactor. **Not Phase
42.**

**(b) New, additive d9 token names.** Add `d9bg`, `d9sf`, `d9ink`, `d9mu`, `d9ac`, `d9ac2`,
`d9line` to `tailwind.config.ts` alongside the existing tokens, plus `borderRadius: { d9:
'22px', d9tail: '4px' }` and the two font families. Existing tokens untouched; the room's new
components are written against the new names; 42.1 then renames `d9*` → the canonical names
and deletes the old ones in one mechanical pass.

*For:* zero risk to 2,969 existing usages; no `<alpha-value>` work; no change to
`globals.css`; `typecheck:strict` and `lint` cannot regress elsewhere.
*Against:* it **is** a temporary fork of the token system, and the plan must say so in the
config comment with a pointer to 42.1, or it becomes permanent.

**(c) Scoped raw CSS + arbitrary values.** `@layer components { .d9 { --sf: #1a1815 } }` in
`globals.css`, with components using `bg-[var(--sf)]`, `text-[var(--ink)]`,
`border-[color:var(--line)]`. Works today, no config change, closest to the bench.
*Against:* arbitrary-value classes everywhere, `color-mix()` outside Tailwind's awareness, and
no help from Tailwind's own intellisense or purge.

### RECOMMENDATION

**(b) for Phase 42, (a) for 42.1 — and the plan should state the measured reason.**

But the plan must also absorb the finding that makes "room only" less of a saving than it
looks. Measured inside `components/catalogue/` (the Writer's Room's own directory):

| | count | search |
|---|---|---|
| Funūn token usages (11 tokens × 19 utility prefixes, with optional `/NN`) | **1,172** | `grep -roE` over `components/catalogue` |
| `bg-grad` / `bg-grad-money` / `gtext` / `mtext` / `var(--grad` | **60** | same |
| app-wide, same 11-token regex | 2,969 | `app components lib` |
| app-wide, the deliberation's 5-token set | **2,136** | exactly reproduces the deliberation's figure |
| app-wide `bg-grad`(+`-money`)/`var(--grad` | **223** | deliberation says 220 — confirmed |
| app-wide `bg-gradient-to-*` (Tailwind native) | 33 | separate from the token |

Worst files: `TimedTrackPlayer.tsx` 109, `ProducerInbox.tsx` 93, `RecordOverBeatStudio.tsx`
92, `SongPassportPanel.tsx` 73, `WorkRoster.tsx` 68, `ProducerHandoffTimeline.tsx` 55.

**So ~55% of the 2,136-usage app-wide figure lives in this one directory.** "Room only now,
app later" is roughly a 50/50 split, not a 10/90 one. That is not an argument against the
owner's sequencing — it is the number the plan should size its waves against, because
re-skinning `TimedTrackPlayer` (109 usages, and the one file where `brandfuchsia` already
means span-marking and record-over at `:839,917,1040,1048`) is a wave on its own.

One concrete token touchpoint nobody has flagged: `DIARY_KIND_ACCENT`
(`lib/catalogue/diary.ts:103-118`) maps all 14 diary kinds onto
`'brandindigo' | 'money' | 'emerald-400' | 'blue-400' | 'lavdim'`, and `DiaryFeed.tsx:27-30`
translates those names into Tailwind classes. Since Decision 4 **deletes** the `money` token
name, `DIARY_KIND_ACCENT.sheet = 'money'` must be re-pointed, and the stream inherits this
map. Under D-27 the semantic re-map is: `version` → `--ac` (it makes sound), `roster`/`sheet`
→ `--ac2` (they are about people), everything else → `--mu`.

### Light mode for one room, with `color-scheme: dark` global

**The mechanism is clean.** `app/globals.css:9` sets `color-scheme: dark` on `:root`.
`color-scheme` is an **inherited** property and may be set on any element, so
`.d9-light { color-scheme: light }` on the room wrapper is correct and sufficient for form
controls, scrollbars and the UA default canvas. And there is nothing to fight: **zero `dark:`
variants exist anywhere** in `app/`, `components/`, `lib/`, and `tailwind.config.ts` has no
`darkMode` key (so Tailwind's default `media` strategy is inert because nothing uses the
variant). Search space: every `.ts`/`.tsx` for `dark:`, plus the config.

So light mode is: a second scoped token block (`.d9.light { --d9bg: #f6f4f0; ... }`) plus
`color-scheme: light`, and a toggle persisted the same way as tab order.

**But three things make it larger than D-25 assumes, and all three are undesigned:**

1. **d9's light variant changes both accent HUES, not just the surfaces.** From the installed
   stylesheet, `private/bench/r3-d9/Funūn · Voice notes_files/d9.css:2-9`:

   | token | d9 light (its own default) | d9 dark (the owner's choice, D-26) |
   |---|---|---|
   | `--bg` | `#f6f4f0` | `#0e0d0b` |
   | `--sf` | `#ffffff` | `#1a1815` |
   | `--ink` | `#151515` | `#ece6da` |
   | `--mu` | `#8a8780` | `#8a8273` |
   | `--ac` | **`#ff5a36`** (red-orange) | **`#ff9a3c`** (orange) |
   | `--ac2` | **`#3b6cff`** (indigo) | **`#3cc8ff`** (cyan) |

   D-26 locks the dark values. The light variant is therefore not "the same tokens flipped" —
   it is a different accent pair. The plan must decide whether to take d9's light accents
   (true to d9, two accent identities) or keep the dark accents on a light ground (one accent
   identity, untested against `#f6f4f0`).

2. **The warm-test results do not transfer.** The 2026-12-05 bench test picked warn `#fbbf24`
   and earnings `#2dd4bf` with separations measured **on `#0e0d0b`**. On `#f6f4f0` both the
   luminance gaps and the chip recipe (`border/30`, `bg/10`, text mixed 72% toward the ink)
   invert. The ROADMAP's item 9 said this in general terms — *"dark encodes state as a light
   tint on a dark wash, light needs the inverse. Every hardcoded tint is a bug waiting"* —
   and the **356 slash-opacity usages measured above are the enumeration of that warning.**
   **A Gate-0-style twelve-up chip test must be re-run on the light ground** before light
   mode ships, or pass/fail/warn/earnings separation in light is unverified.

3. **The r42 mockup is dark-only.** `private/bench/r42/all.html` contains exactly one
   incidental match for `light|#f6f4f0|prefers-color-scheme`. So the room has never been
   *drawn* in light. D-25 is a decision without a design.

**Recommendation:** keep D-25 but plan light mode as the **last wave**, gated on the light
chip test, and make it droppable without unwinding anything else. If the test has not run,
plan the toggle and the token block and ship the room dark.

---

## Q5 — The composer, and what it replaces

### Verified, not re-verified

`triggerAddAudio` is at `components/catalogue/WorkPage.tsx:881`, body
`setAudioUploadError(null); fileInputRef.current?.click()`. Exactly two call sites, both
`onAddAudio` props on composer-card variants: `:1649` (`ComposerCardEmptyState`) and `:1656`
(`ComposerCard`). Matches CONTEXT.md exactly.

### The upload path, end to end

Four hops, all server-validated:

**1. Client picks a file** → `ComposerCard`'s `onAddAudio` → hidden `<input type="file">`.
Accept list is `AUDIO_FILE_ACCEPT = 'audio/*,.mp3,.wav,.m4a,.aac,.flac,.ogg,.webm'`
(`lib/catalogue/audio-mime.ts:23`), with explicit extensions because *"Files can leave
otherwise valid audio disabled when an input advertises only `audio/*`, especially for
M4A/AAC files whose provider did not attach a useful MIME type"*.

**2. `POST /api/works/[workId]/versions/upload-intent`** —
`app/api/works/[workId]/versions/upload-intent/route.ts`:
auth → `checkRateLimit('work-version-intent:<uid>', { maxAttempts: 40, windowMs: 15min,
failClosed: true })` → `resolveWorkAccess(..., 'contribute')` → validates `source ∈
{hum, upload, recording}`, `size` is a safe positive integer `<= MAX_BYTES`, and
`resolveAudioType(mimeType, fileName)` → mints `versionId = randomUUID()`, `path =
buildVersionPath(workId, versionId, ext)` → `service.storage.from(BUCKET)
.createSignedUploadUrl(path, { upsert: false })` → returns `{ versionId, path, token,
contentType }`.

**3. Client PUTs the bytes directly to Storage** with that one-shot token.

**4. `POST /api/works/[workId]/versions/complete`** — re-checks auth, a separate rate-limit
key, access again; rejects unless `path === buildVersionPath(workId, versionId, ext)`;
**returns the existing row if one exists** (idempotent retry, so a lost response never
duplicates the diary); then `service.storage.from(BUCKET).info(path)` and **re-validates the
stored object's own size and content type**, removing the object on any mismatch; then inserts
`work_versions` with `user_id` from the session, `performers` derived from
`works.vocal_state`/`primary_performer`, and a `peaks` array that is **silently discarded if
mis-shaped** because `224`'s lazy backfill heals a null.

### The three numbers the plan needs

| Fact | Value | Source |
|---|---|---|
| Bucket | **`track-audio`** — the existing bucket from migration 004; *"no new bucket, no new storage migration"* | `lib/catalogue/audio-mime.ts:9`, `lib/catalogue/audio.ts:11-12` |
| Per-take cap | **`MAX_BYTES = 50 * 1024 * 1024`** = 50MB, one-shot | `lib/catalogue/audio-mime.ts:17`. Its own comment: *"Writer's Room per-take ceiling. The shared bucket is larger because it also carries resumable stem archives (migration 041)"* |
| Storage path | **`{workId}/{versionId}.{ext}`**, no owner-id prefix | `lib/catalogue/audio-mime.ts:126-133` |

**The 250MB figure is wrong for takes.** It appears in CLAUDE.md ("up to 250MB per track") and
describes the vault-track resumable path, not `work_versions`. `[VERIFIED: lib/catalogue/audio-mime.ts:17]`

**Path consequence the share link inherits** (repeated here because it is the kind of thing
that gets lost between sections): no owner-id prefix means migration 004's `storage.objects`
policies — which test the first folder segment against the caller's auth id — **never match**
a work-version path. The comment at `audio-mime.ts:126-133` records this as deliberate:
*"Access to version audio is gated in the versions route through `work_member_tier()`, before
storage is touched at all."* There is **no storage-tier backstop**. Every share-path check
must be in the server component or the DEFINER validator.

### What `WorkPage.test.tsx:367` has to become

The test, verbatim at `components/catalogue/WorkPage.test.tsx:367-375`:

```ts
it('orders the page composer-first, guiding line second, diary after (005-C)', () => {
  const markup = renderToStaticMarkup(<WorkPage {...makeProps({ guidingLineStep: HUM_TO_CLAIM_STEP })} />)
  const composerIndex = markup.indexOf('Add to this song')
  const guidingLineIndex = markup.indexOf(HUM_TO_CLAIM_STEP.headline)
  const diaryIndex = markup.indexOf('v1 — hum recorded')
  expect(composerIndex).toBeGreaterThan(-1)
  expect(guidingLineIndex).toBeGreaterThan(composerIndex)
  expect(diaryIndex).toBeGreaterThan(guidingLineIndex)
})
```

It breaks in **three** ways under D-06/D-07, and each needs a deliberate replacement rather
than a deletion:

1. **The sentinel string disappears.** `'Add to this song'` is `ComposerCard.tsx:53`. The new
   composer's copy is *"Hum it, type it, drop a take"*. One-line fix.
2. **The DOM order inverts.** d9's `.n9-compose` sits **below** the message list
   (`r42/all.html:574-577`, after the stream). So in a conversation the composer comes
   **last** in markup, and `composerIndex > diaryIndex`. The 005-C rule ("creation leads")
   is not abandoned — it is restated: the composer is *always present and always reachable*
   rather than *first in source order*. **Write that as the new test's name and comment**, or
   the next reader will read the inversion as a regression.
3. **The guiding line's position relative to both is now a decision.** CONTEXT's folded-todo
   analysis says the guiding line is *"a view of [ToDos'] top item"*. If it moves into the
   ToDos tab or becomes a pinned stream header, this assertion has no meaning in its current
   form.

**Three further tests in the same file and its sibling will need attention:**

- `WorkPage.test.tsx:359-364` asserts `'Add to this song'` and `'Scratch hum'` and
  `'v1 — hum recorded'` — same sentinel problem.
- `WorkPage.test.tsx:590-600` asserts `not.toContain('data-writer-room-grid')` and
  `not.toContain('Snap lyrics together')` — see §C-1; reviving `½ width` flips these.
- `WriterRoomTabs.test.tsx:24` is *"defaults to the first item active, **the other two**
  hidden"* and `:49` is *"**the third item** is the one without hidden"*. Both are hardcoded
  to a three-item strip and break at seven.

### The composer's four jobs

`ComposerCard.tsx:38-48` currently offers four verbs: `hum` (🎙 "Hum it", degrading to ⬆
"Upload it" when `supportsCapture` is false — `:107`), `lyrics` (✎ "Write lyrics"), `audio`
(⬆ "Add audio" → `triggerAddAudio`), `note` (💬 "Note"). The d9 composer is **one input plus
a mic** (`.n9-compose`, radius `18 18 18 4`, a 34px `--ac` mic circle). So the new composer
must carry **five** affordances in that geometry: type (chat, new), mic (hum), file (upload),
and routes to lyrics and Note. `D-06` says it is present on every tab, so it is a single
component rendered once below the panel container, not per-tab.

**`supportsCapture` is load-bearing and easy to lose.** `ComposerCard.tsx:27-30`:
*"HumCaptureButton asks the platform at runtime and reports the … 'Add audio' is unaffected
either way."* Under static render (jest, `testEnvironment: 'node'`) there is no
`MediaRecorder`, so the mic truthfully degrades to upload — `WorkPage.test.tsx:396-400`
already documents that. Keep the degradation path.

---

## Q6 — `is_favorite` on `work_versions`, and the take browser

### Current `work_versions` shape

`135:159-171` plus three later ALTERs:

```
id · work_id (FK works ON DELETE CASCADE NOT NULL) · user_id (FK auth.users NOT NULL) ·
source (CHECK IN 'hum','upload','recording' — widened by 162:7-10) ·
audio_path · audio_ext · audio_size · duration_seconds · label ·
performers JSONB NOT NULL DEFAULT '[]' · created_at ·
archived_at, archived_by (163:6-8) · peaks SMALLINT[] (224:13)
UNIQUE (id, work_id) — work_versions_id_work_id_key (224:379-380)
```

Indexes: `idx_work_versions_work_id (work_id, created_at)` (`135:173`),
`idx_work_versions_active (work_id, created_at DESC) WHERE archived_at IS NULL` (`163:10-12`).

### Confirmed absent, and the write surface is already open

No `is_favorite`, no `is_keeper`, no starred column. Search space: the `CREATE TABLE` at
`135:159` plus every `ADD COLUMN` on `work_versions` across all 255 migrations via a
multiline regex — three hits total (`archived_at`, `archived_by`, `peaks`).

**And a work member can already UPDATE it once it exists.** `239:198-207` replaced 136's
`FOR ALL` policy with a `work_versions_update_owner_or_member` `FOR UPDATE` policy whose
`USING` and `WITH CHECK` are both owner-or-member — no column restriction. And there is **no
table-level REVOKE and no column allowlist** on `work_versions` (search space: every
`GRANT`/`REVOKE` naming `work_versions`, multiline, across all migrations — three files, 224,
225, 239, and the only table-level statement is `239:187` `REVOKE DELETE`). So a new column is
member-writable via direct PostgREST the moment it exists.

**That is exactly what D-10 wants** ("shared across the room"), and it means no new policy and
no new route are strictly required. It also means the plan must say so explicitly, because the
usual assumption in this repo is the opposite.

### The migration, and the guard-comment repair it forces

```sql
ALTER TABLE public.work_versions
  ADD COLUMN is_keeper BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX idx_work_versions_keeper
  ON public.work_versions (work_id, created_at DESC)
  WHERE is_keeper AND archived_at IS NULL;
```

The partial index mirrors `163:10-12`'s shape and serves D-11's **Starred** view directly.

**The repair that must ship in the same migration.**
`public.work_versions_guard_provenance()` (`239:209-246`) is a BEFORE UPDATE guard listing
eight immutable columns. Its `RAISE EXCEPTION` message says:

> *"work_versions recording provenance (…) is fixed at creation and cannot be rewritten by a
> client; **label, peaks and the archive toggle remain writable**"*

and its `COMMENT ON FUNCTION` (`239:236-237`) says:

> *"label, peaks and archived_at/archived_by stay writable — **those are the only three things
> the application actually updates.**"*

**Both sentences become false the moment `is_keeper` ships**, and both are a `label-integrity`
defect of exactly the documented shape: a name/claim that asserts a guarantee nobody
re-checked, still printing, still looking authoritative. The guard's *behaviour* stays correct
(an unlisted column is writable), so nothing fails and nothing warns. **Update the message and
the comment in the same file that adds the column** — not as tidying, as part of the work.

### Naming — and this is a real label-integrity decision, not a preference

The roadmap and CONTEXT both say `is_favorite` on the precedent of `collaborators.is_favorite`
(`026:45`, repaired at `148:24`, commented at `026:41` as *"star-pinned in picker Favorites
group"*).

**That precedent's name is honest in its own table and dishonest if copied here.**
`collaborators.user_id` is `UUID ... NOT NULL` (`018:15`) — a collaborator row belongs to one
person's roster, so `is_favorite` genuinely means *this user's favourite*. A `work_versions`
row is **shared by the whole room**, and D-10 defines the meaning as *"keeper — do not lose
this", independent of the working take, and shared across the room (a boolean on the row can
express only one shared fact)*.

So a column named `is_favorite` on a shared row would assert a **personal preference** while
carrying a **shared fact** — and the UI star would read as "my star" while being everyone's.
Apply the skill's first remedy: **rename to what it is. `is_keeper`.** It costs nothing now
and it stops the next reader inheriting the claim. Cite `collaborators.is_favorite` as the
*column-shape* precedent (`BOOLEAN NOT NULL DEFAULT false`, plus `IF NOT EXISTS` because 148
had to repair 026's ALTER never landing), not as the naming precedent.

### What the take browser can reuse — and one function it must NOT

**Reuse:** every input D-11 needs already reaches the client on `VersionCardData`
(`WorkPage.tsx:105-124`): `source?: 'hum' | 'upload' | 'recording'` (the source chips),
`label` (search), `createdAt` (day groups), `isWorking`, `archivedAt`, `display` (the derived
`vN`), `peaks`, `playbackUrl`, `durationSeconds`. **No new server work for sort, filter or
search.** `normalizeTakeLabel` (`take-workflow.ts:34`) and `safeTakeDownloadName` (`:19`) are
the existing label/filename helpers.

**Do NOT reuse `workingTakeFirst`** (`lib/catalogue/take-workflow.ts:40`). It returns
`[working, ...rest]` — the working take **as the first row of the same list**. `WorkPage.tsx:368`
calls it today. **That is precisely what D-12 forbids**: *"The working take renders as a
separate block above the sorted list, not as its first row, so the 'Recent' label stays true
for everything inside it."* The browser must **partition** instead:

```ts
const working = active.find(v => v.isWorking) ?? null
const rest    = active.filter(v => v.id !== working?.id)   // then sort `rest` by the chosen key
```

Leave `workingTakeFirst` and its three tests (`take-workflow.test.ts:12-14`) alone — it is
still correct for the old flat list until that list is retired.

**The "Recent" label itself is a second label-integrity check.** Walk it with the skill's
question — *does the label match the contents?*

| Label | What it must actually be | Trap |
|---|---|---|
| **Recent** | `rest` sorted by `created_at` DESC, with the working take **outside** the list | Using `workingTakeFirst` makes the first row not-recent while the label says Recent. D-12 already caught this |
| **Starred** | `rest.filter(v => v.is_keeper)`, same sort | If the UI word is "Starred" and the column is "keeper", pick one word and use it in both places |
| Source chips | the stored `work_versions.source` enum, three values | A `recording` take rendered under a "Takes" chip while `hum` gets "Hums" is fine; inventing a fourth chip for something not in the enum is not |
| Archived | `archived_at IS NOT NULL`, already partitioned by `VersionsList` | "Recent" must not silently include or exclude archived without saying which |

### The ToDos badge (D-21) — the third label check

D-21: *"The badge counts everything, room and personal."* D-20: *"A personal task never posts
to the stream"*, and personal tasks are private to their owner.

**The write-site question:** what can the badge actually count? Room tasks (all members see
them) plus **the viewer's own** personal tasks. It cannot count another member's personal
tasks without disclosing their existence, which breaks D-20's *"only you can see this"*. So
the honest predicate is:

> `badge = (open room tasks on this song) + (viewer's own open personal tasks on this song)`

That **is** "everything" from the viewer's seat, and the two numbers are both verifiable by
the viewer — which is the property that keeps it honest. **Write that predicate into the
component's comment and lock it with a test**, because "counts everything" is the kind of
phrase that drifts into "counts the rows the query happened to return". The repo's own rule
applies: `WorkPage.tsx:1513-1514` — *"label-integrity-funun: a tab badge must never recompute
a count a surface elsewhere already owns."* So the ToDos tab owns the count and the badge
reads it.

### 6b — Why `song_passport_tasks` cannot be the ToDos table (and what to take from it)

It is tempting: `song_passport_tasks` (`151:283-306`) is work-scoped via
`song_passports.work_id UUID NOT NULL UNIQUE` (`151:16`), and carries `title`,
`status ∈ open|in_progress|blocked|completed|dismissed`, `assigned_user_id`, `created_by`,
`due_at`, `completed_at`, and a `rule_key` for system-raised items. Nearly the right shape.

**Three reasons it is unusable:**

1. **No client read at all.** `151:560` `REVOKE SELECT ON public.song_passport_tasks FROM
   authenticated, anon`, and `151:550` revokes INSERT/UPDATE/DELETE too. `151:535-536`:
   *"Browser sessions may read only the scoped current model and their own grant rows. All
   writes and **all evidence/task reads** are server-mediated."*
2. **It sits behind a disabled feature boundary.** `151` `COMMENT ON TABLE song_passports`:
   *"no artist-facing runtime reads or writes until the disabled feature boundary is
   deliberately enabled."* The room's ToDos tab would be gated on a delivery artifact.
3. **A passport row must exist.** `WorkPage`'s own prop doc says `songPassport` *"undefined
   keeps the feature entirely absent; null renders the owner-start state"* — so a song with
   no passport would have no ToDos.

**What to take:** the column shape, and above all the table comment (`151:308-309`), which is
the discipline D-18/D-21 need stated in the schema:

> *"Task status is operational only and MUST NOT drive readiness. Readiness changes only when
> the underlying fact, evidence or approval reaches its qualifying state."*

Copy that sentence, adapted, onto the new table. It is the structural answer to "does
completing a ToDo change anything about the song's rights?" — no.

**Two D-18 questions the research can now answer:**

- *Who can complete a system item?* The re-scope says *"Completion should follow the
  permission that governs the underlying action, not the tab."* The machinery exists:
  `resolveWorkAccess(deps, workId, userId, requiredTier)` (`lib/catalogue/access.ts`) with
  `WorkTier = 'contribute' | 'administer'` (`lib/catalogue/membership.ts:27`), `canContribute`
  (`:37`) true for both tiers and `canAdminister` (`:42`) for one. Store the required tier on
  the task row (derived from `rule_key` for system items) and check it in the completion
  route. **And honour the standing rule at `access.ts:17-20`: "no route may read a tier from a
  request body, a query parameter or a header. The tier is a database fact, fetched here,
  every time."**
- *Does a ToDo survive graduation?* `works.graduated_project_id` is owner-only-guarded by
  migration 172. A room-scoped task with `ON DELETE CASCADE` on `work_id` dies with the work
  and does not follow a graduation — which is the right default and should be stated, not
  discovered.

---

## Architecture Patterns

### System architecture — the stream and its sources

```
                         ┌─────────────────────────── BROWSER ──────────────────────────┐
                         │                                                              │
  a message ────────────▶│  Composer  ─┬─▶ type   ──▶ POST /versions? no: /messages      │
  a hum / an upload      │  (one per   ├─▶ mic    ──▶ POST /versions/upload-intent       │
  a lyric block          │   room, on  ├─▶ file   ──▶      ↳ PUT bytes → Storage         │
  a task                 │   every tab)├─▶ lyrics ──▶ scroll to Lyrics tab               │
                         │             └─▶ note   ──▶ POST /notes  (kind='note')         │
                         └──────────┬───────────────────────────────────────────────────┘
                                    │ fetch
                    ┌───────────────▼────────────────── API ROUTES ───────────────────┐
                    │  auth.getUser → checkRateLimit → resolveWorkAccess('contribute')│
                    │               → createServiceClient().insert(...)               │
                    └───────────────┬──────────────────────────────┬──────────────────┘
                                    │                              │
        ┌───────────────────────────▼──────────────┐   ┌────────────▼────────────────────┐
        │  AUTHORITATIVE TABLES                    │   │  work_room_messages   (NEW)     │
        │  work_versions · lyric_blocks            │   │  work_room_tasks      (NEW)     │
        │  work_members · split_sheet_parties      │   │  announcement surface only;     │
        │  ai_entries · works · handoffs           │   │  deletable, prunable            │
        └───────────────┬──────────────────────────┘   └────────────┬────────────────────┘
                        │ SECURITY DEFINER triggers (138/145/146/           │
                        │ 161/165/166/167) — capture never depends          │
                        ▼ on discipline                                     │
        ┌───────────────────────────────────────────┐                        │
        │  work_diary_events   APPEND-ONLY EVIDENCE │                        │
        │  14 kinds · 1 SELECT policy · no UPDATE,  │                        │
        │  no DELETE, "and none may be added"       │                        │
        └───────────────┬───────────────────────────┘                        │
                        │                                                    │
                        │  page.tsx: ONE parallel pass — 60 rows DESC,        │
                        │  namesById, versionNumerals, signVersionUrls        │
                        ▼                                                    ▼
             ┌──────────────────────────────────────────────────────────────────┐
             │  describeDiaryEvent()  — pure, 14 kinds, degrades on unknown      │
             │       ↓ DiaryEntryView { headline, consequence, date, accent }    │
             │  + id, playbackUrl, playbackDurationSeconds                       │
             │                                                                   │
             │  FILTER kind='comment'  ← D-02: anchored comments stay anchored   │
             │  UNION the message/task rows, sort by created_at                   │
             └───────────┬───────────────────────────────┬───────────────────────┘
                         │                               │
                   ┌─────▼─────┐                  ┌──────▼──────┐
                   │  Room tab │                  │  Diary tab  │
                   │ the FEED  │                  │ the INDEX   │
                   │ announces │                  │ of what     │
                   │  once     │                  │ happened    │
                   └───────────┘                  └─────────────┘

   LIVE:  supabase.channel('writers-room:{workId}:presence', { private: true,
          broadcast: { ack:true, self:false } })  ←— REUSE. A new topic name returns
          NULL from writer_room_topic_work_id() and realtime.messages RLS denies it.

   SHARE LINK (anonymous, limited guest context — never a Member):
     GET /t/{token} ─▶ sha256 ─▶ DEFINER validate(token_hash)
                                   ├─ revoked_at IS NULL?
                                   ├─ expires_at > now()?
                                   └─ returns version_id + audio_path, grants NOTHING
                      ─▶ log one open { timestamp, geo_country, geo_region }  (no IP, no identity)
                      ─▶ createSignedUrl(path, 60..120s)   ← NOT the 2h room default
                      ─▶ render: notice ABOVE the player, stream only, no download
```

### Pattern 1 — the one-app-authored-write route

**What:** the only sanctioned shape for a client-originated write into a work.
**When:** every new route in this phase.

```ts
// Source: app/api/works/[workId]/notes/route.ts:50-90 (verbatim structure)
export async function POST(request: Request, { params }: RouteCtx) {
  const { workId } = await params
  const supabase = await createApiClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  if (await checkRateLimit(`work-message:${user.id}`, { maxAttempts: 60, windowMs: 15 * 60 * 1000 })) {
    return NextResponse.json({ error: 'Too many requests. Please slow down.' }, { status: 429 })
  }

  const access = await resolveWorkAccess(createWorkAccessDeps(supabase), workId, user.id, 'contribute')
  if (!access.granted) return NextResponse.json({ error: access.reason }, { status: access.status })

  const parsed = BodySchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: '...' }, { status: 400 })

  const { data, error } = await createServiceClient().from('work_room_messages')
    .insert({ work_id: workId, author_user_id: user.id, ...parsed.data })
    .select().single()
  if (error || !data) return NextResponse.json({ error: 'Could not post the message' }, { status: 500 })
  return NextResponse.json({ data }, { status: 201 })
}
```

The author id comes from the **session**, never the body. `access.reason` and `access.status`
are passed through rather than re-derived.

### Pattern 2 — delete with every guardrail restated as a WHERE filter

**What:** the only sanctioned shape for a client-originated delete, where the service role
bypasses RLS so every check is load-bearing.
**When:** deleting one's own chat message or one's own personal task.

```ts
// Source: app/api/works/[workId]/notes/[eventId]/route.ts:70-80
await service.from('work_room_messages').delete()
  .eq('id', messageId)
  .eq('work_id', workId)            // the path can't reach across works
  .eq('author_user_id', user.id)    // your own only
```

With the route's own comment pattern (`:21-28`) listing the guardrails as a numbered list, and
the 404-over-403 rule (`:60-63`): *"A row in another work is indistinguishable from a missing
one — never confirm the existence of a … entry the caller can't see."*

### Pattern 3 — the migration posture for a personal-data table

**What:** RLS on, zero policies, table-level revoke from *all four roles* including
`service_role`, then grant back exactly SELECT+INSERT; deletion only via a DEFINER prune
function; retention in the table comment.
**When:** `work_version_share_link_opens`.

```sql
-- Source: supabase/migrations/218_auth_diagnostic_events.sql:40-67
ALTER TABLE public.<t> ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.<t> FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT ON TABLE public.<t> TO service_role;

CREATE OR REPLACE FUNCTION public.prune_<t>() RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE deleted_count integer;
BEGIN
  DELETE FROM public.<t> WHERE created_at < now() - interval '30 days';
  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  RETURN deleted_count;
END; $$;
REVOKE ALL ON FUNCTION public.prune_<t>() FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.prune_<t>() TO service_role;

COMMENT ON TABLE public.<t> IS '... 30-day retention is enforced by a service-only scheduled cleanup.';
```

### Pattern 4 — the human-gated migration header

Every Writer's Room migration since 138 carries one, and the executor must not push.

```sql
-- Source: supabase/migrations/176_writer_room_personal_layouts.sql:4-9
-- HUMAN-GATED. Do not apply from an agent. The project owner runs
-- `supabase db push` after reviewing this file.
--
-- This table stores presentation only. It never changes lyric positions,
-- version numbering, Diary chronology, membership, or split ownership.
```

Plus `NOTIFY pgrst, 'reload schema';` as the last statement (every migration since 078).

### Anti-patterns to avoid

- **Importing `lib/social/activity-emit.ts` or touching `activity_events`.** Three files name
  this as the warning sign to watch for (`138:35-46`, `diary.ts:8-19`,
  `notes/route.ts:33-39`). That table is a PUBLIC wall feed (`FOR SELECT USING (true)`) with a
  closed four-value enum and a best-effort emitter allowed to swallow its own errors. **What
  is reusable is `components/profile/ActivityFeed.tsx`'s render shape** — and `DiaryFeed.tsx`
  already copied it (and copied `timeAgo()` deliberately rather than importing).
- **A second app-authored `work_diary_events` kind.** See Q1(b).
- **Re-announcing on state change.** D-05; and 138's triggers are the pattern that prevents it.
- **Creating a new realtime topic.** `writer_room_topic_work_id`'s regex is IMMUTABLE and the
  policies deny on NULL.
- **A column-level REVOKE without a table-level REVOKE first.** `239:70-80` and migration
  231's post-mortem: *"a column-level REVOKE only works where a table-level REVOKE already
  stripped the ambient grant first."*
- **Widening a reader to match a sloppy writer.** From the label-integrity skill. If the ToDos
  badge's count is awkward, fix the predicate, do not loosen what the label claims.
- **Lyric blocks created from a task, a system event, or the stream.**
  `lyric_blocks.author_user_id` is documented in migration 135 as *"the fact that MOVES
  SPLITS"*. The 43/44 re-derivation names this explicitly: *"The ToDos tab and the stream make
  it newly easy to add 'something to the song' from a surface that has no business minting
  authorship."* In a rights product this is a money bug.
- **A `bg-grad` spend in the room.** Decision 3 deletes the gradient. Note
  `GuidingLine.tsx:42` currently uses `bg-gradient-to-r from-brandindigo/10
  to-brandfuchsia/5`, and `WriterRoomTabs.tsx:134-139` carries a comment explaining the
  current `bg-white` active indicator exists to avoid double-spending the budget. Under d9 the
  primary action is **ink inversion** (`background: var(--ink); color: var(--bg)`,
  `d9.css:18`), not an accent fill.

---

## Don't Hand-Roll

| Problem | Don't build | Use instead | Why |
|---|---|---|---|
| Rendering a stream row for 14 event kinds | A per-kind switch in the stream component | `describeDiaryEvent()` (`lib/catalogue/diary.ts:174`) | 410 tested lines; degrades on unknown kinds; the AI citation is rendered **verbatim** and must never be recomposed (T-37-24) |
| One player at a time | A React context or a `useState` in the dock | `claimActivePlayer` / `releaseActivePlayer` / `isActivePlayer` (`lib/catalogue/take-transport.ts:106-123`) | Module-level `currentPlayerId`; `release` is a **no-op unless `id` currently holds**, so a stale unmount cannot steal a later claim. One spacebar does not toggle every take |
| Share-link tokens | A UUID, a JWT, or a signed cookie | `randomBytes(32).toString('base64url')` → `createHash('sha256')...digest('hex')`, stored as a 64-char hash with a `CHECK` | H3 says hash only. `169:60` + `share-links/route.ts:22-23` |
| Deciding who may write into a work | An ownership check in the route | `resolveWorkAccess(createWorkAccessDeps(supabase), workId, userId, tier)` | *"the ONLY implementation of 'may this person write into this song?' in this codebase (T-37-20)"* (`access.ts:1-20`). Also: typed 401/403/404 and the no-tier-from-the-client rule |
| Rate limiting a new route | An in-memory `Map` | `checkRateLimit(key, { maxAttempts, windowMs, failClosed })` | `lib/security/rate-limit.ts:24`. The in-memory version was removed as per-instance and trivially bypassed (audit #7) |
| Resolving a client IP | Reading `x-forwarded-for[0]` | `getClientIp(request)` (`rate-limit.ts:63`) | Prefers `x-real-ip`; falls back to the **last** `x-forwarded-for` hop, never the leftmost, which a client can spoof to rotate keys |
| Signing playback URLs | Constructing a URL in a component | `signVersionUrls(paths, ttl)` (`lib/catalogue/audio.ts:44`) server-side only | Batch-mints in one call; a failed path maps to `null` rather than being dropped. Override the TTL for the share path |
| Audio MIME / extension handling | A `.endsWith('.mp3')` check | `resolveAudioType` / `extensionForMime` / `storageContentType` / `AUDIO_FILE_ACCEPT` (`lib/catalogue/audio-mime.ts`) | Normalises `;codecs=opus`; handles iOS exposing an M4A as `application/octet-stream`; matches migration 004's bucket allow-list exactly |
| Storage paths for takes | Any path with an owner prefix | `buildVersionPath(workId, versionId, ext)` | `audio-mime.ts:126-133` records why the owner prefix is **deliberately absent** |
| Tab reordering with drag | A custom pointer handler | `@dnd-kit/sortable` ^10.0.0 + `@dnd-kit/core` ^6.3.1 + `@dnd-kit/utilities` ^3.2.2 | Already dependencies; keyboard sensor included, which the mobile door needs |
| A responsive split | `matchMedia` / a `useMediaQuery` hook | A Tailwind breakpoint class | `WriterRoomTabs.tsx:43-45`: neither exists anywhere in the codebase |
| A modal / drawer for the mobile door | Installing a sheet library | The local overlay classes `WriterRoomTabs.tsx:177-180` | No dialog library exists; that component already re-implements `FlowOverlay`'s two classes locally because `FlowOverlay` is private to `WorkPage.tsx` |
| A retention job | A one-off script | DEFINER prune fn + `/api/cron/*` route with the `CRON_SECRET` bearer check + a `vercel.json` entry | All three parts exist twice (218/`auth-diagnostics-retention`, 125/`cleanup-rate-limits`). Copy the `PGRST202 → activated: false` branch for a human-gated migration |
| Batched deletes on a big table | `DELETE WHERE expires_at <= now()` | `DELETE ... WHERE ctid IN (SELECT ctid ... ORDER BY ... LIMIT n)` + a bounded route loop | `125:62-88` + `cleanup-rate-limits/route.ts:4-30` |
| Composite integrity across work + version | Two independent FKs | `FOREIGN KEY (version_id, work_id) REFERENCES work_versions (id, work_id)` | `work_versions_id_work_id_key` exists for this (`224:379-380`); `work_version_pins` (`224:382-391`) documents why two FKs are insufficient |

**Key insight:** this phase's temptation is not a third-party library, it is **re-deriving a
fact a surface already owns** — a count, an accent, a numeral, a tier, a sort order. The repo
has a name for the defect (`label-integrity-funun`) and a standing rule for it at
`WorkPage.tsx:1513-1514`: *"a tab badge must never recompute a count a surface elsewhere
already owns."* Almost every new surface in Phase 42 is a view of something that already
exists.

---

## Common Pitfalls

### Pitfall 1 — planning against the wrong branch

**What goes wrong:** Phase 42's migrations collide with 244–255, and every zod schema is
written in zod 3 syntax against a main that is on zod 4.6.7.
**Why:** `phase46-finding-handoff` is 134 commits behind `origin/main`.
**How to avoid:** branch Phase 42 from `origin/main`. `components/catalogue/` and
`lib/catalogue/` are byte-identical across the two, so there is no conflict cost.
**Warning signs:** `ls supabase/migrations | tail -1` shows 242; `require('zod/package.json').version`
shows 3.x. Both are true in this checkout right now.

### Pitfall 2 — `.claude/worktrees/` poisons every grep

**What goes wrong:** seven sibling worktrees each hold a full copy of the tree, so a plain
`grep -rn` returns eight hits per real hit and an enumeration looks eight times larger than
it is — or a "two call sites" claim looks like sixteen.
**How to avoid:** always `--exclude-dir=node_modules --exclude-dir=.next --exclude-dir=worktrees`.
`jest.config.js:12-20` already carries a careful fix for the same problem (and its comment
records that a naive substring match self-excluded the current worktree, returning zero tests).
**Warning signs:** a count that is a suspiciously round multiple of 8.

### Pitfall 3 — overriding a CSS variable and expecting a Tailwind utility to change

**What goes wrong:** the room wrapper sets `--card: #1a1815`, nothing changes, and someone
concludes the scoped approach does not work.
**Why:** `tailwind.config.ts:12-24` holds literal hex; `app/globals.css:8-26` holds a parallel
variable set. They are independent by design (globals.css's own comment says the vars exist to
*mirror* the theme).
**How to avoid:** §Q4 — either new token names (Phase 42) or convert the theme to
`rgb(var(--x) / <alpha-value>)` (42.1). Never assume the var and the utility are connected.
**Warning signs:** compiled CSS shows `background-color:#121214` where a `var()` was expected.

### Pitfall 4 — the diary's `comment` kind floods the stream

**What goes wrong:** every lyric comment opened, resolved and reopened appears in the Room
feed, violating D-02 on day one.
**Why:** migration 146 already emits `kind='comment'` from two triggers on
`work_lyric_block_comments`, and `describeDiaryEvent` already renders all three operations.
**How to avoid:** filter `kind='comment'` out of the stream projection explicitly, as a named
requirement with a test. Note the inverse is **not** a problem: timed take comments
(`work_version_comments`) emit nothing.
**Warning signs:** a stream test fixture that includes a `comment` row and passes.

### Pitfall 5 — a signed URL outliving its revocation

**What goes wrong:** a sharer revokes a link; the already-minted 2-hour signed URL keeps
streaming an unreleased take for up to two hours and is forwardable to anyone.
**Why:** `DEFAULT_SIGNED_URL_TTL_SECONDS = 60 * 60 * 2` (`lib/catalogue/audio.ts:30`), and
`app/r/[projectId]/page.tsx:91` uses the same two hours.
**How to avoid:** a dedicated short TTL (60–120s) for the share path, minted per request after
validation; never reuse the room default.
**Warning signs:** the share page calls `signVersionUrls(paths)` with no second argument.

### Pitfall 6 — a storage policy assumed to be a backstop

**What goes wrong:** a reviewer accepts a weaker route check because "RLS on storage will
catch it."
**Why:** `buildVersionPath` has no owner prefix, so migration 004's first-segment policies
never match a work-version path. `audio-mime.ts:126-133` says so in writing.
**How to avoid:** treat the route / server component / DEFINER validator as the *only* gate,
and say so in the plan's security notes.

### Pitfall 7 — a guard function's message that stops being true

**What goes wrong:** `is_keeper` ships; `work_versions_guard_provenance`'s error message and
`COMMENT ON FUNCTION` both still assert *"label, peaks and the archive toggle … are the only
three things the application actually updates."* Nothing fails, nothing warns, and the next
reader inherits a false inventory of the writable surface.
**How to avoid:** update both strings in the same migration that adds the column.
**Warning signs:** a migration that adds a `work_versions` column and does not touch 239's text.

### Pitfall 8 — tests that assert the absence of what you are rebuilding

**What goes wrong:** `½ width` is rebuilt and `WorkPage.test.tsx:590-600` fails on
`not.toContain('data-writer-room-grid')`; the fix is to delete the assertion, which silently
discards slice 2's recorded decision.
**How to avoid:** if §C-1's work is in scope, the plan must carry an explicit task to
**supersede** that test with a comment naming the reversal, not delete it.

### Pitfall 9 — three-item assumptions in the tab tests

`WriterRoomTabs.test.tsx:24` ("the other two hidden") and `:49` ("the third item") are
hardcoded to three items. Growing the strip to seven breaks both. `:65` (each panel mounts
exactly once) and `:110` (the PROVISIONAL comment survives in source) are worth keeping as-is.

### Pitfall 10 — a text-lock migration test mistaken for verification

**What goes wrong:** `__tests__/migration-NNN.test.ts` passes, and the migration is treated as
verified. These are `readFileSync` + `expect(sql).toContain(...)` — they prove the file says
something, never that the database does it.
**How to avoid:** every Phase 42 migration needs a text-lock test **and** an owner-run
production probe that asks whether the privilege is **GONE** (`239:255-262`'s own footer does
this), with a **must-succeed** positive control alongside each must-fail. Migration 227 and
migration 230 are the two recorded cases where "the code ran" and "the answer is right" came
apart.

### Pitfall 11 — the cron budget

`vercel.json` already carries eight cron entries, one of them `* * * * *`. Prefer one combined
share-link retention route over two new entries.

---

## Code Examples

### The token mint and the one-time URL

```ts
// Source: app/api/ideas/[ideaId]/share-links/route.ts:22-31
const token = randomBytes(32).toString('base64url')
const tokenHash = createHash('sha256').update(token).digest('hex')         // 64 hex chars
const expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString()

const { data, error } = await createServiceClient()
  .from('work_version_share_links')
  .insert({ work_id: workId, version_id: versionId, token_hash: tokenHash,
            created_by: user.id, expires_at: expiresAt })
  .select('id').single()

const origin = new URL(request.url).origin
return NextResponse.json({ data: { id: data.id, url: `${origin}/t/${token}`, expiresAt } }, { status: 201 })
// The plaintext token exists only here, in this response. It is never stored.
```

### Revocation, scoped so a race cannot widen it

```ts
// Source: app/api/ideas/[ideaId]/share-links/route.ts:43-45
await createServiceClient().from('work_version_share_links')
  .update({ revoked_at: new Date().toISOString() })
  .eq('id', parsed.data.id).eq('work_id', workId).eq('created_by', user.id)
```

### Anonymous playback — app-level gate authorises the service client

```ts
// Source: app/r/[projectId]/page.tsx:81-93 (TTL deliberately changed)
// Mint short-lived signed URLs for anonymous playback. Validation above is the
// app-level authorization for using the service client here — the bucket is
// private, so a raw storage path can never play in <audio src>.
const service = createServiceClient()
const { data: signed } = await service.storage
  .from(BUCKET)
  .createSignedUrl(audioPath, SHARE_LINK_PLAYBACK_TTL_SECONDS)   // 60..120, not 7200
```

### The DEFINER validator — row-locked, grants nothing

```sql
-- Shape from public.claim_idea_share_link (169:314-342); the member-granting
-- INSERT and the single-use claim columns are deliberately removed.
CREATE OR REPLACE FUNCTION public.resolve_work_version_share_link(p_token_hash TEXT)
RETURNS TABLE(version_id UUID, work_id UUID, audio_path TEXT, share_link_id UUID)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE link_row public.work_version_share_links%ROWTYPE;
BEGIN
  SELECT * INTO link_row FROM public.work_version_share_links
  WHERE token_hash = p_token_hash FOR UPDATE;

  IF link_row.id IS NULL
     OR link_row.revoked_at IS NOT NULL
     OR link_row.expires_at <= now() THEN
    RAISE EXCEPTION 'work_version_share_link_unavailable' USING ERRCODE = 'P0001';
  END IF;

  RETURN QUERY
    SELECT v.id, v.work_id, v.audio_path, link_row.id
    FROM public.work_versions v
    WHERE v.id = link_row.version_id AND v.work_id = link_row.work_id;
END; $$;

REVOKE EXECUTE ON FUNCTION public.resolve_work_version_share_link(TEXT)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.resolve_work_version_share_link(TEXT) TO service_role;
```

One error string for every refusal — a revoked link and a never-existing link must be
indistinguishable, matching the 404-over-403 rule at `notes/[eventId]/route.ts:60-63`.

### Extending the realtime channel with a sixth broadcast event

```ts
// Source: components/catalogue/WriterRoomPresence.tsx:81-117 (one event added)
const channel = supabase.channel(`writers-room:${workId}:presence`, {
  config: { private: true, presence: { key: viewer.userId }, broadcast: { ack: true, self: false } },
})
channel.on('broadcast', { event: 'message_posted' }, ({ payload }) => {
  liveHintRef.current?.('message_posted', payload)
})
// The topic string must stay `writers-room:{uuid}:presence` —
// public.writer_room_topic_work_id (143:5-15) returns NULL for anything else,
// and realtime.messages' policies (144:186-221) deny on NULL.
```

### The scoped d9 skin, additive-token form

```ts
// tailwind.config.ts — additive. Existing tokens untouched.
// TEMPORARY FORK, by decision: Phase 42 applies d9 to the Writer's Room only and
// Phase 42.1 ports it app-wide, at which point these `d9*` names are renamed to the
// canonical ones and `card`/`lav`/`hair`/`brandindigo`/`money` are deleted. The global
// tokens are literal hex, NOT var() references (see app/globals.css's own comment), so
// a scoped custom-property block cannot re-skin an existing utility — which is why these
// are new names rather than an override. 42.1 converts the theme to
// `rgb(var(--x) / <alpha-value>)`; 356 slash-opacity usages depend on that form.
colors: {
  d9bg: '#0e0d0b', d9sf: '#1a1815', d9ink: '#ece6da', d9mu: '#8a8273',
  d9ac: '#ff9a3c', d9ac2: '#3cc8ff',
  d9line: 'color-mix(in srgb, #ece6da 11%, transparent)',
},
borderRadius: { d9: '22px', d9tail: '4px' },
fontFamily: { d9display: ['var(--font-d9-display)', 'Georgia', 'serif'],
              d9body: ['var(--font-d9-body)', 'system-ui', 'sans-serif'] },
```

```css
/* app/globals.css — the light variant for one room. color-scheme is inherited,
   so setting it on a wrapper is correct even though :root is `dark` (line 9). */
@layer components {
  .d9-room.light {
    color-scheme: light;
    --d9-bg: #f6f4f0; --d9-sf: #ffffff; --d9-ink: #151515; --d9-mu: #8a8780;
    --d9-ac: #ff5a36;  /* d9's own light accents — DIFFERENT HUES from the dark pair */
    --d9-ac2: #3b6cff;
  }
}
```

### The d9 bubble geometry, measured

```css
/* Source: private/bench/r3-d9/Funūn · Voice notes_files/d9.css, and r42/all.html:12-19 */
.n9-msgs { display: grid; gap: 14px; padding: 18px 16px 8px }
.n9-msg  { display: flex; align-items: flex-end; gap: 10px }      /* bubble col max-width: 86% */
.n9-b    { padding: 14px 18px; font-size: 15px; line-height: 1.5;
           border-radius: 22px 22px 22px 4px }                     /* the one tail corner */
.n9-msg.r .n9-b { border-radius: 22px 22px 4px 22px;
           background: color-mix(in srgb, var(--ac2) 8%, var(--sf));
           border-color: color-mix(in srgb, var(--ac2) 18%, transparent) }
.n9-b.me { background: var(--ink); color: var(--bg) }              /* inverted */
.n9-event{ font-size: 12px; color: var(--mu); border: 1px solid var(--line);
           border-radius: 999px; padding: 5px 12px;
           font-variant-numeric: tabular-nums }                    /* carries split percentages */
.n9-vn   { min-width: 210px; gap: 12px }
.n9-wave { height: 28px; gap: 2px }                                /* bars: flex:1; min-width:2px */
.n9-wave i      { background: color-mix(in srgb, var(--mu) 45%, transparent) }
.n9-wave i.on   { background: var(--ac) }                          /* played = the doing colour */
.n9-compose     { border-radius: 18px 18px 18px var(--sq); padding: 8px 8px 8px 16px;
                  font-size: 13.5px }                              /* the tail carries onto it */
.n9-btn  { background: var(--ink); color: var(--bg) }              /* primary = ink inversion,
                                                                      NOT an accent fill */
```

**Thread width is ~521px and that is load-bearing.** `r42/all.html:23-26` shows the
derivation: d9 renders the thread in the hero's right column — a 1200px container, 24px
padding each side, `.n9-hgrid` at `1.05fr / 0.95fr` with a 56px gap → `(1152 − 56) × 0.95 / 2
≈ 520px`. Build it wider and the 32px avatars (`d9.css:23`) read too small. `.tnum`
(`globals.css:46-48`) already exists as the `tabular-nums` helper for `.n9-event`.

---

## State of the Art

| Old approach | Current approach | When changed | Impact on Phase 42 |
|---|---|---|---|
| Writer's Room "hybrid grid" — modules interleaved between lyric blocks, persisted per viewer in `work_room_layouts` | Whole-song surfaces are **tabs** (`WriterRoomTabs`); the canvas is lyric blocks only | 261004-wr2 slice 2 (moved) and slice 4 (**removed**) | §C-1. `½ width` must be rebuilt, not wired |
| In-memory `Map` rate limiter | `check_rate_limit` RPC over `rate_limit_hits` | migration 116 + 125 | Use `checkRateLimit` |
| `activity_events` + `emitActivity` for a song's history | `work_diary_events` + DEFINER triggers | migration 138 | Never import the old emitter |
| Gate 0's `#121214` ground and the indigo→fuchsia gradient | d9: warm `#0e0d0b`, two semantic accents, **zero** gradients; primary = ink inversion | owner, 2026-12-05 (supersedes Gate 0; Gate 0.1 closes by deletion) | §Q4; 223 `bg-grad` usages and 33 `bg-gradient-to-*` |
| `money` / `money2` as the warn colour | warn = amber `#fbbf24` (unchanged, 295 usages stay); earnings = teal `#2dd4bf`, **figures only, never a chip**; `money`/`money2` names **deleted** | bench test, 2026-12-05 | `DIARY_KIND_ACCENT.sheet = 'money'` must be re-pointed |
| `artist_profiles` | `public.user_profiles` (OID-preserving rename; grants followed) | 076, compat view dropped in 077 | §Q3 |
| `work_versions` `FOR ALL` write policy | split INSERT/UPDATE policies + a BEFORE UPDATE provenance guard; `DELETE` revoked | migration 239 | §Q6 |
| zod 3 | **zod 4.6.7** on `origin/main`, landed 2026-11-28; the GHSA deferral removed early | 2026-11-28 | Every new schema targets zod 4 |
| `@supabase/auth-helpers-nextjs` | `@supabase/ssr` 0.10.0 | — | CLAUDE.md is stale here |

**Deprecated / outdated in the upstream docs:**

- "C2a holds 256" — §C-2. C2a took 254/255; 256 is free and contested.
- "`½ width` is a wiring job" — §C-1.
- "Migrations: One — `is_favorite` on work_versions" (ROADMAP Phase 42) — superseded twice
  over; the real count is five to six.
- "up to 250MB per track" (CLAUDE.md) for Writer's Room takes — it is 50MB, one-shot.
- "The one entry this held … braces" in `scripts/audit-gate.ts` on this branch — main's copy
  is different and the zod entry is gone.

---

## Runtime State Inventory

Phase 42 is additive, not a rename or migration — but it touches live service config and
OS/platform registration, so the categories are answered explicitly rather than skipped.

| Category | Items found | Action required |
|---|---|---|
| **Stored data** | Nothing to migrate. Every new table starts empty. **One backfill decision:** `is_keeper BOOLEAN NOT NULL DEFAULT false` means every existing take starts un-starred, which is correct — but `user_profiles.writer_room_tab_order` must be **nullable with no backfill** (NULL = default order), unlike `157`'s `first_sign_in_completed_at` which *was* backfilled because NULL there means "show the welcome" | Code edit only. Explicitly document that the tab-order column is **not** backfilled |
| **Live service config** | **`vercel.json` crons.** Eight entries exist, one at `* * * * *`. Phase 42 adds share-link retention. This file **is** in git, so it is a code edit — but the cron registration itself is Vercel-side and only takes effect on deploy | Code edit + a deploy. Prefer one combined route over two entries |
| **OS-registered state** | None. No Task Scheduler, launchd, pm2 or systemd involvement. Verified by enumerating `vercel.json`, `.github/workflows/`, and `package.json` scripts — all scheduling is Vercel cron |
| **Secrets / env vars** | **`CRON_SECRET`** must already be set in Vercel for the new retention route to run — the route returns 401 if `!process.env.CRON_SECRET`. It is already required by five existing cron routes, so it exists. **No new secret is needed** unless a geo-IP provider is introduced (prefer platform `x-vercel-ip-*` headers, which need none) | None, if geo comes from platform headers. If a provider key is added: rotate and **fully overwrite the `Funūn .env.local` Dashlane note** (standing rule) |
| **Build artifacts / installed packages** | **CORRECTED 2026-12-05 — this row was wrong.** `app/layout.tsx:2` loads Inter via **`next/font/local`** from seven self-hosted `.woff2` subsets, NOT `next/font/google`. Commit `5698c8af` moved deliberately away from the Google loader because it fetches at build time and broke PRs #215 and #219 in three hours; `app/fonts/PROVENANCE.md` documents it. **Instrument Sans and Instrument Serif must be self-hosted the same way** (owner, 2026-12-05) — vendored woff2 plus `next/font/local`, never two `next/font/google` imports |

---

## Validation Architecture

### Test framework

| Property | Value |
|---|---|
| Framework | **jest 30.5.1** with **ts-jest ^29.4.11** (`@types/jest` ^30) |
| Config file | `jest.config.js` |
| Environment | **`testEnvironment: 'node'`. No jsdom. No `@testing-library/*`.** |
| Quick run | `npx jest <path> -x` |
| Full suite | `npm test -- --runInBand` |
| Component technique | `renderToStaticMarkup(<C {...props} />)` + string assertions on the markup |
| Migration technique | `readFileSync(path.join(process.cwd(), 'supabase/migrations/NNN_*.sql'))` + `expect(sql).toContain/toMatch` |
| JSX | `jsx: 'react-jsx'` configured inline in the ts-jest transform; ts-jest is the **only** JSX transform (no Babel step) |
| Worktree handling | `jest.config.js:12-20` ignores only **sibling** worktrees, never the current one |

**The hard constraint:** with no jsdom, a component test can observe **static markup only** —
never a click, a keypress, a drag, a focus ring, or an effect. Every interactive behaviour in
this phase (tab reorder by drag, reorder by keyboard, composer submit, expanding a take row,
the dock claiming the active player, the mobile door) is **manual-only**, and the plan must say
so per item rather than implying coverage. The repo already works within this: three of
`WriterRoomTabs.test.tsx`'s tests assert only that **both** responsive chromes exist in the
markup, because *"static markup cannot tell us which one a real browser shows at a given
width"* (`:93`).

### Phase requirements → test map

**`.planning/REQUIREMENTS.md` carries no requirement IDs for Phase 42.** Search space: the
whole 1,058-line file, grepped for `42|Writer` — the only hits are `D-42` (a Phase 38
decision) and a migration-ceiling note. The registry is phase-scoped and currently covers
Phases 50, 38, 33, 31. **The planner should derive IDs from CONTEXT.md's D-01…D-29** and
register them, per the file's own convention.

| Decision | Behaviour | Test type | Automated command | Exists? |
|---|---|---|---|---|
| D-01, D-04 | Stream renders diary rows and messages interleaved by `created_at` | unit (pure) | `npx jest lib/catalogue/room-stream.test.ts -x` | ❌ Wave 0 |
| **D-02** | **Stream excludes `kind='comment'`** | unit (pure) | same file | ❌ Wave 0 — §C-4 |
| D-03 | A deleted message removes nothing from `work_diary_events` | migration text-lock + **owner probe** | `npx jest __tests__/migration-256*.test.ts -x` | ❌ Wave 0 |
| D-05 | The announce trigger is `AFTER INSERT` only, with no `AFTER UPDATE` counterpart | migration text-lock (`not.toMatch(/AFTER\s+UPDATE/i)`) | same | ❌ Wave 0 |
| D-06 | The composer appears in the markup once, regardless of active tab | static markup | `npx jest components/catalogue/WorkPage.test.tsx -x` | ⚠️ rewrite `:367` |
| D-07 | `'Add to this song'` is gone; the add-audio path survives | static markup | same | ⚠️ rewrite `:359`, `:367` |
| D-08 | First-visit tiles name their destination tab | static markup | `npx jest components/catalogue/ComposerCard.test.tsx -x` | ⚠️ extend |
| D-09 | One player at a time | **manual-only** — the registry is module-level mutable state with no DOM | — | n/a. The *registry* is unit-testable: `npx jest lib/catalogue/take-transport.test.ts -x` |
| D-10 | `is_keeper` is a shared boolean; 239's guard text names it | migration text-lock | `npx jest __tests__/migration-256*.test.ts -x` | ❌ Wave 0 |
| D-11, **D-12** | Sort/filter/search are pure; **the working take is OUTSIDE the sorted list** | unit (pure) | `npx jest lib/catalogue/take-browser.test.ts -x` | ❌ Wave 0 — extract the predicates to a pure module so they are testable at all |
| D-13, D-14, D-15 | Mint stores only a hash; expiry ∈ {1,7,30}, default 7; no download link | route unit + migration text-lock | `npx jest "app/api/works/__share-links__/route.test.ts" -x` | ❌ Wave 0 |
| **H3** | A revoked link, an expired link, and a nonexistent link are **indistinguishable** | route unit (three must-fail arms) | same | ❌ Wave 0 |
| D-17 | Opens table: RLS on, **zero policies**, no FK to `auth.users`, no IP column, prune fn present | migration text-lock + **owner probe** | `npx jest __tests__/migration-257*.test.ts -x` | ❌ Wave 0 |
| D-17 ob.2 | The notice string appears **above** the player in DOM order | static markup, index comparison | `npx jest "app/t/__token__/page.test.tsx" -x` | ❌ Wave 0 |
| D-18, D-19 | Two sections render; a personal task renders only for its owner | static markup | `npx jest components/catalogue/RoomTodos.test.tsx -x` | ❌ Wave 0 |
| D-20 | A personal task produces no stream row | unit (pure projection) | `npx jest lib/catalogue/room-stream.test.ts -x` | ❌ Wave 0 |
| **D-21** | Badge = room open + viewer's own open, and the component does not recompute it | unit (pure) + static markup | `npx jest lib/catalogue/room-todos.test.ts -x` | ❌ Wave 0 |
| D-22 | Tab order round-trips; an unknown key is dropped on read, not blanked | unit (pure schema + reconcile) | `npx jest lib/catalogue/room-tab-order.test.ts -x` | ❌ Wave 0 |
| D-24 | The Song tab renders a real panel, not a ghost | static markup | `npx jest components/catalogue/WriterRoomTabs.test.tsx -x` | ⚠️ extend; `:24`/`:49` break |
| D-25 | The light wrapper sets `color-scheme: light` and the light token block | static markup / CSS lock | `npx jest components/catalogue/WriterRoomShell.test.tsx -x` | ❌ Wave 0. **Visual correctness is manual + bench** |
| D-26…D-29 | Token values and geometry | **manual + bench.** Tailwind class strings in markup prove nothing about rendered colour | — | n/a |
| §C-1 (if in scope) | `½ width` persists | route unit + static markup; **supersede** `WorkPage.test.tsx:590-600` | `npx jest components/catalogue/LyricsPad.test.tsx -x` | ⚠️ reverses a passing assertion |

### Sampling rate

- **Per task commit:** the touched file's own suite, `-x`.
- **Per wave merge:** the **full CI validate job** — `security:migrations:verify`,
  `typecheck:strict`, `lint`, `npm test -- --runInBand`, `npm audit --omit=dev
  --audit-level=moderate`, `audit:gate`, `marketing:verify`. Not build+test. The standing rule
  exists because Phase 39 gated six consecutive waves on build+test alone and all six passed
  over a real `react-hooks/exhaustive-deps` defect.
- **Phase gate:** full suite green, **plus** owner-run production probes for every migration,
  **plus** owner browser UAT for every manual-only row above (there is no jsdom; no test can
  settle them).

### Wave 0 gaps

- [ ] `lib/catalogue/room-stream.ts` + `.test.ts` — the pure union/filter/sort projection. **Extract it as a pure module** or D-01/D-02/D-05/D-20 are untestable
- [ ] `lib/catalogue/room-todos.ts` + `.test.ts` — the badge predicate and the two-section partition (D-19/D-21)
- [ ] `lib/catalogue/take-browser.ts` + `.test.ts` — sort/filter/search/day-group predicates, and the **partition** that replaces `workingTakeFirst` (D-11/D-12)
- [ ] `lib/catalogue/room-tab-order.ts` + `.test.ts` — zod 4 schema + reconcile-on-read (D-22)
- [ ] `__tests__/migration-256*.test.ts` … `migration-259*.test.ts` — one text-lock per migration, modelled on `__tests__/migration-176.test.ts` (which includes the valuable negative `not.toMatch(/CREATE\s+TRIGGER/i)` + `not.toContain('work_diary_events')`)
- [ ] Route tests for the four new routes, modelled on `app/api/cron/cleanup-rate-limits/route.test.ts` and `app/api/works/[workId]/versions/[versionId]/route.test.ts`
- [ ] **An owner-run production probe script per migration**, asking whether the privilege is GONE and including must-succeed positive controls (`239:255-290` is the model)
- [ ] **Rewrite, do not delete**, `WorkPage.test.tsx:359-364` and `:367-375`; extend `WriterRoomTabs.test.tsx:24,49` past three items
- [ ] No framework install needed

---

## Security Domain

`security_enforcement: true`, `security_asvs_level: 1`, `security_block_on: high`.

### Applicable ASVS categories

| ASVS category | Applies | Standard control in this repo |
|---|---|---|
| **V2 Authentication** | yes | `createApiClient()` + `supabase.auth.getUser()` as the first statements of every route. The share page is **deliberately unauthenticated** (D-13) and must therefore carry no authenticated capability whatsoever |
| **V3 Session Management** | yes | Supabase cookie sessions via `@supabase/ssr`; `middleware.ts` gates routes. A share token is **not** a session: it mints no cookie, no membership row, and no `authenticated` role |
| **V4 Access Control** | yes | `resolveWorkAccess(...)` is the single implementation (T-37-20); `WorkTier` is a database fact and `access.ts:17-20` forbids reading a tier from body, query or header. RLS repeats every check independently. **404-over-403** so existence is never confirmed |
| **V5 Input Validation** | yes | **zod 4** (`^4.6.7` on main) with `.strict()` objects. `WriterRoomLayoutSchema` (`writer-room-layout.ts:55-73`) is the model: a `version` literal, bounded arrays, an allowlisted key with `.refine()`, a `superRefine` for uniqueness. Plus database CHECKs as the second layer |
| **V6 Cryptography** | yes | `crypto.randomBytes(32)` + `createHash('sha256')` from node:crypto. **Never hand-roll.** Never store a plaintext token; `CHECK (char_length(token_hash) = 64)` makes a plaintext leak structurally visible |
| **V7 Error Handling / Logging** | yes | One opaque message per refusal class. The access log is append-only with a DEFINER prune and a stated retention period. **No IP, no identity, no user-agent** |
| **V8 Data Protection** | yes | `track-audio` is a private bucket; only short-lived server-minted signed URLs play. Coarse location only. 218's zero-policy RLS posture |
| **V12 Files / Resources** | yes | 50MB cap checked **twice** (intent, then against the stored object via `storage.info`), MIME allow-list matched to the bucket's own `allowed_mime_types`, `upsert: false`, server-derived path, and the object **removed** on any post-upload mismatch |
| **V13 API / Web Service** | yes | `checkRateLimit` on every mutating route, with `failClosed: true` on the abuse-sensitive ones. The anonymous share endpoint needs an **IP-keyed** limit — it is the only unauthenticated write path in the phase |

### Known threat patterns for this stack

| Pattern | STRIDE | Standard mitigation (and where it already lives) |
|---|---|---|
| Bearer share URL forwarded or scraped | Information disclosure | Short TTL (60–120s, **not** the 2h room default), stream-only, per-request validation, revocation checked on **every** request |
| Signed URL outliving revocation | Information disclosure | Short TTL. There is no other mitigation — a minted signed URL cannot be recalled |
| Token enumeration / brute force | Spoofing | 256 bits of entropy; `UNIQUE` on the hash; IP-keyed rate limit on the redeem path; one identical error for every refusal |
| Token leaked via log or referrer | Information disclosure | Path segment not a query parameter; never logged; never stored in plaintext. **The repo is public** — no sample token in any fixture |
| Cross-work reference (a link naming another work's version) | Tampering / elevation | Composite FK `(version_id, work_id) → work_versions (id, work_id)`, per `224:382-391`'s documented reasoning |
| Client-asserted author / tier | Spoofing / elevation | Author from `user.id`; tier from the database every time (`access.ts:17-20`) |
| Direct PostgREST write to a new column | Tampering | `work_versions` has no table-level REVOKE, so a new column is member-writable. For `is_keeper` that is intended; **for anything else on that table it is not** — use a trigger guard (239's pattern), never a column REVOKE, which would be a no-op |
| Access log read by a non-sharer | Information disclosure | RLS on, **zero policies**, `REVOKE ALL` from all four roles, SELECT+INSERT back to `service_role` only, reads via a DEFINER function after `resolveWorkAccess` |
| Unbounded personal-data retention | Repudiation / compliance | DEFINER prune + cron + stated period in the table comment (218's three-part precedent) |
| Realtime channel eavesdropping | Information disclosure | `private: true` + `realtime.messages` policies gating on `is_work_owner`/`work_member_tier` through the topic parser (143/144). **Reuse the existing topic**; a new one fails closed |
| Evidence tampering via the stream | Repudiation | D-03 structurally: the stream's own table is deletable, the diary is not, and the diary has no UPDATE/DELETE policy and "none may be added" |
| A system task or stream action minting authorship | Elevation (money) | `lyric_blocks.author_user_id` is *"the fact that MOVES SPLITS"*. **No task, system event, or stream write may create a lyric block.** Named explicitly in the 43/44 re-derivation |
| XSS via a chat message or a take label | Tampering | React escapes by default. Do not introduce `dangerouslySetInnerHTML`; `react-markdown` is a dependency and must **not** be pointed at chat without an explicit allow-list decision |
| Path injection via a share token | Tampering | The token resolves to a stored `audio_path` from the database; it is never concatenated into a path. CodeQL `js/path-injection` is a merge blocker on `main` at high-or-higher |

---

## Assumptions Log

| # | Claim | Section | Risk if wrong |
|---|---|---|---|
| A1 | 60–120s is an appropriate share-playback TTL | Q2 | Too short breaks a slow connection mid-scrub; too long weakens revocation. **Owner/product call**, and it needs a scrub test on a real phone |
| A2 | 30 days is the right access-log retention | Q2 | D-17 obligation 1 requires a *stated* period and a lawful basis. 30 days matches migration 218; it is **not** a decision research can make |
| A3 | Platform geo headers (`x-vercel-ip-country`, `-region`) are available on this Vercel plan | Q2 | Zero usages exist in the repo, so this is unexercised. If absent, coarse location needs a provider (a new secret) or must be dropped. **Verify before planning the column** |
| A4 | The "lawful basis" for logging opens is legitimate interest in protecting unreleased material | Q2 | A compliance question, not a technical one. Multiple valid framings exist |
| A5 | `z.ZodIssueCode.custom` remains usable under zod 4.6.7 | C-3 | Inferred from `origin/main` carrying `writer-room-layout.ts:65-66` unchanged with CI green — strong, but not an API-doc check. New schemas should avoid the form regardless |
| A6 | Reusing the `:presence` topic for stream broadcasts will not degrade presence sync under message volume | Q1 | Untested at volume. The channel is already carrying five event types; a sixth is incremental, but a chatty room is new load. Observable in beta |
| A7 | Light mode can be delivered as a token block + `color-scheme` with no `dark:` variant work | Q4 | Rests on the verified zero-`dark:`-variant finding, which is solid. The **risk is visual**, not mechanical: the warm-test separations were measured on `#0e0d0b` and the light chip test has not run |
| A8 | Splits appears as a tab in Phase 42 | Q4 / scope | The r42 mockup shows it with a stub panel; `WriterRoomTabs.tsx:20-22` forbids placeholder tabs; CONTEXT puts it under Claude's Discretion and says it needs *"a rights read, not a design read."* **Unresolved.** D-24 rules on Song, not Splits |
| A9 | Phase 42 needs five to six migration files | C-5 | Depends on whether chat and tasks share a file and whether the share link and its log share one. The *table* count is verified; the *file* count is a packaging choice |
| A10 | 256 will still be free when Phase 42 merges | C-2 | The 50.5 contract slice's unnumbered migration also lands at 256+. The revalidation gate (`50.5C2a-PLAN.md:171-177`) is the mitigation, not the assumption |

---

## Open Questions

1. **Is `½ width` still in scope now that the client branch is gone?**
   - *Known:* the table, the route and the server read all exist and work; the client branch
     was deleted by slice 4 and a shipped test asserts its absence; the bench renders a `½
     width` button on every lyric block.
   - *Unclear:* whether the owner, told it is a rebuild inside a 737-line component plus a
     test reversal rather than "wiring a missing fetch", still wants it in 42.
   - *Recommendation:* **surface this before planning.** It is the single largest scope
     variable in the phase. If it stays, it is its own wave and the layout schema needs a
     seven-tab answer for `WRITER_ROOM_MODULE_KEYS`.

2. **Does Splits appear as a tab?** (A8)
   - *Recommendation:* **no tab in 42.** `WriterRoomTabs.tsx:20-22` is the shipped rule, the
     bench agrees by stubbing it, and CONTEXT says it needs a rights read. Six tabs with real
     content beats seven with one lie. This is a small owner confirmation.

3. **Which light accents?** d9's own light pair (`#ff5a36` / `#3b6cff`) or the dark pair
   carried onto a light ground?
   - *Recommendation:* take d9's light pair — it is what d9 ships and what the installed CSS
     proves — but **gate light mode on the chip test** either way.

4. **Does the stream paginate, and against what cursor?**
   - *Known:* `DIARY_PAGE_SIZE = 60`, `created_at DESC`, with an index on `(work_id,
     created_at DESC)`.
   - *Unclear:* a union of two tables cannot use a single-table offset. A keyset cursor on
     `(created_at, id)` across both is the standard answer.
   - *Recommendation:* ship 60-and-no-more in 42; design the row shape so a keyset cursor can
     be added without a migration (both tables already have `created_at` + a UUID `id`).

5. **The unread model** ("while you were away"), named as still-open in the re-scope.
   - *Recommendation:* out of 42. It is a per-viewer `last_seen_at` on a room — which is a
     *fifth* migration and a notification-boundary decision. The stream is a feed without it;
     it is a feed with memory once it has one.

6. **What is the retention period and lawful basis for the access log?** (A2, A4) — owner, not
   research.

7. **Does the owner want the Diary tab at all once the Room tab exists?** Not asked anywhere,
   and worth asking: D-01 says the stream announces and the tab indexes, but the Diary tab and
   the Room tab now read the same table through the same mapper with different filters. Two
   views of one fact is the model; two tabs for it may not be.

---

## Environment Availability

| Dependency | Required by | Available | Version | Fallback |
|---|---|---|---|---|
| Node.js | everything | ✓ | **v24.15.0** | — |
| npm | everything | ✓ | **11.12.1** | — |
| `node_modules` in this checkout | tests, typecheck | ✓ | — | — (an absent one invents phantom failures — the zod-4 "red main" lesson) |
| Supabase CLI | `db:push`, `db:types` | ✓ | **2.116.0** (via npx) | — (**owner-run only**; agents never push) |
| `@dnd-kit/core` / `sortable` / `utilities` | tab reordering | ✓ | ^6.3.1 / **^10.0.0** / ^3.2.2 | — |
| zod | every new schema | ⚠️ | **3.25.76 installed; `origin/main` is ^4.6.7** | Rebase onto `origin/main` |
| jest + ts-jest | all tests | ✓ | 30.5.1 / ^29.4.11 | — |
| jsdom | interaction tests | ✗ | — | **No fallback.** Static markup only; every interaction is manual-only |
| `@testing-library/*` | component interaction | ✗ | — | **No fallback.** `renderToStaticMarkup` |
| Instrument Sans / Instrument Serif | D-26 typography | ✗ | — | **`next/font/local`** in `app/layout.tsx`, matching Inter's self-hosted pattern. Vendored woff2 into `app/fonts/` plus a PROVENANCE entry. NOT `next/font/google` — see the corrected row above |
| Geo-IP source | D-17 coarse location | **unverified** | — | Platform `x-vercel-ip-*` headers (zero usages today) → a provider (new secret) → **drop the column**. `getClientIp()` exists for rate limiting either way |
| `CRON_SECRET` in Vercel | the retention route | ✓ (inferred) | — | Already required by five live cron routes |
| Vercel cron slots | the retention job | **unverified** | 8 entries used, one `* * * * *` | One combined retention route instead of two |
| Bench HTTP server | reading the designs | ✓ | `private/bench/r42/all.html`, `r3-d9/` with real `d9.css` + `core.css` installed | **Must be served over HTTP** — a `data:` URL has no base, so every relative image breaks and reads as a regression. `core.js` is still the 1382-byte gate stub, so the dark theme switcher does not run locally and r3-d9 renders d9's **light** default |

**Missing with no fallback:**
- **jsdom / `@testing-library`.** Every interactive behaviour in Phase 42 is manual-only. The
  plan must enumerate them rather than imply coverage.

**Missing with a fallback:**
- Geo-IP → platform headers, then a provider, then drop the column.
- The two fonts → **`next/font/local`**, self-hosted. Corrected 2026-12-05; the original `next/font/google` answer would have reintroduced the build failure commit `5698c8af` had just removed.
- zod 4 → rebase onto `origin/main`.

---

## Sources

### Primary (HIGH confidence) — source read in this session, cited by `file:line`

**Migrations:** 018 (collaborators), 026 (`is_favorite` precedent), 040 (column-privilege
lockdown), 053/073/076/077 (the profile-table history), 082 (the private-by-omission
doctrine), 125 (retention + batched prune), 135 (`work_versions`, `lyric_blocks`), 138 (read in
full, 600 lines), 143/144 (realtime topic parser + `realtime.messages` policies), 145, 146,
148, 151 (`song_passport_tasks`), 161, 162, 163, 165, 166, 167, 169 (`idea_share_links` +
`claim_idea_share_link`), 176 (`work_room_layouts`), 180 (`work_studio_notes`), 206
(`playbook_user_preferences`), 218 (`auth_diagnostic_events`), 224, 239, 242, 244–255 (names,
via `git ls-tree origin/main`).

**Application source:** `app/(artist)/vault/works/[workId]/page.tsx`,
`app/api/works/[workId]/{notes,notes/[eventId],layout,versions/upload-intent,versions/complete}/route.ts`,
`app/api/ideas/[ideaId]/share-links/route.ts`, `app/r/[projectId]/page.tsx`,
`app/api/cron/{cleanup-rate-limits,auth-diagnostics-retention}/route.ts`,
`components/catalogue/{WorkPage,WorkPage.test,WriterRoomTabs,WriterRoomTabs.test,DiaryFeed,LyricsPad,ComposerCard,GuidingLine,WriterRoomPresence}.tsx`,
`lib/catalogue/{diary,writer-room-layout,take-workflow,take-transport,audio,audio-mime,access,membership}.ts`,
`lib/security/rate-limit.ts`, `tailwind.config.ts`, `app/globals.css`, `app/layout.tsx`,
`jest.config.js`, `vercel.json`, `scripts/audit-gate.ts`, `package.json`.

**Designs (gitignored, read from disk):** `private/bench/r42/all.html`,
`private/bench/r3-d9/Funūn · Voice notes_files/{d9.css,core.css,core.js}`.

**Planning:** `.planning/ROADMAP.md` at `origin/main` (Phase 42 entry; H3 verbatim),
`.planning/STATE.md`, `.planning/REQUIREMENTS.md`,
`.planning/phases/50.5-buyer-song-unit/50.5C2a-PLAN.md`, and this phase's own four documents.

**Measurements** (all `grep -roE` over `app components lib` or `components/catalogue`,
excluding `node_modules`, `.next`, `.claude/worktrees`): 2,136 · 2,969 · 1,172 · 356 · 223 ·
60 · 33 · 229 tables · 134 commits.

### Secondary (MEDIUM confidence)

- `__tests__/migration-{125,138,169,176,224-*,239-*}.test.ts` — read for the text-lock pattern
  and the negative-assertion technique, not as proof of runtime behaviour.
- `.planning/deliberations/2026-12-05-d9-becomes-the-app-palette.md` and
  `2026-12-05-writers-room-43-44-rederivation.md` — the owner decisions are authoritative; the
  **numbers** were independently re-measured here (2,136 reproduces exactly; 220 ≈ 223).

### Tertiary (LOW confidence — flagged, not relied on)

- Vercel platform geo headers and cron-slot limits (A3, and the cron budget) — **not verified
  against the account**. Zero in-repo usages of `x-vercel-ip-*`.
- zod 4 API surface for `z.ZodIssueCode` (A5) — inferred from main's CI being green.
- GDPR/lawful-basis framing for IP-derived location (A4) — not a technical finding.

**No external search was performed.** Every question was answerable from the repository, the
installed bench CSS, and `origin/main`. The `research-plan` seam was therefore not invoked;
`.planning/config.json` has all six external providers set to `false`, so the only available
paths would have been built-in `WebSearch`/`WebFetch`, and none of the six questions is about
a third-party library's behaviour.

### Package Legitimacy Audit

**Not applicable — Phase 42 installs no external packages.** Every library it needs is
already a dependency: `@dnd-kit/{core,sortable,utilities}`, `zod`, `next/font/google`
(bundled with `next`), `node:crypto` (standard library). Verified against `package.json` on
this branch and on `origin/main`. If a geo-IP provider is later introduced (A3), it must be run
through the Package Legitimacy Gate at that point — it would be the phase's only new
dependency and the only install requiring a `checkpoint:human-verify`.

---

## Metadata

**Confidence breakdown:**

| Area | Level | Reason |
|---|---|---|
| Q1 — stream sources | **HIGH** | Migration 138 read in full; all seven diary-writing migrations enumerated; `diary.ts` and `DiaryFeed.tsx` read; the realtime topic constraint read from 143/144. The recommendation follows from stated doctrine, not preference |
| Q2 — share link + log | **HIGH** on mechanism and precedent (169, `app/r/`, 218, 125, the three-part cron pattern, the composite-FK precedent). **MEDIUM** on TTL, retention period and geo source — three owner/platform decisions (A1–A4) |
| Q3 — tab order | **HIGH** | Search space enumerated four ways; the `artist_profiles → user_profiles` rename and 040's surviving table-level REVOKE both verified, which is the precondition the recommendation depends on; 157/158 are exact precedents |
| Q4 — skin scoping | **HIGH** on the mechanism (the literal-hex finding is decisive and the 356-usage pitfall is measured). **MEDIUM** on light mode, which is mechanically clear and **visually undesigned** |
| Q5 — composer + upload | **HIGH** | Both routes and both audio modules read end to end; the 50MB cap and the no-owner-prefix path are quoted from source; the exact test and its three failure modes identified |
| Q6 — `is_keeper` + browser | **HIGH** | Table shape and all three ALTERs enumerated; 239's policy and guard read in full; `song_passport_tasks` ruled out on three quoted grounds; the `workingTakeFirst`/D-12 conflict is a direct contradiction in source |
| Corrections C-1…C-5 | **HIGH** | Each rests on quoted source plus a stated enumeration. C-1 and C-2 are the two that change the plan |
| Label-integrity findings | **HIGH** | Five claims walked through the skill's five steps, each traced to its write site |
| Validation architecture | **HIGH** on the framework and the no-jsdom constraint; **MEDIUM** on the per-decision mapping, which the planner will refine |

**Research date:** 2026-12-05
**Valid until:** **2026-12-19** — short on purpose. `origin/main` moved 134 commits ahead of
the working branch in roughly two weeks, the migration ceiling is contested by an in-flight
slice, and §C-2's number must be revalidated immediately before merge regardless of this
file's age.
