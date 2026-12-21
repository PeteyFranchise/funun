// ─── Build .planning/baselines/artist-route-surface-policy.json (42.4) ──
//
// The ownership table below is a DECISION, not a derivation — it records
// the ruling's partition of the artist surface into one closed-under-V1
// set, seven future batches, and the three routes 42.4's own
// classification closes. Everything else in the emitted manifest is
// re-derived live from `git ls-files` on every run.
//
// The script REFUSES to write if the decision table and the live tree
// disagree in either direction. A route added to `app/(artist)` with no
// decision row, or a decision row for a route that no longer exists, is a
// hard stop here and a failing partition test there.
//
//   npx tsx scripts/build-artist-route-manifest.ts
//
// 42.4 CONVERTS NOTHING. No row below asserts that any surface has been
// painted, marked or closed beyond the `closureState` it names, and 40 of
// the 49 rows name "open".

import { writeFileSync } from 'node:fs'
import path from 'node:path'
import {
  ARTIST_ROUTE_MANIFEST_PATH,
  enumerateTrackedArtistRoutePages,
  routeFromEntryModule,
  validateRoutePartition,
  type ArtistRouteManifest,
  type ArtistRouteRow,
  type BoundaryOwner,
  type ClosureState,
  type PredicateVersion,
  type RouteClassification,
} from '../lib/tailwind-guard/artist-route-manifest'

const REPO_ROOT = process.cwd()

const SETTINGS_LAYOUT = 'app/(artist)/settings/layout.tsx'

type Decision = {
  classification: RouteClassification
  owningPhase: string
  boundaryOwner: BoundaryOwner
  boundaryOwnerModule?: string
  requiredPredicate: PredicateVersion
  closedUnderPredicate: 'V1' | null
  closureState: ClosureState
  redirectTarget?: string
  fixedThemePolicyId?: string
  notes: string
}

function rendered(owningPhase: string, notes: string): Decision {
  return {
    classification: 'rendered',
    owningPhase,
    boundaryOwner: 'page',
    requiredPredicate: 'V2',
    closedUnderPredicate: null,
    closureState: 'open',
    notes,
  }
}

function closedV1(owningPhase: string, notes: string): Decision {
  return {
    classification: 'rendered',
    owningPhase,
    boundaryOwner: 'page',
    requiredPredicate: 'V2',
    closedUnderPredicate: 'V1',
    closureState: 'closed-v1-visual-pending',
    notes,
  }
}

function settingsRoute(notes: string): Decision {
  return {
    classification: 'rendered',
    owningPhase: '42.10',
    boundaryOwner: 'nested-layout',
    boundaryOwnerModule: SETTINGS_LAYOUT,
    requiredPredicate: 'V2',
    closedUnderPredicate: null,
    closureState: 'open',
    notes,
  }
}

function redirectRoute(target: string, notes: string): Decision {
  return {
    classification: 'redirect',
    owningPhase: '42.4',
    boundaryOwner: 'none',
    requiredPredicate: 'not-applicable',
    closedUnderPredicate: null,
    closureState: 'closed-by-classification',
    redirectTarget: target,
    notes,
  }
}

const V1_CLOSED_NOTE_423 =
  '42.3 proved V1 legacy-key closure for this surface; its owner visual gate is still pending and it has NOT claimed V2 canonical-paint closure.'
const V1_CLOSED_NOTE_422 =
  '42.2 proved V1 legacy-key closure for this surface; its owner visual gate is still pending and it has NOT claimed V2 canonical-paint closure.'

const BATCH_NOTE: Record<string, string> = {
  '42.5': 'Vault foundation and project setup batch. Marker and paint conversion land with 42.5.',
  '42.6': 'Vault playback, readiness and delivery batch. Marker and paint conversion land with 42.6.',
  '42.7': 'Contracts, rights and earnings batch. Marker and paint conversion land with 42.7.',
  '42.8': 'Network, ideas and opportunities batch. Marker and paint conversion land with 42.8.',
  '42.9': 'Launch, benchmarks and curation batch. Marker and paint conversion land with 42.9.',
}

/** Keyed by URL route path, exactly as `routeFromEntryModule` derives it. */
const DECISIONS: Record<string, Decision> = {
  // ── Closed under V1 already (6) ─────────────────────────────────────
  '/collaborators': closedV1('42.3', V1_CLOSED_NOTE_423),
  '/split-sheets/new': closedV1('42.3', V1_CLOSED_NOTE_423),
  '/split-sheets/[id]': closedV1('42.3', V1_CLOSED_NOTE_423),
  '/vault/[projectId]/metadata': closedV1('42.3', V1_CLOSED_NOTE_423),
  '/vault/[projectId]/metadata/identifiers': closedV1('42.3', V1_CLOSED_NOTE_423),
  '/vault/works/[workId]': closedV1('42.2', V1_CLOSED_NOTE_422),

  // ── 42.5 — vault foundation and project setup (9) ───────────────────
  '/vault': rendered('42.5', `${BATCH_NOTE['42.5']} Forced grouping with /dashboard via SharedProjectBadge.tsx and VaultProjectCard.tsx.`),
  '/dashboard': rendered('42.5', `${BATCH_NOTE['42.5']} Forced grouping with /vault via SharedProjectBadge.tsx and VaultProjectCard.tsx.`),
  '/vault/new/song': rendered('42.5', BATCH_NOTE['42.5']),
  '/vault/[projectId]': rendered('42.5', BATCH_NOTE['42.5']),
  '/vault/[projectId]/documents': rendered('42.5', BATCH_NOTE['42.5']),
  '/vault/[projectId]/rights': rendered(
    '42.5',
    `${BATCH_NOTE['42.5']} One of the seven former 42.4 "canonical-dark candidates": zero theme-* and zero d9* consumers, so a marker here would change nothing observable. Moved to the batch that owns its neighbours.`
  ),
  '/vault/new': rendered(
    '42.5',
    `${BATCH_NOTE['42.5']} Former 42.4 candidate; zero theme-* and zero d9* consumers.`
  ),
  '/vault/[projectId]/metadata/cwr': rendered(
    '42.5',
    `${BATCH_NOTE['42.5']} Former 42.4 candidate; zero theme-* and zero d9* consumers.`
  ),
  '/vault/[projectId]/metadata/registrations': rendered(
    '42.5',
    `${BATCH_NOTE['42.5']} Former 42.4 candidate; zero theme-* and zero d9* consumers.`
  ),

  // ── 42.6 — vault playback, readiness and delivery (7) ────────────────
  '/vault/producer-inbox': rendered('42.6', BATCH_NOTE['42.6']),
  '/vault/[projectId]/play': rendered('42.6', BATCH_NOTE['42.6']),
  '/vault/[projectId]/readiness': rendered('42.6', BATCH_NOTE['42.6']),
  '/vault/[projectId]/pitch': rendered('42.6', `${BATCH_NOTE['42.6']} Forced grouping with /tools/pitchplug via PitchCard.tsx and PitchPlugForm.tsx.`),
  '/tools/pitchplug': rendered('42.6', `${BATCH_NOTE['42.6']} Forced grouping with /vault/[projectId]/pitch via PitchCard.tsx and PitchPlugForm.tsx.`),
  '/sync-library': rendered('42.6', BATCH_NOTE['42.6']),
  '/sync-library/agreement': rendered(
    '42.6',
    `${BATCH_NOTE['42.6']} Former 42.4 candidate; zero theme-* and zero d9* consumers.`
  ),

  // ── 42.7 — contracts, rights and earnings (5) ────────────────────────
  '/contracts': rendered('42.7', BATCH_NOTE['42.7']),
  '/coach': rendered('42.7', BATCH_NOTE['42.7']),
  '/earnings': rendered('42.7', BATCH_NOTE['42.7']),
  '/split-sheets/[id]/attach': rendered('42.7', BATCH_NOTE['42.7']),
  '/deals': rendered(
    '42.7',
    `${BATCH_NOTE['42.7']} THE POSITIVE CONTROL for the AST-backed redirect guard: this route imports \`redirect\` from next/navigation for its auth guard and then renders a 125-line server component. An import-based redirect detector mis-sorts it; the guard must classify it "rendered".`
  ),

  // ── 42.8 — network, ideas and opportunities (9) ──────────────────────
  '/messages': rendered('42.8', `${BATCH_NOTE['42.8']} Forced grouping with /ideas via QuickIdeaCapture.tsx.`),
  '/ideas': rendered('42.8', `${BATCH_NOTE['42.8']} Forced grouping with /messages via QuickIdeaCapture.tsx.`),
  '/ideas/join/[token]': rendered('42.8', BATCH_NOTE['42.8']),
  '/antenna': rendered('42.8', BATCH_NOTE['42.8']),
  '/antenna/[opportunityId]': rendered('42.8', BATCH_NOTE['42.8']),
  '/opportunities/new': rendered('42.8', BATCH_NOTE['42.8']),
  '/opportunities': rendered('42.8', BATCH_NOTE['42.8']),
  '/opportunities/[opportunityId]': rendered('42.8', BATCH_NOTE['42.8']),
  '/green-room': rendered('42.8', `${BATCH_NOTE['42.8']} Destination of /network's compatibility redirect.`),

  // ── 42.9 — launch, benchmarks and curation (4) ───────────────────────
  '/launchpad/[projectId]': rendered('42.9', `${BATCH_NOTE['42.9']} Forced grouping with /curators via CuratorCard.tsx.`),
  '/launchpad': rendered('42.9', BATCH_NOTE['42.9']),
  '/benchmarks': rendered('42.9', BATCH_NOTE['42.9']),
  '/curators': rendered('42.9', `${BATCH_NOTE['42.9']} Forced grouping with /launchpad/[projectId] via CuratorCard.tsx.`),

  // ── 42.10 — artist settings, one nested-layout boundary (6) ──────────
  '/settings': settingsRoute(
    'app/(artist)/settings/layout.tsx owns the visible heading, container and tab bar for every settings descendant; per-page markers would leave that shared chrome outside the claimed policy. 42.4 records the precedent; 42.10 implements the layout-surface closure union.'
  ),
  '/settings/profile': settingsRoute('Runtime boundary owned by app/(artist)/settings/layout.tsx.'),
  '/settings/master-claims': settingsRoute('Runtime boundary owned by app/(artist)/settings/layout.tsx.'),
  '/settings/rights-proposals': settingsRoute('Runtime boundary owned by app/(artist)/settings/layout.tsx.'),
  '/settings/permissions': settingsRoute('Runtime boundary owned by app/(artist)/settings/layout.tsx.'),
  '/settings/payouts': settingsRoute(
    'Runtime boundary owned by app/(artist)/settings/layout.tsx. Former 42.4 candidate; renders only a paragraph and a component, its chrome coming entirely from the nested layout.'
  ),

  // ── Closed by 42.4's own classification (3) ──────────────────────────
  '/network': redirectRoute(
    '/green-room?view=network',
    'Non-rendering compatibility route for bookmarks and old notifications. Receives a route-policy classification, never a .fnart-canon boundary. Held by the AST-backed redirect drift guard: no JSX, a next/navigation redirect binding, that exact literal target, no local rendered component population, module closure of exactly itself.'
  ),
  '/split-sheets': redirectRoute(
    '/contracts?view=split-sheets',
    'Non-rendering compatibility route for the former list URL. Detail and creation routes remain at /split-sheets/*. Held by the same AST-backed redirect drift guard.'
  ),
  '/vault/[projectId]/metadata/onesheet': {
    classification: 'fixed-theme-island',
    owningPhase: '42.4',
    boundaryOwner: 'page',
    requiredPredicate: 'not-applicable',
    closedUnderPredicate: null,
    closureState: 'closed-by-classification',
    fixedThemePolicyId: 'fixed-light-print',
    notes:
      'A deliberate fixed-light print document, declared on its outermost rendered element with data-surface-policy="fixed-light-print". It must NOT be warm-ported merely for living under the artist route group. Its guard PERMITS the declared print palette: white paper and a neutral ink ramp are the correct paint for a sheet that is printed, so a "zero white" assertion would be factually wrong here.',
  },
}

const PRINT_PALETTE_UTILITIES = [
  'bg-white',
  'text-white',
  'bg-neutral-900',
  'border-neutral-200',
  'border-neutral-300',
  'border-neutral-900',
  'text-neutral-400',
  'text-neutral-500',
  'text-neutral-600',
  'text-neutral-700',
  'text-neutral-800',
  'text-neutral-900',
]

function build(): ArtistRouteManifest {
  const trackedRoutePages = enumerateTrackedArtistRoutePages(REPO_ROOT)
  if (trackedRoutePages.length === 0) {
    throw new Error('STOP: the live enumeration of tracked app/(artist)/**/page.tsx returned zero routes')
  }

  const decided = new Set(Object.keys(DECISIONS))
  const live = new Set(trackedRoutePages.map(routeFromEntryModule))

  const missing = [...live].filter(r => !decided.has(r)).sort()
  const stale = [...decided].filter(r => !live.has(r)).sort()
  if (missing.length > 0 || stale.length > 0) {
    throw new Error(
      [
        'STOP: the decision table and the live tree disagree.',
        missing.length > 0 ? `  live routes with no decision row: ${missing.join(', ')}` : '',
        stale.length > 0 ? `  decision rows with no live route: ${stale.join(', ')}` : '',
      ]
        .filter(Boolean)
        .join('\n')
    )
  }

  const routes: ArtistRouteRow[] = trackedRoutePages.map(entryModule => {
    const route = routeFromEntryModule(entryModule)
    const d = DECISIONS[route]
    return {
      route,
      entryModule,
      classification: d.classification,
      owningPhase: d.owningPhase,
      boundaryOwner: d.boundaryOwner,
      boundaryOwnerModule:
        d.boundaryOwner === 'none'
          ? null
          : (d.boundaryOwnerModule ?? entryModule),
      requiredPredicate: d.requiredPredicate,
      closedUnderPredicate: d.closedUnderPredicate,
      closureState: d.closureState,
      redirectTarget: d.redirectTarget ?? null,
      fixedThemePolicyId: d.fixedThemePolicyId ?? null,
      notes: d.notes,
    }
  })

  return {
    artifact: 'artist-route-surface-policy',
    version: 1,
    generatedForPhase: '42.4',
    predicateVersions: {
      V1: 'Legacy-key closure. Does this boundary contain any of the eleven named legacy Funun palette utilities (LEGACY_VOCABULARY)? The predicate 42.2 and 42.3 proved.',
      V2: 'Canonical-paint closure. V1 empty AND every other paint consumer is canonical semantic paint, a named reasoned exception, or a violation. Requires zero UNCLASSIFIED paint, not zero literal colour. Its census is blocked on PR #255 and is not produced by 42.4.',
      'not-applicable':
        'The route paints no artist surface: a non-rendering redirect, or a declared fixed-theme island governed by its own palette instead.',
    },
    fixedThemePolicies: {
      'fixed-light-print': {
        declarationAttribute: 'data-surface-policy',
        declarationValue: 'fixed-light-print',
        families: ['white', 'neutral'],
        utilities: PRINT_PALETTE_UTILITIES,
        cssColourValues: ['white'],
        rationale:
          'A print document on white paper. bg-white (page), text-white (the single inverse "E" explicit badge on bg-neutral-900), a neutral 200/300/900 rule ramp and a neutral 400-900 ink ramp. The one raw CSS colour is `background: white` in the module\'s own @media print block. Permitting this palette is the point: an "absence of white" assertion would fail on correct code.',
      },
    },
    routes,
  }
}

function main(): void {
  const manifest = build()
  const result = validateRoutePartition({
    trackedRoutePages: enumerateTrackedArtistRoutePages(REPO_ROOT),
    manifest,
  })
  if (!result.ok) {
    throw new Error(`STOP: the manifest this script just built does not satisfy its own partition:\n${result.violations.map(v => `  - ${v}`).join('\n')}`)
  }
  const abs = path.join(REPO_ROOT, ARTIST_ROUTE_MANIFEST_PATH)
  writeFileSync(abs, `${JSON.stringify(manifest, null, 2)}\n`)
  const counts = new Map<string, number>()
  for (const row of manifest.routes) {
    counts.set(row.owningPhase, (counts.get(row.owningPhase) ?? 0) + 1)
  }
  process.stdout.write(
    [
      `wrote ${ARTIST_ROUTE_MANIFEST_PATH}`,
      `  enumerated population: ${result.enumeratedPopulation} tracked app/(artist)/**/page.tsx`,
      `  manifest rows: ${result.manifestRowCount}`,
      `  by owning phase: ${[...counts.entries()]
        .sort((a, b) => a[0].localeCompare(b[0]))
        .map(([p, n]) => `${p}=${n}`)
        .join(' ')}`,
      `  by classification: ${['rendered', 'redirect', 'fixed-theme-island']
        .map(c => `${c}=${manifest.routes.filter(r => r.classification === c).length}`)
        .join(' ')}`,
      '',
    ].join('\n')
  )
}

main()
