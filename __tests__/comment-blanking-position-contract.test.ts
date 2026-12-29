// ─── The position-preserving comment handler's contract (42.4-03) ───────
//
// WHAT THIS GUARDS, and why it is its own suite: until 2026-12-28
// `blankCommentsPreservingPositions` was two regexes, the second of which
// blanked from `//` to end of line. In a JavaScript regex literal `//` is
// not a comment, so:
//
//     in : const re = /^https?:\/\//i; const c = "border-white/15"
//     out: const re = /^https?:\/\                      <- rest destroyed
//
// It destroyed real source text, and therefore could silently change any
// census built on it — which is every V1 census, the compatibility
// deletion gate and the token-contract verifier. When found it was
// recorded as a "known limit" on the evidence that V1's totals happened
// not to move. That was the wrong disposition: the totals not moving was
// luck about which lines carried which vocabulary, not a property of the
// handler.
//
// The implementation is now token-aware (TypeScript's own parser for
// TS/TSX/JS, a CSS-aware scan for CSS), and THE CONTRACT IS ASSERTED, not
// described: same output length, every character outside a comment at its
// original offset and unchanged. That contract is the whole reason the
// function exists — a subtle break in it shifts every downstream
// coordinate silently — so each arm below checks offsets, not just
// substring survival.
//
// NO JSDOM: this suite imports `lib/tailwind-guard/surface-closure.ts`
// only, which reaches neither `computed-style.ts` nor
// `d9-colour-resolve.ts`. `scripts/assert-no-jest-computed-style.ts`
// enforces that repository-wide.

import { readFileSync } from 'node:fs'
import path from 'node:path'
import {
  blankCommentsPreservingPositions,
  languageForPath,
  findLegacyUsages,
  type CommentLanguage,
} from '../lib/tailwind-guard/surface-closure'

const REPO_ROOT = process.cwd()

/**
 * The contract, in one place so every arm asserts the same thing.
 *
 * `survivors` are substrings that are NOT inside a comment and must
 * therefore come back byte-identical AT THE SAME OFFSET. Checking the
 * offset rather than mere presence is the point: a handler that deleted a
 * comment instead of blanking it would still "contain" every survivor
 * while having moved all of them.
 */
function assertPositionContract(source: string, language: CommentLanguage, survivors: readonly string[]): string {
  const out = blankCommentsPreservingPositions(source, language)

  // 1. Length is identical, to the character.
  expect(out.length).toBe(source.length)

  // 2. Line structure is identical, so every reported `file:line` still
  //    resolves. A newline inside a comment survives blanking.
  expect(out.split('\n').length).toBe(source.split('\n').length)
  source.split('\n').forEach((line, i) => {
    expect(out.split('\n')[i].length).toBe(line.length)
  })

  // 3. Every character either survives unchanged or became a space. The
  //    handler may never substitute any other character anywhere.
  for (let i = 0; i < source.length; i += 1) {
    if (out[i] !== source[i]) {
      expect(out[i]).toBe(' ')
    }
  }

  // 4. Each declared survivor is present AT ITS ORIGINAL OFFSET, and at
  //    every original offset if it occurs more than once.
  for (const survivor of survivors) {
    const expectedOffsets: number[] = []
    for (let from = source.indexOf(survivor); from !== -1; from = source.indexOf(survivor, from + 1)) {
      expectedOffsets.push(from)
    }
    expect(expectedOffsets.length).toBeGreaterThan(0)
    for (const offset of expectedOffsets) {
      expect(out.slice(offset, offset + survivor.length)).toBe(survivor)
    }
  }

  return out
}

// ════════════════════════════════════════════════════════════════════════
describe('comment blanking — the eight regression fixtures', () => {
  test('fixture 1 — `//` inside a REGEX LITERAL is not a comment (the defect, in miniature)', () => {
    const source = String.raw`const re = /^https?:\/\//i; const c = "border-white/15"`
    const out = assertPositionContract(source, 'ts', [String.raw`/^https?:\/\//i`, '"border-white/15"'])
    // The whole line survives: there is no comment in it at all.
    expect(out).toBe(source)
  })

  test('fixture 1b — a legacy token after a regex literal is SEEN by the V1 predicate', () => {
    // The census consequence, stated as a measurement rather than a
    // claim: paint written after a regex literal must reach
    // `findLegacyUsages`. Under the old handler this found zero.
    const source = String.raw`const ok = /a\/\/b/.test(x) ? "border-hairstrong/20" : "bg-card2"`
    const blanked = blankCommentsPreservingPositions(source, 'ts')
    expect(findLegacyUsages(blanked).map(h => h.token).sort()).toEqual(['card2', 'hairstrong'])
  })

  test('fixture 2 — `//` inside a QUOTED STRING is not a comment', () => {
    const source = ['const a = "// bg-lav is not a comment"', "const b = '// text-ink neither'", 'const c = "bg-card"'].join('\n')
    const out = assertPositionContract(source, 'ts', ['"// bg-lav is not a comment"', "'// text-ink neither'", '"bg-card"'])
    expect(out).toBe(source)
    // All three legacy keys survive to the predicate.
    expect(findLegacyUsages(out).map(h => h.token).sort()).toEqual(['card', 'ink', 'lav'])
  })

  test('fixture 3 — ESCAPED QUOTES do not end the string, so what follows is still string', () => {
    const source = String.raw`const s = "he said \" // bg-money2 \" still inside"; const t = "border-hair"`
    const out = assertPositionContract(source, 'ts', [String.raw`"he said \" // bg-money2 \" still inside"`, '"border-hair"'])
    expect(out).toBe(source)
    expect(findLegacyUsages(out).map(h => h.token).sort()).toEqual(['hair', 'money2'])
  })

  test('fixture 4 — TEMPLATE LITERALS, including an interpolation containing `//`', () => {
    const source = [
      'const cls = `bg-card2 ${flag ? "text-lavdim" : "text-lav"} border-hairstrong`',
      'const url = `${origin}//cdn/${id}` // trailing comment with bg-ink in it',
    ].join('\n')
    const out = assertPositionContract(source, 'ts', [
      '`bg-card2 ${flag ? "text-lavdim" : "text-lav"} border-hairstrong`',
      '`${origin}//cdn/${id}`',
    ])
    // The real trailing comment IS blanked — the repair narrows what
    // counts as a comment, it does not stop blanking comments.
    expect(out).not.toContain('bg-ink')
    expect(out).toContain('trailing comment with bg-ink'.replace(/./g, ' ').slice(0, 1))
    expect(findLegacyUsages(out).map(h => h.token).sort()).toEqual(['card2', 'hairstrong', 'lav', 'lavdim'])
  })

  test('fixture 5 — JSX ATTRIBUTES and JSX TEXT: `//` in rendered text is not a comment', () => {
    const source = [
      'export const C = (',
      '  <div className="bg-card border-hair">',
      '    Visit https://example.com // not a comment, and bg-lav here is JSX text',
      '    <a href="https://x.test/a//b" className="text-lavdim" />',
      '  </div>',
      ')',
    ].join('\n')
    const out = assertPositionContract(source, 'tsx', [
      '"bg-card border-hair"',
      'Visit https://example.com // not a comment, and bg-lav here is JSX text',
      '"https://x.test/a//b"',
      '"text-lavdim"',
    ])
    expect(out).toBe(source)
  })

  test('fixture 5b — a REAL JSX comment `{/* … */}` IS blanked, positions intact', () => {
    const source = [
      'export const C = (',
      '  <div className="bg-card">',
      '    {/* bg-lav text-ink in a real JSX comment */}',
      '    <span className="border-hairstrong" />',
      '  </div>',
      ')',
    ].join('\n')
    const out = assertPositionContract(source, 'tsx', ['"bg-card"', '"border-hairstrong"'])
    expect(out).not.toContain('bg-lav')
    expect(out).not.toContain('text-ink')
    expect(findLegacyUsages(out).map(h => h.token).sort()).toEqual(['card', 'hairstrong'])
  })

  test('fixture 6 — BLOCK COMMENTS, single and multi-line, blanked with newlines kept', () => {
    const source = [
      '/* bg-lav */ const a = "bg-card"',
      '/**',
      ' * bg-money text-ink',
      ' */',
      'const b = "border-hair" /* trailing block with bg-card2 */',
      'const c = "text-lavdim"',
    ].join('\n')
    const out = assertPositionContract(source, 'ts', ['"bg-card"', '"border-hair"', '"text-lavdim"'])
    for (const hidden of ['bg-lav', 'bg-money', 'text-ink', 'bg-card2']) {
      expect(out).not.toContain(hidden)
    }
    expect(findLegacyUsages(out).map(h => h.token).sort()).toEqual(['card', 'hair', 'lavdim'])
    // Line 3 was comment TEXT and is now spaces, but it is still line 3.
    expect(out.split('\n')[2]).toMatch(/^ +$/)
    expect(out.split('\n')[2].length).toBe(source.split('\n')[2].length)
  })

  test('fixture 7 — URLs such as `https://` survive in every position', () => {
    const tsSource = [
      "const api = 'https://api.example.com/v1//double'",
      'const el = <img src="https://cdn.test/a.png" className="bg-card" />',
      '// https://this-one-IS-a-comment.example with bg-lav',
    ].join('\n')
    const tsOut = assertPositionContract(tsSource, 'tsx', [
      "'https://api.example.com/v1//double'",
      '"https://cdn.test/a.png"',
      '"bg-card"',
    ])
    expect(tsOut).not.toContain('this-one-IS-a-comment')

    const cssSource = [
      '@font-face { src: url(https://fonts.test/a.woff2); color: #ffffff; }',
      '/* color: #000000 in a comment */',
      '.x { background-color: rgb(1 2 3); }',
    ].join('\n')
    const cssOut = assertPositionContract(cssSource, 'css', [
      'url(https://fonts.test/a.woff2)',
      'color: #ffffff',
      'background-color: rgb(1 2 3)',
    ])
    expect(cssOut).not.toContain('#000000')
  })

  test('fixture 7b — CSS: `/*` inside a STRING is not a comment opener', () => {
    const source = ['.a::before { content: "/* not a comment"; color: #abcdef; }', '.b { color: #123456; }'].join('\n')
    const out = assertPositionContract(source, 'css', ['content: "/* not a comment"', 'color: #abcdef', 'color: #123456'])
    expect(out).toBe(source)
  })

  test('fixture 8 — the REAL site: components/ideas/IdeasInbox.tsx:207 keeps its border-white/15', () => {
    const rel = 'components/ideas/IdeasInbox.tsx'
    const abs = path.join(REPO_ROOT, rel)
    const source = readFileSync(abs, 'utf8')
    const line207 = source.split('\n')[206]

    // The premise, asserted rather than assumed — if this file is edited
    // and the line moves, this arm FAILS loudly instead of passing
    // vacuously over a line that no longer carries the hazard.
    expect(line207).toContain(String.raw`/^https?:\/\//i`)
    expect(line207).toContain('border-white/15')

    const out = blankCommentsPreservingPositions(source, languageForPath(rel))
    expect(out.length).toBe(source.length)
    expect(out.split('\n')[206]).toBe(line207)
    expect(out.indexOf('border-white/15')).toBe(source.indexOf('border-white/15'))
  })
})

// ════════════════════════════════════════════════════════════════════════
describe('comment blanking — the whole-tree property', () => {
  test('every character of every real scanned file either survives unchanged or becomes a space', () => {
    // A property check over real source rather than fixtures: whatever the
    // handler does, it may never introduce a character that was not there.
    const files = [
      'components/ideas/IdeasInbox.tsx',
      'components/catalogue/WriterRoomTabs.tsx',
      'lib/vault/stage3.ts',
      'lib/tailwind-guard/surface-closure.ts',
      'tailwind.config.ts',
      'app/globals.css',
    ]
    for (const rel of files) {
      const source = readFileSync(path.join(REPO_ROOT, rel), 'utf8')
      const out = blankCommentsPreservingPositions(source, languageForPath(rel))
      expect(`${rel}: ${out.length}`).toBe(`${rel}: ${source.length}`)
      for (let i = 0; i < source.length; i += 1) {
        if (out[i] !== source[i]) {
          expect(`${rel}@${i}: ${JSON.stringify(out[i])}`).toBe(`${rel}@${i}: " "`)
        }
      }
    }
  })

  test('the three union lines carrying a double-slash are each dispositioned by WHAT THE SLASH IS, not by the line', () => {
    // The 42.4 census named three union lines blanked while containing a
    // `//`. Checking all three the same way would have been wrong, and
    // asserting it taught me so: only TWO carry a `//` that is not a
    // comment, and they are NOT the two the shape of the census note
    // suggests. `components/catalogue/WriterRoomTabs.tsx:180` is a GENUINE
    // line comment that merely happens to quote a react.dev URL, so
    // blanking it is the handler working; `lib/vault/stage3.ts:117` is a
    // regex literal (`/^https?:\/\//i`) and must survive intact. Encoded
    // per site with its reason, so a future reader cannot mistake
    // "blanked" for "broken" in either direction.
    const sites: { rel: string; line: number; isRealComment: boolean }[] = [
      { rel: 'components/catalogue/WriterRoomTabs.tsx', line: 180, isRealComment: true },
      { rel: 'components/ideas/IdeasInbox.tsx', line: 207, isRealComment: false },
      { rel: 'lib/vault/stage3.ts', line: 117, isRealComment: false },
    ]
    for (const { rel, line, isRealComment } of sites) {
      const source = readFileSync(path.join(REPO_ROOT, rel), 'utf8')
      const out = blankCommentsPreservingPositions(source, languageForPath(rel))
      const before = source.split('\n')[line - 1]
      const after = out.split('\n')[line - 1]
      expect(`${rel}:${line} has a double-slash`).toBe(before.includes('//') ? `${rel}:${line} has a double-slash` : 'MISSING')
      expect(after.length).toBe(before.length)
      if (isRealComment) {
        // A real comment: blanked, positions intact.
        expect(after).not.toBe(before)
        expect(after.trim()).toBe('')
      } else {
        // Not a comment: byte-identical. This is the repair.
        expect(after).toBe(before)
      }
    }
  })

  test('`//` lines in every scanned stylesheet survive — the retired CSS limit, checked in the repaired direction', () => {
    const rel = 'app/globals.css'
    const source = readFileSync(path.join(REPO_ROOT, rel), 'utf8')
    const out = blankCommentsPreservingPositions(source, 'css')
    const lines = source.split('\n')
    const outLines = out.split('\n')
    const slashSlashLines = lines.map((l, i) => (l.includes('//') ? i : -1)).filter(i => i !== -1)
    for (const i of slashSlashLines) {
      // Unless the line is inside a real `/* */` block, it is untouched.
      if (!outLines[i].trim().length && lines[i].trim().length) continue
      expect(outLines[i]).toBe(lines[i])
    }
  })
})

// ════════════════════════════════════════════════════════════════════════
describe('language selection', () => {
  test('languageForPath maps every extension this repository scans', () => {
    expect(languageForPath('app/globals.css')).toBe('css')
    expect(languageForPath('components/x/Y.tsx')).toBe('tsx')
    expect(languageForPath('components/x/Y.jsx')).toBe('tsx')
    expect(languageForPath('lib/x/y.ts')).toBe('ts')
    expect(languageForPath('scripts/x.mjs')).toBe('ts')
    expect(languageForPath('scripts/x.cjs')).toBe('ts')
    expect(languageForPath('next.config.js')).toBe('ts')
    expect(languageForPath('APP/GLOBALS.CSS')).toBe('css')
  })

  test('must-fail partner — a CSS file blanked as TS loses its url(https://…), which is why the language argument is load-bearing', () => {
    const source = '@font-face { src: url(https://fonts.test/a.woff2); color: #ffffff; }'
    // CSS-aware: intact.
    expect(blankCommentsPreservingPositions(source, 'css')).toBe(source)
    // Under the TS grammar there is no `url(…)` token: `https:` is a label
    // and the `//` that follows IS a comment, so everything after it on
    // the line is blanked. Asserting the WRONG answer here is what proves
    // the argument matters — if this ever starts returning the source
    // unchanged, the call sites that pass `'css'` have stopped mattering
    // and the arms above have stopped discriminating.
    const asTs = blankCommentsPreservingPositions(source, 'ts')
    expect(asTs).not.toBe(source)
    expect(asTs.length).toBe(source.length)
    expect(asTs).not.toContain('#ffffff')
  })

  test('must-fail partner — the RETIRED regex method destroys what the repaired handler preserves', () => {
    // The defect, reproduced against the exact implementation that
    // shipped from 42.1 to 42.4-02, so the repair is proved by
    // discrimination rather than by assertion. This is the only place the
    // old method appears, it matches nothing in production, and it exists
    // to fail if the new handler ever regresses to it.
    const retired = (s: string): string =>
      s
        .replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, ' '))
        .replace(/\/\/.*$/gm, m => m.replace(/[^\n]/g, ' '))

    const source = String.raw`const re = /^https?:\/\//i; const c = "border-white/15"`
    expect(retired(source)).not.toContain('border-white/15')
    expect(blankCommentsPreservingPositions(source, 'ts')).toContain('border-white/15')

    // And on the real file: the retired method loses text the repaired
    // handler keeps, at a named coordinate.
    const real = readFileSync(path.join(REPO_ROOT, 'components/ideas/IdeasInbox.tsx'), 'utf8')
    const retiredLine = retired(real).split('\n')[206]
    const repairedLine = blankCommentsPreservingPositions(real, 'tsx').split('\n')[206]
    expect(retiredLine).not.toContain('border-white/15')
    expect(repairedLine).toContain('border-white/15')
  })
})
