// ─── V2 canonical-paint predicate, scanner and census (42.4-02) ─────────
//
// WHAT THESE ARMS PROVE, in the order the ruling asks for it:
//
//   1. The paint vocabulary is TOTAL and does not drift from the real
//      Tailwind config — a second partial vocabulary is the defect V2
//      exists to correct, so the arms that matter most are the ones that
//      would catch V2 becoming one.
//   2. Comments cannot reach the scan, and coordinates survive.
//   3. Each dynamic class form is handled or is REPORTED as a blind spot
//      with coordinates — an honest measured limit, never a silent miss.
//   4. Each of V2's two conjuncts can FAIL, proved by a must-fail partner
//      per classification rather than asserted.
//   5. The exception mechanism is per-site and per-occurrence, so a
//      blanket `text-white` allowlist cannot be expressed.
//   6. The committed census is non-vacuous, internally coherent, and
//      agrees with a live recompute of a named population.
//   7. No population claims V2 closure. 42.4 converts nothing.

import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import {
  ACHROMATIC_FAMILIES,
  CANONICAL_ROLE_KEYS,
  CANONICAL_VARIABLE_ROOTS,
  CONFIG_GRADIENT_KEYS,
  EXCEPTION_CATEGORIES,
  PAINT_EXCEPTIONS,
  PAINT_PREFIX_GROUP,
  TAILWIND_PALETTE_FAMILIES,
  buildCanonicalPaintReport,
  canonicalPaintPassed,
  canonicalPaintVerdict,
  scanModulePaint,
  scanStylesheetPaint,
  stylesheetSlashSlashSites,
  validateExceptionRegister,
  type PaintException,
} from '../lib/tailwind-guard/canonical-paint'
import { blankCommentsPreservingPositions, findLegacyUsages } from '../lib/tailwind-guard/surface-closure'
import { buildLiteralCorpus, parseRouteFile } from '../lib/tailwind-guard/route-surface-ast'

const REPO_ROOT = process.cwd()

// ─── Throwaway fixtures ─────────────────────────────────────────────────
// Written to a temp directory, never to the repository. `scanModulePaint`
// and `scanStylesheetPaint` read a path and parse it; neither consults
// `git ls-files`, so a fixture outside the tree scans identically to one
// inside it.

let FIXTURE_DIR: string

beforeAll(() => {
  FIXTURE_DIR = mkdtempSync(path.join(tmpdir(), 'fnart-v2-'))
})

function fixture(name: string, source: string): string {
  const p = path.join(FIXTURE_DIR, name)
  writeFileSync(p, source)
  return p
}

function scanFixture(name: string, source: string) {
  return scanModulePaint(fixture(name, source), FIXTURE_DIR)
}

function tokensOf(name: string, source: string): string[] {
  return scanFixture(name, source).findings.map(f => f.token)
}

function reportFor(name: string, source: string, register?: readonly PaintException[]) {
  const file = fixture(name, source)
  return buildCanonicalPaintReport({
    surface: `fixture:${name}`,
    modules: [path.basename(file)],
    repoRoot: FIXTURE_DIR,
    register,
  })
}

// ════════════════════════════════════════════════════════════════════════
describe('V2 paint vocabulary — total, and pinned to the real config', () => {
  test('CANONICAL_ROLE_KEYS is exactly the theme-* key set declared in tailwind.config.ts', () => {
    const config = blankCommentsPreservingPositions(readFileSync(path.join(REPO_ROOT, 'tailwind.config.ts'), 'utf8'))
    // Keys are written as `'theme-foo': '…'` in the colors block.
    const declared = new Set<string>()
    for (const m of config.matchAll(/'(theme-[a-z0-9-]+)'\s*:/g)) declared.add(m[1])
    expect(declared.size).toBeGreaterThan(0)
    expect([...declared].sort()).toEqual([...CANONICAL_ROLE_KEYS].sort())
  })

  test('CANONICAL_VARIABLE_ROOTS covers every --*-rgb channel tailwind.config.ts reads', () => {
    const config = blankCommentsPreservingPositions(readFileSync(path.join(REPO_ROOT, 'tailwind.config.ts'), 'utf8'))
    const read = new Set<string>()
    for (const m of config.matchAll(/var\(--([a-z0-9-]+)-rgb\)/g)) read.add(m[1])
    expect(read.size).toBeGreaterThan(0)
    const missing = [...read].filter(r => !(CANONICAL_VARIABLE_ROOTS as readonly string[]).includes(r))
    expect(missing).toEqual([])
  })

  test('the palette covers all 22 default Tailwind families, including the four with zero live usages', () => {
    expect(TAILWIND_PALETTE_FAMILIES).toHaveLength(22)
    // These four are enumerated so a zero for them is a measured finding
    // rather than a population nobody looked at.
    for (const fam of ['stone', 'lime', 'teal', 'pink']) {
      expect(TAILWIND_PALETTE_FAMILIES as readonly string[]).toContain(fam)
    }
    expect(ACHROMATIC_FAMILIES).toEqual(['white', 'black'])
  })

  test('V2 prefixes are a strict superset of V1 prefixes, and the extra ones are named', () => {
    // V1's own group, read from surface-closure.ts's source so this arm
    // cannot go stale against a second hand-copied list.
    const v1Source = readFileSync(path.join(REPO_ROOT, 'lib/tailwind-guard/surface-closure.ts'), 'utf8')
    const v1Match = /const LEGACY_PREFIX_GROUP = '\(\?:([^']+)\)'/.exec(v1Source)
    expect(v1Match).not.toBeNull()
    const v1 = v1Match![1].split('|')
    const v2 = PAINT_PREFIX_GROUP.slice(3, -1).split('|')
    const v2Bare = new Set(v2.map(p => p.replace(/\(\?:[^)]*\)\?/, '')))
    for (const p of v1) expect([...v2Bare]).toContain(p)
    expect(v2.length).toBeGreaterThan(v1.length)
  })
})

// ════════════════════════════════════════════════════════════════════════
describe('comment safety and coordinate accuracy', () => {
  test('paint named only in comments produces ZERO findings — a comment is trivia, not a literal', () => {
    const scan = scanFixture(
      'comments.tsx',
      [
        '// bg-white text-indigo-400 border-hairstrong bg-[#1a1400]',
        '/* text-theme-ink-2 var(--ink-rgb) bg-grad',
        '   style={{ color: "#fff" }} */',
        'export const X = 1',
      ].join('\n')
    )
    expect(scan.findings).toEqual([])
  })

  test('a planted token is reported at its REAL source line, not a corpus line', () => {
    const source = ['// line 1', '// line 2', '', 'export const C = (', '  <div className="text-white/40" />', ')'].join('\n')
    const scan = scanFixture('coords.tsx', source)
    const hit = scan.findings.find(f => f.token === 'text-white/40')
    expect(hit).toBeDefined()
    expect(hit!.line).toBe(5)
    expect(source.split('\n')[hit!.line - 1]).toContain('text-white/40')
  })

  test('coordinates survive a multi-line block comment ABOVE the token', () => {
    const source = ['/*', ' * three', ' * comment', ' * lines', ' */', 'export const C = <p className="bg-emerald-500" />'].join('\n')
    const hit = scanFixture('coords2.tsx', source).findings.find(f => f.token === 'bg-emerald-500')
    expect(hit!.line).toBe(6)
  })

  test('the AST corpus sees a token that comment-BLANKING loses — the discriminator, run on a real file', () => {
    // `blankCommentsPreservingPositions` blanks from `//` to end of line.
    // In CSS and in regex literals `//` is not a comment, so on a long
    // single-line JSX row any paint written AFTER a regex literal such as
    // /^https?:\/\//i is blanked away with it. This is measured against
    // the real repository rather than a contrived fixture.
    const real = path.join(REPO_ROOT, 'components/ideas/IdeasInbox.tsx')
    const text = readFileSync(real, 'utf8')
    const blanked = blankCommentsPreservingPositions(text)
    const whiteRe = /(?<![\w:-])(?:[a-zA-Z0-9_-]+:)*(?:bg|text|border|ring|divide)-white(?:\/[0-9]+)?(?![\w])/g
    const blankedCount = (blanked.match(whiteRe) ?? []).length
    const corpusCount = (buildLiteralCorpus(parseRouteFile(real)).text.match(whiteRe) ?? []).length
    expect(corpusCount).toBeGreaterThan(blankedCount)
    // And the V1 vocabulary is NOT affected by that limit on this tree:
    // both methods agree, which is why V1's 1,192 stands unchanged.
    const v1Blanked = findLegacyUsages(blanked).length
    const v1Corpus = (
      buildLiteralCorpus(parseRouteFile(real)).text.match(
        /(?<![\w:-])(?:[a-zA-Z0-9_-]+:)*(?:bg|text|border|outline|accent|decoration|ring)-(?:brandfuchsia|brandindigo|hairstrong|lavdim|card2|money2|card|hair|lav|ink|money)(?:\/[0-9]+)?(?![\w])/g
      ) ?? []
    ).length
    expect(v1Corpus).toBe(v1Blanked)
  })

  test('`//` occurrences in every scanned stylesheet are enumerated, so the CSS limit is checked and not hoped about', () => {
    const sites = stylesheetSlashSlashSites(path.join(REPO_ROOT, 'app/globals.css'), REPO_ROOT)
    // Reported, whatever the count. If any line both contains `//` and a
    // colour declaration AFTER it, that line is in this list by name.
    expect(Array.isArray(sites)).toBe(true)
    for (const s of sites) expect(s).toMatch(/^app\/globals\.css:\d+$/)
  })
})

// ════════════════════════════════════════════════════════════════════════
describe('dynamic class expressions — each form handled, or reported with coordinates', () => {
  test('template literal with static fragments: every fragment is scanned', () => {
    const tokens = tokensOf('tmpl.tsx', 'export const C = (p: {x: boolean}) => <div className={`bg-white/5 ${p.x ? "a" : "b"} text-rose-400`} />')
    expect(tokens).toEqual(expect.arrayContaining(['bg-white/5', 'text-rose-400']))
  })

  test('conditional expression: BOTH branches are scanned', () => {
    const tokens = tokensOf('cond.tsx', 'export const C = (p: {on: boolean}) => <div className={p.on ? "bg-emerald-500" : "bg-zinc-800"} />')
    expect(tokens).toEqual(expect.arrayContaining(['bg-emerald-500', 'bg-zinc-800']))
  })

  test('clsx/cn-style call: every string argument is scanned', () => {
    const tokens = tokensOf(
      'cn.tsx',
      ['declare function cn(...a: unknown[]): string', 'export const C = (p: {on: boolean}) => <div className={cn("text-white", p.on && "border-amber-500", { "bg-black/40": p.on })} />'].join('\n')
    )
    expect(tokens).toEqual(expect.arrayContaining(['text-white', 'border-amber-500', 'bg-black/40']))
  })

  test('class strings held in a local constant map are scanned where they are written', () => {
    const tokens = tokensOf(
      'map.tsx',
      ['const TONE = { ok: "text-emerald-400", bad: "text-rose-500" } as const', 'export const C = (p: {t: keyof typeof TONE}) => <span className={TONE[p.t]} />'].join('\n')
    )
    expect(tokens).toEqual(expect.arrayContaining(['text-emerald-400', 'text-rose-500']))
  })

  test('a token ASSEMBLED from a variable is NOT found, and IS reported as a blind spot with a coordinate', () => {
    const scan = scanFixture('frag.tsx', ['export const C = (p: {fam: string}) => (', '  <div className={`bg-${p.fam}-500`} />', ')'].join('\n'))
    expect(scan.findings.map(f => f.token)).not.toContain('bg-indigo-500')
    const spot = scan.blindSpots.find(b => b.kind === 'dynamic-paint-fragment')
    expect(spot).toBeDefined()
    expect(spot!.line).toBe(2)
  })

  test('a className bound to an opaque identifier is reported as a blind spot, not silently skipped', () => {
    const scan = scanFixture('opaque.tsx', ['export const C = (p: {cls: string}) => (', '  <div className={p.cls} />', ')'].join('\n'))
    const spot = scan.blindSpots.find(b => b.kind === 'opaque-classname-binding')
    expect(spot).toBeDefined()
    expect(spot!.line).toBe(2)
    expect(spot!.detail).toContain('p.cls')
  })
})

// ════════════════════════════════════════════════════════════════════════
describe('what the scanner covers — every source the ruling names', () => {
  test('gradient stops, rings, outlines, fills, strokes, placeholders, divides and border sides', () => {
    const tokens = tokensOf(
      'wide.tsx',
      [
        'export const C = () => (',
        '  <div className="from-indigo-500 via-purple-400 to-fuchsia-500 ring-sky-400 ring-offset-black outline-red-500 fill-emerald-400 stroke-white/10 placeholder-neutral-500 divide-white/5 border-t-amber-500 caret-rose-400 shadow-black/40 decoration-blue-400 accent-violet-500" />',
        ')',
      ].join('\n')
    )
    for (const expected of [
      'from-indigo-500',
      'via-purple-400',
      'to-fuchsia-500',
      'ring-sky-400',
      'ring-offset-black',
      'outline-red-500',
      'fill-emerald-400',
      'stroke-white/10',
      'placeholder-neutral-500',
      'divide-white/5',
      'border-t-amber-500',
      'caret-rose-400',
      'shadow-black/40',
      'decoration-blue-400',
      'accent-violet-500',
    ]) {
      expect(tokens).toContain(expected)
    }
  })

  test('arbitrary hex, rgb, hsl and var() colour utilities', () => {
    const scan = scanFixture(
      'arb.tsx',
      'export const C = () => <div className="bg-[#1a1400] text-[rgb(2_6_23)] border-[hsl(200_50%_40%)] ring-[oklch(0.7_0.1_200)] shadow-[var(--ink-rgb)]" />'
    )
    const byToken = new Map(scan.findings.map(f => [f.token, f.classification]))
    expect(byToken.get('bg-[#1a1400]')).toBe('arbitrary-colour')
    expect(byToken.get('text-[rgb(2_6_23)]')).toBe('arbitrary-colour')
    expect(byToken.get('border-[hsl(200_50%_40%)]')).toBe('arbitrary-colour')
    expect(byToken.get('ring-[oklch(0.7_0.1_200)]')).toBe('arbitrary-colour')
    expect(byToken.get('shadow-[var(--ink-rgb)]')).toBe('canonical-variable')
  })

  test('arbitrary values that are NOT colour are not counted as paint', () => {
    const tokens = tokensOf('notpaint.tsx', 'export const C = () => <div className="w-[32px] bg-[url(/a.png)] shadow-[0_1px_2px] text-[13px] border-[2px]" />')
    expect(tokens).toEqual([])
  })

  test('inline style colour, background, border, fill, stroke and shadow values', () => {
    const scan = scanFixture(
      'inline.tsx',
      [
        'export const C = (p: {c: string}) => (',
        '  <div style={{ color: "#fff", backgroundColor: "var(--panel-rgb)", borderColor: p.c, fill: "currentColor", background: "none" }} />',
        ')',
      ].join('\n')
    )
    const inline = scan.findings.filter(f => f.source === 'inline-style')
    const byProp = new Map(inline.map(f => [f.token.split(':')[0], f.classification]))
    expect(byProp.get('color')).toBe('arbitrary-colour')
    expect(byProp.get('backgroundColor')).toBe('canonical-variable')
    expect(byProp.get('fill')).toBe('keyword')
    expect(byProp.get('background')).toBe('keyword')
    // A computed value is still reported — unresolved, never dropped.
    expect(byProp.get('borderColor')).toBe('arbitrary-colour')
  })

  test('stylesheet colour declarations AND custom-property declarations, with real line numbers', () => {
    const css = [
      '/* bg-white should not be seen: this is a comment */',
      ':root {',
      '  --bg: #000000;',
      '  --ink-rgb: 236 230 218;',
      '  --grad: linear-gradient(105deg, #818cf8 0%, #d946ef 100%);',
      '}',
      'body { background-color: var(--bg); color: #eee; outline: none; }',
    ].join('\n')
    const p = fixture('sheet.css', css)
    const findings = scanStylesheetPaint(p, FIXTURE_DIR)
    const byToken = new Map(findings.map(f => [f.token, f]))
    expect(byToken.get('--bg: #000000')!.classification).toBe('arbitrary-colour')
    expect(byToken.get('--bg: #000000')!.line).toBe(3)
    expect(byToken.get('--ink-rgb: 236 230 218')!.classification).toBe('canonical-variable')
    expect(byToken.get('background-color: var(--bg)')!.classification).toBe('unknown-variable')
    expect(byToken.get('color: #eee')!.classification).toBe('arbitrary-colour')
    expect(byToken.get('outline: none')!.classification).toBe('keyword')
    // `background-color` must be seen at all — the longest-first property
    // sort exists because `background|background-color` alternation
    // matched `background` and then failed on the hyphen.
    expect([...byToken.keys()].some(k => k.startsWith('background-color'))).toBe(true)
    expect(findings.every(f => !f.token.includes('bg-white'))).toBe(true)
  })

  test('config gradients are classified as their own population, not as canonical paint', () => {
    const scan = scanFixture('grad.tsx', 'export const C = () => <div className="bg-grad text-white"><span className="bg-grad-money" /><span className="bg-nav-rail" /></div>')
    const grads = scan.findings.filter(f => f.classification === 'config-gradient').map(f => f.token)
    expect(grads.sort()).toEqual(['bg-grad', 'bg-grad-money', 'bg-nav-rail'])
    expect(CONFIG_GRADIENT_KEYS).toHaveLength(3)
  })
})

// ════════════════════════════════════════════════════════════════════════
describe('the V2 predicate — two conjuncts, each with a must-fail partner', () => {
  const CLEAN = [
    'export const C = () => (',
    '  <div className="bg-theme-panel text-theme-ink border-theme-border">',
    '    <span className="text-theme-ink-2 bg-theme-success-bg text-transparent" />',
    '  </div>',
    ')',
  ].join('\n')

  test('a surface painted only in canonical roles and keywords PASSES, and the verdict names why', () => {
    const report = reportFor('clean.tsx', CLEAN)
    expect(report.vacuityViolations).toEqual([])
    expect(report.legacyFindings).toEqual([])
    expect(report.unclassifiedFindings).toEqual([])
    expect(canonicalPaintPassed(report)).toBe(true)
    expect(canonicalPaintVerdict(report)).toMatch(/^V2 PASSES/)
    // Non-vacuity: the pass is over a population that actually had paint.
    expect(report.counts['canonical-role']).toBeGreaterThan(0)
  })

  test('MUST FAIL — conjunct 1: one legacy key makes the verdict name the legacy intersection', () => {
    const report = reportFor('legacy.tsx', CLEAN.replace('bg-theme-panel', 'bg-card'))
    expect(canonicalPaintPassed(report)).toBe(false)
    expect(canonicalPaintVerdict(report)).toContain('V2 FAILS conjunct 1')
    expect(report.legacyFindings.map(f => f.token)).toEqual(['bg-card'])
    expect(report.legacyFindings[0].line).toBe(2)
  })

  test.each([
    ['raw-family', 'text-white/60', /conjunct 2/],
    ['arbitrary-colour', 'bg-[#1a1400]', /conjunct 2/],
    ['unknown-variable', 'bg-[var(--lav-dim)]', /conjunct 2/],
    ['config-gradient', 'bg-grad', /conjunct 2/],
  ])('MUST FAIL — conjunct 2: a %s usage (%s) blocks closure and is named', (_kind, token, pattern) => {
    const report = reportFor(`unclass-${token.replace(/\W+/g, '_')}.tsx`, CLEAN.replace('text-theme-ink-2', token))
    expect(canonicalPaintPassed(report)).toBe(false)
    expect(canonicalPaintVerdict(report)).toMatch(pattern)
    expect(report.unclassifiedFindings.map(f => f.token)).toContain(token)
  })

  test('MUST REFUSE — an empty population does not pass; it is refused by name', () => {
    const report = buildCanonicalPaintReport({ surface: 'empty', modules: [], repoRoot: FIXTURE_DIR })
    expect(canonicalPaintPassed(report)).toBe(false)
    expect(report.vacuityViolations[0]).toContain('EMPTY POPULATION')
    expect(canonicalPaintVerdict(report)).toMatch(/^REFUSED \(vacuous\)/)
  })

  test('MUST REFUSE — a .tsx module with an empty literal corpus is a broken scan, not a clean one', () => {
    const report = reportFor('nolits.tsx', 'export const n = 1 + 2\n')
    expect(report.vacuityViolations[0]).toContain('EMPTY CORPUS')
    expect(canonicalPaintPassed(report)).toBe(false)
  })

  test('V2 demands zero UNCLASSIFIED paint, not zero literal colour — the whole design, asserted', () => {
    // Literal colour present, declared as an exception: still PASSES.
    const register: PaintException[] = [
      {
        file: 'excepted.tsx',
        scope: 'site',
        token: 'text-white',
        occurrence: 1,
        coordinate: 'excepted.tsx:2',
        category: 'fixed-inverse-white-on-brand-gradient',
        reason: 'fixture',
        owningSurface: 'fixture',
        proof: 'fixture proof',
        expires: null,
      },
    ]
    const report = reportFor('excepted.tsx', 'export const C = () => (\n  <div className="bg-theme-panel text-white" />\n)', register)
    expect(report.counts['raw-family']).toBe(1)
    expect(report.exceptedFindings).toHaveLength(1)
    expect(report.unclassifiedFindings).toEqual([])
    expect(canonicalPaintPassed(report)).toBe(true)
  })
})

// ════════════════════════════════════════════════════════════════════════
describe('the exception mechanism — per site, per occurrence, never a blanket allowlist', () => {
  const base = (file: string): PaintException => ({
    file,
    scope: 'site',
    token: 'text-white',
    occurrence: 1,
    coordinate: `${file}:2`,
    category: 'black-media-scrim',
    reason: 'fixture reason',
    owningSurface: 'fixture surface',
    proof: 'fixture proof',
    expires: null,
  })

  test('the live register validates clean today, and has a non-empty population', () => {
    expect(validateExceptionRegister()).toEqual([])
    expect(PAINT_EXCEPTIONS.length).toBeGreaterThan(0)
  })

  test('the live register is exactly the fixed-light print island, with its guard named as proof', () => {
    expect(PAINT_EXCEPTIONS).toHaveLength(1)
    const only = PAINT_EXCEPTIONS[0]
    expect(only.category).toBe('fixed-light-print-document')
    expect(only.file).toBe('app/(artist)/vault/[projectId]/metadata/onesheet/page.tsx')
    expect(only.proof).toContain('checkFixedLightPrintIsland')
    expect(only.expires).toBeNull()
    expect(only.permittedTokens).toEqual(expect.arrayContaining(['bg-white', 'text-white', 'text-neutral-500']))
  })

  test('MUST FAIL — an empty register is refused: a mechanism with no population proves nothing', () => {
    expect(validateExceptionRegister([])).toEqual([expect.stringContaining('EMPTY REGISTER')])
  })

  test.each([
    ['UNKNOWN CATEGORY', { category: 'convenient' as never }],
    ['NO PROOF', { proof: '  ' }],
    ['NO REASON', { reason: '' }],
    ['NO OWNING SURFACE', { owningSurface: '' }],
    ['NO COORDINATE', { coordinate: '' }],
    ['SITE EXCEPTION WITHOUT A SITE', { token: null }],
  ])('MUST FAIL — the register rejects %s', (expected, patch) => {
    const violations = validateExceptionRegister([{ ...base('x.tsx'), ...patch } as PaintException])
    expect(violations.join(' | ')).toContain(expected)
  })

  test('MUST FAIL — a module-scope exception with no enumerated palette is refused', () => {
    const violations = validateExceptionRegister([
      { ...base('x.tsx'), scope: 'module', token: null, occurrence: null, permittedTokens: [] },
    ])
    expect(violations.join(' | ')).toContain('MODULE EXCEPTION WITHOUT A PALETTE')
  })

  test('MUST FAIL — an expiry in the past is refused, so a temporary exception cannot go permanent quietly', () => {
    const violations = validateExceptionRegister([{ ...base('x.tsx'), expires: '2020-01-01' }], new Date('2026-12-28'))
    expect(violations.join(' | ')).toContain('EXPIRED EXCEPTION')
  })

  test('A BLANKET text-white ALLOWLIST IS NOT EXPRESSIBLE — occurrence 1 is excepted, occurrence 2 is still a violation', () => {
    const source = ['export const C = () => (', '  <div className="bg-theme-panel text-white">', '    <span className="text-white" />', '  </div>', ')'].join('\n')
    const report = reportFor('twice.tsx', source, [base('twice.tsx')])
    expect(report.counts['raw-family']).toBe(2)
    expect(report.exceptedFindings).toHaveLength(1)
    expect(report.unclassifiedFindings).toHaveLength(1)
    expect(report.unclassifiedFindings[0].line).toBe(3)
    expect(canonicalPaintPassed(report)).toBe(false)
  })

  test('a module-scope exception permits ONLY its enumerated palette; anything else stays unclassified', () => {
    const register: PaintException[] = [
      {
        ...base('island.tsx'),
        scope: 'module',
        token: null,
        occurrence: null,
        category: 'fixed-light-print-document',
        permittedTokens: ['bg-white', 'text-neutral-900'],
      },
    ]
    const report = reportFor('island.tsx', 'export const C = () => (\n  <div className="bg-white text-neutral-900 text-indigo-400" />\n)', register)
    expect(report.exceptedFindings.map(e => e.finding.token).sort()).toEqual(['bg-white', 'text-neutral-900'])
    expect(report.unclassifiedFindings.map(f => f.token)).toEqual(['text-indigo-400'])
  })

  test('the five exception categories are exactly the ones the ruling names', () => {
    expect([...EXCEPTION_CATEGORIES].sort()).toEqual(
      [
        'black-media-scrim',
        'content-independent-media-control',
        'fixed-inverse-white-on-brand-gradient',
        'fixed-light-print-document',
        'mandated-brand-colour',
      ].sort()
    )
  })
})

// ════════════════════════════════════════════════════════════════════════
describe('the committed census — non-vacuous, coherent, and not stale', () => {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const artifact = require('../.planning/baselines/artist-canonical-paint-census.json') as {
    predicate: string
    populations: {
      name: string
      moduleCount: number
      stylesheetCount: number
      literalCount: number
      verdict: string
      unclassifiedCount: number
      legacyCount: number
      totalPaintFindings: number
      counts: Record<string, number>
      rawFamilyBreakdown: Record<string, number>
      rawFamilyFileBreakdown: Record<string, number>
      modules: string[]
    }[]
    findings: Record<string, { l: number; t: string; s: string; c: string }[]>
    blindSpots: Record<string, { l: number; kind: string }[]>
  }

  test('it declares predicate V2 and carries every population the programme needs', () => {
    expect(artifact.predicate).toBe('V2')
    const names = artifact.populations.map(p => p.name)
    for (const expected of [
      'artist-union',
      'artist-union-content-fenced',
      'batch-42.5',
      'batch-42.6',
      'batch-42.7',
      'batch-42.8',
      'batch-42.9',
      'batch-42.10',
      'batch-42.11',
      'closed-v1-42.2',
      'closed-v1-42.3',
      'design-system-declaration',
    ]) {
      expect(names).toContain(expected)
    }
  })

  test('EVERY population is non-empty — no figure in this artifact rests on a scan of nothing', () => {
    for (const p of artifact.populations) {
      expect(p.moduleCount + p.stylesheetCount).toBeGreaterThan(0)
      expect(p.totalPaintFindings).toBeGreaterThan(0)
      expect(p.modules.length).toBe(p.moduleCount + p.stylesheetCount)
    }
  })

  test('every finding carries a file, a line and a matched token — a census, not a count', () => {
    const files = Object.keys(artifact.findings)
    expect(files.length).toBeGreaterThan(100)
    let rows = 0
    for (const [file, list] of Object.entries(artifact.findings)) {
      expect(file).not.toBe('')
      for (const row of list) {
        expect(row.l).toBeGreaterThan(0)
        expect(typeof row.t).toBe('string')
        expect(row.t.length).toBeGreaterThan(0)
        expect(['class', 'inline-style', 'stylesheet']).toContain(row.s)
        rows += 1
      }
    }
    expect(rows).toBeGreaterThan(5000)
  })

  test('each population\'s classification counts sum to its total findings', () => {
    for (const p of artifact.populations) {
      const sum = Object.values(p.counts).reduce((a, b) => a + b, 0)
      expect(sum).toBe(p.totalPaintFindings)
    }
  })

  test('NO population claims V2 closure — 42.4 converts nothing and closes nothing', () => {
    for (const p of artifact.populations) {
      expect(p.verdict).not.toMatch(/^V2 PASSES/)
      expect(p.unclassifiedCount + p.legacyCount).toBeGreaterThan(0)
    }
  })

  test('the SURVEY figures are replaced, not repeated: white and indigo-family are reported with file counts', () => {
    const union = artifact.populations.find(p => p.name === 'artist-union')!
    expect(union.rawFamilyBreakdown.white).toBeGreaterThan(0)
    expect(union.rawFamilyFileBreakdown.white).toBeGreaterThan(0)
    // Every enumerated family has a count key, including the zeros.
    for (const fam of [...TAILWIND_PALETTE_FAMILIES, 'white', 'black']) {
      expect(union.rawFamilyBreakdown).toHaveProperty(fam)
      expect(union.rawFamilyFileBreakdown).toHaveProperty(fam)
    }
    for (const fam of ['stone', 'lime', 'teal', 'pink']) {
      expect(union.rawFamilyBreakdown[fam]).toBe(0)
    }
  })

  test('STALENESS GUARD — a named population recomputes live and agrees with the artifact', () => {
    const recorded = artifact.populations.find(p => p.name === 'batch-42.7')!
    const modules = recorded.modules
    expect(modules.length).toBeGreaterThan(0)
    const live = buildCanonicalPaintReport({ surface: 'batch-42.7', modules, repoRoot: REPO_ROOT })
    expect(live.findings.length).toBe(recorded.totalPaintFindings)
    expect(live.legacyFindings.length).toBe(recorded.legacyCount)
    expect(live.unclassifiedFindings.length).toBe(recorded.unclassifiedCount)
    expect(live.literalCount).toBe(recorded.literalCount)
    expect(canonicalPaintVerdict(live)).toBe(recorded.verdict)
  })

  test('the fixed-light print island\'s paint is fully excepted by the live register', () => {
    const island = 'app/(artist)/vault/[projectId]/metadata/onesheet/page.tsx'
    const report = buildCanonicalPaintReport({ surface: 'island', modules: [island], repoRoot: REPO_ROOT })
    expect(report.counts['raw-family']).toBeGreaterThan(0)
    expect(report.exceptedFindings.length).toBe(report.counts['raw-family'])
    expect(new Set(report.exceptedFindings.map(e => e.category))).toEqual(new Set(['fixed-light-print-document']))
    expect(report.unclassifiedFindings).toEqual([])
    expect(report.legacyFindings).toEqual([])
    expect(canonicalPaintPassed(report)).toBe(true)
  })

  test('blind spots are recorded with coordinates, so the scanner\'s limits are a measured population', () => {
    const entries = Object.entries(artifact.blindSpots)
    expect(entries.length).toBeGreaterThan(0)
    for (const [file, list] of entries) {
      expect(file).not.toBe('')
      for (const b of list) {
        expect(b.l).toBeGreaterThan(0)
        expect(['dynamic-paint-fragment', 'opaque-classname-binding']).toContain(b.kind)
      }
    }
  })
})

// ════════════════════════════════════════════════════════════════════════
describe('structural constraints this repository enforces', () => {
  const source = readFileSync(path.join(REPO_ROOT, 'lib/tailwind-guard/canonical-paint.ts'), 'utf8')

  test('canonical-paint.ts does not import computed-style or d9-colour-resolve — jsdom cannot load under Jest here', () => {
    const code = blankCommentsPreservingPositions(source)
    expect(code).not.toMatch(/from\s+'\.\/computed-style'/)
    expect(code).not.toMatch(/from\s+'\.\/d9-colour-resolve'/)
    expect(code).not.toMatch(/require\(['"]\.\/computed-style/)
  })

  test('it holds NO second copy of the comment handler — it imports the one exported function', () => {
    const code = blankCommentsPreservingPositions(source)
    expect(code).toContain("blankCommentsPreservingPositions } from './surface-closure'")
    expect(code).not.toMatch(/export function blankCommentsPreservingPositions/)
    expect(code).not.toMatch(/function blankComments/)
    // And it never reaches for the line-shifting variant.
    expect(code).not.toMatch(/stripComments/)
  })

  test('surface-closure.ts still contains zero occurrences of Topbar — the 42.11 scope fence', () => {
    const closureSource = readFileSync(path.join(REPO_ROOT, 'lib/tailwind-guard/surface-closure.ts'), 'utf8')
    expect(closureSource).not.toContain('Topbar')
  })
})
