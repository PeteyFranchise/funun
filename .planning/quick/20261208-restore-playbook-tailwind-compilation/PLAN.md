---
slug: restore-playbook-tailwind-compilation
created: 2026-12-08
status: planned
blocks: Phase 42.1
---

# Restore Playbook markdown Tailwind compilation

**Prerequisite to Phase 42.1.** Ruling:
`.planning/reviews/CODEX-RESPONSE-261208-lib-content-glob.md`.

## The defect

`tailwind.config.ts:9` scans `./app/**` and `./components/**` only.
`lib/playbook/markdown-components.tsx` writes **63 distinct Tailwind utilities** and
is rendered by `components/playbook/MarkdownDoc.tsx:13`. **None of them has ever
compiled.** All four Playbook callout tints are absent from the stylesheet.

The same config's comment claims the slash-opacity usages span *"app/, components/
and lib/"* — the `lib/` ones have never produced CSS.

**Why this blocks 42.1:** that phase's inventory cannot be trusted while
source-reachable classes are silently excluded.

## Task 1 — move the file, do NOT widen the glob

`markdown-components.tsx` returns styled React elements and is a component map, not
logic. **It is the only `.tsx` in `lib/` rendering JSX** — the convention is "lib is
logic" and this file is the exception. Widening the glob would make all of `lib/`
an implicit UI source root to accommodate one misplaced file.

- `git mv lib/playbook/markdown-components.tsx components/playbook/markdown-components.tsx`
- update the one real importer, `components/playbook/MarkdownDoc.tsx:13`
- update the comment reference in `components/playbook/DigestPanel.tsx:12`
- **keep Tailwind's existing content boundary unchanged**
- correct `tailwind.config.ts`'s comment, which currently claims `lib/` Tailwind is supported

## Task 2 — restore ALL 63 utilities. Do NOT neutralise them.

**The visual change IS the fix.** Phase 33 authored these classes deliberately; the
build discarded them. Neutralising would preserve a user-visible defect on purpose,
require a second artificial implementation, and leave the source lying about
rendered behaviour.

**The Playbook will look different**, beyond callout tints: heading sizes and line
heights, paragraph typography, table width/borders/header surface, code and
preformatted blocks, blockquote and callout borders, list spacing, overflow
behaviour, container presentation.

Review all of it, in **admin dark AND light**. If the restored design is wrong,
correct it here against Phase 33's UI spec — **do not preserve the broken output as
the baseline.**

**Restore the four callout colours exactly as authored** (`#60A5FA`, `#34D399`,
`#F59E0B`, `#FB7185`). Do NOT tokenise them here — that is 42.1's status-contract
task, which will map them to `--info-*`, `--success-*`, `--warning-*`, `--danger-*`.

## Task 3 — two guards, neither sufficient alone

### 3a. Structural content-boundary guard

Read the **real** Tailwind `content` config. Enumerate tracked production `.ts`/`.tsx`.
Detect JSX `className` and approved class-builder calls. **Fail** for any unmatched
production UI file without a narrow, documented exemption.

Exclude tests, migrations, generated artifacts and email HTML/CSS **by explicit
classification — never by silently ignoring inconvenient matches.** Email templates
in `lib/email/` contain `border-radius` and `text-decoration` inside inline-CSS
strings; those are false positives and must be classified, not suppressed.

After the move, this guard must reject another `lib/**/*.tsx` containing `className`
unless the architecture is deliberately changed.

### 3b. Compiled-output proof

Compile Tailwind with the **real** config and assert **high-entropy** selectors are
emitted:

`min-w-[560px]` · `border-l-[3px]` · `leading-[1.6]` · `bg-[#60A5FA0F]` ·
`border-[#F59E0B]` · `bg-[color:var(--panel)]` · `border-[color:var(--border)]`

Assert each of the four callout colour rules distinctly.

**Do not assert only an easy class like `rounded-xl`** — another scanned file may
already emit that selector, so it would pass without proving anything.

## Task 4 — prove the guards can FAIL

This repository has shipped **four structurally-green controls that enforced
nothing**. A guard without a failing arm is the fifth.

Negative fixtures required:

| fixture | expected |
|---|---|
| production TSX with a Tailwind class outside all globs | **FAIL** |
| the same file inside a glob | pass |
| inline email CSS outside the globs | classified non-Tailwind, **does not fail** |
| a reachable class absent from compiled CSS | **FAIL** |
| a required selector removed from the stylesheet | **FAIL** |
| empty compiler output | **FAIL** |
| Tailwind compilation error | **FAIL** |
| missing inventory input | **FAIL** |
| **zero discovered UI candidates** | **FAIL** — never "report success" |

For the repository-level test: **temporarily supply a config that excludes the
Playbook source and prove the emitted-selector check fails.** That is stronger than
asserting the production config currently passes.

**CI must execute the real guard.** A test that inspects the script's source or
checks a package-script name exists is another text lock.

## Acceptance

- the component map is inside a scanned UI source root
- all 63 utilities available to Tailwind
- representative colour AND non-colour selectors present in compiled output
- the four callout styles render visibly
- headings, tables, code blocks, lists, blockquotes, overflow visually reviewed
- admin dark **and** light Playbook variants checked
- existing Playbook safety behaviour intact
- lint, typecheck, tests, build pass
- the structural guard passes, and negative fixtures prove it fails when expected

## The lesson, for 42.1's inventory gate

> A class is not effective because it is written or because its component renders.
> It is effective only when the source is reachable, the compiler scanned it, the
> selector was emitted, and the browser applied it.
