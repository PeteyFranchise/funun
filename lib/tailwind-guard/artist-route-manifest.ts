// ─── The artist route-surface manifest (42.4) ───────────────────────────
//
// A NEW artifact. Deliberately NOT `.planning/baselines/route-policy.json`,
// which records computed token-policy VALUES (policy × role × computed
// colour × scope verdict) and answers a different question entirely.
//
// WHAT THIS ANSWERS: for each tracked `app/(artist)/**/page.tsx`, what kind
// of surface is it, which phase owns it, which module owns its runtime
// boundary, which predicate version its closure must satisfy, and — for the
// two non-rendering redirects and the one fixed-light print island — the
// literal fact a drift guard must keep re-proving.
//
// WHAT THIS DOES NOT CLAIM: no row here asserts that any route has been
// painted, converted, marked, or closed beyond the `closureState` it names.
// Phase 42.4 converts nothing and applies no `.fnart-canon`/`.fnart-legacy`
// marker. `closureState: "open"` is the honest state of 40 of the 49 rows.
//
// NON-VACUITY: `validateRoutePartition` refuses to report a passing set
// equality over an empty enumerated population. An empty `git ls-files`
// result trivially equals an empty manifest, and that is the exact shape of
// a structurally-green check.

import { readFileSync } from 'node:fs'
import path from 'node:path'
import { trackedFiles } from './surface-closure'

export const ARTIST_ROUTE_MANIFEST_PATH = '.planning/baselines/artist-route-surface-policy.json'

/** The route group whose pages this manifest partitions. */
export const ARTIST_ROUTE_PREFIX = 'app/(artist)/'

export const ROUTE_CLASSIFICATIONS = ['rendered', 'redirect', 'fixed-theme-island'] as const
export type RouteClassification = (typeof ROUTE_CLASSIFICATIONS)[number]

export const BOUNDARY_OWNERS = ['page', 'nested-layout', 'root-layout', 'none'] as const
export type BoundaryOwner = (typeof BOUNDARY_OWNERS)[number]

export const PREDICATE_VERSIONS = ['V1', 'V2', 'not-applicable'] as const
export type PredicateVersion = (typeof PREDICATE_VERSIONS)[number]

export const CLOSURE_STATES = [
  'closed-v1-visual-pending',
  'closed-v1',
  'closed-by-classification',
  'open',
] as const
export type ClosureState = (typeof CLOSURE_STATES)[number]

/** Every phase id a row may name as its owner. A route owned by a phase
 * that is not in this list is a typo, not a decision. */
export const KNOWN_OWNING_PHASES = [
  '42.2',
  '42.3',
  '42.4',
  '42.5',
  '42.6',
  '42.7',
  '42.8',
  '42.9',
  '42.10',
] as const
export type OwningPhase = (typeof KNOWN_OWNING_PHASES)[number]

/** Phases that have not executed yet — a `rendered` row must name one of
 * these as a FUTURE batch unless it is already closed under a predicate. */
export const FUTURE_BATCH_PHASES = ['42.5', '42.6', '42.7', '42.8', '42.9', '42.10'] as const

export type ArtistRouteRow = {
  /** URL path of the route, `[param]` segments intact. */
  route: string
  /** Tracked repo-relative path of the route entry module. */
  entryModule: string
  classification: RouteClassification
  owningPhase: string
  /** Which module owns the route's own visible content boundary. The artist
   * shell (`app/(artist)/layout.tsx`) is an ancestor of all 49 and is
   * 42.11's scope — it is named here only where it is the SOLE owner. */
  boundaryOwner: BoundaryOwner
  boundaryOwnerModule: string | null
  /** Predicate version this route's FINAL closure must satisfy. */
  requiredPredicate: PredicateVersion
  /** Predicate version already proved, if any. */
  closedUnderPredicate: 'V1' | null
  closureState: ClosureState
  /** Literal first argument of the route's `redirect()` call. */
  redirectTarget: string | null
  fixedThemePolicyId: string | null
  notes: string
}

export type PrintPalette = {
  /** Stable declaration the island's outermost rendered element carries. */
  declarationAttribute: string
  declarationValue: string
  /** Every colour FAMILY the island is permitted to paint with. */
  families: string[]
  /** Every colour UTILITY the island is permitted to carry, enumerated from
   * the real source rather than implied by the families. */
  utilities: string[]
  /** Raw CSS colour values permitted in the island's own `<style>` block. */
  cssColourValues: string[]
  rationale: string
}

export type ArtistRouteManifest = {
  artifact: string
  version: number
  generatedForPhase: string
  predicateVersions: Record<string, string>
  fixedThemePolicies: Record<string, PrintPalette>
  routes: ArtistRouteRow[]
}

export function loadArtistRouteManifest(repoRoot: string = process.cwd()): ArtistRouteManifest {
  const abs = path.join(repoRoot, ARTIST_ROUTE_MANIFEST_PATH)
  return JSON.parse(readFileSync(abs, 'utf8')) as ArtistRouteManifest
}

/** Tracked `app/(artist)/**\/page.tsx`, re-derived live from `git ls-files`
 * on every call — never a committed list. Sorted for stable diffs. */
export function enumerateTrackedArtistRoutePages(repoRoot: string = process.cwd()): string[] {
  return [...trackedFiles(repoRoot, true)]
    .filter(f => f.startsWith(ARTIST_ROUTE_PREFIX) && f.endsWith('/page.tsx'))
    .sort()
}

/** `app/(artist)/vault/[projectId]/rights/page.tsx` -> `/vault/[projectId]/rights`.
 * The route group segment `(artist)` is not part of the URL. */
export function routeFromEntryModule(entryModule: string): string {
  const inner = entryModule.slice(ARTIST_ROUTE_PREFIX.length).replace(/\/page\.tsx$/, '')
  return inner === '' ? '/' : `/${inner}`
}

export type PartitionResult = {
  ok: boolean
  /** Size of the live enumeration. Asserted non-empty before any equality
   * verdict is accepted. */
  enumeratedPopulation: number
  manifestRowCount: number
  violations: string[]
}

/**
 * Exact set equality between the live route enumeration and the manifest,
 * plus per-row coherence. Every violation string NAMES the route it is
 * about, so a must-fail arm can assert its own reason by identity instead
 * of on a bare falsy verdict.
 */
export function validateRoutePartition(options: {
  trackedRoutePages: readonly string[]
  manifest: ArtistRouteManifest
}): PartitionResult {
  const { trackedRoutePages, manifest } = options
  const violations: string[] = []
  const rows = manifest.routes

  if (trackedRoutePages.length === 0) {
    violations.push(
      'EMPTY POPULATION: the live enumeration of tracked app/(artist)/**/page.tsx returned zero routes; no set-equality verdict may be accepted over an empty population'
    )
    return {
      ok: false,
      enumeratedPopulation: 0,
      manifestRowCount: rows.length,
      violations,
    }
  }

  // ── Duplicates, and the double-assignment case specifically ──────────
  const byModule = new Map<string, ArtistRouteRow[]>()
  for (const row of rows) {
    const existing = byModule.get(row.entryModule)
    if (existing) existing.push(row)
    else byModule.set(row.entryModule, [row])
  }
  for (const [entryModule, group] of byModule) {
    if (group.length < 2) continue
    violations.push(`DUPLICATE ROW: ${entryModule} appears ${group.length} times in the manifest`)
    const phases = [...new Set(group.map(r => r.owningPhase))].sort()
    if (phases.length > 1) {
      violations.push(`MULTIPLE OWNERS: ${entryModule} is assigned to ${phases.join(' and ')}; exactly one owning phase is required`)
    }
    const classes = [...new Set(group.map(r => r.classification))].sort()
    if (classes.length > 1) {
      violations.push(`MULTIPLE CLASSIFICATIONS: ${entryModule} is classified ${classes.join(' and ')}; exactly one classification is required`)
    }
  }

  // ── Exact set equality ────────────────────────────────────────────────
  const tracked = new Set(trackedRoutePages)
  for (const entryModule of tracked) {
    if (!byModule.has(entryModule)) {
      violations.push(`MISSING ROW: ${entryModule} is a tracked artist route page with no manifest row`)
    }
  }
  for (const entryModule of byModule.keys()) {
    if (!tracked.has(entryModule)) {
      violations.push(`STALE ROW: ${entryModule} has a manifest row but is not a tracked artist route page`)
    }
  }

  // ── Per-row coherence ─────────────────────────────────────────────────
  for (const row of rows) {
    const id = row.entryModule

    if (!(ROUTE_CLASSIFICATIONS as readonly string[]).includes(row.classification)) {
      violations.push(`INVALID CLASSIFICATION: ${id} declares ${JSON.stringify(row.classification)}`)
    }
    if (!(BOUNDARY_OWNERS as readonly string[]).includes(row.boundaryOwner)) {
      violations.push(`INVALID BOUNDARY OWNER: ${id} declares ${JSON.stringify(row.boundaryOwner)}`)
    }
    if (!(PREDICATE_VERSIONS as readonly string[]).includes(row.requiredPredicate)) {
      violations.push(`INVALID PREDICATE VERSION: ${id} declares ${JSON.stringify(row.requiredPredicate)}`)
    }
    if (!(CLOSURE_STATES as readonly string[]).includes(row.closureState)) {
      violations.push(`INVALID CLOSURE STATE: ${id} declares ${JSON.stringify(row.closureState)}`)
    }
    if (!(KNOWN_OWNING_PHASES as readonly string[]).includes(row.owningPhase)) {
      violations.push(`UNKNOWN OWNING PHASE: ${id} is assigned to ${JSON.stringify(row.owningPhase)}, which is not a known phase id`)
    }
    if (routeFromEntryModule(row.entryModule) !== row.route) {
      violations.push(
        `ROUTE PATH MISMATCH: ${id} declares route ${JSON.stringify(row.route)} but its entry module derives ${JSON.stringify(routeFromEntryModule(row.entryModule))}`
      )
    }

    // Every rendered route must name a future batch OR a predicate version
    // it is already closed under. Neither is satisfiable by silence.
    if (row.classification === 'rendered') {
      const namesFutureBatch = (FUTURE_BATCH_PHASES as readonly string[]).includes(row.owningPhase)
      const namesClosedPredicate = row.closedUnderPredicate !== null
      if (!namesFutureBatch && !namesClosedPredicate) {
        violations.push(
          `UNDISPOSED RENDERED ROUTE: ${id} names neither a future migration batch (${FUTURE_BATCH_PHASES.join(', ')}) nor a predicate version it is already closed under`
        )
      }
      if (row.redirectTarget !== null) {
        violations.push(`RENDERED ROUTE WITH REDIRECT TARGET: ${id} is classified rendered but declares redirectTarget ${JSON.stringify(row.redirectTarget)}`)
      }
      if (row.fixedThemePolicyId !== null) {
        violations.push(`RENDERED ROUTE WITH FIXED-THEME POLICY: ${id} is classified rendered but declares fixedThemePolicyId ${JSON.stringify(row.fixedThemePolicyId)}`)
      }
    }

    if (row.classification === 'redirect') {
      if (row.redirectTarget === null || row.redirectTarget.length === 0) {
        violations.push(`REDIRECT WITHOUT TARGET: ${id} is classified redirect but declares no redirectTarget`)
      }
      if (row.boundaryOwner !== 'none') {
        violations.push(`REDIRECT WITH A BOUNDARY OWNER: ${id} declares boundaryOwner ${JSON.stringify(row.boundaryOwner)}; a non-rendering route owns no surface boundary`)
      }
      if (row.requiredPredicate !== 'not-applicable') {
        violations.push(`REDIRECT WITH A PAINT PREDICATE: ${id} declares requiredPredicate ${JSON.stringify(row.requiredPredicate)}; a non-rendering route paints nothing`)
      }
    }

    if (row.classification === 'fixed-theme-island') {
      if (row.fixedThemePolicyId === null) {
        violations.push(`ISLAND WITHOUT A POLICY ID: ${id} is classified fixed-theme-island but declares no fixedThemePolicyId`)
      } else if (!Object.prototype.hasOwnProperty.call(manifest.fixedThemePolicies, row.fixedThemePolicyId)) {
        violations.push(`UNDECLARED FIXED-THEME POLICY: ${id} names policy ${JSON.stringify(row.fixedThemePolicyId)}, which the manifest does not declare`)
      }
    }

    if (row.classification !== 'redirect' && row.redirectTarget !== null) {
      violations.push(`NON-REDIRECT WITH TARGET: ${id} declares a redirectTarget while classified ${row.classification}`)
    }

    if (row.boundaryOwner === 'none' && row.classification !== 'redirect') {
      violations.push(`UNOWNED RENDERED SURFACE: ${id} renders but declares boundaryOwner "none"`)
    }
    if (row.boundaryOwner !== 'none' && row.boundaryOwnerModule === null) {
      violations.push(`BOUNDARY OWNER WITHOUT A MODULE: ${id} declares boundaryOwner ${JSON.stringify(row.boundaryOwner)} but names no module`)
    }
    if (row.boundaryOwner === 'page' && row.boundaryOwnerModule !== row.entryModule) {
      violations.push(
        `PAGE BOUNDARY OWNER MISMATCH: ${id} declares boundaryOwner "page" but names ${JSON.stringify(row.boundaryOwnerModule)} as the owning module`
      )
    }

    if (row.closedUnderPredicate !== null && row.closureState === 'open') {
      violations.push(`CONTRADICTORY CLOSURE: ${id} claims closure under ${row.closedUnderPredicate} while its closureState is "open"`)
    }
    if (row.closedUnderPredicate === null && row.closureState.startsWith('closed-v1')) {
      violations.push(`CLOSURE WITHOUT A PREDICATE: ${id} declares closureState ${JSON.stringify(row.closureState)} but names no predicate it closed under`)
    }
  }

  return {
    ok: violations.length === 0,
    enumeratedPopulation: trackedRoutePages.length,
    manifestRowCount: rows.length,
    violations,
  }
}
