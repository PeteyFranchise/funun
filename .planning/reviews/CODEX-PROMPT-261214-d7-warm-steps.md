# Codex prompt — D-7: the three warm steps, and what measuring them revealed

**Sent 2026-12-14.** Owner deferred this decision to Codex.
Archived per the standing rule: prompt verbatim, including any claims of mine that
turn out to be wrong. Response to be archived alongside as `CODEX-RESPONSE-261214-*`.

---

## The prompt as sent

Phase 42.2's wave 0 reached its D-7 checkpoint. Measuring the three roles before deciding
changed the question, so I would rather you ruled than have me pick.

**Answer in ONE fenced code block** so I can copy it straight back.

### What D-7 is

You ruled earlier that *"Phase 42.2 must also settle the warm values of panel-2, ink-3 and
border-2. The room now has real consumers for those roles, so the provisional cool carries
can no longer be mistaken for finished warm design. Decide the warm steps on the rendered
bench; retain the cited cool values in the legacy policy."*

All three are currently **cool carries aliased from the legacy palette**:

| role | current value | aliased from | room consumers after wave 2 |
|---|---|---|---|
| `panel-2` | `22 22 24` | `card2: '#161618'` (raised surface) | **6** (`bg-card2`) |
| `ink-3` | `139 139 151` | `lavdim: '#8b8b97'` (tertiary/muted) | **17** (`text-lavdim`) |
| `border-2` | `255 255 255` @ fixed `.16` | `hairstrong: 'rgba(255,255,255,.16)'` (emphasis border) | **6** (`border-hairstrong`) |

The warm canonical palette they must sit inside:

```
--ground-rgb: 14 13 11      --ink-rgb:    236 230 218
--panel-rgb:  26 24 21      --ink-2-rgb:  138 130 115
--doing-rgb:  255 154 60    --people-rgb: 60 200 255
```

The owner has already ruled one thing: **`border-2` is folded into this checkpoint as a
boundary PAIR with `theme-border`**, because B-1 established that `theme-border` must read
**cream** (`236 230 218` @ `.11`) under the room policy to match `d9hair`. No answer may
settle one boundary weight and leave the other.

### The measurement, run before deciding — and it reframes the question

WCAG relative luminance over linearised sRGB, alpha composited over the warm surfaces.
I computed these independently of the executor and we agree to rounding.

| role | vs panel `26,24,21` | vs ground `14,13,11` |
|---|---|---|
| `panel-2` `22 22 24` | **1.02:1** | 1.07:1 |
| `ink-3` `139 139 151` | **5.26:1** | 5.77:1 |
| `border-2` white @ `.16` | **1.63:1** | 1.56:1 |
| `border-2` cream @ `.16` | **1.54:1** | 1.47:1 |

**The finding that matters: `border-2` fails a 3:1 non-text minimum in BOTH hues, and
cream is marginally worse than white.** So the cream-versus-white choice the owner folded
in is a choice between two failing values. I computed the alpha that would clear 3:1 over
the warm panel: **white needs ~`.33`, cream ~`.37`** — roughly double the current `.16`.

Two more observations:

- **`ink-3` already passes comfortably** at 5.26:1 and 5.77:1, so whatever it becomes, text
  legibility is not the binding constraint on it.
- **`panel-2` at 1.02:1 has no WCAG minimum to fail** — it is a surface, not text or a
  boundary. But that number says the "raised" surface currently does not read as raised
  against the warm ground at all. Its legacy source is described in the config as
  *"raised surface (nav active, chips, icon tiles)"*, so reading as raised is its job.

### The caveat I cannot resolve myself

**I do not know whether 3:1 is the right bar for `border-2`.** WCAG 1.4.11 covers UI
components and graphical objects *required to understand content*, not decorative
dividers. `hairstrong` is described as an "emphasis border" and in the room it will carry
six boundaries. The local precedent cuts toward applying it: Phase 42.1 measured all
fifteen status chips against 3:1 as a non-text minimum and treated that as a real defect.
But a chip boundary that distinguishes a status is a different thing from an emphasis
divider between two panels.

If 3:1 does not apply, `.16` is defensible and the only question is hue. If it does, `.16`
is wrong regardless of hue and the alpha has to roughly double — which changes how heavy
the room's emphasis boundaries look, a visual decision rather than a numeric one.

### The questions

**Q1. Does the 3:1 non-text minimum apply to `border-2` as the room uses it?** Six
`border-hairstrong` boundaries, described as emphasis borders. If your answer is "it
depends on the usage," I would rather hear the test to apply per usage than a global yes
or no — there are only six.

**Q2. If `.16` must move, what should it become, and does that change `theme-border`?**
`theme-border` is the quiet boundary at `.11` cream; `border-2` is the emphasis boundary.
If `border-2` goes to ~`.33` to clear 3:1, the gap between quiet and emphasis widens from
`.05` to `.22`, which may read as two unrelated weights rather than a pair. Should the
quiet boundary move too, keeping a proportional relationship?

**Q3. What should `panel-2` be?** It has no contrast floor, but at 1.02:1 against the warm
panel it does not read as a raised surface. Its job per its own legacy comment is nav
active states, chips and icon tiles. Does it want to be **lighter** than `panel` (a lift,
the usual convention for raised surfaces on dark grounds) rather than the near-identical
value it inherited — and if so, roughly how much separation is enough to read as raised
without becoming a third ground?

**Q4. Does `ink-3` need to change at all?** It passes comfortably and its legacy value
`139 139 151` is a cool grey-lavender sitting in a warm palette whose `ink-2` is
`138 130 115`. Those two are nearly identical in lightness (`139` vs `138`) but differ in
hue, so `ink-3` as carried is not a third step below `ink-2` — it is the same step in a
different hue. Is the right answer a genuinely darker warm step, and if so, does it need
its own contrast floor stated?

**Q5. Decide now or defer to the rendered room?** Your own D-7 framing says decide on the
rendered bench, and wave 3's visual review is the first moment the room renders these with
real consumers. But all three are **visually inert until wave 2 lands**, so deciding now
costs nothing and makes wave 2's computed checks assert real decided values from the first
commit. Deferring means they ship as `decided-by-deferral` briefly inside an otherwise
warm room. Which is right, and if deferring, what exactly goes on the wave 3 checklist
beyond the cream-versus-white divergence and the alpha question?

### Constraints

- 42.2 owns the Writer's Room **content** surface only. `Topbar` is outside.
- The legacy artist policy retains the cited cool values, so unported callers are
  unaffected by whatever this rules.
- **No typeface work** — the owner's typeface change is deferred pending font shopping.
- Phase 42.1 established that the people accent sits at a 1.002:1 ratio against pass
  green, so any production pairing of those two must carry a non-colour cue. Do not
  introduce a new pair with that problem.
- The repository is public. No dashes in user-facing strings.

I will do the work. I need the values, or the rule for choosing them.
