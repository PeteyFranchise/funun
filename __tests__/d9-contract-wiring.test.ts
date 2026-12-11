// ─── d9 contract wiring (42.1-03, Task 2) — structural arms only ─────────
// Ordinary Jest, no jsdom import, directly or transitively. The DOM-
// dependent arms this plan's text originally assigned to this file — the
// colour-equality arm, the sentinel-reaches-the-utility arm, the
// triplets-removed arm, and the mis-pointed-key arm, all of which need
// `getComputedStyle` through jsdom — live instead in
// `scripts/verify-token-contract.ts` (Group F), per the plan's AMENDED
// banner: "anything that resolves a COMPUTED STYLE runs OUTSIDE Jest."
// What stays here is everything provable from the compiled CSS TEXT alone:
// the artifact's absence of literal colours, the typo guard, and the
// slash-opacity emission predicate (which is pure postcss, like
// `token-contract-bridge.test.ts`'s).

import { readFileSync } from 'fs'
import path from 'path'
import tailwindConfig from '../tailwind.config'
import { compileRealStylesheet, emitsSlashVariant, cssClassSelector } from '../lib/tailwind-guard/compiled-selectors'
import { enumerateD9Classes } from '../lib/tailwind-guard/d9-census'
import { extractColourExpression, isLiteralColour, referencedCustomProperties } from '../lib/tailwind-guard/d9-colour-expression'

const D9_KEYS = ['d9bg', 'd9sf', 'd9ink', 'd9mu', 'd9ac2', 'd9ac', 'd9hair'] as const

function getD9ColorValues(): Record<string, string> {
  const colors = tailwindConfig.theme?.extend?.colors as Record<string, string> | undefined
  if (!colors) throw new Error('tailwind.config.ts has no theme.extend.colors object')
  const out: Record<string, string> = {}
  for (const key of D9_KEYS) {
    const v = colors[key]
    if (typeof v !== 'string') throw new Error(`tailwind.config.ts is missing a string value for d9 key "${key}"`)
    out[key] = v
  }
  return out
}

describe('the seven d9 keys are channel-triplet references, not literal hex', () => {
  it('every d9 key value contains var( and no literal hex/color-mix expression', () => {
    const values = getD9ColorValues()
    for (const key of D9_KEYS) {
      expect(values[key]).toMatch(/var\(/)
      expect(isLiteralColour(values[key])).toBe(false)
    }
  })

  it('six keys use the <alpha-value> placeholder; d9hair uses a fixed alpha (Tailwind 3 cannot multiply a token\'s own alpha by a modifier)', () => {
    const values = getD9ColorValues()
    const placeholderKeys = ['d9bg', 'd9sf', 'd9ink', 'd9mu', 'd9ac', 'd9ac2'] as const
    for (const key of placeholderKeys) {
      expect(values[key]).toContain('<alpha-value>')
    }
    expect(values.d9hair).not.toContain('<alpha-value>')
    expect(values.d9hair).toMatch(/\/\s*0\.11\s*\)/)
  })
})

describe('every triplet a d9 key references is declared in the compiled :root (typo guard)', () => {
  it('resolves against the real compiled stylesheet, not the config source text', async () => {
    const realCss = await compileRealStylesheet()
    const values = getD9ColorValues()
    const missing: string[] = []
    for (const key of D9_KEYS) {
      const refs = referencedCustomProperties(values[key])
      for (const ref of refs) {
        const declarationPattern = new RegExp(`${ref.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*:`)
        if (!declarationPattern.test(realCss)) missing.push(`${key} references ${ref}, which is not declared anywhere in the compiled artifact`)
      }
    }
    expect(missing).toEqual([])
  })
})

describe('the artifact carries no literal d9 colour (compiled artifact, never config source text)', () => {
  it('every census class\'s compiled colour-value expression contains var( and no hex/color-mix literal', async () => {
    const realCss = await compileRealStylesheet()
    const census = enumerateD9Classes()
    const literalOffenders: string[] = []
    const missingOffenders: string[] = []
    for (const entry of census) {
      const expr = extractColourExpression(realCss, entry.className)
      if (expr === null) {
        // Expected for classes this checkout only writes behind a variant
        // prefix (hover:, disabled:, ...) that the census strips — the
        // BARE form may not exist in the real production-glob compile.
        // That absence is the method's artifact, not this check's claim;
        // see scripts/verify-token-contract.ts's synthetic-content compile
        // for the arm that resolves these anyway.
        missingOffenders.push(entry.className)
        continue
      }
      if (isLiteralColour(expr)) literalOffenders.push(`${entry.className}: ${expr}`)
    }
    expect(literalOffenders).toEqual([])
    // Non-vacuity: at least some census classes DID emit under the real
    // production glob (most are written bare somewhere), so this check is
    // not silently passing over zero compiled rules.
    expect(census.length - missingOffenders.length).toBeGreaterThan(0)
  })
})

describe('the slash modifier survives on every one of the seven d9 keys, including the hairline', () => {
  it('using emitsSlashVariant, each key emits both its base rule and a /50 modifier rule', async () => {
    const values = getD9ColorValues()
    const failures: string[] = []
    for (const key of D9_KEYS) {
      const result = await emitsSlashVariant(values[key], key)
      if (!result.baseEmits) failures.push(`${key}: base utility did not emit`)
      if (!result.slashEmits) failures.push(`${key}: /50 slash-opacity variant did not emit`)
    }
    expect(failures).toEqual([])
  })

  it('must-fail partner: the PRE-edit color-mix() form of d9hair would not have emitted a slash variant', async () => {
    const result = await emitsSlashVariant('color-mix(in srgb, #ece6da 11%, transparent)', 'legacy_d9hair_colormix')
    expect(result.baseEmits).toBe(true)
    expect(result.slashEmits).toBe(false)
  })
})

describe('tailwind.config.ts comment states what is now true, and names the rename as outstanding', () => {
  const source = readFileSync(path.join(process.cwd(), 'tailwind.config.ts'), 'utf8')

  it('no longer claims the d9 colours are literal hex immune to a scoped custom-property block', () => {
    const d9Block = source.slice(source.indexOf('d9 tokens'), source.indexOf('theme-* bridge'))
    expect(d9Block).not.toMatch(/are literal\s*\n\s*\/\/\s*hex, not `var\(\)`/)
  })

  it('names the d9 key rename to canonical names as outstanding, not as this phase\'s pending work in the present tense', () => {
    const d9Block = source.slice(source.indexOf('d9 tokens'), source.indexOf('theme-* bridge'))
    expect(d9Block).toMatch(/rename/i)
    expect(d9Block).toMatch(/route-level[\s\S]{0,40}port/i)
  })
})

describe('deliberate non-event: palette-single-source.test.ts\'s NAME_MAP is unaffected', () => {
  it('cssClassSelector still escapes a slash-bearing d9 class the same way (sanity, not a behaviour change)', () => {
    expect(cssClassSelector('bg-d9sf/50')).toBe('.bg-d9sf\\/50')
  })
})
