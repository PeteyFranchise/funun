# d9's palette becomes the app's palette

**Owner decision, 2026-12-05.** Asked whether d9's palette should be the Writer's
Room's only or the whole app's, the owner chose **the entire app**.

> "yes, let's make D9's palette the new direction for the entire app"

This supersedes **Gate 0** (`ROADMAP.md`), closed 2026-10-05 when the owner picked
`#121214` after viewing three grounds twelve-up on the bench. That decision was
sound on its own evidence; it is being replaced by a direction, not corrected.

---

## What is being adopted

Source: `private/bench/r3-d9/`, retrieved from the owner's authenticated session
2026-12-05. The **dark variant**, which is what the owner chose from.

```
--bg   #0e0d0b     warm near-black        (was #000000 pure black)
--sf   #1a1815     surface                (was #121214 card / #161618 card2)
--ink  #ece6da     warm off-white text    (was #ffffff / #d4d4d8 lav)
--mu   #8a8273     muted                  (was #8b8b97 lavdim)
--ac   #ff9a3c     accent, "doing"        (new)
--ac2  #3cc8ff     accent, "people"       (new)
--line color-mix(in srgb, var(--ink) 11%, transparent)
--r 22px  --sq 4px
Instrument Serif (display) · Instrument Sans (body, 15.5px/1.55)
```

The two accents are **semantic, not decorative**, and that is the part worth
protecting in the port: `--ac` marks things that make sound (playback progress,
the mic); `--ac2` marks people (mentions, role badges, your own messages).

---

## Scope, measured today rather than quoted

| | count | note |
|---|---|---|
| `text-lav` / `text-lavdim` / `border-hair` / `bg-card` / `bg-card2` | **2,136** | the roadmap's figure is **1,753**, measured in September. **Stale and low by ~22%.** |
| `bg-grad` / `bg-grad-money` / `var(--grad)` | **220** | see the gradient problem below |
| files using `money` / `money2` | **24** | see the collision below |
| lavender `rgba(...)` literals | 40 across 16 files, 2 canonical | **38 hand-fixes across 15 named files** (roadmap lists them) |

Plus two things the roadmap's estimate never covered because they were not in
scope when it was written: a **typeface change** (Inter → Instrument Sans +
Instrument Serif) and a **second accent** that has no equivalent today.

---

## Two problems to solve before anyone starts porting

> **BOTH SETTLED 2026-12-05 — see "The two blockers, settled" at the end of this
> file, which supersedes this section.** Keep reading it for the reasoning, not
> for the status. In short: the money framing below was *wrong* — `money` is
> mostly the warn state, not the earnings colour — and the real problem was larger
> than either blocker.

### 1. The money colour collides with the new accent

`money: #F59E0B` and `money2: #F4C77B` exist so earnings read as earnings. d9's
primary accent is **`#ff9a3c`** — the same orange family, close enough to be
indistinguishable at chip size.

If orange becomes the app's general accent, **money stops meaning money**; it
becomes one more accent-coloured thing on a page full of them. In a product whose
subject is rights and royalties, that is a real loss of signal, not a cosmetic one.
It affects 24 files.

Options, none of them free: move money to d9's `--ac2` blue and give people a
different colour; keep money orange and pick a different primary accent, which
breaks "d9 exactly"; or introduce a third hue for money and accept a wider palette
than d9 has.

**This needs a decision before the port, not during it.**

### 2. d9 has no gradients at all, and Gate 0.1 is about gradients

`grep -c gradient` against `d9.css` returns **0**. d9 is a flat two-accent system.
The app has **220** gradient usages and a whole gate — **Gate 0.1, the gradient
budget** — devoted to spending one per screen on the primary action.

So Gate 0.1 does not merely stay open, it **changes character**. Either the
gradient disappears with the port, which closes Gate 0.1 by deletion, or the
gradient survives inside an otherwise flat system, which is a hybrid nobody has
designed. The mockup at `private/bench/r42/` is already flat and reads fine without
one.

---

## This is its own phase, and should not sit inside Phase 42

Phase 42 is a room. This is **2,136 token usages, 220 gradients, 24 money files,
15 hand-fix files and a typeface** across every screen in the product — earnings,
the admin console, the buyer portal, the Playbook, the marketing site.

**SEQUENCING DECIDED BY THE OWNER, 2026-12-05.** I recommended the re-skin run
first; the owner inverted it:

> "make the reskin its own phase" … "but let's keep this skin decision as part of
> this rooms design during this phase"

So: **Phase 42 decides the skin and applies it to the Writer's Room. Phase 42.1
ports it to everything else** — earnings, the admin console, the buyer portal, The
Playbook, the marketing site. Both are now in `ROADMAP.md`.

**The accepted consequence, stated plainly so it is not discovered later.** Between
42 and 42.1 the Writer's Room looks like d9 and the rest of the app does not. That
is the two-visual-worlds state Gate 0 explicitly refused when it declined to split
the ground per screen. It is accepted here as a **transition**, on the
understanding that 42.1 closes it. The risk is ordinary and worth naming: **if 42.1
slips, the split becomes permanent by default**, and it will be defended by
whoever has got used to it.

Also: **the marketing page is a beneficiary, not a casualty** — d9 *is* a marketing
direction, and `www.funun.studio` serves from `main`, so the public page and the
app would converge rather than drift. Confirm before the port that the live page is
meant to move too.

## Open

- ~~The money collision — blocking.~~ **Settled below.**
- ~~Gradient: gone, or kept in a flat system — blocking.~~ **Settled below: gone.**
- **NEW, and the only blocker left: the warn hue is undesigned.** Orange versus
  yellow at a 10px chip on a warm near-black ground. Needs a bench test before
  any plan assumes a value.
- Does the **light** default come too? d9 ships light and the dark the owner chose
  is its variant. The app is dark-only by construction (`app/globals.css:9`,
  `color-scheme: dark`), and Phase 42 item 9 is light mode. Adopting d9 makes light
  mode substantially cheaper than it looked, because d9 already has both.
- Confirm the live marketing page moves with the app.

---

## The two blockers, settled 2026-12-05

### What the measurement actually found

The "money collision" was the symptom. The disease is that **d9 has no status
system and the app is mostly status.**

| | usages |
|---|---|
| `brandindigo` | 464 |
| `emerald` (pass) | 381 |
| `rose` (fail) | 331 |
| `amber` (warn) | 295 |
| `money` / `money2` | 99 |
| `brandfuchsia` (span, record-over) | 24 |

**1,106 of those carry pass / fail / warn / pending.** d9's entire vocabulary is
`--bg --sf --ink --mu --ac --ac2` — six tokens, no status colours at all.

And `money` is barely the earnings colour. Read in context it is the **warn and
pending** state: `pending`, `almost`, `'Not yet eligible'`, `tone === 'warn'`, and
the middle rung of `status === 'fail' ? rose : money2`. Earnings is the minority
use.

Which produces the sharp version of the problem:

> **d9's "doing" colour is the app's "warning" colour.** `--ac #ff9a3c` and
> `money #F59E0B` are the same hue. Under d9 as drawn, a play button and a failing
> readiness gate are the same orange.

### DECISION 1 — orange goes to playback; warn moves off orange

**Owner, 2026-12-05.** d9 as drawn: `--ac` is the doing colour (played waveform,
the mic, primary emphasis).

### DECISION 2 — keep a three-colour status triad, extend d9 with it

**Owner, 2026-12-05.** d9 governs ground, surface, text and the two accents.
Status keeps its own semantic vocabulary, because a rights product cannot let a
failing clearance gate look like a pending one.

### Reconciling the two

Taken literally these pull against each other — keeping the triad means keeping a
warn colour, and warn is the orange playback is taking. The resolution:

- **`emerald` (pass) and `rose` (fail) stay as they are.** 712 usages untouched.
- **The warn member moves off orange.** `amber` + `money` = **394 usages** re-tune.
- `money`'s *earnings* use goes with warn unless it is split out first — worth
  checking whether earnings wants its own treatment rather than inheriting warn's.

Total re-skin is therefore **2,136 surface + 394 warn**, not 2,136.

### STILL UNDESIGNED, and it needs a Gate 0 style test

**Nobody has picked the new warn hue**, and it is the hardest discrimination in
the palette: **orange versus yellow at a 10px chip, on a warm near-black ground.**
Current `amber` is a Tailwind amber-400; the incoming accent is `#ff9a3c`. Moving
warn to a plain yellow may not separate at chip size, where most status colour
actually lives.

Separation probably has to come from **lightness and saturation as well as hue**,
not hue alone. That is exactly the kind of claim that should be proven on the
bench rather than argued: **render warn and `--ac` side by side at real chip size,
twelve-up, the way Gate 0 tested grounds.** Gate 0's reasoning was sound and this
inherits it.

Until that test runs, treat the warn hue as **TBD** and do not let a plan assume
one.

### DECISION 3 — the gradient goes

d9 has **zero** gradients; the app has 220. d9's own primary button is
`background: var(--ink); color: var(--bg)` with `--ac` only on hover — **an
inverted high-contrast button, not an accent fill**. So the gradient's job, the
primary action, is taken over by ink inversion rather than by a flat accent.

**Gate 0.1 closes by deletion.** There is no gradient budget to police once there
is no gradient. The rule it encoded — one emphatic thing per screen — survives as
the ink-inverted primary button, which is self-limiting in the same way.

`grad-money` goes with it, and its one usage re-tunes alongside warn.

---

## DECISION 4 — earnings splits out with its own hue

**Owner, 2026-12-05:** *"split earnings out with its own treatment"*, and when
asked what carries it, **a dedicated hue** rather than a typographic treatment.

### The split already half-exists, and decision 3 broke the half that did

- **`.mtext` is the earnings treatment today** (`app/globals.css:44-49`):
  `background: var(--grad-money); background-clip: text; color: transparent` — a
  gradient-filled number. **7 usages**, in `app/(artist)/earnings/page.tsx`,
  `components/earnings/DsrImport.tsx`, `components/profile/ProfileView.tsx`.
- **The `money` / `money2` *colour* tokens are mostly doing warn**, not money:
  notice boxes, `"Illustrative preview."`, `pending`, `almost`,
  `'Not yet eligible'`.
- Most `money` hits in a plain grep are a **`money(n, cur)` formatting helper**,
  not a token. The 99-usage figure quoted earlier overcounts the colour.

So the structural separation is already there. What is broken is that both halves
draw from the same amber ramp, and **`.mtext` is a gradient**, which Decision 3
removes.

### What this requires

1. **A new earnings token**, distinct from `--ac`, from whatever warn becomes, and
   from `emerald` / `rose` / `--ac2`.
2. **`.mtext` becomes flat** — the same role, no gradient. Rename it while
   touching it; `mtext` reads as nothing.
3. **`money` / `money2` are retired as names.** They never meant money in most of
   their usages, which is how this got confusing. Their warn usages move to the
   warn token; `grad-money` goes with the gradient.

### This makes the bench test harder, and that is the point

The warm region is now crowded. **Four values have to be told apart at chip size
on `#0e0d0b`:**

| role | value |
|---|---|
| doing / playback | `--ac #ff9a3c` — fixed |
| warn / pending | **TBD**, moving off orange, likely toward yellow or gold |
| earnings | **TBD**, a new dedicated hue |
| pass / fail | `emerald` / `rose` — unchanged |

**Warn and earnings are the dangerous pair.** If warn moves into gold and earnings
also wants gold, this is the same collision resolved one step further down the
chain. **Strong recommendation: put earnings outside the warm region entirely.**
Purple and teal are the distinct slots left — `brandfuchsia` is the least-used
token in the product (24 usages, confined to span and record-over in the take
player) and its region is effectively free.

**The Gate 0 style bench test must now render all four side by side at real chip
size, twelve-up — not warn against `--ac` alone.** Until it runs, both warn and
earnings are TBD and no plan should assume either.

---

## BENCH TEST RUN, and the warm values picked — 2026-12-05

Test page: `private/bench/warm-test/index.html`, served at `localhost:4326`.
Method borrowed from Gate 0: candidates rendered twelve-up at the app's real chip
recipe (`border/30`, `bg/10`, text mixed 72% toward the ink) on `#0e0d0b`, plus an
adjacency row because twelve-up flatters everything.

**Owner picked: warn = W1, the incumbent amber `#fbbf24`. Earnings = E1, teal
`#2dd4bf`.**

### Measured separation

| | hue | lightness | luminance | gap from playback |
|---|---|---|---|---|
| playback `--ac` `#ff9a3c` | 28.9° | 61.8% | 66.2% | — |
| `money` `#F59E0B` | 37.7° | 50.2% | 65.1% | **9.1°** |
| `money2` `#F4C77B` | 37.7° | 72.0% | 79.6% | **9.1°** |
| **warn, W1 `#fbbf24`** | 43.3° | 56.3% | 75.5% | **14.7°** |
| **earnings, E1 `#2dd4bf`** | 172.5° | 50.4% | 68.6% | 143.6° |
| pass `#34d399` | 158.1° | 51.6% | 67.8% | — |

### What this reveals: amber was never the problem

`money` sits **9.1°** from playback. Amber sits **14.7°** away *and* carries a
**9-point luminance gap**. The collision was always `#F59E0B`, not `#fbbf24` — the
two were conflated because both were called warm and both did warn duty.

**So this is the cheap answer.** Amber's **295 usages do not move**. Only `money`'s
**99** migrate onto amber. The 394-usage warn re-tune mostly evaporates, and the
re-skin goes back to roughly **2,136 surface** plus a small migration.

### CONDITION — this holds only if `money` / `money2` are actually retired

If `#F59E0B` survives anywhere as a warn value, **the 9.1° collision survives with
it** and the test was for nothing. Retiring those two tokens is therefore part of
the work, not a tidy-up afterwards:

- every `money` / `money2` *warn* usage → the amber warn token
- `.mtext` → flat, on the new earnings teal, and renamed to something that means
  something
- `grad-money` → gone with the gradient (Decision 3)
- the token names `money` / `money2` → **deleted**, so nothing can drift back

### NEW WATCH ITEM — teal against the pass green

The numbers flag a pair the eye did not. Earnings teal and pass emerald are
**14.4° apart with effectively no luminance gap** (68.6 vs 67.8) — tighter than
the warn pair this test was convened to fix.

They are safe in Test 3 because a 32px figure and a 10px chip cannot be mistaken
for each other. **They would not be safe as two chips side by side.**

**Rule, therefore: earnings teal is for figures, never for a chip.** If a
"paid / pending / held" style chip is ever wanted in the earnings colour, it needs
re-testing against `#34d399` first. Size is doing the work here, not hue.
