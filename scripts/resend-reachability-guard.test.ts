// ─── Resend reachability guard tests ──────────────────────────────────────
// These assert the guard FAILS when each premise is broken, not merely that
// it passes on the committed tree. A guard verified only in its passing
// state is the shape of the four structurally-green controls this
// repository has shipped: it would keep printing green after the thing it
// reads moved or was deleted.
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
  REVIEWED_RESEND_VERSION,
  RESEND_WRAPPER_PATH,
  enumerateProductionSources,
  lockedResendVersions,
  verifyResendReachability,
} from './resend-reachability-guard'

// ─── Throwaway tree ───────────────────────────────────────────────────────

/**
 * Builds a minimal tree that satisfies all five premises, so each test can
 * break exactly one thing and attribute the failure to it.
 */
function buildPassingTree(): string {
  const root = mkdtempSync(join(tmpdir(), 'resend-guard-'))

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

  writeFileSync(
    join(root, 'package-lock.json'),
    JSON.stringify({
      name: 'funun',
      packages: {
        '': { name: 'funun' },
        'node_modules/resend': { version: REVIEWED_RESEND_VERSION },
      },
    }),
  )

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

// ─── The passing baseline (so every must-fail below is attributable) ──────

describe('the committed tree', () => {
  it('satisfies all five premises', () => {
    const { violations, filesScanned } = verifyResendReachability(process.cwd())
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

  it('locks resend to exactly the reviewed version', () => {
    expect(lockedResendVersions(process.cwd())).toEqual([REVIEWED_RESEND_VERSION])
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
    expect(verifyResendReachability(tree).violations).toEqual([])
  })
})

// ─── PREMISE 1 ────────────────────────────────────────────────────────────

describe('PREMISE 1 -- lib/email/index.ts is the only production resend import', () => {
  it('fails, naming the file, when a second production file imports the SDK', () => {
    write(tree, 'app/api/rogue/route.ts', [
      "import { Resend } from 'resend'",
      'export const client = new Resend(process.env.RESEND_API_KEY!)',
    ])

    const { violations } = verifyResendReachability(tree)
    expect(violations).toHaveLength(1)
    expect(violations[0].premise).toBe(1)
    expect(violations[0].detail).toContain('app/api/rogue/route.ts:1')
  })

  it('fails on a dynamic import too, not only a static one', () => {
    write(tree, 'lib/rogue.ts', ["export const load = () => import('resend')"])
    const { violations } = verifyResendReachability(tree)
    expect(violations.some((v) => v.premise === 1 && v.detail.includes('lib/rogue.ts'))).toBe(true)
  })

  it('fails on require() too', () => {
    write(tree, 'lib/rogue-cjs.ts', ["const { Resend } = require('resend')", 'export { Resend }'])
    const { violations } = verifyResendReachability(tree)
    expect(violations.some((v) => v.premise === 1 && v.detail.includes('lib/rogue-cjs.ts'))).toBe(
      true,
    )
  })

  it('fails as a POSITIVE control when the wrapper stops importing the SDK at all', () => {
    write(tree, RESEND_WRAPPER_PATH, [
      'export async function sendEmail() {',
      '  return { ok: false }',
      '}',
    ])
    const { violations } = verifyResendReachability(tree)
    expect(violations.some((v) => v.premise === 1 && v.detail.includes('no longer imports'))).toBe(
      true,
    )
  })
})

// ─── PREMISE 2 ────────────────────────────────────────────────────────────

describe('PREMISE 2 -- no @react-email imports in production source', () => {
  it('fails, naming the file, on a @react-email import', () => {
    write(tree, 'components/emails/Invite.tsx', [
      "import { render } from '@react-email/render'",
      'export const rendered = render',
    ])

    const { violations } = verifyResendReachability(tree)
    expect(violations).toHaveLength(1)
    expect(violations[0].premise).toBe(2)
    expect(violations[0].detail).toContain('components/emails/Invite.tsx:1')
  })

  it('fails on a @react-email subpath import', () => {
    write(tree, 'components/emails/Body.tsx', ["import { Html } from '@react-email/components'"])
    const { violations } = verifyResendReachability(tree)
    expect(violations.some((v) => v.premise === 2)).toBe(true)
  })
})

// ─── PREMISE 3 ────────────────────────────────────────────────────────────

describe('PREMISE 3 -- the wrapper payload carries no react field', () => {
  it('fails when the wrapper forwards a react field to the provider', () => {
    const wrapper = readFileSync(join(tree, RESEND_WRAPPER_PATH), 'utf8').replace(
      '    html: args.html,',
      '    html: args.html,\n    react: args.react,',
    )
    writeFileSync(join(tree, RESEND_WRAPPER_PATH), wrapper)

    const { violations } = verifyResendReachability(tree)
    expect(violations.some((v) => v.premise === 3)).toBe(true)
    expect(violations.find((v) => v.premise === 3)!.detail).toContain(RESEND_WRAPPER_PATH)
  })

  it('fails as a POSITIVE control when the raw-html payload disappears', () => {
    const wrapper = readFileSync(join(tree, RESEND_WRAPPER_PATH), 'utf8').replace(
      '    html: args.html,',
      '    body: args.html,',
    )
    writeFileSync(join(tree, RESEND_WRAPPER_PATH), wrapper)

    const { violations } = verifyResendReachability(tree)
    expect(violations.some((v) => v.premise === 3 && v.detail.includes('html: args.html'))).toBe(
      true,
    )
  })
})

// ─── PREMISE 4 ────────────────────────────────────────────────────────────

describe('PREMISE 4 -- the locked resend version is exactly the reviewed one', () => {
  it('fails when the lockfile moves to the recommended 6.x', () => {
    writeFileSync(
      join(tree, 'package-lock.json'),
      JSON.stringify({ packages: { 'node_modules/resend': { version: '6.51.0' } } }),
    )

    const { violations } = verifyResendReachability(tree)
    expect(violations).toHaveLength(1)
    expect(violations[0].premise).toBe(4)
    expect(violations[0].detail).toContain('6.51.0')
    expect(violations[0].detail).toContain(REVIEWED_RESEND_VERSION)
  })

  it('fails on a patch bump, since the guard implementation could differ', () => {
    writeFileSync(
      join(tree, 'package-lock.json'),
      JSON.stringify({ packages: { 'node_modules/resend': { version: '4.8.1' } } }),
    )
    expect(verifyResendReachability(tree).violations.some((v) => v.premise === 4)).toBe(true)
  })

  it('fails when a nested second copy of the SDK appears', () => {
    writeFileSync(
      join(tree, 'package-lock.json'),
      JSON.stringify({
        packages: {
          'node_modules/resend': { version: REVIEWED_RESEND_VERSION },
          'node_modules/some-pkg/node_modules/resend': { version: '6.51.0' },
        },
      }),
    )
    const { violations } = verifyResendReachability(tree)
    expect(violations.some((v) => v.premise === 4)).toBe(true)
  })

  it('fails as a POSITIVE control when no resend entry exists at all', () => {
    writeFileSync(join(tree, 'package-lock.json'), JSON.stringify({ packages: {} }))
    const { violations } = verifyResendReachability(tree)
    expect(violations.some((v) => v.premise === 4 && v.detail.includes('no `node_modules/resend`'))).toBe(
      true,
    )
  })

  it('reads the lockfile, not the package.json range', () => {
    // A `^4.0.0` range is satisfied by 4.9.9; the lockfile states what is
    // actually installed, and that is what the analysis was performed on.
    writeFileSync(
      join(tree, 'package.json'),
      JSON.stringify({ dependencies: { resend: '^4.0.0' } }),
    )
    writeFileSync(
      join(tree, 'package-lock.json'),
      JSON.stringify({ packages: { 'node_modules/resend': { version: '4.9.9' } } }),
    )
    expect(verifyResendReachability(tree).violations.some((v) => v.premise === 4)).toBe(true)
  })
})

// ─── Vacuity guard ────────────────────────────────────────────────────────

describe('search-space guard', () => {
  it('fails rather than passing vacuously when no production sources are found', () => {
    const empty = mkdtempSync(join(tmpdir(), 'resend-guard-empty-'))
    try {
      writeFileSync(join(empty, 'package-lock.json'), JSON.stringify({ packages: {} }))
      const { violations } = verifyResendReachability(empty)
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
    const withModules = mkdtempSync(join(tmpdir(), 'resend-guard-nm-'))
    try {
      cpSync(tree, withModules, { recursive: true })
      mkdirSync(join(withModules, 'lib', 'node_modules', 'resend'), { recursive: true })
      writeFileSync(
        join(withModules, 'lib', 'node_modules', 'resend', 'index.js'),
        "require('resend')\n",
      )
      const { violations, filesScanned } = verifyResendReachability(withModules)
      expect(filesScanned.some((file) => file.includes('node_modules'))).toBe(false)
      expect(violations).toEqual([])
    } finally {
      rmSync(withModules, { recursive: true, force: true })
    }
  })
})

// ─── PREMISE 5 ────────────────────────────────────────────────────────────

describe('PREMISE 5 -- the guard runs in the same required CI job as audit:gate', () => {
  const gate = readFileSync('scripts/audit-gate.ts', 'utf8')
  const workflow = readFileSync('.github/workflows/quality.yml', 'utf8')

  it('is invoked by audit-gate.ts, so `npm run audit:gate` runs it', () => {
    expect(gate).toContain("from './resend-reachability-guard'")
    expect(gate).toContain('verifyResendReachability()')
  })

  it('contributes to the gate hard failure rather than only printing', () => {
    expect(gate).toContain('reachability.violations.length > 0')
  })

  it('is reached by the required validate job, which runs audit:gate', () => {
    expect(workflow).toContain('run: npm run audit:gate')
  })
})
