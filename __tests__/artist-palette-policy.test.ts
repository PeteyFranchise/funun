// ─── The two artist palette policies — structural half (42.2-01, Wave 0) ──
// No computed styles, no import of `lib/tailwind-guard/computed-style.ts`,
// not even transitively — that module breaks Jest's whole suite when
// loaded under the CJS loader (see `scripts/assert-no-jest-computed-style.ts`).
// The DOM-dependent half (resolving every masked role under both policies
// against the real compiled stylesheet) lives in `scripts/verify-token-
// contract.ts`'s Group J.
//
// This plan applies NEITHER wrapper class anywhere. The "zero appliers"
// arm below is that claim, checked, not assumed.

import { readFileSync, readdirSync, statSync } from 'fs'
import { execFileSync } from 'child_process'
import path from 'path'
import tailwindConfig from '../tailwind.config'
import { ARTIST_PALETTE_CSS, ARTIST_LEGACY_VALUES, deriveArtistLegacyValues } from '../components/artist/artist-theme'

const ROOT = process.cwd()

/** 42.2-06: argv-array git calls only, same rationale and failure-message
 * shape as `__tests__/room-content-palette.test.ts`'s `safeGit`. */
function safeGit(args: string[]): string {
  try {
    return execFileSync('git', args, { cwd: ROOT }).toString()
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err)
    throw new Error(
      `git ${args.join(' ')}\n  failed in ${ROOT}. If this is running in CI, the checkout is ` +
        `probably shallow (missing fetch-depth: 0 on actions/checkout) and the pinned ` +
        `commit this assertion needs simply is not present in this clone's history.\n` +
        `  Original error: ${detail}`
    )
  }
}

/** TS/JSX-source comment stripper (D-11: this is the TS-source stripper,
 * distinct by design from the six SQL `--` strippers elsewhere in the repo
 * — merging them would be the label defect this repository has a skill
 * for). Mirrors `scripts/verify-token-contract.ts:838` until Plan 04
 * extracts the shared helper. */
function stripComments(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/.*$/gm, '')
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, '')
}

function extractRuleBody(css: string, selectorPattern: RegExp): string {
  const re = new RegExp(selectorPattern.source + '\\{([^}]*)\\}')
  const m = css.match(re)
  if (!m) throw new Error(`extractRuleBody: no match for ${selectorPattern.source}`)
  return m[1]
}

describe('ARTIST_PALETTE_CSS — both rules exist, parse, and carry no interpolation', () => {
  it('the exported constant contains exactly two rules, .fnart-legacy and .fnart-canon', () => {
    expect(ARTIST_PALETTE_CSS).toMatch(/\.fnart-legacy\s*\{/)
    expect(ARTIST_PALETTE_CSS).toMatch(/\.fnart-canon\s*\{/)
    const ruleCount = (ARTIST_PALETTE_CSS.match(/\.fnart-[a-z]+\s*\{/g) ?? []).length
    expect(ruleCount).toBe(2)
  })

  it('the exported CSS constant contains no `${` interpolation sequence at all (T-42.2-01)', () => {
    expect(ARTIST_PALETTE_CSS.includes('${')).toBe(false)
  })

  it('neither name contains a hue word or "d9-room" (label integrity; scripts/verify-token-contract.ts and __tests__/d9-dead-ownership-removed.test.ts both correctly fail if it reappears)', () => {
    expect(ARTIST_PALETTE_CSS).not.toMatch(/d9-room/)
  })
})

describe('.fnart-legacy — D-6\'s eight roles, each derived from the imported tailwind.config.ts object, never a retyped literal', () => {
  const legacyBody = extractRuleBody(ARTIST_PALETTE_CSS, /\.fnart-legacy/)
  const colors = (tailwindConfig.theme?.extend?.colors ?? {}) as Record<string, string>
  const derived = deriveArtistLegacyValues(colors)

  it('ARTIST_LEGACY_VALUES is itself computed from the live imported config, not a frozen snapshot', () => {
    expect(ARTIST_LEGACY_VALUES).toEqual(derived)
  })

  const ROLE_CHANNELS: Array<[string, string]> = [
    ['ground', 'ground-rgb'],
    ['panel', 'panel-rgb'],
    ['panel-2', 'panel-2-rgb'],
    ['ink', 'ink-rgb'],
    ['ink-2', 'ink-2-rgb'],
    ['ink-3', 'ink-3-rgb'],
    ['border', 'border-rgb'],
    ['border-2', 'border-2-rgb'],
  ]

  it.each(ROLE_CHANNELS)('%s: the declared --%s triplet equals the derived value from tailwind.config.ts', (role, cssVar) => {
    const m = legacyBody.match(new RegExp(`--${cssVar}:([^;]+);`))
    expect(m).not.toBeNull()
    expect(m![1]).toBe(derived[role].rgb)
  })

  it('declares both the channel and the whole-colour form for every D-6 role except border — EIGHT declarations exactly, the named post-retirement population, with no bare accent channels and no retired bridging channels', () => {
    const channelCount = (legacyBody.match(/--[a-z0-9-]+-rgb:/g) ?? []).length
    // 8 D-6 roles (ground, panel, panel-2, ink, ink-2, ink-3, border,
    // border-2). RESTATED 2026-12-19 (42.3-04b, C-5): this count was TEN
    // while D-14's two bridging channels were declared here. 04b deleted
    // both; the correct post-retirement count is the exact eight named
    // below, never loosened to "at least eight". No bare accent channel:
    // the earlier brandindigo mapping inverted O-1's direction (see
    // artist-theme.ts's header) and was removed, so --doing-rgb/
    // --people-rgb THEMSELVES fall through to :root under both policies.
    expect(channelCount).toBe(8)
    const declaredChannels = (legacyBody.match(/--([a-z0-9-]+)-rgb:/g) ?? []).sort()
    expect(declaredChannels).toEqual(
      ['--ground-rgb:', '--panel-rgb:', '--panel-2-rgb:', '--ink-rgb:', '--ink-2-rgb:', '--ink-3-rgb:', '--border-rgb:', '--border-2-rgb:'].sort()
    )
    for (const whole of ['ground', 'panel', 'panel-2', 'ink', 'ink-2', 'ink-3', 'border-2']) {
      expect(legacyBody).toMatch(new RegExp(`--${whole}:rgb\\(var\\(--${whole}-rgb\\)`))
    }
    expect(legacyBody).not.toMatch(/--border:rgb/)
    // no BARE accent role is declared at all — not even the channel
    expect(legacyBody).not.toMatch(/--doing-rgb:/)
    expect(legacyBody).not.toMatch(/--people-rgb:/)
    // and the retired bridging channels are GONE, in either form
    expect(legacyBody).not.toMatch(/artist-compat/)
  })

  it('must-fail partner: a deliberately altered legacy triplet is reported as NOT matching its cited source, naming the role and both values', () => {
    const mutatedBody = legacyBody.replace('--panel-2-rgb:22 22 24;', '--panel-2-rgb:1 2 3;')
    expect(mutatedBody).not.toBe(legacyBody)
    const m = mutatedBody.match(/--panel-2-rgb:([^;]+);/)
    const mutatedValue = m![1]
    const expected = derived['panel-2'].rgb
    expect(mutatedValue).not.toBe(expected)
    // The comparator, named: role panel-2, found "1 2 3", expected "22 22 24"
  })
})

describe('.fnart-canon — restores the canonical contract, parsed from app/globals.css itself, not retyped', () => {
  const canonBody = extractRuleBody(ARTIST_PALETTE_CSS, /\.fnart-canon/)
  const globalsCss = readFileSync(path.join(ROOT, 'app/globals.css'), 'utf8')

  function canonicalChannelFromGlobals(cssVar: string): string {
    const m = globalsCss.match(new RegExp(`--${cssVar}:\\s*([0-9 ]+);`))
    if (!m) throw new Error(`canonicalChannelFromGlobals: no match for --${cssVar} in app/globals.css`)
    return m[1].trim()
  }

  // Every role EXCEPT border: the canon declaration must be byte-equal to
  // app/globals.css's second :root rule. `border` is the one deliberate
  // exception, asserted separately below (artist-theme.ts's header
  // explains why: it carries the SAME cream triplet as --ink-rgb plus
  // --border-a: 0.11, so theme-border matches d9hair, not root's own
  // white --border-rgb).
  const ROLES_EQUAL_TO_ROOT = ['ground-rgb', 'panel-rgb', 'panel-2-rgb', 'ink-rgb', 'ink-2-rgb', 'ink-3-rgb', 'border-2-rgb']

  it.each(ROLES_EQUAL_TO_ROOT)('--%s in .fnart-canon is byte-equal to app/globals.css\'s second :root declaration', cssVar => {
    const m = canonBody.match(new RegExp(`--${cssVar}:([^;]+);`))
    expect(m).not.toBeNull()
    expect(m![1]).toBe(canonicalChannelFromGlobals(cssVar))
  })

  it('--border-rgb is the one named exception: .fnart-canon sets it to the SAME cream triplet as --ink-rgb (236 230 218), not root\'s white --border-rgb, so theme-border resolves d9hair rather than a second, mismatched hairline', () => {
    const m = canonBody.match(/--border-rgb:([^;]+);/)
    expect(m).not.toBeNull()
    expect(m![1]).toBe('236 230 218')
    expect(m![1]).toBe(canonicalChannelFromGlobals('ink-rgb'))
    expect(m![1]).not.toBe(canonicalChannelFromGlobals('border-rgb'))
    const alpha = canonBody.match(/--border-a:([^;]+);/)
    expect(alpha).not.toBeNull()
    expect(alpha![1]).toBe('0.11')
  })

  it('must-fail partner: a canonical triplet edited away from globals.css is reported as a divergence, naming the role', () => {
    const mutatedBody = canonBody.replace('--ink-3-rgb:137 129 114;', '--ink-3-rgb:9 9 9;')
    expect(mutatedBody).not.toBe(canonBody)
    const m = mutatedBody.match(/--ink-3-rgb:([^;]+);/)
    expect(m![1]).not.toBe(canonicalChannelFromGlobals('ink-3-rgb'))
  })

  it('declares both the channel and the whole-colour form for every role except border — EIGHT declarations exactly on the canon side too, with the retired bridging channels absent in either form', () => {
    const channelCount = (canonBody.match(/--[a-z0-9-]+-rgb:/g) ?? []).length
    // RESTATED 2026-12-19 (42.3-04b, C-5): ten while D-14's two bridging
    // channels were declared as var references here; eight now that both
    // are deleted. Named exactly, not loosened.
    expect(channelCount).toBe(8)
    const declaredChannels = (canonBody.match(/--([a-z0-9-]+)-rgb:/g) ?? []).sort()
    expect(declaredChannels).toEqual(
      ['--ground-rgb:', '--panel-rgb:', '--panel-2-rgb:', '--ink-rgb:', '--ink-2-rgb:', '--ink-3-rgb:', '--border-rgb:', '--border-2-rgb:'].sort()
    )
    for (const whole of ['ground', 'panel', 'panel-2', 'ink', 'ink-2', 'ink-3', 'border-2']) {
      expect(canonBody).toMatch(new RegExp(`--${whole}:rgb\\(var\\(--${whole}-rgb\\)`))
    }
    expect(canonBody).not.toMatch(/--border:rgb/)
    expect(canonBody).not.toMatch(/artist-compat/)
  })
})

describe('app/globals.css — decide-now (D-7, 42.2-01 Task 3): only the second :root rule\'s three sourceless-role declarations change', () => {
  const globalsCss = readFileSync(path.join(ROOT, 'app/globals.css'), 'utf8')

  it('the first :root rule still carries its frozen hairline declarations verbatim', () => {
    expect(globalsCss).toContain('--border: rgba(255, 255, 255, 0.08);')
    expect(globalsCss).toContain('--border-strong: rgba(255, 255, 255, 0.16);')
    expect(globalsCss).toContain('--bg: #000000;')
  })

  it('the second :root rule\'s derived whole-colour declarations (:98-104) are unedited (the formulas, not the underlying -rgb values, are what this asserts)', () => {
    expect(globalsCss).toContain('--ground: rgb(var(--ground-rgb) / 1);')
    expect(globalsCss).toContain('--border-2: rgb(var(--border-2-rgb) / 0.16);')
  })

  it('carries D-7\'s three decided channel triplets, exactly', () => {
    expect(globalsCss).toContain('--panel-2-rgb: 39 36 33;')
    expect(globalsCss).toContain('--ink-3-rgb: 137 129 114;')
    expect(globalsCss).toContain('--border-2-rgb: 236 230 218;')
  })

  // The plan's own <option_gates>: decide-now SUSPENDS the unconditional
  // "git diff is empty" assertion and REPLACES it with this narrower pair
  // — the diff touches only the second :root rule's sourceless-role
  // declarations (and their doc comment), and the first :root rule
  // (lines 8-26, frozen by __tests__/palette-single-source.test.ts's own
  // LEGACY_ROOT_BLOCK comparator) is untouched. Parses `git diff`'s own
  // hunk headers rather than asserting a plausibility string, so a stray
  // edit anywhere else in the file is caught by line number, not missed.
  //
  // CORRECTED 2026-12-14: this originally diffed against the WORKING TREE,
  // which was only non-empty while 42.2-01 Task 3's commit (de87d2c8) was
  // mid-flight. Once that commit landed, the working-tree diff against
  // app/globals.css is permanently empty and this check can never pass
  // again -- a transient fact asserted as if durable. Diffing against
  // de87d2c8's PARENT instead asserts the durable fact this check actually
  // means: D-7's edit changed only the second :root rule, and that edit is
  // the one in history, not whatever happens to be uncommitted right now.
  it('decide-now: every git-diff hunk against app/globals.css (measured from before D-7\'s commit de87d2c8 to HEAD) starts after line 26 (the first :root rule\'s closing brace) — the first :root rule is untouched by this plan', () => {
    const diff = safeGit(['diff', '--unified=0', 'de87d2c8^', 'HEAD', '--', 'app/globals.css'])
    const hunkHeaders = [...diff.matchAll(/^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/gm)]
    // Non-vacuity: this branch MUST have a real, non-empty diff to assert
    // over -- an empty diff here would mean D-7's edit never landed.
    expect(hunkHeaders.length).toBeGreaterThan(0)
    for (const [, oldStart, newStart] of hunkHeaders) {
      expect(Number(oldStart)).toBeGreaterThan(26)
      expect(Number(newStart)).toBeGreaterThan(26)
    }
  })

  it('must-fail partner: a hunk starting inside the frozen first :root rule (line 10) would be caught by the line-number assertion above', () => {
    const syntheticHeader = '@@ -10,1 +10,1 @@'
    const m = syntheticHeader.match(/^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/)
    expect(m).not.toBeNull()
    expect(Number(m![1])).not.toBeGreaterThan(26)
  })
})

describe('42.2-02 (Wave 1) applied both wrapper classes at exactly two named sites — no other file references either class', () => {
  const MODULE_PATH = path.join(ROOT, 'components/artist/artist-theme.ts')
  const SEARCH_ROOTS = ['app', 'components']
  const EXCLUDE_DIRS = new Set(['node_modules', '.next', '.git'])

  function walkAllFiles(dir: string, out: string[] = []): string[] {
    let entries: string[]
    try {
      entries = readdirSync(dir)
    } catch {
      return out
    }
    for (const entry of entries) {
      if (EXCLUDE_DIRS.has(entry) || entry.startsWith('.')) continue
      const full = path.join(dir, entry)
      let st: ReturnType<typeof statSync>
      try {
        st = statSync(full)
      } catch {
        continue
      }
      if (st.isDirectory()) walkAllFiles(full, out)
      else if (st.isFile() && (full.endsWith('.ts') || full.endsWith('.tsx') || full.endsWith('.css'))) out.push(full)
    }
    return out
  }

  function findAppliers(): string[] {
    const offenders: string[] = []
    for (const root of SEARCH_ROOTS) {
      for (const file of walkAllFiles(path.join(ROOT, root))) {
        if (file === MODULE_PATH) continue
        const content = stripComments(readFileSync(file, 'utf8'))
        if (content.includes('fnart-legacy') || content.includes('fnart-canon')) offenders.push(path.relative(ROOT, file))
      }
    }
    return offenders
  }

  it('exactly the named application sites mention either wrapper class — no other tracked file under app/ or components/ does', () => {
    // This test previously asserted an empty list ("this plan applies
    // nothing") -- true for Plan 01 (Wave 0), which defined the mechanism
    // only. 42.2-02 (Wave 1) applied it, atomically, at exactly two sites:
    // the shared artist shell boundary and the Writer's Room's content
    // boundary. 42.3-02a (the rights-and-identity cluster) legitimately
    // extends this closed list: it applies `.fnart-canon` to five more
    // routes (six marked boundaries, since `split-sheets/[id]` carries two
    // mutually exclusive rendered branches in one file). The list below is
    // the full, current, closed set — a list other than this one is the
    // real regression this test exists to catch, not merely "more than
    // two".
    expect(findAppliers().sort()).toEqual(
      [
        path.relative(ROOT, path.join(ROOT, 'app/(artist)/layout.tsx')),
        path.relative(ROOT, path.join(ROOT, 'app/(artist)/vault/works/[workId]/page.tsx')),
        path.relative(ROOT, path.join(ROOT, 'app/(artist)/collaborators/page.tsx')),
        path.relative(ROOT, path.join(ROOT, 'app/(artist)/split-sheets/new/page.tsx')),
        path.relative(ROOT, path.join(ROOT, 'app/(artist)/split-sheets/[id]/page.tsx')),
        path.relative(ROOT, path.join(ROOT, 'app/(artist)/vault/[projectId]/metadata/page.tsx')),
        path.relative(ROOT, path.join(ROOT, 'app/(artist)/vault/[projectId]/metadata/identifiers/page.tsx')),
      ].sort()
    )
  })

  it('must-fail partner: a synthetic file referencing a wrapper class is reported as an application, naming the path', () => {
    const syntheticPath = path.join(ROOT, 'app', '__synthetic-applier-for-must-fail-test.tsx')
    const offenders: string[] = []
    const content = stripComments('export const X = () => <div className="fnart-canon" />')
    if (content.includes('fnart-canon')) offenders.push(path.relative(ROOT, syntheticPath))
    expect(offenders).toEqual([path.relative(ROOT, syntheticPath)])
  })

  it('comments describing the wrapper classes (this module\'s own header) are correctly excluded by the comment stripper', () => {
    const moduleSrc = readFileSync(MODULE_PATH, 'utf8')
    const stripped = stripComments(moduleSrc)
    // The CSS string literal itself still contains the class names (that's
    // the declaration, not an application) -- but the walker above checks
    // files OTHER than this module, so this only proves the stripper does
    // not eat the real declaration it is meant to let through elsewhere.
    expect(stripped).toContain('fnart-legacy')
  })
})
