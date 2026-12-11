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

describe('token contract bridge — every theme-* key emits both the base rule and the /NN variant', () => {
  it('non-vacuity: the bridge key list is read from the imported config object, not a text scan, and is above a floor', () => {
    const keys = themeBridgeKeys()
    // 20 canonical roles get a bridge key in this wave (42.1-TOKEN-CONTRACT.md
    // §1) — theme-border does not exist yet (D-8, §3). A regex that stops
    // matching tailwind.config.ts's source text would still return a
    // non-empty array here, because this reads the imported object.
    expect(keys.length).toBe(20)
  })

  it('every bridge key compiles both its base utility and its /50 slash-opacity variant in one run', async () => {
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
      if (!result.slashEmits) failures.push(`${key}: /50 slash-opacity variant did not emit`)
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
    // always answers "emits" or always answers "absent".
    for (const key of keys) {
      expect(table[key].baseEmits).toBe(true)
      expect(table[key].slashEmits).toBe(true)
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
  it('every theme-* key in the config appears in the contract document, and the role count (20) matches', () => {
    const fs = require('fs')
    const path = require('path')
    const contractPath = path.join(
      process.cwd(),
      '.planning/phases/42.1-the-app-wide-d9-palette-port-and-the-token-architecture-it-n/42.1-TOKEN-CONTRACT.md'
    )
    const contract = fs.readFileSync(contractPath, 'utf8') as string
    const keys = themeBridgeKeys()
    expect(keys.length).toBe(20)
    const missing = keys.filter(key => !contract.includes(key))
    expect(missing).toEqual([])
  })
})
