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

---

# The ruling as received, verbatim

**Appended 2026-12-14.** Everything above is my summary of this ruling, written when it
arrived. The owner re-pasted the ruling, and a reader could not previously tell Codex's
words from my paraphrase of them — so the source text is recorded here. **Nothing below
changed any decision; every item was already incorporated as D-1 through D-12 on
2026-12-11.** Verified on re-paste: all eight Q5 mappings and the ownership statement are
present in `42.2-CONTEXT.md`.

```
RULING — Phase 42.2 discuss decisions

One factual correction first: the bare fragment is in
app/(artist)/vault/works/[workId]/page.tsx, not WorkPage.tsx. WorkPage already returns
a div. The route also already contains the correct scope boundary:

  <Topbar ... />
  <div className="mx-auto max-w-5xl ...">
    ...origin strip...
    <WorkPage ... />
  </div>

Put the warm policy marker on that existing content div. Do not add another wrapper and
do not put markers on individual children.

Q1 — Finding 1 changes the task list, not the phase

Keep Phase 42.2 and its four-wave structure.

The new inventory corrects 42.1 rather than invalidating the phase. The old five-file
list answered "which known components remain unported." The new enumeration answers
"which legacy consumers are reachable from the route." Those are different predicates,
and the committed handoff must say so explicitly.

Of the nine files, Topbar is deliberately outside the claimed content boundary. The
other eight belong to the content closure set.

Expand wave 2 into three reviewable tasks:

1. Port the route-owned origin markup and SongPassportPanel.
2. Port CopyLyricMenu, MicroReactionBar and TakeMarkerExport.
3. Convert LearnWhy, CollaboratorPicker and its nested CollaboratorForm to canonical
   consumers, proved under both policies.

No additional wave is needed.

Q2 and Q3 — Topbar is outside the content surface

Topbar is shared artist chrome for this phase. It is rendered by the route, but it is a
sibling of the marked content subtree, not part of the surface 42.2 claims to close.

The ownership statement is:

- Artist navigation and global header: outside 42.2.
- Writer's Room Topbar: outside 42.2 and under the legacy artist policy.
- Existing max-w-5xl content div: inside the warm policy.
- Origin strip and WorkPage: inside.
- Fixed overlays rendered inside that subtree: inside.
- Portals: none today; any future portal requires explicit classification.

Do not convert Topbar in 42.2. Do not exempt it by filename from a module-wide scan.
The closure gate must understand the marked JSX boundary. A filename exception would
encode an implementation accident rather than the owned surface.

The completion report must state:

  "Writer's Room content subtree and its in-tree overlays complete. Artist shell,
   global header and Writer's Room Topbar excluded."

Q4 — Fixed overlays inherit correctly; guard portals per surface

The reasoning is correct. Fixed positioning changes visual placement, not DOM ancestry.
A fixed overlay below the content marker inherits its custom properties.

Do not impose a repository-wide createPortal ban. Instead, make the room gate produce a
portal inventory over the reachable content graph:

- Today it reports zero portal escapes.
- A reachable createPortal call or known portal primitive fails until its destination
  root and palette policy are classified.
- A portal in an unreachable route does not fail the room gate.
- An unresolved portal destination fails closed.
- A mutation that inserts a portal into a reachable leaf must trigger a named failure.

This proves the relevant property instead of relying on a structurally green grep.

Q5 — Define and apply a real legacy artist policy

Choose a faithful semantic snapshot of today's artist palette. Do not leave the artist
boundary empty and rely on the warm root values.

At minimum, preserve:

- ground from the current artist ground
- panel from card
- panel-2 from card-2
- ink from current primary artist text
- ink-2 from current secondary text
- ink-3 from lav-dim
- border from hair
- border-2 from hairstrong

Semantic accents and status roles retain their current resolved values unless research
finds a genuine legacy artist authority for them. Do not invent mappings merely to fill
the table.

The policy must declare the complete contract, record provenance and have computed
baseline checks. It overrides canonical variables only; it does not repoint or delete
the legacy root variables or literal Tailwind definitions.

Option (b) is insufficient. Without an outer policy, removing the room marker can still
produce the same warm colours inherited from :root. The mutation would prove only that
a marker string exists, not that the marker controls the palette.

Apply the outer legacy policy and inner warm policy atomically.

Phase 42.2 must also settle the warm values of panel-2, ink-3 and border-2. The room now
has real consumers for those roles, so the provisional cool carries can no longer be
mistaken for finished warm design. Decide the warm steps on the rendered bench; retain
the cited cool values in the legacy policy.

Q6 — Map by rendered meaning, not old token spelling

These mappings are normally structural:

- card used as a base surface → panel
- card2 used as a raised surface → panel-2
- hair used as a quiet boundary → border
- hairstrong used as emphasis → border-2

Lav and lavdim require per-usage judgment:

- primary readable copy → ink
- secondary copy → ink-2
- tertiary, placeholder or subdued metadata → ink-3
- neutral translucent hover fill → the appropriate ink role with an alpha
- action or person accent → doing or people
- state communication → the corresponding status role

Most current text-lav and text-lavdim uses appear to express hierarchy, while bg-lav/10
appears to be a neutral hover fill. Confirm each from its rendered purpose. Do not
preserve lavender merely because the old token was named lav, and do not flatten a real
accent into muted text.

Where one legacy key maps to multiple roles, record the per-usage decisions in the
inventory.

Q7 — Prove equality under both policies, then inequality

One inequality check is not enough. Two incorrect colours can still differ.

For each shared component family, require:

1. A rendered or source assertion that it uses canonical theme roles and contains no
   legacy palette key.
2. A named computed check under the legacy artist policy equal to its pre-port baseline.
3. A named computed check under the warm room policy equal to the decided warm value.
4. A paired inequality assertion for each role expected to change.
5. Non-vacuity checks proving the selectors and computed values exist.

CollaboratorForm is part of CollaboratorPicker's conditional path. Exercise the picker's
closed, open and add-new states rather than proving only its trigger.

These checks belong in the standalone token verifier. Component markup may be
server-rendered and inserted into separate policy documents; Jest does not need to
become the computed-style harness.

Q8 — Real authenticated review is the visual evidence

Do not ship a public bench route as a substitute for reviewing the actual room. A bench
can demonstrate isolated components, but not composition, responsive behavior, overlay
stacking or authenticated states.

Wave 3 should provide an exact owner checklist for the authenticated room covering:

- populated and empty rooms
- desktop and narrow viewport
- collaborator picker closed, open and add-new
- LearnWhy open
- copy menu and reaction chooser open
- marker export controls
- Song Passport modal
- another representative fixed overlay
- the intentional Topbar-to-content policy seam

Use sanitized screenshots where practical. The repository is public, so do not commit
real song names, collaborator identities, email addresses or other private information.

If authenticated review has not occurred, report:

  "Automated palette closure complete; owner visual verification pending."

Do not mark the visual gate green from computed checks alone. A temporary local fixture
may supplement owner review, but it is not acceptance evidence for the complete room.

CodeQL coordination

Phase 42.2 is not blocked by the MetadataStudio and TrackList remediation:

- Do not edit either file in 42.2.
- CollaboratorPicker may be converted without caller edits.
- Preserve MetadataStudio's appearance through the legacy artist policy and prove it.
- After both branches converge, rerun caller enumeration, reachability and dual-policy
  checks before closing 42.2.
- If CodeQL changes the import graph or CollaboratorPicker ownership, classify the
  difference rather than reusing the earlier count.

Typography remains deferred. No typeface work belongs in this phase. No new user-facing
copy is required by these decisions.
```
