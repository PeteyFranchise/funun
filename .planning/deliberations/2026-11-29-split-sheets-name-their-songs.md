---
date: 2026-11-29
decision: D-21
status: ADOPTED — owner, 2026-11-29
supersedes: "the whole-release split-sheet exception recorded at 067:26-30 and 17-DUAL-ENTRY-DESIGN.md:56"
area: rights-evidence-scope
---

# D-21 — a split sheet names its songs

## The decision, owner-authored 2026-11-29

> "Split sheets are for individual songs, so they shouldn't be assigned to projects with multiple
> songs. Other agreements may be assigned to these projects, but not song split sheets."

Adopted as **superseding doctrine**. Stated for implementation:

> A split sheet must resolve to one or more **specifically named** songs. Sharing a release
> project never makes a sheet evidence for every song in it. A genuine multi-song agreement
> enumerates the songs it covers; a null `track_id` is not shorthand for "the whole project."

One signed artifact **may** attach to several specifically named tracks — the same composition
released as a single and again on an album is the ordinary case, and the join table already
handles it. What is retired is the inference from project membership.

## What this supersedes

`067:26-30` called a project-level sheet "a genuine, explicitly-marked exception", and
`17-DUAL-ENTRY-DESIGN.md:56` called it "the exception (rare co-writing arrangements covering a
whole body of work), not the default." That exception is retired.

## Why the owner's reading was right, and where the code disagreed

The doctrine was already written down. `067:8-11`: *"A split sheet governs one composition, and a
five-track EP nearly always has five different split configurations."* `stage3.ts:209-230` builds
one requirement per track and accepts only `d.track_id === t.id`. `068:99-109` says a
whole-release attachment *"does not by itself document any individual song."* C1 marks null-track
evidence not applicable at `clearance-assessment.ts:97-115`.

**But the exception was not residue. It was the default.** Both attach surfaces initialise to it:
`AttachSheetPanel.tsx:50` and `LinkSplitSheet.tsx:59`, both `useState<string>(WHOLE_RELEASE)`,
both rendering "This covers the whole release". `18-03-PLAN.md` said the exceptional option should
be marked and should not be the default. An artist who does not choose gets the shape this
decision retires.

## Three readers, one column, three answers

| reader | a null `track_id` means |
|---|---|
| `lib/contracts/locker-attention.ts:271-289` | covers EVERY track in the project |
| `supabase/migrations/068:99-109` | documents NO individual song |
| `lib/sync-library/clearance-assessment.ts:97-115` | not applicable |

`lib/contracts/locker-attention.test.ts:283-300` pins the Locker reading in CI, so this is a held
contradiction rather than drift. **D-21 makes the 068 and C1 readings correct and the Locker
reading wrong.**

## Scope is type-specific, and that is the other half of the decision

A project association is not permission to lend a fact to every song. Each authority resolves a
document by the legal subject it actually covers:

| document | scope |
|---|---|
| `split_sheet` | **per composition**, naming its songs (this decision) |
| `sample_clearance` | strictly per track (`stage3.ts:282-303`) |
| `hire_right` | **collaborator**-scoped — the songs crediting that person, neither project nor track (`stage3.ts:233-279`, already correct in C1 at `:166-193`) |
| `copyright_registration` | genuinely project/collection scoped (`stage3.ts:180-206`) |
| `blanket_agreement` | artist/account scoped, both ids null (`mint-agreement.ts:254-263`) |

## What C2a does now

Invalidate only songs named by a non-null `split_sheet_attachments.track_id`, `DISTINCT` because
one sheet may name the same composition in different releases. A null attachment records an
observable zero-match with a reason, and never reaches a sibling. Resolve through the attachment
table, never through `split_sheets.vault_project_id`.

## The defect this decision exposes, which C2a does NOT fix

`split_sheet_attachments.track_id` is `ON DELETE SET NULL`. `067:65-83` gives the rationale —
deleting a track must not delete the legal agreement — but the action collapses two different
facts into one shape: *the artist chose whole release* and *the artist chose one song which was
later deleted*. No former track id, no timestamp, no reason. The UI distinguishes them by fuzzy
title match (`AttachSheetPanel.tsx:152-155`). For a document that decides who gets paid, that is
a guess in the shape of a record.

## Activation gate

**254 may apply dark. Clearance may NOT be activated** until the live null-creation path and the
existing null rows are reconciled. Otherwise the default path keeps manufacturing records the
authority will refuse. That remediation is a separate bounded change, deliberately not folded into
the ledger slice: both UIs, the attach API, a database constraint, the FK action, a hand
classification of existing null rows, and the Locker reader with its test.

Existing null rows **cannot be auto-migrated**, because the schema cannot distinguish an explicit
whole-release selection from an attachment whose track was deleted.
