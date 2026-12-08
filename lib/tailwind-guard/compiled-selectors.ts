// ─── Tailwind compiled-output proof ─────────────────────────────────────
// The second half of the two-part guard (see content-boundary.ts for the
// first). A file being inside the content glob proves Tailwind SCANNED it,
// not that any given class actually got emitted — JIT only emits classes
// it recognizes. This module compiles the real config and asserts
// specific, high-entropy selectors are present in the output, so a
// reachable-but-unemitted class (a typo, a stripped plugin, a regression
// in the scan) fails loudly instead of silently rendering unstyled.

import path from 'node:path'
import postcss from 'postcss'
import tailwindcss from 'tailwindcss'
import type { Config } from 'tailwindcss'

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
