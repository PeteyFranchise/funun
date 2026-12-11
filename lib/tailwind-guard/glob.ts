// ─── Minimal glob → RegExp translator ───────────────────────────────────
// Scoped to the shapes Tailwind's own `content` config actually uses in
// this repo (`./app/**/*.{ts,tsx}`, `./components/**/*.{ts,tsx}`) plus the
// negation prefix (`!...`) test fixtures exercise. Not a general-purpose
// glob library — no package here provides one as a direct dependency, and
// reaching into tailwindcss's bundled `fast-glob`/`micromatch` (itself the
// subject of a dated audit-gate deferral, GHSA-vfj7-8cjw-p6xm) for a guard
// script would make a security test depend on the package the deferral is
// about. `**` matches zero or more path segments, `*` matches within one
// segment, `{a,b}` is brace alternation, and a leading `!` negates the
// match. Everything else is treated as a literal.

export type CompiledGlob = {
  negated: boolean
  regexp: RegExp
  source: string
}

function escapeLiteral(ch: string): string {
  return ch.replace(/[.+^$()|[\]\\]/g, '\\$&')
}

export function globToRegExp(pattern: string): RegExp {
  const stripped = pattern.startsWith('./') ? pattern.slice(2) : pattern
  let out = ''
  let i = 0
  while (i < stripped.length) {
    const c = stripped[i]
    if (c === '*' && stripped[i + 1] === '*') {
      out += '.*'
      i += 2
      if (stripped[i] === '/') i += 1 // the following "/" is absorbed into ".*"
      continue
    }
    if (c === '*') {
      out += '[^/]*'
      i += 1
      continue
    }
    if (c === '?') {
      out += '[^/]'
      i += 1
      continue
    }
    if (c === '{') {
      const end = stripped.indexOf('}', i)
      if (end === -1) {
        out += '\\{'
        i += 1
        continue
      }
      const alternatives = stripped
        .slice(i + 1, end)
        .split(',')
        .map(alt => alt.split('').map(escapeLiteral).join(''))
      out += `(?:${alternatives.join('|')})`
      i = end + 1
      continue
    }
    out += escapeLiteral(c)
    i += 1
  }
  return new RegExp(`^${out}$`)
}

export function compileGlob(pattern: string): CompiledGlob {
  const negated = pattern.startsWith('!')
  const rest = negated ? pattern.slice(1) : pattern
  return { negated, regexp: globToRegExp(rest), source: pattern }
}

/**
 * True when `relativePath` is matched by at least one non-negated pattern
 * and by none of the negated ones that apply after it (last-match-wins,
 * same order dependency as Tailwind's own content array).
 */
export function matchesAnyGlob(relativePath: string, patterns: readonly string[]): boolean {
  const compiled = patterns.map(compileGlob)
  let matched = false
  for (const glob of compiled) {
    if (glob.regexp.test(relativePath)) {
      matched = !glob.negated
    }
  }
  return matched
}
