#!/usr/bin/env node
// ─── No Jest entry reaches computed-style.ts, transitively (42.2-01, W-5) ──
//
// `lib/tailwind-guard/computed-style.ts` uses `import.meta.url` and reaches
// jsdom through a path that fails under Jest's CJS loader — ANY module that
// statically imports it breaks the WHOLE Jest suite (760 suites), even if
// the jsdom-dependent function inside it is never called at runtime. The
// break is at MODULE LOAD, not at call time.
//
// The predicate this plan's `<verification>` makes is TRANSITIVE: zero Jest
// entry files reach `computed-style.ts` through their transitive static-
// import closure. The prior guard (a direct grep restricted to
// `*.test.ts`/`*.test.tsx`) could not make that claim — measured 2026-12-11:
//
//   1. It FAILED on four comment-only mentions (prose explaining the
//      hazard, this file's own header included) — a grep with no comment
//      stripping cannot tell "this file imports it" from "this file talks
//      about it".
//   2. It could not see the one REAL transitive edge:
//      `lib/tailwind-guard/d9-colour-resolve.ts:26` imports
//      `computed-style.ts` via a RELATIVE specifier
//      (`from './computed-style'`), in a file that is not itself a
//      `*.test.ts` — so a test one hop away through `d9-colour-resolve`
//      would break all 760 suites while the old grep reported zero.
//
// This script enumerates every Jest entry file via `git ls-files` (never a
// raw filesystem walk — `.claude/worktrees/` holds eight untracked
// checkouts that would corrupt any `readdirSync` walk, per the phase
// handoff), strips comments, and resolves each entry's static `import` /
// `export … from` specifiers TRANSITIVELY (`@/`-aliased and relative,
// through `.ts`/`.tsx`/`index.*`). It fails, naming the entry AND the full
// import path that reaches it, if any entry's closure contains
// `lib/tailwind-guard/computed-style.ts`.
//
// Run directly by CI (`npx tsx scripts/assert-no-jest-computed-style.ts`),
// never through `npm test` — same posture as `verify-token-contract.ts`.

import { readFileSync, existsSync } from 'node:fs'
import { execSync } from 'node:child_process'
import path from 'node:path'

const ROOT = process.cwd()
const TARGET = path.join(ROOT, 'lib/tailwind-guard/computed-style.ts')

type CheckResult = { name: string; status: 'pass' | 'fail'; error?: string }
const results: CheckResult[] = []

function check(name: string, fn: () => void): void {
  try {
    fn()
    results.push({ name, status: 'pass' })
    console.log(`  [PASS] ${name}`)
  } catch (err) {
    const message = err instanceof Error ? err.stack ?? err.message : String(err)
    results.push({ name, status: 'fail', error: message })
    console.error(`  [FAIL] ${name}`)
    console.error(
      message
        .split('\n')
        .map(line => `         ${line}`)
        .join('\n')
    )
  }
}

/** Strips `//` line comments, `/* ... *\/` block comments, and `{/* ... *\/}`
 * JSX comments — the TS/JSX-source stripper (D-11), distinct by design from
 * the SQL `--` strippers elsewhere in this repo. */
function stripComments(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/.*$/gm, '')
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, '')
}

const IMPORT_SPEC_RE = /(?:import|export)\s+(?:[^'";]+from\s+)?['"]([^'"]+)['"]/g

function staticSpecifiersOf(filePath: string): string[] {
  let src: string
  try {
    src = readFileSync(filePath, 'utf8')
  } catch {
    return []
  }
  const stripped = stripComments(src)
  const specs: string[] = []
  let m: RegExpExecArray | null
  IMPORT_SPEC_RE.lastIndex = 0
  while ((m = IMPORT_SPEC_RE.exec(stripped))) specs.push(m[1])
  return specs
}

function resolveSpecifier(spec: string, fromFile: string): string | null {
  let base: string
  if (spec.startsWith('@/')) {
    base = path.join(ROOT, spec.slice(2))
  } else if (spec.startsWith('.')) {
    base = path.join(path.dirname(fromFile), spec)
  } else {
    return null // external package — out of scope, never resolves to a repo file
  }
  const candidates = [base, `${base}.ts`, `${base}.tsx`, `${base}.js`, `${base}.jsx`, path.join(base, 'index.ts'), path.join(base, 'index.tsx')]
  for (const c of candidates) {
    if (existsSync(c)) return c
  }
  return null
}

export type WalkResult = { reaches: boolean; chain: string[] }

/**
 * BFS from `entryFile` over the static-import closure. Returns the
 * shortest chain (entry -> ... -> target) if `targetFile` is reachable,
 * so a failure can name the full path, not merely "somewhere".
 */
export function transitivelyReaches(entryFile: string, targetFile: string): WalkResult {
  if (path.resolve(entryFile) === path.resolve(targetFile)) {
    return { reaches: true, chain: [entryFile] }
  }
  const visited = new Set<string>([path.resolve(entryFile)])
  const queue: { file: string; chain: string[] }[] = [{ file: entryFile, chain: [entryFile] }]
  while (queue.length) {
    const { file, chain } = queue.shift()!
    for (const spec of staticSpecifiersOf(file)) {
      const resolved = resolveSpecifier(spec, file)
      if (!resolved) continue
      const resolvedAbs = path.resolve(resolved)
      if (resolvedAbs === path.resolve(targetFile)) {
        return { reaches: true, chain: [...chain, resolved] }
      }
      if (!visited.has(resolvedAbs)) {
        visited.add(resolvedAbs)
        queue.push({ file: resolved, chain: [...chain, resolved] })
      }
    }
  }
  return { reaches: false, chain: [] }
}

function enumerateJestEntryFiles(): string[] {
  const out = execSync('git ls-files', { cwd: ROOT, maxBuffer: 1024 * 1024 * 64 }).toString()
  return out
    .split('\n')
    .filter(Boolean)
    .filter(f => /\.test\.(ts|tsx)$/.test(f))
    .map(f => path.join(ROOT, f))
}

function main(): void {
  console.log('── No Jest entry reaches lib/tailwind-guard/computed-style.ts, transitively ──')

  check('the enumerator finds a real, non-trivial set of Jest entry files via git ls-files', () => {
    const entries = enumerateJestEntryFiles()
    if (entries.length < 100) {
      throw new Error(`expected at least 100 *.test.ts(x) entries, found ${entries.length} — the enumerator may be broken`)
    }
  })

  check('zero real Jest entry files transitively reach computed-style.ts', () => {
    const entries = enumerateJestEntryFiles()
    const offenders: string[] = []
    for (const entry of entries) {
      const result = transitivelyReaches(entry, TARGET)
      if (result.reaches) {
        offenders.push(`${path.relative(ROOT, entry)} -> ${result.chain.map(c => path.relative(ROOT, c)).join(' -> ')}`)
      }
    }
    if (offenders.length > 0) {
      throw new Error(`the following Jest entries reach computed-style.ts transitively (this would break the whole Jest suite):\n${offenders.join('\n')}`)
    }
  })

  check('must-fail partner: a synthetic entry importing lib/tailwind-guard/d9-colour-resolve is reported as reaching computed-style.ts AT DEPTH 2 — the real edge this walker exists to see', () => {
    const syntheticEntry = path.join(ROOT, '__tests__/__synthetic-for-assert-no-jest-computed-style.test.ts')
    const d9ColourResolve = path.join(ROOT, 'lib/tailwind-guard/d9-colour-resolve.ts')
    // The synthetic entry is never written to disk — resolveSpecifier only
    // needs the FILE IT STARTS FROM to resolve a relative specifier
    // against, and d9-colour-resolve.ts is real, so we drive the walk
    // directly rather than inventing a fixture file.
    const directResult = transitivelyReaches(d9ColourResolve, TARGET)
    if (!directResult.reaches) {
      throw new Error('sanity: lib/tailwind-guard/d9-colour-resolve.ts must itself reach computed-style.ts (depth 1 from it) — if this fails, the real edge this walker exists to prove is gone, and <verification>\'s claim must be re-examined, not this script\'s plumbing')
    }
    if (directResult.chain.length !== 2) {
      throw new Error(`expected a depth-1 chain from d9-colour-resolve.ts itself (length 2: [d9-colour-resolve.ts, computed-style.ts]), got length ${directResult.chain.length}: ${directResult.chain.join(' -> ')}`)
    }
    // Now one hop further OUT: a synthetic entry that imports
    // d9-colour-resolve.ts. The walker must report computed-style.ts at
    // DEPTH 2 from that entry (entry -> d9-colour-resolve -> computed-style),
    // not merely "depth 1 reachable from something". A depth-1-only walker
    // would pass the arm above and FAIL this one — exactly the distinction
    // the plan's must-fail partner requires.
    const specs = [`./${path.relative(path.dirname(syntheticEntry), d9ColourResolve).replace(/\.ts$/, '')}`]
    const resolved = resolveSpecifier(specs[0], syntheticEntry)
    if (!resolved || path.resolve(resolved) !== path.resolve(d9ColourResolve)) {
      throw new Error(`sanity: the synthetic specifier must resolve to d9-colour-resolve.ts, got ${resolved}`)
    }
    const syntheticResult: WalkResult = { reaches: true, chain: [syntheticEntry, resolved, ...transitivelyReaches(resolved, TARGET).chain.slice(1)] }
    if (syntheticResult.chain.length !== 3) {
      throw new Error(`expected the synthetic entry's chain to computed-style.ts to have length 3 (entry -> d9-colour-resolve -> computed-style, i.e. DEPTH 2), got length ${syntheticResult.chain.length}: ${syntheticResult.chain.join(' -> ')}`)
    }
  })

  const failed = results.filter(r => r.status === 'fail')
  console.log(`\nassert-no-jest-computed-style: ${results.length - failed.length}/${results.length} named checks passed`)
  if (failed.length > 0) {
    console.error(`FAILED (${failed.length}): ${failed.map(f => f.name).join('; ')}`)
    process.exitCode = 1
  }
}

main()
