# Codex prompt — the 42.3-04a delete-versus-rewrite retirement ledger

Date: 2026-12-19
Status: prompt archived at send time; response appended below when it arrives.

---

## Prompt (verbatim as sent)

````
# Funūn — the compatibility-seam retirement ledger: delete, or rewrite as negative?

You are reviewing a decision inside a long-running palette migration (Phase 42.3, plan 04a)
in a Next.js 15 / React 18 / TypeScript 5.5 / Tailwind 3.4 repo. I need a ruling on whether
a proposed set of test-and-check dispositions preserves the same strength of evidence, or
whether deleting them trades a real guarantee for a smaller number.

Answer in ONE fenced code block so I can copy it in one action.

## The mechanism being retired

A compatibility seam exists because two components are shared between two colour policies.
Three components used two Tailwind alias keys, `artist-compat-doing` and
`artist-compat-people`, which resolve to a legacy brandindigo literal under the
`.fnart-legacy` policy and to `var(--doing-rgb)` / `var(--people-rgb)` under `.fnart-canon`.
The seam's whole purpose was to let one component render the legacy colour inside the legacy
room and the canonical colour inside the canonical room.

Plan 04a (already landed, commit `f66fca43`) converted all six usages to canonical
`theme-doing` / `theme-people` classes, so the seam now has zero live consumers. Plan 04b
will delete the mechanism. Between them, 04a Task 2 drafted a ledger enumerating everything
that still asserts the mechanism EXISTS, proposing delete or rewrite-as-negative per row,
for my approval before 04b acts.

## What the mechanism consists of

1. `lib/tailwind-guard/artist-compat-inventory.ts` — a hand-maintained array of the six
   call sites plus predicates (`isNamedCompatComponent`, `isKnownCompatSite`,
   `compatSeamStillNeeded`, `unknownCompatConsumers`).
2. Two Tailwind colour keys in `tailwind.config.ts:219-220`.
3. Two policy channels declared in BOTH policies in `components/artist/artist-theme.ts:237-238`
   (`--artist-compat-doing-rgb` / `--artist-compat-people-rgb`).
4. A re-export line in `lib/tailwind-guard/surface-closure.ts:48`.
5. Group J3 of `scripts/verify-token-contract.ts` (`:1304-1476`) — 12 named checks that
   resolve the compat classes' actual computed colours against the real compiled stylesheet
   under both policies.
6. A dedicated 297-line Jest file, plus bands in four other Jest files.

## The three search spaces (this part matters — they return DIFFERENT populations)

The ledger measured three distinct spaces because an earlier review nearly missed one:

```
# Search 1 — module-content (names the module)
git grep -l artist-compat-inventory -- ':!.planning'
```
→ 6 tracked non-planning files, PLUS the module itself (which does not contain its own
name and is invisible to this grep). The deletion surface is 7; the command prints 6.

```
# Search 2 — class-reference (names either Tailwind key / policy channel)
git grep -ln "artist-compat-doing\|artist-compat-people" -- ':!.planning'
```
→ 9 files. A different population: it catches three files that quote the CLASS names but
never name the MODULE — `__tests__/artist-palette-policy.test.ts` (policy-channel
declaration counts), `__tests__/surface-closure-gate.test.ts` (a synthetic fixture),
`__tests__/token-inventory-classify.test.ts` (the config's alias-key enumeration).

```
# Search 3 — module-import (static and dynamic)
git grep -n "import(.*artist-compat-inventory\|from '.*artist-compat-inventory" -- ':!.planning'
```
→ 4 import sites. **This is the one the original plan nearly missed.**
`lib/tailwind-guard/surface-closure.ts:48` re-exports symbols FROM the module without ever
writing either class-name string, so it is invisible to Search 2 and appears only here.
Jest catches it today because the re-export is exercised, so nothing escaped — but the
enumeration itself would have missed it.

## The proposed dispositions

**Delete:**
- the inventory module entirely (its replacement, built in 04a, is
  `lib/tailwind-guard/compat-retirement.ts` — a SET-based exact-six manifest over real
  component source, with 20 tests, rather than a count over a hand-maintained array)
- the whole 297-line `__tests__/artist-compat-inventory.test.ts`, except one band whose
  invariant (`--doing-rgb` / `--people-rgb` are literal, not aliased) already has a home in
  `token-inventory-classify.test.ts:165-170`
- the dynamic-import band in `__tests__/room-content-palette.test.ts:372-375` asserting
  `ARTIST_COMPAT_INVENTORY.length === 6` / `ARTIST_DIRECT_CONVERSIONS.length === 3` / sum 9
  — with the proposal that 04b RE-KEY the closure-accounting claim to
  `compat-retirement.ts`'s `FORMER_SITES.length === 6` rather than dropping it, so the
  54-usage total does not silently lose its one remaining check
- the two compat-channel declarations in `__tests__/artist-palette-policy.test.ts`, with the
  surrounding declaration count restated exactly from ten to eight on both policy sides
  (never loosened to "at least eight")
- both Tailwind keys, both policy channels, the re-export line
- **all 12 Group J3 verifier checks**

**Rewrite-as-negative:**
- `token-inventory-classify.test.ts`'s expected-alias-key array — name the new, smaller
  population; never loosen to a count or an inequality
- `surface-closure-gate.test.ts`'s three fixture-based tests — swap the synthetic fixture's
  class string from `text-artist-compat-doing` to a different synthetic-but-plausible name
  (e.g. `text-some-retiring-class`), so the gate's generic "unknown candidate not in
  inventory" detection keeps its coverage under a class name that does not imply the seam
  still exists anywhere real

## The arithmetic

`npm run verify:token-contract` currently prints **98/98** named checks. Group J3 contributes
**12** (measured live: `sed -n '1304,1476p' scripts/verify-token-contract.ts | grep -c "await check("`
— the plan's own prose had estimated "roughly eleven"; the measured number is 12).

Proposed post-deletion total: **98 − 12 = 86**, with zero replacement verifier checks.

If 04b adds a verifier-side companion check, it becomes 98 − 12 + N, restated explicitly at
that time, never folded into "86-ish."

## My reasoning for approving as proposed (tell me if this is wrong)

Group J3's 12 checks prove the compat classes RESOLVE to the right colour under each policy.
Their subject is the mechanism, which will not exist. The six converted sites' NEW canonical
classes (`text-theme-doing`, `text-theme-people`, `border-theme-people/20`,
`bg-theme-people/5`) are already covered independently by Group J2/J4's generic `theme-*`
resolution — verified live: the first three were already in
`EXPECTED_THEME_CLASSES_POST_PLAN_03` from prior plans, and `bg-theme-people/5` was added to
that same list by 04a's own gate-maintenance pass. So the colour-resolution guarantee for
what the components now render survives Group J3's deletion.

Separately, plan 04b's own positive certificate (the design you ruled on earlier as C-5)
carries conjuncts 6 and 7: *"no source, config or policy CSS retains either key or channel ·
the compiled stylesheet has canonical selectors and no compat selectors."* My read is that
those two conjuncts already assert exactly what 12 rewritten negatives would assert, so
`ledger-keep-j3-negatives` would duplicate the certificate rather than strengthen it — and
your own C-5 ruling explicitly anticipated deleting the adapter's own artifacts.

## The unresolved addendum I want your view on

04a's Task 1 rewrote two assertions inside `__tests__/artist-compat-inventory.test.ts`
(`:217-241` and `:244-251`) into the strong form: "no file anywhere references
`artist-compat-*` any longer" (equality against the EMPTY set), with a non-vacuity partner
asserting the previously-named consumer set has size 3.

**Both still derive their three-component list from `ARTIST_COMPAT_INVENTORY`** — the very
export the deleted module provides. When 04b deletes the module these two tests fail to
import. Two routes:

(a) hardcode the three component paths as a literal array in place of the
    `ARTIST_COMPAT_INVENTORY.map(...)` calls, keeping the tests alive in a file whose every
    other band is deleted;
(b) delete the two tests with the file, folding their invariant into
    `compat-retirement.test.ts`'s `findRemainingCompatClasses` check — which already covers
    the three NAMED components but **not** the broader "nothing UNNAMED references these
    classes either" scope.

Route (b) as written would narrow the invariant from "nothing anywhere" to "nothing in the
three named files." Route (a) keeps the broader scope but leaves a two-test file behind whose
name references a module that no longer exists.

## Questions

1. Approve the ledger as proposed, amend specific rows, or keep all 12 Group J3 checks as
   negatives? If amend, name the rows and the amendment.
2. Does 98 → 86 represent the same strength of evidence the 12 deleted checks provided, or
   is there a guarantee I have not located a successor for?
3. Is my reading right that C-5's conjuncts 6 and 7 already cover what 12 negatives would,
   making `ledger-keep-j3-negatives` duplicative rather than stronger?
4. On the addendum: route (a), route (b) with the scope widened in
   `compat-retirement.test.ts`, or something else? If (b), what exactly must
   `findRemainingCompatClasses` assert so the "nothing UNNAMED either" scope is not quietly
   lost?
5. Anything in the three search spaces you would add — a fourth space, or a population one
   of the three misses the way Search 2 missed the re-export?
````

---

## Response

_(pending — paste Codex's reply here)_

> **Superseded 2026-12-19** by `CODEX-PROMPT-261219-42.3-next-steps.md`, which carries this
> same ledger decision alongside the four sequencing questions it blocks. Sent only in the
> superseding form.
