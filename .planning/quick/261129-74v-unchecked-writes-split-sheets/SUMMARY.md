---
quick_id: 261129-74v
slug: unchecked-writes-split-sheets
date: 2026-11-29
status: complete
---

# Summary: unchecked database writes in the split-sheet lifecycle

Six unchecked writes across four API routes, plus three in one component. Each
returned success over a write that may not have happened. Two of the four
routes left the sheet with no way out, and those two now have a recovery path,
not just an error code.

## Verified before changed

Every claim in the report was re-checked against `origin/main` at `605b96b5`
before any edit, per the Verification Gate's "a plan is only as true as its
claims about the code". All four confirmed. Three corrections, none of which
changed the fix:

- `SplitApprovalView.tsx` lives in `components/split-sheets/`, not
  `components/vault/`. Its `res.ok` check at `:492-495` is correct, which is
  the point: it was handed a 200.
- The mint-envelope line numbers named statement bodies; the statements begin
  one line earlier.
- The report's `saveTrack` correction was right, and provable rather than
  assumed: the file contains **zero** `useEffect`, `setTracks` has two call
  sites, `initialTracks` three references. So `router.refresh()` cannot revert
  a failed save.

## Two defects of the same class, found while verifying

- **`mint-envelope:551`** wrote each party's approval token in a loop,
  unchecked, and mailed a signing invite built from it. Identical to defect 4:
  a lost write mails a real link whose token is in no row.
- **`approve/[token]:182`** skipped the whole consensus block when the party
  re-read failed (`if (!partiesError && allParties)`) and still returned
  `ok: true`. Same outcome as the unchecked write beside it.

And a third in MetadataStudio, found by **enumerating** all six `await fetch`
in the file rather than trusting the reported list: **`saveRelease:191`**, same
shape, writing release-level rights (C-line, P-line, publisher, UPC, GRid).
The other three fetches were already checked.

## The recovery paths

Error codes alone would have left every already-stranded sheet stranded.

- **approve** now exempts an `approve` from an already-`approved` party from
  the already-used 410, so re-opening the link finishes the consensus flip.
  The party row is not rewritten (re-stamping `approved_at` would move the
  recorded time of an earlier decision) and the initiator gets no duplicate
  mail. `countered` stays gated: that is a change of position, not a retry.
- **void** gates on the ENVELOPE rather than on `split_sheets.status`, and
  adds a resume path for a void whose sheet reset never landed. Gating on the
  status had assumed the two always agree; mint's own unchecked write is
  exactly what makes them disagree, and the old gate then locked those sheets
  out of the only route that can withdraw a live envelope.
- **mint** fails loudly and does NOT complete the mint claim, so
  `claim_esign_mint` returns `reconcile` and refuses a second billable mint
  (migration 216), while the pending envelope stays available to void.

## Deviation from the brief, declared

The brief asked for a transactional RPC over sequential awaits, citing
migration 198. **No migration was added.** Migrations here are human-gated and
this session must not run `supabase db push`, so code calling an RPC that does
not exist yet fails 100% of the time on these four routes — strictly worse
than an intermittent unchecked write. Migration 224 has sat "CREATED; NOT
APPLIED" since 2026-09-13 for this reason. Every must-both-succeed pair was
instead made recoverable against the schema as it stands, which addresses the
actual harm. The atomic RPC remains the better end state and is recorded as a
follow-up rather than shipped half-wired.

## One hole I introduced and then closed

The void resume path, as first written, would have fired on a sheet whose
envelope was `'completing'` (migration 124's completion claim), walking a real
in-flight signature back to an editable draft. The pending lookup cannot see
that status. An explicit live-envelope probe now refuses with a 409, and the
test for it was proven to fail without the probe.

## Tests

`__tests__/split-sheet-unchecked-write-failures.test.ts`, 14 tests, node env.

**Each one was proven to bite.** Running the file against `origin/main` code:
**10 failed, 3 passed.** The 3 that pass pre-fix are deliberate: two
regression guards (a countered party still 410s, an executed document is never
withdrawn) and one must-succeed probe (two invites send when every write
lands) — because a file that only ever asserts refusals passes just as well
over a route that always 500s. The 14th, the live-envelope guard, was verified
by removing the guard and watching that one test and only that one fail.

## A fixture gap that was hiding the defect

`__tests__/adversarial-review-fixes.test.ts` has a test named *"updates a split
approval party only while approval_status is pending"* that went red. Its
`makeBuilder` double had no `then`, so a list read awaited directly resolved to
the BUILDER, making `data` and `error` both `undefined`. The old route read
that as an empty success, skipped the consensus flip, and returned 200 — so the
test passed while the `allParties` rows it carefully wired up were never
reachable. The fixture is now thenable and the test asserts what it claims to.
This is the `fixture_gap_masks_removed_gate` pattern: the fixture, not the
route, was keeping it green.

## Gate

Full CI `validate`, with the baseline captured on `origin/main` BEFORE any edit
and the failing-suite lists diffed rather than eyeballed:

| Step | Baseline | After |
|---|---|---|
| `security:migrations:verify` | PASS | PASS |
| `typecheck:strict` | 348 errors | **348** (all zod 4 `.guid()`, none in these files) |
| `lint --max-warnings=0` | clean | clean |
| `npm test` suites | 38 failed / 665 passed | 38 failed / 666 passed |
| `npm test` tests | 35 failed / 8622 passed | 35 failed / **8636** passed |
| `audit:gate` | clean | clean |

The failing-suite NAME LISTS were diffed and are **identical**: no suite newly
fails, none newly passes. The 38 are entirely the pre-existing zod 4 breakage
being fixed on `deps/zod-4`.

`npm run build` deliberately not run: it is not in CI's validate job and it
clobbers `.next` under a live dev server.

## For the owner

`INVENTORY.sql` — read-only, never executed from this session. Six queries
counting each failure mode in production, plus a one-line roll-up to run first.
It says what it cannot establish as well as what it can: section D cannot prove
an email was delivered (Resend holds that), and a zero anywhere means "nothing
to repair", not "this never happened" — a sheet the artist abandoned leaves no
trace in these shapes.

Repair is deliberately not scripted. A and B are now self-healing through the
product (the collaborator re-opens their link; the artist clicks Void again).
Section C is the one to look at first: a live billed DocuSeal envelope over an
editable sheet, which needs reconciling against the provider rather than a
database patch. Its `sheet_edited_after_mint` column is the serious case.

## Not done, and not claimed

- No transactional RPC (see Deviation above).
- No browser UAT. There is no jsdom, so the three MetadataStudio badges are
  covered by the type change and reasoning, not by an assertion.
- `send-for-approval` has **no freeze-boundary check at all** — it will reset
  approvals on an `esign_pending` or `executed` sheet if called directly. The
  UI only calls it when `gate.ok`, so it is not reachable through the product
  today. Out of scope here and flagged separately rather than folded in.
