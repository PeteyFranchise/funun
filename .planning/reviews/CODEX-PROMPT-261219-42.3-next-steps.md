# Codex prompt — Phase 42.3: the ledger ruling and the ordering of everything left

Date: 2026-12-19
Supersedes `CODEX-PROMPT-261219-retirement-ledger.md` (same ledger decision, now asked
alongside the four sequencing questions it blocks).
Status: prompt archived at send time; response appended below when it arrives.

---

## Prompt (verbatim as sent)

````
# Funūn — Phase 42.3: one blocking decision, then tell me the order of what is left

Next.js 15 / React 18 / TypeScript 5.5 / Tailwind 3.4. Branch `phase-42.3-execution`, 29
commits ahead of `main`, no PR open. Plans 01, 02a, 02b, 03 and 04a-Task-1 have landed.
Plan 04a is stopped at its Task 2 checkpoint. Plans 04b and 05 are written and plan-checked
but unstarted.

Answer in ONE fenced code block so I can copy it in one action.

I want two things: a ruling on the one decision that actually blocks forward motion, and
your ordering of the five open items behind it. Tell me if I have the dependency graph
wrong.

---

## PART 1 — THE BLOCKING DECISION: the retirement ledger

### The mechanism being retired

A compatibility seam exists because three components are shared between two colour policies.
They used two Tailwind alias keys, `artist-compat-doing` and `artist-compat-people`, which
resolve to a legacy brandindigo literal under `.fnart-legacy` and to `var(--doing-rgb)` /
`var(--people-rgb)` under `.fnart-canon` — so one component could render the legacy colour
in the legacy room and the canonical colour in the canonical room.

Plan 04a Task 1 (landed, `f66fca43`) converted all six usages to canonical `theme-doing` /
`theme-people`. The seam now has zero live consumers. Plan 04b deletes the mechanism. In
between, 04a Task 2 drafted a ledger enumerating everything that still asserts the mechanism
EXISTS, proposing delete or rewrite-as-negative per row, for owner approval before 04b acts.

### The mechanism's parts

1. `lib/tailwind-guard/artist-compat-inventory.ts` — a hand-maintained array of the six call
   sites plus predicates (`isNamedCompatComponent`, `isKnownCompatSite`,
   `compatSeamStillNeeded`, `unknownCompatConsumers`).
2. Two Tailwind colour keys, `tailwind.config.ts:219-220`.
3. Two policy channels declared in BOTH policies, `components/artist/artist-theme.ts:237-238`.
4. A re-export line, `lib/tailwind-guard/surface-closure.ts:48`.
5. Group J3 of `scripts/verify-token-contract.ts` (`:1304-1476`) — 12 named checks resolving
   the compat classes' actual computed colours against the real compiled stylesheet under
   both policies.
6. A dedicated 297-line Jest file, plus bands in four other Jest files.

### The three search spaces — they return DIFFERENT populations

```
# Search 1 — module-content (names the module)
git grep -l artist-compat-inventory -- ':!.planning'
```
→ 6 tracked non-planning files, PLUS the module itself (which does not contain its own name,
so it is invisible to this grep). Deletion surface is 7; the command prints 6.

```
# Search 2 — class-reference (names either Tailwind key / policy channel)
git grep -ln "artist-compat-doing\|artist-compat-people" -- ':!.planning'
```
→ 9 files. Different population: three quote the CLASS names but never name the MODULE —
`artist-palette-policy.test.ts` (policy-channel declaration counts),
`surface-closure-gate.test.ts` (a synthetic fixture), `token-inventory-classify.test.ts`
(the config's alias-key enumeration).

```
# Search 3 — module-import (static and dynamic)
git grep -n "import(.*artist-compat-inventory\|from '.*artist-compat-inventory" -- ':!.planning'
```
→ 4 import sites. **This is the one the original plan nearly missed.**
`surface-closure.ts:48` re-exports symbols FROM the module without ever writing either
class-name string, so it is invisible to Search 2 and appears only here. Jest catches it
today because the re-export is exercised, so nothing escaped — but the enumeration itself
would have missed it.

### Proposed dispositions

**Delete:** the inventory module entirely (its replacement, built in 04a, is
`lib/tailwind-guard/compat-retirement.ts` — a SET-based exact-six manifest over real
component source with 20 tests, rather than a count over a hand-maintained array); the whole
297-line `__tests__/artist-compat-inventory.test.ts` except one band whose invariant
(`--doing-rgb` / `--people-rgb` are literal, not aliased) already has a home at
`token-inventory-classify.test.ts:165-170`; the dynamic-import band at
`room-content-palette.test.ts:372-375` asserting `ARTIST_COMPAT_INVENTORY.length === 6` /
`ARTIST_DIRECT_CONVERSIONS.length === 3` / sum 9 — with 04b RE-KEYING that closure-accounting
claim to `FORMER_SITES.length === 6` rather than dropping it, so the 54-usage total keeps its
one remaining check; the two compat-channel declarations in `artist-palette-policy.test.ts`,
with the surrounding declaration count restated exactly from ten to eight on both policy
sides (never loosened to "at least eight"); both Tailwind keys; both policy channels; the
re-export line; **and all 12 Group J3 verifier checks.**

**Rewrite-as-negative:** `token-inventory-classify.test.ts`'s expected-alias-key array — name
the new, smaller population, never loosen to a count or inequality; and
`surface-closure-gate.test.ts`'s three fixture tests — swap the synthetic fixture's class
string from `text-artist-compat-doing` to a different synthetic-but-plausible name (e.g.
`text-some-retiring-class`), so the gate's generic "unknown candidate not in inventory"
detection keeps coverage under a class name that does not imply the seam still exists.

### The arithmetic

`npm run verify:token-contract` currently prints **98/98** named checks. Group J3 contributes
**12** (measured: `sed -n '1304,1476p' scripts/verify-token-contract.ts | grep -c "await check("`
— the plan's own prose had estimated "roughly eleven"; measured is 12).

Proposed post-deletion total: **98 − 12 = 86**, with zero replacement verifier checks. If 04b
adds a verifier-side companion it becomes 98 − 12 + N, restated explicitly at that time,
never folded into "86-ish."

### My reasoning for approving as proposed (tell me if this is wrong)

Group J3's 12 checks prove the compat classes RESOLVE to the right colour under each policy.
Their subject is the mechanism, which will not exist. The six converted sites' NEW canonical
classes (`text-theme-doing`, `text-theme-people`, `border-theme-people/20`,
`bg-theme-people/5`) are already covered independently by Group J2/J4's generic `theme-*`
resolution — verified live: the first three were already in
`EXPECTED_THEME_CLASSES_POST_PLAN_03` from prior plans, and `bg-theme-people/5` was added to
that list by 04a's own gate-maintenance pass. So the colour-resolution guarantee for what the
components now render survives Group J3's deletion.

Separately, 04b's positive certificate (the C-5 design you ruled on earlier) carries conjuncts
6 and 7: *"no source, config or policy CSS retains either key or channel · the compiled
stylesheet has canonical selectors and no compat selectors."* My read is that those two
already assert what 12 rewritten negatives would, so keeping all 12 as negatives duplicates
the certificate rather than strengthening it — and your C-5 ruling explicitly anticipated
deleting the adapter's own artifacts.

### Q1
Approve the ledger as proposed, amend specific rows (name them and the amendment), or keep
all 12 Group J3 checks as negatives?

### Q2
Does 98 → 86 represent the same strength of evidence the 12 deleted checks provided, or is
there a guarantee I have not located a successor for?

### Q3 — the unresolved addendum

04a Task 1 rewrote two assertions inside `__tests__/artist-compat-inventory.test.ts`
(`:217-241` and `:244-251`) into the strong form: "no file anywhere references
`artist-compat-*` any longer" (equality against the EMPTY set), with a non-vacuity partner
asserting the previously-named consumer set has size 3.

**Both still derive their three-component list from `ARTIST_COMPAT_INVENTORY`** — the export
the deleted module provides. When 04b deletes the module these two tests fail to import.

- (a) hardcode the three component paths as a literal array in place of the
  `ARTIST_COMPAT_INVENTORY.map(...)` calls, keeping the tests alive in a file whose every
  other band is deleted;
- (b) delete the two tests with the file, folding their invariant into
  `compat-retirement.test.ts`'s `findRemainingCompatClasses` check — which already covers the
  three NAMED components but **not** the broader "nothing UNNAMED references these classes
  either" scope.

Route (b) as written narrows the invariant from "nothing anywhere" to "nothing in the three
named files." Route (a) keeps the broader scope but leaves a two-test file behind whose name
references a module that no longer exists. Which, and if (b), what exactly must
`findRemainingCompatClasses` assert so the "nothing UNNAMED either" scope is not quietly lost?

---

## PART 2 — THE ORDERING OF WHAT IS LEFT

My read of the dependency graph: the ledger ruling unblocks 04b; 04b unblocks 05; 05 ends in
an owner visual review and is the last plan in the phase. But four things complicate it, and I
want your ordering rather than mine.

### Q4 — a visual review that 04b makes unanswerable

Phase 42.2's eleven-item authenticated visual review was written but **never run** — the owner
has not sat down with the browser yet. Its item 4 reads, verbatim:

> **The collaborator picker: closed, then open, then "Add new collaborator."** In add-new, the
> two stacked callouts — the upper invite-nudge one (still on the old periwinkle, blocked
> structurally on the compat seam's mechanism, not a bug) and the lower legal-name one
> (converted, warm) — should look DIFFERENT right now. Confirm it is the only such pair
> visible.

**That visible difference IS the seam.** 04a Task 1 already converted the usages, so the
difference may already be gone; 04b deletes the mechanism that could ever produce it again.
So item 4 is already stale and after 04b it is unanswerable as written.

Options I see: (i) run 42.2's review before 04b lands, accepting a pause; (ii) drop item 4 and
record why; (iii) restate item 4 as its post-conversion inverse — "both callouts should now
look the SAME, warm; confirm no periwinkle pair remains visible anywhere" — and fold it into
42.3's own review. Which, and is (iii) actually the same evidence or a weaker one?

### Q5 — two reviews, one owner, one browser session

Plan 05 is `autonomous: false` and ends in **42.3's own eighteen-item** authenticated visual
review, deliberately separate from 42.2's eleven. Its item 13 must enumerate all ELEVEN
converted option-background sites by file and line, "because no computed check can answer it,
so the enumeration IS the coverage."

That is twenty-nine owner-answered items across two phases, on one surface, in one browser.
Should they be merged into a single session (and if so, does 42.2's keep its own separate
record, or does the merge destroy the per-phase evidence trail), or stay separate and run back
to back?

### Q6 — does the machine half of 05 land before the owner half?

Plan 05's deliverables split cleanly: a union closure test over the five-route, six-boundary
set; seven mutation proofs with verbatim output; the compiled-stylesheet byte-floor check; the
caller-graph proof; a filled closure report; AND the owner visual review. The first five need
no owner. Should 05 execute its machine half, land, open the PR, and track the visual review
as an explicit open gate on the phase — or does splitting a plan whose stated purpose is "ONE
closure claim" break the thing the plan exists to produce?

### Q7 — when does the PR open?

29 commits sit ahead of `main` with no PR. `main` already carries 42.1, 42.2 and the CodeQL
triage (#252). Open the PR after 04b so review runs while 05 is being built, or hold until 05
and ship the cluster as one reviewable unit? I have been burned once already by opening a PR
whose body made a claim derived from a three-dot diff against a squash-merged base, so I am
wary of opening early and restating the body later.

### Q8 — anything I have not named

There is a separate pending todo, `.planning/todos/pending/2026-12-11-admin-legacy-key-migration.md`,
which owns deleting the global legacy palette definitions and gates the FINAL artist-dark
closure. Nothing in 04b or 05 depends on it as far as I can tell, and 42.3 closes without it.
Confirm or correct that — and name anything else that should be on this list which is not.

---

## Context you may want

- The repository is PUBLIC.
- `main` is protected: `validate` (security:migrations:verify, verify:token-contract,
  typecheck:strict, lint at --max-warnings=0, jest --runInBand, audit:gate) plus CodeQL must
  pass; a high CodeQL alert blocks the merge with no bypass actor.
- Phase 42.3 touched no migrations.
- The repeating failure shape in this programme, stated so you can aim at it: **asserting
  absence from a partial look.** Every one of my wrong claims in 42.1 through 42.3 came from
  grepping one naming pattern and inferring the rest. That is why the ledger measures three
  search spaces instead of one, and why I am asking you for the fourth rather than concluding
  there isn't one.
````

---

## Response

_(pending — paste Codex's reply here)_

### Received 2026-12-19 — verdict `ledger-amended`

```
RULING

Select:

ledger-amended

Do not approve the ledger exactly as proposed, and do not preserve all twelve Group J3 checks as negatives.

PART 1 — RETIREMENT LEDGER

Q1. Approved dispositions, with five amendments

Most deletion rows are correct:

- Delete `lib/tailwind-guard/artist-compat-inventory.ts`.
- Delete its dedicated test file.
- Delete both Tailwind keys.
- Delete all four policy-channel declarations.
- Delete `ARTIST_COMPAT_LEGACY_RGB`.
- Delete the compatibility arm from `surface-closure.ts`.
- Delete the re-export and dynamic imports.
- Restate both policy declaration counts exactly from ten to eight.
- Rewrite the real config alias-key enumeration to the new exact smaller set.
- Delete all twelve mechanism-specific Group J3 checks.

Apply these amendments before 04b executes.

Amendment 1: add a fourth search space for retired symbols

The three searches do not find references that use an exported identifier without naming either the module path or class strings.

Add a symbol-reference search covering at least:

- `ARTIST_COMPAT_INVENTORY`
- `ARTIST_DIRECT_CONVERSIONS`
- `ARTIST_COMPAT_LEGACY_RGB`
- `isNamedCompatComponent`
- `isKnownCompatSite`
- `unknownCompatConsumers`
- `compatSeamStillNeeded`
- `compatSeamRetirementConditionCanBeFalse`
- `compatInventory`
- `unknownCompatSites`
- `COMPAT_CLASS_PATTERN`

Run it over tracked non-planning files and give every result a ledger disposition.

Also perform a non-load-bearing prose review for current-tense claims such as "compatibility seam exists" or "still uses the seam." Historical comments may remain only when clearly written as history. This prose review is not a substitute for the symbol search.

Amendment 2: delete the three `surface-closure-gate.test.ts` compatibility fixtures

Do not rewrite `text-artist-compat-doing` to `text-some-retiring-class`.

Those three tests are not generic unknown-class tests. They specifically exercise the compatibility-inventory membership arm through `COMPAT_CLASS_PATTERN`, `compatInventory` and `isKnownCompatSite`.

Once that arm is deleted, the gate has no generic rule that would recognize `text-some-retiring-class`. Renaming the fixture would either make the tests meaningless or require retaining a generalized version of the mechanism being retired.

Delete all three compatibility-specific fixtures with the arm:

- unknown compatibility candidate
- decimal-prefix inventory collision
- exact inventory-site positive control

The gate's independent unknown-import, unresolved-edge and legacy-intersection controls remain. The replacement for compatibility-class reintroduction is the repository-wide retirement deletion gate and its mutation partner, not a fictional class inventory.

Amendment 3: preserve the broad "nothing unnamed" invariant in the new retirement suite

Choose Q3 route (b): delete `__tests__/artist-compat-inventory.test.ts` completely.

Do not leave a two-test file named after a deleted module, and do not hardcode the three paths there.

However, the current `findRemainingCompatClasses` is too narrow because it scans only the three manifest components. Keep that named-component check for the six-site certificate, but add a separate repository-wide function and test.

The broad deletion check must:

1. Enumerate a non-empty set through `git ls-files`.

2. Cover:
   - `app/`
   - `components/`
   - `lib/`
   - `scripts/`
   - `tailwind.config.ts`

3. Blank comments while preserving positions.

4. Detect both retired keys and both retired channels:
   - `artist-compat-doing`
   - `artist-compat-people`
   - `--artist-compat-doing-rgb`
   - `--artist-compat-people-rgb`

5. Return every offender by file, line and matched retired name.

6. Apply no filename allowlist and no region exemption.

7. Have a must-fail fixture in an otherwise unnamed file proving a reintroduced class or channel is reported.

8. Assert the scanned tracked-file population is non-empty before accepting zero offenders.

Separately prove:

- the retired module file does not exist;
- no static import, dynamic import or re-export resolves to it;
- the fourth symbol search returns zero load-bearing references.

That is stronger than the old "nothing unnamed under app/components" test and safely replaces it.

Amendment 4: preserve the 6 plus 3 accounting honestly

Do not replace the old `6 + 3 = 9` assertion with only `FORMER_SITES.length === 6`. That would preserve the six while silently dropping the three from the equation.

Replace the dynamic-import band with an assertion tied to:

- the exact six-entry `FORMER_SITES` set; and
- the three already-named direct sites in real source:
  - the Writer's Room route's direct doing usage;
  - `MicroReactionBar`'s direct people border usage;
  - `MicroReactionBar`'s direct people background usage.

Then assert the resulting named populations close as `6 + 3 = 9`.

Alternatively, the existing exact source assertions may be composed into this accounting check. Do not introduce a bare literal `3` with no named source population behind it.

The separate usage-inventory test must continue proving the complete 54-row closure.

Amendment 5: Group J3 is replaced by three positive certificate checks

Delete all twelve Group J3 mechanism checks. Do not turn twelve obsolete mechanism assertions into twelve absence assertions.

But do not accept the ledger's zero-replacement `98 - 12 = 86` outcome. Plan 04b already requires three distinct computed successor guarantees:

1. Real nesting:
   the four distinct replacement classes resolve non-empty and to the exact canonical tuples under `.fnart-legacy > .fnart-canon`.

2. Production compilation:
   the real compiled stylesheet exceeds its byte floor, contains the canonical selectors and contains no compatibility selectors.

3. Direct utility compilation:
   every distinct replacement utility has an extractable compiled rule rather than a null result.

Implement these as three named verifier checks, one for each guarantee. Expected verifier arithmetic:

98 - 12 + 3 = 89

If implementation deliberately splits or combines them differently, record `98 - 12 + N` before accepting the run and explain every new check by name. Do not quietly update the expected total after seeing the result.

Also ensure `token-inventory-classify.test.ts` asserts the actual literal `--doing-rgb` and `--people-rgb` values, not merely that the root channel-alias population is empty. "Not aliased" and "still the expected literal" are different claims.

Q2. Does 98 to 86 preserve the old evidence strength?

No.

The twelve deleted checks prove behavior of a mechanism that should no longer exist, so their exact old guarantees should disappear. Preserving all twelve as negatives would be duplication.

But 86 with no verifier-side successors would omit the direct chain from the six replacements through the real nested policies and compiled stylesheet.

The correct successor is 89 under the three-check structure above.

This is not the same evidence. It is the correct stronger end-state evidence:

- the former six sites have their exact replacements;
- all callers are canonical and non-vacuous;
- the replacements resolve correctly in the shipped nesting;
- their utilities compile;
- the retired source, keys, channels and selectors do not exist;
- mutations prove each conjunct can fail.

The lower count is not itself a loss. Unaccounted guarantees would be the loss.

Q3. Route (b), broadened

Delete the entire old test file.

Keep the exact-three-component check inside the positive former-site certificate.

Add the separate repository-wide tracked-source deletion check described in Amendment 3. That is the successor to "nothing unnamed references these classes either."

PART 2 — ORDER OF WHAT REMAINS

Your main dependency graph is correct:

ledger approval
-> finish 04a checkpoint
-> execute 04b
-> execute Plan 05 machine work
-> perform owner visual verification
-> complete the single closure claim

The visual and PR details refine that order.

Q4. The stale 42.2 visual item

Do not pause before 04b. The old item is already unanswerable because 04a converted the six usages.

Record 42.2 item 4 as:

"NOT OBSERVABLE. Phase 42.3 Plan 04a intentionally converted the compatibility usages before the owner performed this historical visual comparison. No claim is made that the former periwinkle-versus-warm difference was visually observed."

Do not mark it passed and do not silently drop it.

Restate the current-state inverse in 42.3 item 9:

- both callouts should now be warm;
- no periwinkle compatibility pair should remain.

That inverse is not the same evidence as the original item. It proves the current retired state, not the historical transition baseline. The lost historical visual observation must remain honestly recorded as unavailable.

The automated source, computed-colour and mutation evidence supplies the technical before-and-after proof. It does not retroactively turn the old visual item into a pass.

Q5. One browser session, two evidence records

Run the reviews back to back in one authenticated browser session.

Keep two separate records:

1. Phase 42.2:
   ten current verdicts plus item 4 marked not observable with the reason above.

2. Phase 42.3:
   eighteen verdicts in `42.3-05-SUMMARY.md` and Closure Report section 6.

Do not merge them into one numbered approval or let one "approved" response discharge both phases.

The owner may answer all twenty-nine prompts in one sitting, but the executor must write the answers into their respective phase records.

Q6. Execute and land Plan 05's machine half first

Yes.

Execute Plan 05 Tasks 1 through 3 after 04b:

- union closure;
- two enumerations;
- mutation proofs;
- compiled stylesheet proof;
- caller graph proof;
- closure report.

Commit that work with the report carrying exactly:

"Automated palette closure complete; owner visual verification pending."

This does not break the single closure claim. "One claim" means the final claim is computed over the complete six-boundary union. It does not mean every evidence producer and human checkpoint must happen in one commit.

Until the owner completes Task 4:

- Phase 42.3 is not complete.
- The visual gate is not green.
- The closure report is pending.
- The PR must not claim full closure or be marked ready.

After the review, update the same closure report and Plan 05 summary. Do not create a second competing closure report.

Q7. Open a draft PR after Plan 05 Tasks 1 through 3

Do not open it immediately after 04b.

First land:

1. the 04b retirement;
2. Plan 05's complete machine evidence;
3. the pending-state closure report;
4. a full local validation run.

Then fetch `origin/main`, pin the actual merge base and derive the PR body from that exact state.

Open a draft PR whose body says:

- automated union closure complete;
- owner visual verification pending;
- Phase 42.3 not yet complete;
- no migrations;
- global legacy-definition deletion excluded.

The draft PR provides a stable review diff, CI, CodeQL and a preview deployment for the authenticated visual session.

After the owner review:

1. commit the two separate visual records;
2. update Closure Report section 6;
3. complete the Plan 05 summary;
4. rerun required validation;
5. update the PR body from the final diff;
6. mark the PR ready only when every blocking gate is green.

Do not write the early PR body as though the future visual verdict already exists.

Q8. Admin ownership and additional open defects

The admin migration todo does not block 04b, Plan 05 or Phase 42.3 closure.

Phase 42.3 retires only the temporary artist compatibility mechanism and closes the five claimed route subtrees. It does not delete global legacy palette definitions.

Admin and later platform work continue to own final repository-wide legacy-definition deletion and final artist-dark closure.

There are five additional consistency items to fix before Plan 05 executes:

1. Plan 05 says the review has eighteen items, but its human-check and done text say "Seventeen." Change both to eighteen.

2. Item 18 says "all three states" but enumerates default, hover, busy and disabled. That is four states. Restate it as four.

3. Plan 05 says the 42.2 review was discharged in Plan 01. That is false. Replace it with the real state and the item-4 not-observable disposition.

4. Plan 01's summary is marked complete while its blocking human task is explicitly outstanding. Add a correction that distinguishes machine completion from the unresolved owner visual checkpoint. Do not leave "complete" to imply the review happened.

5. Plan 05 Task 2's working-tree verification ends in `|| true`, which makes the cleanliness assertion structurally incapable of failing. Replace it with a scoped, positive assertion over phase-owned source roots, for example requiring no working-tree changes under:
   - `app/`
   - `components/`
   - `lib/`
   - `scripts/`
   - `__tests__/`
   - `tailwind.config.ts`

   The owner's unrelated `.claude` and planning modifications explain why a whole-tree clean check is inappropriate; they do not justify an always-green command.

Before opening the PR, explicitly disposition the two untracked review prompt files. Commit them by exact path if they are intended public phase evidence, or leave them untracked. Never use `git add -A`, and never stage the owner's four unrelated modified files.

FINAL ORDER

1. Record `ledger-amended` with all amendments above.
2. Correct the Plan 05 count, stale-review and always-green verification defects.
3. Finish 04a's checkpoint and summary.
4. Execute and validate 04b.
5. Execute Plan 05 Tasks 1 through 3.
6. Commit the machine evidence and pending-state closure report.
7. Run full validation.
8. Open a draft PR from the pinned current merge base.
9. Let CI, CodeQL and the preview deployment complete.
10. Run one authenticated browser session containing both reviews.
11. Record Phase 42.2 and Phase 42.3 verdicts separately.
12. Update the closure report, Plan 05 summary and PR body.
13. Rerun required validation.
14. Mark the PR ready only after all blocking checks and the owner visual gate pass.
15. Squash merge when protected-branch requirements are green.

That is the shortest path that preserves the single closure claim without inventing a historical visual result or carrying the retired mechanism forward as negative test furniture.
```
