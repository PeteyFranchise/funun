#!/usr/bin/env node
// ─── Resend reachability guard ────────────────────────────────────────────
// This file exists to make ONE deferral's justification falsifiable.
//
// `AUDIT_DEFERRALS` in `scripts/audit-gate.ts` suspends two high advisories
// (GHSA-42H4-GPJH-8XHF, GHSA-67QX-9G9R-35QR) against `domutils`, which
// Funūn carries only through
// `resend -> @react-email/render -> html-to-text -> htmlparser2 -> domutils`.
// The deferral's reason is not "low severity" — it is a REACHABILITY claim:
// in `resend@4.8.0`, `@react-email/render` is dynamically imported only
// behind a truthy `react` payload, and no Funūn code path ever sets one, so
// the affected parser never runs on Funūn request data.
//
// A reachability claim decays silently. The day someone writes
// `sendEmail({ react: <Invite/> })`, imports the SDK directly somewhere new,
// or bumps resend to a version whose guard differs, the deferral's reason
// becomes false while the suppression keeps working. That is precisely the
// shape of the four structurally-green controls this repository has already
// shipped — a label asserting more than anything checks (see
// `label-integrity-funun`). So the premises are checked here, in the same
// npm script as the gate that relies on them (`npm run audit:gate` calls
// `verifyResendReachability()`; see PREMISE 5 below).
//
// Deliberately UNCONDITIONAL: it runs whether or not the deferrals are
// present or active. Gating it on an active deferral would mean the check
// that proves the premise disappears at exactly the moment the premise
// stops being enforced. In particular PREMISE 4 pins the reviewed version,
// so the Resend 4 -> 6 upgrade MUST come back here and re-review rather
// than inheriting an analysis performed against a different implementation.
//
// Deliberately STRUCTURAL (text/AST-free source inspection, `node:fs` only):
// no module here may statically import `lib/tailwind-guard/computed-style.ts`
// or anything pulling jsdom, which cannot load under this repo's Jest CJS
// loader without breaking every suite
// (CODEX-RESPONSE-261208-harness-blocker.md).
//
// CLI:
//   npx tsx scripts/resend-reachability-guard.ts
//     Prints the enumerated search space, every violated premise, and exits
//     1 if any premise fails, else 0.

import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'

// ─── The reviewed facts (PREMISE 4's subject) ─────────────────────────────

/**
 * The exact resend version the reachability analysis in the deferral was
 * performed against. Verified by hand on 2026-12-22 in BOTH builds:
 * `node_modules/resend/dist/index.js:191,224,474` and
 * `node_modules/resend/dist/index.mjs:158,191,441` — three call sites each
 * (batch send, broadcasts.create, emails.create), every one of them a
 * dynamic `import("@react-email/render")` nested inside `if (payload.react)`
 * / `if (email.react)`. Neither build imports the renderer eagerly.
 *
 * Changing this constant is the re-review. Bumping resend without changing
 * it fails the gate on purpose.
 */
export const REVIEWED_RESEND_VERSION = '4.8.0'

/** The single permitted production import site for the Resend SDK. */
export const RESEND_WRAPPER_PATH = 'lib/email/index.ts'

/**
 * Production source roots. Stated explicitly rather than implied, because
 * this guard makes claims about ABSENCE ("no other import exists"), and an
 * absence claim is only as good as its enumerated search space — a lesson
 * this repository has paid for more than once. Everything shipped to the
 * deployed Next.js app lives under these paths; `scripts/`, `__tests__/`,
 * `supabase/`, `docs/` and `.planning/` are not part of the request path and
 * are out of scope by design.
 */
export const PRODUCTION_ROOTS: readonly string[] = [
  'app',
  'components',
  'lib',
  'types',
  'middleware.ts',
  'instrumentation.ts',
  'instrumentation-client.ts',
  'sentry.edge.config.ts',
  'sentry.server.config.ts',
]

const SOURCE_EXTENSIONS: readonly string[] = ['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs']

const SKIPPED_DIRECTORIES: ReadonlySet<string> = new Set([
  'node_modules',
  '.next',
  '.git',
  'dist',
  'build',
  'coverage',
  '__tests__',
  '__mocks__',
])

// ─── Types ────────────────────────────────────────────────────────────────

export type ReachabilityViolation = {
  /** Which numbered premise failed (1-5), for traceability to the deferral. */
  premise: number
  /** Short name of the premise, printed in the failure line. */
  name: string
  /** What was actually found, including the offending `file:line` when known. */
  detail: string
}

export type ReachabilityResult = {
  violations: ReachabilityViolation[]
  /** Production source files actually inspected — the enumerated search space. */
  filesScanned: string[]
}

// ─── Source enumeration ───────────────────────────────────────────────────

/** True for a test/spec file, which is not production source. */
function isTestFile(path: string): boolean {
  return /(^|[./])(test|spec)\.[jt]sx?$/.test(path) || path.split(sep).includes('__tests__')
}

function collectSourceFiles(root: string, absolute: string, out: string[]): void {
  let stats
  try {
    stats = statSync(absolute)
  } catch {
    return // a listed root that does not exist is not an error; PRODUCTION_ROOTS is a superset
  }

  if (stats.isFile()) {
    if (SOURCE_EXTENSIONS.some((ext) => absolute.endsWith(ext)) && !isTestFile(absolute)) {
      out.push(relative(root, absolute))
    }
    return
  }

  if (!stats.isDirectory()) return

  for (const entry of readdirSync(absolute)) {
    if (SKIPPED_DIRECTORIES.has(entry)) continue
    collectSourceFiles(root, join(absolute, entry), out)
  }
}

/**
 * Every production source file under PRODUCTION_ROOTS, as repo-relative
 * paths, test files excluded. Walks the filesystem rather than
 * `git ls-files` deliberately: an untracked file added to `app/` is still
 * shipped by `next build`, and must not be invisible to this guard.
 */
export function enumerateProductionSources(root: string = process.cwd()): string[] {
  const files: string[] = []
  for (const entry of PRODUCTION_ROOTS) {
    collectSourceFiles(root, join(root, entry), files)
  }
  return files.sort()
}

// ─── Matchers ─────────────────────────────────────────────────────────────

/**
 * Matches any module-resolution reference to a specifier: ES import/export
 * ... from, bare side-effect import, `require(...)`, and dynamic
 * `import(...)`. The deferral's premise is about IMPORTS, not call shapes —
 * the ruling is explicit that grepping call sites alone is insufficient,
 * because a future direct SDK import could bypass `sendEmail()` entirely.
 */
function specifierPattern(specifier: string): RegExp {
  const escaped = specifier.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return new RegExp(
    String.raw`(?:` +
      String.raw`(?:from|import)\s*\(?\s*['"\`]${escaped}(?:/[^'"\`]*)?['"\`]` +
      String.raw`|require\s*\(\s*['"\`]${escaped}(?:/[^'"\`]*)?['"\`]` +
      String.raw`)`,
  )
}

/** Returns every `file:line` in `files` whose text matches `pattern`. */
function findMatches(root: string, files: string[], pattern: RegExp): string[] {
  const hits: string[] = []
  for (const file of files) {
    const lines = readFileSync(join(root, file), 'utf8').split('\n')
    lines.forEach((line, index) => {
      if (pattern.test(line)) hits.push(`${file}:${index + 1}`)
    })
  }
  return hits
}

// ─── PREMISE 4: the reviewed version, read from the LOCKFILE ──────────────

/**
 * Resolves the installed resend version from `package-lock.json`, NOT from
 * `package.json`'s `^4.0.0` range. The range would be satisfied by any 4.x,
 * including a patch whose guard differs; only the lockfile states what is
 * actually installed. Returns every distinct resolved version found, so a
 * nested second copy of the SDK cannot hide behind the top-level one.
 */
export function lockedResendVersions(root: string = process.cwd()): string[] {
  const lock = JSON.parse(readFileSync(join(root, 'package-lock.json'), 'utf8')) as {
    packages?: Record<string, { version?: string }>
  }
  const packages = lock.packages ?? {}
  const versions = new Set<string>()
  for (const [path, entry] of Object.entries(packages)) {
    if (/(?:^|\/)node_modules\/resend$/.test(path) && entry.version) {
      versions.add(entry.version)
    }
  }
  return [...versions].sort()
}

// ─── The guard ────────────────────────────────────────────────────────────

/**
 * Checks all five premises the `domutils` deferrals rest on. Collects every
 * violation before returning (house style) so one run reports everything
 * that has drifted, not the first thing.
 *
 * Each premise carries a POSITIVE control alongside its negative assertion.
 * A guard built only from "X must not appear" passes vacuously the moment
 * the thing it was reading moves or is deleted — this repository shipped
 * four controls with exactly that defect. So PREMISE 1 also asserts the
 * wrapper's import IS present, PREMISE 3 asserts the raw-HTML payload IS
 * present, and PREMISE 4 asserts a resend entry WAS found in the lockfile.
 */
export function verifyResendReachability(root: string = process.cwd()): ReachabilityResult {
  const violations: ReachabilityViolation[] = []
  const filesScanned = enumerateProductionSources(root)

  if (filesScanned.length === 0) {
    violations.push({
      premise: 0,
      name: 'search space',
      detail:
        `enumerated 0 production source files under [${PRODUCTION_ROOTS.join(', ')}] -- the ` +
        'guard would pass vacuously. Check PRODUCTION_ROOTS and the working directory.',
    })
    return { violations, filesScanned }
  }

  // ── PREMISE 1: lib/email/index.ts is the ONLY production resend import ──
  const resendImports = findMatches(root, filesScanned, specifierPattern('resend'))
  const wrapperImports = resendImports.filter((hit) => hit.startsWith(`${RESEND_WRAPPER_PATH}:`))
  const foreignImports = resendImports.filter((hit) => !hit.startsWith(`${RESEND_WRAPPER_PATH}:`))

  if (wrapperImports.length === 0) {
    // Positive control. If the wrapper stops importing the SDK, the premise
    // no longer describes this codebase and the analysis must be redone --
    // it is NOT a pass.
    violations.push({
      premise: 1,
      name: 'wrapper-only resend import',
      detail:
        `${RESEND_WRAPPER_PATH} no longer imports the resend SDK. The deferral's reachability ` +
        'analysis is written about that wrapper; if the email path moved, re-review it rather ' +
        'than trusting this guard.',
    })
  }

  if (foreignImports.length > 0) {
    violations.push({
      premise: 1,
      name: 'wrapper-only resend import',
      detail:
        `the resend SDK is imported outside ${RESEND_WRAPPER_PATH}, so sends can bypass ` +
        `sendEmail() and its allowlisted payload: ${foreignImports.join(', ')}`,
    })
  }

  // ── PREMISE 2: no @react-email imports in production source ─────────────
  const reactEmailImports = findMatches(root, filesScanned, specifierPattern('@react-email'))
  if (reactEmailImports.length > 0) {
    violations.push({
      premise: 2,
      name: 'no @react-email imports',
      detail:
        'production source imports @react-email, which loads the html-to-text -> htmlparser2 -> ' +
        `domutils chain the deferral claims is never executed: ${reactEmailImports.join(', ')}`,
    })
  }

  // ── PREMISE 3: the wrapper's provider payload carries no `react` ─────────
  const wrapperSource = readFileSync(join(root, RESEND_WRAPPER_PATH), 'utf8')
  const wrapperLines = wrapperSource.split('\n')

  const reactFieldHits: string[] = []
  wrapperLines.forEach((line, index) => {
    // A `react` object property or shorthand in the args type or the payload.
    if (/(?:^|[\s,{(])react\s*(?::|,|\}|$)/.test(line.split('//')[0])) {
      reactFieldHits.push(`${RESEND_WRAPPER_PATH}:${index + 1}`)
    }
  })
  if (reactFieldHits.length > 0) {
    violations.push({
      premise: 3,
      name: 'no react field in the provider payload',
      detail:
        'the email wrapper declares or forwards a `react` field, which is the exact condition ' +
        `resend@${REVIEWED_RESEND_VERSION} uses to load @react-email/render: ` +
        reactFieldHits.join(', '),
    })
  }

  // Positive control for PREMISE 3: the raw-HTML payload the deferral
  // describes must still be what the wrapper actually sends.
  for (const required of ['html: args.html', 'resend.emails.send(']) {
    if (!wrapperSource.includes(required)) {
      violations.push({
        premise: 3,
        name: 'no react field in the provider payload',
        detail:
          `${RESEND_WRAPPER_PATH} no longer contains \`${required}\`. The deferral asserts the ` +
          'wrapper builds a raw html/text payload from an allowlist; that is no longer ' +
          'verifiable here, so re-review rather than treating the absence of `react` as proof.',
      })
    }
  }

  // ── PREMISE 4: the locked version is exactly the reviewed one ───────────
  const locked = lockedResendVersions(root)
  if (locked.length === 0) {
    violations.push({
      premise: 4,
      name: 'reviewed resend version',
      detail:
        'package-lock.json contains no `node_modules/resend` entry. Either the dependency was ' +
        'removed (delete the deferrals and this guard) or the lockfile shape changed (fix the ' +
        'reader) -- it is not a pass.',
    })
  } else if (locked.length > 1 || locked[0] !== REVIEWED_RESEND_VERSION) {
    violations.push({
      premise: 4,
      name: 'reviewed resend version',
      detail:
        `package-lock.json resolves resend to ${locked.join(', ')}, but the deferral's ` +
        `reachability analysis was performed against exactly ${REVIEWED_RESEND_VERSION}. A ` +
        'version change invalidates the version-specific claim about the dynamic-import guard. ' +
        're-verify the `if (payload.react)` guard in BOTH dist/index.js and dist/index.mjs, then ' +
        'update REVIEWED_RESEND_VERSION -- or remove the deferrals if the chain is fixed.',
    })
  }

  return { violations, filesScanned }
}

// ─── CLI ──────────────────────────────────────────────────────────────────

function main(): void {
  const { violations, filesScanned } = verifyResendReachability()

  // eslint-disable-next-line no-console
  console.log(
    `resend-reachability-guard: inspected ${filesScanned.length} production source file(s) ` +
      `under [${PRODUCTION_ROOTS.join(', ')}].`,
  )

  for (const violation of violations) {
    // eslint-disable-next-line no-console
    console.error(
      `FAIL: resend reachability premise ${violation.premise} (${violation.name}) -- ` +
        violation.detail,
    )
  }

  if (violations.length > 0) {
    // eslint-disable-next-line no-console
    console.error(
      'The domutils deferrals in scripts/audit-gate.ts rest on these premises. One of them is ' +
        'no longer true, so the suppression is no longer justified. Fix the drift or upgrade ' +
        'resend and remove the deferrals -- do not weaken this guard.',
    )
    process.exit(1)
  }

  // eslint-disable-next-line no-console
  console.log('resend-reachability-guard: all 5 premises hold.')
}

if (require.main === module) {
  main()
}
