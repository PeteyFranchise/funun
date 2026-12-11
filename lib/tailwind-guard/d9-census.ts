// ─── d9 class census (42.1-03) ───────────────────────────────────────────
// WHAT THIS MODULE PROVES: the real population of d9 colour utility CLASSES
// written anywhere under app/ or components/ today — as class-name strings,
// not as resolved colours. Resolving a colour requires `getComputedStyle`
// through jsdom, which this module deliberately does NOT import (directly
// or transitively) so it can be loaded by an ordinary Jest test. The colour
// RESOLUTION step lives in `lib/tailwind-guard/d9-colour-resolve.ts`, a
// separate module imported only by `scripts/verify-token-contract.ts` and
// `scripts/generate-d9-baseline.ts` — never by a Jest test file. See the
// plan's AMENDED banner: "anything that resolves a COMPUTED STYLE runs
// OUTSIDE Jest."
//
// SEARCH SPACE: tracked files under `app/` and `components/`, every `.ts`
// and `.tsx`, `*.test.tsx` INCLUDED. `tailwind.config.ts:9`'s content glob
// is `./components/**/*.{ts,tsx}`, which matches `*.test.tsx` — a class
// written in a test file reaches the compiler and emits. `lib/` is
// deliberately EXCLUDED: it sits outside that content glob, so a Tailwind
// class literal written there has never produced CSS (measured in
// 42.1-RESEARCH.md §3.3 against `lib/playbook/markdown-components.tsx`).
//
// VARIANT PREFIXES (`hover:`, `md:`, `disabled:`, `placeholder:`, ...) are
// STRIPPED for the census: a variant changes the selector, not the colour
// function a class resolves through. That is a narrowing decision, not an
// oversight — recorded here so a reader does not mistake it for a gap.

import { readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'

export const D9_TOKEN_NAMES = ['d9bg', 'd9sf', 'd9ink', 'd9mu', 'd9ac2', 'd9ac', 'd9hair'] as const
export type D9TokenName = (typeof D9_TOKEN_NAMES)[number]

// Below this floor the census is treated as broken, not merely small. The
// real count (68, measured in this checkout at the time this module was
// written) is NEVER asserted directly — this phase's own research recorded
// five different true counts for this population depending on
// classification, and an acceptance criterion pinned to a remembered number
// turns a real future change into a test failure for the wrong reason.
export const CENSUS_FLOOR = 40

const SEARCH_ROOTS = ['app', 'components']
const FILE_EXTENSIONS = ['.ts', '.tsx']

// Utility prefixes this census covers. Measured against the real checkout
// (42.1-03): bg-, text-, border-, accent-, decoration-, ring-. No directional
// border variant (border-t-, border-l-, ...) is live for a d9 token today;
// if one is ever added it falls outside PREFIX_GROUP and the floor-and-token
// non-vacuity checks exist precisely to surface that kind of silent gap.
export const PREFIX_GROUP = '(?:bg|text|border|accent|decoration|ring)'

// A chain of zero or more Tailwind variant prefixes (`hover:`, `md:`,
// `disabled:`, `placeholder:`, `focus:`, ...), stripped by the match itself
// rather than by a second pass, so the captured class is already bare.
export const VARIANT_CHAIN = '(?:[a-zA-Z0-9_-]+:)*'

// The modifier group: bare decimal (`/10`), OR a bracketed decimal that
// accepts BOTH a leading-dot spelling (`/[.45]`) and a leading-zero spelling
// (`/[0.45]`) — both are live in this checkout for the same token. A
// modifier pattern restricted to `/[0-9.]+` (no bracket support) is the
// "naive" matcher this module also exposes, deliberately, as the
// discriminator arm's narrower comparator.
//
// Exported (42.1-07) so a caller that needs FILE:LINE granularity for a
// single named token (the plan 07 divergence gate, which the file-level
// `CensusEntry` shape above cannot report) builds its own regex from the
// SAME modifier group rather than redefining an equivalent one — "use it,
// do not reimplement it."
export const MODIFIER_GROUP = String.raw`(?:/(?:\[[0-9]*\.?[0-9]+\]|[0-9]+(?:\.[0-9]+)?))?`
const NAIVE_MODIFIER_GROUP = String.raw`(?:/[0-9.]+)?`

function tokenAlternation(): string {
  // Longest-first so the alternation does not prefer a shorter token name
  // that is itself a prefix of a longer one (`d9ac` is a prefix of
  // `d9ac2`), even though the trailing boundary check below would also
  // catch a wrong partial match via backtracking.
  return [...D9_TOKEN_NAMES].sort((a, b) => b.length - a.length).join('|')
}

function buildCensusRegex(modifierGroup: string): RegExp {
  return new RegExp(
    `(?<![\\w:-])${VARIANT_CHAIN}${PREFIX_GROUP}-(?:${tokenAlternation()})${modifierGroup}(?![\\w])`,
    'g'
  )
}

const CENSUS_REGEX = buildCensusRegex(MODIFIER_GROUP)
const NAIVE_REGEX = buildCensusRegex(NAIVE_MODIFIER_GROUP)

/** Strips the variant chain (`hover:`, `md:`, ...) a raw match may carry,
 * leaving the bare class the census records. Exported (42.1-07) for the
 * same reuse reason as the exported regex pieces above. */
export function stripVariants(rawMatch: string): string {
  const idx = rawMatch.lastIndexOf(':')
  return idx === -1 ? rawMatch : rawMatch.slice(idx + 1)
}

function walkFiles(root: string): string[] {
  const out: string[] = []
  const walk = (dir: string) => {
    let entries: string[]
    try {
      entries = readdirSync(dir)
    } catch {
      return
    }
    for (const entry of entries) {
      if (entry === 'node_modules' || entry === '.next') continue
      const full = path.join(dir, entry)
      let st: ReturnType<typeof statSync>
      try {
        st = statSync(full)
      } catch {
        continue
      }
      if (st.isDirectory()) {
        walk(full)
      } else if (st.isFile() && FILE_EXTENSIONS.includes(path.extname(full))) {
        out.push(full)
      }
    }
  }
  walk(root)
  return out
}

export function censusSearchSpace(cwd: string = process.cwd()): string[] {
  return SEARCH_ROOTS.flatMap(root => walkFiles(path.join(cwd, root)))
}

export type CensusEntry = { className: string; files: string[] }

/** Runs `regex` (global) over every file in the search space and returns a
 * sorted, de-duplicated list of bare class names with the files each one
 * was found in. `regex` is a PARAMETER so the discriminator test can supply
 * the naive comparator over the identical file set without re-walking the
 * tree. */
function runCensus(regex: RegExp, cwd: string = process.cwd()): CensusEntry[] {
  const files = censusSearchSpace(cwd)
  const byClass = new Map<string, Set<string>>()
  for (const file of files) {
    const content = readFileSync(file, 'utf8')
    const re = new RegExp(regex.source, regex.flags)
    let m: RegExpExecArray | null
    while ((m = re.exec(content)) !== null) {
      const bare = stripVariants(m[0])
      if (!byClass.has(bare)) byClass.set(bare, new Set())
      byClass.get(bare)!.add(path.relative(cwd, file))
    }
  }
  return [...byClass.entries()]
    .map(([className, files]) => ({ className, files: [...files].sort() }))
    .sort((a, b) => a.className.localeCompare(b.className))
}

export function enumerateD9Classes(cwd: string = process.cwd()): CensusEntry[] {
  return runCensus(CENSUS_REGEX, cwd)
}

export function enumerateD9ClassesNaive(cwd: string = process.cwd()): CensusEntry[] {
  return runCensus(NAIVE_REGEX, cwd)
}

/** Fails closed in three places, each a way a census could pass over
 * nothing: an empty census, a census below the floor, or a census missing
 * one of the seven token names entirely. Throws rather than returning a
 * degraded answer. */
export function assertCensusIsHealthy(entries: readonly CensusEntry[]): void {
  if (entries.length === 0) {
    throw new Error('assertCensusIsHealthy: the census is empty — refusing to treat that as a valid answer')
  }
  if (entries.length < CENSUS_FLOOR) {
    throw new Error(
      `assertCensusIsHealthy: census of ${entries.length} classes is below the floor of ${CENSUS_FLOOR} — the matcher may have stopped seeing a real population`
    )
  }
  const missing = D9_TOKEN_NAMES.filter(token => !entries.some(e => e.className.includes(`d9${tokenSuffix(token)}`) || e.className.includes(token)))
  if (missing.length > 0) {
    throw new Error(`assertCensusIsHealthy: no census entry for token(s): ${missing.join(', ')} — the matcher stopped seeing a token that has consumers`)
  }
}

function tokenSuffix(token: D9TokenName): string {
  return token.replace(/^d9/, '')
}

/**
 * Scans the search space for a d9 token name immediately adjacent to a
 * template-literal interpolation (`${...}`), which would mean a d9 class is
 * assembled from fragments rather than written as a whole literal string —
 * the shape of the dynamic-class defect 42.1-RESEARCH.md §3.3 found in
 * `lib/playbook/markdown-components.tsx` (outside this census's search
 * space, but the same failure shape). Returns the offending `file:line`
 * list; an empty array is the expected, asserted result today.
 */
export function findInterpolatedD9Usages(cwd: string = process.cwd()): string[] {
  const offenders: string[] = []
  // Scoped to a real utility PREFIX immediately followed by the `d9`
  // literal, so this does not also flag unrelated `d9`-prefixed identifiers
  // with no colour meaning at all (`d9-room`, `d9serif`, `d9sans`, `d9r`,
  // `d9sq`, this module's own `D9_TOKEN_NAMES`) — none of those carry a
  // `bg-`/`text-`/`border-`/`accent-`/`decoration-`/`ring-` prefix, so none
  // enters this pattern's search space.
  //
  // A completed token (`text-d9ac2`) is immediately followed by one of the
  // seven known suffixes and the negative lookahead below correctly does
  // NOT fire — including when an interpolation for UNRELATED additional
  // classes follows directly after (`` text-d9ac2${member.isPending ? ... :
  // ''} ``, live in this checkout): the suffix match succeeds before the
  // lookahead ever inspects what comes after it. Only a `d9` whose very
  // NEXT characters are not one of the seven suffixes — e.g. a fragment
  // like `` `bg-d9${suffix}` `` — fails the lookahead and is flagged.
  const adjacency = new RegExp(`${PREFIX_GROUP}-d9(?!${tokenAlternation().replace(/d9/g, '')})`, 'g')
  for (const file of censusSearchSpace(cwd)) {
    const content = readFileSync(file, 'utf8')
    const lines = content.split('\n')
    for (let i = 0; i < lines.length; i++) {
      if (adjacency.test(lines[i])) {
        offenders.push(`${path.relative(cwd, file)}:${i + 1}`)
      }
      adjacency.lastIndex = 0
    }
  }
  return offenders
}

/** Builds the synthetic `raw` HTML Tailwind's JIT needs to emit a rule for
 * every BARE census class, including ones that, in the real file tree, are
 * only ever written behind a variant prefix (stripped by the census itself)
 * — a compile of the production content glob would answer "absent" for
 * those, which is an artifact of the method, not a finding
 * (42.1-RESEARCH.md §3; same technique Wave 0's `compileSlashOpacityTruthTable`
 * uses). */
export function syntheticRawHtmlFor(entries: readonly { className: string }[]): string {
  return entries.map(e => `<div class="${e.className}"></div>`).join('\n')
}
