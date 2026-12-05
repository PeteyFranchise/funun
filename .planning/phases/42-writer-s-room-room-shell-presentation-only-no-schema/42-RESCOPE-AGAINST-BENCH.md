# Phase 42 — re-scope against the bench

**Written 2026-12-05, during `/gsd-discuss-phase 42`, which was PAUSED before
`write_context` to produce this.**

**Owner decision, 2026-12-05:** `private/bench/index.html` is the **destination**
for the Writer's Room, not a 2026-09-24 prototype to harvest ideas from. The
roadmap's nine items for Phase 42 were written as a *diff against today's room*,
so they are the wrong frame. This document re-derives the boundary from the bench.

**Method note.** Everything below is read from the bench source or seen rendered at
`http://127.0.0.1:4322`. An earlier description of the bench in this session was
derived from grepping element IDs and was wrong in substance — it under-described a
seven-tab strip with a Song builder as a three-tab room shell. Grep is not a
substitute for looking at a design.

---

## What the bench actually contains

### The tab strip — seven, not three

`index.html:1142-1144`. The router is at `:1859-1885`.

| tab | bench state | ships today | where it belongs |
|---|---|---|---|
| **Notes** | real, and the default tab | yes — `StudioNotes` | shipped |
| **Chat** | real — `chatHtml()`, `wireChat()` | no | **not Phase 42.** The roadmap flags room chat as *"a fifth conversation surface"* needing a decision against Notes **before** building |
| **Lyrics** | real, **plus a `½ width` control per block** (`:1958`) | partly — `LyricsPad` ships, half-width does not | see "the orphaned route" below |
| **Song** | real — the song builder, arrangement grid, Audition, "Render as a take" | no | **Phase 44**, and bars are **Phase 43** |
| **Takes** | real — browser, filters, share panel | partly — a stack of players | **Phase 42** items 6, 7, 8 |
| **Diary** | real — `diaryHtml()` | yes — `DiaryFeed` | shipped |
| **Splits** | **STUB.** Falls through to *"Nothing sketched for 'Splits' yet."* (`:1877`) | no | **not designed anywhere** |

Two consequences:

1. **Item 5 was framed against the wrong strip.** "Rearrangeable tabs, three items,
   no visible handle" assumed Takes/Diary/Notes. Reordering seven tabs is worth
   building; reordering three was marginal, which is why the recommendation in this
   session was to cut it. That recommendation is withdrawn.

2. **`WriterRoomTabs.tsx:21-23` excludes Splits, Chat, Song and Todos on
   label-integrity grounds** — no tab that is a placeholder. That was right for what
   shipped, and the bench *agrees about Splits*, which it leaves a stub. The rule
   holds; what changes is which tabs now have content to justify them.

### Non-tab surfaces

| surface | bench | roadmap item |
|---|---|---|
| First-visit hero, tiles naming their destination tab, opening in place | `heroHtml()`, `HERO_ACTIONS` | item 1 |
| Four-verb composer dropped once the song starts | `composerHtml()` comment states the owner decision | item 2 |
| Origin line | `originHtml()` | item 3 — **already ships** |
| Presence as a morphing pill, with the Add cell inside the grid | the `morph` element, `addBtn`/`addCell` | item 4 |
| Docked transport, take mode and song mode, with a bar readout | `dockHtml()`, `dockIsSong()` | item 6 — and the bar readout is **Phase 43** |
| Take browser, current-take bar + disclosure panel | `takeBrowserHtml()` | item 7 |
| Share panel, scope / expiry / download / timestamped link | `sharePanelHtml()` | item 8 |
| Room-state toggle, first visit vs in progress | `applyRoomState()` | the bench's own demo control, not a product surface |
| Ground colour, gradient, avatar toggles across the top | the top row | **Gate 0** and the presence test, wired as live switches |

---

## The orphaned route is answered by this decision

`lib/catalogue/writer-room-layout.ts` has real callers —
`parseWriterRoomLayout` at `app/(artist)/vault/works/[workId]/page.tsx:24`, and a
type import at `components/catalogue/WorkPage.tsx:68`. The server reads a saved
layout. **The route is what nothing reaches:** nothing fetches
`app/api/works/[workId]/layout/route.ts`, so a layout can be read and never written.

The canvas-vs-tabs deliberation held this open on one owner question: *does
per-lyric-block half-width placement need to survive independently of modules?*

**The bench answers it.** `index.html:1958` renders a `½ width` button on every
lyric block. Naming the bench as the destination means the write path comes back.

> **CORRECTED 2026-12-05 by the research pass.** This section said the client call
> was merely missing. It was **deliberately removed** — `LyricsPad.tsx:49-57` records
> slice 4 *"removed it for good"* and `WorkPage.test.tsx:590-600` asserts its
> absence. So `½ width` is a **rebuild plus a test reversal**, not wiring. The owner
> kept it in Phase 42 knowing that. The table and route still need no migration.

---

## Proposed boundary

> **SUPERSEDED IN PART by "DIRECTION" at the end of this file (2026-12-05).** The
> boundary below was derived from the bench alone, before d9 was named. Two items
> changed: **Chat comes back in** (the stream *is* the chat, so the "fifth surface"
> objection no longer applies), and **the Takes-tab add row is dropped** (the
> composer is the add affordance). Everything else below still stands. Read both.

**Phase 42 — the shell.** The frame everything else hangs in, plus the Takes
surface, which is the only content tab the phase changes.

1. The seven-tab strip, with **only tabs that have real content wired** and the rest
   deliberately absent — the shipped label-integrity rule, unchanged. On that rule
   today: Notes, Lyrics, Takes, Diary wire up; Chat and Song wait; Splits is a stub
   even in the bench.
2. Tab reordering, now over a strip worth reordering, with the keyboard path.
3. First-visit hero (item 1) and dropping the in-progress composer (item 2),
   **including the Takes-tab add row that item 2 requires** — verified in this
   session: `triggerAddAudio` at `WorkPage.tsx:881` has only two call sites, `:1649`
   and `:1656`, both composer-card variants.
4. Presence pill (item 4).
5. Docked transport (item 6), **take mode only** — the bar readout is Phase 43.
6. Take browser (item 7) and share links (item 8), with **H3 answered**.
7. **Rebuild** `½ width` and re-wire the `/layout` write path. Not the wiring job this
   document first claimed — see the correction above.

**Explicitly out, and why:**

- **Chat** — the roadmap requires a decision about chat versus Notes before it is
  built. Not a layout question.
- **Song builder** — Phase 44. Its bar readout depends on Phase 43.
- **Splits tab** — nothing is designed. A tab with no content is the defect
  `WriterRoomTabs.tsx:21-23` was written to prevent.
- **Light mode** (item 9) — unchanged by this re-scope and still undiscussed.

---

## What this does to "presentation only, no schema"

The phase title no longer holds, and did not before this re-scope either:

| | migrations |
|---|---|
| roadmap claims | one — `is_favorite` on `work_versions` |
| actually needed | `is_favorite`; a **take share-link table** (H3); and tab order needs somewhere to live |

Tab order over seven tabs is worth more than `localStorage` per device, but that is
a decision, not a given. Numbers get claimed at planning time; **C2a holds 256**.

---

## Still open for the owner

1. **H3's audit trail** — the one remedy clause nobody has decided. Everything else
   in H3 is satisfied by decisions already taken this session.
2. **Does tab order follow the person or the device** — schema or `localStorage`.
3. **Light mode** (item 9) — in, out, or its own slice.
4. **Does this re-scope change 43 and 44 too** — the bench covers all three, and
   only 42 has been re-derived here.

---

# DIRECTION, decided 2026-12-05

**The Writer's Room is one conversation with a tab index behind it, wearing d9's
skin exactly, including its colours.** Owner decision, taken against a working
mockup at `private/bench/r42/` (`http://localhost:4325`).

## The organising rule

> **The stream is the feed, the tabs are the index.** Every object enters the room
> once, is announced in the conversation, and lives permanently in its tab.

- A hum is a voice note in the stream **and** a row in Takes.
- A split change is a system pill in the stream **and** the Splits tab.
- Chat is the only thing that lives in the stream alone, because it has no artifact.
- **Anchored comments stay anchored.** Timed take comments and per-block lyric
  comments are *about* a position in an object and do not flood the stream.

### What this settles that was open

- **The roadmap's "fifth conversation surface" objection dissolves.** Chat is not a
  fifth surface; it is the stream that the existing four announce themselves into.
  Chat therefore comes **back into** Phase 42, reversing this document's earlier
  exclusion of it.
- **The add-audio gate resolves differently and better.** The composer *is* the add
  affordance and is always present, so dropping the four-verb card never leaves
  audio homeless. **The Takes-tab add row decided earlier in this session is now
  redundant** — superseded, not forgotten.

## Skin: d9 exactly

Dark variant, the values the owner screenshotted:

```
--bg #0e0d0b   --sf #1a1815   --ink #ece6da   --mu #8a8273
--ac #ff9a3c   --ac2 #3cc8ff
--line color-mix(in srgb, var(--ink) 11%, transparent)
--r 22px       --sq 4px
Instrument Serif (display) · Instrument Sans 15.5px/1.55 (body)
```

Accent meanings carry over from d9 and are semantic, not decorative:
**`--ac` orange is the doing colour** (played waveform, the mic);
**`--ac2` blue is the people colour** (mentions, role badges, your own bubble).

Measured specifics are in `42-D9-CONVERSATION-PATTERN.md`. The one that is easy to
get wrong: **the thread card is ~521px wide**, because d9 renders it in the hero's
right column — `.n9-hgrid` at `1.05fr/0.95fr`, 56px gap, inside a 1200px container.
Build it wider and the 32px avatars read too small. That was the defect in the
first mockup.

## Consequences that must not be discovered later

1. **This reopens Gate 0.** The owner closed it on 2026-10-05 by picking `#121214`
   after viewing three grounds twelve-up. d9 is a *warm* near-black with a warm
   off-white ink, two accents, and a different type family. The roadmap prices the
   re-skin: **1,753 token usages** re-skin from two files, plus **38 lavender
   `rgba()` literals** needing hand-fixes across **15 named files**.
2. **Fuchsia already means something.** In the shipped player `brandfuchsia` marks
   spans and record-over (`TimedTrackPlayer.tsx:839,917,1040,1048`). Any mapping
   that reuses it for playback would blur a distinction the player already draws.
   d9's own `--ac`/`--ac2` split avoids this, which is one more argument for taking
   d9's palette whole rather than translating it into Funūn's.
3. **The tab strip and the dock do not exist in d9.** Both were built in its
   language for the mockup — `--mu` inactive, `--ink` active, 2px `--ac` underline
   borrowed from d9's carousel dots. They are a proposal, not a reproduction.
4. **"Presentation only, no schema" is dead.** Already true before this: it needs
   `is_favorite`, a share-link table for H3, and somewhere for tab order to live.

## STILL OPEN — the one question this direction does not answer

**Is d9's palette the APP's palette, or only the Writer's Room's?**

- App-wide is the expensive answer and re-skins screens far outside this phase.
- Room-only is cheaper but puts two visual worlds in one product, which is
  precisely what Gate 0 refused when it rejected splitting the ground per screen.

Nothing below this line should be planned until that is answered, because it
decides whether Phase 42 is a room phase or a room-plus-reskin phase.

## Also still open, carried forward

- **H3's audit trail** — the one remedy clause nobody has decided.
- **Tab order** — follows the person (schema) or the device (`localStorage`).
- **Light mode** (item 9) — d9 is light by *default*; the dark the owner chose is
  its variant. That makes item 9 cheaper than it looked, and still undiscussed.
- **Rae Kim's `A&R` badge** — a non-member inside a writing room is the account
  model, not the layout.
- **Does this direction change 43 and 44 too?** Only 42 has been re-derived.

---

## DIRECTION CONFIRMED, and sharpened — 2026-12-05

Owner, confirming the above and adding the third kind:

> "The room acts as a feed, almost like a Slack feed where input, dialog, and task
> for the song will go as people collaborate, and the items live in their
> respective tabs as they get added."

**Three kinds flow through the stream**, and the index rule covers all three:

| kind | in the stream | lives in |
|---|---|---|
| **input** | a voice note, a take, a lyric block | Takes, Lyrics |
| **dialog** | a message, an @mention, a reply | the stream itself |
| **task** | an obligation, member-added or system-raised | **ToDos** |

`ToDos` therefore joins the index. It is the tab
`.planning/todos/pending/2026-09-24-writers-room-todos-tab.md` has been holding
since the bench session, and **that todo is folded into this phase.**

### What the feed rule resolves from that todo

The todo left four questions open. Three of them the feed answers:

1. **"Is this the Diary?"** — Yes and no, and the rule makes it precise. The
   **Diary is the index of what happened**; the **stream is where it is announced**.
   A notification is not a third thing, it is *unread state on the stream*. One
   surface, two views, no duplication.
2. **"In-room feed versus the global bell — which owns it?"** — The room stream owns
   room events. Only escalations leave the room for the bell: you were @mentioned,
   someone signed, someone was added. Everything else stays in the feed, which is
   what stops the bell drowning.
3. **"Do not build a third nudge channel."** — The rule gives each surface one job.
   **The ToDos tab is the source**, the **guiding line is a view of its top item**,
   and the **stream announces it once**. One fact, three presentations, and the
   guiding line's singular contract (`GuidingLine.tsx`, with its type-level guard
   against a stack) is preserved rather than violated.

### The constraint a feed makes easy to break

**The NUDGE-CADENCE RULE fires the splits nudge once per new contributor per song,
never per edit.** A feed that re-announces a task whenever its underlying condition
is re-evaluated would re-nag exactly what that rule silenced, and it would do it in
the most visible place in the product. **Announcement happens once, at creation.**
A task changing state updates its row in ToDos; it does not post again.

Two more carried constraints: **system items name people, never numbers**
(SPLITS-DEFAULT — "put Marcus on the split sheet", never a percentage), and
**presence stays creative context only** — a feed that reported how often someone
edited would break the promise `WriterRoomPresence` makes in its own copy.

### Still open on tasks

- **Per-room or per-person?** "Re-track the bridge" is the room's; "listen to v12"
  is mine. Mixing them without a distinction makes the list everyone's and no one's.
- **Who can complete a system item?** Completion should follow the permission that
  governs the underlying action, not the tab.
- **Does a ToDo survive graduation** into a release, or is it room-scoped?
- **Unread model** — the stream needs one for "while you were away", and that is
  what makes it a feed rather than a log.

---

## Three more decisions — 2026-12-05

### Tasks are room-scoped AND personal, visibly separate

One ToDos tab, two sections: **For the room** ("re-track the bridge", and every
system-raised item) and **Yours** ("listen to v12"). This is the shape the parked
todo argued for — mixing them without a distinction makes the list *everyone's and
no one's*.

Carries: an owner on every task, a section split in the tab, and a decision about
whether a personal task appears in the stream at all. **Recommendation, not yet
ruled on:** a personal task should *not* post to the feed. The feed is the room's;
a private reminder announced to four people is not private.

### Tab order follows the person

A preference on the user, so the order is the same on laptop and phone. One more
small migration on top of `is_favorite` and the share-link table.

**Mobile caveat:** on a narrow viewport there is a *door*, not a strip
(`WriterRoomTabs.tsx:25-41`). Order therefore applies to the list inside the door,
not to a visible row — which is fine, but it means "reorder" has no direct
manipulation on mobile and needs the keyboard/explicit path there.

### H3 audit trail: a full access log

**Owner's choice**, taken over a narrower usage-count option. A row per open, with
timestamp and coarse location.

This satisfies H3's "keep an audit trail" in its strongest reading and gives real
forensics if an unreleased take leaks. It also creates four obligations that the
usage-count option did not, and they are requirements of the choice, not arguments
against it:

1. **Coarse location is derived from IP, and IP is personal data.** The log needs a
   stated lawful basis and a retention period, not an unbounded table.
2. **The people being logged are not users.** Anonymous playback means viewers have
   no account and have agreed to nothing. **The share page must say that opens are
   recorded** — a one-line notice, before playback, not buried.
3. **A purge job is part of the build, not a follow-up.** Precedent exists:
   `supabase/migrations/125_rate_limit_retention.sql`. An audit table with no
   expiry becomes the liability it was meant to prevent.
4. **The table holds personal data, so its grants and RLS are stricter** than the
   share-link table around it. Nobody but the sharer and staff should read it, and
   the artist should see their own song's log.

**Not in conflict with the presence promise.** `WriterRoomPresence` promises
"creative context only, no keystrokes or productivity tracking" — that is about
*room members*, and this logs *external link opens*. The line to hold: if a room
member opens a share link, that open belongs in the share log, never surfaced as
presence or activity about that member.
