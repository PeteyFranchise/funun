---
slug: restore-playbook-tailwind-compilation
status: complete
completed: 2026-12-08
---

# Restore Playbook markdown Tailwind compilation — Summary

**One-liner:** Moved `lib/playbook/markdown-components.tsx` into `components/playbook/` (not a Tailwind glob widening), restored all 63+ of its authored utilities, and built a two-part guard (content-boundary + compiled-output) with nine negative fixtures proving it can fail.

## What was wrong

`tailwind.config.ts`'s `content` array only scans `./app/**` and `./components/**`. `lib/playbook/markdown-components.tsx` returned JSX with 63 distinct Tailwind utility classes (confirmed by direct extraction) and was rendered by `components/playbook/MarkdownDoc.tsx` for all 4 IT-room doc pages (VENDOR-DIRECTORY, RUNBOOK, OPERATING-RHYTHM, THRESHOLDS-AND-SEVERITY). Because `lib/` was never scanned, none of those classes were guaranteed to compile — and a focused check against the real pre-fix state (the file excluded from the scan) found **13 of them never compiled anywhere in the app at all**: all four callout tint backgrounds, two of the four callout border colors (blue and rose; amber's border happened to already be emitted by other scanned files), the h1 line-height, the table's minimum width, the h3 top margin, both blockquote/callout vertical margins, link underline removal, and the callout border-radius.

## What was fixed

### Task 1 — moved the file, did not widen the glob

- `git mv lib/playbook/markdown-components.tsx components/playbook/markdown-components.tsx`
- Updated the one real importer: `components/playbook/MarkdownDoc.tsx:13`
- Updated the comment reference in `components/playbook/DigestPanel.tsx:12`
- Corrected `tailwind.config.ts`'s comment, which had overclaimed that 356 slash-opacity usages across "app/, components/ and lib/" all participate in the planned 42.1 alpha-value conversion — `lib/` usages never compile regardless, since `lib/` is outside the `content` glob (see the deferred item below for the one remaining `lib/` instance).

Tailwind's `content` boundary itself is unchanged: still `['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}']`.

### Task 2 — reviewed all 63+ utilities against Phase 33's UI spec

No code changes were needed in `markdown-components.tsx` itself — the classes already matched `33-UI-SPEC.md`'s "Doc-Page Markdown Container Contract" table verbatim (h1 28px/800/1.1/-0.02em; h2 20px/700; body 14px/1.6; blockquote amber 3px left border + tint; table border/radius/header-surface/row-border; code and pre mono 12.5px; lists 14px/1.6 with disc/decimal markers; hr hairline). The defect was purely non-compilation, not incorrect authoring.

The four callout colours are restored exactly as authored — `#60A5FA` (note), `#34D399` (tip), `#F59E0B` (caution), `#FB7185` (warning) — as literal hex, not tokenized. Tokenizing them into `--info-*`/`--success-*`/`--warning-*`/`--danger-*` is explicitly Phase 42.1's job, not this task's.

### Task 3 — two guards

- `lib/tailwind-guard/glob.ts` + `lib/tailwind-guard/content-boundary.ts` — reads the real `content` config, enumerates tracked production `.ts`/`.tsx` (excluding tests, migrations, and scripts), classifies each file as `jsx-classname`, `class-builder`, `non-tailwind-email-css`, or `none`, and fails any Tailwind-bearing file found outside every glob unless it has a narrow, documented exemption.
  - **Running this guard against the real repo surfaced a second, pre-existing instance of the same defect**: `lib/profile/settings-form.ts` exports `inputClass`/`labelClass` string constants containing real Tailwind utilities (`border-white/10`, `bg-white/5`, `placeholder-white/30`, etc.) consumed as classNames by Settings form components — also never compiled, also outside the glob. This is a different file on a different surface (Settings, not Playbook) and is **out of scope for this task**; it is recorded as a documented exemption in `KNOWN_EXEMPTIONS` and logged in `deferred-items.md`, not fixed here.
- `lib/tailwind-guard/compiled-selectors.ts` — compiles the real config with `postcss` + `tailwindcss` and asserts high-entropy Playbook selectors are actually emitted: `min-w-[560px]`, `border-l-[3px]`, `leading-[1.6]`, `bg-[#60A5FA0F]`, `border-[#F59E0B]`, `bg-[color:var(--panel)]`, `border-[color:var(--border)]`, plus each of the four callout colour rules distinctly.

### Task 4 — proved the guards can fail

`__tests__/tailwind-content-boundary.test.ts` and `__tests__/tailwind-compiled-output.test.ts` cover all nine fixtures from the plan, including the two that matter most:

- **Zero discovered UI candidates fails** rather than reporting success (`contentBoundaryPassed` returns `false` when `candidateCount === 0`, even with no violations).
- **A config that temporarily excludes the Playbook source makes the compiled-selector check fail** — stronger than only asserting the production config currently passes.

Both tests also run against the real repository (real `tailwind.config.ts`, real `git ls-files`, real compiled CSS), not just synthetic fixtures.

## Verification (full CI `validate` gate, plus build)

```
npm run security:migrations:verify   PASS
npm run typecheck:strict             PASS (zero errors)
npm run lint                         PASS (--max-warnings=0, zero warnings)
npm test -- --runInBand              PASS (746 suites, 9641 tests, incl. the 2 new guard suites)
npm run audit:gate                   PASS (clean, no active deferrals)
npm run build                        PASS (production build succeeded)
```

Confirmed directly in the production build output (`.next/static/css/*.css`, not committed, deleted after inspection): the compiled CSS bundle contains `min-w-[560px]`, `border-l-[3px]`, and all four callout tint hex fragments (`60A5FA0F`, `34D3990F`, `F59E0B0F`, `FB71850F`).

## Commits

| Commit | Description |
|---|---|
| `9ada11d5` | Move markdown-components into `components/`, fix importer + comment references + config comment |
| `b787d1d4` | Add the two-part Tailwind guard + its nine-fixture test coverage |
| `2e12e3cc` | Log the `settings-form.ts` deferred item |
| (this commit) | This SUMMARY.md |

## Known Stubs / deferred items

See `deferred-items.md` in this directory — `lib/profile/settings-form.ts`'s `inputClass`/`labelClass` constants have the identical defect (Tailwind classes written in `lib/`, never compiled) and are not fixed by this task.

## Owner visual-review checklist

No browser was available to this session. The following was verified mechanically (selectors compile, present in the real production CSS bundle, match the Phase 33 UI spec's literal values) — **the owner should still eyeball the 4 rendered IT-room doc pages** (`docs/observability/VENDOR-DIRECTORY.md`, `RUNBOOK.md`, `OPERATING-RHYTHM.md`, `THRESHOLDS-AND-SEVERITY.md`, rendered via the Playbook) in **both admin dark and light**, since this changes a previously-unstyled surface to its originally-authored appearance.

Check in both themes — dark first (default), then the admin light theme toggle:

- [ ] **Headings** — h1 is noticeably larger/bolder with a tight `-0.02em` tracking and `1.1` line-height (previously default inherited line-height, so wrapped h1 titles may visibly tighten up). h2/h3/h4 sizes and top margins step down correctly.
- [ ] **Paragraphs** — body text at 14px with `1.6` line-height (previously likely browser-default ~1.5, line spacing should look slightly more open now).
- [ ] **Callouts (the 4 colours — the most visible change)** — note (blue `#60A5FA`), tip (green `#34D399`), caution (amber `#F59E0B`), warning (rose `#FB7185`). Each should now show a tinted, semi-transparent background (previously no visible tint at all on blue/green/rose — only the fill was missing, not the border/label text) and a left accent border in the matching colour (blue and rose borders previously invisible; amber already rendered, green did not). **These colours are identical in dark and light mode** — they are literal hex, not tokenized to the panel theme, so don't expect them to invert with the theme toggle; that's intentional (Phase 42.1's job).
- [ ] **Blockquotes** — same left-border-and-tint treatment as the caution callout (amber), rounded on the right corners only.
- [ ] **Tables** — now have a real minimum width (`560px`) so they no longer compress illegibly narrow in a tight viewport; the outer wrapper scrolls horizontally instead of squashing columns. Header row has the panel-2 background with uppercase label styling; body rows have a top hairline border.
- [ ] **Code** — inline `code` has a pill-shaped background chip; fenced `pre` blocks have a bordered, rounded panel background and horizontal scroll instead of wrap.
- [ ] **Lists** — disc/decimal markers with `1.6` line-height and small vertical gaps between items (previously likely tighter default spacing).
- [ ] **Links** — no underline by default, underline only on hover (previously may have shown the browser-default underline, since `no-underline` was one of the classes that never compiled).
- [ ] **Overflow / container** — the page container stays `900px` max-width with its existing padding; nothing should reflow or clip unexpectedly.
- [ ] **No regressions** — safety behaviour is unchanged: blocked remote images still show the `[Image blocked: ...]` placeholder text, unsafe links still degrade to plain non-clickable text, mermaid/video code fences still render their dedicated components instead of a code block.

If anything above looks wrong once viewed, it should be corrected against `33-UI-SPEC.md`'s "Doc-Page Markdown Container Contract" table — the authored classes already match that spec; a mismatch at this point would mean the spec itself needs revisiting, not that the classes should be reverted to their previously-uncompiled (silently broken) state.

## Self-Check

- `components/playbook/markdown-components.tsx` — FOUND
- `lib/playbook/markdown-components.tsx` — correctly MISSING (moved)
- `lib/tailwind-guard/glob.ts` — FOUND
- `lib/tailwind-guard/content-boundary.ts` — FOUND
- `lib/tailwind-guard/compiled-selectors.ts` — FOUND
- `__tests__/tailwind-content-boundary.test.ts` — FOUND
- `__tests__/tailwind-compiled-output.test.ts` — FOUND
- `.planning/quick/20261208-restore-playbook-tailwind-compilation/deferred-items.md` — FOUND
- commit `9ada11d5` — present in `git log`
- commit `b787d1d4` — present in `git log`
- commit `2e12e3cc` — present in `git log`

## Self-Check: PASSED
