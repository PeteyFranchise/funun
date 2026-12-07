# Phase 42 — handoff, 2026-12-05

Everything is committed. This exists because **the branch situation is the only
confusing part**, and a next session that gets it wrong will waste the hours this
one did.

---

## Start here

```bash
git switch phase-42-execution
/gsd-execute-phase 42
```

`phase-42-execution` is cut fresh from `origin/main` and pushed (`92273d11`). It
carries the 33-file phase directory, the three deliberations, and `WRM-01`…`WRM-28`
in `REQUIREMENTS.md`. Verified on it: **28 plans, 28 requirements, zod `^4.6.7`,
migration ceiling 255** — which is exactly what the plans assume.

The owner's working tree had five uncommitted files at handoff (`launch.json`, a
ddex deliberation, two distributor todos, a Codex prompt). **They are the owner's,
not this phase's. Do not commit them.** All five are identical across the branches,
so switching is safe.

---

## Three branches, and why

| branch | what it is |
|---|---|
| **`phase-42-execution`** | **the one to work on.** Fresh from main, Phase 42 only. |
| `phase46-finding-handoff` | where the work was done. **219 commits and 165 files changed on both sides** vs main, carrying months of Phase 50.5 work. PR #186, open since October. Not this phase's to land. |
| `docs/phase-42-context` | PR #249. The seven planning documents onto main, additions only. |

**Do not rebase `phase46-finding-handoff`.** It was considered and rejected on
measurement, not taste.

### The seam to know about

**The ROADMAP edits did not come across.** Phase 42.1 (the app-wide d9 re-skin) and
the Gate 0 supersede live only on `phase46-finding-handoff`, where ROADMAP.md is 913
lines divergent from main. So **main's roadmap still shows the old nine-item Phase 42
entry.** Both `42-CONTEXT.md` and `42-RESCOPE-AGAINST-BENCH.md` state in their own
text that it is superseded — but if you read the roadmap first, you will plan the
wrong phase.

---

## What the phase is

**The Writer's Room becomes a feed with a tab index behind it, in d9's skin.** The
owner's framing: *"almost like a Slack feed where input, dialog, and task for the
song will go as people collaborate, and the items live in their respective tabs as
they get added."*

The rule: **the stream is the feed, the tabs are the index.** Every object enters
once, is announced in the conversation, and lives permanently in its tab.

28 plans, 10 waves, three gates.

---

## The three gates need the owner

- **`42-08`** — apply migrations 256–261 and run the probes. Split into one-step
  human checkpoints, each with **must-succeed positive controls**, not refusals
  alone. This repo has shipped four structurally-green controls that enforced
  nothing; that is why.
- **`42-19`** — the Splits rights read. Research recommended no Splits tab; D-31
  overruled it **with this gate as the condition**, so skipping the gate is a
  different decision, not a shortcut.
- **`42-27`** — the light-ground chip test. `42-04` writes the light tokens
  **dormant**, so deferring unwinds nothing.

---

## Three questions nobody has answered

They will surface during execution. None blocks a start.

1. **Do the Room tab and the Diary tab both need to exist**, now that they read the
   same table through the same mapper? Research raised it; no decision dispositioned
   it. Shipping both is the planned default.
2. **The access log's 30-day retention** sits in an automatic task, not a checkpoint
   — weaker treatment than Splits and light mode got, for a decision with a lawful
   basis attached.
3. **The lawful basis** for IP-derived coarse location. Proposed: legitimate
   interest. Not ruled on.

Also unverified: **Vercel geo headers**. Zero in-repo usages, so the coarse-location
column may be unexercised. `42-14` Task 1 verifies before anything depends on it.

---

## Designs, gitignored, served locally

`launch.json` carries the servers. `private/bench/index.html` is the bench (4322),
`private/bench/r3-d9/` is d9 with its real CSS recovered (4324), `private/bench/r42/`
is the synthesis with every tab built — `/all.html` stacks them with nothing to click
(4325) — and `private/bench/warm-test/` is the colour test (4326).

Published, private: `claude.ai/code/artifact/05f64186-fa90-4326-b78b-e56c501adcdf`.

---

## Corrections made this session, because the method matters more than the answers

Six, all mine, all caught by looking rather than reasoning:

1. **Described the bench from grepping element IDs** instead of viewing it, and
   under-described a seven-tab strip with a Song builder as a three-tab shell.
2. **Missed `42-writers-room-room-shell-READINESS.md`** — written hours earlier for
   that session. It was on main the whole time; my branch predated it.
3. **Claimed the readiness note was unlanded** on a `merge-base --is-ancestor` check,
   which tests the commit, not the content. It had been squash-merged. Opened a
   redundant PR and closed it.
4. **Proposed fuchsia for playback** without checking it already means span and
   record-over in the shipped player.
5. **Built the first mockup at 720px** when d9's thread is ~521px, which made the
   avatars read small.
6. **Called `½ width` a wiring job.** Slice 4 had deliberately removed it and the
   test asserts its absence. It is a rebuild. This one reached two committed
   documents and a public PR before the research pass caught it.

Four and six are the same failure: confirming a thing exists and inferring what that
means. The standing rule in `CLAUDE.md` exists for exactly this, and knowing the rule
did not stop me breaking it twice.
