# Codex prompt — O-1: brandindigo's mapping, with the vocabulary I should have sent

**Sent 2026-12-11.** Owner deferred this decision to Codex.
Archived per the standing rule: prompt verbatim, including any claims of mine that
turn out to be wrong. Response to be archived alongside as `CODEX-RESPONSE-261211-*`.

---

## The prompt as sent

This closes **O-1**, the one decision left open in `42.2-CONTEXT.md`. It is open because
**I handed you an incomplete vocabulary** in the discuss prompt.

**Answer in ONE fenced code block** so I can copy it straight back.

### My error, stated plainly

Your Q6 ruling mapped `card`, `card2`, `hair`, `hairstrong`, `lav` and `lavdim`. That is
the list I gave you. **The legacy palette has eleven keys:** `brandfuchsia`,
`brandindigo`, `card`, `card2`, `hair`, `hairstrong`, `ink`, `lav`, `lavdim`, `money`,
`money2`. So your mapping table is silent on `brandindigo`, which has **9 live usages in
the room's reachable set**, and on `brandfuchsia`, which has none there.

I also got the follow-up wrong. I told the owner both `text-brandindigo` usages were
link affordances and would map to `doing` under your action-accent rule. **I had only
grepped the two usages I happened to list.** Reading all nine, they carry at least four
distinct meanings. That reading is below.

### What brandindigo actually is, and why this is bigger than nine usages

```
brandindigo: '#818CF8',   // gradient start
brandfuchsia: '#D946EF',  // gradient end
```

**They are the two endpoints of the retired brand gradient.** This programme retired
gradients — Phase 42 drove the room's gradient budget to zero and 42.1 confirmed the
retirement held. But the *tokens* survived, and `brandindigo` is now a general-purpose
accent with **264 usages across 76 files** repo-wide. `brandfuchsia` has 27 usages, none
in the room.

So a decision about the room's 9 sets precedent for the other 255. I would rather you
knew that before ruling.

For comparison, the canonical warm accents:

| role | value | established meaning in this programme |
|---|---|---|
| `doing` | `255 154 60` (amber) | playback, action, the thing in progress |
| `people` | `60 200 255` (blue) | markers, comments, person identity |

`brandindigo` at `#818CF8` is a periwinkle blue-violet, hue-closer to `people` — but I
take it from D-8 that hue is not the criterion and role is.

### All nine usages, with rendered purpose

| # | site | classes | what it signals |
|---|---|---|---|
| 1 | `MicroReactionBar.tsx:68` | `border-brandindigo/70 bg-brandindigo/15` | **selected state** — applied only when `reactedByViewer` is true, i.e. "you reacted to this" |
| 2 | `CollaboratorPicker.tsx:258` | `text-brandindigo` | **action** — the "add new" row in a picker menu |
| 3 | `CollaboratorForm.tsx:136` | `border-brandindigo/20 bg-brandindigo/5` | **informational panel tint** — a callout box behind explanatory copy |
| 4 | `CollaboratorForm.tsx:145` | `text-brandindigo` | **action** — a text button inside that callout |
| 5 | `CollaboratorIdentityLabel.tsx:64` | `text-brandindigo` | **person identity** — a linked `@handle` |
| 6 | `CollaboratorIdentityLabel.tsx:68` | `text-brandindigo` | **person identity** — the same `@handle`, unlinked |
| 7 | `app/(artist)/vault/works/[workId]/page.tsx:1008` | `text-brandindigo` | **action** — "View original →" |

Grouped: **action/link** ×3 · **person identity** ×2 · **viewer-selected state** ×1 ·
**informational tint** ×1.

Note #5 and #6 are the same `@handle` rendered linked and unlinked, in the same colour.
If `@handle` maps to `people`, the unlinked one is a person signal and the linked one is
*both* person and action — which is the case I cannot resolve from the principle alone.

### The questions

**Q1. Does `brandindigo` split across both accents, and is that acceptable?** My reading
is that the three action usages map to `doing`, the two `@handle` usages to `people`, and
the reaction-selected state to `people` because it means *a person reacted* rather than
*something is in progress*. That makes one legacy key fan out to two canonical accents
plus possibly a surface role. D-8 explicitly permits one key mapping to multiple roles
with per-usage decisions recorded — I want to confirm it permits fanning across two
*accents*, not just across ink steps.

**Q2. What is the informational tint (#3)?** `border-brandindigo/20 bg-brandindigo/5` is
an accent used as a surface wash behind explanatory copy, not as an accent. Under D-8's
"neutral translucent fill → an ink role with alpha" it would become an ink wash and lose
its accent character entirely. Is that right, or does an informational callout have a
legitimate accent claim?

**Q3. Does the linked-vs-unlinked `@handle` pair need to differ?** Today they are
identical. If `people` is the person colour and `doing` the action colour, a linked
handle arguably wants both, which no single token can express. Options I see: both
`people` and the link affordance carried by the underline that is already there; or
linked→`doing` and unlinked→`people`, which makes the same datum change colour based on
whether it happens to be clickable. I lean to the first because the underline already
carries affordance, but I would rather you ruled.

**Q4. Should 42.2 rule on `brandindigo` at all, given the 255 usages outside the room?**
Three readings: 42.2 decides only its 9 and records the precedent risk; 42.2 decides the
*principle* for all 264 and applies it to 9; or `brandindigo` is deferred entirely and
the room's 9 stay legacy, which would mean the room's closure gate cannot reach zero and
your per-surface gate fails. The third seems to force the issue, which suggests 42.2 must
decide something — but possibly only for its own surface.

**Q5. Does `brandfuchsia` need a decision now?** Zero usages in the room, 27 repo-wide.
The honest answer is probably "not in 42.2," but since both tokens are retired gradient
endpoints, a ruling that retires one and not the other leaves a half-retired pair. Is
recording it as a known survivor sufficient?

**Q6. Is the comment lying?** `// gradient start` describes a purpose that no longer
exists after the gradient retirement. That is a label asserting more than the code
carries — the exact defect class this repo has a skill for. Should 42.2 correct that
comment on the two definitions it is not otherwise touching, or is that out of scope for
a phase that owns one room?

### Constraints

- 42.2 owns the Writer's Room **content** surface only. `Topbar` is outside, per D-2.
- The legacy artist policy preserves unported callers' current appearance, so whatever
  this ruling says, the other 255 usages must keep rendering as they do today.
- No typeface work; the owner's typeface change is deferred pending font shopping.
- The repository is public. No dashes in user-facing strings.

I will do the work. I need the mapping.
