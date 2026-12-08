// ─── The harness checking itself ─────────────────────────────────────────
// Before any sentinel assertion in this phase can be trusted, two things
// about the test runtime must be proven, not assumed: that the installed
// jsdom actually substitutes var(...) custom properties inside
// getComputedStyle (only jsdom 31.0.x does — see
// lib/tailwind-guard/computed-style.ts and 42.1-RESEARCH.md §5.2), and that
// the Node process running this suite satisfies the floor jsdom itself
// declares. Every arm below is paired with a must-fail partner so neither
// guard is a function that has only ever returned true.

import {
  buildComputedStyleDocument,
  checkNodeFloor,
  evaluateNodeFloor,
  probeVarSubstitution,
} from '@/lib/tailwind-guard/computed-style'
import fs from 'node:fs'

describe('probeVarSubstitution — does this jsdom substitute var() at all', () => {
  it('[MUST SUCCEED] the installed engine substitutes the triplet to a resolved rgb() form', () => {
    const result = probeVarSubstitution()
    // Non-vacuity first: a computed style of empty string would satisfy
    // the "not vacuous" check below for free — assert real content exists
    // before asserting anything about its shape.
    expect(result.computedTriplet.length).toBeGreaterThan(0)
    expect(result.substituted).toBe(true)
    expect(result.computedTriplet).toBe('rgb(26, 24, 21)')
  })

  it('[paired with the row above] the unsubstituted var() shape is not what came back', () => {
    const result = probeVarSubstitution()
    // Paired with the equality assertion above so a null/empty result
    // cannot satisfy this negative check alone.
    expect(result.computedTriplet.length).toBeGreaterThan(0)
    expect(result.computedTriplet).not.toContain('var(')
  })

  it('[MUST SUCCEED] the literal control rule is unchanged — the engine did not collapse everything to one value', () => {
    const result = probeVarSubstitution()
    expect(result.computedLiteral).toBe('rgb(26, 24, 21)')
  })
})

describe('var() cascade through an ancestor sentinel — the harness mechanism D-9 depends on', () => {
  const css = `
    :root { --p: 26 24 21; }
    .ancestor { }
    .target { background-color: rgb(var(--p) / var(--tw-bg-opacity, 1)); }
    .unrelated { color: rgb(var(--q) / 1); }
    :root { --q: 10 20 30; }
  `
  const markup = `<!doctype html><html><body>
    <div class="ancestor" id="ancestor">
      <div class="target" id="target"></div>
      <div class="unrelated" id="unrelated"></div>
    </div>
  </body></html>`

  it('[MUST SUCCEED] a triplet sentinel set inline on an ancestor reaches the descendant computed background', () => {
    const sentinelMarkup = markup.replace(
      'id="ancestor"',
      'id="ancestor" style="--p: 1 2 3"'
    )
    const doc = buildComputedStyleDocument(css, sentinelMarkup)
    const bg = doc.getComputedProperty('#target', 'background-color')
    expect(bg).toBe('rgb(1, 2, 3)')
  })

  it('[MUST SUCCEED] an unrelated token in the same document did not move', () => {
    const sentinelMarkup = markup.replace(
      'id="ancestor"',
      'id="ancestor" style="--p: 1 2 3"'
    )
    const doc = buildComputedStyleDocument(css, sentinelMarkup)
    const unrelated = doc.getComputedProperty('#unrelated', 'color')
    expect(unrelated).toBe('rgb(10, 20, 30)')
  })

  it('[MUST SUCCEED, the hex-sentinel trap] a hex sentinel is invalid, not a pass', () => {
    // 42.1-RESEARCH.md §3.4's trap: a hex sentinel satisfies "the old
    // value is absent" while proving nothing, because the triplet
    // consumer cannot parse a hex string as space-separated channels.
    // This is why D-9 needs both the "IS the sentinel" arm and the
    // "old hex is absent" arm — a broken variable can satisfy either one
    // alone.
    const hexSentinelMarkup = markup.replace(
      'id="ancestor"',
      'id="ancestor" style="--p: #010203"'
    )
    const doc = buildComputedStyleDocument(css, hexSentinelMarkup)
    const bg = doc.getComputedProperty('#target', 'background-color')
    expect(bg).toBe('rgba(0, 0, 0, 0)')
  })
})

describe('checkNodeFloor / evaluateNodeFloor — the runtime floor guard', () => {
  it('[MUST SUCCEED] the floor guard accepts this runtime, against the range read from node_modules/jsdom/package.json', () => {
    const pkgPath = require.resolve('jsdom/package.json')
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8')) as { engines?: { node?: string } }
    const liveRange = pkg.engines?.node
    expect(typeof liveRange).toBe('string')

    const result = checkNodeFloor()
    expect(result.parsed).toBe(true)
    expect(result.satisfied).toBe(true)
    // Cross-checked against an independent read of the same file, not a
    // retyped copy, so the test and the guard cannot silently drift apart.
    expect(result.range).toBe(liveRange)
  })

  it('[MUST FAIL partner] the floor guard refuses a version string below the parsed floor', () => {
    const result = evaluateNodeFloor('^22.22.2 || ^24.15.0 || >=26.0.0', 'v18.19.0')
    expect(result.parsed).toBe(true)
    expect(result.satisfied).toBe(false)
  })

  it('[MUST FAIL partner] the floor guard refuses an unparseable range rather than defaulting to satisfied', () => {
    const result = evaluateNodeFloor('~22.x', 'v24.15.0')
    expect(result.parsed).toBe(false)
    expect(result.satisfied).toBe(false)
  })

  it('[MUST FAIL partner] the floor guard refuses an unparseable node version rather than defaulting to satisfied', () => {
    const result = evaluateNodeFloor('^22.22.2', 'not-a-version')
    expect(result.parsed).toBe(false)
    expect(result.satisfied).toBe(false)
  })
})
