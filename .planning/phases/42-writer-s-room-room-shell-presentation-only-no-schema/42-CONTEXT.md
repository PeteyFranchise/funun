# Phase 42: Writer's Room — room shell - Context

**Gathered:** 2026-12-05
**Status:** Ready for planning

> **The roadmap's nine items are no longer the frame.** They were written as a diff
> against today's room. This phase was re-scoped during the discussion against the
> bench and d9, both owner-named. Where the roadmap entry and this file disagree,
> **this file and `42-RESCOPE-AGAINST-BENCH.md` win.**

<domain>
## Phase Boundary

**The Writer's Room becomes a feed with a tab index behind it, in d9's skin.**

The organising rule, owner's words:

> "The room acts as a feed, almost like a Slack feed where input, dialog, and task
> for the song will go as people collaborate, and the items live in their
> respective tabs as they get added."

Stated as a rule: **the stream is the feed, the tabs are the index.** Every object
enters the room once, is announced in the conversation, and lives permanently in
its tab.

**In scope:** the stream (Room), the tab index and its reordering, the first-visit
hero, dropping the in-progress composer card, the presence pill, the docked
transport in take mode, the take browser, take share links with H3 satisfied,
the ToDos tab, wiring the existing `/layout` write path, and light mode for this
room only.

**Out of scope:** the Song builder (Phase 44, designed and parked), bars and the
musical grid (Phase 43), and the app-wide palette port (Phase 42.1).

</domain>

<decisions>
## Implementation Decisions

### The model

- **D-01:** **The stream is the feed, the tabs are the index.** One announcement
  per object at creation; the object lives in its tab.
- **D-02:** **Anchored comments stay anchored.** Timed take comments and per-block
  lyric comments are *about* a position in an object and never post to the stream.
- **D-03:** **The stream is an announcement surface, not a system of record.**
  Evidence lives in the Diary and the authoritative tables. If the stream were the
  record, deleting a message would delete evidence.
- **D-04:** **Chat is back in scope.** It is not a fifth conversation surface; it
  *is* the stream the existing four announce into. This reverses the roadmap's
  exclusion.
- **D-05:** **Announce once, at creation.** A task or event changing state updates
  its row; it does not post again. This is what keeps the NUDGE-CADENCE RULE
  intact in the most visible place in the product.

### Getting things into the room

- **D-06:** **The composer is the add affordance**, present on every tab. Hiding it
  outside the stream recreates the dead end this model removes — caught in the
  mockup, where Takes became unusable.
- **D-07:** This **supersedes the Takes-tab add row** decided earlier in the same
  discussion. Dropping the composer card no longer orphans Add audio.
- **D-08:** First-visit tiles name their destination tab and **open in place**,
  lighting that tab. The floor does not move under a first-time visitor.

### Takes

- **D-09:** Compact rows that **expand into the full player**; the working take
  starts expanded. One player at a time, which `take-transport.ts`'s active-player
  registry already assumes.
- **D-10:** A star means **keeper** — "do not lose this" — independent of the
  working take, and shared across the room (a boolean on the row can express only
  one shared fact).
- **D-11:** Ships **Recent + Starred**, source chips (`hum` / `upload` /
  `recording`), search over labels, and day groups.
- **D-12:** The working take renders as a **separate block above the sorted list**,
  not as its first row, so the "Recent" label stays true for everything inside it.

### Share links

- **D-13:** **Anonymous playback.** Anyone with the link, no sign-in. Not
  `idea_share_links`' claim-to-join model, though its token shape is the precedent.
- **D-14:** **Stream only, never the file**, in this phase.
- **D-15:** **7 days default**, sharer picks 1 / 7 / 30.
- **D-16:** Live links listed in a **collapsed section inside the Takes tab**, not
  a fourth tab.
- **D-17:** **H3's audit trail is a full access log** — a row per open, with
  timestamp and coarse location. See the obligations this creates, below.

### Tasks

- **D-18:** **ToDos joins the index**, folding in the parked todo.
- **D-19:** Two sections: **For the room** and **Yours**.
- **D-20:** **A personal task never posts to the stream.** The feed is the room's,
  and "only you can see this" has to be literally true.
- **D-21:** The badge **counts everything**, room and personal. A badge that
  silently means a subset is the drift the label-integrity rule is about.

### Shell

- **D-22:** **Tab order follows the person**, not the device. Note this cannot live
  in `work_room_layouts`, which is keyed per work *and* per user — using it would
  silently convert this into per-room order.
- **D-23:** **Add-to-room belongs to the roster**, which already carries it and
  already says "room access and song ownership stay separate." Presence shows who
  is here; the roster changes membership.
- **D-24:** The **Song tab is present with a real panel** saying the builder
  arrives later. Not ghosted, not absent.
- **D-25:** **Light mode is in, for this room only.** d9 ships light as its
  default, so the values exist rather than needing deriving. Accepted consequence:
  a third visual state during the transition.

### The skin

- **D-26:** **d9 exactly, dark variant.** `--bg #0e0d0b`, `--sf #1a1815`,
  `--ink #ece6da`, `--mu #8a8273`, `--ac #ff9a3c`, `--ac2 #3cc8ff`, `--line`
  `color-mix(in srgb, var(--ink) 11%, transparent)`, `--r 22px` / `--sq 4px`,
  Instrument Serif + Instrument Sans at 15.5px/1.55.
- **D-27:** The two accents are **semantic**: `--ac` is the *doing* colour
  (playback, the mic), `--ac2` is the *people* colour (mentions, role badges, your
  own messages).
- **D-28:** The signature is a **22px radius with one 4px tail corner**, carried
  onto the composer so it reads as part of the conversation.
- **D-29:** **The thread card is ~521px wide.** d9 renders it in the hero's right
  column. Build it wider and the 32px avatars read too small — the defect in the
  first mockup.

### Corrections from the research pass, 2026-12-05

- **D-30:** **`½ width` stays in Phase 42 as a rebuild** (owner, 2026-12-05, after the correction
  above). Costs: rebuild in `LyricsPad`, reverse the absence assertion at `WorkPage.test.tsx:590-600`,
  and revive four unused exports in `writer-room-layout.ts`. Still no migration — 176 exists.
- **D-31:** **Splits ships as a tab with the sheet behind it** (owner, 2026-12-05). **GATE: a rights
  review before it ships, not after.** Every other tab in this phase is presentation over existing
  data; Splits is the one surface where a layout decision could misstate ownership.
- **D-32:** **Name the column `is_keeper`, not `is_favorite`.** `collaborators.is_favorite` is honest
  because that row belongs to one person (`user_id` NOT NULL). A `work_versions` row is shared, so
  `is_favorite` would assert a personal preference while carrying a shared fact (D-10).
- **D-33:** **The stream must filter `kind='comment'` explicitly.** D-02 says anchored comments never
  post to the stream, but migration 146 already emits `kind='comment'` from triggers on lyric-block
  comments. Without the filter the first lyric comment floods the room.

### Obligations created by D-17

Requirements of the choice, not arguments against it:

1. Coarse location derives from IP, and **IP is personal data** — needs a lawful
   basis and a retention period.
2. **Viewers are not users** and have agreed to nothing. The share page must say
   opens are recorded, before playback, not buried.
3. **A purge job ships with it.** Precedent: `supabase/migrations/125_rate_limit_retention.sql`.
4. The table holds personal data, so **grants and RLS are stricter** than the
   share-link table around it.
5. If a room member opens a share link, that open belongs in the share log and
   **must never surface as presence or activity about that member**.

### Claude's Discretion

- The tab strip and dock have no d9 equivalent and were built in its language —
  `--mu` inactive, `--ink` active, a 2px `--ac` underline borrowed from d9's
  carousel dots. Open to a better treatment.
- Splits is invented; the bench stubs it. It needs a rights read, not a design
  read.

### Folded Todos

- **`.planning/todos/pending/2026-09-24-writers-room-todos-tab.md`** — "a ToDos tab
  (member-added and system-generated next actions)". Parked since the bench
  session. The feed rule answers three of its four open questions: the Diary is the
  index and the stream is the announcement (so a notification is unread state, not
  a third surface); the room feed owns room events and only escalations reach the
  global bell; and the third-nudge-channel worry resolves because **ToDos is the
  source, the guiding line is a view of its top item, and the stream announces
  once** — preserving `GuidingLine`'s singular contract rather than violating it.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### This phase's own records (read first — they supersede the roadmap entry)
- `.planning/phases/42-writer-s-room-room-shell-presentation-only-no-schema/42-RESCOPE-AGAINST-BENCH.md` — the boundary, the direction, and what it supersedes
- `.planning/phases/42-writer-s-room-room-shell-presentation-only-no-schema/42-D9-CONVERSATION-PATTERN.md` — measured CSS, exact geometry and palette
- `.planning/deliberations/2026-12-05-d9-becomes-the-app-palette.md` — the palette decision and Phase 42.1
- `.planning/deliberations/2026-12-05-writers-room-43-44-rederivation.md` — what moves to 43 and 44
- `.planning/deliberations/2026-12-05-song-builder-design-for-44.md` — parked, not this phase

### Evidence gathered before the discussion
- `.planning/phases/42-writers-room-room-shell-READINESS.md` — **on branch `docs/phase-42-readiness`, commit `817e3d82`, NOT merged into main.** Written 2026-12-05 for this session.
- `.planning/reviews/CODEX-RESPONSE-260924-writers-room-design-wave-verification.md` — the risk register's source
- `.planning/deliberations/writers-room-canvas-vs-tabs.md` — CLOSED as of `817e3d82`; read stale for two months

### The roadmap
- `.planning/ROADMAP.md` — **cite against `origin/main`.** The local copy is modified and line numbers drift; four research agents gave four different numbers for the same sections.
- `ROADMAP.md` risk register **H3** — mandatory remedy for take share links

### Designs (gitignored, served locally)
- `private/bench/index.html` — the bench, the destination. `localhost:4322`
- `private/bench/r3-d9/` — d9, the conversation pattern and skin. `localhost:4324`
- `private/bench/r42/` — the synthesis, all tabs. `localhost:4325/all.html`
- Artifact `05f64186-fa90-4326-b78b-e56c501adcdf` — the synthesis, published

### Rules that constrain this phase
- `components/catalogue/GuidingLine.tsx` — the one-step contract and its type-level guard
- NUDGE-CADENCE RULE (sketch 006-A) — once per new contributor per song, never per edit
- SPLITS-DEFAULT RULE — name people, never propose percentages
- `components/catalogue/WriterRoomPresence.tsx` — "creative context only, no keystrokes or productivity tracking"
- `components/catalogue/WriterRoomTabs.tsx:21-23` — no placeholder tabs

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `lib/catalogue/take-transport.ts:107-121` — the active-player registry. D-09 depends on it.
- `supabase/migrations/169_ideas_inbox.sql:48-63,312` — `idea_share_links`: hashed token, 1 to 30 day expiry, `revoked_at`. The token shape to copy.
- `app/r/[projectId]/page.tsx:81-93` — server-minted short-lived signed playback URLs, never a storage path. The anonymous-playback precedent.
- `supabase/migrations/176_writer_room_personal_layouts.sql` — `work_room_layouts`, per-viewer presentation. **Already exists.**
- `app/api/works/[workId]/layout/route.ts` — a `PUT` to that table. The table and route exist and
  need no migration, **but `½ width` is a REBUILD, not a wiring job.** `LyricsPad.tsx:49-57` records
  that slice 4 *"removed it for good"*; `WorkPage.test.tsx:590-600` **asserts its absence**; and four
  of six exports in `writer-room-layout.ts` have no production callers. Corrected 2026-12-05 by the
  research pass — the earlier claim came from confirming the route existed and inferring the rest.
- `supabase/migrations/125_rate_limit_retention.sql` — the purge-job precedent D-17 needs.
- `components/catalogue/StudioNotes.tsx:346` — a tab carrying its own entry point; the pattern the composer generalises.
- `@dnd-kit/sortable` ^10.0.0 — already a dependency, for tab reordering.

### Established Patterns
- Every responsive split is a **Tailwind breakpoint class**. There is no `matchMedia` or `useMediaQuery` anywhere, and no sheet/drawer library.
- On narrow viewports the tabs are **a door, not a strip** (`WriterRoomTabs.tsx:25-41`). Reordering has no direct manipulation there and needs the keyboard path.
- `brandfuchsia` currently means **span marking and record-over** (`TimedTrackPlayer.tsx:839,917,1040,1048`). Relevant if anyone maps d9's accents onto the old palette instead of adopting d9's.

### Integration Points
- `components/catalogue/WorkPage.tsx:1515-1577` — `writerRoomTabItems`, where the index is assembled.
- `components/catalogue/WorkPage.tsx:881` — `triggerAddAudio`, with only two call sites (`:1649`, `:1656`), both composer-card variants. **Verified. Dropping the card without D-06 removes the only Add-audio entry point.**
- `components/catalogue/WorkPage.test.tsx:367` — enforces composer-first ordering; changes with D-07.

### Migrations
`is_keeper` on `work_versions` · take share-link table · share-link **access log** (personal data) ·
**tab order** as a JSONB column on `user_profiles` · a **chat** table (D-04) · a **ToDos** table (D-18).
**Five or six files, not four** — the chat and ToDos tables were missing from the earlier ledger.
`½ width` needs none; 176 and its route exist, though the client is a rebuild.
**256 is free** — main already carries 254 and 255, so the earlier "C2a holds 256" was stale.

</code_context>

<specifics>
## Specific Ideas

- The cast is d9's: Maya Reyes, Jonah Vale, Rae Kim (`A&R`), Marcus Dune, song "Paper".
- Composer copy: **"Hum it, type it, drop a take."**
- System events are centred pills with `font-variant-numeric: tabular-nums` — that pill carries split percentages, so the digits line up.
- Takes empty state: **"Nothing to listen back to yet."**
- Rae Kim's `A&R` badge is a **non-member inside a writing room**. That is the account model, not the layout, and it is unresolved.

</specifics>

<deferred>
## Deferred Ideas

- **The Song builder** — designed in full during this discussion and parked for Phase 44. `.planning/deliberations/2026-12-05-song-builder-design-for-44.md`
- **The app-wide palette port** — Phase 42.1, with two blockers: the money colour collides with d9's accent (`#F59E0B` vs `#ff9a3c`, 24 files), and d9 has zero gradients against the app's 220, which changes Gate 0.1's character.
- **Download on a shared take link**, and `navigator.share({files})` — deferred with D-14. Note `ShareButton.tsx:15`: `share()` must be the first statement, no await before it.
- **Watermarked previews for shared takes** — `lib/watermark/stream-preview.ts` is keyed to `trackId` and the Selects bucket, so applying it to `work_versions` is net-new.
- **Where song-level tempo, metre and key live** — open for Phase 43.
- **Splits as a rights surface** — the tab is designed; the sheet itself needs a rights read.
- **Non-members in a writing room** — the `A&R` badge. Account model.

</deferred>

---

*Phase: 42-writer-s-room-room-shell*
*Context gathered: 2026-12-05*

---

## D-34 — both tabs ship, and what each one is FOR (owner, 2026-12-06)

**Answers the first of the three questions the handoff left open.** Research
raised Room-vs-Diary redundancy; no decision had dispositioned it.

> *"Yes we need both tabs. Room tab also has random messages back and forth
> between writers (similar to a slack thread) whereas the diary is intended to
> record important changes or updates"*

**The rule: the Room is conversation, the Diary is the record of consequence.**

That is a product distinction, not a data one, and it is sharper than what the
code currently encodes. The two tabs are not two views of one table:

| tab | sources | what it is |
|---|---|---|
| **Room** | diary (minus `kind='comment'`) + `work_room_messages` + `work_room_tasks` | the live thread — chatter, announcements, tasks as they happen |
| **Diary** | `work_diary_events` only, comments included | the song's history — what changed and why |

Shipping both is now a decision, not a default.

### The tension this creates — OPEN, do not silently resolve it

D-02/D-33 exclude `kind='comment'` diary rows from the Room and leave them in
the Diary. **Under D-34 that is backwards**: a lyric comment is chatter, which
is the Room's job, and it is not an "important change or update", which is the
Diary's.

It does not flip, because the reason for the exclusion is unchanged and real:
migration 146 (`146:240-290`) emits a diary event on every lyric-comment open,
resolve and reopen, and `describeDiaryEvent()` renders all three. Routing them
into the Room floods it on the first commented song.

So comments are noisy in **both** places and the honest statement is that
neither tab is currently their right home. Resolving it means either a
digest/collapse treatment in the Room or narrowing what 146 emits — both out of
scope for this phase. Carried, not closed.

## D-35 — 30-day retention CONFIRMED, by the owner (2026-12-06)

**Answers the second open question.** `261:131` shipped the period marked
*"30 days (proposed default, owner to confirm)"* and the confirmation sat in an
ordinary task, where an agent would have ticked it.

> *"30 days is fine, and yes I'll sign off"*

**Both halves are the decision.** The period is 30 days, unchanged. And the
sign-off is the OWNER'S, recorded here with a date and their own words —
Splits (D-31) and light mode both got owner checkpoints for smaller calls than
a retention period on personal data in a public repository.

`prune_work_version_share_link_opens()` (`261:139-158`) already deletes at
`opened_at < now() - interval '30 days'`, so nothing in the SQL changes. What
changes is that the number is now ruled rather than proposed.

**Binding on 42-14 Task 3** (`app/api/cron/share-link-retention/route.ts`): the
combined retention cron inherits 30 days from the migration and must not
introduce a second, independently-editable copy of the period. One authority,
and it is the prune function.

**Also update `261`'s own text** when a migration in this phase next touches it
— the file still says "owner to confirm", which is now a stale claim of exactly
the kind the label-integrity rule exists to catch. Do NOT edit 261 in place: it
is applied. Repair it forward, the way 256 repaired 239.

## D-36 — geo collection is NO-GO; D-37 — 30 days runs from `opened_at`

**Codex ruling, 2026-12-06.** Full pair in
`.planning/reviews/CODEX-{PROMPT,RESPONSE}-261206-access-log-retention-and-lawful-basis.md`.

**The recommendation that went in was OVERTURNED.** The prompt argued for
legitimate interest with coarse geo retained; Codex ruled geo must not be
collected at all yet. It overturned it on the missing-reader point the prompt
had itself flagged UNVERIFIED — which is the argument for flagging those rather
than quietly leaving them out.

### D-36 — do not collect country or region

`geo_country` and `geo_region` are **NO-GO** until all four exist: a defined
reader, a documented purpose, a completed legitimate-interests assessment, and a
privacy notice. The reasoning, which is stronger than "be cautious":

- **Two different purposes were in play and nobody noticed.** `261:173-174`
  states the basis as *"legitimate interest in protecting unreleased material"*;
  the product justification discussed with the owner was *showing artists where a
  song was opened*. Those are not the same purpose, and a lawful basis is tied to
  a purpose. Verified against the live comment text.
- **No reader exists**, so geo advances no interest today. That fails the
  necessity limb — a future idea is not a present necessity.
- *"It might be NULL anyway"* (the unverified Vercel headers) **is not a lawful
  basis.** Data being absent sometimes does not license collecting it when
  present.

**Consent was also rejected**, and not as second-best: gating playback on a geo
prompt makes the consent unfree, and it adds withdrawal and record-keeping duties.

### D-37 — retention is 30 days after `opened_at`, and that is a MAXIMUM

Revocation and expiry are **access-control states, not log-erasure events**. Four
separate concepts, which the planning had been blurring into one:

| concept | meaning |
|---|---|
| link lifetime | when playback is allowed |
| open-event retention | at most 30 days after `opened_at` |
| parent deletion | may erase children early through the FK cascade |
| account/work deletion | may justify early erasure |

The hazard Codex names: `ON DELETE CASCADE` fires only on **physical** deletion
of the parent row, never when `revoked_at` or `expires_at` is merely set. So a
future parent-link cleanup that hard-deletes expired links would silently turn a
30-day audit window into "history vanishes the moment the link expires."

**One EXECUTABLE authority** for the period: `prune_work_version_share_link_opens()`.
The cron must call it without supplying or reimplementing a cutoff. The period
must still be *stated* in the retention schedule, the privacy notice and the LIA —
those are disclosures, not competing authorities. **This supersedes nothing in
D-35; it sharpens it.** 30 days stands, owner-signed.

### Two corrections to our own wording, both earned

1. **"Structurally incapable of member attribution" is too strong** and must be
   narrowed wherever it appears (D-17 obligation 5, `42-15-PLAN.md:88-91`, and the
   42-08 summary). The schema stores no *direct* identity — but `share_link_id` +
   an exact `opened_at`, combined with the sender's own knowledge of who received
   a one-to-one link, can still imply the recipient. The honest claim is: **stores
   no direct member identity, and must never be joined to member identity for
   presence or productivity monitoring.** This applies to the base row, not just
   the geo columns.
2. **"Append-only" means direct application access is insert-only.** The table is
   not immutable. This matches what the 42-08 gate record already said.

### The live table comment is now wrong in three ways

`261:173-177` still asserts retention is "proposed, owner to confirm" (stale after
D-35), legitimate interest as the basis (never established, now refused by D-36),
and that rows are "prunable only through" the prune function (too absolute —
owner can mutate, and parent deletion cascades). **Do not edit 261; it is applied.**
Repair forward, bundled with the geo removal.

### Not "migration 262"

Codex flags, and the 256 collision proved, that **262 is not reserved**. Call it
*the next free forward migration* and rerun the full claimant scan immediately
before creating it.
