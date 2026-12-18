// ─── lib/source-text/strip-comments.ts — the shared TS-source stripper ────
// 42.2-04 (D-11). Pins the exact behaviour, including the known-imperfect
// cases, so a future "improvement" has to change a test on purpose rather
// than discover the limitation in production.

import { stripComments } from '@/lib/source-text/strip-comments'

describe('stripComments', () => {
  it('strips a // line comment, leaving the code before it', () => {
    expect(stripComments('const x = 1 // trailing comment')).toBe('const x = 1 ')
  })

  it('strips a /* */ block comment, including one spanning multiple lines', () => {
    const src = 'const a = 1\n/* this\nspans\nlines */\nconst b = 2'
    expect(stripComments(src)).toBe('const a = 1\n\nconst b = 2')
  })

  it('strips a comment that explains a retirement in prose, so prose can never satisfy a live-usage scan', () => {
    const src = '// money/money2 retired — see D-6\nconst c = "bg-theme-panel"'
    expect(stripComments(src)).toBe('\nconst c = "bg-theme-panel"')
  })

  it('leaves real code untouched when there is no comment at all', () => {
    const src = 'export function f() { return "bg-card2" }'
    expect(stripComments(src)).toBe(src)
  })

  it('handles multiple comments in one file, in order', () => {
    const src = '// one\nconst a = 1 /* two */ const b = 2 // three'
    expect(stripComments(src)).toBe('\nconst a = 1  const b = 2 ')
  })

  // ─── Known-imperfect cases, pinned on purpose (module header LIMITATION) ─
  // This is NOT a tokenizer: it has no concept of "inside a string literal."
  // Every current caller scans source for Tailwind class names or identifier
  // text, where a string literal containing `//` or `/* */` is not a
  // realistic input — but the boundary is asserted here so it can never be
  // "discovered" silently in a caller that violates that assumption.

  it('KNOWN LIMITATION: a // inside a string literal is stripped as if it were a real comment', () => {
    const src = 'const url = "https://example.com"'
    expect(stripComments(src)).toBe('const url = "https:')
  })

  it('KNOWN LIMITATION: a /* */-shaped sequence inside a string literal is stripped as if it were a real comment', () => {
    const src = 'const s = "a /* not a comment */ b"'
    expect(stripComments(src)).toBe('const s = "a  b"')
  })
})
