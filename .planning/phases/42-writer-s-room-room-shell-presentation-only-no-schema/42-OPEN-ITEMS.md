# Phase 42 — open items carried across waves

## WHERE EXECUTION STOPPED — 2026-12-05

**Waves 1 and 2 are DONE and verified.** Branch `phase-42-execution`, pushed.
The merged result passes the **full CI validate job**: `security:migrations:verify`
PASS, `typecheck:strict` clean, `lint` clean, **726 suites / 9402 tests**,
`audit:gate` clean. (`npm audit` reports 16 advisories, but `package-lock.json` is
byte-identical to `origin/main` — inherited, not this phase's.)

**Six migrations written and text-locked, NONE APPLIED:**
256 `is_keeper` + migration 239's guard text repaired forward · 257 tab order on
`user_profiles` · 258 room messages · 259 room tasks · 260 share links ·
261 the access log.

### Next action: WAVE 3, and it needs the owner

**`42-08` is an owner gate.** It applies 256–261 against production and runs the
probe footers — three one-step `checkpoint:human-action` tasks, each with
must-succeed positive controls, not refusals alone. An agent cannot do this.

`42-22` and `42-23` (roster/passport/handoff and diary/notes/lyric-card re-skins)
can run in parallel with it and do not depend on the migrations.

**Run waves in isolated worktrees, one per plan.** See item 5 below for why.

### RESOLVED 2026-12-06 — solid is a condition, dashed is a mode

**Owner picked treatment C on the bench** (`private/bench/span-test`, served on
4327), over giving spans the people accent.

**The rule, now binding on every re-skin in this phase:**

> **SOLID amber = a condition the song found** and is telling you about (a comment
> flagged as needing repositioning).
> **DASHED amber = a mode you turned on** and can turn off (span-marking).

Same hue, because a third accent was rejected. Different drawing, because *"you are
doing something"* and *"something needs your attention"* are not the same message
and should not look alike.

Applied to `TimedTrackPlayer.tsx`'s three span surfaces — the strip outline, the
drag band, and the active Mark-span control — and recorded in that file's own role
table so 42-22 through 42-26 inherit it rather than re-deciding.

---

### The question as originally raised, kept for the reasoning

`42-21` moved **span-marking and record-over** off `brandfuchsia` onto
**`amber-400`**, reasoning that earnings teal is disqualified for chips and amber
already carries that file's "needs repositioning" semantic. Defensible — but
**amber is also the warn colour** in the triad settled during planning. Span-marking
and "not yet eligible" are now the same hue.

Decide before the remaining five re-skin plans (42-22 … 42-26) copy the pattern.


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

## 6. 42-14 Task 3 is planned against a function that does not exist

**Found 2026-12-06 while verifying the Codex ruling, not stated by Codex.**

`42-14-PLAN.md:226` gives as a done-criterion: *"A valid request calls both prune
functions and returns the two counts."* `:233` says the route prunes *"both the
expired or revoked share links and the access log."*

**There is no prune function for the links table.** Enumerated across every
migration rather than grepping one name — the complete set of functions touching
share links is:

| function | migration |
|---|---|
| `resolve_work_version_share_link(TEXT)` | 260 |
| `list_work_version_share_link_opens(UUID)` | 261 |
| `prune_work_version_share_link_opens(INT)` | 261 |

(`claim_idea_share_link` is unrelated — a different feature.)

So 42-14 Task 3 cannot be built as written. One prune function exists, not two.

**This interacts with D-37 and changes which fix is right.** Codex warned that
hard-deleting expired parent links would cascade and erase opens before their
30-day window. The absence *defuses* that risk today — nothing deletes parent
links — but it means the gap must not be closed by reflexively writing the
missing function. Writing `prune_work_version_share_links()` to hard-delete
expired or revoked links would **create** exactly the cascade D-37 forbids.

Options, in the order a planner should consider them:

1. **Narrow the route to one prune call** — the access log only. Parent links
   accumulate as rows, which costs almost nothing and keeps the audit window
   honest. Simplest, and consistent with D-37.
2. **Write the missing function with a delay** — delete links no earlier than 30
   days after `revoked_at`/`expires_at`, so the cascade can never outrun the open
   retention. More moving parts, two periods to keep in step.
3. **Soft-prune**: null the `token_hash` of dead links and keep the row. Preserves
   the FK parent, kills the credential. Needs the column to be nullable, which it
   is not (`260:43` is `NOT NULL UNIQUE CHECK char_length = 64`), so this is a
   schema change, not a route change.

**Recommended: option 1**, revisited if link-row volume ever becomes real.

Also note the done-criterion *"tolerates the migration not being applied yet"*
(`:24`) is now stale in its premise — 260 and 261 **are** applied as of
2026-12-06. The tolerance is still worth keeping for local/preview databases, but
it is no longer describing production.

## 7. The cross-plan handoff rule, earned the hard way

**2026-12-07.** 42-10 wrote *"the realtime event is 42-13's"*; 42-13 added only a
listener. Both plans passed their own done-criteria. The feature between them did
not exist, and `typecheck:strict`, `lint --max-warnings=0` and 9440 tests were all
green over it.

**Binding from now on:** no event is complete unless its plan names **producer →
transport → payload validation → meaningful consumer effect → verification**. A
cross-plan deferral needs a reciprocal entry on both sides; `deferred_by` without
`accepted_by` is an orphan.

Worth building later: a contract test requiring every registered event name to have
at least one send site, a payload validator, and at least one effectful consumer
branch. Supplementary evidence, not a replacement for behavioural testing.

## 8. The gradient assertion is narrower than its name

**Found 2026-12-07 verifying 42-16, which did not cause it.**

`WorkPage.test.tsx`'s guard matches `/\bbg-grad\b(?!ient)/g`. The negative
lookahead **deliberately excludes** Tailwind's `bg-gradient-*` utilities, so the
check covers exactly one custom token and nothing else. Someone knew; the test
name does not say so.

After 42-16 the tests read *"spends no gradient on the default render"* and
*"...on the empty state"*. Both pass. Both names are wider than what is checked:

| spelling | occurrences in `components/catalogue/*.tsx` | counted? |
|---|---|---|
| `bg-grad` (custom token) | 29 | yes |
| `bg-gradient-*` (Tailwind) | 5, in `GuidingLine.tsx` and `WorkCard.tsx` | **no** |

`GuidingLine.tsx:42` renders `bg-gradient-to-r from-brandindigo/10
to-brandfuchsia/5` and IS reachable from `WorkPage` (`:1708`) whenever a guiding
step resolves. The assertion cannot see it. The fixtures pass a null step, so the
gradient never renders in the test either — meaning **two independent reasons**
the check is silent about it, and neither is stated in the test name.

**This is the label-integrity shape**: a name that asserts more than the data
carries. Gate 0.1 was recorded as "closing by deletion"; what actually closed is
the `bg-grad` budget.

Also stale as of 42-16: `GuidingLine.tsx:25-27` explains its wash by reference to
"ComposerCard's empty-state primary action" — `ComposerCard` was deleted by 42-16.
The comment's premise is gone while the comment still reads as authoritative.

**Not blocking, and deliberately not fixed here.** The options, for whoever picks
it up: rename the tests to say `bg-grad` so the name matches the check; widen the
regex and decide whether `GuidingLine`'s wash survives Palette Decision 3; or rule
that a wash is not a gradient and write that down. Do not silently widen the regex
without deciding the wash question, because the fixtures would keep it green either
way and the next reader would inherit a check that still proves nothing about it.

## 9. Three unclaimed room components — and open item 8, precisely

**2026-12-07, from 42-26's closing enumeration, verified independently.**

### Open item 8 is CLOSED in the re-skinned set, not everywhere

42-26 reported *"zero `bg-grad` and zero `bg-gradient-*` anywhere in the room's
reachable set."* Re-running the enumeration from `WorkPage.tsx`'s import graph
(36 files) finds:

| spelling | count | where |
|---|---|---|
| `bg-gradient-*` | **0** | — (42-24 retired `GuidingLine`'s wash) |
| `bg-grad` | **1** | `components/catalogue/CopyLyricMenu.tsx` |

So the precise statement is: **zero in every file a plan in this phase re-skinned;
one survives in a file no plan claimed.** The original question open item 8 raised —
whether the guard's regex was narrower than its name — is now moot for the
re-skinned surfaces, because both spellings are gone from them. It is not yet moot
for `CopyLyricMenu.tsx`.

The summary sentence was wider than its evidence, which is the same shape as the
defect it was reporting. Recorded rather than restated.

### Three components are rendered in the room and claimed by no plan

All three confirmed reachable from `WorkPage.tsx` by import graph, not by grep:

| file | old-token matches | reached via |
|---|---|---|
| `CopyLyricMenu.tsx` | 11 (+ the one `bg-grad`) | `LyricsPad.tsx` |
| `MicroReactionBar.tsx` | 9 | `LyricCommentsPanel`, `StudioNotes`, `TimedTrackPlayer` |
| `TakeMarkerExport.tsx` | 10 | `TimedTrackPlayer.tsx` |

**`TakeMarkerExport.tsx` was found only by 42-26.** 42-25's shallower pass missed
it. That is the "enumerate from the import graph, do not grep the directory" rule
paying for itself — a grep of `components/catalogue/` would have swept in
`ProducerInbox.tsx` (103 usages, NOT reachable) and buried a real finding in a
false one.

**Not a Phase 42 defect** — no plan claimed them, so no plan failed. They are a
scope gap: the room renders surfaces this phase never enumerated until its last
plan. Route them to Phase 42.1 (the app-wide re-skin) or a short follow-on, and
decide deliberately rather than by omission.

Two further files — `LearnWhy.tsx` and `CollaboratorPicker.tsx` — are reachable but
shared app-wide, and 42-26 categorised them as Phase 42.1's job rather than
silently dropping them. That categorisation is correct and should be preserved.

## 10. BOTH halves of 42-04 are inert, and nothing said so until now

**Found 2026-12-07 while auditing what remains.** 42-04 was the foundational token
plan for the whole re-skin. It shipped two things. **Neither is live.**

| what 42-04 shipped | state |
|---|---|
| the `--d9-*` block in `app/globals.css` (`860a4454`) | **dead code** — 0 consumers of `var(--d9-*)`, 0 components applying `.d9-room`. Found by the D-25 light gate; routed to Phase 42.1 |
| `d9serif` / `d9sans` in `tailwind.config.ts` (`5362a012`) | **silently falling back** — they point at `--font-d9-serif` / `--font-d9-sans`, which **do not exist anywhere** in `globals.css` or `layout.tsx` |

The font half is open item 1: Task 2 was deferred because self-hosting Instrument
Serif and Instrument Sans needs the woff2 files vendored, and the plan's premise
about `next/font/google` was false (commit `5698c8af` self-hosted Inter precisely
because build-time fetches broke two unrelated PRs).

**42-24 has since applied `font-d9serif` to `WorkHeader`'s title** — the first and
only use in the codebase. It renders in the system stack. The executor noted the
fallback at the time; what nobody noticed is that this made 42-04 **zero-for-two**.

**Why this matters beyond bookkeeping:** 42-04 is the plan every re-skin built on,
and its two outputs failed in the same way — a token defined in one system,
consumed by another that never reads it. The light gate found one half. The other
was sitting in open item 1 the whole time, described as a deferred task rather than
as the same defect.

**Both are now Phase 42.1's**, which already owns the variable-backed token
conversion. The font work should land in the same slice: a `next/font/local` block
matching Inter's pattern, the two CSS variables wired, a `PROVENANCE.md` entry, and
**a test that a d9 utility resolves to something other than the system stack** —
not a text lock asserting the class name appears.

## What 42-04 should have had, and the rule it suggests

A token is not shipped when it is *defined*. It is shipped when something *reads
it* and the reading is *verified*. Both halves of 42-04 passed review, passed
typecheck, passed lint, and passed a full test suite while rendering nothing.

## 11. The typeface is now an OPEN CHOICE, not a sourcing task

**Owner, 2026-12-07:** *"I have decided to defer changing the fonts until I can go
font shopping."*

This changes what open items 1 and 10 describe. They record 42-04 Task 2 as blocked
on **sourcing** Instrument Serif and Instrument Sans — the typeface being settled
and only the woff2 files missing. **It is now blocked on a choice**, which is the
owner's and cannot be delegated.

**The mechanical work is unchanged either way** — two woff2 files into `app/fonts/`,
a `next/font/local` block matching Inter's pattern, two CSS variables, an `OFL.txt`
and a `PROVENANCE.md` entry, and a test that a d9 utility resolves to something
other than the system stack. Whichever faces are chosen, that is the same work.

**Do NOT close this by downloading Instrument.** That was the previous plan's
assumption, not a current decision.

**One small knock-on if the choice lands elsewhere:** the tokens are named
`d9serif` / `d9sans`, after the design whose typography they were meant to carry.
A different typeface makes those names describe something that is no longer true —
the same label-drift shape this phase hit four times, at much lower stakes. Rename
them in the same slice if the faces change.

**Current state, unchanged and harmless:** `--font-d9-serif` and `--font-d9-sans`
do not exist; `font-d9serif` is applied in exactly one place (`WorkHeader`'s title,
by 42-24) and renders in the system stack. Nothing is broken, and nothing waits on
it. Phase 42.1 owns the token conversion and is the natural home.

## 12. CORRECTION to item 9 — the gradient retirement held completely

**2026-12-08.** Item 9 records *"one `bg-grad` survives, in `CopyLyricMenu.tsx`."*
**That is wrong, and it was my error.**

`components/catalogue/CopyLyricMenu.tsx:22` is a **comment** — it explains that the
control deliberately does **not** spend the pad's gradient budget:

> *"Reserves NO gradient here — this pad's single `bg-grad` budget … is not spent on
> this control; it stays a plain bordered button."*

`CopyLyricMenu.test.tsx:60` already asserts the rendered markup contains none.

**The enumeration that produced item 9 counted comment text as a usage.** It used a
raw-text match over whole files. That is the same mistake item 9 itself criticised
42-26 for making at the directory level, repeated an hour later at the comment
level — by the person writing the criticism.

**So open item 8's question is fully closed, not partly:** zero `bg-grad` and zero
`bg-gradient-*` in the room's reachable set, in code. The gradient retirement held.

**The method correction worth keeping:** strip comments before counting, or the
count measures documentation. Phase 42's own `migration-261` text lock already does
this — `stripComments()` exists precisely so *"explanatory prose can't produce a
false pass or a false fail."* The tool was in the repository and went unused.
