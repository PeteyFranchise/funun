// ─── The artist route-surface partition (42.4) ──────────────────────────
//
// Enumerates tracked `app/(artist)/**/page.tsx` LIVE on every run and
// demands exact set equality with the committed manifest: no missing route,
// no stale row, no duplicate, exactly one classification per route, exactly
// one owner.
//
// NON-VACUITY FIRST: the enumerated population is asserted non-empty BEFORE
// any equality verdict is read. An empty `git ls-files` result equals an
// empty manifest trivially, and that is the exact shape of a check that
// prints green while testing nothing.
//
// Every must-fail arm below asserts its OWN reason string by identity
// (`toContain`), never a bare falsy verdict — a gate that fails for the
// wrong reason is a gate that will pass for the wrong reason. The arms
// mutate a deep clone of the loaded manifest, never the tracked file.
//
// Structural only: no jsdom import, direct or transitive.

import {
  enumerateTrackedArtistRoutePages,
  loadArtistRouteManifest,
  routeFromEntryModule,
  validateRoutePartition,
  FUTURE_BATCH_PHASES,
  type ArtistRouteManifest,
  type ArtistRouteRow,
} from '@/lib/tailwind-guard/artist-route-manifest'

const EXPECTED_POPULATION = 49

function clone(manifest: ArtistRouteManifest): ArtistRouteManifest {
  return JSON.parse(JSON.stringify(manifest)) as ArtistRouteManifest
}

function rowFor(manifest: ArtistRouteManifest, route: string): ArtistRouteRow {
  const row = manifest.routes.find(r => r.route === route)
  if (!row) throw new Error(`fixture error: the manifest has no row for ${route}`)
  return row
}

describe('artist route-surface manifest — the live partition', () => {
  const live = enumerateTrackedArtistRoutePages()
  const manifest = loadArtistRouteManifest()

  it('the enumerated population is non-empty, so a set-equality verdict means something', () => {
    expect(live.length).toBeGreaterThan(0)
    expect(live.length).toBe(EXPECTED_POPULATION)
  })

  it('every enumerated path really is a tracked artist route entry module', () => {
    for (const entryModule of live) {
      expect(entryModule.startsWith('app/(artist)/')).toBe(true)
      expect(entryModule.endsWith('/page.tsx')).toBe(true)
    }
  })

  it('exact set equality with the manifest: no missing route, no stale row, no duplicate, one classification and one owner each', () => {
    const result = validateRoutePartition({ trackedRoutePages: live, manifest })
    expect(result.violations).toEqual([])
    expect(result.ok).toBe(true)
    expect(result.enumeratedPopulation).toBe(EXPECTED_POPULATION)
    expect(result.manifestRowCount).toBe(EXPECTED_POPULATION)
  })

  it('the manifest is a partition: each entry module appears exactly once', () => {
    const seen = new Map<string, number>()
    for (const row of manifest.routes) seen.set(row.entryModule, (seen.get(row.entryModule) ?? 0) + 1)
    expect([...seen.values()].filter(n => n !== 1)).toEqual([])
    expect(seen.size).toBe(EXPECTED_POPULATION)
  })

  it('every rendered route names a future batch or a predicate version it is already closed under', () => {
    const renderedRows = manifest.routes.filter(r => r.classification === 'rendered')
    expect(renderedRows.length).toBeGreaterThan(0)
    for (const row of renderedRows) {
      const namesBatch = (FUTURE_BATCH_PHASES as readonly string[]).includes(row.owningPhase)
      const namesPredicate = row.closedUnderPredicate !== null
      // Named in the assertion so a failure reports WHICH route is undisposed.
      expect({ route: row.route, disposed: namesBatch || namesPredicate }).toEqual({
        route: row.route,
        disposed: true,
      })
    }
  })

  it('the classification census is 46 rendered / 2 redirect / 1 fixed-theme-island', () => {
    const census = {
      rendered: manifest.routes.filter(r => r.classification === 'rendered').length,
      redirect: manifest.routes.filter(r => r.classification === 'redirect').length,
      'fixed-theme-island': manifest.routes.filter(r => r.classification === 'fixed-theme-island').length,
    }
    expect(census).toEqual({ rendered: 46, redirect: 2, 'fixed-theme-island': 1 })
  })

  it('the ownership census assigns every route to exactly one phase, in the ruled batch sizes', () => {
    const byPhase: Record<string, number> = {}
    for (const row of manifest.routes) byPhase[row.owningPhase] = (byPhase[row.owningPhase] ?? 0) + 1
    expect(byPhase).toEqual({
      '42.2': 1,
      '42.3': 5,
      '42.4': 3,
      '42.5': 9,
      '42.6': 7,
      '42.7': 5,
      '42.8': 9,
      '42.9': 4,
      '42.10': 6,
    })
    const total = Object.values(byPhase).reduce((a, b) => a + b, 0)
    expect(total).toBe(EXPECTED_POPULATION)
  })

  it('42.4 owns exactly the three routes its own classification closes, and marks nothing', () => {
    const own = manifest.routes.filter(r => r.owningPhase === '42.4')
    expect(own.map(r => r.route).sort()).toEqual([
      '/network',
      '/split-sheets',
      '/vault/[projectId]/metadata/onesheet',
    ])
    for (const row of own) {
      expect(row.classification).not.toBe('rendered')
      expect(row.closureState).toBe('closed-by-classification')
      expect(row.closedUnderPredicate).toBeNull()
    }
  })

  it('no row claims V2 canonical-paint closure — 42.4 measures the V2 population and closes none of it', () => {
    for (const row of manifest.routes) {
      expect(row.closedUnderPredicate).not.toBe('V2')
    }
  })

  it('the six V1-closed routes are the 42.2 and 42.3 surfaces, each still requiring V2 and each still visual-pending', () => {
    const closed = manifest.routes.filter(r => r.closedUnderPredicate === 'V1')
    expect(closed.map(r => r.route).sort()).toEqual([
      '/collaborators',
      '/split-sheets/[id]',
      '/split-sheets/new',
      '/vault/[projectId]/metadata',
      '/vault/[projectId]/metadata/identifiers',
      '/vault/works/[workId]',
    ])
    for (const row of closed) {
      expect(row.requiredPredicate).toBe('V2')
      expect(row.closureState).toBe('closed-v1-visual-pending')
    }
  })

  it('the settings family takes the nested layout as its runtime boundary owner — shared chrome inside the claimed policy', () => {
    const settings = manifest.routes.filter(r => r.route.startsWith('/settings'))
    expect(settings).toHaveLength(6)
    for (const row of settings) {
      expect(row.boundaryOwner).toBe('nested-layout')
      expect(row.boundaryOwnerModule).toBe('app/(artist)/settings/layout.tsx')
      expect(row.owningPhase).toBe('42.10')
    }
  })

  it('no non-settings route claims a nested-layout boundary owner', () => {
    const nested = manifest.routes.filter(r => r.boundaryOwner === 'nested-layout')
    expect(nested.map(r => r.route).every(r => r.startsWith('/settings'))) .toBe(true)
  })

  it('each row`s declared route path is derivable from its own entry module', () => {
    for (const row of manifest.routes) {
      expect(routeFromEntryModule(row.entryModule)).toBe(row.route)
    }
  })

  it('both redirect rows record a literal destination and own no surface boundary', () => {
    const redirects = manifest.routes.filter(r => r.classification === 'redirect')
    expect(redirects.map(r => [r.route, r.redirectTarget]).sort()).toEqual([
      ['/network', '/green-room?view=network'],
      ['/split-sheets', '/contracts?view=split-sheets'],
    ])
    for (const row of redirects) {
      expect(row.boundaryOwner).toBe('none')
      expect(row.boundaryOwnerModule).toBeNull()
      expect(row.requiredPredicate).toBe('not-applicable')
    }
  })

  it('the one fixed-theme island names a policy the manifest actually declares', () => {
    const islands = manifest.routes.filter(r => r.classification === 'fixed-theme-island')
    expect(islands).toHaveLength(1)
    expect(islands[0].route).toBe('/vault/[projectId]/metadata/onesheet')
    expect(islands[0].fixedThemePolicyId).toBe('fixed-light-print')
    expect(Object.keys(manifest.fixedThemePolicies)).toContain('fixed-light-print')
  })
})

describe('artist route-surface partition — must-fail arms, each asserting its own reason', () => {
  const live = enumerateTrackedArtistRoutePages()
  const base = loadArtistRouteManifest()

  it('MUTATION 1: removing one route from the manifest fails the partition, naming the route', () => {
    const mutated = clone(base)
    const removed = rowFor(mutated, '/earnings')
    mutated.routes = mutated.routes.filter(r => r.route !== '/earnings')
    const result = validateRoutePartition({ trackedRoutePages: live, manifest: mutated })
    expect(result.ok).toBe(false)
    expect(result.violations.join('\n')).toContain(`MISSING ROW: ${removed.entryModule}`)
  })

  it('MUTATION 2: an artist page.tsx with no manifest row fails the partition, naming it', () => {
    const intruder = 'app/(artist)/this-route-has-no-row/page.tsx'
    const result = validateRoutePartition({
      trackedRoutePages: [...live, intruder].sort(),
      manifest: base,
    })
    expect(result.ok).toBe(false)
    expect(result.violations.join('\n')).toContain(`MISSING ROW: ${intruder}`)
  })

  it('MUTATION 6: assigning one rendered route to two batches fails the ownership partition, naming both phases', () => {
    const mutated = clone(base)
    const original = rowFor(mutated, '/earnings')
    mutated.routes.push({ ...original, owningPhase: '42.9' })
    const result = validateRoutePartition({ trackedRoutePages: live, manifest: mutated })
    expect(result.ok).toBe(false)
    const text = result.violations.join('\n')
    expect(text).toContain(`MULTIPLE OWNERS: ${original.entryModule} is assigned to 42.7 and 42.9`)
    expect(text).toContain(`DUPLICATE ROW: ${original.entryModule}`)
  })

  it('a stale row — a manifest row for a route that no longer exists — fails, naming it', () => {
    const mutated = clone(base)
    const ghost = rowFor(mutated, '/earnings')
    mutated.routes.push({
      ...ghost,
      route: '/retired-route',
      entryModule: 'app/(artist)/retired-route/page.tsx',
    })
    const result = validateRoutePartition({ trackedRoutePages: live, manifest: mutated })
    expect(result.ok).toBe(false)
    expect(result.violations.join('\n')).toContain('STALE ROW: app/(artist)/retired-route/page.tsx')
  })

  it('a rendered route that names neither a future batch nor a closed predicate fails', () => {
    const mutated = clone(base)
    const row = rowFor(mutated, '/earnings')
    row.owningPhase = '42.4'
    const result = validateRoutePartition({ trackedRoutePages: live, manifest: mutated })
    expect(result.ok).toBe(false)
    expect(result.violations.join('\n')).toContain(`UNDISPOSED RENDERED ROUTE: ${row.entryModule}`)
  })

  it('a redirect row whose target is erased fails, and so does one that claims a surface boundary', () => {
    const mutated = clone(base)
    const row = rowFor(mutated, '/network')
    row.redirectTarget = null
    row.boundaryOwner = 'page'
    row.boundaryOwnerModule = row.entryModule
    const result = validateRoutePartition({ trackedRoutePages: live, manifest: mutated })
    expect(result.ok).toBe(false)
    const text = result.violations.join('\n')
    expect(text).toContain(`REDIRECT WITHOUT TARGET: ${row.entryModule}`)
    expect(text).toContain(`REDIRECT WITH A BOUNDARY OWNER: ${row.entryModule}`)
  })

  it('an island naming a policy the manifest does not declare fails, naming the policy', () => {
    const mutated = clone(base)
    const row = rowFor(mutated, '/vault/[projectId]/metadata/onesheet')
    row.fixedThemePolicyId = 'fixed-light-dark-somehow'
    const result = validateRoutePartition({ trackedRoutePages: live, manifest: mutated })
    expect(result.ok).toBe(false)
    expect(result.violations.join('\n')).toContain(
      `UNDECLARED FIXED-THEME POLICY: ${row.entryModule} names policy "fixed-light-dark-somehow"`
    )
  })

  it('a row owned by a phase id that does not exist fails rather than being read as a decision', () => {
    const mutated = clone(base)
    const row = rowFor(mutated, '/earnings')
    row.owningPhase = '42.70'
    const result = validateRoutePartition({ trackedRoutePages: live, manifest: mutated })
    expect(result.ok).toBe(false)
    expect(result.violations.join('\n')).toContain(`UNKNOWN OWNING PHASE: ${row.entryModule} is assigned to "42.70"`)
  })

  it('a row claiming closure with no predicate named fails', () => {
    const mutated = clone(base)
    const row = rowFor(mutated, '/earnings')
    row.closureState = 'closed-v1'
    const result = validateRoutePartition({ trackedRoutePages: live, manifest: mutated })
    expect(result.ok).toBe(false)
    expect(result.violations.join('\n')).toContain(`CLOSURE WITHOUT A PREDICATE: ${row.entryModule}`)
  })

  it('THE NON-VACUITY ARM: an empty enumerated population is refused outright, never reported as a passing equality', () => {
    const result = validateRoutePartition({ trackedRoutePages: [], manifest: { ...base, routes: [] } })
    expect(result.ok).toBe(false)
    expect(result.enumeratedPopulation).toBe(0)
    expect(result.violations.join('\n')).toContain('EMPTY POPULATION')
  })
})
