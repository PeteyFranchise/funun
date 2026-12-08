// ─── Tailwind compiled-output proof ─────────────────────────────────────
// The second half of the two-part guard (see content-boundary.ts for the
// first). A file being inside the content glob proves Tailwind SCANNED it,
// not that any given class actually got emitted — JIT only emits classes
// it recognizes. This module compiles the real config and asserts
// specific, high-entropy selectors are present in the output, so a
// reachable-but-unemitted class (a typo, a stripped plugin, a regression
// in the scan) fails loudly instead of silently rendering unstyled.

import fs from 'node:fs'
import path from 'node:path'
import postcss from 'postcss'
import tailwindcss from 'tailwindcss'
import type { Config } from 'tailwindcss'
import tailwindConfig from '../../tailwind.config'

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

// ─── The real compiled stylesheet ───────────────────────────────────────
// `compileTailwindUtilities` above builds its OWN config with an empty
// `theme.extend` and processes only `@tailwind utilities;` — correct for
// proving a file was scanned, useless for proving what a token resolves
// to, because it emits none of the real token values and none of
// `app/globals.css`'s `:root` block, `.d9-room` wrapper, or component
// layer. This compiles the REAL exported config (theme included) against
// the real `app/globals.css` source.
//
// The input paths are literal constants below, never a caller-supplied
// argument reaching `readFileSync` — that shape is the known CodeQL
// `js/path-injection` trigger, and `main`'s merge gate blocks any PR on a
// high alert with no bypass actors. A caller-supplied path buys nothing
// here: every real caller in this phase wants the one real stylesheet.
const GLOBALS_CSS_PATH = path.join(__dirname, '..', '..', 'app', 'globals.css')

/** Compiles the real `tailwind.config.ts` against the real
 *  `app/globals.css`, theme included, and returns the generated CSS.
 *  Measured on this checkout: ~3.2s, 146,201 bytes — compile once per
 *  suite in a `beforeAll`, never per assertion.
 *
 *  Fails closed the way `compileTailwindUtilities` does: empty or
 *  whitespace-only output throws rather than returning. An absence check
 *  against empty CSS passes for every token at once — the exact failure
 *  shape this repository has shipped before. */
export async function compileRealStylesheet(): Promise<string> {
  const source = fs.readFileSync(GLOBALS_CSS_PATH, 'utf8')
  const result = await postcss([tailwindcss(tailwindConfig as Config)]).process(source, {
    from: GLOBALS_CSS_PATH,
  })
  const css = result.css
  if (!css || css.trim().length === 0) {
    throw new Error(
      'compileRealStylesheet: compiled to empty or whitespace-only CSS -- treat this as a ' +
        'failure, not an absence of every token at once'
    )
  }
  return css
}

// ─── The slash-opacity emission predicate ───────────────────────────────
// Tailwind 3.4.19 emits NOTHING AT ALL for a slash-opacity modifier on a
// colour value it cannot parse -- no warning, no error, green build, green
// lint, absent style (42.1-RESEARCH.md §3.2). This answers, by compiling,
// whether a given colour-value FORM produces a rule for a slash-opacity
// modifier.
//
// The implementation detail that makes or breaks this, and it is not
// inferable from reading Tailwind's docs: Tailwind's JIT only emits
// classes it finds in scanned CONTENT. Compiling the production config and
// grepping the output proves nothing, because no real source file writes
// the slash form of a token under audit yet -- that is exactly how
// `bg-d9sf` can be present while `bg-d9sf/50` is silently absent, for a
// reason that has nothing to do with the token's value. So this predicate
// compiles against a SYNTHETIC `content` entry (`{ raw, extension }`,
// which Tailwind's content config accepts directly) carrying the candidate
// class strings, rather than scanning real source files.
export type SlashVariantResult = {
  /** did the plain (non-modified) utility emit a rule at all */
  base: boolean
  /** did the `/50` slash-opacity variant emit a rule */
  slash: boolean
}

const SLASH_PROBE_TOKEN = 'tgslashprobe'

/** Compiles a synthetic one-token Tailwind config to answer whether
 *  `colorValue`, used as a `${utilityPrefix}-*` colour, supports a
 *  slash-opacity modifier. Returns the base and slash emission facts
 *  separately -- collapsing them cannot distinguish "the token is broken"
 *  from "the token cannot take a modifier". */
export async function emitsSlashVariant(
  colorValue: string,
  utilityPrefix: string
): Promise<SlashVariantResult> {
  const baseClass = `${utilityPrefix}-${SLASH_PROBE_TOKEN}`
  const slashClass = `${baseClass}/50`
  const config: Config = {
    content: [{ raw: `<div class="${baseClass} ${slashClass}"></div>`, extension: 'html' }],
    theme: { extend: { colors: { [SLASH_PROBE_TOKEN]: colorValue } } },
    plugins: [],
  }
  const result = await postcss([tailwindcss(config)]).process('@tailwind utilities;', {
    from: path.join(process.cwd(), 'tailwind-guard-virtual.css'),
  })
  const css = result.css
  return {
    base: css.includes(cssClassSelector(baseClass)),
    slash: css.includes(cssClassSelector(slashClass)),
  }
}
