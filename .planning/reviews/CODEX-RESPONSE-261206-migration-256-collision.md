# Codex response — the migration 256 collision between Phase 42 and Phase 50.5

**Received 2026-12-06.** Owner deferred the decision to Codex; this ruling is being
followed. Prompt archived as `CODEX-PROMPT-261206-migration-256-collision.md`.

**Verdict: Phase 42 keeps 256–261. Phase 50.5 relinquishes the fixed 256/257/258
block and returns C2a/C2b/C2c to allocation-at-implementation.**

**One correction Codex made to my framing, and it was right:** I reported this as a
collision on 256. It is a collision on **three** numbers — `50.5C2-DECOMPOSITION.md`
assigns 256 to C2a, 257 to C2b and 258 to C2c, all of which Phase 42 now occupies.

**The fact the ruling turns on, verified in the file myself before acting:**
`50.5C2-DECOMPOSITION.md` states *"Numbers are allocated at merge time against the
production ceiling, never reserved ahead."* That rule has already shifted C2a twice
— +1 on 2026-11-29 when D-21 took 254, +1 again on 2026-11-30 when the pre-C2a RPC
slice took 255. A third shift is the rule working as designed.

**Scope limit, quoted because it matters:** *"This ruling authorizes planning-number
correction only. It does not authorize applying migrations, pushing to production,
deploying, or activating either phase."*

---

## The ruling as received

```
RULING: Phase 42 keeps migrations 256–261. Phase 50.5 moves.

One correction first: this is not only a collision on 256. Phase 50.5 currently claims the future block 256/257/258 for C2a/C2b/C2c (`50.5C2-DECOMPOSITION.md:50-68`), while Phase 42 has actual migrations occupying 256–261. All three future Phase 50.5 claims conflict.

WHY PHASE 50.5 MOVES

1. Applied migrations outrank everything; neither side is applied.
2. Before application, a committed migration plus its test and verification artifacts is stronger than a planning-only number.
3. Phase 42 has six concrete SQL files and six concrete test suites. The focused run passed: 6 suites, 51 tests, 0 failures.
4. Phase 50.5 has no C2a migration file, test, or verification script yet, and C2a is explicitly NO-GO.
5. Most importantly, Phase 50.5’s own rule says numbers are allocated at merge time and “never reserved ahead” (`50.5C2-DECOMPOSITION.md:56-68`). Its older 256 claim therefore never became an exclusive reservation.
6. Phase 42’s ledger also says its allocation was not exclusive and would move only if another migration landed first. Phase 50.5 did not land first; Phase 42 wrote the files first.

“First to write” is not a universal doctrine, but it wins here because no database history exists, Phase 50.5 expressly disclaims advance reservations, and moving the unwritten side has far less risk.

PHASE 42’S LOAD-BEARING 256

The migration-239 forward repair is load-bearing, but the number 256 is not semantically load-bearing to PostgreSQL. Nevertheless, renumbering Phase 42 now would churn:
- six SQL filenames;
- six test filenames and their exact readFileSync paths;
- in-file migration-number references and probe labels;
- the migration ledger;
- at least 146 references across Phase 42 plans, summaries, tests, and SQL.

That blast radius is avoidable. It reinforces the ruling, although the decisive fact remains that Phase 50.5 has no executable artifact yet.

DO NOT SIMPLY RESERVE 262–264 TODAY

Do not replace one speculative contiguous reservation with another.

The correct update is:

- Phase 42: retain 256–261.
- C2a: use `<next-free-at-C2a-implementation>` while it remains NO-GO.
- C2b and C2c: carry no fixed numbers until each slice is implemented.
- When C2a actually becomes executable, rerun the complete claimant scan and allocate the next free number.
- At this review moment, 262–264 appear unused across the inspected local/origin refs, worktrees, migration files, planning files, tests, scripts, and untracked paths. That is an observation, not a reservation. If Phase 42’s 256–261 are applied before C2a starts, 262 will probably be C2a’s next free number—but it must be revalidated then.

A contiguous Phase 42 block is acceptable because all six migrations already exist and are at one owner apply gate. Contiguity must not become a general assumption for future slices landing at different times.

FILES PHASE 50.5 MUST CORRECT

Update active planning records that currently present 256/257/258 as settled, including:

- `.planning/phases/50.5-buyer-song-unit/50.5C2a-PLAN.md`
  - status line;
  - migration filename;
  - migration test filename;
  - verification-script filename;
  - the 254→256 correction block;
  - every statement that C2a “is 256”;
  - contract-ordering references that name 256/257/258.

- `.planning/phases/50.5-buyer-song-unit/50.5C2-DECOMPOSITION.md`
  - remove fixed 256/257/258 entries;
  - retain the slice ordering;
  - restate the allocate-at-implementation rule.

- `.planning/phases/50.5-buyer-song-unit/50.5-PRE-C2A-RPC-PLAN.md`
  - correct the post-255 allocation statements.

- `.planning/phases/50.5-buyer-song-unit/50.5C-PLAN.md`
- `.planning/phases/50.5-buyer-song-unit/50.5C-READINESS.md`
- `.planning/STATE.md`
- `.planning/phases/50.5-buyer-song-unit/255-PRE-APPLY-GATE.sql`, if its comments or checks treat 256 as reserved.

Historical reviews should receive a supersession/correction banner rather than being silently rewritten.

RENAME FAILURE MODE TO GUARD AGAINST

The principal failure is stale cross-artifact binding:

- the plan names one migration;
- the test or verification script opens another path;
- a later migration reuses the old number;
- the check validates the wrong artifact, fails misleadingly, or reports a result under the wrong migration identity.

For Phase 42’s current tests, an absent exact readFileSync path would normally fail rather than silently pass. The more dangerous case is reuse of the old number by a different migration combined with stale paths or overly generic assertions. Do not rely on the phrase “zero-assertion green”; enforce the binding mechanically.

Required protections when Phase 50.5 eventually receives a number:

1. Rename/update the SQL filename, test filename, verification-script filename, plan file list, and every exact path in one commit.
2. Assert the SQL file exists.
3. Assert its basename carries the expected numeric prefix and logical migration name.
4. Scan the migration directory for duplicate numeric prefixes.
5. Scan active plans into a complete number→all-claimants inventory; never stop after finding the first claimant.
6. Fail when one number has more than one active claimant.
7. Re-run the migration test and verification-script self-check after renaming.
8. Recheck the production migration ledger immediately before apply.

WHAT HAPPENS TO 42-08

42-08 correctly stopped. Do not apply anything while active planning still claims the same numbers.

After the Phase 50.5 active records release 256–258 and the full claimant scan is rerun:

- record that Phase 42 owns the six concrete pending files 256–261;
- resume 42-08 Task 1 with “256–261 are free” only if the production ledger and current branch still agree;
- proceed to the owner checkpoint;
- do not let an agent apply the migrations.

FINAL ANSWER

Phase 42 keeps 256–261.

Phase 50.5 relinquishes the fixed 256/257/258 block and returns C2a, C2b, and C2c to allocation-at-implementation. If no new migration lands first, C2a will likely become 262 when its NO-GO clears, but 262 is not reserved by this ruling.

This ruling authorizes planning-number correction only. It does not authorize applying migrations, pushing to production, deploying, or activating either phase.
```
