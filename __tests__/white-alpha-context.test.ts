// ─── 42.4b pre-planning measurement, proved ─────────────────────────────
//
// WHAT THESE ARMS DEFEND. 42.4b changed the PREDICATE'S REPORTING, not its
// verdicts: `canonical-transitional` was already in
// `CLASSIFIED_CLASSIFICATIONS`, so V2 conjunct 2 always passed on the d9
// aliases and no committed figure was ever wrong. What the predicate had no
// way to state was the WORK partition — and a planner consequently read four
// classification counts, added them, and sized the backfill at 2,117 when
// the semantic population is 770. The arms below pin that partition, the
// contextual classification built on top of it, and the two classifier bugs
// that the first pass shipped green.
//
// NO jsdom. `lib/tailwind-guard/white-alpha-context.ts` imports
// `typescript`, `node:path`, `./route-surface-ast` and `./canonical-paint`
// only. One static import of `./computed-style` anywhere in that chain
// breaks EVERY suite in this repository under Jest's CJS loader, so the
// import graph is asserted below rather than trusted.

import { readFileSync } from 'node:fs'
import path from 'node:path'
import {
  buildCanonicalPaintReport,
  CANONICAL_BY_RESOLUTION_CLASSIFICATIONS,
  CLASSIFIED_CLASSIFICATIONS,
  SEMANTIC_BACKFILL_CLASSIFICATIONS,
  UNCLASSIFIED_CLASSIFICATIONS,
  type PaintClassification,
} from '../lib/tailwind-guard/canonical-paint'
import {
  alphaLabel,
  deriveConfigWashTokens,
  foregroundRole,
  resolveFromChain,
  stateOf,
  WASH_ALPHA_CEILING,
} from '../lib/tailwind-guard/white-alpha-context'

const REPO_ROOT = path.join(__dirname, '..')
const CENSUS = JSON.parse(
  readFileSync(path.join(REPO_ROOT, '.planning/baselines/white-alpha-context-census.json'), 'utf8')
) as {
  shellRoot: { module: string; classes: string }
  configWashTokens: string[]
  union: { modules42_2: number; modules42_3: number; shared: string[]; unionSize: number; modules: string[] }
  partition: { total: number; alias: number; semantic: number; unclassified: number; keyword: number; canonicalRole: number }
  whiteCount: number
  nonWhiteSemanticCount: number
  whiteRows: {
    file: string
    line: number
    token: string
    owner: string
    foregroundRole: string
    opacity: string
    state: string
    surface: string
    surfaceWhy: string
    proposedRole: string
  }[]
  alphaLevelEvidence: { foregroundRole: string; opacity: string; usages: number; files: number; writers: string[] }[]
}

// ════════════════════════════════════════════════════════════════════════
describe('the work partition: alias normalisation is never semantic work', () => {
  test('canonical-transitional is CLASSIFIED for the gate and ALIAS work for planning, and is in neither semantic list', () => {
    // The amendment, stated as the two memberships that disagree. The gate
    // passes on a d9 key because the COLOUR is canonical; the planner still
    // owes a rename because the NAME is not. Collapsing those into one list
    // is what produced the 2,117 estimate.
    expect(CLASSIFIED_CLASSIFICATIONS).toContain('canonical-transitional')
    expect(UNCLASSIFIED_CLASSIFICATIONS).not.toContain('canonical-transitional')
    expect(CANONICAL_BY_RESOLUTION_CLASSIFICATIONS).toEqual(['canonical-transitional'])
    expect(SEMANTIC_BACKFILL_CLASSIFICATIONS).not.toContain('canonical-transitional')
  })

  test('keyword is CLASSIFIED for the gate and IS inside the ruling semantic scope — the two figures differ by exactly that count', () => {
    // Not a contradiction, and the single most mis-readable thing in the
    // amendment: `bg-transparent` satisfies conjunct 2 (it paints nothing)
    // and the 2026-12-30 ruling still counts it in the 769/770. A reader who
    // equates the gate population with the semantic scope is short by the
    // keyword count, so both are published and this arm pins the identity
    // between them.
    expect(CLASSIFIED_CLASSIFICATIONS).toContain('keyword')
    expect(SEMANTIC_BACKFILL_CLASSIFICATIONS).toContain('keyword')
    expect(CENSUS.partition.semantic).toBe(CENSUS.partition.unclassified + CENSUS.partition.keyword)
    // Non-vacuity: the keyword count is not zero, so the identity above is
    // being tested rather than satisfied trivially.
    expect(CENSUS.partition.keyword).toBeGreaterThan(0)
  })

  test('the two work partitions plus the canonical and legacy classes cover every classification exactly once', () => {
    const ALL: PaintClassification[] = [
      'legacy-v1',
      'canonical-role',
      'canonical-transitional',
      'canonical-variable',
      'config-gradient',
      'raw-family',
      'arbitrary-colour',
      'unknown-variable',
      'keyword',
    ]
    const covered = [
      'legacy-v1' as const,
      'canonical-role' as const,
      'canonical-variable' as const,
      ...CANONICAL_BY_RESOLUTION_CLASSIFICATIONS,
      ...SEMANTIC_BACKFILL_CLASSIFICATIONS,
    ]
    expect([...covered].sort()).toEqual([...ALL].sort())
    // No classification in two partitions at once.
    expect(covered.length).toBe(new Set(covered).size)
  })

  test('the 42.4b union is 141 modules and its work partition is 1,359 alias + 770 semantic', () => {
    // The figures the backfill is sized by. Published old-and-new: the
    // discuss prompt reported 2,117 as "the work" by summing the alias
    // count into the semantic one; the ruling corrected it to 769; the live
    // scan says 770 because the committed artifact deduplicates coordinates
    // and one line carries the same token twice (see below).
    expect(CENSUS.union.unionSize).toBe(141)
    expect(CENSUS.union.modules42_2).toBe(100)
    expect(CENSUS.union.modules42_3).toBe(52)
    expect(CENSUS.union.shared).toHaveLength(11)
    expect(CENSUS.partition.alias).toBe(1359)
    expect(CENSUS.partition.semantic).toBe(770)
    expect(CENSUS.whiteCount).toBe(485)
    expect(CENSUS.nonWhiteSemanticCount).toBe(285)
    expect(CENSUS.whiteCount + CENSUS.nonWhiteSemanticCount).toBe(CENSUS.partition.semantic)
  })

  test('the union is NOT the sum of the two surfaces, and the gap is the shared modules counted twice', () => {
    // The arithmetic the named union population exists to prevent: 42.2's
    // 1,635 plus 42.3's 716 is 2,351, and the union is 2,287 distinct
    // coordinates / 2,299 occurrences. Asserted as a strict inequality so a
    // future closure change cannot make it silently true.
    const r22 = buildCanonicalPaintReport({
      surface: 't22',
      modules: CENSUS.union.modules.filter(m => !CENSUS.union.shared.includes(m)),
      repoRoot: REPO_ROOT,
    })
    expect(r22.findings.length).toBeLessThan(CENSUS.partition.total)
    const shared = buildCanonicalPaintReport({ surface: 'tshared', modules: CENSUS.union.shared, repoRoot: REPO_ROOT })
    // The eleven shared modules carry paint, so the overlap is real work and
    // not a bookkeeping entry: three of them paint and eight do not.
    const painting = CENSUS.union.shared.filter(m => {
      const one = buildCanonicalPaintReport({ surface: 'one', modules: [m], repoRoot: REPO_ROOT })
      return one.findings.length > 0
    })
    expect(painting).toEqual([
      'components/collaborators/CollaboratorForm.tsx',
      'components/collaborators/CollaboratorIdentityLabel.tsx',
      'components/collaborators/CollaboratorPicker.tsx',
    ])
    expect(shared.findings.length).toBeGreaterThan(0)
  }, 300_000)
})

// ════════════════════════════════════════════════════════════════════════
describe('the d9 aliases live in ONE surface, which is why the amendment moves one figure', () => {
  test('every canonical-transitional finding in the union is inside the 42.2 half, and none is in the 42.3-only half', () => {
    // The claim the amendment's blast radius rests on. If the aliases were
    // spread across the programme, excluding them would re-size every batch;
    // because they are confined to 42.2, it re-sizes exactly one.
    const only33 = CENSUS.union.modules.filter(m => !CENSUS.union.shared.includes(m))
    const report = buildCanonicalPaintReport({ surface: 'alias', modules: CENSUS.union.modules, repoRoot: REPO_ROOT })
    const aliasFiles = [...new Set(report.aliasFindings.map(f => f.file))]
    expect(report.aliasFindings.length).toBe(1359)
    expect(aliasFiles.length).toBe(33)
    // Non-vacuity, and the real content of the claim: every alias-carrying
    // file is a catalogue module, which is 42.2's domain, and not one is a
    // collaborator or split-sheet module, which is 42.3's.
    expect(aliasFiles.filter(f => !f.startsWith('components/catalogue/'))).toEqual([])
    expect(only33.length).toBeGreaterThan(0)
  }, 300_000)
})

// ════════════════════════════════════════════════════════════════════════
describe('the two classifier bugs that shipped green in the first pass', () => {
  test('BUG 1 — a config token with a fixed alpha in its own VALUE is a WASH, however opaque its NAME looks', () => {
    // `bg-theme-warning-bg` and `bg-hair` carry no `/NN` modifier and are an
    // 11% and an 8% wash. Reading opacity off the token TEXT classified two
    // sites in this census as sitting on an opaque fill they do not sit on.
    const washes = deriveConfigWashTokens({
      'theme-warning-bg': 'rgb(var(--warning-rgb) / 0.11)',
      hair: 'rgba(255,255,255,.08)',
      d9hair: 'rgb(var(--ink-rgb) / 0.11)',
      'theme-panel': 'rgb(var(--panel-rgb) / <alpha-value>)',
      'theme-success-line': 'rgb(var(--success-rgb) / 0.3)',
      card: '#121214',
    })
    expect([...washes].sort()).toEqual(['d9hair', 'hair', 'theme-warning-bg'])
    // MUST-FAIL CONTROL: `theme-success-line` is 0.3, ABOVE the ceiling, so
    // a detector that simply matched "has a decimal alpha" would include it.
    expect(washes.has('theme-success-line')).toBe(false)
    expect(WASH_ALPHA_CEILING).toBe(0.25)
    // And the live config really does contain the class, so the arm is not
    // a unit test over a fixture nobody ships.
    expect(CENSUS.configWashTokens).toContain('theme-warning-bg')
    expect(CENSUS.configWashTokens).toContain('hair')
  })

  test('BUG 2 — the artist shell root is found structurally, and it declares BOTH bg-ink and text-white', () => {
    // The layout assigns its tree to `const body` and then wraps it, so the
    // element with no JSX parent is the WRAPPER and carries no className.
    // Taking that as the root resolved every site to "unresolved" while
    // printing a clean report.
    expect(CENSUS.shellRoot.module).toBe('app/(artist)/layout.tsx')
    expect(CENSUS.shellRoot.classes).toContain('bg-ink')
    // The fact that reframes the whole full-opacity question: pure white is
    // the INHERITED default text colour of the entire artist shell, so most
    // `text-white` descendants restate a value they already have.
    expect(CENSUS.shellRoot.classes).toContain('text-white')
    expect(CENSUS.shellRoot.classes).toContain('min-h-screen')
  })

  test('the surface resolver walks PAST washes and stops at the first opaque fill', () => {
    const washes = new Set(['theme-warning-bg', 'hair'])
    // A wash chain settles nothing — the caller must keep looking outward.
    expect(resolveFromChain(['bg-white/[0.03]', 'bg-white/5'], washes)).toBeNull()
    expect(resolveFromChain(['bg-theme-warning-bg'], washes)).toBeNull()
    expect(resolveFromChain([], washes)).toBeNull()
    expect(resolveFromChain(['bg-transparent'], washes)).toBeNull()
    // MUST-SUCCEED PROBES, one per verdict, so a resolver that answered
    // `null` for everything would fail here instead of looking careful.
    expect(resolveFromChain(['bg-white/5', 'bg-grad'], washes)?.verdict).toBe('brand-surface')
    expect(resolveFromChain(['bg-theme-panel'], washes)?.verdict).toBe('normal-surface')
    expect(resolveFromChain(['bg-ink'], washes)?.verdict).toBe('normal-surface')
    expect(resolveFromChain(['bg-white'], washes)?.verdict).toBe('inverse-surface')
    expect(resolveFromChain(['bg-theme-ink'], washes)?.verdict).toBe('inverse-surface')
    // And the nearest opaque fill wins over a further one.
    expect(resolveFromChain(['bg-grad', 'bg-theme-panel'], washes)?.verdict).toBe('brand-surface')
    expect(resolveFromChain(['bg-theme-panel', 'bg-grad'], washes)?.verdict).toBe('normal-surface')
    // THE ARM THAT PINS THE CEILING ITSELF, added because mutating
    // WASH_ALPHA_CEILING from 0.25 to 0.95 left every assertion above green:
    // a 40% panel is an OPAQUE-ENOUGH fill and must win, and it only wins
    // while the ceiling sits below 0.4. Raising the ceiling flips this row
    // to brand-surface and fails here.
    expect(resolveFromChain(['bg-theme-panel/40', 'bg-grad'], washes)?.verdict).toBe('normal-surface')
    // The paired lower probe: at 20% the same utility IS a wash, so the
    // brand fill behind it governs. The two rows straddle the ceiling, which
    // is what makes the constant load-bearing rather than decorative.
    expect(resolveFromChain(['bg-theme-panel/20', 'bg-grad'], washes)?.verdict).toBe('brand-surface')
  })
})

// ════════════════════════════════════════════════════════════════════════
describe('full-opacity and hover white, classified by CONTEXT rather than by file', () => {
  const full = () => CENSUS.whiteRows.filter(r => r.opacity === 'FULL' && r.foregroundRole === 'text')

  test('the population is 73 text-white + 51 hover:text-white = 124, NOT the 123 a grid row was misread as', () => {
    // A premise correction worth pinning. `text-white` is 73 occurrences;
    // the 123 figure was the TEXT/FULL grid cell, which is `text-white` AND
    // `hover:text-white` together, deduplicated. Conflating the cell with
    // the token inflated the base-state population by 50.
    const rows = full()
    expect(rows.filter(r => r.state === 'base')).toHaveLength(73)
    expect(rows.filter(r => r.state === 'hover')).toHaveLength(51)
    expect(rows).toHaveLength(124)
  })

  test('hover:text-white is kept as its own stateful population and is never folded into the base decision', () => {
    // The ruling is explicit that the hover state is a separate finding. The
    // partition below is the mechanism: every row carries a `state`, and the
    // two states are counted apart wherever a figure is published.
    const states = new Set(full().map(r => r.state))
    expect([...states].sort()).toEqual(['base', 'hover'])
    // And the two states do NOT agree, which is why assuming they did would
    // have been wrong: every brand-surface site is base-state, so not one
    // hover site inherits a brand-surface exception.
    expect(full().filter(r => r.surface === 'brand-surface' && r.state === 'hover')).toHaveLength(0)
    expect(full().filter(r => r.surface === 'brand-surface' && r.state === 'base')).toHaveLength(9)
  })

  test('115 sit on a normal surface, 9 on a brand surface, 0 on a light surface, and 0 are unresolved', () => {
    const by = (s: string) => full().filter(r => r.surface === s).length
    expect(by('normal-surface')).toBe(115)
    expect(by('brand-surface')).toBe(9)
    expect(by('inverse-surface')).toBe(0)
    expect(by('unresolved')).toBe(0)
    expect(by('normal-surface') + by('brand-surface')).toBe(124)
  })

  test('the zero unresolved count is EARNED: every verdict names the surface and the module it was read from', () => {
    // A zero here would be worthless as an assertion about diligence, so the
    // arm checks the evidence instead of the count. Each row's `surfaceWhy`
    // must terminate in a named background utility, and every chain that
    // leaves the module must name the module it continued into.
    for (const r of full()) {
      expect(`${r.file}:${r.line} -> ${r.surfaceWhy}`).toMatch(/bg-[a-z0-9-]+ is (a|an) /)
      if (!r.surfaceWhy.startsWith('in-file ancestry:')) {
        expect(`${r.file}:${r.line} -> ${r.surfaceWhy}`).toMatch(/caller-resolved:/)
      }
    }
    // Non-vacuity: both resolution routes are actually exercised.
    expect(full().filter(r => r.surfaceWhy.startsWith('in-file ancestry:')).length).toBeGreaterThan(0)
    expect(full().filter(r => r.surfaceWhy.includes('caller-resolved:')).length).toBeGreaterThan(0)
  })

  test('the nine brand-surface sites are named, so the allowlist is a list and not a judgement', () => {
    expect(
      full()
        .filter(r => r.surface === 'brand-surface')
        .map(r => `${r.file}:${r.line}`)
    ).toEqual([
      'components/collaborators/CollaboratorCard.tsx:421',
      'components/collaborators/CollaboratorCard.tsx:422',
      'components/collaborators/CollaboratorForm.tsx:418',
      'components/collaborators/CollaboratorInvitePrompt.tsx:81',
      'components/collaborators/CollaboratorRoster.tsx:257',
      'components/collaborators/CollaboratorRoster.tsx:364',
      'components/collaborators/QuickInviteModal.tsx:187',
      'components/collaborators/QuickInviteModal.tsx:260',
      'components/split-sheets/StagedFlagPanel.tsx:88',
    ])
  })

  test('every proposed role is labelled a PROPOSAL, because naming the alpha roles is the owner decision', () => {
    // 42.4b decides nothing. If a later reader can quote a `proposedRole` as
    // settled, this measurement will have caused the harm it exists to
    // prevent.
    for (const r of CENSUS.whiteRows) expect(r.proposedRole.startsWith('PROPOSED ')).toBe(true)
  })
})

// ════════════════════════════════════════════════════════════════════════
describe('alpha-level evidence: the counts an intentional-versus-drift call needs', () => {
  test('every level reports the number of distinct modules that WRITE it, not only the usage count', () => {
    // "Four real steps and nineteen strays" is only checkable if a level's
    // spread is measured. A level with 50 usages in 9 modules is a shared
    // step; one usage in one module is evidence of a stray and not proof of
    // one, so the artifact publishes the writers rather than a verdict.
    for (const e of CENSUS.alphaLevelEvidence) {
      expect(e.writers.length).toBe(e.files)
      expect(e.usages).toBeGreaterThanOrEqual(e.files)
    }
  })

  test('the single-usage tails are exactly the four the discuss prompt flagged', () => {
    const singles = CENSUS.alphaLevelEvidence
      .filter(e => e.usages === 1)
      .map(e => `${e.foregroundRole}/${e.opacity}`)
      .sort()
    expect(singles).toEqual(['border/40', 'text/15', 'text/35', 'text/95'])
    // Each is one site in one module — the evidence, stated, not the verdict.
    for (const e of CENSUS.alphaLevelEvidence.filter(x => x.usages === 1)) expect(e.files).toBe(1)
  })

  test('the four roles partition all 485 white findings, and the role split is NOT the prefix split', () => {
    const total = CENSUS.alphaLevelEvidence.reduce((s, e) => s + e.usages, 0)
    expect(total).toBe(485)
    expect([...new Set(CENSUS.alphaLevelEvidence.map(e => e.foregroundRole))].sort()).toEqual([
      'border',
      'placeholder',
      'text',
      'wash',
    ])
    // The reason the role view differs from a prefix view by 14: the SAME
    // intent is spelled two ways. `placeholder-white/30` is the prefix form
    // and `placeholder:text-white/30` is the variant form, and a prefix-keyed
    // grid files the second under TEXT.
    const ph = CENSUS.alphaLevelEvidence.filter(e => e.foregroundRole === 'placeholder')
    expect(ph.reduce((s, e) => s + e.usages, 0)).toBe(18)
    expect(foregroundRole('text', 'placeholder:text-white/30')).toBe('placeholder')
    expect(foregroundRole('placeholder', 'placeholder-white/30')).toBe('placeholder')
  })

  test('token arithmetic reads the written form, not a normalised number', () => {
    expect(alphaLabel('text-white')).toBe('FULL')
    expect(alphaLabel('bg-white/[0.03]')).toBe('0.03')
    expect(alphaLabel('hover:text-white/40')).toBe('40')
    expect(stateOf('text-white')).toBe('base')
    expect(stateOf('hover:text-white/80')).toBe('hover')
    expect(stateOf('focus:border-white/30')).toBe('focus')
    expect(foregroundRole('border-t', 'border-t-white/10')).toBe('border')
    expect(foregroundRole('bg', 'bg-white/5')).toBe('wash')
  })
})

// ════════════════════════════════════════════════════════════════════════
describe('the measurement modules stay loadable under the CJS loader', () => {
  test('neither new module reaches lib/tailwind-guard/computed-style, directly or transitively', () => {
    // Stated as a reachability walk rather than a one-file grep, because the
    // hazard is TRANSITIVE: one static import anywhere in the chain breaks
    // every suite, and the chain is four modules deep.
    const seen = new Set<string>()
    const reach = (rel: string): void => {
      if (seen.has(rel)) return
      seen.add(rel)
      const abs = path.join(REPO_ROOT, rel)
      let text: string
      try {
        text = readFileSync(abs, 'utf8')
      } catch {
        return
      }
      for (const m of text.matchAll(/^\s*import[^'"]*['"](\.[^'"]+)['"]/gm)) {
        const target = path.posix.normalize(path.posix.join(path.posix.dirname(rel), m[1]))
        for (const ext of ['.ts', '.tsx']) {
          try {
            readFileSync(path.join(REPO_ROOT, target + ext), 'utf8')
            reach(target + ext)
            break
          } catch {
            /* not this extension */
          }
        }
      }
    }
    reach('lib/tailwind-guard/white-alpha-context.ts')
    expect([...seen].filter(f => /computed-style|d9-colour-resolve/.test(f))).toEqual([])
    // Non-vacuity: the walk really did traverse, rather than find nothing.
    expect(seen.size).toBeGreaterThan(2)
    expect([...seen]).toContain('lib/tailwind-guard/canonical-paint.ts')
  })

  test('surface-closure.ts still contains zero occurrences of Topbar', () => {
    // Carried alongside the new work because the measurement touches the
    // same guard family, and this invariant is cheap to break by accident.
    const text = readFileSync(path.join(REPO_ROOT, 'lib/tailwind-guard/surface-closure.ts'), 'utf8')
    expect(text.includes('Topbar')).toBe(false)
  })
})
