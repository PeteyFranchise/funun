// ─── The artist-compat seam's named inventory and retirement predicate ────
// (42.2 D-14, Wave 1 mechanism amendment). Structural only — no jsdom, no
// import of `lib/tailwind-guard/computed-style.ts`, not even transitively.
// The DOM-dependent half (the ten computed proofs) lives in
// `scripts/verify-token-contract.ts`'s Group J3.
//
// THIS AMENDMENT CONVERTS NO COMPONENT. The "zero real consumers yet" arm
// below is that scope fence, checked rather than assumed — the same
// discipline __tests__/artist-palette-policy.test.ts's "zero appliers" arm
// used for Plan 01.

import { readFileSync, readdirSync, statSync } from 'fs'
import path from 'path'
import {
  ARTIST_COMPAT_INVENTORY,
  ARTIST_DIRECT_CONVERSIONS,
  isNamedCompatComponent,
  isKnownCompatSite,
  unknownCompatConsumers,
  compatSeamStillNeeded,
  compatSeamRetirementConditionCanBeFalse,
} from '../lib/tailwind-guard/artist-compat-inventory'
import { ARTIST_PALETTE_CSS, ARTIST_COMPAT_LEGACY_RGB } from '../components/artist/artist-theme'
import tailwindConfig from '../tailwind.config'

const ROOT = process.cwd()

function stripComments(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/.*$/gm, '')
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, '')
}

describe('ARTIST_COMPAT_INVENTORY — the named set, not a count', () => {
  it('holds exactly six usages across exactly three components', () => {
    expect(ARTIST_COMPAT_INVENTORY).toHaveLength(6)
    const components = new Set(ARTIST_COMPAT_INVENTORY.map(u => u.component))
    expect(components.size).toBe(3)
    expect([...components].sort()).toEqual(
      [
        'components/collaborators/CollaboratorPicker.tsx',
        'components/collaborators/CollaboratorForm.tsx',
        'components/collaborators/CollaboratorIdentityLabel.tsx',
      ].sort()
    )
  })

  it('splits 2 doing + 4 people within the compat inventory — the remaining 1 doing + 2 people of O-1\'s 3/6 split are the three DIRECT (room-only) conversions, not compat usages', () => {
    const doing = ARTIST_COMPAT_INVENTORY.filter(u => u.role === 'doing')
    const people = ARTIST_COMPAT_INVENTORY.filter(u => u.role === 'people')
    expect(doing).toHaveLength(2)
    expect(people).toHaveLength(4)
    const directDoing = ARTIST_DIRECT_CONVERSIONS.filter(u => u.role === 'doing')
    const directPeople = ARTIST_DIRECT_CONVERSIONS.filter(u => u.role === 'people')
    expect(doing.length + directDoing.length).toBe(3)
    expect(people.length + directPeople.length).toBe(6)
  })

  it('ARTIST_DIRECT_CONVERSIONS holds exactly three room-only usages, and the two sets close exactly against O-1\'s nine', () => {
    expect(ARTIST_DIRECT_CONVERSIONS).toHaveLength(3)
    expect(ARTIST_COMPAT_INVENTORY.length + ARTIST_DIRECT_CONVERSIONS.length).toBe(9)
  })

  it('every inventory entry names a real cross-policy caller (non-empty, not a filler string)', () => {
    for (const usage of ARTIST_COMPAT_INVENTORY) {
      expect(usage.crossPolicyCaller.length).toBeGreaterThan(0)
      expect(usage.crossPolicyCaller).toMatch(/^components\//)
    }
  })
})

describe('the inventory gate (proof #10\'s structural half) — fails by name, not by count', () => {
  it('isNamedCompatComponent recognises every real inventory component and rejects an unrelated one', () => {
    for (const usage of ARTIST_COMPAT_INVENTORY) {
      expect(isNamedCompatComponent(usage.component)).toBe(true)
    }
    expect(isNamedCompatComponent('components/vault/MetadataStudio.tsx')).toBe(false)
  })

  it('unknownCompatConsumers returns empty for the real inventory and names an injected unknown consumer, not a bare count', () => {
    expect(unknownCompatConsumers(ARTIST_COMPAT_INVENTORY.map(u => u.component))).toEqual([])
    const withIntruder = [...ARTIST_COMPAT_INVENTORY.map(u => u.component), 'components/vault/TrackList.tsx']
    expect(unknownCompatConsumers(withIntruder)).toEqual(['components/vault/TrackList.tsx'])
  })

  it('must-fail partner: a filename-only match would wrongly accept a near-miss path; isNamedCompatComponent requires the exact recorded path', () => {
    expect(isNamedCompatComponent('CollaboratorPicker.tsx')).toBe(false)
    expect(isNamedCompatComponent('components/collaborators/CollaboratorPicker.tsx')).toBe(true)
  })
})

describe('the retirement condition (D-14) — reads the real import graph, not an array length', () => {
  // D-14's stated condition: the seam may exist only while at least one
  // NAMED inventory component has BOTH an in-surface and an out-of-surface
  // caller. `compatSeamStillNeeded` takes the gate's own
  // `sharedComponentsCrossingPolicies` shape — asserting on data the gate
  // already computes (`findSharedComponentCrossings`) rather than reading
  // a hand-maintained array's length.

  it('reports the seam still needed when a NAMED inventory component has both an in-surface and an out-of-surface caller', () => {
    expect(
      compatSeamStillNeeded([
        {
          component: 'components/collaborators/CollaboratorPicker.tsx',
          inSurfaceCallers: ['app/(artist)/vault/works/[workId]/page.tsx'],
          outOfSurfaceCallers: ['components/vault/MetadataStudio.tsx'],
        },
      ])
    ).toBe(true)
  })

  it('must-fail partner, run: the predicate reports false against an empty crossings array', () => {
    expect(compatSeamStillNeeded([])).toBe(false)
    expect(compatSeamRetirementConditionCanBeFalse()).toBe(true)
  })

  it('non-vacuity: a NAMED component with only an out-of-surface caller (no in-surface caller) does NOT count — a non-empty array alone must not satisfy the predicate', () => {
    expect(
      compatSeamStillNeeded([
        {
          component: 'components/collaborators/CollaboratorPicker.tsx',
          inSurfaceCallers: [],
          outOfSurfaceCallers: ['components/vault/MetadataStudio.tsx'],
        },
      ])
    ).toBe(false)
  })

  it('non-vacuity: a NAMED component with only an in-surface caller (no out-of-surface caller) does NOT count either', () => {
    expect(
      compatSeamStillNeeded([
        {
          component: 'components/collaborators/CollaboratorForm.tsx',
          inSurfaceCallers: ['app/(artist)/vault/works/[workId]/page.tsx'],
          outOfSurfaceCallers: [],
        },
      ])
    ).toBe(false)
  })

  it('non-vacuity: a component outside the named inventory does NOT count, even with both caller sets non-empty', () => {
    expect(
      compatSeamStillNeeded([
        {
          component: 'components/vault/TrackList.tsx',
          inSurfaceCallers: ['app/x.tsx'],
          outOfSurfaceCallers: ['components/y.tsx'],
        },
      ])
    ).toBe(false)
  })
})

describe('isKnownCompatSite — exact file:line match, never a decimal-prefix match (surface-closure.ts gap)', () => {
  it('matches an inventoried site exactly, qualifier stripped', () => {
    expect(isKnownCompatSite('components/collaborators/CollaboratorForm.tsx:136', ARTIST_COMPAT_INVENTORY)).toBe(true)
    expect(isKnownCompatSite('components/collaborators/CollaboratorForm.tsx:145', ARTIST_COMPAT_INVENTORY)).toBe(true)
  })

  it('must-fail partner, run: a decimal PREFIX of an inventoried line is NOT a match — :13 must not satisfy an inventoried :136', () => {
    const inventory = [
      {
        component: 'components/collaborators/CollaboratorForm.tsx',
        site: 'components/collaborators/CollaboratorForm.tsx:136 (border)',
        role: 'people' as const,
        crossPolicyCaller: 'components/collaborators/CollaboratorRoster.tsx',
      },
    ]
    expect(isKnownCompatSite('components/collaborators/CollaboratorForm.tsx:13', inventory)).toBe(false)
    expect(isKnownCompatSite('components/collaborators/CollaboratorForm.tsx:1', inventory)).toBe(false)
    expect(isKnownCompatSite('components/collaborators/CollaboratorForm.tsx:136', inventory)).toBe(true)
  })

  it('rejects an unrelated file entirely', () => {
    expect(isKnownCompatSite('components/vault/TrackList.tsx:1', ARTIST_COMPAT_INVENTORY)).toBe(false)
  })
})

describe('the scope fence, UPDATED for Wave 2 (42.2-03): the seam now has real consumers, named exactly, and nothing unnamed', () => {
  // RETITLED 2026-12-14 (42.2-03, Wave 2): this describe block originally
  // asserted "this amendment converts no component" (Plan 02's own claim,
  // still true AT THAT TIME). Wave 2 is the plan that converts the three
  // named components through the seam — so the correct update is not to
  // delete this scope fence but to flip it to the NEW true claim: the only
  // files referencing artist-compat-doing/people are the three named
  // inventory components (plus the theme module that declares the
  // channels), and NONE of the six named compat sites still reads
  // brandindigo. The gate this gives up is a real one: an UNNAMED file
  // picking up a compat class would still fail the first check below.
  const SEARCH_ROOTS = ['app', 'components']
  const EXCLUDE_DIRS = new Set(['node_modules', '.next', '.git'])
  const EXEMPT_FILES = new Set([path.join(ROOT, 'components/artist/artist-theme.ts')])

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
      else if (st.isFile() && (full.endsWith('.ts') || full.endsWith('.tsx'))) out.push(full)
    }
    return out
  }

  it('REWRITTEN for 42.3-04a (C-2/C-5): no tracked file under app/ or components/ (other than the exempted theme module, which still declares the retiring channels for plan 04b) references artist-compat-doing or artist-compat-people any longer — the three previously-named inventory components converted through to their direct canonical replacement, so the bridging seam has zero live consumers anywhere in the tree', () => {
    const PREVIOUSLY_NAMED_CONSUMERS = new Set(
      [...new Set(ARTIST_COMPAT_INVENTORY.map(u => u.component))].map(p => path.join(ROOT, p))
    )
    const found = new Set<string>()
    for (const root of SEARCH_ROOTS) {
      for (const file of walkAllFiles(path.join(ROOT, root))) {
        if (EXEMPT_FILES.has(file)) continue
        const content = stripComments(readFileSync(file, 'utf8'))
        if (content.includes('artist-compat-doing') || content.includes('artist-compat-people')) {
          found.add(file)
        }
      }
    }
    // The gate this still gives up is real: an UNNAMED file picking up a
    // compat class (or one of the three previously-named ones reverting
    // to it) would populate `found` and fail this exact-equality check —
    // not loosened to "found.size === 0" by inequality, but named against
    // the empty set directly.
    expect([...found].sort()).toEqual([])
    // Non-vacuity partner: the three previously-named consumers are real,
    // known components (ARTIST_COMPAT_INVENTORY still names them for
    // plan 04b's ledger), so this isn't an empty set compared to another
    // empty set by coincidence — it's a converted set compared to zero.
    expect(PREVIOUSLY_NAMED_CONSUMERS.size).toBe(3)
  })

  it('REWRITTEN for 42.3-04a: all six former inventory sites now read their direct canonical theme-doing/theme-people class, and neither brandindigo nor artist-compat-(doing|people) appears in any of the three previously-named components', () => {
    for (const componentRelPath of new Set(ARTIST_COMPAT_INVENTORY.map(u => u.component))) {
      const content = stripComments(readFileSync(path.join(ROOT, componentRelPath), 'utf8'))
      expect(content).not.toMatch(/brandindigo/)
      expect(content).not.toMatch(/artist-compat-(doing|people)/)
      expect(content).toMatch(/theme-(doing|people)/)
    }
  })
})

describe('the Tailwind bridge keys — named with a migration marker, never called canonical or brandindigo', () => {
  const colors = (tailwindConfig.theme?.extend?.colors ?? {}) as Record<string, string>

  it('declares exactly artist-compat-doing and artist-compat-people, each reading its own channel with a canonical fallback and <alpha-value> — the same two-argument var() shape theme-border already proves compiles', () => {
    expect(colors['artist-compat-doing']).toBe('rgb(var(--artist-compat-doing-rgb, var(--doing-rgb)) / <alpha-value>)')
    expect(colors['artist-compat-people']).toBe('rgb(var(--artist-compat-people-rgb, var(--people-rgb)) / <alpha-value>)')
  })

  it('no key named theme-artist-compat-* or theme-doing/theme-people-compat exists — the compat keys are NOT part of the theme-* canonical namespace', () => {
    expect(Object.keys(colors).some(k => k.startsWith('theme-') && k.includes('compat'))).toBe(false)
  })
})

describe('ARTIST_COMPAT_LEGACY_RGB — re-derived from the real config, not a retyped literal', () => {
  it('equals brandindigo\'s real triplet, 129 140 248', () => {
    expect(ARTIST_COMPAT_LEGACY_RGB).toBe('129 140 248')
  })

  it('appears as the literal in .fnart-legacy and as a var reference (not the same literal) in .fnart-canon', () => {
    const legacyMatch = ARTIST_PALETTE_CSS.match(/\.fnart-legacy\{([^}]*)\}/)
    const canonMatch = ARTIST_PALETTE_CSS.match(/\.fnart-canon\{([^}]*)\}/)
    expect(legacyMatch).not.toBeNull()
    expect(canonMatch).not.toBeNull()
    expect(legacyMatch![1]).toContain(`--artist-compat-doing-rgb:${ARTIST_COMPAT_LEGACY_RGB};`)
    expect(legacyMatch![1]).toContain(`--artist-compat-people-rgb:${ARTIST_COMPAT_LEGACY_RGB};`)
    expect(canonMatch![1]).toContain('--artist-compat-doing-rgb:var(--doing-rgb);')
    expect(canonMatch![1]).toContain('--artist-compat-people-rgb:var(--people-rgb);')
    expect(canonMatch![1]).not.toContain(`--artist-compat-doing-rgb:${ARTIST_COMPAT_LEGACY_RGB};`)
  })
})

describe('app/globals.css — untouched by this mechanism (the canonical fallback lives in the Tailwind key, not at :root)', () => {
  const globalsCss = readFileSync(path.join(ROOT, 'app/globals.css'), 'utf8')

  it('neither :root rule declares an artist-compat-* property — a root declaration would be a root-level ALIAS, which __tests__/token-inventory-classify.test.ts asserts root channel definitions never are', () => {
    expect(globalsCss).not.toMatch(/artist-compat/)
  })

  it('--doing-rgb and --people-rgb themselves are still literal (not aliased), which is exactly what the Tailwind key\'s fallback depends on', () => {
    expect(globalsCss).toContain('--doing-rgb: 255 154 60;')
    expect(globalsCss).toContain('--people-rgb: 60 200 255;')
  })
})
