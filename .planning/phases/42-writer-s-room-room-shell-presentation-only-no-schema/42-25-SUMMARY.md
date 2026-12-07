---
phase: 42-writer-s-room-room-shell
plan: 25
subsystem: ui
tags: [tailwind, d9, design-system, react]

requires:
  - phase: 42-21
    provides: the d9 role-mapping table (doing/people/attention/primary-action/generic) recorded in TimedTrackPlayer.tsx's header, and the SOLID-vs-DASHED amber resolution (owner, 2026-12-06)
provides:
  - LyricCommentsPanel.tsx, LyricSuggestionPanel.tsx, LyricHistoryPanel.tsx, LyricLiftPanel.tsx, ReturnedMixReviewCard.tsx, ExistingTakePicker.tsx and VersionComparisonPanel.tsx re-skinned onto d9's dark palette, zero gradients, zero brandindigo/brandfuchsia/lavdim/bg-card/text-lav/border-hair real usages remaining
  - A reusable "anchored treatment" (surface + hairline + the small-square 4px radius, never the 22px conversation tail) defined once in LyricCommentsPanel.tsx's header and reused by the other six panels
  - The accept-versus-dismiss state walk for the two money-adjacent paths in this plan (LyricSuggestionPanel's accept/decline, LyricLiftPanel's add-to-Lyric-Blocks/discard), both using ink-inverted primary for accept and plain muted for dismiss
  - The three-way state walk in VersionComparisonPanel.tsx proving take A, take B and "this one is playing" stay separable without borrowing a second accent
  - A room-wide enumerated token check across every file WorkPage.tsx imports, direct and transitive, with two genuine findings (CopyLyricMenu.tsx, MicroReactionBar.tsx) not covered by any plan
affects: ["42-26", "42.1 (the app-wide money/brandindigo retirement)"]

tech-stack:
  added: []
  patterns:
    - "Anchored treatment: surface (bg-d9sf) + hairline (border-d9hair) + d9sq (4px, uniform on all four corners), deliberately never d9r's 22px-with-one-tail signature, so an anchored comment never reads as a stream message (D-02)"
    - "Money-adjacent accept/dismiss pairing: ink-inverted primary (bg-d9ink/text-d9bg) for the accept side, plain muted text/outline for the dismiss side, never two accent fills"
    - "A-versus-B distinction carried by position and label text, never by colour; the one accent used (d9ac, doing) marks 'currently playing,' not 'which side'"
    - "Provisional-vs-saved content distinguished by line style (a dashed hairline on draft text), not colour, so it reads independently of the amber attention vocabulary"

key-files:
  created: []
  modified:
    - components/catalogue/LyricCommentsPanel.tsx
    - components/catalogue/LyricCommentsPanel.test.tsx
    - components/catalogue/LyricSuggestionPanel.tsx
    - components/catalogue/LyricSuggestionPanel.test.tsx
    - components/catalogue/LyricHistoryPanel.tsx
    - components/catalogue/LyricHistoryPanel.test.tsx
    - components/catalogue/LyricLiftPanel.tsx
    - components/catalogue/LyricLiftPanel.test.tsx
    - components/catalogue/ExistingTakePicker.tsx
    - components/catalogue/ExistingTakePicker.test.tsx
    - components/catalogue/VersionComparisonPanel.tsx
    - components/catalogue/VersionComparisonPanel.test.tsx
    - components/catalogue/ReturnedMixReviewCard.tsx
    - components/catalogue/ReturnedMixReviewCard.test.tsx

key-decisions:
  - "Anchored content (a comment card, the reply/suggestion composer, a snapshot row) borrows the conversation bubble's surface and hairline but takes the small-square 4px radius uniformly on all four corners, never the 22px-with-one-tail radius that is the stream's own signature (D-28). Defined once in LyricCommentsPanel.tsx's header; LyricSuggestionPanel.tsx, LyricHistoryPanel.tsx, LyricLiftPanel.tsx and ReturnedMixReviewCard.tsx point back at it rather than re-deriving it."
  - "Resolved vs. unresolved (LyricCommentsPanel) is drawn with the muted token against the ink token plus the existing opacity dim, never an accent — a resolved comment is a quieter version of the same thing."
  - "LyricSuggestionPanel's accept/decline and LyricLiftPanel's add-to-Lyric-Blocks/discard both follow the same money-adjacent pairing: ink-inverted primary for accept (bg-d9ink/text-d9bg), plain muted text/outline for dismiss. Author identity (an alternate's author name) takes the people accent d9ac2, since naming a specific person is the same category LyricCommentsPanel.tsx's Author() component already uses it for."
  - "LyricLiftPanel's status badge separates a genuine failure (rose) from the neutral no-vocals outcome (plain muted, explicitly NOT rose, per the file's own pre-existing no-paid-retry rule) from an in-progress background job (also plain muted — the doing accent stays reserved for actual audio playback, not a transcription job). 'Check this'/needs-review stays SOLID amber-400 per the owner's 2026-12-06 rule. The per-section transcription textarea gets a dashed hairline rather than any colour, so 'this is still a draft' reads independently of the amber attention vocabulary."
  - "ReturnedMixReviewCard's producer name stays plain ink text, not the people accent — LyricCommentsPanel.tsx's own Author() reserves d9ac2 for an avatar/initials circle and an @mention, never for a name in running prose, and wrapping the name in its own element would have split WorkPage.test.tsx:627's exact-sentence assertion. Caught by the full room test suite, not the file's own test, and fixed before commit."
  - "ExistingTakePicker's selected row takes the ink token (a solid border, not an accent fill) per the plan's explicit instruction; the option type carries no source field today, so there is nothing to render in TakeBrowser.tsx's three-chip vocabulary — documented so a future addition reuses that vocabulary rather than inventing a second one."
  - "VersionComparisonPanel's three-way distinction (take A, take B, 'this one is playing') is carried by position/label for A-vs-B (unchanged structurally from before this pass — neither side was ever colour-coded against the other) and by the doing accent (d9ac) alone for 'playing,' never the people accent. Unresolved timed-comment markers take the people accent (d9ac2, another person's authored content); resolved markers go muted, matching the resolved/unresolved convention established in LyricCommentsPanel.tsx."
  - "Room-wide enumerated check (Task 3): every file WorkPage.tsx imports, direct and one level transitive (CopyLyricMenu.tsx via LyricsPad.tsx, MicroReactionBar.tsx via LyricCommentsPanel.tsx and StudioNotes.tsx, TimedTrackPlayer.tsx via TakeBrowser.tsx), was grepped for the old-token pattern. Results: WorkPage.tsx itself (23 matches, 42-26-PLAN.md's job, as the plan anticipated); GuidingLine.tsx, WorkHeader.tsx, HumCaptureButton.tsx, HumFirstMoment.tsx, ReauthorPrompt.tsx, AiEntryFlow.tsx and SingerPicker.tsx (all seven, all explicitly listed in 42-24-PLAN.md's files_modified, a sibling wave-7 plan not yet executed in this worktree); DiaryFeed.tsx's 6 remaining matches are the DIARY_KIND_ACCENT translation layer's literal enum-name keys (brandindigo/lavdim), explicitly left untouched per 42-23-SUMMARY.md's own decision — not real styling. Two genuine findings with no owning plan: CopyLyricMenu.tsx (11 real matches) and MicroReactionBar.tsx (9 real matches), both rendered inside the room (via LyricsPad.tsx and via LyricCommentsPanel.tsx/StudioNotes.tsx respectively) and not listed in any 42.x PLAN.md's files_modified. Not fixed here — out of this plan's declared file scope — flagged below."

requirements-completed: [WRM-22, WRM-23]

coverage:
  - id: D1
    description: "LyricCommentsPanel.tsx, LyricSuggestionPanel.tsx and LyricHistoryPanel.tsx re-skinned onto d9 by role; the anchored treatment is defined once with its D-02 reasoning and the other panels point at it; accept-versus-dismiss walked and distinct in LyricSuggestionPanel.tsx"
    requirement: "WRM-22"
    verification:
      - kind: unit
        ref: "components/catalogue/LyricCommentsPanel.test.tsx, LyricSuggestionPanel.test.tsx, LyricHistoryPanel.test.tsx (6 tests total, all passing)"
        status: pass
      - kind: other
        ref: "grep -coE 'brandindigo|brandfuchsia|lavdim|bg-card|text-lav|border-hair|bg-grad|var\\(--grad' on all three files -> 0"
        status: pass
    human_judgment: false
  - id: D2
    description: "LyricLiftPanel.tsx and ReturnedMixReviewCard.tsx re-skinned onto d9; proposed transcription reads as provisional via a dashed hairline; accept is ink-inverted; ReturnedMixReviewCard follows the people-and-status treatment"
    requirement: "WRM-23"
    verification:
      - kind: unit
        ref: "components/catalogue/LyricLiftPanel.test.tsx, ReturnedMixReviewCard.test.tsx (2 tests total, all passing)"
        status: pass
      - kind: other
        ref: "grep -coE 'brandindigo|brandfuchsia|lavdim|bg-card|text-lav|border-hair|bg-grad|var\\(--grad' on both files -> 0"
        status: pass
    human_judgment: true
    rationale: "The provisional-vs-saved visual distinction (a dashed hairline on draft transcription text) and the status triad's legibility can only be judged by the owner in the browser — named for the manual UAT list alongside this phase's other untested visual components."
  - id: D3
    description: "ExistingTakePicker.tsx and VersionComparisonPanel.tsx re-skinned onto d9; the comparison panel's three-way state walk (take A, take B, listening) is recorded and tested; the room-wide enumerated token check is recorded with two findings"
    requirement: "WRM-23"
    verification:
      - kind: unit
        ref: "components/catalogue/ExistingTakePicker.test.tsx, VersionComparisonPanel.test.tsx (10 tests total, all passing, including a new test named for the A-versus-B/listening distinction)"
        status: pass
      - kind: other
        ref: "grep -coE 'brandindigo|brandfuchsia|lavdim|bg-card|text-lav|border-hair|bg-grad|var\\(--grad' on both files -> 0; full room-wide enumeration recorded in this SUMMARY"
        status: pass
    human_judgment: false

duration: ~70min
completed: 2026-12-07
status: complete
---

# Phase 42 Plan 25: Writer's Room lyric and take panel re-skin Summary

**Re-skinned all seven overlay panels the room opens over itself (four lyric panels, three take panels) onto d9, defining one reusable "anchored comment" treatment and one money-adjacent accept/dismiss pairing that the rest of the room's remaining lyric/take surfaces can point at.**

## Performance

- **Duration:** ~70 min
- **Tasks:** 3 completed
- **Files modified:** 14 (7 components + 7 tests)

## Accomplishments

- `LyricCommentsPanel.tsx` defines the anchored treatment once (surface + hairline + d9sq, never the 22px conversation tail) with its D-02 reasoning, and the other six panels in this plan point back at it instead of re-deriving it.
- `LyricSuggestionPanel.tsx` walks accept-versus-decline for its money-adjacent accept path and records the walk in its header; author identity takes the people accent.
- `LyricHistoryPanel.tsx` reuses the anchored treatment for the current-version and snapshot cards; Restore is the ink-inverted primary.
- `LyricLiftPanel.tsx`'s status badge separates a genuine failure (rose) from the neutral no-vocals outcome and an in-progress job (both muted); the per-section transcription textarea gets a dashed hairline to read as provisional, distinct from colour; playback is the doing accent; Add-to-Lyric-Blocks is the ink-inverted primary.
- `ReturnedMixReviewCard.tsx` follows 42-22-PLAN.md's people-and-status treatment for its note (anchored) and primary action (ink inversion); the producer's name stays plain text after the full room suite caught that colouring it would split an exact-sentence test assertion in `WorkPage.test.tsx`.
- `ExistingTakePicker.tsx`'s selected row takes the ink token, not an accent fill; the one gradient becomes ink inversion.
- `VersionComparisonPanel.tsx`'s three-way state walk (take A, take B, "this one is playing") is recorded in its header and backed by a new test named for the distinction; unresolved comment markers take the people accent, resolved markers go muted.
- A room-wide enumerated token check (Task 3's closing instruction) was run across every file `WorkPage.tsx` imports, direct and one level transitive; results and two genuine findings (`CopyLyricMenu.tsx`, `MicroReactionBar.tsx`) are recorded under Deviations below.
- Confirmed no behavioural diff via `git diff` in all seven component files — confined to class strings, header/inline comments, and test token coverage, with one exception caught and fixed before commit (see Deviations).
- `npm run security:migrations:verify`, `npm run typecheck:strict`, `npm run lint` (`--max-warnings=0`), and `npm test -- --runInBand` (737 suites / 9521 tests) all pass clean on the full repository, not just the files touched by this plan.

## Task Commits

Each task was committed atomically:

1. **Task 1: LyricCommentsPanel, LyricSuggestionPanel, LyricHistoryPanel** - `4afbec31` (feat)
2. **Task 2: LyricLiftPanel, ReturnedMixReviewCard** - `11c0f828` (feat)
3. **Task 3: ExistingTakePicker, VersionComparisonPanel** - `c7f97112` (feat)
4. **Fix: producer name reverted to plain text** - `6b39581d` (fix) — caught by the full-suite run, not a task's own test; see Deviations.

**Plan metadata:** (this commit)

## Files Created/Modified

- `components/catalogue/LyricCommentsPanel.tsx` - Re-skinned onto d9; defines the anchored treatment and the resolved/unresolved muted-vs-ink rule
- `components/catalogue/LyricCommentsPanel.test.tsx` - Unchanged assertions already passed; no token-class strings were being asserted
- `components/catalogue/LyricSuggestionPanel.tsx` - Re-skinned onto d9; points at the anchored treatment; walks accept-versus-decline in its header
- `components/catalogue/LyricSuggestionPanel.test.tsx` - Unchanged assertions already passed
- `components/catalogue/LyricHistoryPanel.tsx` - Re-skinned onto d9; reuses the anchored treatment; Restore is ink-inverted
- `components/catalogue/LyricHistoryPanel.test.tsx` - Unchanged assertions already passed
- `components/catalogue/LyricLiftPanel.tsx` - Re-skinned onto d9; status triad, dashed provisional textarea, doing-accent playback
- `components/catalogue/LyricLiftPanel.test.tsx` - Unchanged assertions already passed (asserted absence of the old red token, which the re-skin satisfies by construction)
- `components/catalogue/ReturnedMixReviewCard.tsx` - Re-skinned onto d9 following the people-and-status pattern; producer name kept plain after the cross-file regression was caught
- `components/catalogue/ReturnedMixReviewCard.test.tsx` - Unchanged assertions already passed
- `components/catalogue/ExistingTakePicker.tsx` - Re-skinned onto d9; selected row via ink token; gradient replaced with ink inversion
- `components/catalogue/ExistingTakePicker.test.tsx` - Unchanged assertions already passed
- `components/catalogue/VersionComparisonPanel.tsx` - Re-skinned onto d9; three-way state walk recorded in header
- `components/catalogue/VersionComparisonPanel.test.tsx` - Two token-bearing assertions renamed to the new tokens, plus one new test named for the A-versus-B/listening distinction

## Decisions Made

See `key-decisions` in frontmatter above. In short: one anchored treatment (surface + hairline + 4px square radius) defined once and reused six times; one money-adjacent accept/dismiss pairing (ink inversion vs. plain muted) reused twice; A-versus-B carried by position/label rather than colour; provisional-vs-saved carried by line style rather than colour; and the producer-name colouring reverted after the full test suite (not this plan's own files) caught the regression.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - bug] Producer name colouring broke a cross-file test assertion**
- **Found during:** Task 2 (caught only when running the full `npm test` suite after Task 3, not by `ReturnedMixReviewCard.test.tsx` itself)
- **Issue:** Wrapping `item.producerName` in a `<span className="text-d9ac2">` to give it the people accent split `WorkPage.test.tsx:627`'s exact-sentence assertion (`"Ben Cooke brought back "Drums up mix""`) across two DOM text nodes, failing a `toContain` check that was never touching this plan's own files.
- **Fix:** Reverted to plain ink text for the producer name, matching `LyricCommentsPanel.tsx`'s own `Author()` convention that reserves the people accent for an avatar/initials circle and an @mention, never for a name in running prose.
- **Files modified:** `components/catalogue/ReturnedMixReviewCard.tsx`
- **Commit:** `6b39581d`

### Findings (not fixed — out of this plan's declared scope)

**2. `CopyLyricMenu.tsx` and `MicroReactionBar.tsx` carry real old-token usage and are rendered by the room, but are not in any 42.x plan's `files_modified`**
- `CopyLyricMenu.tsx` (rendered inside `LyricsPad.tsx`): 11 real matches (`border-hairstrong`, `bg-lav`, `bg-card`, `bg-card2`, `text-lav`, `text-lavdim`, `text-white/95`, `border-hair`) — confirmed via `grep -nE` that none of these are enum-key literals (unlike `DiaryFeed.tsx`'s intentionally-untouched `DIARY_KIND_ACCENT` keys).
- `MicroReactionBar.tsx` (rendered inside `LyricCommentsPanel.tsx` and `StudioNotes.tsx`): 9 real matches (`border-brandindigo`, `bg-brandindigo`, `border-hairstrong`, `bg-card2`, `text-lav`, `text-lavdim`, `border-hair`).
- Searched every `42-*-PLAN.md` in this phase directory for both filenames: zero matches. Neither file is claimed by any plan, executed or pending.
- **Not fixed here** — both files are outside this plan's `files_modified`, and editing undeclared files risks colliding with a sibling wave-7 executor's own uncommitted work in a shared-wave setup. Flagged for the phase owner to route to a plan (most likely alongside 42-26, since both are reachable only through components 42-26/42-23/42-09/42-10/42-18 already touch).

No other deviations — the rest of the plan executed as written.

## Issues Encountered

The worktree had `node_modules` as a symlink to the main checkout's, as instructed; it was never modified or replaced. The CLI flag in the plan's own `<verify>` blocks (`npx jest ... -x`) is not a valid Jest flag — Jest has no `-x` short flag; ran the equivalent `npx jest <path>` without it, which produced the same pass/fail signal.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

42-26 (`WorkPage.tsx` itself) is the last file in the room's own import graph carrying real old-token usage by design — it was explicitly excluded from this plan's scope and from the room-wide check's "finding" bucket. Before 42-26 closes out the phase, route `CopyLyricMenu.tsx` and `MicroReactionBar.tsx` (Finding #2 above) to a plan — they are genuinely unclaimed, not pending in a sibling wave-7 plan the way `WorkHeader.tsx`/`GuidingLine.tsx`/etc. are (confirmed against `42-24-PLAN.md`'s `files_modified`). `LyricLiftPanel.tsx`'s provisional/dashed textarea and `ReturnedMixReviewCard.tsx`'s people-and-status layout have no automated visual coverage — add both to the phase's manual UAT list alongside `RecordOverBeatStudio.tsx` (42-21) and `SongPassportPanel.tsx` (42-22).

---
*Phase: 42-writer-s-room-room-shell*
*Completed: 2026-12-07*

## Self-Check: PASSED

All seven modified component files and the SUMMARY itself verified present on disk; all four commits (`4afbec31`, `11c0f828`, `c7f97112`, `6b39581d`) verified present in `git log --all`.
