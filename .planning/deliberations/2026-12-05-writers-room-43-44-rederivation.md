# Phases 43 and 44, re-derived against the bench and the feed rule

**Owner decision, 2026-12-05:** re-derive 43 and 44 now, in the same pass as 42,
so the three boundaries are drawn once against one picture.

**The finding up front: 43 and 44 are in much better shape than 42 was.** Phase
42's entry was a naive diff against today's room, which is why it collapsed under
examination. Phase 44 has already been through a Codex review that caught a
money bug and replaced its central decision; Phase 43 is tightly specified and
carries its own "tempo detection is OUT" boundary. **Their content survives. What
moves is their surface.**

---

## What the feed-and-index model changes

### Phase 43 — the musical grid

| roadmap says | re-derived |
|---|---|
| "A musical counter **docked above the waveform**" | The dock is now **room-level**, not per-waveform. The bench already proves this: `dockHtml()` has `dockIsSong()` and two modes, with a bar readout in both. So 43's counter is **a mode of the room dock**, not a new element. One dock, two readouts. |
| "Bar lines on the waveform", "grid snapping and bar-range selection" | Belong to the take player, which now lives inside the **Takes** tab. Unchanged in substance. |
| "Notes pinned to bars, not just timestamps" | Under the feed rule these are **anchored comments** — they are *about* a position in a take, so they stay anchored and do **not** post to the stream. No conflict; the rule already covers them. |
| "Song-level tempo, metre and key, inherited by every take" | **Open.** These are song facts, not take facts, and the index has no obvious home for them. Candidates: the **Song** tab, the room header, or a song-settings surface. Needs deciding before 43 is planned. |

Everything else in 43 stands, including the boundary that matters most:
**tempo detection is OUT.** `bpm` is `delivery_safe` in the song passport and
buyers filter on `bpmMin`/`bpmMax` (`lib/deals/catalog.ts`), so a wrong
auto-detected value hides a song from the right search. Detection may *suggest*; a
human confirms.

### Phase 44 — Song Builder

| roadmap says | re-derived |
|---|---|
| The Song builder as a feature | It is **the `Song` tab** in the index. The bench already builds it there. |
| "Render as a take" | **The feed rule now says what happens next:** rendering **announces in the stream and lands in Takes**, exactly like a hum or an upload. An assembly is an input like any other. |
| `work_sections` as the canonical table | Unchanged, and still the correction that matters. Lyric content hangs off sections; **arrangement facts live on the section, authorship stays on the lyric.** |

**The money-bug correction stands in full and the feed must not resurrect it.**
`lyric_blocks.author_user_id` is *"the fact that MOVES SPLITS"*
(`migrations/135`), set from the authenticated caller on every insert. So:
**a task, a system event, or an arrangement section must never create a lyric
block.** The ToDos tab and the stream make it newly easy to add "something to the
song" from a surface that has no business minting authorship.

---

## One new rule the feed makes necessary

**The stream is an announcement surface, not a system of record.**

Phase 44 requires that reordering becomes a provenance fact — record the
authenticated actor and an immutable arrangement revision, because `migrations/138`'s
reorder RPC permits a null actor only while position is presentation. If
arrangement changes also *announce* in the stream, it becomes tempting to treat the
stream as the record of what happened.

It must not be. Evidence lives in the Diary and the authoritative tables; the
stream announces and can be scrolled past, collapsed, or someday pruned. **If the
stream were the record, deleting a message would delete evidence.** The Diary is
the index of what happened precisely so the feed does not have to be durable.

---

## A correction that reduces the build, found while re-deriving

Phase 44 warns against reusing `reconcileWriterRoomLayout()` as the arrangement
reconciler, citing `migrations/176_writer_room_personal_layouts.sql`. Reading 176
settles two things that were open:

1. **`work_room_layouts` already exists** — `(work_id, user_id)` primary key, a
   JSONB `layout`, RLS scoped to the viewer, and a header stating it *"stores
   presentation only. It never changes lyric positions, version numbering, Diary
   chronology, membership, or split ownership."*
2. **The "orphaned" layout route is not dead code and not a new build.**
   `app/api/works/[workId]/layout/route.ts` is a `PUT` to that table; the server
   already reads it via `parseWriterRoomLayout`
   (`app/(artist)/vault/works/[workId]/page.tsx:24`). **CORRECTED 2026-12-05:** the
   client call was not merely missing, it was **deliberately removed** — slice 4
   *"removed it for good"* (`LyricsPad.tsx:49-57`) and `WorkPage.test.tsx:590-600`
   asserts its absence. So `½ width` needs **no migration** but is a **rebuild**,
   not the wiring job this document first claimed.

It also sharpens 44's warning rather than softening it: `work_room_layouts` is
**private, per-viewer presentation**; an arrangement is **shared, authoritative
state**. Two different families, and the tab index makes the distinction visible —
presentation state follows the viewer, arrangement state belongs to the song.

**Tab order is the one thing 176 cannot hold.** The owner chose order that *follows
the person* across every room; 176 is keyed per work *and* per user. So tab order
still needs a user-level home. Choosing 176 instead would silently convert the
decision into per-room order, which was a rejected option.

---

## Migrations, corrected

| phase | needs |
|---|---|
| **42** | `is_keeper` on `work_versions` · take share-link table · share-link **access log** (personal data) · **tab order** as JSONB on `user_profiles` · a **chat** table · a **ToDos** table |
| **42** | **not** `½ width` — 176 and the route exist, though the client is a rebuild |
| **43** | song-level `bpm`/`num`/`den`/`key`/`offset`, plus an override shape on versions |
| **44** | `work_sections`, `work_assemblies`, `work_assembly_sections`, `work_assembly_layers`, `work_version_credit_sources`; `'assembly'` added in **five** exhaustive places |

**256 is free.** `origin/main` already carries 254 and 255, so the earlier "C2a holds 256" was
stale. Claim numbers at planning time, and note 50.5 has an unnumbered contract migration contesting
the same slot.

---

## Open before 43 or 44 is discussed

1. **Where do song-level tempo, metre and key live** in the index — Song tab, room
   header, or a song-settings surface.
2. **Does the Song tab appear before it has content?** `WriterRoomTabs.tsx:21-23`
   excludes placeholder tabs on label-integrity grounds, and the bench agrees about
   Splits by leaving it a stub. Song is real in the bench but belongs to 44, so
   during 42 and 43 it is a tab with nothing behind it.
3. **Does an assembly announce once, or on every re-render?** The NUDGE-CADENCE
   discipline applies to the feed generally: announce at creation, not on every
   state change.
