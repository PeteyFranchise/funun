---
phase: 42-writer-s-room-room-shell
plan: 21
subsystem: ui
tags: [tailwind, d9, design-system, react]

requires:
  - phase: 42-04
    provides: d9 tokens in tailwind.config.ts (d9bg/d9sf/d9ink/d9mu/d9ac/d9ac2/d9hair/d9r/d9sq) and the .d9-room CSS custom-property block
provides:
  - TimedTrackPlayer.tsx and RecordOverBeatStudio.tsx re-skinned onto d9's dark palette, zero gradients, zero brandindigo/brandfuchsia/lavdim/bg-card/text-lav/border-hair remaining
  - A reusable role-mapping table (doing/people/attention/primary-action/generic) recorded in TimedTrackPlayer.tsx's header, pointed at by RecordOverBeatStudio.tsx's header
  - Resolution of the span-marking/record-over colour: amber-400 (#fbbf24), not either d9 accent
affects: ["42-22", "42-23", "42-24", "42-25", "42-26"]

tech-stack:
  added: []
  patterns:
    - "d9 role mapping: map by what a token MEANS (doing/playback, people/content, attention/modal, primary-action, generic), not by renaming the old brand token 1:1"
    - "Ink inversion (bg-d9ink text-d9bg) replaces every gradient primary-action button"

key-files:
  created: []
  modified:
    - components/catalogue/TimedTrackPlayer.tsx
    - components/catalogue/TimedTrackPlayer.test.tsx
    - components/catalogue/RecordOverBeatStudio.tsx

key-decisions:
  - "Span-marking and record-over are amber-400 (#fbbf24), reusing this file's own pre-existing 'needs reposition' hygiene-flag colour, rather than inventing a second attention hue. The warm-test's other candidate, earnings teal (#2dd4bf), is disqualified by the deliberation's own rule — 'never for a chip' — since the record-over button and the Mark-span active state both render as filled chips."
  - "Comment/mention content (the @mention highlight, the comment-author initials circle, the committed-span band on the waveform, the default marker pill) maps to d9ac2 (people), because it is another person's authored content — the same category d9's own @mention and role-badge styling uses."
  - "Generic one-off action text (Save name, Reply, Resolve thread, Turn into a comment, Make working, Lyric Lift, Pin, Download, Retry sync, Send to producer) maps to plain text-d9ink, not either accent. d9 ships exactly two accents; giving every small link one of them would blur the two that carry real meaning."
  - "In RecordOverBeatStudio.tsx, the record-over surface itself carries the attention amber in its framing (outer border, the 'Record over this beat' label, the Re-record-selection control and its preview band) rather than painting every control amber — a studio where everything is the alert colour stops signalling anything."
  - "The mic / live-recording control in RecordOverBeatStudio.tsx is the doing accent (d9ac) in BOTH idle and mid-punch states (previously bg-grad idle / bg-red-500 recording) — the icon (●/■) and label ('Record'/'Stop section') carry the state distinction instead of a colour swap, per the plan's explicit directive that 'any live-recording indicator' is the doing colour."
  - "A recorded vocal clip in RecordOverBeatStudio.tsx is the people accent (d9ac2) — a punched-in take is a person's recorded voice, the same category TimedTrackPlayer.tsx uses d9ac2 for."

requirements-completed: [WRM-22, WRM-23]

coverage:
  - id: D1
    description: "TimedTrackPlayer.tsx re-skinned onto d9 tokens by role; zero brandindigo/brandfuchsia/lavdim/bg-card/text-lav/border-hair/gradient remaining; span-marking and record-over resolved to amber-400, distinct from both d9 accents"
    requirement: "WRM-22"
    verification:
      - kind: unit
        ref: "components/catalogue/TimedTrackPlayer.test.tsx (24 tests, all passing)"
        status: pass
      - kind: other
        ref: "grep -coE 'brandindigo|brandfuchsia|lavdim|bg-card|text-lav|border-hair|bg-grad|var\\(--grad' components/catalogue/TimedTrackPlayer.tsx -> 0"
        status: pass
    human_judgment: false
  - id: D2
    description: "RecordOverBeatStudio.tsx re-skinned onto d9 tokens, reusing D1's role mapping; zero old-token usages, zero gradients, mic/recording state uses the doing accent, vocal clips use the people accent, the whole surface frames itself in the attention amber"
    requirement: "WRM-23"
    verification:
      - kind: other
        ref: "grep -coE 'brandindigo|brandfuchsia|lavdim|bg-card|text-lav|border-hair|bg-grad|var\\(--grad' components/catalogue/RecordOverBeatStudio.tsx -> 0"
        status: pass
    human_judgment: true
    rationale: "This component has no test file (plan explicitly declines to add one for a presentation-only pass — a new suite written to match the markup just written proves nothing). The visual result (framing vs. flooding, the mic/vocal colour split) can only be judged by the owner in the browser. Named for the manual-only UAT list per the plan's instruction."

duration: ~55min
completed: 2026-12-05
status: complete
---

# Phase 42 Plan 21: Writer's Room player and record-over studio re-skin Summary

**Re-skinned the two heaviest files in the Writer's Room (TimedTrackPlayer.tsx, RecordOverBeatStudio.tsx) onto d9's tokens by role rather than by renaming, resolving the span-marking/record-over colour to amber-400 so it stays distinct from both d9 accents.**

## Performance

- **Duration:** ~55 min
- **Tasks:** 2 completed
- **Files modified:** 3

## Accomplishments

- `TimedTrackPlayer.tsx`: all 120 measured `brandindigo`/`brandfuchsia` usages re-skinned onto `d9ac` (doing/playback), `d9ac2` (people/content), or `amber-400` (attention) by role; surfaces/hairlines/text moved to `d9sf`/`d9hair`/`d9ink`/`d9mu`; the one gradient (Confirm span) replaced with ink inversion. A role-mapping table lives in the file's header for downstream plans to reuse.
- `RecordOverBeatStudio.tsx`: all 95 measured usages and all 3 gradients re-skinned using the same role table, with the studio-specific extension that the whole surface frames itself in the attention amber (rather than painting every control), the mic/record control is uniformly the doing accent across idle and live states, and recorded vocal clips are the people accent.
- `TimedTrackPlayer.test.tsx` updated: 24 tests pass, including the colour-bearing assertions renamed to the new token names and (where the old assertion would now collide with a legitimately-amber Record-over/Mark-span control elsewhere in the markup) rescoped to the specific marker button so the test proves what it claims.
- Confirmed no behavioural diff via `git diff` in both files — confined to class strings, header/inline comments, and the test's token assertions.

## Task Commits

Each task was committed atomically:

1. **Task 1: TimedTrackPlayer — 120 usages, and the span semantic** - `b9f4e20e` (feat)
2. **Task 2: RecordOverBeatStudio — 95 usages, three gradients** - `b14c1239` (feat)

**Plan metadata:** (this commit)

## Files Created/Modified

- `components/catalogue/TimedTrackPlayer.tsx` - Re-skinned onto d9 tokens by role; header carries the role-mapping table
- `components/catalogue/TimedTrackPlayer.test.tsx` - Token-class assertions updated to new names; two assertions rescoped to avoid colliding with the now-legitimately-amber Record-over/Mark-span controls
- `components/catalogue/RecordOverBeatStudio.tsx` - Re-skinned onto d9 tokens, reusing Task 1's role mapping; header points at it

## Decisions Made

See `key-decisions` in frontmatter above. In short: span-marking/record-over → amber-400 (not teal, which is disqualified for chip use); comment/mention content → d9ac2; generic one-off actions → plain d9ink; and in the studio specifically, framing (not flooding) carries the attention amber, the mic/record control is uniformly the doing accent, and vocal clips are the people accent.

## Deviations from Plan

None — plan executed as written. The plan's own Task 1 instructions anticipated and pre-authorized the one judgment call required (picking the third value for span-marking/record-over), so no Rule 1-4 deviation applies; this was an explicit plan decision point, not an unplanned discovery.

## Issues Encountered

The worktree had no `node_modules` of its own (a known condition — see `reference_main_merge_gate_is_a_ruleset.md`/zod4 memory entry on worktrees resolving modules incorrectly or not at all). A symlink to the main repo's `node_modules` was created temporarily inside this worktree to run `jest`, `tsc`, and `eslint` for real verification, then removed before committing (node_modules/ is gitignored and was never staged). No files from the main repo were modified.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

Plans 22-26 should read this file's header role-mapping table (in `TimedTrackPlayer.tsx`) before re-skinning their own files, rather than re-deriving the doing/people/attention split from scratch. `RecordOverBeatStudio.tsx` has no automated coverage for its visual result — add it to the phase's manual UAT list (alongside any other phase-42.x components without tests) so the owner walks it in the browser, specifically checking: the mic/record button reads clearly in both idle and recording states despite sharing one colour; recorded vocal clips (blue-ish d9ac2) are visually distinct from the amber record-over framing around them; and the re-record selection preview band (amber) doesn't get lost against the amber framing.

---
*Phase: 42-writer-s-room-room-shell*
*Completed: 2026-12-05*

## Self-Check: PASSED

All three modified files and the SUMMARY itself verified present on disk; both task commits (`b9f4e20e`, `b14c1239`) verified present in `git log --all`.
