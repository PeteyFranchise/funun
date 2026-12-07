# The Splits tab — a rights read

**Gate:** D-31 (owner, 2026-12-05). Splits ships as a tab in Phase 42 **on the condition that
this document exists and is approved before any Splits code is written.** `42-RESEARCH.md`'s own
recommendation was no tab at all (`42-RESEARCH.md:1839-1842`, Open Question 2, citing
`WriterRoomTabs.tsx`'s no-placeholder rule and the bench's own stub). D-31 overruled that
recommendation and attached this gate as the condition of the overrule — approving this document
is not a formality, it is the thing the research's objection was traded for.

This is a document, not a design. Every claim below carries a `file:line` against source read for
this document. Where a claim could not be confirmed, it is marked **UNVERIFIABLE** rather than
assumed — per `.claude/CLAUDE.md`'s standing rule that in a rights product an unverified claim is a
money bug, not a docs bug.

**The single fact that reshapes every answer below: a split-sheet view already exists inside this
exact room, today, and it already gets the SPLITS-DEFAULT RULE and the membership/ownership
distinction right.** `components/catalogue/WorkRoster.tsx`'s "Split sheet" section
(`WorkRoster.tsx:507-530`) renders writer names and DDEX/PRO designations with **no percentage
anywhere**, and its own header comment states the doctrine verbatim: *"being ON THE WORK and being
ON THE SPLITS are different facts... Nothing in this file renders a percentage input or a
percentage suggestion, anywhere (CAT-Q1a)"* (`WorkRoster.tsx:20-29`). `WorkRoster` is already
mounted in this room, at `WorkPage.tsx:1767-1778`. So the question this document actually answers
is narrower than "can a Splits tab exist safely" — it is **"what, if anything, does a seventh tab
add over the roster's existing Split sheet section, and can it add that without reopening a risk
the roster already closed."**

---

## 1. What is the authoritative record, and what is the tab?

**The table pair.** `split_sheets` / `split_sheet_parties`, confirmed live from
`lib/catalogue/splits-io.ts:60-77` (a direct query against both) and
`app/(artist)/split-sheets/[id]/page.tsx:36-48` (the full-record page's row types).

**The statuses, verbatim from the one place that enumerates them:**
`lib/split-sheets/lifecycle.ts:40-47`

| status | editable? | what the tab may show |
|---|---|---|
| `draft` | yes, freely (`LIVING_DRAFT_STATUSES`, `lifecycle.ts:49`) | names, designations, "Draft" |
| `countered` | yes, freely (also in `LIVING_DRAFT_STATUSES`) | names, designations, "Counter-proposal received" (exact word from `SplitSheetList.tsx:41`) |
| `pending_approval` | yes, but editing **resets consensus to draft** (`CONSENSUS_RESET_STATUSES`, `lifecycle.ts:52`, enforced in `assertEditable()` at `lifecycle.ts:102-105`) | "Awaiting approval" |
| `approved` | same consensus-reset rule as `pending_approval` | "Approved · preparing to sign" (`SplitSheetList.tsx:40`) |
| `esign_pending` | **no** — `assertEditable()` returns `ok: false` outright (`lifecycle.ts:93-99`); the only way out is the void route | "Awaiting signature" |
| `executed` | **no, ever** — `assertEditable()` returns `ok: false` (`lifecycle.ts:84-90`), and `isAllowedStatusTransition()` makes `executed` a dead end no PATCH can leave (`lifecycle.ts:142-143`) | "Executed," immutably |

**The two edge cases the plan names, confirmed:**

- **Consensus reset.** A party edit against `pending_approval` or `approved` does not merely
  *allow* the edit — `assertEditable()` returns `{ ok: true, resetsConsensus: true }`
  (`lifecycle.ts:102-105`), meaning the caller **must** walk the sheet back to draft and clear
  approvals. A tab that showed "Approved" and then quietly let an edit through without surfacing
  that the approval just evaporated would misstate the sheet's own state change.
- **Executed immutability.** Not a product preference — the module's own comment quotes the
  document's operative text: *"may not be modified or amended except by writing and signed by all
  Co-writers named above"* (`lifecycle.ts:12-14`). `isAllowedStatusTransition()` additionally blocks
  the back-door: nothing may PATCH an executed sheet back to `draft` and edit it that way
  (`lifecycle.ts:137-150`).

**The known limitation that changes the shape of every answer that follows.** The *only* query
this phase's catalogue code runs against `split_sheets` returns a sheet **only when its status is
in `LIVING_DRAFT_STATUSES`** — `loadWorkSplits()` filters `.in('status', LIVING_DRAFT_STATUSES)`
(`lib/catalogue/splits-io.ts:60-64`) and returns `null` for anything outside `draft`/`countered`,
including `executed`. This is not an oversight; it is written down at the one call site that
already consumes it:

> *"loadWorkSplits() only ever returns a LIVING-DRAFT sheet (status in 'draft'/'countered') — the
> one accessor this plan is told to use. A sheet this work's owner has since sent for approval or
> executed through the separate, pre-existing split-sheet flow elsewhere in the app reads here as
> 'none' rather than its real status. That is a known limitation of reusing the single 37.1
> accessor rather than adding a second read, not an oversight"*
> — `app/(artist)/vault/works/[workId]/page.tsx:958-966`

That comment sits directly above `const splitsStatus = splitsSheet?.status ?? 'none'`
(`page.tsx:966`), the exact value `WorkHeader`'s chip renders today (`WorkHeader.tsx:197`,
`Splits: {splitsStatus}`). **This is a label-integrity finding under the project skill's own
question** (*"does the label match the contents?"*): a chip reading "Splits: none" on a song whose
sheet is in fact `executed` tells the reader the opposite of the truth, in the one direction that
costs the most — understating that an agreement exists. It is a pre-existing defect in the header
chip, not something this plan introduces, but **a new Splits tab must not propagate it** by reusing
`loadWorkSplits()` as its only source of status without naming the gap. See §3 and §6.

---

## 2. What may the tab display, fact by fact?

For each candidate value, the surface that already owns it:

| fact | owning surface | column/source |
|---|---|---|
| Writer names on the living-draft sheet | `WorkRoster.tsx:507-530` (`writersOnSheet`) | `split_sheet_parties.name` via `loadWorkSplits()` (`splits-io.ts:79-85`) |
| Writer DDEX/PRO designation | `WorkRoster.tsx:524-526` | `split_sheet_parties.writer_designation` (same load) |
| Living-draft status word (`draft`/`countered`/"none") | `WorkHeader.tsx:197` | `splitsStatus` (`page.tsx:966`) — **carries the known limitation above** |
| Canonical status words across the FULL lifecycle | `SplitSheetList.tsx:37-44` (`STATUS_LABELS`) | not currently plumbed into the catalogue page at all — see UNVERIFIABLE below |
| Whether a person is currently "on the sheet" | `WorkRoster.tsx:96-97` (`isOnSheet`) | same living-draft-only load |
| Who is missing from the sheet (writers, not numbers) | `lib/catalogue/splits.ts:224-232` (`writersMissingFromSheet()`) | diary-derived `hasContributed` members minus current parties — **returns people, never a percentage, by construction** (no field on the return type carries one) |
| The full-lifecycle record (including executed, esign state) | `app/(artist)/split-sheets/[id]/page.tsx` | `split_sheets` + `split_sheet_parties`, gated on `isInitiator OR isParty` (`page.tsx:106-108`) |

**If no surface owns a fact, the tab does not invent it.** Two candidates fail this test and must
not appear:

- **A percentage, anywhere.** No surface in this room — `WorkHeader`, `WorkRoster`, or
  `GuidingLine` — ever renders a split percentage. `WorkHeader.tsx:38` says why in its own words:
  *"Deliberately just names — see the splits-chip comment below for why no number ever sits beside
  one."* A Splits tab is not exempt from a rule every sibling surface in the same room already
  enforces on itself.
- **A full-lifecycle status word, sourced from a query that structurally cannot see most of the
  lifecycle.** `loadWorkSplits()` is the *only* lifecycle-aware read this phase's code has used
  against `split_sheets` from the catalogue side (`splits-io.ts`'s own header: *"the ONE place this
  phase touches split_sheets / split_sheet_parties,"* `splits-io.ts:1-2`). Whether a second,
  broader read belongs in this tab is exactly what §4/§6 below have to settle, and it is NOT a
  presentation decision — it is new data access. **UNVERIFIABLE from this document alone:**
  whether extending `loadWorkSplits()` (or adding a sibling read) to report the real status for
  `pending_approval`/`approved`/`esign_pending`/`executed` sheets is in-scope for "presentation
  over existing data" or is itself the kind of change Task 2's options should weigh. I flag it
  rather than deciding it, because deciding it silently is exactly the failure mode this gate
  exists to prevent.

The standing rule this phase itself states for every tab, verified at its current location (the
plan's citation of `WorkPage.tsx:1513-1514` is stale — the file has grown since that line was
written; the rule is intact, just moved):

> *"A tab badge must never recompute a count a surface elsewhere already owns... this file's own
> job is only ever to read it, never to re-derive it."*
> — `components/catalogue/WorkPage.tsx:1600-1603`

A Splits tab built against this rule reads `writersOnSheet`/`splitsStatus`/
`writersMissingFromSheet()` — it does not recompute "who owns what" from `split_sheet_parties`
rows of its own, and it does not re-derive consensus state from a status string by hand (that is
exactly the `'status' === 'draft'` shortcut `splits.ts:30-33` warns a hand-rolled check would get
wrong).

---

## 3. What may it never assert?

### The SPLITS-DEFAULT RULE

Verbatim, `lib/catalogue/splits.ts:5-16`: splits default to **equal** shares — fifty-fifty for two
writers, even N-way for more — unless the writers decide otherwise. The system **never** proposes
contribution-based percentages. The diary is evidence writers *may* consult; it is never an input
this product converts into a percentage. There is deliberately **no function** in `splits.ts` that
accepts a contribution signal, and the comment calls adding one *"a doctrine violation, not a
feature request"* (`splits.ts:12-16`).

**What the tab does instead:** it never ranks, sorts, sizes, or visually weights a writer row by
anything that could read as contribution. The research's own framing for this risk is exact — a
layout can do by positioning what the code refuses to do by function. Concretely: if the tab lists
writers, the order must come from a neutral, already-decided key (creation order, alphabetical,
or the same order `WorkRoster` already renders them in) — never from word count, block count, or
any diary-derived signal. No bar, meter, or relative sizing renders beside a name, ever, matching
`WorkHeader.tsx:38-46`'s own standing rule for the identity chip.

### Membership is not ownership

Verbatim, `lib/catalogue/splits.ts:18-22` (Pitfall 3): being ON THE WORK and being ON THE SPLITS
are different facts. Membership grants access; the sheet grants ownership. "Nothing in this module
may be called from a code path that merely adds a work member."

**What the tab does instead:** it renders room members and split-sheet parties as two visually and
structurally separate groupings, exactly as `WorkRoster.tsx:507-513` already does, with the same
plain-words sentence doing the work rather than a color or icon alone: *"Room access and song
ownership stay separate"* (`WorkRoster.tsx:429`). A Splits tab must not collapse these into one
list under a single "Splits" heading — that is precisely the confusion `WorkRoster`'s two-grouping
layout exists to prevent (`WorkRoster.tsx:24-29`), and a tab that re-merged them would undo, in a
new surface, a separation this room already got right in an old one.

### A draft is not an agreement

The tab distinguishes a living draft from an executed sheet by **status word only**, using the
canonical labels already defined at `SplitSheetList.tsx:37-44` (`Draft`, `Awaiting approval`,
`Approved · preparing to sign`, `Counter-proposal received`, `Awaiting signature`, `Executed`) —
not a boolean, not a color alone, and never a word implying finality (`"agreed," "final," "set"`)
for anything short of `executed`. After a consensus reset (§1), the tab must show `Draft` again,
not the pre-reset status — showing a stale `Approved` after the sheet has structurally reset to
draft would assert an agreement that `assertEditable()` itself just revoked.

**The open gap this creates, stated plainly:** because `loadWorkSplits()` cannot see anything past
`draft`/`countered` (§1), a tab that uses only that accessor cannot correctly render `Approved`,
`Awaiting signature`, or `Executed` at all — it will show "none" or "Draft" for a song whose rights
are, in fact, settled and signed. That is worse than showing nothing, because it reads as an
answer. See §6 for the label-integrity conclusion and §4/the closing list for what this means for
scope.

### Totals

`validateApprovalTotal()` (`lib/split-sheets/approval.ts:46-50`) is the hundred-percent check the
server enforces on every write; `splits.ts:152-154` uses it as a runtime invariant specifically "so
a bug in the redraft math fails LOUD, not silently." **The tab does not display a total at all.**
No surface in this room currently sums and displays split percentages back to a human (`WorkHeader`
shows a status word, `WorkRoster` shows names with no number). If a future design wants a "100%
accounted for" confirmation chip, it must read a boolean the server already validated — never
re-sum client-side — but that is not a fact any current surface owns, so per §2's rule, this tab
does not invent one in this phase.

---

## 4. What does it offer to do?

**Recommendation: read-only.** The edit surface already exists and is already mounted in this
exact room — `WorkRoster`'s "Split sheet" section (`WorkRoster.tsx:507-574`), reachable today via
`scrollToRoster()` from the existing splits step in `GuidingLine` (`WorkPage.tsx:1508-1514`,
`handleGuidingLineDoIt`: `if (step.actionTarget === 'splits') scrollToRoster()`). The write path
behind that section is already named end to end:

`WorkRoster` → `POST /api/works/[workId]/members/[memberId]/promote` → `planWriterPromotion()`
(`lib/catalogue/splits.ts:176-189`) → `loadWorkSplits()` + `applyWorkSplits()`
(`lib/catalogue/splits-io.ts`, confirmed wired at
`app/api/works/[workId]/members/[memberId]/promote/route.ts:4-5,102,116,127`) → the server-enforced
`replace_split_sheet_parties_transactional` RPC.

A Splits tab that duplicated this editing surface would be a second place the same mutation can be
triggered from, which is new surface area on the one write path this plan is told to treat as
read-only presentation, not a wiring job. **If it offers an edit, every write still goes through
that exact route — it does not call `planWriterPromotion()`/`applyWorkSplits()` directly, and it
does not bypass the living-draft gate** (`splits.ts:92-113`, `livingDraftGate()`) **or
`assertEditable()`.**

**Where the edit lives, and how the tab gets the person there:** a "Manage on the roster" (or
equivalent) action that scrolls to and opens `WorkRoster`'s Split sheet section — the same
`scrollToRoster()` call the splits guiding-line step already uses. This reuses, rather than
forks, the one existing entry point.

**A access gap to flag, not silently route around:** for the *full* record — the one reachable at
`/split-sheets/[id]` — the page itself enforces `isInitiator OR isParty` and 404s everyone else
(`app/(artist)/split-sheets/[id]/page.tsx:104-108`). If the tab ever deep-links to that page (e.g.
to view an executed sheet `loadWorkSplits()` cannot see), it must do so only when the viewer can
actually reach it — a room member present but not yet promoted to writer would hit a 404, which
reads as a broken link rather than as the access rule it actually is. **UNVERIFIABLE:** whether
every room member who can see the Splits tab is, in every case, also a party-or-initiator on the
sheet it would link to. Promotion (`WorkRoster`) is required to become a party; presence in the
room is not. This gap needs the tab to either omit the deep link for non-parties or phrase its
absence honestly ("ask the sheet's owner to add you"), not assume the two sets coincide.

---

## 5. The nudge boundary

The NUDGE-CADENCE RULE — fires once per new contributor per song, never per edit — is not a rule
this plan would be implementing fresh; it is a rule `GuidingLine` already enforces, fully, today:

- `writersMissingFromSheet()` (`lib/catalogue/splits.ts:224-232`) is the predicate — it returns
  work members who have contributed (per the diary) and are absent from the sheet, as **people**,
  with no percentage field anywhere on the return type.
- `resolveSplitsStep()` (`lib/catalogue/guiding-line.ts:109-145`) consumes it, gated by
  `splitsNudgeFiredFor` (fired-once-per-contributor, `guiding-line.ts:83,135`) and
  `dismissedStepKeys` namespaced per contributor as `splits:${identityKey}`
  (`guiding-line.ts:80-82,138`).
- The design rule for the surface rendering it is explicit: *"the line rotates through the song's
  single most important next step, never stacks, and is absent when nothing is needed"*
  (`components/catalogue/GuidingLine.tsx:4-6`).

**What the tab does:** if it renders a missing-writer prompt at all, it reads the same
`writersMissingFromSheet()` output the guiding line already resolves from — it does not call a
second detector, maintain its own fired-for set, or dismiss independently of
`dismissedStepKeys`/`splitsNudgeFiredFor`. The safer, and recommended, choice: **the tab does not
render its own nudge at all.** `GuidingLine` already owns the single most-visible nudge slot in the
room (`WorkPage.tsx:1807-1813`, rendered once, directly below the hero/composer); a second rendering
of the same missing-writer fact inside a tab most people will not have open is not a second nudge
channel in the cadence sense (it would never re-fire), but it is a second *place* the same fact is
asserted, and it drifts the moment the two surfaces compute it differently. If the tab needs to
acknowledge missing writers at all, it should link to the same roster section the guiding line's
"Do it" action already opens, not restate the list.

---

## 6. Label integrity, walked

Running every label the tab would render through the skill's question — *does the name assert more
than the data carries?*

| label | what it would assert | what makes it true, or the finding |
|---|---|---|
| "Splits" (tab heading) | nothing on its own — a noun, not a claim | fine as a tab name; the risk is entirely in what renders under it |
| A status chip reading "none" | no split sheet exists for this song | **FALSE for a song with an `executed`, `esign_pending`, `approved`, or `pending_approval` sheet** — confirmed defect, inherited from `page.tsx:966`'s own documented limitation (§1). This is the same defect shape the skill's own two production instances describe: a value that is populated, renders cleanly, and reads as an answer, while the write/read path behind it cannot see most of the states it claims to summarize. **The tab must not render this chip unmodified.** Either the underlying read is widened to say "status not visible here — view full record" for anything outside the living-draft states, or the chip is relabeled to something true of what it actually checked (e.g., "No open draft" rather than "none"). |
| A status chip reading "Draft" / "Countered" | the sheet is in that living-draft state | **true** — `loadWorkSplits()` only ever returns a sheet when its status is in that set, so a non-null result's status word is accurate for those two states |
| Writer name + designation, no percentage | this person is named on the sheet with this role, and nothing about what they're owed | **true**, and matches `WorkRoster.tsx:524-526`'s own rendering exactly |
| A "writers missing" list, if rendered | these contributors have written something and are not yet on the sheet | **true**, provided it is read verbatim from `writersMissingFromSheet()` and not filtered/reordered by anything resembling contribution weight (§3) |
| Any percentage, chip, or bar | this is what someone is owed | **never true from this surface** — no function in this module computes an owed share from anything but equal division, and no caller supplies one |
| An edit affordance labeled "Edit splits" that only scrolls to the roster | this tab can change the sheet | arguably overclaims if the control visually suggests an inline editor; label it as navigation ("Manage on the roster") rather than as an action the tab itself performs |

---

## 7. The diary's accent

`DIARY_KIND_ACCENT.sheet` is `'money'` (`lib/catalogue/diary.ts:104`) — the token Decision 4 of
`.planning/deliberations/2026-12-05-d9-becomes-the-app-palette.md` retires app-wide in Phase 42.1
(per this file's own comment at `diary.ts` and the parallel-map rationale below; the deliberation
file itself was not re-read line-for-line for this document — the retirement is taken on the
stream module's own citation of it, which is internally consistent with D-27).

The Room's stream rendering already does **not** use `DIARY_KIND_ACCENT` for this purpose. D-27's
own parallel map (`lib/catalogue/room-stream.ts:154-177`) re-points a `sheet`-kind row at the
**PEOPLE** accent (`d9ac2`), explicitly: `D9_PEOPLE_KINDS = new Set(['roster', 'sheet'])`
(`room-stream.ts:177`). The module's comment is explicit about why a parallel map exists rather
than editing `DIARY_KIND_ACCENT` in place — Phase 42.1 hasn't run, the Diary tab must keep
rendering from the old map unchanged in this phase, and a test locks that:
`DIARY_KIND_ACCENT.sheet is unchanged — the Diary tab keeps rendering its own map` /
`expect(DIARY_KIND_ACCENT.sheet).toBe('money')` (`room-stream.test.ts:220-221`).

**What the Splits tab's own accents must do:** follow the same semantic the stream already
adopted — a splits-related element reads as **PEOPLE** (`d9ac2`), matching `WorkRoster`'s own
split-sheet chips, which already use `text-d9ac2`/`bg-d9ac2` (`WorkRoster.tsx:521`) — never the
retired `money` token name, and never a fresh third accent invented for this one tab. This is
consistent, not coincidental: the tab is showing the same "who owns this" fact the roster's chips
and the stream's `sheet`-kind rows already show, so it should carry the same accent they do.

---

## What the tab ships with, what it does not, and what it must never do

**Ships with, if approved as read:**
- A status word for the living-draft states only (`Draft`, `Counter-proposal received`), sourced
  from the same `splitsStatus`/`loadWorkSplits()` read `WorkHeader` and `WorkRoster` already use.
- Writer names and DDEX/PRO designations, sourced from the same party list `WorkRoster` already
  renders — no new read, no percentage, ever.
- The PEOPLE accent (`d9ac2`), matching the stream's D-27 treatment of `sheet`-kind rows and
  `WorkRoster`'s existing chip color.
- A navigation affordance to `WorkRoster`'s Split sheet section (reusing `scrollToRoster()`), not
  an inline editor.

**Does not ship, in this phase:**
- Any status word for `pending_approval`, `approved`, `esign_pending`, or `executed` — the only
  accessor this phase's catalogue code has access to (`loadWorkSplits()`) structurally cannot see
  those states, and showing "none" in their place is a confirmed label-integrity defect (§6), not
  a style choice. Closing this gap means either widening the read (a data-access change, which
  this document flags but does not authorize) or being honest in the UI that status is unknown
  past the living draft.
- A deep link to `/split-sheets/[id]` for any viewer who has not been confirmed as that sheet's
  initiator or a party — the page 404s them today (`split-sheets/[id]/page.tsx:106-108`), and a
  tab that links there for every room member would produce broken-looking links for some of them.
- A second missing-writer nudge. If the fact needs stating at all, it reads `GuidingLine`'s own
  resolved state rather than recomputing or re-firing it.
- Any total, sum, or "100% accounted for" confirmation — no current surface owns that fact as
  something safe to show a reader.

**Must never do, now or later, without a doctrine change at the source:**
- Show, imply, or let layout suggest a percentage next to a name.
- Order, size, or otherwise rank writers by anything resembling contribution.
- Merge "on the work" and "on the sheet" into one list or one visual group.
- Let an edit bypass `planWriterPromotion()`/`planWriterRemoval()`/`applyWorkSplits()`, the living-
  draft gate, or `assertEditable()`'s consensus-reset and executed-immutability rules.
- Render a status word implying agreement (`Approved`, `Executed`, or similar) for a sheet whose
  consensus has just been reset to draft by an edit.

---

## What the owner is being asked to approve

1. **Ship the tab as a thin, read-only index entry** that mirrors `WorkRoster`'s existing Split
   sheet section (names, designations, living-draft-only status word) and links out to that
   section for any edit — adding no new read, no new write, and no percentage anywhere.
2. **Accept that the status word is incomplete** for any sheet past `draft`/`countered` (it will
   read as "none" or be omitted rather than showing `Approved`/`Executed`) unless a follow-on plan
   widens `loadWorkSplits()` or adds a sibling read — that widening is explicitly **not** authorized
   by this document and would need its own review given it touches the one table pair
   `lib/catalogue/splits-io.ts` was written specifically to keep narrow.
3. **Accept the deep-link gap**: the tab will not link to `/split-sheets/[id]` for every viewer,
   because that page 404s a room member who is present but not yet a party on the sheet.
4. **Confirm the nudge boundary**: no second missing-writer prompt in the tab; `GuidingLine` keeps
   the one nudge slot.
5. **Or: defer the tab out of Phase 42**, on the grounds `42-RESEARCH.md` originally gave — `
   WorkRoster`'s existing Split sheet section already shows the room everything this tab would
   show, so a seventh tab's marginal value is an index entry, not new information, and the one
   thing a new tab *could* add (the full lifecycle status) is exactly the thing this document
   says is not safe to add as presentation-only work.
