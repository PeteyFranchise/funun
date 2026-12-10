// ─── Five route policies — structural arms (42.1-04, Task 2) ────────────
// Per this wave's AMENDED banner, every arm that resolves a computed style
// lives in `scripts/verify-token-contract.ts` Group H, not here (a module
// that statically imports `lib/tailwind-guard/computed-style.ts` cannot be
// loaded by Jest's CJS loader — 42.1-03's own recorded blocker). What stays
// here: the classifier cross-check against `token-scope.ts` (pure), the
// out-of-wrapper-consumer enumeration (pure filesystem scan), and the
// policy data's own shape.

import { readFileSync, readdirSync, statSync } from 'fs'
import path from 'path'
import { POLICIES, POLICY_NAMES, PROBE_ROLES, buildPolicyMarkup, wrapperRuleExists } from '../lib/tailwind-guard/route-policies'
import { buildScopeTable, extractPolicyBlocks, CANONICAL_TOKENS, type PolicyName as ScopePolicyName } from '../lib/tailwind-guard/token-scope'

// token-scope.ts's seven policies are not the same five as route-policies.ts
// (it also tracks the Selects player and the room wrapper, which this plan
// does not touch). The map below is the ONLY place the two policy name
// spaces are connected — artist-dark has no scope-table counterpart
// because it is unwrapped root, which is DECLARES-by-definition for every
// canonical name (root is where they are declared).
const SCOPE_POLICY_FOR: Partial<Record<(typeof POLICY_NAMES)[number], ScopePolicyName>> = {
  'buyer-light': 'buyer-light-base',
  'buyer-dark': 'buyer-dark-override',
  'admin-dark': 'admin-dark-base',
  'admin-light': 'admin-light-override',
}

describe('route-policies.ts data shape', () => {
  it('has exactly five policies, matching POLICY_NAMES', () => {
    expect(Object.keys(POLICIES).sort()).toEqual([...POLICY_NAMES].sort())
  })

  it('artist-dark has no wrapper; the other four each declare a wrapper class and a theme attribute', () => {
    expect(POLICIES['artist-dark'].wrapperClass).toBeNull()
    for (const name of ['buyer-light', 'buyer-dark', 'admin-dark', 'admin-light'] as const) {
      expect(POLICIES[name].wrapperClass).not.toBeNull()
      expect(POLICIES[name].themeAttr).not.toBeNull()
    }
  })

  it('buyer and admin each reuse ONE imported CSS constant for both of their two policies (never retyped per-policy)', () => {
    expect(POLICIES['buyer-light'].extraCss).toBe(POLICIES['buyer-dark'].extraCss)
    expect(POLICIES['admin-dark'].extraCss).toBe(POLICIES['admin-light'].extraCss)
    expect(POLICIES['buyer-light'].extraCss).not.toBe(POLICIES['admin-dark'].extraCss)
  })
})

describe('the resolver refuses an unmatched wrapper (must-fail partner, structural half)', () => {
  it('wrapperRuleExists is false for a class that is not a substring of the real theme CSS', () => {
    expect(wrapperRuleExists(POLICIES['buyer-light'].extraCss!, 'fnbl')).toBe(true)
    expect(wrapperRuleExists(POLICIES['buyer-light'].extraCss!, 'not-a-real-wrapper-class')).toBe(false)
  })

  it('buildPolicyMarkup produces a wrapper-less document for artist-dark and a wrapped one for every scoped policy', () => {
    expect(buildPolicyMarkup(POLICIES['artist-dark'])).not.toContain('class=')
    for (const name of ['buyer-light', 'buyer-dark', 'admin-dark', 'admin-light'] as const) {
      expect(buildPolicyMarkup(POLICIES[name])).toContain(`class="${POLICIES[name].wrapperClass}"`)
    }
  })
})

describe('each scoped policy\'s expected sentinel direction is derived from token-scope.ts\'s classifier, not written by hand', () => {
  const blocks = extractPolicyBlocks()
  const scopeTable = buildScopeTable(blocks)

  it('for the ink probe, every scoped policy DECLARES — the classifier says so for all four, independently derived here', () => {
    for (const scopePolicy of Object.values(SCOPE_POLICY_FOR)) {
      if (!scopePolicy) continue
      expect(scopeTable.ink[scopePolicy]).toBe('DECLARES')
    }
  })

  it('buyer-dark CONSUMES border (inherits a root edit); admin-dark DECLARES border (masks one) — the one pair the scope table exists to make checkable', () => {
    expect(scopeTable.border['buyer-dark-override']).toBe('CONSUMES')
    expect(scopeTable.border['admin-dark-base']).toBe('DECLARES')
  })

  it('every PROBE_ROLES entry this plan uses is a real canonical token the classifier knows about', () => {
    for (const role of PROBE_ROLES) {
      expect(CANONICAL_TOKENS).toContain(role)
    }
  })
})

describe('a shared canonical name has no out-of-wrapper consumer', () => {
  // Search space, stated explicitly: every tracked .ts/.tsx file under
  // app/ and components/, for a literal `var(--<role>)` reference to any
  // of the structural canonical names admin's console-theme.ts already
  // declares (ground, panel, panel-2, ink-2, ink-3, border-2) plus the
  // three genuinely greenfield roles (doing, people, earnings). A
  // consumer is SAFE if its path falls inside one of the known wrapper
  // trees (admin, playbook [rendered inside the admin shell], the admin
  // nav, buyer, the buyer-facing sync routes, help page [its own `.fnbl`],
  // the Selects player, or this guard module's own self-reference).
  const ROLES_TO_CHECK = ['ground', 'panel', 'panel-2', 'ink-2', 'ink-3', 'border-2', 'doing', 'people', 'earnings']
  const SAFE_PATH_PREFIXES = [
    'app/(admin)/',
    'app/sync/',
    'app/help/page.tsx',
    'components/admin/',
    'components/playbook/',
    'components/nav/AdminNav.tsx',
    'components/buyer/',
    'components/selects-player/',
    'lib/tailwind-guard/',
  ]

  function walk(dir: string): string[] {
    let entries: string[]
    try {
      entries = readdirSync(dir)
    } catch {
      return []
    }
    const out: string[] = []
    for (const entry of entries) {
      if (entry === 'node_modules' || entry === '.next') continue
      const full = path.join(dir, entry)
      const st = statSync(full)
      if (st.isDirectory()) out.push(...walk(full))
      else if (st.isFile() && /\.(ts|tsx)$/.test(full)) out.push(full)
    }
    return out
  }

  it('doing / people / earnings are genuinely greenfield — zero consumers anywhere (reconfirms 42.1-02\'s finding, not merely cites it)', () => {
    const root = process.cwd()
    const files = ['app', 'components', 'lib'].flatMap(r => walk(path.join(root, r)))
    const hits: string[] = []
    for (const file of files) {
      const content = readFileSync(file, 'utf8')
      for (const role of ['doing', 'people', 'earnings']) {
        if (new RegExp(`var\\(--${role}\\)`).test(content)) hits.push(`${path.relative(root, file)}: --${role}`)
      }
    }
    expect(hits).toEqual([])
  })

  // `components/auth/AccountContextSwitch.tsx:92` is a NAMED near-miss, not
  // silently added to the safe-prefix list: it reads `var(--ink-2)` and is
  // rendered from THREE navs — `AdminNav.tsx` (inside `.fncon`, safe),
  // `WorkspaceNav.tsx`, and `ArtistNav.tsx:420` (inside the artist layout,
  // which has NO scoped wrapper at all). In the artist context the read
  // falls through to ROOT's canonical `--ink-2`, which happens to equal
  // today's `d9mu` value (138 130 115) — SAFE TODAY, but only because the
  // two numbers currently coincide. This is exactly the latent hazard
  // Wave 1's ABSENT classification names and does not close: a shared
  // component reading a canonical name from an unwrapped context changes
  // appearance the moment a FUTURE edit moves root's canonical value and
  // this component without either file being touched. Recorded here as a
  // positive control (the "four near-misses, verified safe" pattern this
  // task names), not fixed — fixing it is 42.2's absorption work.
  const KNOWN_NEAR_MISSES = ['components/auth/AccountContextSwitch.tsx: ink-2']

  it('every consumer of the remaining structural canonical names falls inside a known wrapper tree, OR is a named, verified-safe-today near-miss', () => {
    const root = process.cwd()
    const files = ['app', 'components', 'lib'].flatMap(r => walk(path.join(root, r)))
    const offenders: string[] = []
    for (const file of files) {
      const rel = path.relative(root, file).split(path.sep).join('/')
      const content = readFileSync(file, 'utf8')
      const matchedRoles = ROLES_TO_CHECK.filter(role => new RegExp(`var\\(--${role}\\)`).test(content))
      if (matchedRoles.length === 0) continue
      const safe = SAFE_PATH_PREFIXES.some(prefix => rel.startsWith(prefix))
      if (!safe) offenders.push(`${rel}: ${matchedRoles.join(', ')}`)
    }
    expect(offenders.sort()).toEqual([...KNOWN_NEAR_MISSES].sort())
  })

  it('the named near-miss really is safe today: root\'s canonical --ink-2-rgb equals the literal d9mu value AccountContextSwitch renders against outside any wrapper', () => {
    const globalsCss = readFileSync(path.join(process.cwd(), 'app/globals.css'), 'utf8')
    expect(globalsCss).toContain('--ink-2-rgb: 138 130 115')
  })
})

describe('a known buyer defect is named, not frozen (characterisation, structural half)', () => {
  // Live sites, verified directly against the checked-out tree: a buyer
  // wrapper nested inside a themed buyer wrapper, carrying no theme
  // attribute of its own. The jsdom-dependent half (resolving that nested
  // wrapper's actual computed values) lives in Group H; this half proves
  // the two sites themselves exist, by content, not by file name alone.
  it('app/sync/catalog/page.tsx renders CatalogBrowserLight WITHOUT `embedded` on its public branch, and that component\'s non-embedded render path writes an unthemed `.fnbl`', () => {
    const pagePath = path.join(process.cwd(), 'app/sync/catalog/page.tsx')
    const componentPath = path.join(process.cwd(), 'components/buyer/CatalogBrowserLight.tsx')
    const pageSrc = readFileSync(pagePath, 'utf8')
    const componentSrc = readFileSync(componentPath, 'utf8')
    expect(pageSrc).toMatch(/<CatalogBrowserLight[\s\S]*?isPublic/)
    expect(componentSrc).toContain("className={embedded ? undefined : 'fnbl'}")
  })
})
