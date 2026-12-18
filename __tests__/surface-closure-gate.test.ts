// ─── Surface closure gate — structural proofs (42.2-04) ────────────────
// Structural arms ONLY. This file (and `lib/tailwind-guard/surface-
// closure.ts`) never imports `lib/tailwind-guard/computed-style.ts`,
// directly or transitively — that module breaks the whole Jest suite under
// the CJS loader. The COLOUR half of D-14's second conjunct lives in
// `scripts/verify-token-contract.ts` Group J3/J4, run outside Jest.
//
// Every fail condition below has a RUN must-fail partner asserting its
// OWN reason string by identity (`toContain`, never a bare truthy check) —
// a gate that fails for the wrong reason is a gate that will pass for the
// wrong reason. Mutation proofs that need a controlled, minimal graph use
// a throwaway fixture directory under the OS temp dir (never the real
// tracked tree) so nothing here can leave a mutated file in `git status`.

import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import {
  buildSurfaceClosureReport,
  LEGACY_VOCABULARY,
} from '@/lib/tailwind-guard/surface-closure'

const REAL_ENTRY = 'app/(artist)/vault/works/[workId]/page.tsx'
const POLICY_CLASS = 'fnart-canon'
const SIBLING_LAYOUT_MODULE = 'components/layout/Topbar.tsx'

function fixtureDir(name: string): string {
  const dir = mkdtempSync(path.join(tmpdir(), `surface-closure-${name}-`))
  return dir
}

function writeFile(root: string, relPath: string, content: string) {
  const abs = path.join(root, relPath)
  mkdirSync(path.dirname(abs), { recursive: true })
  writeFileSync(abs, content)
}

describe('surface closure gate — must-succeed arms (the real room)', () => {
  it('passes on the real room: reachableFromBoundary is exactly 100 and excludes the sibling layout module; reachableFromModule is exactly 101 and includes it', () => {
    const report = buildSurfaceClosureReport({ entryModuleRelPath: REAL_ENTRY, policyClassName: POLICY_CLASS })
    expect(report.passed).toBe(true)
    expect(report.reachableFromBoundary).toHaveLength(100)
    expect(report.reachableFromBoundary).not.toContain(SIBLING_LAYOUT_MODULE)
    expect(report.reachableFromModule).toHaveLength(101)
    expect(report.reachableFromModule).toContain(SIBLING_LAYOUT_MODULE)
    expect(report.intersection).toHaveLength(0)
  })

  it('externalSpecifiers names next/link, so the identifier inside the marked subtree is accounted for rather than dropped', () => {
    const report = buildSurfaceClosureReport({ entryModuleRelPath: REAL_ENTRY, policyClassName: POLICY_CLASS })
    const linkEntry = report.externalSpecifiers.find(e => e.specifier === 'next/link')
    expect(linkEntry).toBeDefined()
    expect(linkEntry!.usedBy.length).toBeGreaterThan(0)
  })

  it('sharedComponentsCrossingPolicies names all four — LearnWhy, CollaboratorPicker, CollaboratorForm, CollaboratorIdentityLabel — each with its in-surface and out-of-surface callers', () => {
    const report = buildSurfaceClosureReport({ entryModuleRelPath: REAL_ENTRY, policyClassName: POLICY_CLASS })
    const names = report.sharedComponentsCrossingPolicies.map(c => c.component)
    expect(names).toEqual(
      expect.arrayContaining([
        'components/ui/LearnWhy.tsx',
        'components/collaborators/CollaboratorPicker.tsx',
        'components/collaborators/CollaboratorForm.tsx',
        'components/collaborators/CollaboratorIdentityLabel.tsx',
      ])
    )
    for (const crossing of report.sharedComponentsCrossingPolicies) {
      expect(crossing.inSurfaceCallers.length).toBeGreaterThan(0)
      expect(crossing.outOfSurfaceCallers.length).toBeGreaterThan(0)
    }
  })

  it('portalInventory is empty and the gate says so as a measured finding', () => {
    const report = buildSurfaceClosureReport({ entryModuleRelPath: REAL_ENTRY, policyClassName: POLICY_CLASS })
    expect(report.portalInventory).toEqual([])
  })

  it('the legacy vocabulary is the complete eleven keys, read from one exported constant', () => {
    expect([...LEGACY_VOCABULARY].sort()).toEqual(
      ['brandfuchsia', 'brandindigo', 'card', 'card2', 'hair', 'hairstrong', 'ink', 'lav', 'lavdim', 'money', 'money2'].sort()
    )
  })

  it("the gate's own source contains zero references to the sibling layout component's name — D-3: no filename exception anywhere", () => {
    const fs = require('node:fs') as typeof import('node:fs')
    const source = fs.readFileSync(path.join(process.cwd(), 'lib/tailwind-guard/surface-closure.ts'), 'utf8')
    expect(source).not.toContain('Topbar')
  })
})

describe('surface closure gate — must-fail arms, each asserting its own reason string', () => {
  it('missing entry point', () => {
    const report = buildSurfaceClosureReport({ entryModuleRelPath: 'app/does-not-exist.tsx', policyClassName: POLICY_CLASS })
    expect(report.passed).toBe(false)
    expect(report.failReason).toContain('missing entry point')
  })

  it('missing scope marker (zero elements carry the policy class)', () => {
    const report = buildSurfaceClosureReport({ entryModuleRelPath: REAL_ENTRY, policyClassName: 'no-such-policy-class' })
    expect(report.passed).toBe(false)
    expect(report.failReason).toContain('missing-scope-marker')
  })

  it('ambiguous scope marker (more than one element carries the policy class)', () => {
    const dir = fixtureDir('ambiguous')
    try {
      writeFile(dir, 'app/entry.tsx', `
        import { Widget } from '@/components/Widget'
        export default function Entry() {
          return (
            <>
              <div className="fnart-canon"><Widget /></div>
              <div className="fnart-canon">second</div>
            </>
          )
        }
      `)
      writeFile(dir, 'components/Widget.tsx', `export function Widget() { return <div>w</div> }`)
      const report = buildSurfaceClosureReport({ repoRoot: dir, entryModuleRelPath: 'app/entry.tsx', policyClassName: POLICY_CLASS, reachableFloor: 0 })
      expect(report.passed).toBe(false)
      expect(report.failReason).toContain('ambiguous scope marker')
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('unclassifiable import: a JSX identifier inside the boundary with no import binding', () => {
    const dir = fixtureDir('unclassifiable')
    try {
      writeFile(dir, 'app/entry.tsx', `
        export default function Entry() {
          return <div className="fnart-canon"><Mystery /></div>
        }
      `)
      const report = buildSurfaceClosureReport({ repoRoot: dir, entryModuleRelPath: 'app/entry.tsx', policyClassName: POLICY_CLASS, reachableFloor: 0 })
      expect(report.passed).toBe(false)
      expect(report.failReason).toContain('unclassifiable import')
      expect(report.failReason).toContain('Mystery')
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('empty reachable set: the only root resolves to an external package', () => {
    const dir = fixtureDir('empty')
    try {
      writeFile(dir, 'app/entry.tsx', `
        import Link from 'next/link'
        export default function Entry() {
          return <div className="fnart-canon"><Link href="/x">hi</Link></div>
        }
      `)
      const report = buildSurfaceClosureReport({ repoRoot: dir, entryModuleRelPath: 'app/entry.tsx', policyClassName: POLICY_CLASS, reachableFloor: 0 })
      expect(report.passed).toBe(false)
      expect(report.failReason).toContain('empty reachable set')
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('reachable set below committed floor', () => {
    const dir = fixtureDir('floor')
    try {
      writeFile(dir, 'app/entry.tsx', `
        import { Widget } from '@/components/Widget'
        export default function Entry() {
          return <div className="fnart-canon"><Widget /></div>
        }
      `)
      writeFile(dir, 'components/Widget.tsx', `export function Widget() { return <div>w</div> }`)
      const report = buildSurfaceClosureReport({ repoRoot: dir, entryModuleRelPath: 'app/entry.tsx', policyClassName: POLICY_CLASS, reachableFloor: 10 })
      expect(report.passed).toBe(false)
      expect(report.failReason).toContain('reachable set below committed floor')
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('unresolved import edge: a local specifier that resolves to no file on disk', () => {
    const dir = fixtureDir('unresolved')
    try {
      writeFile(dir, 'app/entry.tsx', `
        import { Widget } from '@/components/MissingWidget'
        export default function Entry() {
          return <div className="fnart-canon"><Widget /></div>
        }
      `)
      const report = buildSurfaceClosureReport({ repoRoot: dir, entryModuleRelPath: 'app/entry.tsx', policyClassName: POLICY_CLASS, reachableFloor: 0 })
      expect(report.passed).toBe(false)
      expect(report.failReason).toContain('unresolved import edge')
      expect(report.failReason).toContain('MissingWidget')
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('unknown candidate: a specifier that is neither resolvable locally nor a recognizable external package', () => {
    const dir = fixtureDir('unknown')
    try {
      writeFile(
        dir,
        'app/entry.tsx',
        [
          "import { Widget } from 'weird ${specifier}'",
          'export default function Entry() {',
          '  return <div className="fnart-canon"><Widget /></div>',
          '}',
        ].join('\n')
      )
      const report = buildSurfaceClosureReport({ repoRoot: dir, entryModuleRelPath: 'app/entry.tsx', policyClassName: POLICY_CLASS, reachableFloor: 0 })
      expect(report.passed).toBe(false)
      expect(report.failReason).toContain('unknown candidate')
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('non-empty undeferred intersection: a legacy class in a reachable leaf', () => {
    const dir = fixtureDir('intersection')
    try {
      writeFile(dir, 'app/entry.tsx', `
        import { Widget } from '@/components/Widget'
        export default function Entry() {
          return <div className="fnart-canon"><Widget /></div>
        }
      `)
      writeFile(dir, 'components/Widget.tsx', `export function Widget() { return <div className="bg-card">w</div> }`)
      const report = buildSurfaceClosureReport({ repoRoot: dir, entryModuleRelPath: 'app/entry.tsx', policyClassName: POLICY_CLASS, reachableFloor: 0, sharedComponentRelPaths: [] })
      expect(report.passed).toBe(false)
      expect(report.failReason).toContain('non-empty undeferred intersection')
      expect(report.intersection).toEqual([{ site: 'components/Widget.tsx:1', token: 'card' }])
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('the deferral list is not exactly the named entries: an extra, stale deferral fails', () => {
    const dir = fixtureDir('stale-deferral')
    try {
      writeFile(dir, 'app/entry.tsx', `
        import { Widget } from '@/components/Widget'
        export default function Entry() {
          return <div className="fnart-canon"><Widget /></div>
        }
      `)
      writeFile(dir, 'components/Widget.tsx', `export function Widget() { return <div className="bg-card">w</div> }`)
      const report = buildSurfaceClosureReport({
        repoRoot: dir,
        entryModuleRelPath: 'app/entry.tsx',
        policyClassName: POLICY_CLASS,
        reachableFloor: 0,
        sharedComponentRelPaths: [],
        deferrals: [
          { site: 'components/Widget.tsx:1', token: 'card', key: 'TEST-1' },
          { site: 'nowhere.tsx:9', token: 'card', key: 'TEST-1' },
        ],
      })
      expect(report.passed).toBe(false)
      expect(report.failReason).toContain('stale deferral')
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('a named, expiring deferral list that matches exactly the current legacy consumers DOES pass', () => {
    const dir = fixtureDir('exact-deferral')
    try {
      writeFile(dir, 'app/entry.tsx', `
        import { Widget } from '@/components/Widget'
        export default function Entry() {
          return <div className="fnart-canon"><Widget /></div>
        }
      `)
      writeFile(dir, 'components/Widget.tsx', `export function Widget() { return <div className="bg-card">w</div> }`)
      const report = buildSurfaceClosureReport({
        repoRoot: dir,
        entryModuleRelPath: 'app/entry.tsx',
        policyClassName: POLICY_CLASS,
        reachableFloor: 0,
        sharedComponentRelPaths: [],
        deferrals: [{ site: 'components/Widget.tsx:1', token: 'card', key: 'TEST-1' }],
      })
      expect(report.passed).toBe(true)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('unresolved portal destination fails closed', () => {
    const dir = fixtureDir('portal-unresolved')
    try {
      writeFile(dir, 'app/entry.tsx', `
        import { Widget } from '@/components/Widget'
        export default function Entry() {
          return <div className="fnart-canon"><Widget /></div>
        }
      `)
      writeFile(
        dir,
        'components/Widget.tsx',
        [
          "import { createPortal } from 'react-dom'",
          'export function Widget({ target }) {',
          '  return createPortal(<div>w</div>, target)',
          '}',
        ].join('\n')
      )
      const report = buildSurfaceClosureReport({ repoRoot: dir, entryModuleRelPath: 'app/entry.tsx', policyClassName: POLICY_CLASS, reachableFloor: 0, sharedComponentRelPaths: [] })
      expect(report.passed).toBe(false)
      expect(report.failReason).toContain('unresolved portal destination')
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('a portal resolving to document.body passes, named as "outside" rather than failing (D-5: no repo-wide ban)', () => {
    const dir = fixtureDir('portal-outside')
    try {
      writeFile(dir, 'app/entry.tsx', `
        import { Widget } from '@/components/Widget'
        export default function Entry() {
          return <div className="fnart-canon"><Widget /></div>
        }
      `)
      writeFile(
        dir,
        'components/Widget.tsx',
        [
          "import { createPortal } from 'react-dom'",
          'export function Widget() {',
          '  return createPortal(<div>w</div>, document.body)',
          '}',
        ].join('\n')
      )
      const report = buildSurfaceClosureReport({ repoRoot: dir, entryModuleRelPath: 'app/entry.tsx', policyClassName: POLICY_CLASS, reachableFloor: 0, sharedComponentRelPaths: [] })
      expect(report.passed).toBe(true)
      expect(report.portalInventory).toEqual([{ site: 'components/Widget.tsx:3', destination: 'outside' }])
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
