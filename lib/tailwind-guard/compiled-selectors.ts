// ─── Tailwind compiled-output proof ─────────────────────────────────────
// The second half of the two-part guard (see content-boundary.ts for the
// first). A file being inside the content glob proves Tailwind SCANNED it,
// not that any given class actually got emitted — JIT only emits classes
// it recognizes. This module compiles the real config and asserts
// specific, high-entropy selectors are present in the output, so a
// reachable-but-unemitted class (a typo, a stripped plugin, a regression
// in the scan) fails loudly instead of silently rendering unstyled.

import { readFileSync } from 'node:fs'
import path from 'node:path'
import postcss from 'postcss'
import tailwindcss from 'tailwindcss'
import type { Config } from 'tailwindcss'
import realTailwindConfig from '../../tailwind.config'

export async function compileTailwindUtilities(
  content: readonly string[],
  cwd: string = process.cwd()
): Promise<string> {
  // Tailwind itself silently drops a non-string content entry rather than
  // throwing, which would let a malformed config compile to empty CSS and
  // read as "nothing to scan" instead of "the input was invalid." Fail
  // closed here instead.
  if (!Array.isArray(content) || content.length === 0) {
    throw new Error('compileTailwindUtilities: content config must be a non-empty array of glob strings')
  }
  for (const entry of content) {
    if (typeof entry !== 'string') {
      throw new Error(`compileTailwindUtilities: content entry is not a glob string: ${JSON.stringify(entry)}`)
    }
  }

  const config: Config = {
    content: content as string[],
    theme: { extend: {} },
    plugins: [],
  }
  const result = await postcss([tailwindcss(config)]).process('@tailwind utilities;', {
    from: path.join(cwd, 'tailwind-guard-virtual.css'),
  })
  return result.css
}

/** Mirrors the escaping Tailwind/postcss applies to generate a class
 *  selector from an arbitrary utility token (every non `[A-Za-z0-9_-]`
 *  character gets a backslash). */
export function cssClassSelector(token: string): string {
  return '.' + token.replace(/([^a-zA-Z0-9_-])/g, '\\$1')
}

export function missingSelectors(css: string, tokens: readonly string[]): string[] {
  if (!css || css.trim().length === 0) return [...tokens]
  return tokens.filter(token => !css.includes(cssClassSelector(token)))
}

// High-entropy Playbook selectors — deliberately NOT `rounded-xl` or
// similar, which other already-scanned files may also emit, making a pass
// prove nothing about THIS file reaching the compiler.
export const REQUIRED_PLAYBOOK_SELECTORS = [
  'min-w-[560px]',
  'border-l-[3px]',
  'leading-[1.6]',
  'bg-[#60A5FA0F]',
  'border-[#F59E0B]',
  'bg-[color:var(--panel)]',
  'border-[color:var(--border)]',
] as const

export const PLAYBOOK_CALLOUT_SELECTORS = [
  { label: 'note (blue)', bg: 'bg-[#60A5FA0F]', border: 'border-[#60A5FA]' },
  { label: 'tip (green)', bg: 'bg-[#34D3990F]', border: 'border-[#34D399]' },
  { label: 'caution (amber)', bg: 'bg-[#F59E0B0F]', border: 'border-[#F59E0B]' },
  { label: 'warning (rose)', bg: 'bg-[#FB71850F]', border: 'border-[#FB7185]' },
] as const

// ─── Real-stylesheet compile (42.1-01) ──────────────────────────────────
// `compileTailwindUtilities` above builds its OWN config with an empty
// `theme.extend` — correct for the Playbook selector-emission proof, useless
// for D-9's sentinel: it emits none of the real token values and none of
// `app/globals.css`'s hand-written `:root`/`.d9-room` blocks. This compiles
// the REAL exported config (theme included) against the REAL global
// stylesheet, so the harness queries the same artifact the app ships, not a
// hand-written fixture standing in for it.
//
// Paths are kept LITERAL — no caller-supplied path reaches `readFileSync`.
// `main`'s merge gate is a CodeQL ruleset with no bypass actors, and an
// argument-derived path into a file read is the known `js/path-injection`
// trigger. A caller-supplied path buys nothing here; every caller wants the
// one real stylesheet.
const GLOBALS_CSS_PATH = path.join(process.cwd(), 'app/globals.css')

/**
 * Fail closed the way `compileTailwindUtilities` does: an absence check
 * against empty CSS passes for every token at once, which is this
 * repository's recorded failure shape (migrations 227/230/233, the
 * light-mode text lock). Exported separately from `compileRealStylesheet`
 * so a verifier can demonstrate this guard throwing on a synthetic empty
 * input, without needing to force the real compile itself to produce empty
 * output.
 */
export function assertNonEmptyCompiledOutput(output: string, context: string): void {
  if (!output || output.trim().length === 0) {
    throw new Error(`${context}: compiled output is empty or whitespace-only — refusing to return it as a real artifact`)
  }
}

/**
 * General compile primitive (42.1-03, interface_context): a CSS string and a
 * Tailwind config OBJECT in, compiled output out. Added because 42.1-03's
 * must-fail arms need compiles of MODIFIED configs (a mis-pointed d9 key, a
 * `:root` block with the canonical triplets stripped) and the interface
 * contract forbids routing a caller-supplied path into a file read
 * (CodeQL `js/path-injection`, no bypass actors on `main`'s merge gate).
 * Every caller passes CSS and config as in-memory values, never a path.
 */
export async function compileStylesheet(css: string, config: Config, context = 'compileStylesheet'): Promise<string> {
  const result = await postcss([tailwindcss(config)]).process(css, {
    from: path.join(process.cwd(), 'tailwind-guard-virtual.css'),
  })
  const output = result.css
  assertNonEmptyCompiledOutput(output, context)
  return output
}

export async function compileRealStylesheet(): Promise<string> {
  const css = readFileSync(GLOBALS_CSS_PATH, 'utf8')
  return compileStylesheet(css, realTailwindConfig as Config, 'compileRealStylesheet')
}

// ─── Slash-opacity emission predicate (42.1-01) ─────────────────────────
// Tailwind 3.4.19 emits NOTHING for a `/NN` modifier on a colour value it
// cannot parse as a channel triplet — no warning, no error, green build,
// green lint, absent style (42.1-RESEARCH.md §3.2(b), §3.3). Compiling the
// production config and looking for the candidate class proves nothing by
// itself: Tailwind's JIT only emits classes it finds in SCANNED content, and
// no source file writes the slash form for an unconverted token yet. So this
// predicate compiles against a SYNTHETIC `raw` content entry containing the
// candidate base and slash class strings — the one mechanism that lets the
// compile see a class nothing has written.
export type SlashVariantResult = { baseEmits: boolean; slashEmits: boolean }

function slashSelectorsFor(key: string): { base: string; slash: string } {
  return { base: cssClassSelector(`bg-${key}`), slash: cssClassSelector(`bg-${key}/50`) }
}

/**
 * Compiles ALL given colour-value forms in ONE postcss run and reports,
 * for each, whether the base utility and the `/50` slash variant emitted.
 * Six rows compiled together is the must-succeed/must-fail pairing the
 * plan requires: a predicate that answered "emits" for everything would
 * fail two rows, and one that answered "absent" for everything would fail
 * four — collapsing the two facts into one boolean cannot distinguish "the
 * token is broken" from "the token cannot take a modifier."
 */
export async function compileSlashOpacityTruthTable(
  entries: readonly { key: string; colorValue: string }[]
): Promise<Record<string, SlashVariantResult>> {
  if (!Array.isArray(entries) || entries.length === 0) {
    throw new Error('compileSlashOpacityTruthTable: entries must be a non-empty array')
  }
  const colors: Record<string, string> = {}
  for (const entry of entries) colors[entry.key] = entry.colorValue
  const raw = entries.map(entry => `<div class="bg-${entry.key} bg-${entry.key}/50"></div>`).join('\n')
  const config: Config = {
    content: [{ raw, extension: 'html' }],
    theme: { extend: { colors } },
    plugins: [],
  }
  const result = await postcss([tailwindcss(config)]).process('@tailwind utilities;', {
    from: path.join(process.cwd(), 'tailwind-guard-virtual.css'),
  })
  const css = result.css
  const output: Record<string, SlashVariantResult> = {}
  for (const entry of entries) {
    const { base, slash } = slashSelectorsFor(entry.key)
    output[entry.key] = { baseEmits: css.includes(base), slashEmits: css.includes(slash) }
  }
  return output
}

/** Single-form convenience wrapper over the batch truth-table compiler. */
export async function emitsSlashVariant(colorValue: string, utilityPrefix: string): Promise<SlashVariantResult> {
  const table = await compileSlashOpacityTruthTable([{ key: utilityPrefix, colorValue }])
  return table[utilityPrefix]
}
