# Song builder — design parked for Phase 44

**Designed 2026-12-05 during `/gsd-discuss-phase 42`, then parked.** Owner:
*"let's save this for 44 and stick to 42 for now."* It is recorded here so the
work is not lost and not accidentally built in 42.

**Where it lives:** `private/bench/r42/` (gitignored), the `Song` panel. Rendered
at `localhost:4325/all.html`, last section. Built from the bench's own
`songHtml()` (`private/bench/index.html:3261-3334`), re-skinned to d9.

## What the layout encodes

Header carries `56 bars · 2:20 · 96 BPM 4/4`, **Audition**, and **Render as a
take**. Then the instrumental bed picker, an arrangement map where segment width
is bar count, then one row per section with a bar stepper and lanes.

The lanes are not decoration — they are Phase 44's corrected model made visible:

- **The instrumental is one continuous bed** with a per-section mute. That mute is
  gain automation on a single source, not a clip reassigned per section, which is
  why a section with no vocal keeps playing and why the Outro's "muted, a
  cappella" is a real drop rather than a gap.
- **Vocals are a stack**, scheduled at the same point. The Chorus shows lead at
  100% and double at 60%.
- **Sections are `work_sections`, never lyric blocks.** Stated in the panel itself.
  This is the money bug the 2026-09-24 Codex pass caught: `lyric_blocks.author_user_id`
  is *"the fact that MOVES SPLITS"*, so an intro or a vamp created as a lyric block
  would attribute a writing credit.

Two warnings are modelled because they are the honest failure modes: a bed shorter
than the arrangement ("1:58 under a 2:20 arrangement"), and a take at a different
tempo than the song.

## What it confirms for Phase 42

The tab index holds with real Phase 44 content behind it. The Song tab is not a
different kind of surface; it is one more index view, and the dock already has the
song mode it needs (`dockIsSong()` in the bench).

## Still open for 44

- **Where song-level tempo, metre and key live** (also open for 43).
- **Does an assembly announce once, or on every re-render?** The feed rule says
  announce at creation; a re-render is a new version, so it probably announces
  again as a new take rather than updating in place. Needs deciding.
- **Linked repeats** inherit their source's take by default — the mockup shows the
  Chorus twice but does not yet show the inheritance affordance.
