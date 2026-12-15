// ─── 42.2-03 (Wave 2) — the Writer's Room content surface conversion ──────
// Structural arms ONLY. No import of `lib/tailwind-guard/computed-style.ts`,
// not even transitively — that module breaks Jest's whole suite under the
// CJS loader. The DOM-dependent half (resolving real colour values under
// each policy) lives in `scripts/verify-token-contract.ts`'s Group J4,
// which this plan also extended.
//
// O-1 CLOSED 2026-12-14 before this plan executed. All 54 in-surface usages
// convert: 45 structural, 3 direct (theme-doing/theme-people, no adapter),
// 6 compat (artist-compat-doing/artist-compat-people, D-14's named seam).
// Nothing in this file's assertions is `BLOCKED` — see
// `.planning/phases/42.2-artist-palette-scoping-and-the-writers-room-content-surface/42.2-USAGE-INVENTORY.md`
// for the full per-usage record.

import { readFileSync, existsSync } from 'fs'
import { execSync } from 'child_process'
import path from 'path'

const ROOT = process.cwd()
const PLAN_BASE_SHA_PATH = path.join(
  ROOT,
  '.planning/phases/42.2-artist-palette-scoping-and-the-writers-room-content-surface/.plan03-base-sha'
)
const BASE_SHA = readFileSync(PLAN_BASE_SHA_PATH, 'utf8').trim()

const ROUTE_REL = "app/(artist)/vault/works/[workId]/page.tsx"
const ROUTE_PATH = path.join(ROOT, ROUTE_REL)
const SONG_PASSPORT_REL = 'components/catalogue/SongPassportPanel.tsx'
const SONG_PASSPORT_PATH = path.join(ROOT, SONG_PASSPORT_REL)

/** Same comment-stripping discipline as every other guard in this plan
 * (`scripts/verify-token-contract.ts`'s `stripComments`,
 * `__tests__/artist-palette-applied.test.ts`'s own copy) — a legacy class
 * name appearing only in a comment must not satisfy a "survives in source"
 * assertion. */
function stripComments(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/.*$/gm, '')
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, '')
}

const LEGACY_VOCAB_RE = /\b(?:bg|text|border|ring|outline)-(?:brandfuchsia|brandindigo|card2|card|hairstrong|hair|ink|lavdim|lav|money2|money)\b/g

/** The enumerator Task 1's `<action>` requires a run non-vacuity partner
 * for: counts surviving legacy-vocabulary usages in a tracked file's
 * source, comments stripped. Named, not a bare boolean, so a failure
 * reports WHICH class survived. */
function countLegacyUsages(source: string): { count: number; matches: string[] } {
  const stripped = stripComments(source)
  const matches = stripped.match(LEGACY_VOCAB_RE) ?? []
  return { count: matches.length, matches }
}

/** Rough JSX element-opening-tag counter, identical technique to
 * `__tests__/artist-palette-applied.test.ts`'s `countJsxElementOpens` —
 * applied identically to pre-edit and post-edit text, so consistency
 * between the two runs is what matters, not absolute accuracy. */
function countJsxElementOpens(source: string): number {
  const stripped = stripComments(source)
  const matches = stripped.match(/<[A-Za-z][A-Za-z0-9.]*(?=[\s/>])/g) ?? []
  return matches.length
}

function classNameAttrContaining(source: string, mustAlsoContain: string): string | null {
  const re = /className="([^"]*)"/g
  let m: RegExpExecArray | null
  while ((m = re.exec(source)) !== null) {
    if (m[1].includes(mustAlsoContain)) return m[1]
  }
  return null
}

describe('Task 1 — route-owned origin markup + the Song Passport overlay', () => {
  const routeSrc = readFileSync(ROUTE_PATH, 'utf8')
  const passportSrc = readFileSync(SONG_PASSPORT_PATH, 'utf8')

  it('the origin strip\'s className carries the canonical boundary and tint classes and none of the legacy ones (parsed from the attribute, not grepped)', () => {
    const className = classNameAttrContaining(routeSrc, 'border-theme-border')
    expect(className).not.toBeNull()
    expect(className).toContain('bg-theme-ink/[.03]')
    expect(className).not.toMatch(LEGACY_VOCAB_RE)
  })

  it('the eyebrow and timestamp labels resolve to theme-ink-3, and the "View original" link resolves to theme-doing (O-1 closed, direct conversion — no compat adapter, no cross-policy caller)', () => {
    expect(routeSrc).toContain('text-[9px] font-bold uppercase tracking-[0.08em] text-theme-ink-3')
    expect(routeSrc).toContain('text-[11px] text-theme-ink-3')
    expect(routeSrc).toContain('text-theme-doing')
    expect(routeSrc).not.toContain('text-brandindigo')
  })

  it('SongPassportPanel\'s fixed inset-0 z-50 scrim carries the canonical ground at 85%, and the file contains no bg-ink usage outside a comment', () => {
    const className = classNameAttrContaining(passportSrc, 'fixed inset-0 z-50')
    expect(className).not.toBeNull()
    expect(className).toContain('bg-theme-ground/85')
    expect(stripComments(passportSrc)).not.toMatch(/\bbg-ink\b/)
  })

  it('the inner modal\'s canonical d9 classes are untouched (border-d9hair bg-d9sf text-d9ink text-d9mu bg-d9ink text-d9bg) — it was already canonical before this plan', () => {
    expect(passportSrc).toContain('border-d9hair')
    expect(passportSrc).toContain('bg-d9sf')
    expect(passportSrc).toContain('text-d9ink')
    expect(passportSrc).toContain('text-d9mu')
    expect(passportSrc).toContain('bg-d9ink')
    expect(passportSrc).toContain('text-d9bg')
  })

  it('a legacy-usage enumerator over these two tracked files (comments stripped) reports zero surviving usages — O-1 closed before this plan executed, so nothing here is BLOCKED', () => {
    const routeResult = countLegacyUsages(routeSrc)
    const passportResult = countLegacyUsages(passportSrc)
    expect(routeResult.matches).toEqual([])
    expect(passportResult.matches).toEqual([])
  })

  it('non-vacuity partner, RUN: the same enumerator, handed a synthetic source string containing a known legacy class, reports it by name', () => {
    const synthetic = 'export const x = <div className="text-lavdim border-hair bg-card2">hi</div>'
    const result = countLegacyUsages(synthetic)
    expect(result.count).toBe(3)
    expect(result.matches.sort()).toEqual(['bg-card2', 'border-hair', 'text-lavdim'].sort())
  })

  it('the route file\'s JSX element-open count is unchanged from the plan\'s recorded base commit — only className strings were edited, no element added or removed', () => {
    const preEditSrc = execSync(`git show ${BASE_SHA}:"${ROUTE_REL}"`, { cwd: ROOT }).toString()
    expect(countJsxElementOpens(routeSrc)).toBe(countJsxElementOpens(preEditSrc))
  })

  it('the Plan 02 policy marker (.fnart-canon) is on exactly one element in the route file, and on no other', () => {
    const stripped = stripComments(routeSrc)
    const opens = stripped.match(/className="[^"]*\bfnart-canon\b[^"]*"/g) ?? []
    expect(opens.length).toBe(1)
  })
})

describe('Task 2 — CopyLyricMenu, MicroReactionBar, TakeMarkerExport', () => {
  const MICRO_REL = 'components/catalogue/MicroReactionBar.tsx'
  const TAKE_REL = 'components/catalogue/TakeMarkerExport.tsx'
  const microSrc = readFileSync(path.join(ROOT, MICRO_REL), 'utf8')
  const takeSrc = readFileSync(path.join(ROOT, TAKE_REL), 'utf8')

  it('TakeMarkerExport: zero legacy usages survive (purely mechanical, zero O-1-gated)', () => {
    expect(countLegacyUsages(takeSrc).matches).toEqual([])
  })

  it('MicroReactionBar: zero legacy usages survive — O-1 closed, so the pressed-state pair converts DIRECTLY to theme-people rather than staying brandindigo', () => {
    expect(countLegacyUsages(microSrc).matches).toEqual([])
    expect(microSrc).toContain('border-theme-people/70')
    expect(microSrc).toContain('bg-theme-people/15')
    expect(microSrc).not.toContain('brandindigo')
  })

  it('non-vacuity partner, RUN: the enumerator reports the true pre-edit legacy classes by name for both files, from the plan\'s recorded base commit', () => {
    const preEditMicro = execSync(`git show ${BASE_SHA}:"${MICRO_REL}"`, { cwd: ROOT }).toString()
    const preEditTake = execSync(`git show ${BASE_SHA}:"${TAKE_REL}"`, { cwd: ROOT }).toString()
    expect(countLegacyUsages(preEditMicro).count).toBeGreaterThan(0)
    expect(countLegacyUsages(preEditTake).count).toBeGreaterThan(0)
    expect(countLegacyUsages(preEditMicro).matches).toEqual(
      expect.arrayContaining(['border-brandindigo', 'bg-brandindigo', 'border-hairstrong', 'bg-card2', 'text-lav'])
    )
  })

  it('every element that had a legacy class now has exactly one canonical class in the same slot — no duplication, no drop (sampled: MicroReactionBar\'s chip ternary)', () => {
    expect(microSrc).toMatch(/border-theme-people\/70 bg-theme-people\/15 text-white/)
    expect(microSrc).toMatch(/border-theme-border-2 bg-theme-panel-2 text-theme-ink-2 hover:text-white/)
  })
})
