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

describe('the retirement condition (D-14) — a real predicate, not prose only', () => {
  it('reports the seam still needed against the real, non-empty inventory', () => {
    expect(compatSeamStillNeeded(ARTIST_COMPAT_INVENTORY)).toBe(true)
  })

  it('must-fail partner, run: the predicate reports false against an empty inventory', () => {
    expect(compatSeamStillNeeded([])).toBe(false)
    expect(compatSeamRetirementConditionCanBeFalse()).toBe(true)
  })
})

describe('the mechanism-only scope fence — this amendment converts no component', () => {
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

  it('zero tracked files under app/ or components/ (other than the theme module itself) reference artist-compat-doing or artist-compat-people', () => {
    const offenders: string[] = []
    for (const root of SEARCH_ROOTS) {
      for (const file of walkAllFiles(path.join(ROOT, root))) {
        if (EXEMPT_FILES.has(file)) continue
        const content = stripComments(readFileSync(file, 'utf8'))
        if (content.includes('artist-compat-doing') || content.includes('artist-compat-people')) {
          offenders.push(path.relative(ROOT, file))
        }
      }
    }
    expect(offenders).toEqual([])
  })

  it('none of the six named inventory sites\' files have been edited to use the compat classes yet — each still reads a brandindigo class, named per usage', () => {
    for (const componentRelPath of new Set(ARTIST_COMPAT_INVENTORY.map(u => u.component))) {
      const content = stripComments(readFileSync(path.join(ROOT, componentRelPath), 'utf8'))
      expect(content).toMatch(/brandindigo/)
      expect(content).not.toMatch(/artist-compat-(doing|people)/)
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
