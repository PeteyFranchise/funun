---
phase: 42-writer-s-room-room-shell
plan: 10
subsystem: ui
tags: [nextjs, zod4, supabase, rls, react, tailwind, writers-room]

requires:
  - phase: 42-02
    provides: the d9 token set in tailwind.config.ts / globals.css, and the work_room_messages migration (258)
  - phase: 42-04
    provides: lib/catalogue/room-stream.ts's projectRoomStream() and resolveD9Accent()
  - phase: 42-08
    provides: migration 258 live-established in production, behaviourally verified
provides:
  - "POST /api/works/[workId]/messages — writes a room chat message, author from session only"
  - "DELETE /api/works/[workId]/messages/[messageId] — removes one's own message, 404-over-403 for every not-yours class"
  - "components/catalogue/RoomStream.tsx — the Room tab's conversation renderer, four row shapes, d9 geometry"
affects: [42-13 (realtime event), 42-17 (server-page wiring that mounts RoomStream and wires the two routes)]

tech-stack:
  added: []
  patterns:
    - "Service-role write route with four ordered gates (auth, rate limit, resolveWorkAccess, strict zod schema), modeled move-for-move on notes/route.ts"
    - "Delete route restates every guardrail as a WHERE filter on the delete statement itself, never as a preceding if-only check"
    - "A pure projection module's output type gets a page-side extension type (RoomStreamDisplayRow) for fields the projection deliberately does not carry (peaks), mirroring DiaryFeedEntry's own pattern"
    - "D-02/D-33's comment exclusion is enforced twice: once in the projection module, once again inside the rendering component, so no single point of failure can flood the Room with anchored comments"

key-files:
  created:
    - app/api/works/[workId]/messages/route.ts
    - app/api/works/[workId]/messages/route.test.ts
    - app/api/works/[workId]/messages/[messageId]/route.ts
    - app/api/works/[workId]/messages/[messageId]/route.test.ts
    - components/catalogue/RoomStream.tsx
    - components/catalogue/RoomStream.test.tsx
  modified: []

key-decisions:
  - "Mentions are validated by migration 258's BEFORE INSERT trigger only (validate_work_room_message), not re-validated in the route — its P0001 error is translated to a 400. Documented in the route's own comment per the plan's instruction to pick one validator and say which."
  - "The DELETE route returns 404, not 403, for someone else's message in the same work — a stricter choice than notes/[eventId]/route.ts's 403 for that case — because the plan's own done criteria require all three not-yours classes (cross-work, cross-author, nonexistent) to be response-identical."
  - "RoomStream.tsx derives 'is this my own message' from row.d9Accent === 'd9ac2' gated on row.kind === 'message', rather than adding a new prop — resolveD9Accent() in room-stream.ts already encodes exactly that fact and no other message-kind row can produce it."
  - "Two header comments (POST route, DELETE route, and RoomStream.tsx) deliberately avoid spelling out the literal names of things this plan's own done criteria grep for (the social emitter's module/table names, the raw-HTML render escape hatch, the Markdown renderer) — the prohibition is explained in paraphrase so the grep that proves the prohibition is honored doesn't trip on the prohibition's own description."

requirements-completed: [WRM-01, WRM-02, WRM-03, WRM-22, WRM-23]

coverage:
  - id: D1
    description: "POST /api/works/[workId]/messages — four-gate handler (auth, rate limit, access, schema), author from session only, mentions validated by the DB trigger"
    requirement: "WRM-02"
    verification:
      - kind: unit
        ref: "app/api/works/[workId]/messages/route.test.ts"
        status: pass
    human_judgment: false
  - id: D2
    description: "DELETE /api/works/[workId]/messages/[messageId] — own-message-only delete, every guardrail a WHERE filter, 404-over-403 identical across all three not-yours classes, diary events table never touched"
    requirement: "WRM-03"
    verification:
      - kind: unit
        ref: "app/api/works/[workId]/messages/[messageId]/route.test.ts"
        status: pass
    human_judgment: false
  - id: D3
    description: "RoomStream.tsx — the Room tab's conversation: left/right message bubbles, voice-note bubble with waveform and duration, centred system pill with tabular numerals, D-02/D-33 comment exclusion enforced at the component tier, delete affordance on own rows only, playback through take-transport.ts's single registry"
    requirement: "WRM-01"
    verification:
      - kind: unit
        ref: "components/catalogue/RoomStream.test.tsx"
        status: pass
    human_judgment: true
    rationale: "Manual-only behaviours (pressing play, active-player handover, arrival stagger, typing indicator, scroll position, real-viewport 521px column legibility) are explicitly named in the test header as not observable from static markup in this repo's node-only jest environment."
  - id: D4
    description: "WRM-22/WRM-23 — rate limiting on both routes (30/min per user, fail-closed) and the strict-schema author-field rejection"
    requirement: "WRM-22, WRM-23"
    verification:
      - kind: unit
        ref: "app/api/works/[workId]/messages/route.test.ts#returns 429 with one opaque message when rate limited"
        status: pass
      - kind: unit
        ref: "app/api/works/[workId]/messages/route.test.ts#rejects a body carrying an author field, and never honours it"
        status: pass
    human_judgment: false

duration: 45min
completed: 2026-12-06
status: complete
---

# Phase 42 Plan 10: Writer's Room Room Shell — Room stream and message routes Summary

**The Room tab's conversation renderer (left/right bubbles, voice notes, system pills) plus the POST/DELETE routes for the one client-authored kind the stream carries, all wired through the existing `projectRoomStream()` projection with no new migration.**

## Performance

- **Duration:** 45 min
- **Tasks:** 3
- **Files created:** 6

## Accomplishments

- `POST /api/works/[workId]/messages` writes a `work_room_messages` row with the author taken from `user.id` only — a body-supplied `author` field is rejected by the strict zod schema, never silently dropped.
- `DELETE /api/works/[workId]/messages/[messageId]` removes exactly one's own message, with all three guardrails (message id, work id, author id) restated as WHERE filters on the delete statement, and 404 for every one of the three not-yours classes — cross-work, cross-author, and nonexistent all return the identical payload.
- `components/catalogue/RoomStream.tsx` renders the four row shapes `lib/catalogue/room-stream.ts`'s projection already decided: a message bubble (mirrored for your own vs. someone else's, per D-28's one-corner tail), a voice note (play button, waveform, duration, routed through `take-transport.ts`'s single active-player registry), and a centred system pill using the existing `.tnum` tabular-numerals helper. D-02/D-33's comment exclusion is enforced twice — once in the projection module, once again inside the component — so no single point of failure can flood the Room.

## Task Commits

1. **Task 1: POST a message** — `b70553a0` (feat)
2. **Task 2: DELETE a message, with every guardrail restated as a filter** — `bc41aa35` (feat)
3. **Task 3: RoomStream — the conversation, in d9's measured geometry** — `9627fde3` (feat)

**Plan metadata:** pending (this commit)

## Files Created/Modified

- `app/api/works/[workId]/messages/route.ts` — POST handler; four ordered gates (auth → rate limit → resolveWorkAccess → strict schema); mentions validated solely by migration 258's trigger, its P0001 translated to a 400
- `app/api/works/[workId]/messages/route.test.ts` — all eight plan behaviours, plus two extras (passthrough-on-rate-limit ordering, trigger-error translation)
- `app/api/works/[workId]/messages/[messageId]/route.ts` — DELETE handler; numbered guardrail comment; three WHERE filters on the delete; 404-over-403 for every not-yours class; never names the diary events table
- `app/api/works/[workId]/messages/[messageId]/route.test.ts` — all six plan behaviours, including the three-way payload-identity comparison
- `components/catalogue/RoomStream.tsx` — the Room tab renderer; `RoomStreamDisplayRow` extends the projection's own row type with the one field it deliberately omits (`peaks`); no fetch, no projection, no raw-HTML render escape hatch
- `components/catalogue/RoomStream.test.tsx` — static-markup suite (no jsdom in this repo); manual-only behaviours named by name in the header

## Decisions Made

- **Mentions validated once, by the trigger, not twice.** The plan explicitly required picking one of (a) resolve mentions server-side against membership, or (b) let migration 258's `BEFORE INSERT` validator reject a non-participant mention and translate its error. Chose (b): the trigger already runs for every insert including this service-role one, and a second, hand-written participant check in the route could disagree with the trigger about who counts as a participant — one authority is safer than two.
- **DELETE returns 404 for someone else's message**, diverging from the notes route's 403 for the same case. The plan's own behaviours require all three not-yours classes to produce an *identical* response, which 403-for-cross-author / 404-for-cross-work cannot satisfy. 404 for all three is the choice that satisfies the plan's stated test.
- **`RoomStreamDisplayRow` is a new, locally-defined type**, not an addition to `RoomStreamRow` in `lib/catalogue/room-stream.ts`. The projection module's own header is explicit that it is deliberately loose and that a richer row than its declared type is always fine to hand it — `peaks` belongs to the page's own merge step (per `42-17-PLAN.md`, not this plan), the same way `DiaryFeedEntry` extends `DiaryEntryView` with `playbackUrl`/`playbackDurationSeconds` rather than putting those fields on `describeDiaryEvent`'s return type.
- **Own-message detection reuses `d9Accent` rather than adding a prop.** `resolveD9Accent()` in `room-stream.ts` already returns `'d9ac2'` for a `message`-kind row if and only if its author is the viewer. Gating that check on `row.kind === 'message'` (so it is never confused with a `roster`/`sheet` diary row, which also gets `'d9ac2'` for an unrelated reason) is a safe, already-computed signal — adding a second "isOwn" prop the caller would have to keep in sync would be the actual redundancy.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Two header comments initially failed their own done-criteria grep**

- **Found during:** Task 1 and Task 3, during the done-criteria self-check
- **Issue:** The plan's done criteria require `grep -n 'activity-emit\|activity_events'` (Task 1) and `grep -cE 'dangerouslySetInnerHTML|react-markdown'` (Task 3) to return nothing over the route/component. My first drafts of the explanatory "do not do this" comments spelled out those exact literal strings while explaining the prohibition — which is self-defeating: the grep that is supposed to prove the prohibition is honored instead matched the prohibition's own description.
- **Fix:** Reworded both comments to describe the forbidden pattern in paraphrase (e.g. "the social emitter's module", "a raw-HTML-injecting render escape hatch") rather than naming it literally, while still citing `file:line` pointers to where the full name is documented elsewhere in the codebase. Did the same for the DELETE route's comment, which initially named `work_diary_events` literally against that task's own `grep -n 'work_diary_events'` done criterion.
- **Files modified:** `app/api/works/[workId]/messages/route.ts`, `app/api/works/[workId]/messages/[messageId]/route.ts`, `components/catalogue/RoomStream.tsx`
- **Verification:** Re-ran each grep after the edit; all three now return zero matches. Re-ran the affected test suites; unchanged pass counts.
- **Committed in:** `b70553a0`, `bc41aa35`, `9627fde3` (part of each task's own commit — caught before committing, not as a follow-up fix)

**2. [Rule 1 - Bug] Test UUIDs failed zod 4's `.uuid()` validator**

- **Found during:** Task 1, first test run
- **Issue:** Test fixtures used `aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa`-shaped strings for mention ids. zod 4's `.uuid()` validates the version nibble (the 13th hex digit must be 1–5), so these all-`a`/all-`b`/all-`c` strings failed validation and the "accepts a valid POST" test returned 400 instead of 201.
- **Fix:** Changed the fixture ids to carry a valid version nibble (e.g. `aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa`).
- **Files modified:** `app/api/works/[workId]/messages/route.test.ts`
- **Verification:** Suite passes, 10/10.
- **Committed in:** `b70553a0`

---

**Total deviations:** 2 auto-fixed (1 blocking self-check failure across three files, 1 bug in test fixtures)
**Impact on plan:** Neither changed the plan's design or behaviour — both were caught and fixed before the task commits that introduced them, inside the same task's own verification loop. No scope creep.

## Issues Encountered

None beyond the deviations above.

## User Setup Required

None — no external service configuration required. Migration 258 is already live in production per this plan's own prompt context.

## Next Phase Readiness

- `42-13-PLAN.md` (the realtime event) and `42-17-PLAN.md` (server-page wiring) can now mount `RoomStream` and call both routes — the component's `RoomStreamProps` (`rows`, `onDeleteMessage`) and the routes' request/response shapes are the integration surface.
- `42-17` must supply `peaks` on each `version`-kind row before handing it to `RoomStream` — the component tolerates its absence (empty waveform, no played/unplayed split) but the design calls for it.
- `components/catalogue/WriterRoomPresence.tsx`, `components/catalogue/WorkPage.tsx`, and `components/catalogue/DiaryFeed.tsx` remain untouched, as required by this plan's verification block — confirmed via `git status --short` before committing.
- No blockers. Verification gate (migrations, `typecheck:strict`, `lint --max-warnings=0`, full test suite, `audit:gate`) is green.

---
*Phase: 42-writer-s-room-room-shell*
*Completed: 2026-12-06*

## Self-Check: PASSED

All 6 created files confirmed present on disk. All 3 task commits (`b70553a0`, `bc41aa35`, `9627fde3`) confirmed in `git log`.
