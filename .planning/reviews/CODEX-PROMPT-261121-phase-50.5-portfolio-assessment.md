# Codex prompt — step back: what is the fastest honest path to shipping any of this?

**Sent:** 2026-11-21 · **Answer:** pending.

**Why this exists.** Not a code or plan review. A portfolio assessment the owner asked for after
seeing the branch and roadmap state laid out: six weeks on a branch, 150 commits, nothing shipped,
three stacked blockers. The ask is for an independent read and a sequencing recommendation.

**Prompt as sent, verbatim, below.**

---

FUNŪN — PHASE 50.5 PORTFOLIO ASSESSMENT AND SEQUENCING

This is not a code review or a plan revision. The owner asked for an honest picture of where the
build is, got one, and now wants your independent read and a recommended order of operations.

Review the facts, correct any that are wrong, and tell us what to do next. I have an opinion and I
will state it, but I am the one who produced this situation so weigh it accordingly.

THE FACTS, ALL MEASURED TODAY

Branch:
  150 commits ahead of origin/main, branched 2026-10-07 — six weeks
  95 commits on origin/main this branch does NOT have, including migrations 244-247
  Of the 150: 34 touch application code, 111 are planning documents
  Production IS main. None of this has shipped.

  App-code commits by area: lib 55, app 31, components 22, __tests__ 22,
  scripts 5, package.json 2, middleware.ts 2

Phases:
  SHIPPED          39, 40 (Writer's Room take surface, DAW marker export) — 19 plans,
                   every one with a summary and verification
  ACTIVE           50.5 — four plan files, ZERO summaries, nothing executed
  PARTIAL          50 — seven plans, three summaries, explicitly gated on 50.5
  NOT STARTED      41 (directory, no plans), 42-49 (no directories at all — roadmap
                   entries, not plans), 51 (planning only)

Phase 50.5 specifically:
  Plan revision 9. Eleven archived review responses. Eighteen tasks across four plans.
  Tasks 1-3 are built. Task 2 was just reviewed as DOES NOT CLOSE, with five non-frozen
  items still open. Tasks 4-18 are unstarted.

The three blockers, stacked:
  1. WRITE-FREEZE HANDBACK — nine consecutive rounds of "not yet". Four of its six
     conditions are in Codex-owned files. Plan 03 cannot start without it.
  2. MIGRATION 248 NOT CLEARED — nine plan revisions in, still refused.
  3. audit:gate RED — four real advisories: @sentry/nextjs GHSA-MCHM-GJX6-7H55 critical,
     next GHSA-2464-FHR4-W9XW critical, next GHSA-P3M5-59MP-JV5R high,
     zod GHSA-MRHX-C7XC-M3W5 high.

THE OBSERVATION I MOST WANT TESTED

Blocker 3 is independent of the other two and of this entire phase. main is protected and
requires validate to pass. So even if every Phase 50.5 question were answered tomorrow, NOTHING
COULD MERGE, because the dependency advisories fail validate on their own. They block every PR
in the repository, not only this branch, and they have been red since at least the revision 7
review.

If that is right, the critical path does not run through Phase 50.5 at all right now, and the
nine-round handback stalemate is not actually the thing costing the most.

Tell me if that reasoning is wrong.

THE RATIO I CANNOT EXPLAIN AWAY

111 planning commits to 34 application commits, over six weeks, producing zero shipped
phases. Nine plan revisions on a phase with zero executed tasks beyond the first three.

I wrote those revisions. Each one was responding to a real defect you found, and the defects
were real — the MATCH SIMPLE null bypass, the dependency cycle, the ownership lockout, the
decorative constraints. I do not think any individual round was wasted. But the aggregate is a
phase that has consumed six weeks and shipped nothing, while 42-49 have not been planned at all.

So the question is not "were the reviews right". They were. The question is whether the APPROACH
is wrong: whether a phase this large should have been attempted as one contract at all, whether
the plan-revise-review loop has a termination condition, and whether something should have been
shipped in slices long ago.

WHAT I THINK, STATED SO YOU CAN DISAGREE

1. Fix the four advisories first. Self-contained, nobody is waiting on anyone, and it is a hard
   precondition for merging anything at all.
2. Get the branch closer to main rather than further. Six weeks and 95 commits behind, carrying
   34 app-code commits, is accumulating risk — and 244-247 are already in the divergence.
3. Ship today's defensive work independently of Phase 50.5 if it can be separated. The
   withholding fixes, the two staff defects, the buyer empty state: all are corrections to LIVE
   surfaces that make the product more honest, and none of them depends on crate_songs existing.
4. Only then return to 50.5, possibly re-scoped.

WHAT I WANT FROM YOU

Q1. CORRECT ANY FACT ABOVE that is wrong. I measured them today but I have been wrong about
    measurements twice this week, both times by asserting one step past what I checked.

Q2. IS THE CRITICAL PATH ANALYSIS RIGHT? Specifically: is audit:gate genuinely blocking every
    merge, and is it therefore ahead of both the handback and migration 248 in priority?

Q3. WHAT IS THE CORRECT ORDER OF OPERATIONS from here to something shipping? Name it as a
    sequence, not a set.

Q4. CAN TODAY'S WORK SHIP SEPARATELY FROM PHASE 50.5? The withholding corrections, the seams,
    the staff fixes, the catalogue empty state. If yes, what is the smallest honest slice and
    what does it need. If no, say why not.

Q5. SHOULD THE BRANCH MERGE MAIN IN, REBASE, OR BE SPLIT? 95 commits behind with migrations in
    the gap is the part I am least sure how to handle safely.

Q6. IS PHASE 50.5 THE RIGHT SHAPE? Nine revisions, eighteen tasks, four plans, zero executed.
    If the answer is that it is too large to land as one contract, say so plainly and say what
    the smaller first landing is.

Q7. DOES THE PLAN-REVISE-REVIEW LOOP HAVE A TERMINATION CONDITION? Each round has found real
    defects, so each round was justified. That is exactly what worries me. What would tell us
    the plan is good enough to execute rather than good enough to review again.

Q8. THE HANDBACK. Four of six conditions are in your files. If it is not going to happen soon,
    what is the alternative — does plan 03 get re-scoped around the freeze, or does the freeze
    get narrowed.

CONSTRAINTS unchanged: the ten write-freeze files are yours; migrations human-pushed; no jsdom;
copy reads like a person in the music industry with NO DASHES; public repo. main is protected and
requires validate.

Assess and recommend. Do not implement.

RETURN FORMAT: one fenced markdown code block titled
FUNŪN PHASE 50.5 — PORTFOLIO ASSESSMENT, with:

  CORRECTED FACTS — anything above that is wrong
  CRITICAL PATH — what actually blocks shipping, in order
  SEQUENCE — the recommended order of operations, numbered
  SHIPPABLE NOW — what can land independently of Phase 50.5, and what it needs
  BRANCH — merge, rebase, or split, and how to handle the migration gap
  PHASE 50.5 SHAPE — keep, re-scope, or split, and what the first landing is
  TERMINATION — what would make the plan good enough to execute
  HANDBACK — your path, or the alternative if there is not one
