// ─── The two artist palette policies — APPLIED (42.2-02, Wave 1) ─────────
// Structural arms only. No import of `lib/tailwind-guard/computed-style.ts`,
// not even transitively — that module breaks Jest's whole suite when loaded
// under the CJS loader (see `scripts/assert-no-jest-computed-style.ts`). The
// DOM-dependent half (resolving the applied markup against the real compiled
// stylesheet) lives in `scripts/verify-token-contract.ts`'s Group J.
//
// This plan APPLIES both wrapper classes for the first time: `.fnart-legacy`
// at the shared artist shell boundary (`app/(artist)/layout.tsx:138`'s div)
// and `.fnart-canon` at the Writer's Room's content boundary
// (`app/(artist)/vault/works/[workId]/page.tsx:998`'s existing div). The
// atomicity rule (`<atomicity>` in the plan) is this file's central claim:
// both classes land in the SAME commit, and a tree with one applied without
// the other is detectable by a named predicate, not merely assumed away.

import { readFileSync, existsSync, statSync } from 'fs'
import { execFileSync } from 'child_process'
import path from 'path'

const ROOT = process.cwd()

/** 42.2-06: argv-array git calls only, same rationale and failure-message
 * shape as `__tests__/room-content-palette.test.ts`'s `safeGit` -- no
 * shell to inject into, and a shallow CI clone fails loudly by name
 * rather than passing silently or printing a bare "bad revision". */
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
const LAYOUT_PATH = path.join(ROOT, 'app/(artist)/layout.tsx')
const ROUTE_PATH = path.join(ROOT, 'app/(artist)/vault/works/[workId]/page.tsx')
const LAYOUT_REL = 'app/(artist)/layout.tsx'
const ROUTE_REL = "app/(artist)/vault/works/[workId]/page.tsx"

// CORRECTED 2026-12-14: this file originally referenced `HEAD` and `HEAD~1`
// to mean "the atomic application commit" and "the commit immediately
// before it". That holds only as long as NOTHING is committed afterward --
// the same transient-vs-durable flaw __tests__/artist-palette-policy.test.ts's
// decide-now check had. Task 2's own commits (and this plan's cleanup
// commits) land AFTER Task 1's, so `HEAD` stops being Task 1's commit the
// moment any of them lands. Pinning to the real, named commit hash makes
// the assertion durable regardless of what lands on top of it later.
const ATOMIC_APPLICATION_COMMIT = '9958b573'

/** Same shape as the repository's other TS-source comment strippers
 * (`__tests__/artist-palette-policy.test.ts`'s own `stripComments`,
 * `scripts/verify-token-contract.ts:1105`) — a comment occurrence must not
 * satisfy a structural assertion that is really asking about live JSX. */
function stripComments(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/.*$/gm, '')
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, '')
}

/** Finds the `className="..."` or `className={...}` STRING attribute on the
 * element whose className also contains `mustAlsoContain` — i.e. parses the
 * attribute value rather than grepping the whole file, so an occurrence of
 * the class name in a comment or in an unrelated element cannot satisfy the
 * assertion. Returns null if no such element is found. Only handles the
 * plain-string className form (`className="a b c"`), which is what both
 * edited elements use. */
function classNameAttrContaining(source: string, mustAlsoContain: string): string | null {
  const re = /className="([^"]*)"/g
  let m: RegExpExecArray | null
  while ((m = re.exec(source)) !== null) {
    if (m[1].includes(mustAlsoContain)) return m[1]
  }
  return null
}

/** Rough JSX element-opening-tag counter: matches `<Name` or `<name` tag
 * opens (not closing tags, not generic-type angle brackets inside
 * `<T>`-style calls, which never appear immediately before a capital/lower
 * identifier followed by whitespace/`/`/`>` in this file's real usage).
 * Applied IDENTICALLY to the pre-edit and post-edit text, so the absolute
 * accuracy of the regex matters less than its consistency between the two
 * runs — the assertion is "the count did not change", not "the count is
 * exactly N". */
function countJsxElementOpens(source: string): number {
  const stripped = stripComments(source)
  const matches = stripped.match(/<[A-Za-z][A-Za-z0-9.]*(?=[\s/>])/g) ?? []
  return matches.length
}

describe('Task 1 — the atomic application: .fnart-legacy at the shell, .fnart-canon at the room content boundary', () => {
  const layoutSrc = readFileSync(LAYOUT_PATH, 'utf8')
  const routeSrc = readFileSync(ROUTE_PATH, 'utf8')

  it('app/(artist)/layout.tsx: the legacy policy class sits on the SAME element as bg-ink and text-white, parsed from the className attribute, not grepped', () => {
    const className = classNameAttrContaining(layoutSrc, 'fnart-legacy')
    expect(className).not.toBeNull()
    expect(className).toContain('bg-ink')
    expect(className).toContain('text-white')
  })

  it('the layout renders exactly one <style> element, rendering the imported ARTIST_PALETTE_CSS constant with no `${` interpolation at the injection site', () => {
    const stripped = stripComments(layoutSrc)
    const styleOpens = stripped.match(/<style>/g) ?? []
    expect(styleOpens.length).toBe(1)
    const m = stripped.match(/<style>\{([^}]*)\}<\/style>/)
    expect(m).not.toBeNull()
    expect(m![1].trim()).toBe('ARTIST_PALETTE_CSS')
    expect(stripped).not.toMatch(/<style>\{`[^`]*\$\{/)
  })

  it('the layout imports ARTIST_PALETTE_CSS from the real theme module, never retypes it', () => {
    expect(stripComments(layoutSrc)).toMatch(
      /import\s*\{\s*ARTIST_PALETTE_CSS\s*\}\s*from\s*['"]@\/components\/artist\/artist-theme['"]/
    )
  })

  it("app/(artist)/vault/works/[workId]/page.tsx: the canonical policy class sits on the SAME element as max-w-5xl, parsed from the className attribute", () => {
    const className = classNameAttrContaining(routeSrc, 'fnart-canon')
    expect(className).not.toBeNull()
    expect(className).toContain('max-w-5xl')
    expect(className).toContain('mx-auto')
  })

  it('Topbar and the marked content div are siblings in the returned fragment: Topbar opens before the marked div, and the marked div\'s own subtree does not contain a Topbar open tag', () => {
    const stripped = stripComments(routeSrc)
    const fragmentOpenIdx = stripped.indexOf('<>')
    const topbarOpenIdx = stripped.indexOf('<Topbar')
    const markedDivIdx = stripped.search(/<div className="fnart-canon[^"]*">/)
    expect(fragmentOpenIdx).toBeGreaterThanOrEqual(0)
    expect(topbarOpenIdx).toBeGreaterThan(fragmentOpenIdx)
    expect(markedDivIdx).toBeGreaterThan(topbarOpenIdx)

    // The marked div's own subtree (from its open tag to the matching
    // top-level close before the fragment's own close) must not contain a
    // second Topbar open tag — Topbar is a preceding sibling, not an
    // ancestor or a descendant.
    const afterMarkedDiv = stripped.slice(markedDivIdx)
    const fragmentCloseIdx = afterMarkedDiv.indexOf('</>')
    const subtree = fragmentCloseIdx >= 0 ? afterMarkedDiv.slice(0, fragmentCloseIdx) : afterMarkedDiv
    expect(subtree).not.toMatch(/<Topbar/)
  })

  it("the route file's total JSX element-open count is unchanged from the pre-edit (the commit immediately before the atomic application) text — only a className string was extended, no element added or removed", () => {
    const preEditSrc = safeGit(['show', `${ATOMIC_APPLICATION_COMMIT}^:${ROUTE_REL}`])
    const preCount = countJsxElementOpens(preEditSrc)
    const postCount = countJsxElementOpens(routeSrc)
    expect(postCount).toBe(preCount)
  })

  it('exactly the named tracked files under app/ or components/ (comments stripped) reference either policy class', () => {
    // 42.3-02a legitimately extends this closed list beyond the original
    // two (LAYOUT_REL, ROUTE_REL): five more routes now carry
    // `.fnart-canon` (six marked boundaries — `split-sheets/[id]` carries
    // two, one per mutually exclusive rendered branch, in one file). The
    // list below is the full, current, closed set.
    const EXTRA_REL = [
      'app/(artist)/collaborators/page.tsx',
      'app/(artist)/split-sheets/new/page.tsx',
      "app/(artist)/split-sheets/[id]/page.tsx",
      'app/(artist)/vault/[projectId]/metadata/page.tsx',
      'app/(artist)/vault/[projectId]/metadata/identifiers/page.tsx',
    ]
    const tracked = safeGit([
      'ls-files',
      '--',
      'app/**/*.ts',
      'app/**/*.tsx',
      'components/**/*.ts',
      'components/**/*.tsx',
    ])
      .split('\n')
      .filter(Boolean)
    const appliers: string[] = []
    for (const file of tracked) {
      if (file === 'components/artist/artist-theme.ts') continue
      const content = stripComments(readFileSync(path.join(ROOT, file), 'utf8'))
      if (content.includes('fnart-legacy') || content.includes('fnart-canon')) appliers.push(file)
    }
    expect(appliers.sort()).toEqual([LAYOUT_REL, ROUTE_REL, ...EXTRA_REL].sort())
  })

  it('must-fail partner (the forbidden-intermediate predicate): a tree with .fnart-legacy present and .fnart-canon absent is reported invalid, naming both files; the real pair is reported valid', () => {
    /** The atomicity predicate itself, checkable independently of this
     * session's own edits: given the two files' SOURCE TEXT, is the legacy
     * class present in the layout AND the canonical class present in the
     * route? Both-or-neither is valid; legacy-without-canon (the hazard
     * `<atomicity>` names — the d9 bridge keys would read the canonical
     * triplets while the outer wrapper overrides them to legacy, regressing
     * the already-warm room) is the one invalid half-applied shape this
     * predicate must catch. */
    function atomicityPredicate(layoutText: string, routeText: string): { valid: boolean; reason: string } {
      const hasLegacy = classNameAttrContaining(stripComments(layoutText), 'fnart-legacy') !== null
      const hasCanon = classNameAttrContaining(stripComments(routeText), 'fnart-canon') !== null
      if (hasLegacy && !hasCanon) {
        return { valid: false, reason: `${LAYOUT_REL} carries fnart-legacy but ${ROUTE_REL} does not carry fnart-canon — forbidden intermediate state` }
      }
      return { valid: true, reason: 'both present or both absent' }
    }

    // Forbidden pair: real layout (legacy applied) + the PRE-EDIT route text
    // (canon absent, from the commit immediately before the atomic
    // application commit, pinned by hash rather than by `HEAD~1` — later
    // commits on top of the atomic application, including this plan's own
    // cleanup and Task 2 commits, would otherwise move `HEAD` away from
    // the atomic commit and silently break this comparison).
    const preEditRouteSrc = safeGit(['show', `${ATOMIC_APPLICATION_COMMIT}^:${ROUTE_REL}`])
    const forbidden = atomicityPredicate(layoutSrc, preEditRouteSrc)
    expect(forbidden.valid).toBe(false)
    expect(forbidden.reason).toContain(LAYOUT_REL)
    expect(forbidden.reason).toContain(ROUTE_REL)

    // The real, landed pair must be accepted.
    const real = atomicityPredicate(layoutSrc, routeSrc)
    expect(real.valid).toBe(true)
  })

  it('both edited files are listed in the same commit (the atomic application, proved by git history rather than by this session\'s own bookkeeping)', () => {
    const output = safeGit(['show', '--stat', '--name-only', '--format=', ATOMIC_APPLICATION_COMMIT])
    const files = output.split('\n').map(l => l.trim()).filter(Boolean)
    expect(files).toContain(LAYOUT_REL)
    expect(files).toContain(ROUTE_REL)
  })

  it('zero legacy classes were converted in the atomic application: neither edited file\'s diff against the commit before it touches a legacy vocabulary token beyond the two new policy classes themselves', () => {
    // A narrow, named sanity check -- NOT the full closure gate (that is
    // Plan 04's job). This only guards against the atomic application
    // commit itself accidentally converting a class while making its
    // one-line edit; pinned by hash for the same reason as the arms above.
    const layoutDiff = safeGit(['diff', `${ATOMIC_APPLICATION_COMMIT}^`, ATOMIC_APPLICATION_COMMIT, '--', LAYOUT_REL])
    const routeDiff = safeGit(['diff', `${ATOMIC_APPLICATION_COMMIT}^`, ATOMIC_APPLICATION_COMMIT, '--', ROUTE_REL])
    const addedLines = (layoutDiff + routeDiff)
      .split('\n')
      .filter(l => l.startsWith('+') && !l.startsWith('+++'))
      .join('\n')
    // No d9/theme-* class literal was introduced by this wave's edit.
    expect(addedLines).not.toMatch(/\bd9(?:bg|sf|ink|mu|ac2|ac|hair)\b/)
    expect(addedLines).not.toMatch(/\btheme-(?:ground|panel|panel-2|ink|ink-2|ink-3|border|border-2|doing|people)\b/)
  })
})

// ─── Task 2 — the raw-var trap, closed ────────────────────────────────────
// Structural half only (no DOM resolution here — the DOM-dependent arms,
// applied-room-unchanged, unported-side, fixed-overlay and both must-fail
// partners, live in scripts/verify-token-contract.ts's Group J2, which this
// plan also extended). This block proves the population claim: which files
// consume a canonical role as a raw var(--role) form, and that NONE of them
// sit in the artist import graph today — plus the one prop that is one
// change away from making that false.

const REPO_ROOT = ROOT
const CANONICAL_ROLE_VAR_RE = /var\(--(?:ground|panel-2|panel|ink-3|ink-2|ink|border-2|border)\)/

/** Every tracked, non-test `.ts`/`.tsx` file under app/, components/ or lib/
 * that consumes a canonical role through a raw `var(--role)` form, comments
 * stripped. Excludes the theme module itself (it DECLARES the var, it does
 * not consume it) and __tests__ (assertion text, not rendered markup). */
function enumerateRawVarConsumers(): string[] {
  const tracked = safeGit([
    'ls-files',
    '--',
    'app/**/*.ts',
    'app/**/*.tsx',
    'components/**/*.ts',
    'components/**/*.tsx',
    'lib/**/*.ts',
    'lib/**/*.tsx',
  ])
    .split('\n')
    .filter(Boolean)
    .filter(f => !f.includes('__tests__') && !f.endsWith('.test.ts') && !f.endsWith('.test.tsx'))

  const found: string[] = []
  for (const file of tracked) {
    if (file === 'components/artist/artist-theme.ts') continue
    const content = stripComments(readFileSync(path.join(REPO_ROOT, file), 'utf8'))
    if (CANONICAL_ROLE_VAR_RE.test(content)) found.push(file)
  }
  return found.sort()
}

/** Minimal import-graph walker (ad hoc for this plan; Plan 04 builds the
 * shared one). Resolves `@/`-prefixed and relative specifiers against
 * app/, components/, lib/ and types/ with the extension order this
 * repository actually uses, and stays inside the repo — node_modules /
 * bare package specifiers are not followed. */
function resolveSpecifier(fromFile: string, specifier: string): string | null {
  let base: string
  if (specifier.startsWith('@/')) {
    base = path.join(REPO_ROOT, specifier.slice(2))
  } else if (specifier.startsWith('.')) {
    base = path.join(path.dirname(fromFile), specifier)
  } else {
    return null // bare package specifier — not followed
  }
  const candidates = [base, `${base}.ts`, `${base}.tsx`, path.join(base, 'index.ts'), path.join(base, 'index.tsx')]
  for (const candidate of candidates) {
    if (existsSync(candidate) && statSync(candidate).isFile()) return candidate
  }
  return null
}

function importSpecifiers(source: string): string[] {
  const stripped = stripComments(source)
  const specs: string[] = []
  const importRe = /\bimport\s+(?:[\s\S]*?\sfrom\s+)?['"]([^'"]+)['"]/g
  let m: RegExpExecArray | null
  while ((m = importRe.exec(stripped)) !== null) specs.push(m[1])
  return specs
}

function walkImportGraph(entryFile: string): Set<string> {
  const visited = new Set<string>()
  const queue = [entryFile]
  while (queue.length > 0) {
    const current = queue.pop()!
    if (visited.has(current)) continue
    visited.add(current)
    let source: string
    try {
      source = readFileSync(current, 'utf8')
    } catch {
      continue
    }
    for (const specifier of importSpecifiers(source)) {
      const resolved = resolveSpecifier(current, specifier)
      if (resolved && !visited.has(resolved)) queue.push(resolved)
    }
  }
  return visited
}

describe('Task 2 — the raw-var trap: zero raw var(--canonical-role) consumers render under the artist shell', () => {
  const rawVarConsumers = enumerateRawVarConsumers()

  // `components/auth/AccountContextSwitch.tsx` is BOTH a raw-var consumer
  // (its `appearance === 'team'` branch) AND reachable from the artist
  // shell (ArtistNav imports it directly, unconditionally, for every
  // account — artist and non-artist alike). That reachability is correct
  // and not itself a defect: the component is legitimately shared. What
  // must never happen is the shell rendering it with `appearance="team"`,
  // which is a SEPARATE, narrower claim than "is this file imported" — and
  // it has its own dedicated, named guard below. The general
  // intersection check's population therefore excludes this one known,
  // separately-guarded file so that check stays a trip-wire for a NEW,
  // unguarded raw-var consumer entering the import graph, not a
  // permanently-red assertion over a file this plan has already reasoned
  // about and fenced off by name.
  const KNOWN_GUARDED_EXCEPTIONS = new Set(['components/auth/AccountContextSwitch.tsx'])

  it('non-vacuity: the raw-var enumeration finds the known admin and buyer consumers, named', () => {
    expect(rawVarConsumers.length).toBeGreaterThan(5)
    expect(rawVarConsumers).toContain('components/admin/console-theme.ts')
    expect(rawVarConsumers).toContain('components/buyer/fnbl-theme.ts')
    expect(rawVarConsumers).toContain('components/auth/AccountContextSwitch.tsx')
  })

  it('the artist import graph (walked from app/(artist)/layout.tsx) intersects the raw-var consumer set in exactly zero UNGUARDED files (the one known, prop-guarded exception is named and excluded here, and separately asserted below)', () => {
    const reachable = walkImportGraph(LAYOUT_PATH)
    const reachableRel = new Set(
      [...reachable].map(f => path.relative(REPO_ROOT, f).split(path.sep).join('/'))
    )
    const violations = rawVarConsumers.filter(f => reachableRel.has(f) && !KNOWN_GUARDED_EXCEPTIONS.has(f))
    expect(violations).toEqual([])
    // Non-vacuity partner: the known exception really is in the reachable
    // set today, so the exclusion above is doing real work, not filtering
    // an empty set.
    expect(reachableRel.has('components/auth/AccountContextSwitch.tsx')).toBe(true)
  })

  it('must-fail partner: if a currently non-artist raw-var consumer (components/admin/console-theme.ts) became reachable from the artist shell, the intersection check above would name it', () => {
    const reachable = walkImportGraph(LAYOUT_PATH)
    const reachableRel = new Set(
      [...reachable].map(f => path.relative(REPO_ROOT, f).split(path.sep).join('/'))
    )
    // console-theme.ts is NOT reachable from the artist shell today.
    expect(reachableRel.has('components/admin/console-theme.ts')).toBe(false)
    // Simulate it becoming reachable and confirm the same predicate used
    // above would then report it as a violation.
    const simulatedReachable = new Set([...reachableRel, 'components/admin/console-theme.ts'])
    const simulatedViolations = rawVarConsumers.filter(
      f => simulatedReachable.has(f) && !KNOWN_GUARDED_EXCEPTIONS.has(f)
    )
    expect(simulatedViolations).toEqual(['components/admin/console-theme.ts'])
  })

  it("the specific trap, named: components/nav/ArtistNav.tsx passes AccountContextSwitch no `appearance` prop (or passes 'member'), so the component's `appearance === 'team'` raw-var branch never renders under the artist shell", () => {
    const artistNavSrc = stripComments(
      readFileSync(path.join(REPO_ROOT, 'components/nav/ArtistNav.tsx'), 'utf8')
    )
    const callMatch = artistNavSrc.match(/<AccountContextSwitch\b([^/>]*)\/?>/)
    expect(callMatch).not.toBeNull()
    const callAttrs = callMatch![1]
    const appearanceMatch = callAttrs.match(/appearance=(?:\{?['"]?([a-zA-Z]+)['"]?\}?)/)
    if (appearanceMatch) {
      expect(appearanceMatch[1]).toBe('member')
    } else {
      expect(callAttrs).not.toMatch(/appearance=/)
    }
  })

  it("must-fail partner: a synthetic ArtistNav call passing appearance=\"team\" would be caught by the same assertion shape", () => {
    const syntheticCallAttrs = ' currentContext="personal" collapsed={collapsed} appearance="team" '
    const appearanceMatch = syntheticCallAttrs.match(/appearance=(?:\{?['"]?([a-zA-Z]+)['"]?\}?)/)
    expect(appearanceMatch).not.toBeNull()
    expect(() => expect(appearanceMatch![1]).toBe('member')).toThrow()
  })
})
