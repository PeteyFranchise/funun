# Codex prompt — the D-31 Splits gate (42-19 Task 2)

**Sent 2026-12-07.** Owner routed the gate decision to Codex. Archived per the
standing rule; response archived alongside.

---

## The prompt as sent

Funūn is a music-rights platform. I need a ruling on whether to ship a **Splits
tab** in the Writer's Room, or defer it.

**Answer in ONE fenced code block** so I can copy it straight back.

### Why this is a gate and not a design question

Phase 42's research recommended **no Splits tab in this phase**, on three grounds:
`WriterRoomTabs.tsx:20-22` is a shipped rule against placeholder tabs; the design
bench stubs Splits rather than sketching it; and the phase context said it needs a
rights read, not a design read.

The owner (decision D-31) **overruled that and put the tab back, with a mandatory
rights review as the condition**:

> *"Splits ships as a tab with the sheet behind it. **GATE: a rights review before
> it ships, not after.** Every other tab in this phase is presentation over
> existing data; Splits is the one surface where a layout decision could misstate
> ownership."*

So skipping the gate is not a shortcut — it is a different decision. The rights
read is now written (366 lines). This is the decision it feeds.

The repository's standing rule: *"in a rights product an unverified claim is not a
docs bug, it is a money bug."* A split sheet records who owns what share of a song.

### What the rights read found

**1. The room already has a split-sheet view.** `WorkRoster.tsx:507-530` renders a
"Split sheet" section showing writer names and designations, with **no
percentage**, and it is already mounted in the room. So the question is narrower
than "can a Splits tab be safe" — it is "what does a seventh tab add over what is
already there." The read's answer: an index entry, not new information.

**2. A live label defect the tab would inherit.** I verified this independently
against source, and it is worse than the read states.

`loadWorkSplits()` (`lib/catalogue/splits-io.ts:60-64`) filters
`.in('status', LIVING_DRAFT_STATUSES)` where that constant is `['draft','countered']`
(`lib/split-sheets/lifecycle.ts:49`). So a sheet that is approved, awaiting
signature, or fully executed returns **null**, and the work page sets
`splitsStatus = 'none'` (`app/(artist)/vault/works/[workId]/page.tsx:966`).

`WorkHeader.tsx:197` renders `Splits: {splitsStatus}` directly.

Meanwhile the **vault list page** builds the same-named value from a **different
read** — `app/(artist)/vault/page.tsx:425` queries `split_sheets` by `work_id`
with **no status filter** — and `WorkCard.tsx:60-73` maps `executed` to the label
`"Executed"`.

**Net effect, live in production today:** for a song with a signed split sheet, the
Sound Vault list card says **"Executed"** and that same song's own page header says
**"Splits: none"**. Two screens, one song, contradictory statements about whether
ownership is agreed.

The code comment at `works/[workId]/page.tsx:960-965` acknowledges the narrow read
as a known limitation of reusing a single accessor. It does not mention that
another screen disagrees.

**3. A deep-link gap.** `/split-sheets/[id]` 404s for a room member who is present
on the work but not yet a party on the sheet — i.e. exactly the person a
missing-writer nudge would target.

### Doctrine the tab must not violate (verified verbatim in source)

- **`lib/catalogue/splits.ts:5-16`** — splits default to **equal** shares; the
  system **never** proposes contribution-based percentages; the diary is evidence
  writers may consult, never an input converted into a percentage. The module
  deliberately contains **no** function accepting a contribution signal, and says
  adding one would be *"a doctrine violation, not a feature request."*
- **`lib/catalogue/splits.ts:18-22`** — membership grants access, the sheet grants
  ownership; these are different facts.
- A tab that ranked, ordered or sized people by anything resembling contribution
  would do **by layout** what that module refuses to do **by function**.

### The options on the table

1. **Ship thin and read-only** — mirror `WorkRoster`'s existing section (names,
   designations, living-draft-only status word), link out for edits, no new read,
   no new write, no percentage. Accepts that a signed sheet reads as "none" here,
   and that the deep link 404s for non-party members.
2. **Fix the status read first, then ship** — widen `loadWorkSplits()` or add a
   sibling read so the lifecycle status is correct before any tab shows it. The
   rights read explicitly does **not** authorize this and says it needs its own
   review, because `splits-io.ts` was written deliberately narrow.
3. **Defer the tab out of Phase 42** — the research's original recommendation.

### The questions

1. **Which option?** My reading is that the rights read's own logic argues for
   deferral: the tab's marginal value is an index entry, and the one thing it could
   uniquely add (true lifecycle status) is the thing the document says is not safe
   to add as presentation-only work. Tell me if that is wrong.
2. **Does the two-screen contradiction change the priority?** It exists today
   regardless of the tab. Is fixing that the actual work here — and if so, is it a
   Phase 42 concern at all, or a separate defect that should be routed out?
3. **If the status read is widened, what is the correct shape?** Widening
   `loadWorkSplits()` changes behaviour for every existing caller. Is a sibling
   read-only accessor the safer move, and what must be true of it?
4. **Is there a presentation of "we do not know the full status here" that is
   honest?** Or is any status word on a surface named Splits worse than none?
5. **Does deferring the tab leave the nudge boundary intact?** The missing-writer
   nudge currently fires once per new contributor per song through `GuidingLine`,
   which keeps the single nudge slot.

I will do the implementation work. I need the ruling.
