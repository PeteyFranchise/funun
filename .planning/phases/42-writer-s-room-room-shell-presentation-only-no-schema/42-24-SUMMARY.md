---
phase: 42-writer-s-room-room-shell
plan: 24
subsystem: ui
tags: [tailwind, d9, design-system, react]

requires:
  - phase: 42-21
    provides: "The reusable d9 role-mapping table (doing/people/attention/primary-action/generic) recorded in TimedTrackPlayer.tsx's header, and the amber-400 SOLID-vs-DASHED rule (owner, 2026-12-06)"
  - phase: 42-22
    provides: "WorkRoster.tsx's people-accent (d9ac2) treatment of member names and chips, reused here for identity/candidate rows"
  - phase: 42-23
    provides: "DiaryFeed.tsx's decision to keep ai_entry its own distinct blue-400, separate from both d9 accents"
provides:
  - WorkHeader.tsx, GuidingLine.tsx, HumCaptureButton.tsx, HumFirstMoment.tsx, ReauthorPrompt.tsx, AiEntryFlow.tsx and SingerPicker.tsx re-skinned onto d9's dark palette, zero gradients, zero brandindigo/brandfuchsia/lavdim/bg-card/text-lav/border-hair remaining
  - GuidingLine's gradient wash retired entirely (not just the full-saturation spend) under Decision 3; its one-step contract and type-level guard unchanged
  - WorkHeader's title takes font-d9serif (42-04's display face); its splits chip goes neutral rather than reintroduce retired money/money2 tokens
  - HumCaptureButton's mic (idle ring, waveform bars) takes the doing accent (d9ac), matching RecordOverBeatStudio.tsx's identical choice (42-21)
  - ReauthorPrompt's "owned by no one" chip takes the people accent (d9ac2) — an authorship moment, not an AI-provenance one
  - AiEntryFlow's receipt keeps ai_entry's own distinct blue-400 (42-23's choice); all four gradients retired for ink inversion; citation renders byte-identical
  - SingerPicker's candidate names and checkbox take the people accent (d9ac2), matching WorkRoster (42-22)
affects: ["42-25", "42-26"]

tech-stack:
  added: []
  patterns:
    - "d9 role mapping, continued from 42-21/22/23: map by what a token MEANS, not by 1:1 renaming"
    - "A gradient wash (border/background tint, not the full bg-grad spend) is still a gradient under Decision 3 and must be retired entirely, not merely downgraded"
    - "An opaque status word with no local branching logic (e.g. WorkHeader's splitsStatus) gets the neutral/generic tone rather than an invented emerald/rose/amber triad the component has no basis to pick"

key-files:
  created: []
  modified:
    - components/catalogue/WorkHeader.tsx
    - components/catalogue/WorkHeader.test.tsx
    - components/catalogue/GuidingLine.tsx
    - components/catalogue/GuidingLine.test.tsx
    - components/catalogue/HumCaptureButton.tsx
    - components/catalogue/HumCaptureButton.test.tsx
    - components/catalogue/HumFirstMoment.tsx
    - components/catalogue/HumFirstMoment.test.tsx
    - components/catalogue/ReauthorPrompt.tsx
    - components/catalogue/ReauthorPrompt.test.tsx
    - components/catalogue/AiEntryFlow.tsx
    - components/catalogue/AiEntryFlow.test.tsx
    - components/catalogue/SingerPicker.tsx
    - components/catalogue/SingerPicker.test.tsx

key-decisions:
  - "GuidingLine's gradient-tinted border and faint wash — which the file's own prior comment described as a deliberate lesser spend, never the full bg-grad — is retired entirely under Decision 3, not merely kept at the lesser spend. The row is now a plain border-d9hair/bg-d9sf surface, and the step's one action is ink inversion (bg-d9ink/text-d9bg), matching d9's own primary button. The one-step contract and its type-level guard (GuidingLineProps['step']: GuidingLineStep | null, never an array) are unchanged."
  - "WorkHeader's splits chip (`Splits: {splitsStatus}`) moves from the retired money/money2 tokens to a NEUTRAL tone (border-d9hair/bg-d9sf/text-d9mu), not an invented status colour. splitsStatus arrives as an opaque state word with no local good/bad branching — unlike SongPassportPanel's real status triad (42-22), this component cannot responsibly pick emerald/rose/amber per value without inventing logic the plan never asked for, and reintroducing money/money2 was explicitly out of bounds."
  - "WorkHeader's owner-handle and contributor-name chips take the people accent (d9ac2), matching WorkRoster's identical treatment of member names (42-22) — these are the same category of fact (a name on the song)."
  - "WorkHeader's title takes font-d9serif (42-04's display face) for the first time in this codebase; the surrounding metadata inherits font-d9sans via the container. Per the open-items note, these classes fall back to system fonts today since the CSS variables they point at don't exist yet — the class is still correctly applied so the component is ready the moment 42-04's open item resolves."
  - "HumCaptureButton's mic (idle ring border, the live waveform bars) and its one gradient on the record circle all move to the doing accent (d9ac), matching RecordOverBeatStudio.tsx's identical mic treatment (42-21) — the two mics in the room now match. The capability-degradation behaviour (unsupported -> no render + onUnsupported callback; denied -> inline error with the upload path named) is untouched."
  - "ReauthorPrompt's 'owned by no one' chip moves from the AI-provenance blue-400 (shared literally with AiEntryFlow's receipt heading) to the people accent (d9ac2) — this is a deliberate re-categorisation, not a copy of AiEntryFlow's choice. The plan's own framing is that this moment is about AUTHORSHIP (who claims the part), adjacent to the fact that moves splits, which is a people fact under D-27, distinct from the AI-provenance fact AiEntryFlow's receipt renders. Its primary action drops the gradient for ink inversion, matching the room's other primary CTAs."
  - "AiEntryFlow's ReceiptBlock keeps its ai_entry kind's own distinct blue-400 — unchanged — because DiaryFeed.tsx (42-23) already decided this exact fact (an AI-entry row is provenance, neither playback nor people, so it gets neither d9 accent) and this flow is where that citation originates; re-deciding it here would let the two disagree. All four gradients in TwoDoorMode and ConversationalMode are retired for ink inversion (bg-d9ink/text-d9bg). The emerald/amber status colours on the two-door hints ('the safe path' / 'we'll show you how to make it yours') are untouched — a status triad, not a role this re-skin touches."
  - "SingerPicker's candidate rows (name text, the selection checkbox's accent colour) take the people accent (d9ac2), matching WorkRoster's identical treatment of member names (42-22). The cast-vs-uncast distinction (selection state) and the member-vs-guest distinction (SOURCE_LABELS text) were never carried by colour before this pass either — confirmed by reading the component, matching WorkRoster's own finding at 42-22 — so neither distinction is affected by giving every name the same accent."

requirements-completed: [WRM-22, WRM-23]

coverage:
  - id: D1
    description: "WorkHeader.tsx and GuidingLine.tsx re-skinned onto d9 tokens by role; GuidingLine's gradient (wash and border tint both) fully retired with ink-inversion primary action; the one-step contract and type-level guard unchanged; WorkHeader's title takes font-d9serif, identity chips take the people accent, splits chip goes neutral rather than reintroduce money/money2; 33 measured usages plus 3 gradients re-skinned"
    requirement: "WRM-22"
    verification:
      - kind: unit
        ref: "components/catalogue/WorkHeader.test.tsx (17 tests, all passing) and components/catalogue/GuidingLine.test.tsx (9 tests, all passing, including the unchanged type-level @ts-expect-error assertion) and lib/catalogue/guiding-line.test.ts (unmodified, all passing)"
        status: pass
      - kind: other
        ref: "grep -coE 'brandindigo|brandfuchsia|lavdim|bg-card|text-lav|border-hair|bg-grad|var\\(--grad' on both files -> 0; git diff lib/catalogue/guiding-line.ts -> 0 lines (file untouched)"
        status: pass
    human_judgment: false
  - id: D2
    description: "HumCaptureButton.tsx, HumFirstMoment.tsx and ReauthorPrompt.tsx re-skinned; the mic (idle and live indicator) takes the doing accent; capability degradation and the denied-permission inline error survive untouched; ReauthorPrompt's authorship chip takes the people accent and its primary action drops its gradient; 29 measured usages re-skinned"
    requirement: "WRM-23"
    verification:
      - kind: unit
        ref: "components/catalogue/HumCaptureButton.test.tsx (5 tests), components/catalogue/HumFirstMoment.test.tsx (9 tests), components/catalogue/ReauthorPrompt.test.tsx (8 tests) — all 22 passing"
        status: pass
      - kind: other
        ref: "grep -coE 'brandindigo|brandfuchsia|lavdim|bg-card|text-lav|border-hair|bg-grad|var\\(--grad' on all three files -> 0"
        status: pass
    human_judgment: false
  - id: D3
    description: "AiEntryFlow.tsx and SingerPicker.tsx re-skinned; four gradients in AiEntryFlow retired for ink inversion; the AI-entry receipt keeps its own distinct blue-400 matching DiaryFeed's 42-23 choice; the citation renders byte-identical; SingerPicker's candidate rows take the people accent matching WorkRoster's 42-22 choice; 65 measured usages plus 4 gradients re-skinned"
    requirement: "WRM-22"
    verification:
      - kind: unit
        ref: "components/catalogue/AiEntryFlow.test.tsx (14 tests, including a new citation byte-identity assertion) and components/catalogue/SingerPicker.test.tsx (5 tests) — all 19 passing"
        status: pass
      - kind: other
        ref: "grep -coE 'brandindigo|brandfuchsia|lavdim|bg-card|text-lav|border-hair|bg-grad|var\\(--grad' on both files -> 0; no bg-gradient/bg-grad class string remains in either"
        status: pass
    human_judgment: false

duration: ~75min
completed: 2026-12-07
status: complete
---

# Phase 42 Plan 24: Writer's Room header and the five moment-flows re-skin Summary

**Re-skinned the room's header (WorkHeader) and its five entry-and-moment flows (GuidingLine, HumCaptureButton, HumFirstMoment, ReauthorPrompt, AiEntryFlow, SingerPicker) onto d9's dark palette, with every gradient in scope retired and the two plan-wide product rules — GuidingLine's one-step contract and AiEntryFlow's verbatim citation — confirmed unchanged.**

## Performance

- **Duration:** ~75 min
- **Tasks:** 3 completed
- **Files modified:** 14 (7 components + 7 tests)

## Accomplishments

- **WorkHeader.tsx**: title takes `font-d9serif` (42-04's display face, applied for the first time in this codebase — see Known Stubs below); owner/contributor identity chips take the people accent (d9ac2), matching WorkRoster (42-22); the splits chip moves to a neutral tone rather than reintroduce the retired money/money2 tokens, since `splitsStatus` is an opaque word this component has no basis to colour-code; the vocal-state toggle reuses WorkRoster's exact selected/unselected class pattern.
- **GuidingLine.tsx**: its gradient-tinted border and faint wash — both, not just the full `bg-grad` spend the old comment called out — are retired under Decision 3. The row is a plain `border-d9hair bg-d9sf` surface; the step's action is ink-inverted (`bg-d9ink text-d9bg`). The one-step contract (`GuidingLineStep | null`, never an array) and its `@ts-expect-error` type-level guard are byte-unchanged.
- **HumCaptureButton.tsx**: the mic's idle ring, live waveform bars, and the one gradient on the record circle all move to the doing accent (d9ac), matching RecordOverBeatStudio.tsx's identical mic treatment (42-21) — the room's two mics now match. The unsupported/denied degradation paths are untouched behaviour.
- **HumFirstMoment.tsx**: re-skinned as plain d9ink/d9mu framing chrome around HumCaptureButton; `bg-ink` moves to `bg-d9bg` for palette consistency with the rest of the room.
- **ReauthorPrompt.tsx**: a deliberate re-categorisation — its "owned by no one" chip moves from the AI-provenance blue-400 (shared literally with AiEntryFlow's receipt) to the people accent (d9ac2), because this moment is about authorship, not AI provenance. Its primary action drops the gradient for ink inversion.
- **AiEntryFlow.tsx**: all four gradients (two-door selected door, selected chip, and two conversational-mode CTAs) retired for ink inversion. The receipt's `ai_entry` kind keeps its own distinct blue-400 — unchanged — following DiaryFeed.tsx's (42-23) prior decision on the same fact rather than re-deciding it. The citation still renders verbatim (confirmed byte-identical in a new test); the when-in-doubt routing and the conversational/two-door split are untouched.
- **SingerPicker.tsx**: candidate names and the selection checkbox take the people accent (d9ac2), matching WorkRoster (42-22). Confirmed the cast/uncast and member/guest distinctions were never carried by colour before this pass (selection state and label text do that work), so giving every name the same accent costs nothing.
- Confirmed no behavioural diff via `git diff` in all seven component files — confined to class strings, header/inline comments, and the tests' token assertions.

## Task Commits

Each task was committed atomically:

1. **Task 1: WorkHeader and GuidingLine** - `ed5fb0ca` (feat)
2. **Task 2: The hum flow and the reauthor prompt** - `758ff86f` (feat)
3. **Task 3: AiEntryFlow and SingerPicker** - `d1474bc5` (feat)

**Plan metadata:** (this commit)

## Files Created/Modified

- `components/catalogue/WorkHeader.tsx` / `.test.tsx`
- `components/catalogue/GuidingLine.tsx` / `.test.tsx`
- `components/catalogue/HumCaptureButton.tsx` / `.test.tsx`
- `components/catalogue/HumFirstMoment.tsx` / `.test.tsx`
- `components/catalogue/ReauthorPrompt.tsx` / `.test.tsx`
- `components/catalogue/AiEntryFlow.tsx` / `.test.tsx`
- `components/catalogue/SingerPicker.tsx` / `.test.tsx`

## Decisions Made

See `key-decisions` in frontmatter above. In short: GuidingLine's gradient (wash included) is fully retired, not downgraded; WorkHeader's splits chip goes neutral rather than reintroduce money/money2; the title gets `font-d9serif` even though it falls back to system fonts today; HumCaptureButton's mic matches RecordOverBeatStudio's doing-accent choice; ReauthorPrompt's authorship chip is deliberately re-categorised from AI-provenance blue to the people accent; AiEntryFlow's receipt keeps DiaryFeed's prior blue-400 decision rather than re-deciding it; SingerPicker's names take the people accent matching WorkRoster.

## Deviations from Plan

None — plan executed as written. The plan's own instructions anticipated the one judgment call this task set required (how far to retire GuidingLine's gradient — the old comment described a "wash, never the full spend" that itself still needed retiring under Decision 3), and the plan's own text ("replace it with the surface token and a hairline") already specified the resolution, so this was not an unplanned discovery requiring a Rule 1-4 deviation.

## Issues Encountered

None. All three tasks' verification suites passed on the first implementation pass after the WorkHeader source-level grep test was adjusted to read the file directly rather than the rendered markup (the rendered markup includes the shared, out-of-scope `LearnWhy` component, which still legitimately carries pre-d9 classes — the plan's own done-criterion grep is a source-level check, and the test now matches that).

## User Setup Required

None — no external service configuration required.

## Known Stubs

None that block this plan's goal. One forward-looking note, not a stub: `font-d9serif`/`font-d9sans` are applied to `WorkHeader.tsx`'s title and container for the first time in this codebase, but — per the phase's own open item 1 — the CSS variables those Tailwind font-family tokens point at (`--font-d9-serif`, `--font-d9-sans`) do not exist yet, so both classes currently fall back to their system-font stacks with no visible effect. The class is correctly applied now so the header is ready the moment that open item resolves; no test asserts serif rendering, per this plan's own instruction not to.

## Next Phase Readiness

Plans 25-26 should continue reusing 42-21's role-mapping table (in `TimedTrackPlayer.tsx`'s header) rather than re-deriving it, and should check any AI-provenance or authorship-adjacent moment against this plan's distinction (AI provenance = blue-400, unchanged from 42-23; authorship = people accent d9ac2, this plan's own re-categorisation of ReauthorPrompt) rather than assuming the two are interchangeable.

---
*Phase: 42-writer-s-room-room-shell*
*Completed: 2026-12-07*

## Self-Check: PASSED

All seven modified component files and their seven test files verified present on disk; all three task commits (`ed5fb0ca`, `758ff86f`, `d1474bc5`) verified present in `git log --oneline`. Full verification gate run and green: `npm run security:migrations:verify` (pass), `npm run typecheck:strict` (clean), `npm run lint` (zero warnings), `npm test -- --runInBand` (737 suites / 9530 tests, all passing, including the unmodified `__tests__/client-mutation-error-handling.test.ts` line-pinned suite).
