# CODEX RESPONSE — 2026-11-29 — split-sheet scope and project-level attachment

Paired with `CODEX-PROMPT-261129-split-sheets-are-per-song.md`. **NOT COMMITTED.**

## Verdict

**The owner's rule is sound as NEW doctrine. It is NOT an accurate description of the repository
today.** Project-level attachment is a live, supported, currently-DEFAULT path, not legacy residue.

## The finding that matters most, verified independently after reading the ruling

Both attach surfaces INITIALISE to whole-release:

    components/split-sheets/AttachSheetPanel.tsx:50   useState<string>(WHOLE_RELEASE)
    components/vault/LinkSplitSheet.tsx:59            useState<string>(WHOLE_RELEASE)

and both render the option as "This covers the whole release"
(`AttachSheetPanel.tsx:198`, `LinkSplitSheet.tsx:195`).

`18-03-PLAN.md` said the exceptional option should be marked and should NOT be the default. Both
components default to it. **So the shape the owner says should not exist is the one an artist gets
by not choosing.** That is not residue; it is the path of least resistance.

## Three readers, three answers, one column

| reader | what a null `track_id` means |
|---|---|
| `lib/contracts/locker-attention.ts:271-289` | covers EVERY track in the project |
| `supabase/migrations/068:99-109` | "does not by itself document any individual song" |
| `lib/sync-library/clearance-assessment.ts:97-115` (C1) | not applicable |

A test locks the Locker behaviour at `lib/contracts/locker-attention.test.ts:283-300`, so the
contradiction is pinned in CI, not drifting.

## `ON DELETE SET NULL` was deliberate, and is defective under the new rule

`067:65-83` gives the rationale: deleting a track must not delete the legal agreement. But the
referential action collapses two different facts into one shape — "the artist chose whole release"
and "the artist chose one song which was later deleted" both become `track_id = null`, with no
former track id, no timestamp, no reason. The UI guesses between them by fuzzy title match
(`AttachSheetPanel.tsx:152-155`). Codex's words: *"That is not legal-grade provenance."*

## Scope is type-specific, which is the half of the owner's claim that holds outright

- **split_sheet** — per composition; whole-release currently allowed as an "explicitly-marked
  exception" (`067:26-30`), which the new rule would retire
- **copyright_registration** — genuinely project/collection scoped (`stage3.ts:180-206`)
- **hire_right** — **collaborator**-scoped, neither project nor track: it fans out only to songs
  crediting that person (`stage3.ts:233-279`, and C1 already does this at
  `clearance-assessment.ts:166-193`)
- **sample_clearance** — strictly per track (`stage3.ts:282-303`)
- **blanket_agreement** — artist/account scoped, inserted with both ids null
  (`lib/sync-library/mint-agreement.ts:254-263`)

## The counterexample, qualified rather than dismissed

Same composition appearing as a single and again on an album is **already handled** by the join
table naming both track rows. One agreement covering several DISTINCT compositions is legally real
but **cannot be represented safely today**: a sheet has one `song_name`, one party list, one set
of percentages, no schedule. A null attachment proves nothing about which songs were included or
whether tracks added later are covered.

Recommended qualification: one signed artifact may attach to multiple **specifically named**
tracks. A null attachment never means every current or future sibling is covered.

## What C2a does

Invalidate only songs named by non-null `split_sheet_attachments.track_id`, DISTINCT because one
sheet can name the same composition in different releases. Null attachments record an observable
zero-match with a reason such as `project_scoped_split_sheet_has_no_song_identity`, and never fan
out. Resolve through the attachment table, never through `split_sheets.vault_project_id`.

## GO / NO-GO

- C2a ledger with targeted split-sheet fan-out: **GO**, once the superseding decision is written in
- Project-wide split-sheet fan-out: **NO-GO**
- Treating the null shape as already-dead legacy: **NO-GO** — it is live and default
- Applying 254 dark while nulls produce observable zero-matches: **GO**
- **Activating clearance before the live null-creation path and existing null rows are reconciled:
  NO-GO**

Closure is a separate bounded remediation: remove the option from both components, stop defaulting
to it, require `track_id` in the attach API, add a database constraint, replace `ON DELETE SET
NULL`, inventory and classify existing null rows (they cannot be auto-migrated, because the schema
cannot distinguish explicit whole-release from a deleted track), and reconcile the Contract Locker
reader and its test.
