// ─── Token contract bridge — slash-opacity proved by compiling it ────────
// Phase 42.1-02, Task 2 (D-4). Proves every `theme-*` Tailwind bridge key
// introduced for the canonical contract (42.1-TOKEN-CONTRACT.md §1) emits
// BOTH its base utility and its `/NN` slash-opacity variant when compiled —
// not reasoned about. Tailwind 3.4.19 emits NOTHING for a slash modifier on
// a colour value it cannot parse (a whole `var()` reference or a
// `color-mix()` expression); the hazard is prospective (zero slash-opacity
// usages of an unparseable form exist today), which is exactly why this
// predicate runs over the contract's values at the moment they are
// introduced. See lib/tailwind-guard/compiled-selectors.ts's
// compileSlashOpacityTruthTable, built in Wave 0 (42.1-01) for this purpose.
//
// This is an ordinary Jest test — no jsdom import. compileSlashOpacityTruthTable
// is pure postcss/Tailwind compilation, which is why it lives here rather
// than in scripts/verify-token-contract.ts (that script is reserved for
// genuinely jsdom-dependent checks, per Wave 0's AMENDED banner).

import tailwindConfig from '../tailwind.config'
import { compileSlashOpacityTruthTable, cssClassSelector } from '../lib/tailwind-guard/compiled-selectors'

type TailwindConfigColors = Record<string, string>

function getConfiguredColors(): TailwindConfigColors {
  const colors = tailwindConfig.theme?.extend?.colors
  if (!colors || typeof colors !== 'object') {
    throw new Error('getConfiguredColors: tailwind.config.ts has no theme.extend.colors object')
  }
  return colors as TailwindConfigColors
}

function themeBridgeKeys(): string[] {
  return Object.keys(getConfiguredColors()).filter(key => key.startsWith('theme-'))
}

// 42.2-01 added `theme-border` (21st key): `rgb(var(--border-rgb) / var(--border-a, 0.08))`.
// Compiled and checked directly (not reasoned about, per this file's own
// rule): its nested `var(--border-a, 0.08)` fallback, with a comma inside
// the colour value's own argument list, makes Tailwind 3.4.19 emit NO rule
// at all for the `/50` slash variant, while the base utility still emits
// fine. `theme-border-2` (fixed `/0.16`, no nested `var()` fallback) does
// NOT share this failure — its `/50` selector emits (functionally a no-op,
// since there is no `<alpha-value>` to substitute, but the selector is
// present). `theme-border` is therefore a NAMED, verified exception to "every
// bridge key emits both forms" — the same shape as the color-mix() must-fail
// partner below, not an assumption.
const KNOWN_NO_SLASH_VARIANT_KEYS = new Set(['theme-border'])

describe('token contract bridge — every theme-* key emits both the base rule and the /NN variant', () => {
  it('non-vacuity: the bridge key list is read from the imported config object, not a text scan, and is above a floor', () => {
    const keys = themeBridgeKeys()
    // 21 canonical roles get a bridge key as of 42.2-01 (20 from
    // 42.1-TOKEN-CONTRACT.md §1, plus `theme-border`, D-8 §3's prior
    // exclusion lifted by 42.2-01). A regex that stops matching
    // tailwind.config.ts's source text would still return a non-empty array
    // here, because this reads the imported object.
    expect(keys.length).toBe(21)
  })

  it('every bridge key compiles its base utility, and every key except the named exception also compiles its /50 slash-opacity variant', async () => {
    const colors = getConfiguredColors()
    const keys = themeBridgeKeys()
    const entries = keys.map(key => ({ key, colorValue: colors[key] }))
    const table = await compileSlashOpacityTruthTable(entries)
    const failures: string[] = []
    for (const key of keys) {
      const result = table[key]
      if (!result) {
        failures.push(`${key}: missing from truth table`)
        continue
      }
      if (!result.baseEmits) failures.push(`${key}: base utility did not emit`)
      const expectSlash = !KNOWN_NO_SLASH_VARIANT_KEYS.has(key)
      if (expectSlash && !result.slashEmits) failures.push(`${key}: /50 slash-opacity variant did not emit`)
      if (!expectSlash && result.slashEmits) failures.push(`${key}: expected the named no-slash-variant exception to still fail, but it emitted — the exception list is stale`)
    }
    expect(failures).toEqual([])
  })

  it('must-fail partner: a color-mix() form in the same compile emits the base rule but NOT the slash variant', async () => {
    const colors = getConfiguredColors()
    const keys = themeBridgeKeys()
    const entries = keys.map(key => ({ key, colorValue: colors[key] }))
    entries.push({ key: 'probe-unparseable', colorValue: 'color-mix(in srgb, #ece6da 11%, transparent)' })
    const table = await compileSlashOpacityTruthTable(entries)
    const probe = table['probe-unparseable']
    expect(probe).toBeDefined()
    expect(probe.baseEmits).toBe(true)
    expect(probe.slashEmits).toBe(false)
    // and the must-succeed arms in the same compile still hold — this is
    // what makes the predicate a discriminator rather than a function that
    // always answers "emits" or always answers "absent". `theme-border` is
    // the one named, verified exception (see above).
    for (const key of keys) {
      expect(table[key].baseEmits).toBe(true)
      if (!KNOWN_NO_SLASH_VARIANT_KEYS.has(key)) {
        expect(table[key].slashEmits).toBe(true)
      } else {
        expect(table[key].slashEmits).toBe(false)
      }
    }
  })

  it('the two ink keys never collide: both compile, and the class names they generate are distinct strings', async () => {
    const colors = getConfiguredColors()
    const legacyInk = colors.ink
    const canonicalInk = colors['theme-ink']
    expect(legacyInk).toBeDefined()
    expect(canonicalInk).toBeDefined()
    expect(legacyInk).not.toBe(canonicalInk)
    const legacySelector = cssClassSelector('bg-ink')
    const canonicalSelector = cssClassSelector('bg-theme-ink')
    expect(legacySelector).not.toBe(canonicalSelector)
    const table = await compileSlashOpacityTruthTable([
      { key: 'ink', colorValue: legacyInk },
      { key: 'theme-ink', colorValue: canonicalInk },
    ])
    expect(table.ink.baseEmits).toBe(true)
    expect(table['theme-ink'].baseEmits).toBe(true)
    expect(table['theme-ink'].slashEmits).toBe(true)
  })

  it('the frozen legacy ink key is still black, and its translucent variant compiles to black at the modifier alpha', async () => {
    const colors = getConfiguredColors()
    expect(colors.ink).toBe('#000000')
    const table = await compileSlashOpacityTruthTable([{ key: 'ink', colorValue: colors.ink }])
    expect(table.ink.baseEmits).toBe(true)
    expect(table.ink.slashEmits).toBe(true)
  })
})

describe('42.1-TOKEN-CONTRACT.md bridge column matches tailwind.config.ts', () => {
  // 42.1-TOKEN-CONTRACT.md is Phase 42.1's own locked contract document —
  // this plan (42.2-01) does not edit it. `theme-border` is a 42.2 addition
  // the 42.1 document was written before and never claims to cover, so it
  // is named and excluded here rather than silently making this assertion
  // vacuous (the other 20 keys still must appear, individually).
  const KEYS_NOT_IN_421_CONTRACT = new Set(['theme-border'])

  it('every theme-* key the 42.1 contract document covers still appears in it, plus the one 42.2 addition it predates (named, not silently dropped)', () => {
    const fs = require('fs')
    const path = require('path')
    const contractPath = path.join(
      process.cwd(),
      '.planning/phases/42.1-the-app-wide-d9-palette-port-and-the-token-architecture-it-n/42.1-TOKEN-CONTRACT.md'
    )
    const contract = fs.readFileSync(contractPath, 'utf8') as string
    const keys = themeBridgeKeys()
    expect(keys.length).toBe(21)
    const coveredKeys = keys.filter(key => !KEYS_NOT_IN_421_CONTRACT.has(key))
    expect(coveredKeys.length).toBe(20)
    const missing = coveredKeys.filter(key => !contract.includes(key))
    expect(missing).toEqual([])
    // the named exception really is absent from the locked document — if it
    // ever appears there, the exclusion above is stale and must be removed.
    // Not "absent from the document" — the 42.1 doc's own §5 names
    // `theme-border` in prose ("does not exist yet, deliberately", :200) as
    // the key D-8 left for a later wave. It is excluded from the per-key
    // "appears in the contract" loop above because it is not one of the
    // 20 roles THAT loop's contract table actually defines a bridge-column
    // entry for — asserted directly against the table row, not a substring
    // search that a prose mention would satisfy vacuously.
    for (const key of KEYS_NOT_IN_421_CONTRACT) {
      expect(keys).toContain(key)
      expect(contract).not.toMatch(new RegExp(`\\| \`${key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\` \\|`))
    }
  })
})
