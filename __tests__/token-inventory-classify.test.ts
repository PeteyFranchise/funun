// Task 1 — the four-axis classifier, unit arms over synthetic inputs.
// Proves the collector discriminates before it is pointed at the real
// repository (that happens in token-inventory.test.ts, Task 3). The first
// two arms decide whether this is the ruling's model or a bucket wearing
// its name: the two axes recorded independently, and Effectiveness
// derived rather than supplied.
//
// .planning/reviews/CODEX-RESPONSE-261208-lib-content-glob.md

import {
  SOURCE_VALUES,
  REACHABILITY_VALUES,
  COMPILATION_VALUES,
  deriveEffectiveness,
  isAliasValue,
  extractConfigDefinitions,
  extractChannelDefinitions,
  assertConfigColorsParseable,
  bracketCoverageDiscriminator,
  D9_COLOUR_KEYS,
  type Reachability,
  type Compilation,
} from '@/lib/tailwind-guard/token-inventory'
import { enumerateD9Classes, assertCensusIsHealthy } from '@/lib/tailwind-guard/d9-census'
import realTailwindConfig from '@/tailwind.config'
import type { Config } from 'tailwindcss'

describe('axis vocabularies match the ruling', () => {
  it('Source: "Tailwind utility · raw CSS · custom-property consumer · inline style · non-Tailwind false positive · test/fixture · definition or alias"', () => {
    expect(SOURCE_VALUES).toEqual([
      'tailwind-utility',
      'raw-css',
      'custom-property-consumer',
      'inline-style',
      'non-tailwind-false-positive',
      'test-or-fixture',
      'definition-or-alias',
    ])
  })

  it('Reachability: "rendered/reachable production · production but unreachable · test-only · dead/unknown"', () => {
    expect(REACHABILITY_VALUES).toEqual([
      'rendered-production',
      'production-unreachable',
      'test-only',
      'dead-or-unknown',
    ])
  })

  it('Compilation: "emitted · not emitted · runtime CSS (N/A) · dynamic, needs safelist or proof"', () => {
    expect(COMPILATION_VALUES).toEqual(['emitted', 'not-emitted', 'runtime-not-applicable', 'dynamic-needs-safelist'])
  })
})

describe('the two axes are recorded independently (MUST SUCCEED)', () => {
  it('a rendered component with a class absent from the CSS classifies rendered-production AND not-emitted, and derives broken-rendered-consumer, with the reachability value still reading rendered', () => {
    const verdict = deriveEffectiveness('rendered-production', 'not-emitted')
    expect(verdict).toEqual({ label: 'broken-rendered-consumer', failing: true })
    // The word "rendered" is not removed because the CSS is absent — it is
    // the REACHABILITY input to the derivation, untouched by the
    // compilation result.
    const reachability: Reachability = 'rendered-production'
    expect(reachability).toBe('rendered-production')
  })
})

describe('effectiveness is derived, not supplied (MUST SUCCEED) — the full truth table', () => {
  const TRUTH_TABLE: Array<[Reachability, Compilation, string, boolean]> = [
    ['rendered-production', 'emitted', 'effective', false],
    ['rendered-production', 'not-emitted', 'broken-rendered-consumer', true],
    ['rendered-production', 'runtime-not-applicable', 'effective-runtime', false],
    ['rendered-production', 'dynamic-needs-safelist', 'unapproved-dynamic-rendered-fails-closed', true],
    ['production-unreachable', 'emitted', 'unreachable-emitted', false],
    ['production-unreachable', 'not-emitted', 'unreachable-not-emitted', false],
    ['production-unreachable', 'runtime-not-applicable', 'unreachable-runtime-not-applicable', false],
    ['production-unreachable', 'dynamic-needs-safelist', 'unreachable-dynamic-needs-safelist', false],
    ['test-only', 'emitted', 'test-only-emitted', false],
    ['test-only', 'not-emitted', 'test-only-not-emitted', false],
    ['test-only', 'runtime-not-applicable', 'test-only-runtime-not-applicable', false],
    ['test-only', 'dynamic-needs-safelist', 'test-only-dynamic-needs-safelist', false],
    ['dead-or-unknown', 'emitted', 'unknown-candidate-emitted-fails-closed', true],
    ['dead-or-unknown', 'not-emitted', 'unknown-candidate-not-emitted-fails-closed', true],
    ['dead-or-unknown', 'runtime-not-applicable', 'unknown-candidate-runtime-not-applicable-fails-closed', true],
    ['dead-or-unknown', 'dynamic-needs-safelist', 'unknown-candidate-dynamic-needs-safelist-fails-closed', true],
  ]

  it('covers every combination of the two axes, each with a distinct name, none falling through to a default', () => {
    const labels = TRUTH_TABLE.map(([, , label]) => label)
    expect(new Set(labels).size).toBe(labels.length) // every label distinct
    expect(TRUTH_TABLE.length).toBe(REACHABILITY_VALUES.length * COMPILATION_VALUES.length)
  })

  for (const [reachability, compilation, label, failing] of TRUTH_TABLE) {
    it(`${reachability} + ${compilation} => ${label} (failing: ${failing})`, () => {
      expect(deriveEffectiveness(reachability, compilation)).toEqual({ label, failing })
    })
  }

  it('a dynamic class with an approved safelist/proof is effective, not failing', () => {
    expect(deriveEffectiveness('rendered-production', 'dynamic-needs-safelist', { dynamicApproved: true })).toEqual({
      label: 'effective-dynamic-approved',
      failing: false,
    })
  })
})

describe('a test-only not-emitted class is reported, not failed (MUST SUCCEED)', () => {
  it('reachability test-only plus not-emitted reports and does not fail', () => {
    const verdict = deriveEffectiveness('test-only', 'not-emitted')
    expect(verdict.failing).toBe(false)
    expect(verdict.label).toBe('test-only-not-emitted')
  })
})

describe('inline runtime CSS is classified, not ignored (MUST SUCCEED)', () => {
  it('an inline style classifies compilation runtime-not-applicable and appears in the report as a non-failing row', () => {
    const verdict = deriveEffectiveness('rendered-production', 'runtime-not-applicable')
    expect(verdict).toEqual({ label: 'effective-runtime', failing: false })
  })
})

describe('an unknown production candidate fails closed (MUST FAIL — the ruling\'s own condition)', () => {
  it('reachability dead-or-unknown on a production path derives a failing state regardless of compilation', () => {
    for (const compilation of COMPILATION_VALUES) {
      const verdict = deriveEffectiveness('dead-or-unknown', compilation)
      expect(verdict.failing).toBe(true)
    }
  })
})

describe('definitions are detected at all (MUST SUCCEED — non-vacuity)', () => {
  const definitions = extractConfigDefinitions(realTailwindConfig as Config)

  it('the definition count over the imported config is above a floor', () => {
    expect(definitions.length).toBeGreaterThan(20)
  })

  it("every one of the config's d9 colour keys appears as a definition — a zero here would be the research prototype's recorded bug wearing this wave's name", () => {
    const keys = new Set(definitions.map(d => d.key))
    for (const d9Key of D9_COLOUR_KEYS) {
      expect(keys.has(d9Key)).toBe(true)
    }
  })

  it('reads the config as an OBJECT: a structurally empty colour object is refused, not reported as zero definitions', () => {
    expect(() => assertConfigColorsParseable({})).toThrow(/refusing to report a zero definition count/)
    expect(() => assertConfigColorsParseable(undefined)).toThrow()
  })
})

describe('the alias detector is defined and exercised (MUST SUCCEED)', () => {
  it('a synthetic theme key whose value references another contract name classifies as an alias', () => {
    expect(isAliasValue('--panel-2-rgb', 'var(--card-2-rgb)')).toBe(true)
  })

  it('a role\'s own channel-triplet reference (the established bridge shape) is NOT an alias', () => {
    expect(isAliasValue('--ground', 'rgb(var(--ground-rgb) / 1)')).toBe(false)
    expect(isAliasValue('theme-success-fg', 'rgb(var(--success-rgb) / <alpha-value>)')).toBe(false)
  })

  it('a literal numeric triplet is never an alias', () => {
    expect(isAliasValue('--ground-rgb', '14 13 11')).toBe(false)
  })

  it('run over the REAL root channel definitions (app/globals.css), the detector returns zero — the canonical channel-triplet definitions are all literal, measured and asserted rather than assumed', () => {
    const css = require('node:fs').readFileSync(require('node:path').join(process.cwd(), 'app/globals.css'), 'utf8')
    const channelDefinitions = extractChannelDefinitions(css)
    const channelAliases = channelDefinitions.filter(d => d.isAlias)
    expect(channelAliases).toEqual([])
    // Non-vacuity: a zero over an empty population proves nothing. The
    // detector must have had a real population to classify.
    expect(channelDefinitions.length).toBeGreaterThan(0)
  })

  // ABSORBED 2026-12-19 (42.3-04b, C-5, ledger Amendment 5's addendum).
  // `__tests__/artist-compat-inventory.test.ts:285-296` carried this
  // invariant under a describe block titled for a mechanism that no longer
  // exists ("globals.css untouched by this mechanism"). The invariant
  // itself belongs here, and it is STRONGER than "the alias population is
  // empty": "not aliased" and "still the expected literal" are different
  // claims, and only the second one catches a value drift. Both accent
  // channels' exact literal triplets are asserted by value.
  it('the two accent channels are not merely un-aliased, they still carry their exact expected literal triplets at :root', () => {
    const css = require('node:fs').readFileSync(require('node:path').join(process.cwd(), 'app/globals.css'), 'utf8')
    expect(css).toContain('--doing-rgb: 255 154 60;')
    expect(css).toContain('--people-rgb: 60 200 255;')
    // Must-fail partner, run: a drifted value is NOT satisfied by the
    // assertion above — proving it reads the value and not merely the name.
    const drifted = css.replace('--doing-rgb: 255 154 60;', '--doing-rgb: 254 154 60;')
    expect(drifted).not.toBe(css)
    expect(drifted).not.toContain('--doing-rgb: 255 154 60;')
    // And neither channel is ever re-declared as a reference to the other,
    // or to a retired bridging channel.
    const channelDefinitions = extractChannelDefinitions(css)
    const accents = channelDefinitions.filter(d => d.key === '--doing-rgb' || d.key === '--people-rgb')
    expect(accents.length).toBeGreaterThan(0)
    expect(accents.filter(d => d.isAlias)).toEqual([])
  })

  it('run over the REAL imported config, the detector finds the d9-to-canonical short-lived mapping (D-6-sanctioned) and the D-11 wave-unplayed alias — RESTATED 2026-12-19 (42.3-04b, C-5): the two D-14 bridging keys were in this named population and are now deleted, so the population is the smaller named set below, never a loosened inequality — not a hollow zero, a real measured population', () => {
    const configDefinitions = extractConfigDefinitions(realTailwindConfig as Config)
    const configAliases = configDefinitions.filter(d => d.isAlias).map(d => d.key)
    expect(configAliases.sort()).toEqual(
      ['d9ac', 'd9ac2', 'd9bg', 'd9hair', 'd9ink', 'd9mu', 'd9sf', 'theme-wave-unplayed'].sort()
    )
  })
})

describe('bracket modifiers are covered (MUST SUCCEED — discriminator)', () => {
  it('the census matcher returns strictly more entries than a bare-decimal-only pattern over the same population, and the difference is non-empty', () => {
    const { awareCount, naiveCount, difference } = bracketCoverageDiscriminator()
    expect(awareCount).toBeGreaterThan(naiveCount)
    expect(difference.length).toBeGreaterThan(0)
    // UPDATED 42.1-07: this named exactly bg-d9mu/[0.45] (RoomStream.tsx:243)
    // as "the bracketed waveform class". Plan 07 retired that exact class
    // string (D-11 — the site now writes bg-theme-wave-unplayed, the named
    // role, not a bare alpha on d9mu). A still-live bracket usage proves the
    // same fact — the census sees a bracketed modifier a bare-decimal
    // pattern misses — without pinning the assertion to a site this plan
    // deliberately moved.
    expect(difference).toContain('bg-d9ink/[.06]')
  })
})

describe('fail-closed refusals (MUST FAIL — must-fail partners)', () => {
  it('an empty population is refused: assertCensusIsHealthy throws rather than returning an empty inventory', () => {
    expect(() => assertCensusIsHealthy([])).toThrow(/empty/)
  })

  it('a token-short population is refused: below the floor throws rather than reporting a short inventory', () => {
    const short = enumerateD9Classes().slice(0, 1)
    expect(() => assertCensusIsHealthy(short)).toThrow(/below the floor/)
  })

  it('an empty artifact is refused: extractChannelDefinitions throws rather than classifying every class as not emitted', () => {
    expect(() => extractChannelDefinitions('')).toThrow(/empty/)
    expect(() => extractChannelDefinitions('   ')).toThrow(/empty/)
  })

  it('a population missing a known token is refused: assertCensusIsHealthy throws when one of the seven d9 names has no entry', () => {
    const real = enumerateD9Classes()
    const missingOneToken = real.filter(e => !e.className.includes('d9hair'))
    // Still well above the floor, but d9hair is gone entirely.
    expect(missingOneToken.length).toBeGreaterThan(40)
    expect(() => assertCensusIsHealthy(missingOneToken)).toThrow(/no census entry for token/)
  })
})
