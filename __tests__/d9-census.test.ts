// ─── d9 census tests (42.1-03, Task 1) ───────────────────────────────────
// Pure, grep-based, structural — no jsdom import, directly or transitively.
// Per the plan's AMENDED banner: "structural assertions that do NOT need
// jsdom stay in Jest — grep-based census population ... file-shape checks."
// `lib/tailwind-guard/d9-census.ts` is written specifically so it can be
// loaded here without pulling in `computed-style.ts`'s jsdom dependency.
//
// The colour-RESOLUTION half (anything calling `getComputedStyle` through
// jsdom) lives in `scripts/verify-token-contract.ts` and
// `scripts/generate-d9-baseline.ts`, never here.

import { readFileSync } from 'fs'
import path from 'path'
import {
  D9_TOKEN_NAMES,
  CENSUS_FLOOR,
  enumerateD9Classes,
  enumerateD9ClassesNaive,
  assertCensusIsHealthy,
  findInterpolatedD9Usages,
  censusSearchSpace,
} from '../lib/tailwind-guard/d9-census'

describe('the census finds the real population', () => {
  it('is above its floor and contains at least one entry for each of the seven d9 token names', () => {
    const census = enumerateD9Classes()
    expect(census.length).toBeGreaterThanOrEqual(CENSUS_FLOOR)
    for (const token of D9_TOKEN_NAMES) {
      const suffix = token.replace(/^d9/, '')
      expect(census.some(e => e.className.includes(`d9${suffix}`))).toBe(true)
    }
  })
})

describe('the census covers every modifier form in use', () => {
  it('contains a bare base utility, a bare-decimal modifier, and a bracketed modifier, with matching alpha', () => {
    const census = enumerateD9Classes()
    const names = census.map(e => e.className)
    expect(names).toContain('bg-d9mu')
    expect(names.some(n => /^bg-d9mu\/\d+$/.test(n))).toBe(true)
    // UPDATED 42.1-07: RoomStream.tsx:243's bg-d9mu/[0.45] was the original
    // exemplar named in the plan, but plan 07 (D-11) retired that exact
    // class string — RoomStream.tsx:243 now writes bg-theme-wave-unplayed,
    // the named role, not a bare alpha on d9mu. This is a text lock on a
    // retired class string, found by this plan's own enumeration and
    // reported rather than quietly edited past: the CLAIM this assertion
    // protects (the census sees a bracketed modifier a bare-decimal pattern
    // would miss) still holds, over a different, still-live exemplar.
    expect(names).toContain('bg-d9ink/[.06]')
  })
})

describe('the naive matcher is provably narrower (discriminator)', () => {
  it('a bare-decimal-only modifier pattern, over the same population, returns strictly fewer entries, and the difference is non-empty', () => {
    const census = enumerateD9Classes()
    const naive = enumerateD9ClassesNaive()
    expect(naive.length).toBeLessThan(census.length)
    const naiveSet = new Set(naive.map(e => e.className))
    const missedByNaive = census.filter(e => !naiveSet.has(e.className))
    expect(missedByNaive.length).toBeGreaterThan(0)
    // UPDATED 42.1-07: bg-d9mu/[0.45] (RoomStream.tsx:243) was the original
    // named exemplar; plan 07 retired that class string (D-11 — the site
    // now writes bg-theme-wave-unplayed). Swapped to a still-live bracket
    // usage so this discriminator keeps proving the SAME fact — the naive
    // matcher misses a bracketed modifier — over a class that still exists.
    expect(missedByNaive.some(e => e.className === 'bg-d9ink/[.06]')).toBe(true)
  })
})

describe('the census refuses an empty population (must-fail partner)', () => {
  it('throws rather than returning an empty census', () => {
    expect(() => assertCensusIsHealthy([])).toThrow(/empty/)
  })
})

describe('the census refuses a population missing a token (must-fail partner)', () => {
  it('throws when handed a census from which one d9 token is absent', () => {
    const census = enumerateD9Classes()
    const missingOne = census.filter(e => !e.className.includes('d9hair'))
    expect(() => assertCensusIsHealthy(missingOne)).toThrow(/d9hair/)
  })
})

describe('no d9 class is assembled from fragments', () => {
  it('the interpolation-adjacency scan is empty — search space: tracked .ts/.tsx under app/ and components/, test files included', () => {
    const offenders = findInterpolatedD9Usages()
    expect(offenders).toEqual([])
  })
})

describe('every baseline entry resolved (non-vacuity)', () => {
  const baselinePath = path.join(process.cwd(), '.planning/baselines/d9-computed-colour.json')
  const baseline = JSON.parse(readFileSync(baselinePath, 'utf8')) as Array<{
    className: string
    declaredExpression: string | null
    computed: string | null
    tuple: { r: number; g: number; b: number; a: number } | null
  }>

  it('no entry in the committed baseline has a null or empty resolution, and the entry count equals the census size', () => {
    const census = enumerateD9Classes()
    expect(baseline.length).toBe(census.length)
    for (const entry of baseline) {
      expect(entry.tuple).not.toBeNull()
      expect(entry.computed).not.toBeNull()
      expect(entry.computed).not.toBe('')
    }
  })

  it('the baseline is sorted by class name', () => {
    const names = baseline.map(e => e.className)
    const sorted = [...names].sort((a, b) => a.localeCompare(b))
    expect(names).toEqual(sorted)
  })
})

describe('the search space is named and non-empty', () => {
  it('walks at least one file under app/ and one under components/', () => {
    const files = censusSearchSpace()
    expect(files.some(f => f.includes(`${path.sep}app${path.sep}`))).toBe(true)
    expect(files.some(f => f.includes(`${path.sep}components${path.sep}`))).toBe(true)
  })
})
