# d9 — the conversation pattern the owner wants to pull from

**Source:** `https://funun-r3.fnn-j21d13ga.workers.dev/#d9`, a key-gated private
review build. Saved from the owner's browser session 2026-12-05 and preserved at
`private/bench/r3-d9/` (gitignored). **`d9.css` and `core.css` were retrieved on a
second pass and are installed** — see "The real CSS" at the end, which supersedes
anything above it on palette and measurements. Still missing and still the
1382-byte gate: every `dirs/*.js`, `core/core.js` and `core/data.js`, so the hero
carousel and the dark-variant theme switcher do not run locally.

**What d9 is:** a *marketing landing page* direction, not an app screen. It has a
nav (How it works · The Crate · Questions · Pricing · Sign in), a hero carousel
whose first slide is "Introducing — Writer's Room", and sections `#how`, `#crate`,
`#faq`. The chat card is the **hero illustration**. That does not diminish it —
the owner wants its conversation language carried into the real room — but it was
drawn to sell the room, not to operate it.

---

## The palette, which is a different world from the app

**Superseded in part — see "The real CSS" below.** These are the *dark variant*
values, injected inline on `.r3-scope.dir.dir-d9.global`. The stylesheet's own
default is light. Both are recorded because the owner's screenshot was the dark
one.

| token | value | role |
|---|---|---|
| `--g-bg` | `#0e0d0b` | page, a **warm** near-black |
| `--g-sf` | `#1a1815` | surface |
| `--g-ink` | `#ece6da` | text, a warm off-white |
| `--g-mu` | `#8a8273` | muted |
| `--g-ac` | `#ff9a3c` | accent — **orange** |
| `--g-ac2` | `#3cc8ff` | second accent — **blue** |

Type is **Instrument Sans**.

The app is pure black `#000`, card `#121214`, neutral-grey text, and one
indigo→fuchsia gradient per screen — a decision taken at Gate 0 on 2026-10-05 after
a twelve-up density test. d9 is warm, two-accent, and uses orange where the app
uses indigo. **These cannot both be the Writer's Room.** That is the first thing to
settle, and it is below.

---

## The pattern, class by class

| class | what it is |
|---|---|
| `.n9-msg.l` / `.n9-msg.r` | a message, left for others, right for you |
| `.n9-av` | round avatar, a real photo |
| `.n9-from` | name, an optional `.n9-role` badge, and a `<time>` |
| `.n9-role` | role badge on the name — the example is **A&R** |
| `.n9-b` | the bubble |
| `.n9-vn[data-voice]` | **voice note** — a play button, `.n9-wave` of `<i>` bars with percentage heights, and `.n9-dur` |
| `.n9-event` | a **centred system pill** in the stream |
| `.n9-at` | an @mention, in the blue accent |
| `.n9-typing` | a bubble holding three `<i>` dots |
| `.n9-compose` | one input: a placeholder and a mic button |
| `style="--d:0.9s"` | per-message stagger, so the thread plays in on arrival |

### The copy, verbatim

- Header: **Paper** · *Writer's Room · 4 people* · `live`
- A voice note from Maya Reyes at 23:41, `0:14`
- A voice note from Jonah Vale at 23:44, `0:09`
- System pill: **Split sheet updated · Maya 50 · Jonah 50**
- Rae Kim `A&R` 09:12 — *"Played it twice. Send it over with the credits? @maya"*
- Maya Reyes 09:14 — *"Already in the Sound Vault. Credits filled in from the room."*
- *Marcus Dune is typing*
- Composer placeholder: **"Hum it, type it, drop a take"**

---

## Why this is bigger than a restyle

Three ideas here are **model** changes, not visual ones.

**1. A take is a message.** A hum arrives as a voice-note bubble in the
conversation. Today a take is a row in a Takes tab, and the Phase 42 discussion so
far produced two competing answers for where "add audio" lives — a Takes-tab add
row, or the bench's record circle. d9 is a third: there is no add affordance,
because the composer is the add affordance, and the result lands in the thread.

**2. Rights events are messages too.** `Split sheet updated · Maya 50 · Jonah 50`
is Diary content rendered inline. The app keeps Diary in its own tab and the
roadmap keeps Chat out of Phase 42 pending a decision about *"a fifth conversation
surface"* — Funūn already has DMs, Studio Notes, timed take comments and per-block
lyric comments. **d9 does not add a fifth surface; it proposes collapsing several
into one.** That is an answer to the roadmap's question, and a much larger one than
the question anticipated.

**3. Non-members are in the room.** Rae Kim carries an `A&R` badge. That is an
outside participant in a writing room, which touches the account model, not the
layout.

---

## What this does to the re-scope

`42-RESCOPE-AGAINST-BENCH.md` put **Chat out of Phase 42**, on the roadmap's
grounds that chat-versus-Notes needs deciding before it is built. d9 does not
overturn that — **it raises the stakes of it.** If the destination is one stream
carrying voice notes, text and rights events, then Takes, Diary, Notes and Chat
stop being four tabs and the seven-tab strip from the bench is itself provisional.

The bench and d9 are **two different destinations**, and both are now owner-named:

| | bench | d9 |
|---|---|---|
| organising idea | seven tabs | one conversation |
| a take | a row in the Takes tab | a voice note in the thread |
| history | a Diary tab | system pills inline |
| adding things | record circle in Takes | one composer |
| palette | Funūn tokens, indigo | warm, orange and blue |

Phase 42 cannot be planned against both.

---

## Open, and blocking

1. **Which destination?** Bench, d9, or a reconciliation of the two. Everything
   else in this phase waits on it.
2. **Palette.** d9 is warm with an orange accent; Gate 0 chose pure black with
   indigo six weeks ago, after a density test. If d9's palette wins, Gate 0 is
   reopened and the re-skin cost from the roadmap applies again.
3. **Is d9's chat the app, or the marketing picture of the app?** It was drawn as
   a landing-page hero. A pattern that reads beautifully as an illustration of four
   messages has to survive four hundred.

---

## The real CSS, retrieved 2026-12-05

`d9.css` (28,511 bytes) and `core.css` (9,156 bytes) were pulled from the owner's
authenticated browser session and installed over the gate stubs at
`private/bench/r3-d9/`. It renders at `http://localhost:4324` (needs a wide
viewport; the pane's default width gives the mobile stack).

Two corrections to the section above, now that the stylesheet is readable:

- **d9 is LIGHT by default.** `.dir-d9` declares `--bg #f6f4f0`, `--sf #ffffff`,
  `--ink #151515`, `--mu #8a8780`, `--ac #ff5a36`, `--ac2 #3b6cff`. The dark values
  in the saved DOM (`--g-bg #0e0d0b` …) are a **variant injected inline** by a
  global theme switcher. The `--g-*` → `--*` mapping lives in `core.js`, which is
  still gated, so the local copy renders the light default.
- **`core.css` is gallery chrome**, not the direction's layout — its own comment
  says so. All of d9's layout is in `d9.css`.

### Geometry

`--r: 22px`, `--sq: 4px`. The signature is a large radius with **one 4px corner as
the tail**, and it is applied to bubbles *and* to the composer, which is what makes
the composer read as part of the conversation rather than a toolbar under it.

| | value |
|---|---|
| `.n9-msgs` | `display:grid; gap:14px; padding:18px 16px 8px` |
| `.n9-msg` | `flex; align-items:flex-end; gap:10px` |
| bubble column | `max-width:86%` |
| `.n9-b` | `padding:14px 18px; font-size:15px; line-height:1.5`, radius `22 22 22 4` |
| `.n9-msg.r .n9-b` | radius `22 22 4 22`, bg `color-mix(--ac2 8%, --sf)`, border `--ac2 18%` |
| `.n9-b.me` | inverted — `background:--ink; color:--bg` |
| `.n9-event` | `12px; color:--mu; border:1px --line; radius:999px; padding:5px 12px;` **`font-variant-numeric: tabular-nums`** |
| `.n9-vn` | `min-width:210px; gap:12px` |
| `.n9-wave` | `height:28px; gap:2px`; bars `flex:1; min-width:2px; radius:2px` |
| wave, unplayed | `color-mix(--mu 45%, transparent)` |
| wave, played (`i.on`) | `--ac` |
| `.n9-typing i` | `7px` circles, `n9-bob 1.2s`, staggered `0.15s` / `0.3s` |
| `.n9-compose` | radius `18 18 18 4`, `padding:8px 8px 8px 16px`, `font-size:13.5px` |
| mic button | `34px` circle, `background:--ac`, glyph drawn in `::before`/`::after` |
| arrival | `n9-arrive .45s ease both`, `animation-delay: var(--d)`; `.still` disables it |

### The colour system is doing real work

Two accents, and they are **not interchangeable**:

- **`--ac` (orange) is the doing colour** — playback progress on the waveform, and
  the mic button. It marks *the thing that makes sound*.
- **`--ac2` (blue) is the people colour** — @mentions, the `A&R` role badge, and
  the tint on your own bubbles.

That split is worth keeping whatever palette wins, because it is a semantic
distinction rather than a decorative one. Funūn's single indigo→fuchsia gradient
has no equivalent of it, and the one-gradient-per-screen rule (Gate 0.1) would
need an answer for a surface where playback state is a colour.

`tabular-nums` on `.n9-event` is not incidental either — that pill carries split
percentages, so the digits are meant to line up.
