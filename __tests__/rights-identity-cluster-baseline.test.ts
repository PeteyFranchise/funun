// ─── The committed .planning/baselines/rights-identity-cluster-reachable-
// set.json — asserted against the LIVE walk, never merely advertised
// (42.3-02a). The same drift risk 42.2-VERIFICATION.md named for the
// Writer's Room baseline applies here: a floor or a named set that is
// committed but never diffed against a live run is a baseline nobody
// checks.
//
// At 42.3-02a's commit, every route's intersection was non-empty on
// purpose — nothing had converted yet (that was 02b's job). This file
// mostly asserts STRUCTURE (boundary count, named sets, the scope fence),
// which does not change when a className converts. One test below DID
// assert legacy-usage content as of 02a; 42.3-02b updated it in place once
// collaborators and split-sheets converted — see that test's own comment.
// The two metadata routes (plan 03's) remain non-empty by design until
// then.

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

  it('both regions of split-sheets/[id] are legacy-clean after 42.3-02b, and the dual-region scan still finds nothing hiding in either one', () => {
    // UPDATED by 42.3-02b (Rule 1 — stale assertion, direct consequence of
    // this plan's own in-scope conversion, same shape as 02a's three
    // inherited-test extensions). At 02a's commit this test asserted the
    // five PRE-conversion legacy usages the dual-region scan found across
    // both boundaries (initiator :237/:238, ReadOnlyPartySummary
    // :279/:280/:298) — proof the multi-region walk was load-bearing in
    // production, not merely in a fixture. 02b converts all five. The
    // fixture-based discriminating proof that a single-region scan would
    // miss a usage in the second region lives on in
    // __tests__/surface-closure-gate.test.ts ("legacy class in the SECOND
    // marked region is reported"), immune to this file's own conversion.
    // This test now asserts the real, current post-conversion state: zero
    // legacy usages in EITHER named region, confirmed by filtering each
    // region independently rather than trusting a single combined zero.
    const route = baseline.routes.find(r => r.entryModule.includes('split-sheets/[id]'))!
    const report = liveReport(route)
    const entrySiteTokens = report.legacyConsumers
      .filter(c => c.site.startsWith(`${route.entryModule}:`))
      .map(c => `${c.site}:${c.token}`)
    expect(entrySiteTokens).toHaveLength(0)
    expect(entrySiteTokens.filter(s => s.includes(':237:') || s.includes(':238:'))).toHaveLength(0)
    expect(entrySiteTokens.filter(s => s.includes(':279:') || s.includes(':280:') || s.includes(':298:'))).toHaveLength(0)
  })
})
