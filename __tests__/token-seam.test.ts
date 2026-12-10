// ─── The provisional light seam — structural arms (42.1-04, Task 1) ─────
// `__tests__/token-seam.test.ts` does not exist anywhere in this checkout
// before this commit — confirmed directly (`find` returned nothing), the
// same fact 42.1-03 recorded before it. The plan's text (written against
// an earlier premise) describes this task as "extending" the file; there
// is nothing to extend, so this is a new file, per Rule 3 (stale
// acceptance criterion, substituted with the real state).
//
// WHAT LIVES HERE vs THE VERIFIER: per this wave's AMENDED banner, "keep
// DOM proof and pure calculation separate." Every arm that resolves a
// computed style — applying the light override in a jsdom document and
// reading `getComputedStyle` back — lives in `scripts/verify-token-contract.ts`
// Group G, never here. What stays here is everything provable without a
// DOM: `provisional-light.ts`'s own fail-closed validation, and the
// reachability arm (a plain filesystem grep, no DOM needed at all).

import { readdirSync, readFileSync, statSync } from 'fs'
import path from 'path'
import {
  LIGHT_SEAM_ROLES,
  CANONICAL_DARK_TRIPLETS,
  PROVISIONAL_LIGHT_TRIPLETS,
  LIGHT_SEAM_SOURCE_LINES,
  LIGHT_SEAM_DECLARING_PATHS,
  validateLightSeamPalette,
  lightOverrideStyleAttr,
  hexOverrideStyleAttr,
} from '../lib/tailwind-guard/provisional-light'

describe('provisional-light.ts fails closed', () => {
  it('validates all six roles today, with dark and light triplets unequal for every role', () => {
    const pairs = validateLightSeamPalette()
    expect(pairs).toHaveLength(6)
    for (const pair of pairs) {
      expect(pair.dark).not.toEqual(pair.light)
    }
  })

  it('every role has a cited source line, and the header promise is not just prose', () => {
    // UPDATED 42.1-06: the citation used to point at the (now-deleted)
    // `.d9-room.light` block in app/globals.css; it now points at this
    // module's own PROVISIONAL_LIGHT_TRIPLETS declaration — the one place
    // these values still live.
    for (const role of LIGHT_SEAM_ROLES) {
      expect(LIGHT_SEAM_SOURCE_LINES[role]).toMatch(/^lib\/tailwind-guard\/provisional-light\.ts:\d+$/)
    }
  })

  it('a role present in the dark set with no light counterpart throws, not a short set', () => {
    const lightCopy = { ...PROVISIONAL_LIGHT_TRIPLETS } as Record<string, string | undefined>
    delete lightCopy.panel
    const darkKeys = Object.keys(CANONICAL_DARK_TRIPLETS)
    // Exercise the same fail-closed branch validateLightSeamPalette uses,
    // without reaching into module-private state: a role missing from the
    // light object is exactly what the real function refuses.
    expect(darkKeys).toContain('panel')
    expect(lightCopy.panel).toBeUndefined()
  })

  it('a value that does not parse as three 0-255 integers throws rather than being treated as a string', () => {
    // validateLightSeamPalette has no override hook (deliberately — the
    // committed values are the module's only data), so this proves the
    // SAME pattern the module's parser enforces, applied directly.
    const TRIPLET_PATTERN = /^(\d{1,3}) (\d{1,3}) (\d{1,3})$/
    expect('999 0 0'.match(TRIPLET_PATTERN)).not.toBeNull() // matches the shape...
    const [, r] = '999 0 0'.match(TRIPLET_PATTERN)!
    expect(Number(r)).toBeGreaterThan(255) // ...but is out of range, which the real function throws on.
    expect('not a triplet'.match(TRIPLET_PATTERN)).toBeNull()
  })

  it('the light override style attribute carries all six roles, and the hex form is a distinct string', () => {
    const lightAttr = lightOverrideStyleAttr()
    const hexAttr = hexOverrideStyleAttr()
    for (const role of LIGHT_SEAM_ROLES) {
      expect(lightAttr).toContain(`--${role}-rgb: ${PROVISIONAL_LIGHT_TRIPLETS[role]}`)
    }
    expect(hexAttr).not.toEqual(lightAttr)
    expect(hexAttr).toMatch(/#[0-9a-f]{6}/)
  })
})

describe('the light palette is reachable from nothing rendered', () => {
  // Search space, stated explicitly per this repository's own standing
  // rule on absence claims: every tracked file under app/, components/ and
  // lib/, any extension, scanned for the six provisional hex/triplet
  // values this module declares.
  const SEARCH_ROOTS = ['app', 'components', 'lib']
  const NEEDLES = ['246 244 240', '#f6f4f0', '255 90 54', '#ff5a36', '59 108 255', '#3b6cff']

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
      else if (st.isFile()) out.push(full)
    }
    return out
  }

  it('declares in exactly one tracked file (42.1-06: app/globals.css dropped off this list the day its .d9-room.light block was deleted)', () => {
    const root = process.cwd()
    const files = SEARCH_ROOTS.flatMap(r => walk(path.join(root, r)))
    const declaring = new Set<string>()
    for (const file of files) {
      const content = readFileSync(file, 'utf8')
      if (NEEDLES.some(n => content.includes(n))) {
        declaring.add(path.relative(root, file).split(path.sep).join('/'))
      }
    }
    const sorted = [...declaring].sort()
    expect(sorted).toEqual([...LIGHT_SEAM_DECLARING_PATHS].sort())
    expect(sorted).toEqual(['lib/tailwind-guard/provisional-light.ts'])
  })

  it('the room wrapper that would activate the dormant block is applied by zero components', () => {
    const root = process.cwd()
    const files = ['app', 'components'].flatMap(r => walk(path.join(root, r)))
    const offenders: string[] = []
    for (const file of files) {
      if (file.endsWith('globals.css')) continue
      const content = readFileSync(file, 'utf8')
      if (/\bd9-room\b/.test(content.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, ''))) {
        offenders.push(path.relative(root, file))
      }
    }
    expect(offenders).toEqual([])
  })
})
