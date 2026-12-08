// ─── Tailwind content-boundary guard ────────────────────────────────────
// Structural half of the two-part guard from the 2026-12-08 Playbook
// Tailwind compilation fix (.planning/reviews/CODEX-RESPONSE-261208-lib-
// content-glob.md). Reads the REAL `content` glob, enumerates tracked
// production `.ts`/`.tsx` files, and fails any file that renders Tailwind
// classes (JSX `className=`, or a named "class-builder" string constant)
// from outside every glob — unless it carries a narrow, documented
// exemption. This is the check that would have caught
// `lib/playbook/markdown-components.tsx` before it shipped uncompiled.
//
// Reachability (does the file emit Tailwind-looking text) and compilation
// (does Tailwind's own content scan reach it) are deliberately kept as two
// separate questions — see `compiled-selectors.ts` for the second one.

import { matchesAnyGlob } from './glob'

// A conservative, curated prefix list for Tailwind utilities that take a
// `-value` suffix. Scoped to prefixes actually used across this repo's
// production source; a token matching none of these (and not a bare
// keyword utility) is NOT classified as Tailwind, to keep false positives
// out of a guard that fails the build.
const UTILITY_DASH_PREFIXES = [
  'bg', 'text', 'border', 'rounded', 'flex', 'grid', 'p', 'px', 'py', 'pt', 'pb', 'pl', 'pr',
  'm', 'mx', 'my', 'mt', 'mb', 'ml', 'mr', 'w', 'h', 'min-w', 'min-h', 'max-w', 'max-h',
  'leading', 'tracking', 'font', 'gap', 'space', 'overflow', 'shadow', 'opacity', 'z', 'inset',
  'top', 'left', 'right', 'bottom', 'outline', 'ring', 'divide', 'col', 'row', 'order',
  'justify', 'items', 'content', 'self', 'place', 'aspect', 'rotate', 'scale', 'translate',
  'duration', 'ease', 'list', 'whitespace', 'break', 'cursor', 'line-clamp', 'object',
]

// Bare keyword utilities that never take a `-value` suffix.
const UTILITY_KEYWORDS = new Set([
  'flex', 'grid', 'block', 'inline', 'inline-block', 'inline-flex', 'inline-grid', 'hidden',
  'absolute', 'relative', 'fixed', 'sticky', 'static', 'table', 'contents', 'underline',
  'no-underline', 'italic', 'uppercase', 'lowercase', 'capitalize', 'truncate',
])

const DASH_PREFIX_PATTERN = new RegExp(
  `^(?:[a-z0-9-]+:)*(?:${UTILITY_DASH_PREFIXES.join('|')})-(?:\\[[^\\]]+\\]|[\\w.%#/]+)$`
)
const SLASH_OPACITY_PATTERN = /^(?:[a-z0-9-]+:)*[a-z][a-z-]*-[a-z0-9]+\/\d{1,3}$/

export function looksLikeTailwindToken(token: string): boolean {
  // Strip a leading "!" (important modifier) and any variant prefixes
  // (hover:, md:, dark:, group-hover:, ...) before testing the base
  // utility, so "hover:underline" is recognized the same as "underline".
  const withoutVariants = token.replace(/^!/, '').replace(/^(?:[a-z0-9-]+:)*/, '')
  if (UTILITY_KEYWORDS.has(withoutVariants)) return true
  if (DASH_PREFIX_PATTERN.test(token.replace(/^!/, ''))) return true
  if (SLASH_OPACITY_PATTERN.test(token.replace(/^!/, ''))) return true
  return false
}

function stringContainsTailwindToken(value: string): boolean {
  return value.split(/\s+/).some(looksLikeTailwindToken)
}

export type FileClassification =
  | { kind: 'jsx-classname'; matches: string[] }
  | { kind: 'class-builder'; matches: string[] }
  | { kind: 'non-tailwind-email-css' }
  | { kind: 'none' }

// Regex literals with the "g" flag are stateful (`.test()` mutates
// `lastIndex` on the shared object). Each is instantiated fresh per call
// below rather than hoisted to a module-level constant, so repeated calls
// across different files/tests cannot pollute one another's match state.
const JSX_CLASSNAME_SOURCE = 'className\\s*=\\s*[{"\'`]'
const CLASS_BUILDER_SOURCE =
  "(?:export\\s+)?(?:const|let)\\s+([A-Za-z0-9_]*[Cc]lass(?:Name)?[A-Za-z0-9_]*)\\s*(?::[^=]+)?=\\s*(['\"`])((?:\\\\.|(?!\\2)[\\s\\S])*)\\2"
const EMAIL_INLINE_CSS_RE = /style\s*=\s*"[^"]*(?:border-radius|text-decoration)/

export function classifyFile(relativePath: string, content: string): FileClassification {
  if (relativePath.endsWith('.tsx') && new RegExp(JSX_CLASSNAME_SOURCE).test(content)) {
    const matches = [...content.matchAll(new RegExp(JSX_CLASSNAME_SOURCE, 'g'))].map(m => m[0])
    return { kind: 'jsx-classname', matches }
  }

  // Inline-CSS strings in email templates use `border-radius` /
  // `text-decoration` — real CSS properties, not Tailwind utilities. They
  // live outside the content glob by design and must never be treated as
  // a violation, but they also must not be silently dropped: classify them
  // explicitly so the guard's report accounts for every match it found.
  if (relativePath.startsWith('lib/email/') && EMAIL_INLINE_CSS_RE.test(content)) {
    return { kind: 'non-tailwind-email-css' }
  }

  const builderMatches: string[] = []
  for (const match of content.matchAll(new RegExp(CLASS_BUILDER_SOURCE, 'g'))) {
    const value = match[3]
    if (stringContainsTailwindToken(value)) builderMatches.push(match[1])
  }
  if (builderMatches.length > 0) return { kind: 'class-builder', matches: builderMatches }

  return { kind: 'none' }
}

/**
 * Narrow, documented exemptions — a file that renders Tailwind classes
 * from outside the content glob, tracked deliberately rather than fixed
 * here, with the reason and scope recorded so the exemption cannot grow by
 * accident. Each entry is a conscious decision, not a default.
 */
export const KNOWN_EXEMPTIONS: Readonly<Record<string, string>> = {
  'lib/profile/settings-form.ts':
    'Pre-existing: inputClass/labelClass are Tailwind class-builder string ' +
    'constants exported from lib/ and consumed as classNames by Settings ' +
    'form components, and lib/ is outside the content glob. CORRECTED ' +
    '2026-12-08: an earlier version of this note said the classes "never ' +
    'compile either" -- that is FALSE at the class level and the settings ' +
    'form renders correctly today. Every class in these two constants IS ' +
    'emitted, because in-glob files happen to write the identical strings ' +
    '(bg-white/5 appears in 53 files under app/ and components/, ' +
    'focus:border-white/30 in 25, placeholder-white/30 in 11). They are ' +
    'emitted INCIDENTALLY -- one deletion away from vanishing, with nothing ' +
    'to report it. A file-level guard can only see "outside the glob", which ' +
    'is true; only a per-class axis can see the incidental emission, which is ' +
    'the real hazard. Phase 42.1 wave 4 flags these rows ' +
    'emitted-only-via-duplicate so they are never counted plainly effective. ' +
    'Tracked as a deferred item, not resolved here.',
}

export type ContentBoundaryViolation = {
  path: string
  kind: 'jsx-classname' | 'class-builder'
}

export type ContentBoundaryReport = {
  violations: ContentBoundaryViolation[]
  exemptions: { path: string; reason: string }[]
  classifiedNonTailwind: string[]
  candidateCount: number
  scannedCount: number
  /** True when no file classified as Tailwind-bearing at all — a guard
   *  that silently reports "pass" on zero candidates is not a guard. */
  zeroCandidates: boolean
}

export function checkContentBoundary(options: {
  content: readonly string[]
  files: readonly string[]
  readFile: (path: string) => string
}): ContentBoundaryReport {
  if (!options.content || options.content.length === 0) {
    throw new Error('checkContentBoundary: missing Tailwind content config — refusing to fail open')
  }
  if (!options.files) {
    throw new Error('checkContentBoundary: missing file inventory — refusing to fail open')
  }

  const violations: ContentBoundaryViolation[] = []
  const exemptions: { path: string; reason: string }[] = []
  const classifiedNonTailwind: string[] = []
  let candidateCount = 0

  for (const path of options.files) {
    const content = options.readFile(path)
    const classification = classifyFile(path, content)

    if (classification.kind === 'non-tailwind-email-css') {
      classifiedNonTailwind.push(path)
      continue
    }
    if (classification.kind === 'none') continue

    candidateCount += 1
    if (matchesAnyGlob(path, options.content)) continue

    const exemptionReason = KNOWN_EXEMPTIONS[path]
    if (exemptionReason) {
      exemptions.push({ path, reason: exemptionReason })
      continue
    }

    violations.push({ path, kind: classification.kind })
  }

  return {
    violations,
    exemptions,
    classifiedNonTailwind,
    candidateCount,
    scannedCount: options.files.length,
    zeroCandidates: candidateCount === 0,
  }
}

/** True only when the report represents a passing guard run: no
 *  violations, AND at least one real candidate was found. A report with
 *  zero candidates never passes — see `zeroCandidates`. */
export function contentBoundaryPassed(report: ContentBoundaryReport): boolean {
  return report.violations.length === 0 && !report.zeroCandidates
}
