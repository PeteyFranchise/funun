#!/usr/bin/env node
// ─── Email provider boundary guard ────────────────────────────────────────
// Asserts ONE invariant: every production import of the Resend SDK lives in
// `lib/email/index.ts`. Direct SDK use anywhere else would send mail that
// bypasses the central email controls that wrapper owns:
//
//   - the `public.email_suppressions` check, so a recipient who recorded a
//     permanent bounce or a spam complaint is not mailed again,
//   - the not-configured no-op, so a missing API key returns `ok: false`
//     rather than throwing into a request handler,
//   - array-recipient filtering, so suppressed addresses are dropped from a
//     multi-recipient send instead of poisoning the whole batch,
//   - `Idempotency-Key` forwarding, so a retried send returns Resend's
//     cached result rather than mailing twice,
//   - normalised errors, so provider failures surface the same shape
//     everywhere.
//
// Those are deliverability and consent controls, not style preferences. A
// `new Resend(...)` added in a new route would silently mail a suppressed
// address, and nothing else in the repository would notice.
//
// HISTORY, because the rename matters: this file began on 2026-12-22 as
// `resend-reachability-guard.ts`, enforcing five premises underneath a dated
// deferral of two `domutils` advisories. The 2026-12-26 Resend 6.51.2
// upgrade removed `@react-email/render` from the dependency tree entirely,
// so that deferral was deleted before it ever merged and four of the five
// premises lost their subject. Keeping them re-pointed at a new version
// would have preserved a control whose stated reason no longer matched what
// it did -- the exact failure class `label-integrity-funun` catalogues. So
// everything about `@react-email`, raw-HTML payloads, exact resend versions
// and `domutils` is GONE rather than updated. What survives is the one
// invariant that was never about the advisory. See
// `.planning/reviews/CODEX-PROMPT-261226-resend-upgrade-supersedes-deferral.md`.
//
// Deliberately STRUCTURAL (text-based source inspection, `node:fs` only):
// no module here may statically import `lib/tailwind-guard/computed-style.ts`
// or anything pulling jsdom, which cannot load under this repo's Jest CJS
// loader without breaking every suite
// (CODEX-RESPONSE-261208-harness-blocker.md).
//
// ENFORCEMENT: the committed tree is asserted by
// `scripts/email-provider-boundary-guard.test.ts`, so this runs inside
// `npm test` and therefore inside the required `validate` CI job. It is
// deliberately NOT part of `npm run audit:gate` any more: this is an email
// architecture boundary, not an audit suppression's justification, and
// bolting it onto the audit gate is what made its purpose drift the first
// time.
//
// CLI:
//   npx tsx scripts/email-provider-boundary-guard.ts
//     Prints the enumerated search space, every violation, and exits 1 if
//     the boundary is broken, else 0.

import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'

/** The single permitted production import site for the Resend SDK. */
export const RESEND_WRAPPER_PATH = 'lib/email/index.ts'

/**
 * Production source roots. Stated explicitly rather than implied, because
 * this guard makes a claim about ABSENCE ("no other import exists"), and an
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

export type BoundaryViolation = {
  /** Short name of the check that failed, printed in the failure line. */
  name: string
  /** What was actually found, including the offending `file:line` when known. */
  detail: string
}

export type BoundaryResult = {
  violations: BoundaryViolation[]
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
 * `import(...)`. The invariant is about IMPORTS, not call shapes — grepping
 * for `.emails.send(` alone would miss a file that imports the SDK and
 * reaches the provider by some other method.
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

// ─── The guard ────────────────────────────────────────────────────────────

/**
 * Checks that `lib/email/index.ts` is the only production importer of the
 * Resend SDK. Collects every violation before returning (house style) so
 * one run reports everything that has drifted, not the first thing.
 *
 * Carries a POSITIVE control alongside the negative assertion. A guard
 * built only from "X must not appear" passes vacuously the moment the thing
 * it was reading moves or is deleted — this repository shipped four controls
 * with exactly that defect. So the wrapper's own import must also still be
 * PRESENT, and an empty search space is a failure rather than a pass.
 */
export function verifyEmailProviderBoundary(root: string = process.cwd()): BoundaryResult {
  const violations: BoundaryViolation[] = []
  const filesScanned = enumerateProductionSources(root)

  if (filesScanned.length === 0) {
    violations.push({
      name: 'search space',
      detail:
        `enumerated 0 production source files under [${PRODUCTION_ROOTS.join(', ')}] -- the ` +
        'guard would pass vacuously. Check PRODUCTION_ROOTS and the working directory.',
    })
    return { violations, filesScanned }
  }

  const resendImports = findMatches(root, filesScanned, specifierPattern('resend'))
  const wrapperImports = resendImports.filter((hit) => hit.startsWith(`${RESEND_WRAPPER_PATH}:`))
  const foreignImports = resendImports.filter((hit) => !hit.startsWith(`${RESEND_WRAPPER_PATH}:`))

  if (wrapperImports.length === 0) {
    // Positive control. If the wrapper stops importing the SDK, this guard
    // is no longer watching the thing it claims to watch -- the email path
    // moved, and the boundary has to be re-established somewhere else. It is
    // NOT a pass.
    violations.push({
      name: 'wrapper-only resend import',
      detail:
        `${RESEND_WRAPPER_PATH} no longer imports the resend SDK. This guard asserts that ` +
        'wrapper is the single provider boundary; if the email path moved, point it at the new ' +
        'boundary rather than trusting a check that is now reading nothing.',
    })
  }

  if (foreignImports.length > 0) {
    violations.push({
      name: 'wrapper-only resend import',
      detail:
        `the resend SDK is imported outside ${RESEND_WRAPPER_PATH}, so sends can bypass ` +
        'sendEmail() and with it the suppression list, the not-configured no-op, recipient ' +
        `filtering, idempotency-key forwarding and normalised errors: ${foreignImports.join(', ')}`,
    })
  }

  return { violations, filesScanned }
}

// ─── CLI ──────────────────────────────────────────────────────────────────

function main(): void {
  const { violations, filesScanned } = verifyEmailProviderBoundary()

  // eslint-disable-next-line no-console
  console.log(
    `email-provider-boundary-guard: inspected ${filesScanned.length} production source file(s) ` +
      `under [${PRODUCTION_ROOTS.join(', ')}].`,
  )

  for (const violation of violations) {
    // eslint-disable-next-line no-console
    console.error(`FAIL: ${violation.name} -- ${violation.detail}`)
  }

  if (violations.length > 0) {
    // eslint-disable-next-line no-console
    console.error(
      `Email sends must go through ${RESEND_WRAPPER_PATH}, which owns suppression, ` +
        'configuration handling, recipient filtering, idempotency keys and error ' +
        'normalisation. Route the send through the wrapper -- do not weaken this guard.',
    )
    process.exit(1)
  }

  // eslint-disable-next-line no-console
  console.log(
    `email-provider-boundary-guard: ${RESEND_WRAPPER_PATH} is the only production resend import.`,
  )
}

if (require.main === module) {
  main()
}
