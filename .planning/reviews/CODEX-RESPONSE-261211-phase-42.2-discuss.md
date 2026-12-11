# Codex response — Phase 42.2's discuss decisions

**Received 2026-12-11.** Paired with `CODEX-PROMPT-261211-phase-42.2-discuss.md`.
Owner deferred these decisions to Codex; they are recorded in `42.2-CONTEXT.md`.

## It opened by correcting me, and it was right

I told it the bare fragment was in `WorkPage.tsx`. **It is in
`app/(artist)/vault/works/[workId]/page.tsx`; `WorkPage.tsx:1796` already returns a
`div`.** My own grep had read the route file and I mislabelled it.

More usefully: **the route already contains the correct scope boundary.** `Topbar` and a
`<div className="mx-auto max-w-5xl px-6 py-8 sm:px-9">` (`:998`) are siblings inside the
fragment. The warm marker goes on that existing div. **No new wrapper, no markers on
children.** Verified.

## The decisions, in brief

- **Q1** — Finding 1 changes the task list, not the phase. The old five-file list
  answered *"which known components remain unported"*; the new enumeration answers
  *"which legacy consumers are reachable"*. Different predicates, and the handoff must
  say so. Wave 2 splits into three reviewable tasks. No extra wave.
- **Q2/Q3** — **`Topbar` is OUTSIDE** the content surface, under the legacy policy. It
  is a sibling of the marked subtree, not part of it. **Do not convert it, and do not
  exempt it by filename** — the gate must understand the marked JSX boundary, because a
  filename exception *"would encode an implementation accident rather than the owned
  surface."* The completion report states the seam explicitly.
- **Q4** — my inheritance reasoning is sound; fixed positioning changes visual
  placement, not DOM ancestry. But **no repo-wide `createPortal` ban** — instead the
  room gate emits a **portal inventory over the reachable graph**, failing closed on an
  unresolved destination and on a mutation that inserts a portal into a reachable leaf.
  *"This proves the relevant property instead of relying on a structurally green grep."*
- **Q5** — **my option (b) was rejected, and the reason is the good one:** without an
  outer policy, removing the room marker still yields the same warm colours inherited
  from `:root`, so the mutation would prove only that a marker string exists, not that
  it controls the palette. Define a faithful semantic snapshot (ground←artist ground,
  panel←card, panel-2←card2, ink←primary text, ink-2←secondary, ink-3←lavdim,
  border←hair, border-2←hairstrong) and apply both policies atomically. 42.2 must also
  decide the **warm** values of panel-2, ink-3 and border-2, since the room now has real
  consumers and the provisional cool carries can no longer pass as finished design.
- **Q6** — map by **rendered meaning, not token spelling.** Structural keys map
  mechanically; `lav`/`lavdim` need per-usage judgment. *"Do not preserve lavender merely
  because the old token was named lav, and do not flatten a real accent into muted
  text."* Per-usage decisions go in the inventory.
- **Q7** — **one inequality check is not enough, because two wrong colours still
  differ.** Each shared component needs: no legacy key in source · a computed check
  under legacy equal to its pre-port baseline · a computed check under warm equal to the
  decided value · a paired inequality per changing role · non-vacuity checks.
  `CollaboratorForm` sits on `CollaboratorPicker`'s conditional path, so exercise
  closed, open and add-new rather than only the trigger.
- **Q8** — **no public bench as a substitute for the real room.** A bench cannot show
  composition, responsive behaviour, overlay stacking or authenticated state. Wave 3
  ships an exact owner checklist against the authenticated room, with sanitised
  screenshots. If review has not happened, report *"Automated palette closure complete;
  owner visual verification pending"* — **do not mark the visual gate green from
  computed checks alone.**
- **CodeQL** — 42.2 is not blocked. Do not edit either file; preserve `MetadataStudio`'s
  appearance through the legacy policy **and prove it**; after both branches converge,
  rerun caller enumeration, reachability and dual-policy checks before closing.

## The gap this ruling has, created by my own incomplete prompt

I gave Codex a legacy vocabulary of five keys. **There are eleven**: `brandfuchsia`,
`brandindigo`, `card`, `card2`, `hair`, `hairstrong`, `ink`, `lav`, `lavdim`, `money`,
`money2`. So **Q6's mapping table is silent on `brandindigo`, which has 9 live usages in
the room's reachable set.** Recorded as an open decision in `42.2-CONTEXT.md` rather
than silently resolved.
