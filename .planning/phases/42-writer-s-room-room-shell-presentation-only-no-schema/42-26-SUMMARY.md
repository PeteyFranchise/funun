---
phase: 42-writer-s-room-room-shell
plan: 26
subsystem: ui
tags: [tailwind, d9, design-system, react]

requires:
  - phase: 42-21
    provides: the d9 role-mapping table (doing/people/attention/primary-action/generic) recorded in TimedTrackPlayer.tsx's header, and the SOLID-vs-DASHED amber resolution (owner, 2026-12-06)
  - phase: 42-25
    provides: the anchored-treatment convention, the money-adjacent accept/dismiss pairing, and the first room-wide enumerated check (which flagged CopyLyricMenu.tsx and MicroReactionBar.tsx as unclaimed)
provides:
  - "WorkPage.tsx's own inline markup (FlowOverlay, Toast, AiInvolvedPrompt, the hum and lyric-lift-offer flow cards, two inline text labels) re-skinned onto d9, zero old-room-token or gradient matches remaining"
  - "FlowOverlay's backdrop class made byte-identical to WriterRoomTabs.tsx's mobile door-open overlay (both now bg-d9bg/80), with a comment on each side pointing at the other"
  - "The phase's closing room-wide enumerated check: 35 files reachable from WorkPage.tsx's own import graph (direct + full transitive depth through components/catalogue/), each checked individually rather than grepped as a directory, with every remaining match attributed to a named category"
  - "Open item 8 closed: the room's reachable set carries zero bg-grad AND zero bg-gradient-* (both spellings), confirmed by this enumeration — WorkCard.tsx's one remaining bg-gradient-to-br is outside the room's reachable set (My Catalogue's CatalogueShelf.tsx, not Writer's Room)"
  - "One new finding not caught by 42-25's enumeration: TakeMarkerExport.tsx (10 real old-token matches), reachable one level deeper than 42-25 went (TakeBrowser -> TimedTrackPlayer -> TakeMarkerExport) and claimed by no plan in this phase"
  - "Two stale WorkPage.test.tsx assertions corrected: one was checking absence of a class string (border-brandindigo ring-2 ring-brandindigo/20) that StudioNotes.tsx had already stopped rendering, passing vacuously; the gradient-free comment was asserting a premise (WorkPage.tsx still has a gradient pending 42-26) this plan's own Task 1 just made false"
affects: ["42.1 (the app-wide money/brandindigo retirement)", "any future plan touching CopyLyricMenu.tsx, MicroReactionBar.tsx, or TakeMarkerExport.tsx"]

tech-stack:
  added: []
  patterns:
    - "FlowOverlay's backdrop (bg-d9bg/80) and WriterRoomTabs.tsx's mobile door-open backdrop are two copies of the same class string by design — FlowOverlay is private to WorkPage.tsx and no dialog library exists in the project. Each carries a comment naming the other and the current line range, so a future edit to one is a prompt to check the other."
    - "The one gradient in this file (AiInvolvedPrompt's 'Yes' button) becomes ink inversion (bg-d9ink/text-d9bg), matching 42-25's accept/dismiss pairing; the paired 'No' action is plain muted outline (border-d9hair, text-d9mu hover:text-d9ink), never a second accent fill."
    - "Top-level modal/dialog panels that sit directly on the page (FlowOverlay's children, AiInvolvedPrompt, the hum and lyric-lift-offer cards) use bg-d9bg as their surface, matching ExistingTakePicker.tsx and LyricCommentsPanel.tsx's own outer-dialog precedent; a raised/floating element not nested inside another panel (Toast) uses bg-d9sf, matching LyricCommentsPanel.tsx's 'no comments yet' box."

key-files:
  created: []
  modified:
    - components/catalogue/WorkPage.tsx
    - components/catalogue/WorkPage.test.tsx
    - components/catalogue/WriterRoomTabs.tsx

key-decisions:
  - "FlowOverlay's backdrop class and WriterRoomTabs.tsx's mobile door-open backdrop are made byte-identical (bg-d9bg/80) rather than merely similar, since both exist specifically to avoid a second overlay treatment in one room; each file's comment now names the other's current line range."
  - "The one gradient usage becomes ink inversion with the dismiss action as a plain muted outline, never a second accent fill, matching 42-25's accept/dismiss pairing rather than inventing a new one for this file."
  - "Top-level dialog/modal panels use bg-d9bg; a raised/floating element not nested inside another panel (Toast) uses bg-d9sf — both choices follow precedent already set by ExistingTakePicker.tsx and LyricCommentsPanel.tsx rather than deriving a new rule."
  - "The enumerated check's scope boundary is components/catalogue/ — components/ui/LearnWhy.tsx and components/collaborators/CollaboratorPicker.tsx are reachable one level further but are shared app-wide primitives, explicitly assigned to Phase 42.1 (the app-wide palette port) rather than this phase; both are named with their match counts rather than silently omitted."

requirements-completed: [WRM-22, WRM-23]

coverage:
  - id: D1
    description: "WorkPage.tsx's own inline markup (FlowOverlay, Toast, AiInvolvedPrompt, the hum and lyric-lift-offer flow cards, two inline labels) re-skinned onto d9 by role; the one gradient usage becomes ink inversion; FlowOverlay's backdrop matches WriterRoomTabs.tsx's mobile overlay byte-for-byte; git diff confined to class strings and comments"
    requirement: "WRM-22"
    verification:
      - kind: unit
        ref: "components/catalogue/WorkPage.test.tsx (42 tests, all passing)"
        status: pass
      - kind: other
        ref: "grep -coE 'brandindigo|brandfuchsia|lavdim|bg-card|text-lav|border-hair|bg-grad|var\\(--grad' components/catalogue/WorkPage.tsx -> 0"
        status: pass
    human_judgment: false
  - id: D2
    description: "The room-wide enumerated check across all 35 files reachable from WorkPage.tsx's own import graph, direct and full transitive depth; three genuine unclaimed findings (CopyLyricMenu.tsx, MicroReactionBar.tsx, TakeMarkerExport.tsx) named and counted; open item 8 closed (zero bg-grad and zero bg-gradient-* in the room's reachable set); two stale WorkPage.test.tsx assertions corrected"
    requirement: "WRM-23"
    verification:
      - kind: unit
        ref: "components/catalogue/WorkPage.test.tsx (42 tests, all passing); npm test -- --runInBand (737 suites / 9537 tests, full repo)"
        status: pass
      - kind: other
        ref: "Per-file grep enumeration recorded in this SUMMARY's Task 2 table (35 files); npm run typecheck:strict, npm run lint (--max-warnings=0), npm run security:migrations:verify, npm run audit:gate — all clean"
        status: pass
    human_judgment: true
    rationale: "The enumerated check proves no file in the reachable set names an old token or gradient class string in markup; it proves nothing about whether the room looks right in the browser. D-26 through D-29's exact hex/radius/font values are manual and bench-verified, per 42-17-PLAN.md's phase-level manual-only list."

duration: ~50min
completed: 2026-12-07
status: complete
---

# Phase 42 Plan 26: WorkPage's own inline markup, and the closing enumerated check — Summary

**Re-skinned the last file in the room's own import graph carrying old-room-token usage (WorkPage.tsx's private FlowOverlay/Toast/AiInvolvedPrompt and two hygiene-flow cards) onto d9, with the FlowOverlay backdrop made byte-identical to WriterRoomTabs.tsx's mobile overlay copy, and ran the phase's closing enumerated check across all 35 files reachable from WorkPage.tsx's own import graph — finding one new unclaimed file (TakeMarkerExport.tsx) that 42-25's shallower enumeration had not reached.**

## Performance

- **Duration:** ~50 min
- **Tasks:** 2 completed
- **Files modified:** 3 (WorkPage.tsx, WorkPage.test.tsx, WriterRoomTabs.tsx comment-only)

## Scope correction before execution

The plan's `depends_on` and objective prose both name `42-20-PLAN.md` ("wires Splits"). **42-20 was deferred out of Phase 42 on 2026-12-07** by the owner-gated rights review (D-31) — there is no Splits tab in this phase and none was added, assumed, or asserted anywhere in this plan's work. The dependency was an ordering concern only (42-20 would have touched the same file in the same wave); since 42-20 never ran, there was nothing to conflict with. Confirmed no `Splits`/`split` tab-item string, test fixture, or import exists anywhere in `WorkPage.tsx` or `WorkPage.test.tsx` before or after this plan's changes.

## Accomplishments

### Task 1 — Re-skin WorkPage's inline markup

- `FlowOverlay`'s backdrop moved from `bg-ink/80` (the old, literal-black page-background token) to `bg-d9bg/80` — now byte-identical to `WriterRoomTabs.tsx`'s mobile door-open overlay class (`fixed inset-0 z-40 flex items-center justify-center bg-d9bg/80 px-6 py-10`), confirmed by direct string comparison, not just visual inspection. A comment on each side now names the other file and its current line range.
- `Toast`'s container, message, "View" link, and dismiss control moved off `border-hairstrong`/`bg-card2`/`text-white`/`text-brandindigo`/`text-lavdim`/`text-lav` onto `border-d9hair`/`bg-d9sf`/`text-d9ink`/`text-d9mu`, following the surface-tier convention established by `LyricCommentsPanel.tsx`.
- `AiInvolvedPrompt`'s card, title, and description moved onto `d9hair`/`d9bg`/`d9ink`/`d9mu`. The one `bg-grad` usage in this file (the "Yes" button) became ink inversion (`bg-d9ink`/`text-d9bg`, `shadow-cta` dropped); the "No" button became a plain muted outline (`border-d9hair`, `text-d9mu hover:text-d9ink`), dropping the `bg-lav/[.06]` fill entirely so there is never a second accent fill alongside the primary's ink inversion.
- The `hum` and `lyric-lift-offer` flow cards (the two remaining `FlowOverlay` children with real old-token usage) moved the same way; the "Lyric Lift" label and the "Start Lyric Lift" button (previously `border-brandindigo/60 bg-brandindigo/15 ... hover:bg-brandindigo/25`) became `text-d9mu` and ink inversion respectively, consistent with the other primary-action buttons touched in this plan.
- Two stray inline text labels (`audioUploadPhase`'s status line, "Writing surface") moved from `text-lavdim`/`text-white` to `text-d9mu`/`text-d9ink`.
- `text-red-300` (the four error-message `<p role="alert">` lines) was deliberately left unchanged — it is a semantic error colour outside the token families this plan's done-criterion regex covers, and recolouring it was not requested and carries no benefit.
- `git diff components/catalogue/WorkPage.tsx` is confined to class strings and one new comment block — no state, effect, handler, query, or prop changed. Confirmed by reading the full diff, not just running the done-criterion grep.
- Done-criterion grep (`brandindigo|brandfuchsia|lavdim|bg-card|text-lav|border-hair|bg-grad|var\(--grad`) against `WorkPage.tsx` returns 0.

### Task 2 — The room-wide enumerated check, and the tests

**Enumeration method, stated explicitly per the plan's instruction:** built from `WorkPage.tsx`'s own `import ... from './...'` statements (30 direct), then recursively through every one of those files' own `./`-relative imports inside `components/catalogue/`, repeated until no new file appeared. This reached a third level of depth (`TakeBrowser` → `TimedTrackPlayer` → `TakeMarkerExport`) that 42-25's enumeration — which went one level transitive — did not reach.

**The enumerated set: 35 files**, listed with the done-criterion grep's result (`brandindigo|brandfuchsia|lavdim|bg-card2?|text-lav|border-hair(strong)?|bg-grad[a-zA-Z-]*|var\(--grad[a-zA-Z0-9]*\)`) against each:

| # | File | Reached via | Old-token matches | Category |
|---|---|---|---|---|
| 1 | `WorkPage.tsx` | (root) | 0 | This plan, Task 1 |
| 2 | `RoomComposer.tsx` | direct import | 0 | clean |
| 3 | `RoomHero.tsx` | direct import | 0 | clean |
| 4 | `GuidingLine.tsx` | direct import | 0 | clean (42-24) |
| 5 | `DiaryFeed.tsx` | direct import | 6 | **not real styling** — all 6 are literal `DIARY_KIND_ACCENT` enum-key strings (`brandindigo: 'text-d9ac'`, `lavdim: 'text-d9mu'`, etc.), a translation layer deliberately left as-is per `42-23-SUMMARY.md` |
| 6 | `WorkHeader.tsx` | direct import | 0 | clean |
| 7 | `WorkRoster.tsx` | direct import | 0 | clean (42-22) |
| 8 | `LyricsPad.tsx` | direct import | 0 | clean |
| 9 | `WriterRoomTabs.tsx` | direct import | 0 | clean (comment-only touch, this plan) |
| 10 | `LyricCommentsPanel.tsx` | direct import | 0 | clean (42-25) |
| 11 | `LyricSuggestionPanel.tsx` | direct import | 0 | clean (42-25) |
| 12 | `LyricHistoryPanel.tsx` | direct import | 0 | clean (42-25) |
| 13 | `HumCaptureButton.tsx` | direct import | 0 | clean |
| 14 | `HumFirstMoment.tsx` | direct import | 0 | clean (42-24) |
| 15 | `ReauthorPrompt.tsx` | direct import | 0 | clean (42-24) |
| 16 | `AiEntryFlow.tsx` | direct import | 0 | clean (42-24) |
| 17 | `WriterRoomPresence.tsx` | direct import | 0 | clean |
| 18 | `SongPassportPanel.tsx` | direct import | 0 | clean (42-22) |
| 19 | `SingerPicker.tsx` | direct import | 0 | clean (42-24) |
| 20 | `ExistingTakePicker.tsx` | direct import | 0 | clean (42-25) |
| 21 | `VersionComparisonPanel.tsx` | direct import | 0 | clean (42-25) |
| 22 | `RecordOverBeatStudio.tsx` | direct import | 0 | clean (42-21) |
| 23 | `ReturnedMixReviewCard.tsx` | direct import | 0 | clean (42-25) |
| 24 | `ProducerHandoffTimeline.tsx` | direct import | 0 | clean (42-22) |
| 25 | `LyricLiftPanel.tsx` | direct import | 0 | clean (42-25) |
| 26 | `StudioNotes.tsx` | direct import | 0 | clean |
| 27 | `RoomStream.tsx` | direct import | 0 | clean |
| 28 | `TakeBrowser.tsx` | direct import | 0 | clean |
| 29 | `RoomTodos.tsx` | direct import | 0 | clean |
| 30 | `RoomDock.tsx` | direct import | 0 | clean |
| 31 | `WriterRoomSongPanel.tsx` | direct import | 0 | clean |
| 32 | `CopyLyricMenu.tsx` | via `LyricsPad.tsx` | 11 | **FINDING** — confirmed, matches 42-25's prior count exactly; claimed by no plan |
| 33 | `MicroReactionBar.tsx` | via `LyricCommentsPanel.tsx`, `StudioNotes.tsx`, `TimedTrackPlayer.tsx` | 9 | **FINDING** — confirmed, matches 42-25's prior count exactly; claimed by no plan |
| 34 | `TimedTrackPlayer.tsx` | via `TakeBrowser.tsx` | 0 | clean (42-21) |
| 35 | `TakeMarkerExport.tsx` | via `TimedTrackPlayer.tsx` | 10 | **NEW FINDING** — not mentioned by 42-25 (one level deeper than that enumeration went); searched every `42-*-PLAN.md` for the filename, zero matches, claimed by no plan |

**Bg-gradient-* (Tailwind form) check, all 35 files:** 0. Combined with the `bg-grad` (custom-token) column above being 0 everywhere except the three confirmed findings (which use neither spelling — their matches are all `border-hair`/`bg-card`/`text-lav`/`brandindigo`, no gradient), **the room's reachable set carries zero of both gradient spellings.** This closes Open Item 8's question: `GuidingLine.tsx` itself is confirmed at 0 (its wash was retired by 42-24, not merely excluded by the regex), and the one remaining `bg-gradient-to-br` in `components/catalogue/` (`WorkCard.tsx:92-93`) is outside the room's reachable set entirely — `WorkCard.tsx` is imported only by `CatalogueShelf.tsx` (My Catalogue), never by anything in this enumeration.

**What this check does not prove**, stated per the plan's own instruction: it proves no file in the enumerated set names an old token or a gradient class string in its markup. It proves nothing about whether the room **looks** right — a Tailwind class string says nothing about rendered colour, and D-26 through D-29's values (the exact hex, radius, and font choices) are manual and bench-verified, not machine-checkable from source. See `42-17-PLAN.md`'s phase-level manual-only list, which already carries every visual item this check cannot speak to (and now also carries `LyricLiftPanel.tsx`'s dashed-provisional textarea and `ReturnedMixReviewCard.tsx`'s people-and-status layout per 42-25's handoff note).

Four files out of the enumerated 35 carry a genuine, unclaimed finding (`DiaryFeed.tsx` is listed above but is NOT one of the four — its matches are enum keys, not styling). The three real findings — `CopyLyricMenu.tsx`, `MicroReactionBar.tsx`, `TakeMarkerExport.tsx` — are not fixed here; see Deviations below for why, and the recommended next step.

### Shared, app-wide components reachable but outside the phase boundary

Two files reachable one level deeper than `components/catalogue/` were checked and found to carry old-token usage, but are explicitly **not** part of this enumeration's 35-file count or its finding/clean categorization, because they are generic, app-wide primitives used far outside the Writer's Room:

- `components/ui/LearnWhy.tsx` (imported by `WorkHeader.tsx`, `WorkRoster.tsx`, `HumFirstMoment.tsx`) — 1 old-token match.
- `components/collaborators/CollaboratorPicker.tsx` (imported by `WorkRoster.tsx`) — 8 old-token matches.

Re-skinning either would change how they render in every other place they are used across the app (split sheets, other collaborator flows, tooltips elsewhere) — exactly the scope `42-CONTEXT.md` assigns to **Phase 42.1, the app-wide palette port**, not this phase. This is a phase-boundary call, not an oversight: both are enumerated here, by name, with their match counts, rather than silently omitted.

## Task Commits

1. **Task 1: Re-skin WorkPage's inline markup** - `c6b3a7b5` (feat)
2. **Task 2: The room-wide enumerated check, and the tests** - `deda33e3` (test)

## Files Created/Modified

- `components/catalogue/WorkPage.tsx` — `FlowOverlay`, `Toast`, `AiInvolvedPrompt`, the `hum`/`lyric-lift-offer` flow cards, and two inline labels re-skinned onto d9; the one gradient usage removed (ink inversion)
- `components/catalogue/WriterRoomTabs.tsx` — comment-only: updated the cross-reference to `FlowOverlay`'s current line range and confirmed byte-identical class match
- `components/catalogue/WorkPage.test.tsx` — two assertions corrected (see Deviations); 42 tests, all passing

## Decisions Made

See `key-decisions`/`tech-stack.patterns` in frontmatter. In short: FlowOverlay's backdrop and WriterRoomTabs' door-open backdrop are now byte-identical by design, each pointing at the other; the one gradient becomes ink inversion with the dismiss action as plain muted outline, never a second accent fill; top-level dialog panels use `bg-d9bg`, a nested/floating element (Toast) uses `bg-d9sf`, both following precedent already set by `ExistingTakePicker.tsx` and `LyricCommentsPanel.tsx`.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Two stale WorkPage.test.tsx assertions**
- **Found during:** Task 2, while renaming token-class assertions per the plan's instruction
- **Issue A:** `WorkPage.test.tsx:363` asserted absence of the literal string `border-brandindigo ring-2 ring-brandindigo/20`, which `StudioNotes.tsx` had already stopped rendering (its real highlight ring is `border-amber-400/60 ring-2 ring-amber-400/30`, SOLID amber per the owner's 2026-12-06 rule). The assertion was passing vacuously — true regardless of whether highlighting actually fired — which is the exact "check prints green while proving nothing" shape named in `CLAUDE.md`'s Verification Gate section.
- **Issue B:** The comment above `WorkPage.test.tsx:745`'s "spends NO gradient on the default render" test stated "WorkPage.tsx:461 still has one... and is 42-26's to re-skin" — a premise this plan's own Task 1 just made false, left stale it would have misled the next reader into thinking the gradient was still outstanding.
- **Fix:** Issue A now asserts absence of the real current highlight-ring class. Issue B's comment now states the gradient is gone, that `renderToStaticMarkup` cannot exercise that flow state directly (no effects/handlers run, and there is no prop to force `flow` into `'ai-question'`), and that the claim is instead backed by the `git diff` review and this SUMMARY's enumeration — not silently dropped.
- **Files modified:** `components/catalogue/WorkPage.test.tsx`
- **Commit:** `deda33e3`

### Findings (not fixed — out of this plan's declared scope)

**2. `CopyLyricMenu.tsx` and `MicroReactionBar.tsx` — confirmed, unchanged from 42-25's report**

Both carry real old-token usage (11 and 9 matches respectively, re-verified line-by-line to rule out enum-key literals), are rendered inside the room, and are claimed by no plan in this phase (searched every `42-*-PLAN.md`'s `files_modified`, zero matches). Not fixed here — both are outside this plan's `files_modified`, and this is the last plan in the phase, so there is no later wave-7 plan to catch them either.

**3. `TakeMarkerExport.tsx` — new finding, not previously reported**

10 real old-token matches (`text-lav`, `border-hairstrong`, `bg-card2`, each appearing twice across its two export-menu popovers for comments and pins). Reached via `TakeBrowser.tsx` → `TimedTrackPlayer.tsx` → `TakeMarkerExport.tsx` — one level deeper than 42-25's enumeration went, which is why it was not caught there. Searched every `42-*-PLAN.md` in this phase directory for the filename: zero matches. Not fixed here — outside this plan's `files_modified`.

**Recommendation for all three:** route to a follow-up plan, likely small (three files, ~30 matches total, same role-mapping table already established by 42-21/42-25 — `MicroReactionBar.tsx` and `TakeMarkerExport.tsx` are both reached via `TimedTrackPlayer.tsx`, which already carries the room's d9 role-mapping header these three could point at). Since this is the phase's last re-skin plan, these three findings are the phase's **known, documented** gap, not a silent one.

No other deviations — the rest of the plan executed as written.

## Issues Encountered

None beyond the two stale assertions documented above, which were caught by this plan's own Task 2 work (not a separate verification pass).

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

The phase's closing claim — "no file the Writer's Room renders names an old room token or a gradient" — is true for 32 of the 35 enumerated files, with the three exceptions named, counted, and attributed to no plan rather than silently passed over. `CopyLyricMenu.tsx`, `MicroReactionBar.tsx`, and `TakeMarkerExport.tsx` are the concrete, scoped input for whoever picks up that follow-up; `42.1` (the app-wide palette port) is the right destination for `LearnWhy.tsx` and `CollaboratorPicker.tsx`'s old-token usage, since both are shared primitives used well outside this room.

---
*Phase: 42-writer-s-room-room-shell*
*Completed: 2026-12-07*

## Self-Check: PASSED

All modified/created files (`components/catalogue/WorkPage.tsx`, `components/catalogue/WorkPage.test.tsx`, `components/catalogue/WriterRoomTabs.tsx`, this SUMMARY) verified present on disk; both task commits (`c6b3a7b5`, `deda33e3`) verified present in `git log --all`.
