// ─── Route-surface drift guards (42.4) ──────────────────────────────────
//
// Two guards against the real tree, plus must-fail partners on throwaway
// fixtures under the OS temp dir (never the tracked tree, so nothing here
// can leave a mutated file in `git status`).
//
// THE NAMED POSITIVE CONTROL is `app/(artist)/deals/page.tsx`. It imports
// `redirect` from `next/navigation` for an auth guard and then renders a
// 125-line server component. An import-based redirect detector classifies
// it `redirect` and is wrong. The arm below demands `rendered`, and demands
// it from the same function the two real redirects are classified by —
// not from a separate code path that could agree with it by accident.
//
// THE ISLAND GUARD PERMITS WHITE. `bg-white` (the page) and `text-white`
// (the inverse explicit badge) are the correct paint for a document that is
// printed on white paper. An "absence of white" assertion would be
// factually wrong here and would fail on correct code, so the guard asserts
// MEMBERSHIP in an explicitly declared print palette instead.
//
// Structural only: no jsdom import, direct or transitive.

import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import {
  loadArtistRouteManifest,
  type ArtistRouteManifest,
} from '@/lib/tailwind-guard/artist-route-manifest'
import {
  checkFixedLightPrintIsland,
  checkRedirectRoute,
  readRouteAstFacts,
} from '@/lib/tailwind-guard/route-drift-guards'

const DEALS = 'app/(artist)/deals/page.tsx'
const ONESHEET = 'app/(artist)/vault/[projectId]/metadata/onesheet/page.tsx'

function fixture(name: string, relPath: string, source: string): { repoRoot: string; entryModule: string } {
  const repoRoot = mkdtempSync(path.join(tmpdir(), `route-drift-${name}-`))
  const abs = path.join(repoRoot, relPath)
  mkdirSync(path.dirname(abs), { recursive: true })
  writeFileSync(abs, source)
  return { repoRoot, entryModule: relPath }
}

function manifestRow(manifest: ArtistRouteManifest, route: string) {
  const row = manifest.routes.find(r => r.route === route)
  if (!row) throw new Error(`fixture error: no manifest row for ${route}`)
  return row
}

// ─── Guard 1: the two redirects, held against the manifest ──────────────

describe('redirect drift guard — the real routes, AST-backed', () => {
  const manifest = loadArtistRouteManifest()
  const redirectRows = manifest.routes.filter(r => r.classification === 'redirect')

  it('the manifest declares exactly two redirects, so the arms below are not vacuous', () => {
    expect(redirectRows).toHaveLength(2)
  })

  for (const route of ['/network', '/split-sheets']) {
    it(`${route} is a non-rendering redirect to the exact literal target the manifest records`, () => {
      const row = manifestRow(manifest, route)
      const result = checkRedirectRoute({
        entryModule: row.entryModule,
        expectedTarget: row.redirectTarget as string,
      })
      expect(result.violations).toEqual([])
      expect(result.ok).toBe(true)
      expect(result.facts.classification).toBe('redirect')
      expect(result.facts.jsxElementCount).toBe(0)
      expect(result.facts.localRenderedComponents).toEqual([])
      expect(result.facts.redirectLocalBinding).toBe('redirect')
      expect(result.facts.redirectCallTargets).toEqual([row.redirectTarget])
      expect(result.facts.moduleClosure).toEqual([row.entryModule])
    })
  }

  it('the two recorded destinations are the ones in source', () => {
    expect(manifestRow(manifest, '/network').redirectTarget).toBe('/green-room?view=network')
    expect(manifestRow(manifest, '/split-sheets').redirectTarget).toBe('/contracts?view=split-sheets')
  })
})

describe('redirect drift guard — `deals` as the named positive control', () => {
  it('classifies app/(artist)/deals/page.tsx as RENDERED even though it imports `redirect` from next/navigation', () => {
    const facts = readRouteAstFacts(DEALS)
    expect(facts.classification).toBe('rendered')
    // The import that an import-based detector would have believed:
    expect(facts.redirectLocalBinding).toBe('redirect')
    expect(facts.redirectCallTargets.length).toBeGreaterThan(0)
    // The rendered population that proves it is not a redirect:
    expect(facts.jsxElementCount).toBeGreaterThan(0)
    expect(facts.localRenderedComponents).toContain('DealsPage')
    expect(facts.moduleClosure.length).toBeGreaterThan(1)
  })

  it('and the redirect guard REFUSES it, naming the JSX and the rendered component as the reasons', () => {
    const result = checkRedirectRoute({ entryModule: DEALS, expectedTarget: '/vault' })
    expect(result.ok).toBe(false)
    const text = result.violations.join('\n')
    expect(text).toContain(`REDIRECT ROUTE RENDERS JSX: ${DEALS}`)
    expect(text).toContain(`REDIRECT ROUTE HAS A RENDERED COMPONENT POPULATION: ${DEALS}`)
    expect(text).toContain(`CLASSIFICATION DRIFT: ${DEALS} reads as "rendered"`)
  })

  it('the manifest classifies `deals` rendered and assigns it to 42.7, never to 42.4', () => {
    const row = manifestRow(loadArtistRouteManifest(), '/deals')
    expect(row.classification).toBe('rendered')
    expect(row.owningPhase).toBe('42.7')
    expect(row.redirectTarget).toBeNull()
  })
})

describe('redirect drift guard — must-fail arms on throwaway fixtures', () => {
  const REL = 'app/(artist)/network/page.tsx'
  const TARGET = '/green-room?view=network'
  const GOOD = `import { redirect } from 'next/navigation'

export default function NetworkPage() {
  redirect('${TARGET}')
}
`

  it('the fixture baseline passes, so the must-fail arms below isolate one change each', () => {
    const { repoRoot, entryModule } = fixture('baseline', REL, GOOD)
    const result = checkRedirectRoute({ entryModule, expectedTarget: TARGET, repoRoot })
    expect(result.violations).toEqual([])
  })

  it('MUTATION 3: giving a redirect route JSX fails the redirect classification', () => {
    const { repoRoot, entryModule } = fixture(
      'jsx',
      REL,
      `import { redirect } from 'next/navigation'

export default function NetworkPage() {
  if (Math.random() > 2) redirect('${TARGET}')
  return <div className="p-6">Network</div>
}
`
    )
    const result = checkRedirectRoute({ entryModule, expectedTarget: TARGET, repoRoot })
    expect(result.ok).toBe(false)
    const text = result.violations.join('\n')
    expect(text).toContain(`REDIRECT ROUTE RENDERS JSX: ${entryModule} contains 1 JSX element(s)`)
    expect(text).toContain(`CLASSIFICATION DRIFT: ${entryModule} reads as "rendered"`)
  })

  it('MUTATION 4: changing the redirect destination fails the destination assertion, printing both values', () => {
    const { repoRoot, entryModule } = fixture(
      'target',
      REL,
      GOOD.replace(TARGET, '/green-room?view=connections')
    )
    const result = checkRedirectRoute({ entryModule, expectedTarget: TARGET, repoRoot })
    expect(result.ok).toBe(false)
    expect(result.violations.join('\n')).toContain(
      `REDIRECT DESTINATION DRIFT: ${entryModule} redirects to "/green-room?view=connections" but the manifest records "${TARGET}"`
    )
  })

  it('a computed destination fails rather than being guessed at', () => {
    const { repoRoot, entryModule } = fixture(
      'computed',
      REL,
      `import { redirect } from 'next/navigation'

const VIEW = 'network'

export default function NetworkPage() {
  redirect(\`/green-room?view=\${VIEW}\`)
}
`
    )
    const result = checkRedirectRoute({ entryModule, expectedTarget: TARGET, repoRoot })
    expect(result.ok).toBe(false)
    expect(result.violations.join('\n')).toContain(`REDIRECT DESTINATION NOT A LITERAL: ${entryModule}`)
  })

  it('a redirect imported from somewhere other than next/navigation is not accepted as the binding', () => {
    const { repoRoot, entryModule } = fixture(
      'wrong-module',
      REL,
      `import { redirect } from 'next/server'

export default function NetworkPage() {
  redirect('${TARGET}')
}
`
    )
    const result = checkRedirectRoute({ entryModule, expectedTarget: TARGET, repoRoot })
    expect(result.ok).toBe(false)
    expect(result.violations.join('\n')).toContain(`REDIRECT BINDING ABSENT: ${entryModule}`)
  })

  it('a renamed import is followed to the identifier actually called, so renaming is not a way around the guard', () => {
    const { repoRoot, entryModule } = fixture(
      'renamed',
      REL,
      `import { redirect as go } from 'next/navigation'

export default function NetworkPage() {
  go('${TARGET}')
}
`
    )
    const result = checkRedirectRoute({ entryModule, expectedTarget: TARGET, repoRoot })
    expect(result.violations).toEqual([])
    expect(result.facts.redirectLocalBinding).toBe('go')
  })

  it('a redirect route that grows an import fails on its module closure, naming what it reached', () => {
    const { repoRoot, entryModule } = fixture(
      'closure',
      REL,
      `import { redirect } from 'next/navigation'
import { THING } from '@/lib/thing'

export default function NetworkPage() {
  redirect(THING ? '${TARGET}' : '${TARGET}')
}
`
    )
    mkdirSync(path.join(repoRoot, 'lib'), { recursive: true })
    writeFileSync(path.join(repoRoot, 'lib/thing.ts'), 'export const THING = true\n')
    const result = checkRedirectRoute({ entryModule, expectedTarget: TARGET, repoRoot })
    expect(result.ok).toBe(false)
    expect(result.violations.join('\n')).toContain(`REDIRECT MODULE CLOSURE GREW: ${entryModule} reaches 2 tracked module(s)`)
  })
})

// ─── Guard 2: the fixed-light print island ──────────────────────────────

describe('fixed-light print island — the real onesheet route', () => {
  const manifest = loadArtistRouteManifest()
  const palette = manifest.fixedThemePolicies['fixed-light-print']

  it('the manifest declares the print palette the guard is about to permit', () => {
    expect(palette).toBeDefined()
    expect(palette.declarationAttribute).toBe('data-surface-policy')
    expect(palette.declarationValue).toBe('fixed-light-print')
    expect(palette.families.sort()).toEqual(['neutral', 'white'])
    expect(palette.utilities.length).toBeGreaterThan(0)
    expect(palette.cssColourValues).toEqual(['white'])
  })

  it('the island passes: declaration exactly once, no artist-policy consumption of any kind, all paint inside the declared print palette', () => {
    const report = checkFixedLightPrintIsland({ entryModule: ONESHEET, palette })
    expect(report.violations).toEqual([])
    expect(report.ok).toBe(true)
    expect(report.declarationCount).toBe(1)
  })

  it('NON-VACUITY: the scanner really read class text — a non-empty literal corpus and a non-empty paint result', () => {
    const report = checkFixedLightPrintIsland({ entryModule: ONESHEET, palette })
    expect(report.literalCount).toBeGreaterThan(0)
    expect(report.paintUsages.length).toBeGreaterThan(0)
  })

  it('the island PERMITS white, because white paper is the correct paint for a printed document', () => {
    const report = checkFixedLightPrintIsland({ entryModule: ONESHEET, palette })
    expect(report.utilitiesFound).toContain('bg-white')
    expect(report.utilitiesFound).toContain('text-white')
    expect(report.familiesFound).toContain('white')
    expect(report.ok).toBe(true)
  })

  it('the measured paint census is 24 utilities — 22 neutral and 2 white — across exactly two families', () => {
    const report = checkFixedLightPrintIsland({ entryModule: ONESHEET, palette })
    expect(report.paintUsages).toHaveLength(24)
    expect(report.paintUsages.filter(p => p.family === 'neutral')).toHaveLength(22)
    expect(report.paintUsages.filter(p => p.family === 'white')).toHaveLength(2)
    expect(report.familiesFound).toEqual(['neutral', 'white'])
  })

  it('the one raw CSS colour is the @media print `background: white`, and it is declared', () => {
    const report = checkFixedLightPrintIsland({ entryModule: ONESHEET, palette })
    expect(report.cssColourDeclarations).toEqual([
      expect.objectContaining({ property: 'background', value: 'white' }),
    ])
  })

  it('the island carries no `.fnart-canon` and no `.fnart-legacy` marker — 42.4 applies none', () => {
    const report = checkFixedLightPrintIsland({ entryModule: ONESHEET, palette })
    expect(report.violations.join('\n')).not.toContain('ARTIST POLICY MARKER')
    expect(report.ok).toBe(true)
  })
})

describe('fixed-light print island — must-fail arms on throwaway fixtures', () => {
  const manifest = loadArtistRouteManifest()
  const palette = manifest.fixedThemePolicies['fixed-light-print']
  const REL = 'app/(artist)/vault/[projectId]/metadata/onesheet/page.tsx'

  const island = (inner: string, attr = ' data-surface-policy="fixed-light-print"') =>
    `export default function OneSheetPage() {
  return (
    <main${attr} className="onesheet bg-white p-10 text-neutral-900">
      <style>{\`@media print { body { background: white; } }\`}</style>
      ${inner}
    </main>
  )
}
`

  it('the fixture baseline passes, so each arm below isolates one change', () => {
    const { repoRoot, entryModule } = fixture('island-baseline', REL, island('<p className="text-neutral-500">x</p>'))
    const report = checkFixedLightPrintIsland({ entryModule, palette, repoRoot })
    expect(report.violations).toEqual([])
  })

  it('MUTATION 5a: adding a CANONICAL theme role to the island fails the guard, naming the utility', () => {
    const { repoRoot, entryModule } = fixture('island-canon', REL, island('<p className="text-theme-ink-2">x</p>'))
    const report = checkFixedLightPrintIsland({ entryModule, palette, repoRoot })
    expect(report.ok).toBe(false)
    expect(report.violations.join('\n')).toContain('ISLAND CARRIES A CANONICAL THEME ROLE')
    expect(report.violations.join('\n')).toContain('text-theme-ink-2')
  })

  it('MUTATION 5b: adding a LEGACY key to the island fails the guard, naming the utility', () => {
    const { repoRoot, entryModule } = fixture('island-legacy', REL, island('<p className="bg-card border-hairstrong">x</p>'))
    const report = checkFixedLightPrintIsland({ entryModule, palette, repoRoot })
    expect(report.ok).toBe(false)
    const text = report.violations.join('\n')
    expect(text).toContain('ISLAND CARRIES A LEGACY KEY')
    expect(text).toContain('bg-card')
    expect(text).toContain('border-hairstrong')
  })

  it('adding a d9 utility fails', () => {
    const { repoRoot, entryModule } = fixture('island-d9', REL, island('<p className="text-d9ink">x</p>'))
    const report = checkFixedLightPrintIsland({ entryModule, palette, repoRoot })
    expect(report.ok).toBe(false)
    expect(report.violations.join('\n')).toContain('ISLAND CARRIES A d9 UTILITY')
  })

  it('consuming a raw canonical CSS variable fails', () => {
    const { repoRoot, entryModule } = fixture(
      'island-var',
      REL,
      island('<p style={{ color: \'var(--ink-2)\' }}>x</p>')
    )
    const report = checkFixedLightPrintIsland({ entryModule, palette, repoRoot })
    expect(report.ok).toBe(false)
    expect(report.violations.join('\n')).toContain('ISLAND CONSUMES A RAW CSS VARIABLE')
  })

  it('planting an artist policy marker inside the island fails — a print surface is governed by neither policy', () => {
    const { repoRoot, entryModule } = fixture('island-marker', REL, island('<div className="fnart-canon">x</div>'))
    const report = checkFixedLightPrintIsland({ entryModule, palette, repoRoot })
    expect(report.ok).toBe(false)
    expect(report.violations.join('\n')).toContain('ISLAND CARRIES AN ARTIST POLICY MARKER')
  })

  it('an unclassified colour family fails, naming the family and the site', () => {
    const { repoRoot, entryModule } = fixture('island-family', REL, island('<p className="text-indigo-400">x</p>'))
    const report = checkFixedLightPrintIsland({ entryModule, palette, repoRoot })
    expect(report.ok).toBe(false)
    const text = report.violations.join('\n')
    expect(text).toContain('UNCLASSIFIED COLOUR FAMILY')
    expect(text).toContain('indigo')
  })

  it('a utility from a PERMITTED family that the palette does not enumerate still fails', () => {
    const { repoRoot, entryModule } = fixture('island-shade', REL, island('<p className="text-neutral-50">x</p>'))
    const report = checkFixedLightPrintIsland({ entryModule, palette, repoRoot })
    expect(report.ok).toBe(false)
    expect(report.violations.join('\n')).toContain('UNDECLARED PRINT UTILITY')
    expect(report.violations.join('\n')).toContain('text-neutral-50')
  })

  it('a raw CSS colour the palette does not enumerate fails', () => {
    const { repoRoot, entryModule } = fixture(
      'island-css',
      REL,
      `export default function OneSheetPage() {
  return (
    <main data-surface-policy="fixed-light-print" className="onesheet bg-white p-10 text-neutral-900">
      <style>{\`@media print { body { background: #0b0b0c; } }\`}</style>
    </main>
  )
}
`
    )
    const report = checkFixedLightPrintIsland({ entryModule, palette, repoRoot })
    expect(report.ok).toBe(false)
    expect(report.violations.join('\n')).toContain('UNDECLARED PRINT CSS COLOUR')
  })

  it('a missing declaration fails, and so does a second one', () => {
    const missing = fixture('island-nodecl', REL, island('<p className="text-neutral-500">x</p>', ''))
    const reportMissing = checkFixedLightPrintIsland({
      entryModule: missing.entryModule,
      palette,
      repoRoot: missing.repoRoot,
    })
    expect(reportMissing.ok).toBe(false)
    expect(reportMissing.violations.join('\n')).toContain('ISLAND DECLARATION COUNT')
    expect(reportMissing.violations.join('\n')).toContain('carries 0')

    const twice = fixture(
      'island-twodecl',
      REL,
      island('<p data-surface-policy="fixed-light-print" className="text-neutral-500">x</p>')
    )
    const reportTwice = checkFixedLightPrintIsland({
      entryModule: twice.entryModule,
      palette,
      repoRoot: twice.repoRoot,
    })
    expect(reportTwice.ok).toBe(false)
    expect(reportTwice.violations.join('\n')).toContain('carries 2')
  })

  it('a declaration with a drifted value fails, naming the unexpected value', () => {
    const { repoRoot, entryModule } = fixture(
      'island-valuedrift',
      REL,
      island('<p className="text-neutral-500">x</p>', ' data-surface-policy="canonical-dark"')
    )
    const report = checkFixedLightPrintIsland({ entryModule, palette, repoRoot })
    expect(report.ok).toBe(false)
    expect(report.violations.join('\n')).toContain('ISLAND DECLARATION VALUE DRIFT')
    expect(report.violations.join('\n')).toContain('"canonical-dark"')
  })

  it('COMMENT SAFETY: a comment naming a legacy key and a theme role does NOT trip the guard — comments are not literals', () => {
    const { repoRoot, entryModule } = fixture(
      'island-comment',
      REL,
      `// bg-card text-theme-ink-2 text-d9ink fnart-canon var(--ink)
/* bg-ink border-hairstrong text-indigo-400 */
export default function OneSheetPage() {
  return (
    <main data-surface-policy="fixed-light-print" className="onesheet bg-white p-10 text-neutral-900">
      <style>{\`@media print { body { background: white; } }\`}</style>
      <p className="text-neutral-500">x</p>
    </main>
  )
}
`
    )
    const report = checkFixedLightPrintIsland({ entryModule, palette, repoRoot })
    expect(report.violations).toEqual([])
    expect(report.ok).toBe(true)
  })
})
