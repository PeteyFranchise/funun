// ─── ReDoS regression guard for the PDF text extractor ────────────────
// CodeQL js/redos, alert 1 on refs/heads/main:
//   "This part of the regular expression may cause exponential
//    backtracking on strings starting with '[' and containing many
//    repetitions of '()'."
//
// The TJ-array alternative's catch-all class used to be `[^[\]]`, which
// matches `(` and `)` individually, while the sibling alternative
// `\([^)]*\)` matches the same pair as one unit. Every `()` therefore had
// two parses and n pairs had 2^n, so once the closing `]` never arrived
// the engine walked all of them.
//
// This suite times OP_PATTERN_SOURCE — the pattern the module actually
// builds its RegExp from — rather than a copy pasted in here, because a
// copy would keep passing after the module regressed.

import { OP_PATTERN_SOURCE } from '@/lib/vault/pdf/test-utils/extract-pdf-text'

// The shape CodeQL named: an opening bracket, many `()` pairs, and no
// closing bracket, so every parse has to be tried before the match fails.
const PAIRS = 26
const ATTACK = '[' + '()'.repeat(PAIRS)

// The pattern as it shipped, kept ONLY as a positive control. Without it a
// green run would not distinguish "the fix works" from "the timing harness
// measures nothing" — the failure mode this repo has shipped four times.
const VULNERABLE_SOURCE =
  String.raw`\/(\w+)\s+[\d.]+\s+Tf|\[((?:<[0-9a-fA-F]*>|\([^)]*\)|[^[\]])*)\]\s*TJ|<([0-9a-fA-F]+)>\s*Tj|\(([^)]*)\)\s*Tj`

function millisToMatch(source: string, input: string): number {
  const re = new RegExp(source, 'g')
  const started = process.hrtime.bigint()
  re.exec(input)
  return Number(process.hrtime.bigint() - started) / 1e6
}

describe('the PDF content-stream operator pattern', () => {
  it('is the fixed pattern, not the ambiguous one', () => {
    // Identity check, so a future edit that reintroduces the ambiguous
    // class is named here as well as timed below.
    expect(OP_PATTERN_SOURCE).toContain(String.raw`[^[\]()]`)
    expect(OP_PATTERN_SOURCE).not.toContain(String.raw`|[^[\]])*`)
  })

  it('POSITIVE CONTROL — the old pattern really does blow up on this input', () => {
    // If this ever drops under the threshold, the input stopped being
    // pathological and the test below proves nothing.
    expect(millisToMatch(VULNERABLE_SOURCE, ATTACK)).toBeGreaterThan(150)
  }, 60_000)

  it('stays fast on the input that used to backtrack exponentially', () => {
    expect(millisToMatch(OP_PATTERN_SOURCE, ATTACK)).toBeLessThan(100)
  })

  it('does not degrade as the input grows — exponential would double each step', () => {
    const timings = [20, 24, 28, 32].map(n =>
      millisToMatch(OP_PATTERN_SOURCE, '[' + '()'.repeat(n))
    )
    for (const ms of timings) expect(ms).toBeLessThan(100)
  })

  it('still matches the operators it is meant to match', () => {
    // Guards the behaviour the narrowed class could plausibly have broken.
    const re = () => new RegExp(OP_PATTERN_SOURCE, 'g')
    expect(re().exec('/F1 12 Tf')?.[1]).toBe('F1')
    expect(re().exec('[<0041> <0042>] TJ')?.[2]).toBe('<0041> <0042>')
    expect(re().exec('[(Ab) -20 (cd)] TJ')?.[2]).toBe('(Ab) -20 (cd)')
    expect(re().exec('<00410042> Tj')?.[3]).toBe('00410042')
    expect(re().exec('(Funun) Tj')?.[4]).toBe('Funun')
  })
})
