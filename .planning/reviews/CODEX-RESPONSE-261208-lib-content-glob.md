# Codex response — move the file, do not widen the glob

**Received 2026-12-08.** Pair to `CODEX-PROMPT-261208-lib-content-glob.md`.

**Codex rejected my proposed fix** and replaced it with a better one.

> *"Before adding all of `lib/` to Tailwind's content glob, decide which
> architectural rule Funūn wants."*

---

## The ruling

**A standalone GSD quick task immediately BEFORE Phase 42.1, which depends on it.**
Not its own roadmap phase, and **not buried inside the d9 reconciliation task** — it
changes a shipped surface and *"deserves an isolated diff, isolated visual evidence,
and an isolated rollback."*

**The fix is a MOVE, not a glob widening:**

- move `lib/playbook/markdown-components.tsx` → `components/playbook/`
- update its imports
- **keep Tailwind's existing `app/` + `components/` boundary**
- correct the comment that claims `lib/` Tailwind classes are supported
- add a guard preventing rendered Tailwind-bearing modules from living outside the scan boundary

*"This repairs the defect without making all of `lib/` an implicit UI source root."*

**Confirmed against the repo:** that file is the **only `.tsx` in `lib/` rendering
JSX**, it has **one real importer** (`components/playbook/MarkdownDoc.tsx:13`), and
`components/playbook/` already exists. The convention is "lib is logic"; this one
file is the exception, not evidence of a different rule.

## DO NOT neutralise the classes — the visual change IS the fix

I offered to separate compilation from visual activation. **Refused, with reasons
worth keeping:**

> *"The Phase 33 implementation explicitly authored those classes to style the
> Playbook. They were not speculative dormant styles. The build silently discarded
> them."*

Neutralising would preserve the user-visible defect **on purpose**, require a second
artificial implementation, keep the source lying about rendered behaviour, and risk
neutralising the obvious colours while leaving typography, spacing, width, overflow
and borders newly active.

**So the Playbook will visibly change**, beyond callout tints: heading sizes and line
heights, paragraph typography, table width/borders/header surface, code blocks,
blockquotes, list spacing, overflow behaviour. All of it needs visual review in the
same task, in **both admin dark and light**. If the restored design is unacceptable,
fix it there against the Phase 33 UI spec — *"Do not preserve the broken output as
the baseline."*

## Callout tints — restore now, tokenise in 42.1

Do **not** block the repair on tokenising. Restore the authored colours exactly,
capture the appearance, record the arbitrary colours in 42.1's inventory. Then in
42.1's status-contract task:

| callout | role triplet |
|---|---|
| note blue | `--info-{fg,bg,line}` |
| tip green | `--success-{fg,bg,line}` |
| caution amber | `--warning-{fg,bg,line}` |
| warning rose | `--danger-{fg,bg,line}` |

These may live in `.fncon` initially since the Playbook is an admin surface — the
canonical contract defines the **role names**, `.fncon` supplies the **values**.
*"Do not replace the colors merely with `color-mix()` recipes. Store explicit
theme-specific results so foreground, background, and line can be measured
independently."*

## The inventory model — reachability and compilation are SEPARATE AXES

This is the answer to the question I thought was sharpest, and it is better than the
bucket I proposed.

**Do not force each class into one bucket.** Record three axes plus a derived one:

- **Source:** Tailwind utility · raw CSS · custom-property consumer · inline style ·
  non-Tailwind false positive · test/fixture · definition or alias
- **Reachability:** rendered/reachable production · production but unreachable ·
  test-only · dead/unknown
- **Compilation:** emitted · **not emitted** · runtime CSS (N/A) · dynamic,
  needs safelist or proof
- **Effectiveness:** effective = reachable **and** emitted; **broken rendered
  consumer** = reachable but **not** emitted

The Playbook's 63 classes are **broken rendered consumers**.

> *"Do not remove the word 'rendered' merely because their CSS is absent. The React
> elements are rendered; the Tailwind behavior is ineffective. Conflating those two
> facts caused the defect to survive."*

## Gate policy

**Any production-reachable Tailwind class that is not emitted must FAIL the gate** —
not a warning. Dead source, test-only classes, classified non-Tailwind strings,
runtime inline CSS and approved safelisted dynamics may be reported without failing.

**An "unknown" production-reachable candidate fails closed until classified**,
*"otherwise the inventory will reproduce the optimistic bias this phase is intended
to eliminate."*

## The general guard — two checks, neither sufficient alone

1. **Structural content-boundary guard** — read the real Tailwind `content` config,
   enumerate tracked production `.ts`/`.tsx`, detect JSX `className` and approved
   class-builder calls, fail for any unmatched production UI file without a narrow
   documented exemption. Exclude tests, migrations, generated artifacts and email
   HTML **by explicit classification, not by silently ignoring inconvenient matches.**

2. **Compiled-output proof** — compile with the real config and assert
   **high-entropy** Playbook selectors exist: `min-w-[560px]`, `border-l-[3px]`,
   `leading-[1.6]`, `bg-[#60A5FA0F]`, `border-[#F59E0B]`, `bg-[color:var(--panel)]`,
   `border-[color:var(--border)]`. *"Do not assert only one easy class such as
   `rounded-xl`, because another scanned file may already cause that selector to
   exist."*

## Keeping the guard from becoming structurally green

**The guard needs proof that it can fail.** Nine negative fixtures, including: a
production TSX outside all globs **must fail**; the same file inside a glob **must
pass**; inline email CSS outside the globs must be classified non-Tailwind and
**not** fail; a reachable class absent from compiled CSS **must fail**; empty
compiler output **must fail**; **zero discovered UI candidates must fail rather than
report success.**

For the repository-level test, *"temporarily supply a test configuration that
excludes the Playbook source and prove the emitted-selector check fails. This is
stronger than merely asserting that the production configuration currently passes."*

**The CI step must execute the real guard** — *"A test that only inspects the
script's source or checks that a package script name exists is another text lock."*

## The lesson, which belongs permanently in 42.1's inventory gate

> *"A class is not effective because it is written or because its component renders.
> It is effective only when the source is reachable, the compiler scanned it, the
> selector was emitted, and the browser applied it."*
