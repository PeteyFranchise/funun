# Codex prompt — Phase 42.2's discuss phase, as questions

**Sent 2026-12-11.** Owner asked for the whole discuss phase prepared as a prompt
for Codex input before we settle anything.
Archived per the standing rule: prompt verbatim, including any claims of mine that
turn out to be wrong. Response to be archived alongside as `CODEX-RESPONSE-261211-*`.

---

## The prompt as sent

You ruled on 42.2's scope earlier today
(`CODEX-RESPONSE-261211-phase-42.2-scope.md`) and I have written the ROADMAP entry to
match. This is the **discuss phase** for that scope: the implementation decisions that
have to be locked before research and planning. I have scouted the code and four of my
findings change the questions, including one that corrects 42.1's own committed
enumeration.

**Answer in ONE fenced code block** so I can copy it straight back.

### What is already settled and not up for discussion

Phase 42.2 = artist palette scoping plus Writer's Room **content** surface closure. Not
the vault, not 49 routes. Route/surface scope inheritance, no palette props, no
duplicated components. Four waves: define, apply atomically, complete the room, prove
and close. The gate is
`reachable_modules(surface) ∩ legacy_palette_consumers = ∅` with five mutation proofs.
Admin is separately owned. The root variables are not touched.

### FINDING 1 — the room's reachable legacy set is 9 files and 37 usages, not the 5 files 42.1 committed

I enumerated the transitive import graph from the room's real entry point,
`app/(artist)/vault/works/[workId]/page.tsx`, following `@/` and relative specifiers:
**101 reachable non-test modules, 9 carrying legacy palette keys, 37 usages total.**

| file | legacy usages | in 42.1's handoff list? |
|---|---|---|
| `components/catalogue/CopyLyricMenu.tsx` | 8 | yes — one of the three unclaimed |
| `components/catalogue/TakeMarkerExport.tsx` | 6 | yes — one of the three |
| `components/collaborators/CollaboratorPicker.tsx` | 6 | yes — one of the two shared |
| `components/layout/Topbar.tsx` | 5 | **no** |
| `app/(artist)/vault/works/[workId]/page.tsx` | 4 | **no — the room's own entry file** |
| `components/catalogue/MicroReactionBar.tsx` | 4 | yes — one of the three |
| `components/collaborators/CollaboratorForm.tsx` | 2 | **no** |
| `components/catalogue/SongPassportPanel.tsx` | 1 | **no** |
| `components/ui/LearnWhy.tsx` | 1 | yes — one of the two shared |

So **four reachable files carrying legacy keys were not in the enumeration 42.1
committed as "bounded and visible."** In fairness to that document, it enumerated
*unported components*, which is not the same question as *reachable files containing
legacy keys* — a route file and a layout component are arguably neither. But 42.2's gate
is the second question, and against that gate the handoff's five is an undercount.

Note also that `components/catalogue` as a **directory** holds 61 legacy usages while
only 19 of them are reachable from the room. The rest are in files like
`ProducerInbox.tsx`, which the handoff correctly records as not reachable. The directory
count overstates by ~3x, which is exactly why D-7 exists.

### FINDING 2 — `Topbar` is a third straddling shared component, and it is the room's first child

`components/layout/Topbar.tsx` is rendered by **18 files** across the artist surface and
carries 5 legacy usages (`border-hair` ×2, `text-lavdim` ×2, `bg-card` ×1, plus
`text-white`). The room renders it as the **first child of its own fragment**:

```
return (
  <>
    <Topbar title={work.title} subtitle="Unreleased work — The Writer's Room">
```

So it is simultaneously inside the room's render tree and shared with 17 other routes
that are not being ported. The handoff named two straddling shared components; this is a
third, and it is structurally different from the other two because it is a **layout
chrome** component rather than a content control.

### FINDING 3 — the room has no DOM node to put a scope marker on

`WorkPage.tsx` returns a **bare fragment** (`<>`), not a wrapping element. So "apply the
warm policy at the room's content boundary" has no existing node to attach to. Options
as I see them: introduce a new wrapper element inside `WorkPage`; attach the marker in
the route file instead; or put it on each top-level child, which I assume you will
reject as a consumer obligation of exactly the kind D-8 condemned.

### FINDING 4 — there are no portals anywhere in the repository, which I think settles your portal-classification question

`grep -rln "createPortal" components/ app/ lib/` returns **nothing**. Room overlays are
plain `fixed inset-0` elements rendered inside the component tree —
`WorkPage.tsx:325` already uses `bg-d9bg/80`, and `SongPassportPanel.tsx:336` still uses
legacy `bg-ink/85`.

My reasoning, which I would like checked: because CSS custom properties inherit down the
**DOM tree** rather than by visual position, a `fixed`-positioned overlay that is a DOM
descendant of the scope still inherits the scope's variables. So a content-boundary
scope covers the room's modals automatically, and your modal/portal classification
requirement is satisfiable today by asserting *no portals exist* rather than by
classifying each one. The risk I can see is that this becomes a latent trap: the day
someone adds the repo's first portal, it silently escapes the scope.

### The questions

**Q1. Does Finding 1 change the phase, or just its task list?** 37 usages across 9 files
is still small. But two of the four newly surfaced files (`Topbar`,
`CollaboratorForm`) are shared beyond the room, and one is the room's own route file.
Is this still one phase, and do the four extra files go into wave 2 alongside the three
unclaimed components, or do they need their own wave?

**Q2. Is `Topbar` inside or outside the "Writer's Room content surface"?** Three
readings, and I do not know which you intend:
  - **inside** — it is in the room's render tree, so the gate must drive its 5 usages to
    zero, which means converting a component 17 unported routes also render;
  - **outside** — it is shared artist chrome like the nav, so it belongs to the shell
    surface you deferred, and the gate must exclude it by name;
  - **inside but legacy-policy** — it sits within the room's subtree yet is deliberately
    left reading the legacy policy, which would require the scope marker to go *below*
    it and would mean the room's own top bar does not match the room.

Whichever you rule, the completion report has to state it, per your own instruction not
to let "route complete" quietly mean "complete except for X."

**Q3. Where does the scope marker go, given Finding 3?** If a new wrapper element inside
`WorkPage` is right, does it wrap the whole fragment including `Topbar`, or only the
content below it? This question and Q2 are the same question wearing different clothes,
and I would rather you answered them as one.

**Q4. Is my Finding 4 reasoning sound, and what guards the latent trap?** Should 42.2
ship an assertion that the repository contains no `createPortal`, so the first one added
fails a test and forces the classification decision then? Or is that an
over-generalisation from one surface's needs — a repo-wide ban enforced by a phase that
only owns one room.

**Q5. What exactly are the "legacy artist policy values"?** Your wave 0 says to define
them. The honest default is "whatever the three surfaces resolve to today," but the
artist shell currently renders `bg-ink text-white` at
`app/(artist)/layout.tsx:139` while the canonical `:root` carries the newer role
vocabulary. Should the legacy artist policy be (a) a faithful snapshot of today's
resolved artist values, (b) the canonical `:root` values unchanged, with the artist
boundary applying nothing until a route is ported, or (c) something else? Option (b)
would mean wave 1 applies only the room's warm override and no outer policy at all,
which I think removes your atomicity hazard entirely — but it may also mean "scoping" is
not really established until a second route needs a different policy.

**Q6. For the three unclaimed components, what maps to what?** They carry
`border-hair`, `text-lav`, `bg-card`, `bg-lav`. The canonical warm roles are
ground/panel/ink/ink-2/doing/people plus the hairline. A mechanical mapping
(`hair`→hairline, `card`→panel, `lav`→ink-2) is the obvious reading, but `lav` is a
*lavender accent* in the legacy palette and mapping an accent onto a muted-ink role is a
semantic change, not a recolour. Is the mechanical mapping right, or does `lav` need a
per-usage judgment?

**Q7. How do `LearnWhy` and `CollaboratorPicker` get proved under both policies, given
this repo's harness?** jsdom cannot load under Jest, so every computed-colour proof
lives in `scripts/verify-token-contract.ts` (55 named checks). Proving one component
under two policies means resolving it in two documents. Should those be two more named
verifier checks per component, or one check that asserts the inequality across both
policies? Your mutation proof 5 — removing the scope marker must fail even with a zero
token intersection — suggests the inequality framing, and I want to be sure.

**Q8. What is wave 3's visual evidence, concretely, given that nobody can see it?** You
require "computed and visual evidence." Computed is covered by the verifier. Visual
cannot be automated here: there is no jsdom-backed render, and the one authenticated
Writer's Room page needs real credentials, which 42.1 recorded honestly as
owner-verifiable only. Should wave 3 produce a static bench page that renders the room's
components under both policies for owner review, or is an owner checklist against the
live authenticated page the right artifact?

### Constraints that bound your answer

- The owner's typeface change is **deferred** pending font shopping; no typography work.
- A separate session is actively fixing CodeQL XSS in `components/vault/MetadataStudio.tsx`
  and `TrackList.tsx`, on a base that predates 42.1. Neither file is in the room's
  reachable set, so I believe 42.2 is unblocked by it — please confirm or correct.
- The repository is public.
- No dashes in user-facing strings; the product voice is confident and casual.

I will do the work. I need the decisions.
