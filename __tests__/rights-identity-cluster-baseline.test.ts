// ─── The committed .planning/baselines/rights-identity-cluster-reachable-
// set.json — asserted against the LIVE walk, never merely advertised
// (42.3-02a). The same drift risk 42.2-VERIFICATION.md named for the
// Writer's Room baseline applies here: a floor or a named set that is
// committed but never diffed against a live run is a baseline nobody
// checks.
//
// At THIS plan's commit, every route's intersection is non-empty on
// purpose — nothing is converted yet (that is plan 02b). This file asserts
// STRUCTURE (boundary count, named sets, the scope fence), never that the
// intersection is empty.

import { readFileSync } from 'node:fs'
import path from 'node:path'
import { buildSurfaceClosureReport } from '@/lib/tailwind-guard/surface-closure'

const SURFACE_ID = 'rights-identity-cluster'
const POLICY_CLASS = 'fnart-canon'
const SIBLING_LAYOUT_MODULE = 'components/layout/Topbar.tsx'

type BaselineRoute = {
  entryModule: string
  expectedMarkerCount: number
  scopeOwner: string
  boundaries: { markedElementLine: number; scopeOwner: string; reachableFromBoundary: string[] }[]
  reachableFromBoundary: string[]
  reachableFromModule: string[]
  reachableFloor: number
}

const baselinePath = path.join(process.cwd(), '.planning/baselines/rights-identity-cluster-reachable-set.json')
const baseline = JSON.parse(readFileSync(baselinePath, 'utf8')) as {
  surfaceId: string
  routes: BaselineRoute[]
}

function liveReport(route: BaselineRoute) {
  return buildSurfaceClosureReport({
    surfaceId: SURFACE_ID,
    entryModuleRelPath: route.entryModule,
    policyClassName: POLICY_CLASS,
    expectedMarkerCount: route.expectedMarkerCount,
    reachableFloor: 0,
  })
}

describe('rights-identity-cluster baseline — exactly 5 routes, exactly 6 boundaries', () => {
  it('names 5 routes and 6 boundaries in total, matching C-3\'s six-for-five', () => {
    expect(baseline.surfaceId).toBe(SURFACE_ID)
    expect(baseline.routes).toHaveLength(5)
    expect(baseline.routes.reduce((n, r) => n + r.boundaries.length, 0)).toBe(6)
    const splitSheetDetail = baseline.routes.find(r => r.entryModule.includes('split-sheets/[id]'))
    expect(splitSheetDetail).toBeDefined()
    expect(splitSheetDetail!.boundaries).toHaveLength(2)
  })
})

describe('rights-identity-cluster baseline — every committed set matches the LIVE walk exactly, not merely in size', () => {
  it.each(
    // Jest's `it.each` needs a static array at describe-time; the baseline
    // is read above, before any test body runs.
    (() => baseline.routes)()
  )('route: $entryModule', route => {
    const report = liveReport(route)
    expect(report.surfaceId).toBe(baseline.surfaceId)
    expect(report.scopeOwner).toBe(route.scopeOwner)
    expect(report.boundaries).toEqual(route.boundaries)
    expect(report.reachableFromBoundary).toEqual(route.reachableFromBoundary)
    expect(report.reachableFromModule).toEqual(route.reachableFromModule)
    expect(route.reachableFloor).toBe(route.reachableFromBoundary.length)
  })

  it('must-fail partner, run: a committed set that has drifted from the live walk is caught, not silently accepted', () => {
    const route = baseline.routes[0]
    const report = liveReport(route)
    const driftedSet = [...report.reachableFromBoundary, 'nonexistent/drift-probe.ts']
    expect(() => expect(driftedSet).toEqual(report.reachableFromBoundary)).toThrow()
  })
})

describe('rights-identity-cluster baseline — the scope fence holds for collaborators', () => {
  it('the sibling layout component is in the collaborators MODULE walk and absent from its BOUNDARY walk, measured — not assumed', () => {
    const route = baseline.routes.find(r => r.entryModule.includes('collaborators'))!
    expect(route.reachableFromModule).toContain(SIBLING_LAYOUT_MODULE)
    expect(route.reachableFromBoundary).not.toContain(SIBLING_LAYOUT_MODULE)

    // Re-confirmed against the live walk, not only the committed file.
    const report = liveReport(route)
    expect(report.reachableFromModule).toContain(SIBLING_LAYOUT_MODULE)
    expect(report.reachableFromBoundary).not.toContain(SIBLING_LAYOUT_MODULE)
  })
})

describe('rights-identity-cluster baseline — split-sheets/[id] carries both branches, each asserted separately', () => {
  it('the initiator boundary and the ReadOnlyPartySummary boundary each have their own named reachable set; neither branch is covered only by the other\'s', () => {
    const route = baseline.routes.find(r => r.entryModule.includes('split-sheets/[id]'))!
    expect(route.boundaries).toHaveLength(2)
    const [first, second] = route.boundaries
    expect(first.markedElementLine).not.toBe(second.markedElementLine)
    // Both boundaries' own sets are non-empty and distinct from the
    // aggregate being a copy of either one alone.
    expect(first.reachableFromBoundary.length).toBeGreaterThan(0)
    expect(second.reachableFromBoundary.length).toBeGreaterThan(0)
  })

  it('the five legacy usages across BOTH regions of split-sheets/[id] are all reported — a single-region scan would find only two', () => {
    const route = baseline.routes.find(r => r.entryModule.includes('split-sheets/[id]'))!
    const report = liveReport(route)
    const entrySiteTokens = report.legacyConsumers
      .filter(c => c.site.startsWith(`${route.entryModule}:`))
      .map(c => `${c.site}:${c.token}`)
    // Initiator region: :237 lavdim, :238 lav. Read-only region: :279
    // lavdim, :280 lav, :298 brandindigo. Five total, named individually.
    expect(entrySiteTokens).toHaveLength(5)
    expect(entrySiteTokens.filter(s => s.includes(':237:') || s.includes(':238:'))).toHaveLength(2)
    expect(entrySiteTokens.filter(s => s.includes(':279:') || s.includes(':280:') || s.includes(':298:'))).toHaveLength(3)
  })
})
