// ─── Per-token scope table — computed, machine-checked (42.1-02, Task 3) ──
// See lib/tailwind-guard/token-scope.ts for the full "what this proves /
// does not claim" header. This file asserts the seven required arms plus
// the provenance machinery the AMENDED plan banner added
// (CODEX-RESPONSE-261208-contract-gaps-and-ids.md).

import { readFileSync } from 'fs'
import path from 'path'
import {
  CANONICAL_TOKENS,
  POLICY_NAMES,
  buildScopeTable,
  classifyToken,
  extractPolicyBlocks,
  carriedTripletStillMatchesSource,
  SOURCELESS_ROLES,
  type Classification,
} from '../lib/tailwind-guard/token-scope'

const BASELINE_PATH = path.join(process.cwd(), '.planning/baselines/token-scope.json')

describe('token scope table — computed against the baseline', () => {
  const blocks = extractPolicyBlocks()
  const table = buildScopeTable(blocks)
  const baseline = JSON.parse(readFileSync(BASELINE_PATH, 'utf8')) as Record<string, Record<string, Classification>>

  it('the computed table matches the committed baseline (deep equality)', () => {
    const computedSorted: Record<string, Record<string, Classification>> = {}
    for (const token of [...CANONICAL_TOKENS].sort()) {
      computedSorted[token] = {}
      for (const policy of [...POLICY_NAMES].sort()) {
        computedSorted[token][policy] = table[token][policy]
      }
    }
    expect(computedSorted).toEqual(baseline)
  })

  it('non-vacuity: all three classifications appear, the token count matches the contract document\'s role count (21: 20 new roles + border), and every registered policy has a real, non-empty extracted block (42.2-01, W-3: the title no longer states a policy count, because the assertions below carry it)', () => {
    const seen = new Set<Classification>()
    for (const token of CANONICAL_TOKENS) {
      for (const policy of POLICY_NAMES) {
        seen.add(table[token][policy])
      }
    }
    expect(seen).toEqual(new Set<Classification>(['DECLARES', 'CONSUMES', 'ABSENT']))
    expect(CANONICAL_TOKENS.length).toBe(21)

    // The real non-vacuity arms (42.2-01, W-9's correction): neither can be
    // satisfied by a list whose length equals its own length.
    // 1. Key-set equality across the two independently-maintained lists.
    //    extractPolicyBlocks() returns a hand-written object literal, keyed
    //    separately from POLICY_NAMES -- add a policy to POLICY_NAMES and
    //    forget extractPolicyBlocks, and blocks[policy] is undefined, which
    //    classifyToken would read as a uniformly ABSENT column rather than
    //    failing loudly.
    expect(Object.keys(blocks).sort()).toEqual([...POLICY_NAMES].sort())

    // 2. Every extracted block body is real: non-empty, and contains at
    //    least one custom-property declaration. A selector regex matching
    //    nothing returns '' and would produce a fully-ABSENT column that
    //    looks like a finding rather than a parser failure.
    for (const policy of POLICY_NAMES) {
      const body = blocks[policy]
      expect(typeof body).toBe('string')
      expect(body.trim().length).toBeGreaterThan(0)
      expect(body).toMatch(/--[a-z0-9-]+\s*:/)
    }
  })

  it('must-fail partner: key-set equality can fail — a POLICY_NAMES entry with no matching extracted block is detected, not silently read as ABSENT', () => {
    const driftedPolicyNames = [...POLICY_NAMES, 'a-policy-nobody-extracts'] as unknown as typeof POLICY_NAMES
    expect(() => expect(Object.keys(blocks).sort()).toEqual([...driftedPolicyNames].sort())).toThrow()
  })

  it('must-fail partner: a selector matching nothing (empty block body) fails the non-empty assertion rather than passing as a quiet ABSENT column', () => {
    const emptyBody = ''
    expect(() => expect(emptyBody.trim().length).toBeGreaterThan(0)).toThrow()
  })

  it('the known masking case is detected: the admin base policy DECLARES the hairline token', () => {
    expect(table.border['admin-dark-base']).toBe('DECLARES')
  })

  it('the known inheriting case is detected: the buyer dark policy CONSUMES the hairline token', () => {
    expect(table.border['buyer-dark-override']).toBe('CONSUMES')
  })

  it('the greenfield roles (doing, people, earnings) are genuinely ABSENT in all five policies', () => {
    for (const token of ['doing', 'people', 'earnings'] as const) {
      for (const policy of POLICY_NAMES) {
        expect(table[token][policy]).toBe('ABSENT')
      }
    }
  })

  it("selp's near-miss names (--panel2, --border2, no hyphen) do not falsely classify as DECLARES for the canonical panel-2 / border-2", () => {
    expect(blocks['selp-dark']).toMatch(/--panel2:/)
    expect(blocks['selp-dark']).toMatch(/--border2:/)
    expect(blocks['selp-dark']).not.toMatch(/--panel-2:/)
    expect(blocks['selp-dark']).not.toMatch(/--border-2:/)
    expect(table['panel-2']['selp-dark']).toBe('ABSENT')
    expect(table['border-2']['selp-dark']).toBe('ABSENT')
  })

  it('must-fail partner: the classifier can change its answer — removing a declaration from a theme string changes its classification away from DECLARES', () => {
    const mutatedAdminBase = blocks['admin-dark-base'].replace('--border:rgba(255,255,255,.08);', '')
    expect(mutatedAdminBase).not.toBe(blocks['admin-dark-base'])
    const before = classifyToken(blocks['admin-dark-base'], 'border')
    const after = classifyToken(mutatedAdminBase, 'border')
    expect(before).toBe('DECLARES')
    expect(after).not.toBe('DECLARES')
    expect(after).toBe('ABSENT')
  })

  it('must-fail partner: the classifier refuses an empty input rather than reporting a clean ABSENT sheet', () => {
    expect(() => classifyToken('', 'border')).toThrow(/refusing an empty/)
    expect(() => classifyToken('   ', 'ground')).toThrow(/refusing an empty/)
  })

  it('the module header states that no surface is claimed as absorbed, and names absorption as an open question with its owner', () => {
    const src = readFileSync(path.join(process.cwd(), 'lib/tailwind-guard/token-scope.ts'), 'utf8')
    expect(src).toMatch(/does not claim[\s\S]*absorbed/i)
    expect(src.toLowerCase()).toContain('open question')
  })
})

describe('provenance (CODEX-RESPONSE-261208-contract-gaps-and-ids.md ruling 1) — the three sourceless roles', () => {
  const globalsCss = readFileSync(path.join(process.cwd(), 'app/globals.css'), 'utf8')

  it('the sourceless-role set is named exactly {panel-2, ink-3, border-2}', () => {
    expect([...SOURCELESS_ROLES].sort()).toEqual(['border-2', 'ink-3', 'panel-2'])
  })

  it('each sourceless role\'s carried channel triplet still equals its cited legacy source — the carry has not drifted', () => {
    const panel2 = carriedTripletStillMatchesSource(globalsCss, 'panel-2-rgb', 'card-2')
    expect(panel2.matches).toBe(true)
    expect(panel2.canonicalTriplet).toBe('22 22 24')

    const ink3 = carriedTripletStillMatchesSource(globalsCss, 'ink-3-rgb', 'lav-dim')
    expect(ink3.matches).toBe(true)
    expect(ink3.canonicalTriplet).toBe('139 139 151')

    const border2 = carriedTripletStillMatchesSource(globalsCss, 'border-2-rgb', 'border-strong')
    expect(border2.matches).toBe(true)
    expect(border2.canonicalTriplet).toBe('255 255 255')
  })

  it('must-fail partner: a deliberately mismatched triplet is detected as NOT matching', () => {
    const mutated = globalsCss.replace('--panel-2-rgb: 22 22 24;', '--panel-2-rgb: 1 2 3;')
    expect(mutated).not.toBe(globalsCss)
    const result = carriedTripletStillMatchesSource(mutated, 'panel-2-rgb', 'card-2')
    expect(result.matches).toBe(false)
  })

  it('no public variable name encodes the lifecycle marks (no "-provisional" suffix anywhere in app/globals.css)', () => {
    expect(globalsCss).not.toMatch(/--[a-z0-9-]*-provisional/)
  })
})

// UPDATED 42.1-06: the "refuses a missing globals.css path" describe block
// that used to live here was removed. `extractPolicyBlocks` no longer
// takes a path argument at all -- D-8 deleted the two room-wrapper
// policies, which were the only reason this function ever read
// app/globals.css from disk. The three remaining policies (buyer, admin,
// Selects player) come entirely from already-imported theme-module
// constants, so there is no file-read path left to fail closed on.
