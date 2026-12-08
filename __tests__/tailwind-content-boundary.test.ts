// Structural half of the 2026-12-08 Playbook Tailwind guard. See
// .planning/quick/20261208-restore-playbook-tailwind-compilation/PLAN.md
// Task 3a/4 — nine negative fixtures prove this guard can fail, not just
// pass.

import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import {
  checkContentBoundary,
  classifyFile,
  contentBoundaryPassed,
  KNOWN_EXEMPTIONS,
  looksLikeTailwindToken,
} from '@/lib/tailwind-guard/content-boundary'
import tailwindConfig from '@/tailwind.config'

const REPO_ROOT = path.resolve(__dirname, '..')

function fakeFs(files: Record<string, string>) {
  return (p: string) => {
    if (!(p in files)) throw new Error(`fakeFs: no fixture for ${p}`)
    return files[p]
  }
}

describe('looksLikeTailwindToken', () => {
  it('recognizes dash-prefixed utilities, arbitrary values, and slash-opacity', () => {
    expect(looksLikeTailwindToken('border-white/10')).toBe(true)
    expect(looksLikeTailwindToken('min-w-[560px]')).toBe(true)
    expect(looksLikeTailwindToken('bg-[color:var(--panel)]')).toBe(true)
    expect(looksLikeTailwindToken('flex')).toBe(true)
    expect(looksLikeTailwindToken('hover:underline')).toBe(true)
  })

  it('rejects ordinary path fragments and non-Tailwind punctuation', () => {
    expect(looksLikeTailwindToken('/api/works/123')).toBe(false)
    expect(looksLikeTailwindToken('17-SPLIT-SHEET-ESIGN')).toBe(false)
    expect(looksLikeTailwindToken('arr[0]')).toBe(false)
  })
})

describe('classifyFile', () => {
  it('classifies a JSX className literal in a .tsx file', () => {
    const result = classifyFile(
      'components/widgets/Thing.tsx',
      `export const Thing = () => <div className="rounded-xl border-white/10" />`
    )
    expect(result.kind).toBe('jsx-classname')
  })

  it('classifies an exported class-builder string constant', () => {
    const result = classifyFile(
      'lib/profile/settings-form.ts',
      `export const inputClass = 'w-full rounded-lg border border-white/10'`
    )
    expect(result.kind).toBe('class-builder')
  })

  it('classifies lib/email inline CSS as non-Tailwind, not a violation', () => {
    const result = classifyFile(
      'lib/email/artistInvite.ts',
      `html += '<a style="display:inline-block;border-radius:8px;text-decoration:none">x</a>'`
    )
    expect(result.kind).toBe('non-tailwind-email-css')
  })

  it('does not classify a plain TypeScript file with no Tailwind signal', () => {
    const result = classifyFile('lib/matching/antenna.ts', `export function score(x: number) { return x / 100 }`)
    expect(result.kind).toBe('none')
  })
})

describe('checkContentBoundary — negative fixtures', () => {
  const content = ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}']

  it('FAILS a production .tsx with a Tailwind class outside every glob', () => {
    const files = ['lib/widgets/Rogue.tsx']
    const readFile = fakeFs({
      'lib/widgets/Rogue.tsx': `export const Rogue = () => <div className="rounded-xl" />`,
    })
    const report = checkContentBoundary({ content, files, readFile })
    expect(contentBoundaryPassed(report)).toBe(false)
    expect(report.violations).toEqual([{ path: 'lib/widgets/Rogue.tsx', kind: 'jsx-classname' }])
  })

  it('PASSES the same file once it is inside a glob', () => {
    const files = ['components/widgets/Rogue.tsx']
    const readFile = fakeFs({
      'components/widgets/Rogue.tsx': `export const Rogue = () => <div className="rounded-xl" />`,
    })
    const report = checkContentBoundary({ content, files, readFile })
    expect(contentBoundaryPassed(report)).toBe(true)
    expect(report.violations).toEqual([])
  })

  it('classifies inline email CSS outside the globs as non-Tailwind and does not fail', () => {
    // Paired with a real in-glob candidate so this fixture isolates the
    // email-CSS classification question from the separate "zero
    // candidates discovered" invariant covered below.
    const files = ['lib/email/artistInvite.ts', 'components/widgets/Real.tsx']
    const readFile = fakeFs({
      'lib/email/artistInvite.ts': `const html = '<a style="border-radius:8px;text-decoration:none">x</a>'`,
      'components/widgets/Real.tsx': `export const Real = () => <div className="rounded-xl" />`,
    })
    const report = checkContentBoundary({ content, files, readFile })
    expect(contentBoundaryPassed(report)).toBe(true)
    expect(report.violations).toEqual([])
    expect(report.classifiedNonTailwind).toEqual(['lib/email/artistInvite.ts'])
  })

  it('FAILS closed on missing inventory input (no file list)', () => {
    expect(() =>
      checkContentBoundary({ content, files: undefined as unknown as string[], readFile: fakeFs({}) })
    ).toThrow(/missing file inventory/)
  })

  it('FAILS closed on missing content config', () => {
    expect(() =>
      checkContentBoundary({ content: [], files: ['x.tsx'], readFile: fakeFs({ 'x.tsx': '' }) })
    ).toThrow(/missing Tailwind content config/)
  })

  it('FAILS when zero UI candidates are discovered, rather than reporting success', () => {
    const files = ['lib/matching/antenna.ts', 'lib/vault/readiness-tiers.ts']
    const readFile = fakeFs({
      'lib/matching/antenna.ts': `export function score(x: number) { return x / 100 }`,
      'lib/vault/readiness-tiers.ts': `export const TIERS = ['draft', 'scheduled', 'live']`,
    })
    const report = checkContentBoundary({ content, files, readFile })
    expect(report.zeroCandidates).toBe(true)
    expect(contentBoundaryPassed(report)).toBe(false)
  })

  it('exempts a narrow, documented pre-existing file instead of silently passing or failing it', () => {
    const files = ['lib/profile/settings-form.ts']
    const readFile = fakeFs({
      'lib/profile/settings-form.ts': `export const inputClass = 'w-full border border-white/10'`,
    })
    const report = checkContentBoundary({ content, files, readFile })
    expect(report.violations).toEqual([])
    expect(report.exemptions).toEqual([
      { path: 'lib/profile/settings-form.ts', reason: KNOWN_EXEMPTIONS['lib/profile/settings-form.ts'] },
    ])
    // an exemption is not silently a pass: the report says a known issue exists
    expect(contentBoundaryPassed(report)).toBe(true)
  })
})

describe('checkContentBoundary — real repository state', () => {
  function listTrackedProductionFiles(): string[] {
    const raw = execFileSync('git', ['ls-files', '*.ts', '*.tsx'], { cwd: REPO_ROOT, encoding: 'utf8' })
    return raw
      .split('\n')
      .map(line => line.trim())
      .filter(Boolean)
      .filter(p => !p.endsWith('.test.ts') && !p.endsWith('.test.tsx'))
      .filter(p => !p.startsWith('supabase/migrations/'))
      .filter(p => !p.startsWith('scripts/'))
  }

  it('production source has no unmatched Tailwind-bearing file beyond the documented exemption', () => {
    const files = listTrackedProductionFiles()
    const readFile = (p: string) => readFileSync(path.join(REPO_ROOT, p), 'utf8')
    const report = checkContentBoundary({ content: tailwindConfig.content as string[], files, readFile })

    expect(report.violations).toEqual([])
    expect(report.candidateCount).toBeGreaterThan(0)
    expect(report.exemptions.map(e => e.path)).toEqual(Object.keys(KNOWN_EXEMPTIONS))
    // The file this task moved must now be found INSIDE the glob, not exempted.
    expect(files).not.toContain('lib/playbook/markdown-components.tsx')
    expect(files).toContain('components/playbook/markdown-components.tsx')
  })

  it('rejects a reintroduced lib/**/*.tsx file that renders Tailwind classes', () => {
    const files = listTrackedProductionFiles().concat(['lib/playbook/markdown-components.tsx'])
    const readFile = (p: string) => {
      if (p === 'lib/playbook/markdown-components.tsx') {
        return `export const X = () => <div className="rounded-xl" />`
      }
      return readFileSync(path.join(REPO_ROOT, p), 'utf8')
    }
    const report = checkContentBoundary({ content: tailwindConfig.content as string[], files, readFile })
    expect(report.violations).toEqual([{ path: 'lib/playbook/markdown-components.tsx', kind: 'jsx-classname' }])
  })
})
