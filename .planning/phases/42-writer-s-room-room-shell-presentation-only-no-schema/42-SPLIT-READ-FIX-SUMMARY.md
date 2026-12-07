---
phase: 42
plan: SPLIT-READ-FIX
subsystem: catalogue / writer's room
tags: [splits, rights, guiding-line, closeout-blocker]
status: complete
dependency-graph:
  requires:
    - lib/catalogue/splits-io.ts (loadWorkSplits — unchanged, read only)
    - lib/catalogue/splits.ts (writersMissingFromSheet — unchanged, read only)
    - lib/catalogue/guiding-line.ts (resolveGuidingLine — unchanged, read only)
  provides:
    - "app/(artist)/vault/works/[workId]/page.tsx: a non-authoritative-safe
      GuidingLineSnapshot.writersMissingFromSheet and a corrected
      splitsStatus label"
  affects:
    - components/catalogue/WorkHeader.tsx (render contract pinned by test,
      not modified)
tech-stack:
  added: []
  patterns:
    - "treat a null accessor read as 'I don't know', never coerce it to an
      empty/default value that looks like a real answer"
key-files:
  created:
    - lib/catalogue/split-read-fix.test.ts
  modified:
    - "app/(artist)/vault/works/[workId]/page.tsx"
    - components/catalogue/WorkHeader.test.tsx
decisions:
  - "Fixed at the single call site in page.tsx, not by widening
    loadWorkSplits() or adding a sibling full-lifecycle accessor — both
    explicitly out of scope per the ruling."
metrics:
  duration: ~45m
  completed: 2026-12-07
---

# Phase 42 Plan SPLIT-READ-FIX: null living-draft read no longer invents an empty sheet Summary

Fixed the Writer's Room defect where a SIGNED (or pending/approved/e-sign-pending) split
sheet was reported to the songwriter as missing every one of their co-writers, because a
`null` read from the living-draft-only accessor was coerced to an empty array and then
treated as "the sheet has no parties."

## What Changed

**`app/(artist)/vault/works/[workId]/page.tsx`** — two changes, both at the two call sites
the ruling named:

1. **The missing-writers computation (was line 813).** `writersMissingFromSheet()` is now
   called only when `loadWorkSplits()` returned a non-null `splitsSheet`. When it returned
   `null` (no sheet, or `pending_approval`/`approved`/`esign_pending`/`executed`), the
   snapshot's `writersMissingFromSheet` field is `[]` directly — never computed against the
   already-empty `sheetParties` fallback. An empty missing-writers list means
   `resolveGuidingLine()` (`lib/catalogue/guiding-line.ts`, untouched) can never select the
   `splits` step, so no false nudge renders and `contributorIdentity` is never set on the
   returned step. `WorkPage.tsx`'s fired-cadence cookie write (`appendCookieValue(fired...)`,
   line ~782, a file this plan does not touch) is gated on exactly that `contributorIdentity`
   being present — so the false path structurally cannot consume the cadence slot. No change
   was needed in `WorkPage.tsx` to get this guarantee; it falls out of the snapshot never
   containing a `splits` candidate.

2. **The header status string (was line 966).** `splitsStatus` now reads `'No open draft'`
   instead of `'none'` for every case where `splitsSheet` is `null` — covering no-sheet,
   `pending_approval`, `approved`, `esign_pending`, and `executed` alike, which is exactly
   why that phrase (not "none") is correct: it is the one description true of all five cases
   without pretending to summarise the real lifecycle. The Sound Vault list card, which reads
   the full lifecycle through a separate query, is untouched and still correctly says
   "Executed" — the two labels coexist without contradiction, per the ruling.

**`components/catalogue/WorkHeader.tsx`** — **not modified.** It already renders
`splitsStatus` as an opaque string with no local branching (its own doc comment forbids
per-value logic there); the fix belongs at the source of the string, in page.tsx, not inside
the component. Confirmed by reading the full component and its existing doc comments before
deciding not to touch it.

**`lib/catalogue/splits-io.ts`, `lib/catalogue/splits.ts`, `lib/catalogue/guiding-line.ts`,
`components/catalogue/WorkPage.tsx`** — **not modified**, per the ruling's explicit scope.

## Tests — which of the five covers which behavior

All five live in `lib/catalogue/split-read-fix.test.ts` (new) and
`components/catalogue/WorkHeader.test.tsx` (extended), run against the real, unmodified
`writersMissingFromSheet()` and `resolveGuidingLine()`. `page.tsx` itself is not
unit-tested directly — no other `page.tsx` in this codebase has a test file, and it is
Supabase/cookies/next-headers integration glue, not a pure function. These tests instead
exercise the identical decision page.tsx now makes (`resolveMissingWriters()` in the test
file mirrors the `authoritativeMissingWriters` line in page.tsx verbatim), proving the logic
directly rather than by inference from reading the source.

1. **Living draft still computes missing writers and may produce a nudge (the must-succeed
   arm).** `split-read-fix.test.ts`, "a LIVING DRAFT with a real, empty party list still
   reports a missing writer" — asserts `writersMissingFromSheet` returns Ben AND that
   `resolveGuidingLine()` selects the `splits` step naming him. Proves the fix does not
   simply disable the feature.
2. **A null living-draft read produces NO missing-writer nudge.** `split-read-fix.test.ts`,
   "a NULL read ... reports nobody missing" and "a null read produces NO splits nudge, even
   though the same contributor would trigger one on a living draft" — same contributor
   (Ben), only the sheet-read outcome differs, confirming the fix is read-outcome-gated, not
   contributor-gated.
3. **The no-authoritative-read path does not consume cadence state.** `split-read-fix.test.ts`,
   "a null read never selects the splits step, so its contributorIdentity is never set" —
   asserts `step?.contributorIdentity` is `undefined` on the null-read path, which is the
   exact field `WorkPage.tsx`'s fired-cookie write is gated on; if it is never set, that
   write-site (owned by the sibling agent on this phase, not touched here) cannot fire.
4. **The header says "No open draft", never "none".** `WorkHeader.test.tsx`, "renders 'No
   open draft' verbatim when the caller passes it, never 'none'".
5. **Existing living statuses still render their actual status.** `WorkHeader.test.tsx`,
   "still renders a real living-draft status verbatim" — `draft` and `countered` both render
   unchanged, proving `'No open draft'` only replaces the null case and does not swallow real
   statuses.

## What Remains (later, separately-reviewed project)

- A full-lifecycle split accessor (covering `pending_approval`/`approved`/`esign_pending`/
  `executed`, not just the living draft) is explicitly deferred — this plan does not build
  it, per the ruling. Until it lands, the Writer's Room header cannot distinguish "signed"
  from "sent for approval" from "no sheet at all"; it can only say "no open draft" for all
  three. The Sound Vault list card already has the correct full-lifecycle read and is the
  reference for what that future accessor should look like.
- `writersMissingFromSheet` and the splits `GuidingLineStep` remain structurally unable to
  name a percentage (doctrine, unchanged) — this fix did not touch that boundary.

## Verification Gate

All five CI `validate` steps run clean on this change:

- `npm run security:migrations:verify` — PASS (migrations 214-218 unaffected, not touched)
- `npm run typecheck:strict` — clean, no errors
- `npm run lint` — clean, `--max-warnings=0`
- `npm test -- --runInBand` — 738 suites / 9544 tests passed (includes the 23 tests in the
  two files this plan added/extended, individually re-run and confirmed passing)
- `npm run audit:gate` — clean, no active deferrals

`npm run build` was intentionally not run, per instructions.

## Self-Check

- `lib/catalogue/split-read-fix.test.ts` — FOUND
- `app/(artist)/vault/works/[workId]/page.tsx` — FOUND, diff confirmed via `git show`
- `components/catalogue/WorkHeader.test.tsx` — FOUND, diff confirmed via `git show`
- Commit `cf3953c7` — FOUND in `git log`

## Self-Check: PASSED

---

## The residual gap in this fix's coverage, stated plainly

**The fix is two lines in `page.tsx` and neither is reachable by any test.**

- `:824` — `const authoritativeMissingWriters = splitsSheet ? writersMissingFromSheet(partyMembers, sheetParties) : []`
- `:989` — `const splitsStatus = splitsSheet?.status ?? 'No open draft'`

`lib/catalogue/split-read-fix.test.ts` imports and exercises the **real**
`writersMissingFromSheet()` and `resolveGuidingLine()` — not stubs — through the
same decision the page makes. So the *logic* is genuinely proven. What is **not**
proven is that `page.tsx` still makes that decision.

**Enumerated rather than assumed:** the repository contains **148** `app/**/page.tsx`
files and **0** page test files. Pages here are Supabase/cookies/headers integration
glue and nothing unit-tests them. This is a harness limitation, not an oversight in
this fix, and no cheaper correct option exists today.

**The concrete risk:** someone edits `:824` back to
`writersMissingFromSheet(partyMembers, sheetParties)` unconditionally, every test
still passes, and the false-nudge defect returns silently. The same applies to `:989`
reverting to `?? 'none'`.

**Deliberately NOT mitigated with a text lock.** A test asserting the ternary's
source text would pass whether or not the page still behaves — this repository has
shipped four structurally-green checks that enforced nothing, and adding a fifth to
cover a two-line regression risk trades a known gap for a false sense of coverage.

**The real mitigation is architectural and belongs to the later full-lifecycle
accessor work:** move the authoritative-or-not decision out of the page and into a
pure module that returns a discriminated result — *"living draft with authoritative
parties"* versus *"party knowledge unavailable"* — so the page cannot express the
wrong one. That accessor was specified by the Splits ruling and is already scoped as
separate work. This note is its first concrete requirement.
