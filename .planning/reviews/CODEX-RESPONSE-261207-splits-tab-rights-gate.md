# Codex response — the D-31 Splits gate: DEFER

**Received 2026-12-07.** Pair to `CODEX-PROMPT-261207-splits-tab-rights-gate.md`.
Archived verbatim per the standing rule.

**Verdict: DEFER the Splits tab from Phase 42. Plan 42-20 does not execute.**

**It found a defect chain the prompt missed**, and that chain is worse than the
header-chip contradiction the prompt led with. Verified independently against
source before recording — see "What I confirmed" below.

---

## The response as received

[Full text archived — see the conversation record. Key rulings reproduced below in
full so this file stands alone.]

### Ruling

The rights read's own logic supports deferral. A thin Splits tab would mostly
duplicate the existing roster section while inheriting incomplete data. Its only
meaningful potential addition — an accurate full-lifecycle status — requires a new,
rights-sensitive read model. That is not presentation-only work.

- Defer the Splits tab from Phase 42.
- Keep the six real tabs and the no-placeholder assertion.
- Drop Plan 42-20 from execution.
- Amend D-31/WRM-25 and the roadmap to record that the mandatory rights review
  **resulted in** deferral.
- Fix the existing Writer's Room split-state defect separately before closeout.

**"The rights review was a real gate, so 'defer' is a valid outcome — not a failure
to honor D-31."**

### HIGH — non-living sheets become a false "no sheet" state throughout the room

`loadWorkSplits()` admits only `draft` and `countered`. A sheet at
`pending_approval`, `approved`, `esign_pending` or `executed` is filtered out; the
page converts that absence into `splitsStatus = 'none'` and an **empty party
list**. The header says `Splits: none`. WorkRoster can say `Split sheet · Draft`
and `No writers on the sheet yet`. The Vault card reads the full lifecycle
independently and correctly says `Executed`.

**Broader than the header chip.**

### HIGH — the same filtered read generates a FALSE MISSING-WRITER NUDGE

1. An executed or in-signature sheet contains a contributor.
2. The narrow accessor returns null, producing `sheetParties = []`.
3. `writersMissingFromSheet()` now considers that contributor absent.
4. GuidingLine tells the user to add them to the sheet.
5. The action opens WorkRoster, which also thinks the sheet is empty.
6. The promotion route refuses — no living-draft sheet exists.
7. The false prompt records the contributor in the fired-cookie set and **can
   suppress a later legitimate nudge**.

> *"the product can make a false ownership claim, present an impossible action, and
> consume the once-per-contributor cadence on bad input."*

### MEDIUM — the deep link crosses a narrower access boundary

`/split-sheets/[id]` 404s for a room member who is neither initiator nor party.
Expose a deep link only where the server computed `canOpen = true`; never infer
sheet access from room membership. **Not a reason to weaken the detail page's
authorization.**

### On the read shape — do NOT widen `loadWorkSplits()`

It is deliberately a living-draft accessor used by writer-promotion and membership
**write** paths. Widening it changes every caller's contract from *"find the sheet
this route may redraft"* to *"find any legal record."* Add a **sibling read-only
accessor** instead, which must distinguish: no linked sheet · a living draft with
authoritative parties · a non-living sheet whose status is known · party details
unavailable to this viewer · a query failure. Typed status, never a loose string.
Fail closed on unknown statuses. **Never turn an error or restricted result into
`none`.**

**Multiple sheets need care:** `work_id` is indexed but **not unique**. A work may
hold an executed original plus a newer amendment draft, and a single scalar "latest
status" erases one of those truths.

**Frozen-sheet party identities are their own rights decision.** Migration 137
authorized the work-member service read specifically for the living draft. Showing
parties from executed or signature-stage documents is not covered by it.

### On honest labelling

Acceptable with the current accessor: `Working split sheet: Draft`,
`Working split sheet: Counter-proposal received`. When it returns null, **omit the
chip**.

Never say: `Splits: none` · `No sheet yet` · `Draft` · `No writers on the sheet`.

> *"The current read cannot distinguish 'no sheet exists' from 'a sheet exists
> beyond the living-draft lifecycle.' On a surface named Splits, an unscoped status
> word is worse than no status."*

### On the nudge cadence — a detail worth keeping

Third-party contributor prompts fire **once per contributor per work**. The owner's
first-person "add yourself" prompt is **intentionally exempt** from that fired-once
gate and persists until resolved or dismissed.

### Release gates

| gate | decision |
|---|---|
| Plan 42-20 code merge | **NO-GO** — deferred |
| Splits tab production deploy | **NO-GO** |
| Migration apply | not applicable — none authorized |
| Plan 42-19 approval | CONDITIONAL GO — amend the read first, then record `defer` |
| Phase 42 closeout | **NO-GO** until the lifecycle read defect is resolved or owner-accepted |

---

## What I confirmed before recording this

Codex's second HIGH finding is the serious one and the prompt did not contain it,
so every link was re-verified against source:

| link | evidence |
|---|---|
| the narrow filter | `lib/catalogue/splits-io.ts:64` — `.in('status', LIVING_DRAFT_STATUSES)` |
| the constant | `lib/split-sheets/lifecycle.ts:49` — `['draft','countered']` |
| **absence becomes emptiness** | `app/(artist)/vault/works/[workId]/page.tsx:485-486` — `splitsSheet?.parties.map(...) ?? []` |
| the empty list feeds the nudge | same file, `:813` — `writersMissingFromSheet(partyMembers, sheetParties)` |
| **an empty list means EVERYONE is missing** | `lib/catalogue/splits.ts:228-230` — `.filter(m => !parties.some(p => sameIdentity(p, m)))` is unconditionally true when `parties` is empty |

**All five hold.** On a song whose split sheet is signed, the product tells the
songwriter their co-writers are not on it.

**The `?? []` is the whole defect**, and it is the same shape as three other
problems found this session: an absence coerced into a value. Migration 233's
NULL-disarmed guard, migration 174's helpers answering "no" to every cross-user
question, and now a missing sheet becoming an empty one. In each case the code ran
cleanly and the answer was wrong.
