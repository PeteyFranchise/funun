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

**CORRECTION (2026-11-29, during the four-defect fix pass on this branch).**
The table below originally reported `typecheck:strict 348 errors (all zod 4
.guid())` and `38 failed suites ... entirely the pre-existing zod 4 breakage
being fixed on deps/zod-4`, and called the commit it measured against,
`605b96b5`, "origin/main". **All three of those were wrong**, and the
mistake is left in place above (in "Verified before changed") rather than
rewritten over, so the record of what was believed shows what actually
happened — only this table and the two sentences under it are corrected.

- `605b96b5` is the merge BASE this branch forked from, not `origin/main`.
  `origin/main` is `ea2d76b3` (and by 2026-11-29 has moved further, through
  PR #221 and PR #223).
- zod 4 is not "being fixed on `deps/zod-4`" — it is **already merged**, via
  PR #215 at `09fa4fd3`. There is no outstanding zod-4 migration to land.
- Main is, and was, green. `validate` is `success` on `ea2d76b3`, `0c96f4f7`,
  and `a392c174`.

**Root cause of the wrong numbers:** the measurement that produced 348/38 ran
inside a Claude Code worktree
(`.claude/worktrees/charming-neumann-dfdeb0`) that has no `node_modules` of
its own and resolves `require`/`import` up to the repo root's install — which
at measurement time held **zod 3**, not the zod 4 this codebase's
`.guid()`/`.email()` call sites require (zod 4 shipped in PR #215, the same
`node_modules` a sibling worktree had already moved past). Every one of the
348 typecheck errors and all 38 "failed" suites were that single stale
dependency, misread as 38 pre-existing failures on a deps branch that had
actually already landed.

**Real numbers**, measured 2026-11-29 in a clean worktree
(`/private/tmp/funun-ssfix`, confirmed on zod 4 via
`typeof require('zod').guid === 'function'`) with this branch merged onto
`origin/main` at `ea2d76b3`:

| Step | Result |
|---|---|
| `security:migrations:verify` | PASS |
| `typecheck:strict` | **0 errors** |
| `lint --max-warnings=0` | **0 warnings** |
| `npm test -- --runInBand` | **706 suites / 9123 tests, all passing** |
| `audit:gate` | clean (no active deferrals) |

No suite fails. There was never a pre-existing zod-4 breakage to diff
against — that framing was itself downstream of the contaminated worktree.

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
database patch.

**CORRECTION (2026-11-29).** Section C's column used to be named
`sheet_edited_after_mint` and computed as `(s.updated_at > e.created_at)`.
That was wrong on every row, always: `split_sheets.updated_at` is never
maintained anywhere in this schema (no `BEFORE UPDATE` trigger is ever
attached to `split_sheets`, and no application write sets the column), so the
comparison always evaluated to `false` — a named signal that nothing actually
checked, the exact defect class CLAUDE.md's label-integrity note calls out.
The column is now `identity_changed_after_mint` and compares each party's
CURRENT `legal_name`/`pro`/`ipi`/`publishing_designee`/`administrator`
against the identities captured in `esign_envelopes.party_identity_snapshot`
at mint time — real evidence, not a timestamp nobody writes. `NULL` means no
snapshot exists to compare against (read as unknown, not false); `TRUE` is
the serious case.

## A fifth defect found after this task shipped, fixed in the same branch

**2026-11-29.** The approval-retry exemption described above under "The
recovery paths" — letting an `approve` POST from an already-`approved` party
re-run the consensus flip — had no sheet-status check of its own. On a sheet
that had moved PAST `approved` into `esign_pending` or `executed`, the exact
same request shape (party row already `approved`, every party already
`approved`) reached the `allApproved` branch and re-issued `UPDATE
split_sheets SET status = 'approved'` over a MINTED OR SIGNED document —
unfreezing it. `app/api/approve/[token]/route.ts` now calls
`assertEditable(sheet.status, false)` for both the approve and counter paths
before the already-used guard runs, refusing with 409 on `esign_pending` or
`executed`. Six new tests in
`__tests__/split-sheet-unchecked-write-failures.test.ts`: a must-fail case
per frozen status for both approve and counter, plus must-succeed partners
on `pending_approval` and `draft` sheets — a refusal-only test proves
nothing. Mutation-verified: removing the gate makes the four must-fail
tests fail and only those four; restored, all 20 pass.

## Not done, and not claimed

- No transactional RPC (see Deviation above).
- No browser UAT. There is no jsdom, so the three MetadataStudio badges are
  covered by the type change and reasoning, not by an assertion.
- `send-for-approval` has **no freeze-boundary check at all** — it will reset
  approvals on an `esign_pending` or `executed` sheet if called directly. The
  UI only calls it when `gate.ok`, so it is not reachable through the product
  today. Out of scope here and flagged separately rather than folded in.
