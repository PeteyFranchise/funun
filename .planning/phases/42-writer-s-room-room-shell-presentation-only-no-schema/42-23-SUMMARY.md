---
phase: 42-writer-s-room-room-shell
plan: 23
subsystem: ui
tags: [tailwind, d9, design-system, react]

requires:
  - phase: 42-21
    provides: the d9 role-mapping table (doing/people/attention/primary-action/generic) in TimedTrackPlayer.tsx's header, and the solid-vs-dashed amber resolution
provides:
  - DiaryFeed.tsx, StudioNotes.tsx and LyricBlockCard.tsx re-skinned onto d9's dark palette, zero gradients, zero brandindigo/brandfuchsia/lavdim/bg-card/text-lav/border-hair real usages remaining
  - The DIARY_KIND_ACCENT translation layer (DiaryFeed.tsx) re-pointed by role, with lib/catalogue/diary.ts left untouched
  - The writer-badge state walk and soft-lock colour resolution in LyricBlockCard.tsx
affects: ["42-24", "42-25", "42-26", "42.1 (the app-wide money/brandindigo retirement)"]

tech-stack:
  added: []
  patterns:
    - "Accent translation stays in the component layer, not the data layer, when a retired token name is baked into a stable enum (DiaryAccent) that other code (42.1) still needs to rename later."
    - "A writer/performer credit avatar is a solid people-accent (d9ac2) fill, not a gradient, uniformly across owner/collaborator — the distinguishing fact (whose name shows) was never carried by colour."
    - "Soft-lock / live-presence states use three visually non-overlapping tokens (emerald/muted/solid-amber) rather than reusing an accent for a transitional state."

key-files:
  created: []
  modified:
    - components/catalogue/DiaryFeed.tsx
    - components/catalogue/DiaryFeed.test.tsx
    - components/catalogue/StudioNotes.tsx
    - components/catalogue/LyricBlockCard.tsx
    - components/catalogue/LyricBlockCard.test.tsx

key-decisions:
  - "DiaryFeed.tsx's ACCENT_TEXT_CLASS/ACCENT_CHIP_CLASS translation layer is re-pointed by role: brandindigo (version/comment/producer_handoff/producer_mix_returned) -> d9ac (doing); emerald-400 (roster/producer_handoff_received/producer_mix_reviewed) and money (sheet) -> d9ac2 (people); blue-400 (ai_entry) stays its own distinct blue; lavdim (five neutral kinds) -> d9mu. lib/catalogue/diary.ts and DIARY_KIND_ACCENT itself are untouched — the retirement of the money token name app-wide is Phase 42.1's job across 24 files."
  - "StudioNotes.tsx follows the Writer's Room stream's own D-27 split (lib/catalogue/room-stream.ts): a note from someone else is plain surface chrome, a note the viewer authored carries the people accent, resolved status is the muted token/opacity (never an accent), and a deep-linked note is a SOLID amber ring (a condition the page found and is pointing at)."
  - "LyricBlockCard.tsx's writer/singer avatar drops its owner/collaborator gradient split entirely — both now render as a solid people-accent (d9ac2) fill. The thing that actually distinguished 'not the owner' was always the conditional name text beside the avatar, never the gradient hue, so removing the colour split costs nothing and clears 2 of the file's 6 gradient usages (the other 4 were the same two class-string literals referenced in header prose)."
  - "LyricBlockCard.tsx's three soft-lock states are deliberately non-overlapping: 'mine' keeps the emerald status colour; 'acquiring' moves off brandindigo onto the muted token (it's a brief automatic in-between, not a status); 'other' keeps the SOLID attention amber, distinct from the dashed span-marking amber used elsewhere in the room (TimedTrackPlayer.tsx)."
  - "Deviation (Rule 3): the plan instructed StudioNotes.tsx's header to point at components/catalogue/RoomStream.tsx. That file does not exist in this tree — 42-10 (which creates it) has not executed; confirmed via git log --all (no commit, on any branch, ever touches that path). The header instead points at lib/catalogue/room-stream.ts's existing D-27 semantic map, the real present source of the shared treatment, with an explicit note to re-point once 42-10 ships."

requirements-completed: [WRM-22, WRM-23]

coverage:
  - id: D1
    description: "DiaryFeed.tsx's accent translation layer re-pointed by role to d9 tokens; DIARY_KIND_ACCENT and lib/catalogue/diary.ts untouched; AI citation renders verbatim, unchanged; 51 measured usages re-skinned"
    requirement: "WRM-22"
    verification:
      - kind: unit
        ref: "components/catalogue/DiaryFeed.test.tsx (44 tests, all passing, including 5 new accent-by-role assertions) and lib/catalogue/diary.test.ts (all passing)"
        status: pass
      - kind: other
        ref: "grep -coE 'brandindigo|brandfuchsia|lavdim|bg-card|text-lav|border-hair|bg-grad|var\\(--grad' components/catalogue/DiaryFeed.tsx -> 6 (all 6 are the DiaryAccent Record<...> key names/comment prose carried over unchanged from the untouched diary.ts enum, not Tailwind class usage); git diff lib/catalogue/diary.ts -> 0 lines"
        status: pass
    human_judgment: false
  - id: D2
    description: "StudioNotes.tsx re-skinned onto d9 tokens; the viewer's-own-note/someone-else's-note/resolved/deep-link-highlight treatment follows room-stream.ts's D-27 split; the composer's own entry point survives"
    requirement: "WRM-23"
    verification:
      - kind: other
        ref: "grep -coE 'brandindigo|brandfuchsia|lavdim|bg-card|text-lav|border-hair|bg-grad|var\\(--grad' components/catalogue/StudioNotes.tsx -> 0; npm run typecheck:strict and npm run lint both pass clean"
        status: pass
    human_judgment: true
    rationale: "No test file exists for this component (plan explicitly declines to add one for a presentation-only pass). The viewer-own-note vs someone-else's-note colour split, the resolved/opacity treatment, and the highlight ring can only be judged by the owner in the browser. Named for the manual-only UAT list."
  - id: D3
    description: "LyricBlockCard.tsx re-skinned; all six gradient usages removed; the writer badge's states walked and resolved to the people accent; the three soft-lock states stay unmistakably distinct; 49 measured usages re-skinned"
    requirement: "WRM-22"
    verification:
      - kind: unit
        ref: "components/catalogue/LyricBlockCard.test.tsx (18 tests, all passing, including 4 new tests naming the writer-badge/soft-lock assertions for the credit/state they represent)"
        status: pass
      - kind: other
        ref: "grep -coE 'brandindigo|brandfuchsia|lavdim|bg-card|text-lav|border-hair|bg-grad|var\\(--grad' components/catalogue/LyricBlockCard.tsx -> 0; grep -n 'gradient' -> only comment prose, no bg-gradient-to-br class string remains"
        status: pass
    human_judgment: false

duration: ~70min
completed: 2026-12-06
status: complete
---

# Phase 42 Plan 23: Writer's Room diary, notes, and lyric-card re-skin Summary

**Re-skinned the Writer's Room's history and lyric surfaces (DiaryFeed.tsx, StudioNotes.tsx, LyricBlockCard.tsx) onto d9, fixing the one real bug the research pass found — `DIARY_KIND_ACCENT.sheet`'s translation pointed at the retired `money` token — and removing all six gradients from the lyric block card's writer/singer avatars.**

## Performance

- **Duration:** ~70 min
- **Tasks:** 3 completed
- **Files modified:** 5

## Accomplishments

- `DiaryFeed.tsx`: re-pointed the five `DIARY_KIND_ACCENT` names to d9 tokens by role in the translation layer only — `lib/catalogue/diary.ts` and `DIARY_KIND_ACCENT` itself are byte-for-byte unchanged (`git diff lib/catalogue/diary.ts` is empty). The `sheet` kind (previously the retired `money` token) now resolves to the people accent, matching `roster`, instead of surviving as a stray `text-money`/`bg-money` class. All other old-room tokens in the file (borders, surfaces, text, the producer-handoff download card) re-skinned by the same role table. The AI citation still renders verbatim.
- `StudioNotes.tsx`: avatar gradient removed; a note the viewer authored now carries the people accent, a note from someone else is plain surface chrome, resolved status is muted/opacity (never an accent), and a deep-linked note is a solid amber ring. The "Leave a note" entry point and the composer's submit button both became ink-inversion primary CTAs.
- `LyricBlockCard.tsx`: all six gradient usages removed (`OWNER_GRADIENT`/`COLLABORATOR_GRADIENT`, their one call site, and the header prose describing them). The writer/singer avatar is now a solid people-accent fill, uniformly for owner and collaborator — the owner/collaborator distinction (whose name shows beside the avatar) was never carried by colour and survives unchanged. The three soft-lock states (`mine`/`acquiring`/`other`) were re-resolved to stay unmistakably distinct: emerald, muted, and solid amber respectively.
- `DiaryFeed.test.tsx` and `LyricBlockCard.test.tsx` both updated with new assertions that name each accent for the kind/role/credit it represents rather than the hue, so a future re-skin cannot silently flatten doing/people/credit distinctions. 62 total tests across the three affected suites pass. `npm run typecheck:strict` and `npm run lint` (zero warnings) both pass clean.

## Task Commits

Each task was committed atomically:

1. **Task 1: DiaryFeed — the accent translation layer and 51 usages** - `4e16dd67` (feat)
2. **Task 2: StudioNotes — 51 usages** - `3dd74f88` (feat)
3. **Task 3: LyricBlockCard — 49 usages and six gradients** - `ecc3af0a` (feat)

**Plan metadata:** (this commit)

## Files Created/Modified

- `components/catalogue/DiaryFeed.tsx` - Accent translation layer re-pointed by role; header documents the mapping and the deliberate `lib/catalogue/diary.ts` non-touch
- `components/catalogue/DiaryFeed.test.tsx` - 5 new accent-by-role assertions added
- `components/catalogue/StudioNotes.tsx` - Re-skinned onto d9, following `room-stream.ts`'s D-27 conversation split
- `components/catalogue/LyricBlockCard.tsx` - Re-skinned onto d9; all 6 gradients removed; writer-badge state walk and soft-lock resolution documented in the header
- `components/catalogue/LyricBlockCard.test.tsx` - Avatar-count assertions updated to the new class shell; 4 new tests naming the writer-badge/soft-lock assertions for credit/state, not hue

## Decisions Made

See `key-decisions` in frontmatter above. In short: the diary's accent translation layer is the fix point (not the map); Studio Notes mirrors the Room stream's own conversation treatment; the lyric card's writer/singer avatar collapses to one people-accent fill (the owner/collaborator distinction was always the name text, never the colour); and the three soft-lock states are deliberately non-overlapping tokens.

## Deviations from Plan

**1. [Rule 3 - Blocking issue] `components/catalogue/RoomStream.tsx` does not exist in this tree**
- **Found during:** Task 2
- **Issue:** The plan instructed Task 2's header comment to point at `components/catalogue/RoomStream.tsx` "so the two conversation surfaces look like the same product." That file is created by `42-10-PLAN.md`, which has not executed — confirmed via `git log --all --oneline -- components/catalogue/RoomStream.tsx` returning nothing, on any branch, and no `42-10-SUMMARY.md` existing in the phase directory. The plan's premise (that this file already exists from an earlier wave) is false against the actual tree.
- **Fix:** Pointed `StudioNotes.tsx`'s header at `lib/catalogue/room-stream.ts`'s existing D-27 semantic map instead — the real, present source of the shared doing/people/muted treatment — with an explicit note to re-point the comment at `RoomStream.tsx` directly once 42-10 ships. The underlying intent (both conversation surfaces agree on what a colour means) is fully satisfied; only the cross-reference target changed.
- **Files modified:** `components/catalogue/StudioNotes.tsx` (header comment only)
- **Commit:** `3dd74f88`

No other deviations — the rest of the plan executed as written, including the diary's accent-translation fix (the plan's central, pre-identified bug) and all six lyric-card gradient removals.

## Issues Encountered

None beyond the RoomStream.tsx premise issue documented above. `node_modules` was already symlinked into this worktree (per the task brief) and jest/tsc/eslint all ran against it without incident.

## Known Stubs

None. No hardcoded empty values, placeholder text, or unwired data sources were introduced — this is purely a Tailwind-class re-skin.

## Threat Flags

None. No new network endpoints, auth paths, file access patterns, or schema changes were introduced — this plan touches only className strings, header comments, and test assertions in three existing client components.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

- `StudioNotes.tsx` has no automated coverage for its visual result (by plan design) — added to the phase's manual UAT list, specifically: the viewer's-own-note vs. someone-else's-note colour split, the resolved/opacity treatment, and the deep-link highlight ring's solid amber distinctness from the span-marking dashed amber elsewhere in the room.
- Once `42-10-PLAN.md` executes and creates `components/catalogue/RoomStream.tsx`, re-point `StudioNotes.tsx`'s header comment at it directly (currently points at `lib/catalogue/room-stream.ts`), per the original plan's intent.
- Phase 42.1 (the app-wide `money`/`brandindigo`/`lavdim` token rename) should re-point `DIARY_KIND_ACCENT` itself at the canonical names once they exist, and then delete `DiaryFeed.tsx`'s translation-layer duplication of that same semantic split — the header in both `DiaryFeed.tsx` and `lib/catalogue/room-stream.ts` name this as the stated transition.

---
*Phase: 42-writer-s-room-room-shell*
*Completed: 2026-12-06*
