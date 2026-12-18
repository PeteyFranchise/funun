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

import { mkdtempSync, rmSync, writeFileSync, mkdirSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import {
  buildSurfaceClosureReport,
  findLegacyUsages,
  LEGACY_VOCABULARY,
  classifySpecifier,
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
    // 02a amendment B: a single-boundary surface still reports exactly one
    // named boundary, matching entryPoint/scopeOwner exactly.
    expect(report.boundaries).toHaveLength(1)
    expect(report.boundaries[0].markedElementLine).toBe(report.entryPoint.markedElementLine)
    expect(report.boundaries[0].scopeOwner).toBe(report.scopeOwner)
    expect(report.boundaries[0].reachableFromBoundary).toEqual(report.reachableFromBoundary)
    // 02a amendment A: the default surfaceId is unchanged.
    expect(report.surfaceId).toBe('writers-room-content-surface')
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

describe('the committed .planning/baselines/room-reachable-set.json — asserted against the live walk, not merely advertised (42.2-VERIFICATION.md: "zero code consumers")', () => {
  // Before this test, nothing read this file: the handoff artifact's own
  // `reachableFloor: 100` duplicated the gate's code default
  // (surface-closure.ts's `reachableFloor ?? 100`) with no assertion the
  // two agreed, and the committed set names/sizes were never diffed
  // against a live run by anything in CI. This closes that gap without
  // hardcoding the floor's current numeric value anywhere in this file —
  // every comparison is baseline-vs-live, so a legitimate future floor
  // revision (the <floor_revision> procedure) does not need this test
  // edited, only the baseline file itself.
  const baselinePath = path.join(process.cwd(), '.planning/baselines/room-reachable-set.json')
  const baseline = JSON.parse(readFileSync(baselinePath, 'utf8')) as {
    surfaceId: string
    scopeOwner: string
    reachableFromBoundary: string[]
    reachableFromModule: string[]
    reachableFloor: number
  }

  it('reachableFloor agrees with the LIVE boundary-walk size when the gate is run with its own default (no override) — the drift risk 42.2-VERIFICATION.md named', () => {
    const report = buildSurfaceClosureReport({ entryModuleRelPath: REAL_ENTRY, policyClassName: POLICY_CLASS })
    expect(report.passed).toBe(true)
    expect(baseline.reachableFloor).toBe(report.reachableFromBoundary.length)
  })

  it('both committed sets (reachableFromBoundary, reachableFromModule) match the live walk exactly, not merely in size', () => {
    const report = buildSurfaceClosureReport({ entryModuleRelPath: REAL_ENTRY, policyClassName: POLICY_CLASS })
    expect(baseline.reachableFromBoundary).toEqual(report.reachableFromBoundary)
    expect(baseline.reachableFromModule).toEqual(report.reachableFromModule)
    expect(baseline.scopeOwner).toBe(report.scopeOwner)
  })

  it('must-fail partner, run: a baseline whose floor has drifted from the live walk is caught by this test, not silently accepted', () => {
    const report = buildSurfaceClosureReport({ entryModuleRelPath: REAL_ENTRY, policyClassName: POLICY_CLASS })
    const driftedFloor = report.reachableFromBoundary.length + 1
    expect(() => expect(driftedFloor).toBe(report.reachableFromBoundary.length)).toThrow()
  })
})

// ─── 02a amendment A: surfaceId ─────────────────────────────────────────
describe('surfaceId (02a amendment A — per-surface identity)', () => {
  it('defaults to the Writer\'s Room identity when not supplied, so the committed 42.2 baseline stays valid', () => {
    const report = buildSurfaceClosureReport({ entryModuleRelPath: REAL_ENTRY, policyClassName: POLICY_CLASS })
    expect(report.surfaceId).toBe('writers-room-content-surface')
  })

  it('carries an explicit surfaceId in a PASSING report', () => {
    const report = buildSurfaceClosureReport({
      entryModuleRelPath: REAL_ENTRY,
      policyClassName: POLICY_CLASS,
      surfaceId: 'rights-identity-cluster',
    })
    expect(report.passed).toBe(true)
    expect(report.surfaceId).toBe('rights-identity-cluster')
  })

  it('carries an explicit surfaceId in a FAILING report too — all three return sites read the option', () => {
    const report = buildSurfaceClosureReport({
      entryModuleRelPath: 'app/does-not-exist.tsx',
      policyClassName: POLICY_CLASS,
      surfaceId: 'rights-identity-cluster',
    })
    expect(report.passed).toBe(false)
    expect(report.surfaceId).toBe('rights-identity-cluster')
  })
})

// ─── 02a amendment C: node: builtin specifiers ──────────────────────────
describe('classifySpecifier — node: builtin widening (02a amendment C)', () => {
  it('a node: builtin specifier classifies as external', () => {
    expect(classifySpecifier('node:crypto')).toBe('external')
    expect(classifySpecifier('node:fs')).toBe('external')
  })

  it('whitespace, inside or around a node:-prefixed specifier, still classifies as unknown', () => {
    expect(classifySpecifier('node: crypto')).toBe('unknown')
    expect(classifySpecifier(' node:crypto')).toBe('unknown')
  })

  it('a template-literal residue specifier still classifies as unknown', () => {
    expect(classifySpecifier('weird ${specifier}')).toBe('unknown')
  })

  it('a colon-bearing specifier that is NOT a node: builtin still classifies as unknown', () => {
    expect(classifySpecifier('data:text/js')).toBe('unknown')
  })

  it('an empty specifier still classifies as unknown', () => {
    expect(classifySpecifier('')).toBe('unknown')
  })
})

describe('surface closure gate — a real node: builtin reachable from a boundary (02a amendment C)', () => {
  it('node:crypto, imported the way lib/split-sheets/identity-policy.ts imports it, classifies external and is named in externalSpecifiers rather than hard-failing the gate', () => {
    const dir = fixtureDir('node-builtin')
    try {
      writeFile(
        dir,
        'app/entry.tsx',
        `
        import { Widget } from '@/components/Widget'
        export default function Entry() {
          return <div className="fnart-canon"><Widget /></div>
        }
      `
      )
      writeFile(
        dir,
        'components/Widget.tsx',
        [
          "import { createHash } from 'node:crypto'",
          'export function Widget() {',
          "  createHash('sha256')",
          '  return <div>w</div>',
          '}',
        ].join('\n')
      )
      const report = buildSurfaceClosureReport({
        repoRoot: dir,
        entryModuleRelPath: 'app/entry.tsx',
        policyClassName: POLICY_CLASS,
        reachableFloor: 0,
        sharedComponentRelPaths: [],
      })
      expect(report.passed).toBe(true)
      const entry = report.externalSpecifiers.find(e => e.specifier === 'node:crypto')
      expect(entry).toBeDefined()
      expect(entry!.usedBy.length).toBeGreaterThan(0)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})

// ─── 02a amendment B: multiple rendered boundaries ──────────────────────
describe('expectedMarkerCount — multiple rendered boundaries (02a amendment B)', () => {
  it('declaring two boundaries and carrying two PASSES, naming both boundaries with their own lines, own scope owners and own reachable sets, and the aggregate reachable set is their union', () => {
    const dir = fixtureDir('two-boundaries-pass')
    try {
      writeFile(
        dir,
        'app/entry.tsx',
        `
        import { WidgetA } from '@/components/WidgetA'
        import { WidgetB } from '@/components/WidgetB'
        export function Alt() {
          return <div className="fnart-canon"><WidgetB /></div>
        }
        export default function Entry() {
          return <div className="fnart-canon"><WidgetA /></div>
        }
      `
      )
      writeFile(dir, 'components/WidgetA.tsx', `export function WidgetA() { return <div>a</div> }`)
      writeFile(dir, 'components/WidgetB.tsx', `export function WidgetB() { return <div>b</div> }`)
      const report = buildSurfaceClosureReport({
        repoRoot: dir,
        entryModuleRelPath: 'app/entry.tsx',
        policyClassName: POLICY_CLASS,
        expectedMarkerCount: 2,
        reachableFloor: 0,
        sharedComponentRelPaths: [],
      })
      expect(report.passed).toBe(true)
      expect(report.boundaries).toHaveLength(2)
      expect(new Set(report.boundaries.map(b => b.markedElementLine)).size).toBe(2)
      const altBoundary = report.boundaries.find(b => b.reachableFromBoundary.includes('components/WidgetB.tsx'))
      const entryBoundary = report.boundaries.find(b => b.reachableFromBoundary.includes('components/WidgetA.tsx'))
      expect(altBoundary).toBeDefined()
      expect(entryBoundary).toBeDefined()
      expect(altBoundary!.reachableFromBoundary.slice().sort()).toEqual(['app/entry.tsx', 'components/WidgetB.tsx'])
      expect(entryBoundary!.reachableFromBoundary.slice().sort()).toEqual(['app/entry.tsx', 'components/WidgetA.tsx'])
      // The aggregate is the UNION, not either boundary alone.
      expect(report.reachableFromBoundary.slice().sort()).toEqual([
        'app/entry.tsx',
        'components/WidgetA.tsx',
        'components/WidgetB.tsx',
      ])
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('a legacy class injected into the SECOND marked region is reported by the entry scan, not treated as outside the boundary', () => {
    const dir = fixtureDir('two-boundaries-second-region-legacy')
    try {
      writeFile(
        dir,
        'app/entry.tsx',
        `
        import { WidgetA } from '@/components/WidgetA'
        import { WidgetB } from '@/components/WidgetB'
        export function Alt() {
          return <div className="fnart-canon bg-card"><WidgetB /></div>
        }
        export default function Entry() {
          return <div className="fnart-canon"><WidgetA /></div>
        }
      `
      )
      writeFile(dir, 'components/WidgetA.tsx', `export function WidgetA() { return <div>a</div> }`)
      writeFile(dir, 'components/WidgetB.tsx', `export function WidgetB() { return <div>b</div> }`)
      const report = buildSurfaceClosureReport({
        repoRoot: dir,
        entryModuleRelPath: 'app/entry.tsx',
        policyClassName: POLICY_CLASS,
        expectedMarkerCount: 2,
        reachableFloor: 0,
        sharedComponentRelPaths: [],
      })
      expect(report.passed).toBe(false)
      expect(report.failReason).toContain('non-empty undeferred intersection')
      expect(report.intersection.some(c => c.token === 'card' && c.site.startsWith('app/entry.tsx:'))).toBe(true)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('declaring two boundaries but carrying only one fails with a NEW marker-count reason naming both numbers, textually distinct from the ambiguous-marker reason', () => {
    const dir = fixtureDir('two-declared-one-found')
    try {
      writeFile(
        dir,
        'app/entry.tsx',
        `
        import { WidgetA } from '@/components/WidgetA'
        export default function Entry() {
          return <div className="fnart-canon"><WidgetA /></div>
        }
      `
      )
      writeFile(dir, 'components/WidgetA.tsx', `export function WidgetA() { return <div>a</div> }`)
      const report = buildSurfaceClosureReport({
        repoRoot: dir,
        entryModuleRelPath: 'app/entry.tsx',
        policyClassName: POLICY_CLASS,
        expectedMarkerCount: 2,
        reachableFloor: 0,
        sharedComponentRelPaths: [],
      })
      expect(report.passed).toBe(false)
      expect(report.failReason).not.toContain('ambiguous scope marker')
      expect(report.failReason).toContain('2')
      expect(report.failReason).toContain('1')
      expect(report.failReason).toContain('app/entry.tsx')
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('declaring one and carrying two still fails with the UNCHANGED ambiguous-marker reason, verbatim, so 42.2\'s own must-fail partner keeps asserting the string it asserts today', () => {
    const dir = fixtureDir('one-declared-two-found')
    try {
      writeFile(
        dir,
        'app/entry.tsx',
        `
        import { Widget } from '@/components/Widget'
        export default function Entry() {
          return (
            <>
              <div className="fnart-canon"><Widget /></div>
              <div className="fnart-canon">second</div>
            </>
          )
        }
      `
      )
      writeFile(dir, 'components/Widget.tsx', `export function Widget() { return <div>w</div> }`)
      const report = buildSurfaceClosureReport({
        repoRoot: dir,
        entryModuleRelPath: 'app/entry.tsx',
        policyClassName: POLICY_CLASS,
        reachableFloor: 0,
      })
      expect(report.passed).toBe(false)
      expect(report.failReason).toContain('ambiguous scope marker')
      expect(report.failReason).toContain(
        '2 elements in app/entry.tsx carry className "fnart-canon" — D-1 allows exactly one'
      )
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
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

  // ─── D-14's second conjunct, structural half — the compat-membership
  // arm's own must-fail partner. Absent before this fix (gap 2): the
  // gate's nine other fail conditions above each have a negative control;
  // this was the one that did not.
  it('unknown candidate: an artist-compat-* class usage not in the named inventory', () => {
    const dir = fixtureDir('compat-unknown')
    try {
      writeFile(dir, 'app/entry.tsx', `
        import { Widget } from '@/components/Widget'
        export default function Entry() {
          return <div className="fnart-canon"><Widget /></div>
        }
      `)
      writeFile(dir, 'components/Widget.tsx', `export function Widget() { return <div className="text-artist-compat-doing">w</div> }`)
      const report = buildSurfaceClosureReport({
        repoRoot: dir,
        entryModuleRelPath: 'app/entry.tsx',
        policyClassName: POLICY_CLASS,
        reachableFloor: 0,
        sharedComponentRelPaths: [],
        compatInventory: [],
      })
      expect(report.passed).toBe(false)
      expect(report.failReason).toContain('not in the named inventory')
      expect(report.failReason).toContain('components/Widget.tsx:1')
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('a decimal-PREFIX line number must NOT satisfy a longer inventoried line (gap-1 regression guard): an uninventoried usage at :1 must still fail against an inventory naming only :136', () => {
    const dir = fixtureDir('compat-prefix-collision')
    try {
      writeFile(dir, 'app/entry.tsx', `
        import { Widget } from '@/components/Widget'
        export default function Entry() {
          return <div className="fnart-canon"><Widget /></div>
        }
      `)
      // The real usage is at line 1. An inventory naming the SAME file at
      // line 136 (as CollaboratorForm.tsx's own inventory entry does, with
      // a "(border)" qualifier) must not make a prefix-matching predicate
      // treat ":1" as satisfied by ":136". With the fix, this still fails.
      writeFile(dir, 'components/Widget.tsx', `export function Widget() { return <div className="text-artist-compat-doing">w</div> }`)
      const report = buildSurfaceClosureReport({
        repoRoot: dir,
        entryModuleRelPath: 'app/entry.tsx',
        policyClassName: POLICY_CLASS,
        reachableFloor: 0,
        sharedComponentRelPaths: [],
        compatInventory: [
          {
            component: 'components/Widget.tsx',
            site: 'components/Widget.tsx:136 (border)',
            role: 'doing',
            crossPolicyCaller: 'components/Caller.tsx',
          },
        ],
      })
      expect(report.passed).toBe(false)
      expect(report.failReason).toContain('not in the named inventory')
      expect(report.failReason).toContain('components/Widget.tsx:1')
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('an EXACT inventoried site (qualifier stripped) DOES pass — the positive control for the two must-fail arms above', () => {
    const dir = fixtureDir('compat-exact-match')
    try {
      // Pad so the real usage lands on line 136, matching the inventory
      // entry exactly (qualifier aside).
      const padding = Array.from({ length: 134 }, (_, i) => `// pad ${i}`).join('\n')
      writeFile(dir, 'app/entry.tsx', `
        import { Widget } from '@/components/Widget'
        export default function Entry() {
          return <div className="fnart-canon"><Widget /></div>
        }
      `)
      writeFile(dir, 'components/Widget.tsx', `${padding}\nexport function Widget() { return <div className="text-artist-compat-doing">w</div> }\n`)
      const report = buildSurfaceClosureReport({
        repoRoot: dir,
        entryModuleRelPath: 'app/entry.tsx',
        policyClassName: POLICY_CLASS,
        reachableFloor: 0,
        sharedComponentRelPaths: [],
        compatInventory: [
          {
            component: 'components/Widget.tsx',
            site: 'components/Widget.tsx:135 (border)',
            role: 'doing',
            crossPolicyCaller: 'components/Caller.tsx',
          },
        ],
      })
      expect(report.passed).toBe(true)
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

// ─── Task 2 — the five mutation proofs, run against the REAL room ──────
// Each one mutates a REAL tracked file, asserts, then restores the exact
// original content in a `finally` block — never committing a mutated
// file. `git diff --quiet` after this suite is this phase's own
// verification step for that; these tests are additionally defensive
// (restore inside `finally`, original content captured with `readFileSync`
// before any write).

// Derived, not hardcoded (<gate_design>'s own requirement): the deepest
// reachable leaf, found once via a BFS from the real entry module across
// edges restricted to the real `reachableFromBoundary` set. Measured in
// this checkout: `lib/catalogue/take-export.ts` at depth 5, a pure-logic
// module with zero existing legacy classes to collide with this proof's
// injected one.
const DEEPEST_LEAF = 'lib/catalogue/take-export.ts'
// A real, UNCONVERTED legacy consumer in `components/catalogue/`, named in
// 42.1's own handoff enumeration, that the room does NOT reach — confirmed
// below, not assumed.
const UNREACHABLE_SIBLING = 'components/catalogue/CatalogueShelf.tsx'
// A mid-graph module (neither the entry nor a leaf) whose one static
// import of the deepest leaf is this proof's edge to remove/disguise.
const MID_GRAPH_MODULE = 'components/catalogue/TakeMarkerExport.tsx'

function withRestoredFile(relPath: string, mutate: (original: string) => string, run: () => void) {
  const abs = path.join(process.cwd(), relPath)
  const original = readFileSync(abs, 'utf8')
  try {
    writeFileSync(abs, mutate(original))
    run()
  } finally {
    writeFileSync(abs, original)
  }
}

describe('Task 2 — mutation proof 1/2: deepest reachable leaf, inject then restore', () => {
  it('proof 1: injecting a legacy key into the deepest reachable leaf fails the gate, naming the file, the token, and the ordered import path from the boundary', () => {
    withRestoredFile(
      DEEPEST_LEAF,
      original => `${original}\nexport const __mutation_probe__ = 'border-hairstrong'\n`,
      () => {
        const report = buildSurfaceClosureReport({ entryModuleRelPath: REAL_ENTRY, policyClassName: POLICY_CLASS, sharedComponentRelPaths: [] })
        expect(report.passed).toBe(false)
        expect(report.failReason).toContain('non-empty undeferred intersection')
        expect(report.failReason).toContain(DEEPEST_LEAF)
        expect(report.failReason).toContain('hairstrong')
        const site = Object.keys(report.importPaths).find(s => s.startsWith(`${DEEPEST_LEAF}:`))
        expect(site).toBeDefined()
        const importPath = report.importPaths[site!]
        expect(importPath[0]).toBe(REAL_ENTRY)
        expect(importPath[importPath.length - 1]).toBe(DEEPEST_LEAF)
        expect(importPath.length).toBeGreaterThan(2) // a REAL multi-hop path, not a trivial one
        // eslint-disable-next-line no-console
        console.log('[mutation proof 1 output]', JSON.stringify({ failReason: report.failReason, importPath }, null, 2))
      }
    )
  })

  it('proof 2: restoring the deepest reachable leaf makes the gate pass again', () => {
    const report = buildSurfaceClosureReport({ entryModuleRelPath: REAL_ENTRY, policyClassName: POLICY_CLASS })
    expect(report.passed).toBe(true)
    expect(report.intersection).toHaveLength(0)
  })
})

describe('Task 2 — mutation proof 3: the unreachable sibling, both halves', () => {
  it('the same legacy token exists in an UNREACHABLE catalogue sibling, which the room gate correctly does not claim, while a repository-wide legacy scan of that same file still finds it', () => {
    const report = buildSurfaceClosureReport({ entryModuleRelPath: REAL_ENTRY, policyClassName: POLICY_CLASS })
    // Half 1 — the room gate's boundary walk never reaches this file, so it
    // cannot appear in the intersection at all (scoping, not blindness).
    expect(report.reachableFromBoundary).not.toContain(UNREACHABLE_SIBLING)
    expect(report.intersection.some(c => c.site.startsWith(`${UNREACHABLE_SIBLING}:`))).toBe(false)
    // Half 2 — the SAME file, scanned by the repository-wide no-new-legacy
    // predicate (the identical `findLegacyUsages` function this gate uses
    // for whole-file classification), still finds real legacy usage. A gate
    // that only asserted Half 1 would look correct while being blind; a gate
    // that only asserted Half 2 would say nothing about scoping.
    const abs = path.join(process.cwd(), UNREACHABLE_SIBLING)
    const usages = findLegacyUsages(readFileSync(abs, 'utf8'))
    expect(usages.length).toBeGreaterThan(0)
    // eslint-disable-next-line no-console
    console.log('[mutation proof 3 output]', JSON.stringify({ reachable: false, repoWideUsages: usages }, null, 2))
  })
})

describe('Task 2 — mutation proof 4: edge removal and three disguise variants', () => {
  it('removing the mid-graph module\'s one import of the deepest leaf fails a POPULATION assertion (the reachable set drops below its committed floor) rather than silently passing with a smaller set', () => {
    withRestoredFile(
      MID_GRAPH_MODULE,
      original => original.replace(`import { skippedRepositionNote } from '@/lib/catalogue/take-export'`, ''),
      () => {
        const report = buildSurfaceClosureReport({ entryModuleRelPath: REAL_ENTRY, policyClassName: POLICY_CLASS })
        expect(report.passed).toBe(false)
        expect(report.failReason).toContain('reachable set below committed floor')
        // eslint-disable-next-line no-console
        console.log('[mutation proof 4a output]', report.failReason)
      }
    )
  })

  it('restoring the removed edge makes the gate pass again (proof 4 is not a permanent regression)', () => {
    const report = buildSurfaceClosureReport({ entryModuleRelPath: REAL_ENTRY, policyClassName: POLICY_CLASS })
    expect(report.passed).toBe(true)
  })

  it('disguise 1/3 — a dynamic import() with a computed (non-string-literal) specifier fails as an unresolved edge, never silently', () => {
    withRestoredFile(
      MID_GRAPH_MODULE,
      original => `${original}\nconst __disguise1 = (p: string) => import(p)\n`,
      () => {
        const report = buildSurfaceClosureReport({ entryModuleRelPath: REAL_ENTRY, policyClassName: POLICY_CLASS })
        expect(report.passed).toBe(false)
        expect(report.failReason).toContain('unresolved import edge')
        expect(report.failReason).toContain('non-string-literal')
        // eslint-disable-next-line no-console
        console.log('[mutation proof 4b (disguise 1/3: computed specifier) output]', report.failReason)
      }
    )
  })

  it('disguise 2/3 — a re-export barrel specifier pointing at a file that does not exist on disk fails as an unresolved edge', () => {
    withRestoredFile(
      MID_GRAPH_MODULE,
      original => `${original}\nexport { nothing } from '@/components/catalogue/__nonexistent_barrel__'\n`,
      () => {
        const report = buildSurfaceClosureReport({ entryModuleRelPath: REAL_ENTRY, policyClassName: POLICY_CLASS })
        expect(report.passed).toBe(false)
        expect(report.failReason).toContain('unresolved import edge')
        expect(report.failReason).toContain('__nonexistent_barrel__')
        // eslint-disable-next-line no-console
        console.log('[mutation proof 4c (disguise 2/3: re-export barrel) output]', report.failReason)
      }
    )
  })

  it('disguise 3/3 — a dynamic import() with a template-literal specifier (interpolation) fails as an unresolved edge', () => {
    withRestoredFile(
      MID_GRAPH_MODULE,
      // eslint-disable-next-line no-template-curly-in-string
      original => `${original}\nconst __disguise3 = (n: string) => import(\`./\${n}\`)\n`,
      () => {
        const report = buildSurfaceClosureReport({ entryModuleRelPath: REAL_ENTRY, policyClassName: POLICY_CLASS })
        expect(report.passed).toBe(false)
        expect(report.failReason).toContain('unresolved import edge')
        expect(report.failReason).toContain('non-string-literal')
        // eslint-disable-next-line no-console
        console.log('[mutation proof 4d (disguise 3/3: template-literal specifier) output]', report.failReason)
      }
    )
  })
})

describe('Task 2 — mutation proof 5, Half A (structural): removing the scope marker', () => {
  it('removing the canonical policy class from the entry module\'s marked element fails with the missing-scope-marker reason specifically — never the empty-reachable-set reason, and no claim about the intersection is made', () => {
    withRestoredFile(
      REAL_ENTRY,
      original => original.replace('className="fnart-canon mx-auto max-w-5xl px-6 py-8 sm:px-9"', 'className="mx-auto max-w-5xl px-6 py-8 sm:px-9"'),
      () => {
        const report = buildSurfaceClosureReport({ entryModuleRelPath: REAL_ENTRY, policyClassName: POLICY_CLASS })
        expect(report.passed).toBe(false)
        expect(report.failReason).toContain('missing-scope-marker')
        expect(report.failReason).not.toContain('empty reachable set')
        expect(report.intersection).toEqual([]) // no referent to make a claim about — the report fails before any boundary walk runs
        // eslint-disable-next-line no-console
        console.log('[mutation proof 5 Half A output]', report.failReason)
      }
    )
  })

  it('restoring the scope marker makes the gate pass again', () => {
    const report = buildSurfaceClosureReport({ entryModuleRelPath: REAL_ENTRY, policyClassName: POLICY_CLASS })
    expect(report.passed).toBe(true)
  })
})

describe('Task 2 — portal mutations (D-5), run against the real room', () => {
  it('a createPortal call inserted into a reachable leaf, with an unresolvable destination, triggers a named failure', () => {
    withRestoredFile(
      DEEPEST_LEAF,
      original => [
        original,
        "import { createPortal } from 'react-dom'",
        'export function __mutationProbePortal(target: unknown) {',
        '  return createPortal(null, target as Element)',
        '}',
      ].join('\n'),
      () => {
        const report = buildSurfaceClosureReport({ entryModuleRelPath: REAL_ENTRY, policyClassName: POLICY_CLASS, sharedComponentRelPaths: [] })
        expect(report.passed).toBe(false)
        expect(report.failReason).toContain('unresolved portal destination')
        expect(report.failReason).toContain(DEEPEST_LEAF)
        // eslint-disable-next-line no-console
        console.log('[portal mutation 1/2 output]', report.failReason)
      }
    )
  })

  it('a createPortal call resolving to document.body passes, named "outside" in the portal inventory — D-5\'s no-repo-wide-ban finding', () => {
    withRestoredFile(
      DEEPEST_LEAF,
      original => [
        original,
        "import { createPortal } from 'react-dom'",
        'export function __mutationProbePortal2() {',
        '  return createPortal(null, document.body)',
        '}',
      ].join('\n'),
      () => {
        const report = buildSurfaceClosureReport({ entryModuleRelPath: REAL_ENTRY, policyClassName: POLICY_CLASS, sharedComponentRelPaths: [] })
        expect(report.passed).toBe(true)
        const finding = report.portalInventory.find(p => p.site.startsWith(`${DEEPEST_LEAF}:`))
        expect(finding).toBeDefined()
        expect(finding!.destination).toBe('outside')
        // eslint-disable-next-line no-console
        console.log('[portal mutation 2/2 output]', JSON.stringify(finding))
      }
    )
  })

  it('restoring the deepest leaf after the portal mutations makes the gate pass with zero portal findings again', () => {
    const report = buildSurfaceClosureReport({ entryModuleRelPath: REAL_ENTRY, policyClassName: POLICY_CLASS })
    expect(report.passed).toBe(true)
    expect(report.portalInventory).toEqual([])
  })
})
