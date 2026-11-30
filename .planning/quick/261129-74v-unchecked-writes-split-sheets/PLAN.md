---
quick_id: 261129-74v
slug: unchecked-writes-split-sheets
date: 2026-11-29
status: planned
---

# Quick task: unchecked database writes in the split-sheet lifecycle

Four split-sheet API routes return success after a database write whose error
is never destructured. Two strand the sheet with no way out. Reported by an
audit; every claim below was re-verified against `origin/main` at `605b96b5`
before this plan was written, with a `file:line` for each.

## What was verified, and what the report got wrong

| # | Claim | Verdict |
|---|-------|---------|
| 1 | `approve/[token]/route.ts` sheet flip unchecked, 410 blocks retry | CONFIRMED at `:185-188`, `:191-194`, `:237`; the 410 is `:154-157`; the party flip at `:161-167` IS checked |
| 2 | `void/route.ts:119` unchecked, response reports unpersisted status | CONFIRMED; `sheetStatus` at `:125`; retry 404s at `:79-80` |
| 3 | `mint-envelope/route.ts` three unchecked writes past the freeze boundary | CONFIRMED at `:510-513`, `:514`, `:516-519`; every write above (`:271`, `:365`, `:430`, `:458`, `:485`) IS checked; the "no failure window" comment is `:506` |
| 4 | `send-for-approval/route.ts` token loop + sheet flip unchecked, emails sent regardless | CONFIRMED at `:78-85`, `:89-92`; URL built from the in-memory map at `:114`; unconditional ok at `:137` |
| 5 | `MetadataStudio.tsx:862` `saveFieldToProfile` prints "Saved" over a 500 | CONFIRMED; unchecked fetch `:867-871`, badge `:872`, the comment it contradicts `:879` |
| 6 | `MetadataStudio.tsx:232` `saveTrack`, typed values do not revert | CONFIRMED; `tracks` seeded once at `:133`, and the file contains **zero** `useEffect` (enumerated: `setTracks` has 2 call sites, `initialTracks` 3 references) |

Two corrections to the report, neither of which changes the fix:

- `SplitApprovalView.tsx` is at `components/split-sheets/`, not `components/vault/`.
  Its `res.ok` check is at `:492-495` and is correct, which is the point: it is
  handed a 200.
- The report's line numbers for mint-envelope name the statement bodies
  (`:511`/`:514`/`:517`); the statements start at `:510`/`:514`/`:516`.

Two further defects of the same class, found while verifying and fixed here
because they sit in routes this task already opens:

- **`mint-envelope:551-554`** writes each party's approval token inside a loop,
  unchecked, and `:568` mails a signing invite built from it. Identical in shape
  to defect 4: a lost write mails a real link whose token is in no database row.
- **`approve/[token]:182`** skips the entire consensus block when the party
  re-read fails (`if (!partiesError && allParties)`) and still returns
  `ok: true`. Same outcome as the unchecked flip beside it.

## Decision: no new migration, and why

The brief says to prefer a transactional RPC over sequential awaits, citing
migration 198. **This plan does not add one, deliberately.**

Migrations in this repo are human-gated: the owner pushes them, and this session
must not run `supabase db push`. Code that calls an RPC which does not exist yet
fails **100%** of the time on these four routes, which is strictly worse than an
intermittent unchecked write. Migration 224 has sat "CREATED; NOT APPLIED" since
2026-09-13 for exactly this reason.

Every must-both-succeed pair here can be made **recoverable** against the schema
as it stands, and irrecoverability is the actual harm in the report. So each pair
gets: the error checked, a real status, and a retry that finishes the job. The
atomic RPC remains the better end state and is recorded as a follow-up rather
than shipped half-wired.

## Tasks

- **T1 — `app/api/approve/[token]/route.ts`.** Check both consensus writes and
  the `partiesError` re-read; check the counter path's sheet write. Exempt an
  `approve` from an already-`approved` party from the 410 so the consensus flip
  is retryable, skipping the party write (re-stamping `approved_at` would move
  the recorded time of an earlier decision) and the two best-effort side effects
  (no duplicate initiator email on replay). `countered` stays gated: flipping a
  counter-proposal to an approval is a change of position, not a retry.

- **T2 — `app/api/split-sheets/[id]/void/route.ts`.** Check the sheet reset.
  Replace the `status !== 'esign_pending'` gate with an `executed`-only refusal
  and let the envelope decide, because the mint route's own unchecked write can
  leave a live envelope on a sheet still reading `approved`/`draft` — the old
  gate locked those sheets out of the only route that can withdraw the envelope.
  Add a resume path: no pending envelope, sheet still `esign_pending`, a voided
  envelope on record, so re-apply the reset.

- **T3 — `app/api/split-sheets/[id]/mint-envelope/route.ts`.** Check the fast-lane
  backfill and the sheet advance (one write; both branches set `esign_pending`).
  On failure return 500 and do **not** complete the mint claim, so
  `claim_esign_mint` returns `reconcile` and blocks a second billable mint
  (migration 216), while the pending envelope row stays available to T2's void.
  Check the in-loop token write and withhold that party's invite rather than
  mailing a dead link; never abort the mint, which is already spent (T-17-33).

- **T4 — `app/api/split-sheets/[id]/send-for-approval/route.ts`.** Check each
  token write and the sheet flip, failing before a single email goes out. Record
  each token in the map only after its write succeeds.

- **T5 — `components/vault/MetadataStudio.tsx`.** `savedState` becomes
  `'saved' | 'failed'`; `saveFieldToProfile` checks `res.ok` (a 500 resolves and
  never reaches the `catch`) and shows the failure. `saveTrack` checks `res.ok`
  and gets the error state the component did not have. Delete the
  "silently ignore save failure" comment, which describes a policy the badge
  did not deliver.

- **T6 — tests.** Fault-injection route tests in the established mocked-Supabase
  style of `__tests__/approve-token-identity-action.test.ts` (which already has a
  `failUpdateTable` hook). Node env, no rendering: there is no jsdom, so T5 is
  covered by reasoning and the type change, not by an assertion.

- **T7 — owner inventory query** for sheets already stranded in production.
  Read-only SQL, for the owner to run. Never executed from this session.

## Gate

Full CI `validate` per `.claude/CLAUDE.md`. Baseline on `origin/main` recorded
before any edit: **348 type errors** (all `zod` 4 `.guid()`, none in these six
files) and the four relevant suites green at 35 tests. The delta is what matters.
