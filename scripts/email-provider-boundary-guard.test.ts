// ─── Email provider boundary guard tests ──────────────────────────────────
// These assert the guard FAILS when the boundary is broken, not merely that
// it passes on the committed tree. A guard verified only in its passing
// state is the shape of the four structurally-green controls this
// repository has shipped: it would keep printing green after the thing it
// reads moved or was deleted.
//
// This file is ALSO the enforcement mechanism. `verifyEmailProviderBoundary`
// is no longer called from `npm run audit:gate` (the audit gate is an
// advisory authority, not an email-architecture authority), so the
// committed-tree assertion below is what makes the boundary a required
// check -- it runs under `npm test`, which the `validate` CI job runs.
//
// Every mutation is applied to a THROWAWAY TREE under the OS temp directory
// (symlinked node-free fixture dirs, never the working tree), so nothing
// here can restore-over or delete real work. Plan 42.3-04b lost a task's own
// edits to a `git checkout --` on an uncommitted file; these tests cannot
// reach the working tree at all.
//
// Structural only: `node:fs` and `node:path`. Nothing here may pull jsdom
// (see the guard's header).

import { mkdtempSync, mkdirSync, rmSync, writeFileSync, readFileSync, cpSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'

import {
  PRODUCTION_ROOTS,
  RESEND_WRAPPER_PATH,
  enumerateProductionSources,
  verifyEmailProviderBoundary,
} from './email-provider-boundary-guard'

// ─── Throwaway tree ───────────────────────────────────────────────────────

/**
 * Builds a minimal tree that satisfies the boundary, so each test can break
 * exactly one thing and attribute the failure to it.
 */
function buildPassingTree(): string {
  const root = mkdtempSync(join(tmpdir(), 'email-boundary-guard-'))

  write(root, RESEND_WRAPPER_PATH, [
    "import { Resend } from 'resend'",
    '',
    'export async function sendEmail(args: { to: string; subject: string; html: string }) {',
    '  const resend = new Resend(process.env.RESEND_API_KEY!)',
    '  return resend.emails.send({',
    '    from: process.env.RESEND_FROM_EMAIL!,',
    '    to: args.to,',
    '    subject: args.subject,',
    '    html: args.html,',
    '  })',
    '}',
  ])

  write(root, 'app/api/example/route.ts', [
    "import { sendEmail } from '@/lib/email'",
    'export async function POST() {',
    "  await sendEmail({ to: 'a@b.c', subject: 's', html: '<p>hi</p>' })",
    '  return new Response(null, { status: 204 })',
    '}',
  ])

  return root
}

function write(root: string, relPath: string, lines: string[]): void {
  const absolute = join(root, relPath)
  mkdirSync(dirname(absolute), { recursive: true })
  writeFileSync(absolute, `${lines.join('\n')}\n`)
}

let tree: string

beforeEach(() => {
  tree = buildPassingTree()
})

afterEach(() => {
  rmSync(tree, { recursive: true, force: true })
})

// ─── The committed tree: this block IS the required check ─────────────────

describe('the committed tree', () => {
  it('keeps lib/email/index.ts as the only production resend importer', () => {
    const { violations, filesScanned } = verifyEmailProviderBoundary(process.cwd())
    expect(violations).toEqual([])
    // Not a vacuous pass: the real repo must actually have been walked.
    expect(filesScanned.length).toBeGreaterThan(100)
    expect(filesScanned).toContain(RESEND_WRAPPER_PATH)
  })

  it('finds exactly one production import of the resend SDK, in the wrapper', () => {
    const files = enumerateProductionSources(process.cwd())
    const importers = files.filter((file) =>
      /(?:from|import)\s*\(?\s*['"`]resend['"`]|require\s*\(\s*['"`]resend['"`]/.test(
        readFileSync(file, 'utf8'),
      ),
    )
    expect(importers).toEqual([RESEND_WRAPPER_PATH])
  })

  it('excludes test files from the production search space', () => {
    const files = enumerateProductionSources(process.cwd())
    expect(files.some((file) => /\.test\.[jt]sx?$/.test(file))).toBe(false)
    // and the wrapper's own test exists, so the exclusion is doing work
    expect(() => readFileSync('lib/email/index.test.ts', 'utf8')).not.toThrow()
  })
})

describe('the throwaway fixture tree', () => {
  it('passes before any mutation', () => {
    expect(verifyEmailProviderBoundary(tree).violations).toEqual([])
  })
})

// ─── The boundary itself ──────────────────────────────────────────────────

describe('wrapper-only resend import', () => {
  it('fails, naming the file, when a second production file imports the SDK', () => {
    write(tree, 'app/api/rogue/route.ts', [
      "import { Resend } from 'resend'",
      'export const client = new Resend(process.env.RESEND_API_KEY!)',
    ])

    const { violations } = verifyEmailProviderBoundary(tree)
    expect(violations).toHaveLength(1)
    expect(violations[0].name).toBe('wrapper-only resend import')
    expect(violations[0].detail).toContain('app/api/rogue/route.ts:1')
    // The failure must say what is actually lost, not merely that a rule broke.
    expect(violations[0].detail).toContain('suppression list')
  })

  it('fails on a dynamic import too, not only a static one', () => {
    write(tree, 'lib/rogue.ts', ["export const load = () => import('resend')"])
    const { violations } = verifyEmailProviderBoundary(tree)
    expect(violations.some((v) => v.detail.includes('lib/rogue.ts'))).toBe(true)
  })

  it('fails on require() too', () => {
    write(tree, 'lib/rogue-cjs.ts', ["const { Resend } = require('resend')", 'export { Resend }'])
    const { violations } = verifyEmailProviderBoundary(tree)
    expect(violations.some((v) => v.detail.includes('lib/rogue-cjs.ts'))).toBe(true)
  })

  it('fails as a POSITIVE control when the wrapper stops importing the SDK at all', () => {
    write(tree, RESEND_WRAPPER_PATH, [
      'export async function sendEmail() {',
      '  return { ok: false }',
      '}',
    ])
    const { violations } = verifyEmailProviderBoundary(tree)
    expect(violations.some((v) => v.detail.includes('no longer imports'))).toBe(true)
  })
})

// ─── Search space ─────────────────────────────────────────────────────────

describe('search-space guard', () => {
  it('fails rather than passing vacuously when no production sources are found', () => {
    const empty = mkdtempSync(join(tmpdir(), 'email-boundary-guard-empty-'))
    try {
      const { violations } = verifyEmailProviderBoundary(empty)
      expect(violations).toHaveLength(1)
      expect(violations[0].detail).toContain('enumerated 0 production source files')
    } finally {
      rmSync(empty, { recursive: true, force: true })
    }
  })

  it('enumerates the real repo roots that exist', () => {
    const files = enumerateProductionSources(process.cwd())
    for (const root of ['app', 'components', 'lib']) {
      expect(PRODUCTION_ROOTS).toContain(root)
      expect(files.some((file) => file.startsWith(`${root}/`))).toBe(true)
    }
  })

  it('never walks node_modules', () => {
    const withModules = mkdtempSync(join(tmpdir(), 'email-boundary-guard-nm-'))
    try {
      cpSync(tree, withModules, { recursive: true })
      mkdirSync(join(withModules, 'lib', 'node_modules', 'resend'), { recursive: true })
      writeFileSync(
        join(withModules, 'lib', 'node_modules', 'resend', 'index.js'),
        "require('resend')\n",
      )
      const { violations, filesScanned } = verifyEmailProviderBoundary(withModules)
      expect(filesScanned.some((file) => file.includes('node_modules'))).toBe(false)
      expect(violations).toEqual([])
    } finally {
      rmSync(withModules, { recursive: true, force: true })
    }
  })
})

// ─── Decoupling from the audit gate ───────────────────────────────────────

describe('separation from the audit gate', () => {
  const gate = readFileSync('scripts/audit-gate.ts', 'utf8')

  it('is not wired into audit:gate, which is an advisory authority only', () => {
    // The 2026-12-22 version of this guard ran inside `npm run audit:gate`
    // because it existed to justify a deferral. That deferral is gone, and
    // re-bolting an email-architecture check onto the audit gate is how its
    // stated purpose drifted from what it did the first time.
    expect(gate).not.toContain('email-provider-boundary-guard')
    expect(gate).not.toContain('resend-reachability-guard')
    expect(gate).not.toContain('verifyResendReachability')
  })

  it('carries no residue of the superseded domutils deferral', () => {
    const guard = readFileSync('scripts/email-provider-boundary-guard.ts', 'utf8')
    // The guard's HISTORY comment names these on purpose, explaining why the
    // premises were deleted rather than re-pointed. What must not survive is
    // executable logic: a version pin, a @react-email prohibition, or a
    // raw-HTML payload requirement.
    expect(guard).not.toContain('REVIEWED_RESEND_VERSION')
    expect(guard).not.toContain('lockedResendVersions')
    expect(guard).not.toContain("specifierPattern('@react-email')")
    expect(guard).not.toContain('package-lock.json')
  })
})
