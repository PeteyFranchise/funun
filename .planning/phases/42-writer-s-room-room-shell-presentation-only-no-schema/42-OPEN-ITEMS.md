# Phase 42 — open items carried across waves

Things that are NOT in any plan's done-criteria and will be lost if nobody
re-reads this. Opened after Wave 1, 2026-12-05.

## 1. 42-04 Task 2 is DEFERRED and the plan is therefore INCOMPLETE

**Owner decision, 2026-12-05.** Tasks 1 and 3 are committed (`5362a012`,
`860a4454`). **Task 2 is not done.**

The plan's premise was false: it says `app/layout.tsx:2-8` loads Inter through
`next/font/google`. It does not — `app/layout.tsx:2` uses `next/font/local` with
seven self-hosted `.woff2` subsets, changed deliberately in commit `5698c8af`
*"fix(build): self-host Inter so builds stop depending on Google (#220)"* because
`next/font/google` fetches at build time and failed two unrelated PRs (#215, #219)
in three hours. `app/fonts/PROVENANCE.md` documents it.

**Decided:** self-host Instrument Serif and Instrument Sans the same way, both
SIL OFL. **Deferred:** sourcing the files, so the task is open.

**What this means for every wave until it closes:** `tailwind.config.ts` carries
`d9serif` / `d9sans` pointing at `--font-d9-serif` / `--font-d9-sans`, and **those
CSS variables do not exist yet.** Anything using those classes silently falls back
to the system stack. **Do not rely on serif rendering, and do not write a test
asserting it, until this closes.**

**Closing it needs:** the two woff2 families vendored into `app/fonts/`, a
`next/font/local` block in `app/layout.tsx` matching Inter's pattern, the two CSS
variables wired, and a `PROVENANCE.md` entry.

## 2. `42-RESEARCH.md` carries the same false font claim — CORRECTED

`42-RESEARCH.md:1683` (and per the 42-04 executor, `:1885` and `:1897`) repeated
the `next/font/google` claim. Corrected in place so the next phase that reads it
is not misled the same way.

## 3. Requirement tracking does not work for this phase

`gsd-tools query requirements.mark-complete WRM-xx` returns `not_found` for every
WRM id. They exist only as rows in the traceability table, not as the checkbox
entries the tool flips — confirmed independently by the 42-01 and 42-02 executors
across six ids.

**Consequence:** none of WRM-01…WRM-28 will auto-mark. Per-requirement completion
for Phase 42 has to be read off the plan SUMMARYs instead. Worth fixing once
rather than hitting it in 26 more plans.

## 4. `state.advance-plan` and `state.record-metric` error on this STATE.md

This project's `STATE.md` is heavily prose-narrated rather than the shape the tool
expects. 42-02 declined to hand-edit a large file under concurrent write, which was
right. Plan progress is therefore **not** being recorded automatically either.

## 5. Orchestration hazard, fixed from Wave 2 onward

Wave 1 ran four executors in ONE working tree, so they shared a git index. Three
of the four hit it: two had commits capture a sibling's staged files, and 42-02 had
a sibling's `git reset` drop its commit out of reachable history twice. All were
caught and reversed, and the audit found every commit cleanly scoped with nothing
lost — but that was timing, not design.

**From Wave 2: one isolated `git worktree` per plan.**
