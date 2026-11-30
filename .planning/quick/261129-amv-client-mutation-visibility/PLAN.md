---
slug: 261129-amv-client-mutation-visibility
date: 2026-11-29
type: quick
gate: "step 1 of the C2a pre-254 gate"
base: origin/main @ a392c174
---

# Make a failed client mutation visible

**Why now.** Migration 254 is NO-GO until this lands. C2a adds database triggers inside the
artist's own transaction on five producer tables, **with no feature flag**. A failed write that
looks like a success turns a trigger defect into silent data loss on the fields that decide who
gets paid.

## Measured scope, reproducible

309 mutating (POST/PATCH/PUT/DELETE) `fetch` call sites in client code under `app/` and
`components/`. **22 never inspect the response.** The detection heuristic was validated against
three hand-verified handlers and caught all three.

## Tasks

### Task 1 — `lib/api/request.ts`

`apiRequest<T>(url, init): Promise<T>` plus a typed `ApiError` carrying `status` and a safe server
message. Requirements:

- throws `ApiError` on every non-2xx
- parses a JSON error body when present, falls back safely when absent
- handles 204 and non-JSON bodies
- distinguishes HTTP error, network error and `AbortError`
- a resolved fetch promise never implies the mutation succeeded

Pure, no React. Named exports, explicit types, no default export. Unit tested directly.

### Task 2 — the three MetadataStudio handlers, first

These are the C2a-critical ones and two are hand-verified.

- **`saveRelease` (:184-208)** and **`saveTrack` (:232-280)** — both `await fetch` with no `res`
  binding and call `router.refresh()` unconditionally. Add an error state, refresh only on
  success, keep the artist's edited values visible and marked unsaved on failure, offer retry.
  **The values do not currently revert** — `tracks` is client state seeded once at `:133` with no
  prop-sync effect — which is exactly why a visible unsaved marker is essential. Without one the
  UI is indistinguishable from a successful save.
- **`saveFieldToProfile` (:862-880)** — worse, because it affirmatively lies. It runs
  `setSavedState(... true)` unconditionally after an unchecked `await`, printing "Saved" over a
  500. Its `catch` only covers a thrown rejection. Never show "Saved" unless the write succeeded.

Then the remaining 19. **A deliberate fire-and-forget is a legitimate answer** — `PresenceTracker`
is a likely candidate. Do not force an error UI onto one. Record each exemption with a one-line
reason in the Task 3 allowlist rather than skipping it silently.

### Task 3 — `__tests__/client-mutation-error-handling.test.ts`

Walks `app/` and `components/`, finds every mutating fetch call site, and asserts the unchecked
set equals an explicit allowlist of declared exemptions. A new unchecked mutating fetch then fails
CI **by name**. Include a non-vacuity assertion that the walk found a plausible number of files,
following `__tests__/crate-clearance-authority.test.ts`.

## Gate

Full CI validate per `.claude/CLAUDE.md`. Commit only after it passes. Do not push or open a PR.

## Constraints

Worktree off `origin/main`, never `phase46-finding-handoff` (three uncommitted owner documents
there). Never `git add -A`. No dashes in user-facing strings; industry voice. No jsdom, so prove
behaviour at source level plus pure tests of `apiRequest`. No server routes in this task. Do not
touch `lib/vault/readiness.ts`.
