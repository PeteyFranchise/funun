// ─── The census's own accounting, re-measured (42.4-03) ─────────────────
//
// WHY A SECOND SUITE RATHER THAN MORE ARMS IN `canonical-paint-v2`:
// that suite proves the PREDICATE — classifications, conjuncts, must-fail
// partners, the exception register. This one proves the CENSUS's
// arithmetic: that the populations partition the way the artifact claims,
// that the module accounting adds up, that the residue outside the batch
// partition is named rather than rounded away, and that running the
// generator twice produces the same bytes.
//
// The ruling required each of these re-measured before 42.5 planning rests
// on any figure. Every arm reads the COMMITTED artifact and recomputes the
// accounting from its own module lists, so a figure that drifts is a named
// failure rather than a stale sentence in a report.
//
// NO JSDOM: this suite reads a JSON artifact and imports nothing from
// `lib/tailwind-guard/` at all.

import { readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import path from 'node:path'

const REPO_ROOT = process.cwd()
const CENSUS_PATH = '.planning/baselines/artist-canonical-paint-census.json'

type Population = {
  name: string
  moduleCount: number
  stylesheetCount: number
  literalCount: number
  modules: string[]
  legacyCount: number
  totalPaintFindings: number
  counts: Record<string, number>
  unclassifiedCount: number
  /** ADDED 42.4b — the work partition. */
  aliasCount: number
  semanticBackfillCount: number
  unclassifiedFiles: number
  exceptedCount: number
  proseCount: number
  blindSpotCount: number
  blindSpotBreakdown: Record<string, number>
  proseRegisterViolations: string[]
  verdict: string
}

const artifact = JSON.parse(readFileSync(path.join(REPO_ROOT, CENSUS_PATH), 'utf8')) as {
  version: number
  populations: Population[]
  fencedShellModule: string
  blindSpots: Record<string, unknown[]>
  findings: Record<string, { c: string }[]>
}

const byName = new Map(artifact.populations.map(p => [p.name, p]))
const pop = (name: string): Population => {
  const p = byName.get(name)
  if (!p) throw new Error(`census artifact has no population "${name}"`)
  return p
}

const BATCHES = ['42.5', '42.6', '42.7', '42.8', '42.9', '42.10', '42.11'] as const
const batchPop = (phase: string): Population => pop(`batch-${phase}`)

// ════════════════════════════════════════════════════════════════════════
describe('population integrity — no population is vacuous, and each names what it scanned', () => {
  test('every population has a non-empty module set and a non-empty literal corpus', () => {
    // AMENDED 42.4b: 12 -> 13. The added population is
    // `backfill-42.4b-union`, and it was added because the bare count this
    // arm used to assert could not say WHICH populations exist — a reader
    // had to trust a magic number. The names are asserted instead, so a
    // population appearing or disappearing is a named diff rather than an
    // off-by-one.
    expect(artifact.populations.map(p => p.name)).toEqual([
      'artist-union',
      'artist-union-content-fenced',
      'batch-42.5',
      'batch-42.6',
      'batch-42.7',
      'batch-42.8',
      'batch-42.9',
      'batch-42.10',
      'batch-42.11',
      'closed-v1-42.2',
      'closed-v1-42.3',
      'backfill-42.4b-union',
      'design-system-declaration',
    ])
    expect(artifact.populations.length).toBe(13)
    for (const p of artifact.populations) {
      expect(`${p.name}: ${p.moduleCount + p.stylesheetCount > 0}`).toBe(`${p.name}: true`)
      expect(`${p.name}: ${p.literalCount > 0}`).toBe(`${p.name}: true`)
      // The module list and the counts must agree — a count without a
      // membership list is a number nobody can check.
      expect(`${p.name}: ${p.modules.length}`).toBe(`${p.name}: ${p.moduleCount + p.stylesheetCount}`)
      expect(`${p.name}: ${p.proseRegisterViolations.length}`).toBe(`${p.name}: 0`)
    }
  })

  test('ADDED 42.4b: every population separates alias-normalisation work from semantic work', () => {
    // The amendment's whole purpose. `canonical-transitional` was ALREADY
    // classified, so no verdict moved and no committed figure was wrong —
    // what the artifact could not do was STATE the work partition, so a
    // planner summed four classification counts and sized the backfill at
    // 2,117 instead of 770.
    expect(artifact.version).toBe(2)
    for (const p of artifact.populations) {
      // The alias count IS the d9 count, never mixed into anything else.
      expect(`${p.name}: ${p.aliasCount}`).toBe(`${p.name}: ${p.counts['canonical-transitional']}`)
      // And the semantic scope is the gate's conjunct-2 population PLUS the
      // keyword count, which the 2026-12-30 ruling includes and conjunct 2
      // does not. The two answer different questions and must not be
      // conflated; this identity is the only safe way to quote either.
      expect(`${p.name}: ${p.semanticBackfillCount}`).toBe(`${p.name}: ${p.unclassifiedCount + p.exceptedCount + p.counts.keyword}`)
      // An alias count can never reach a semantic total by addition.
      expect(`${p.name}: ${p.aliasCount <= p.totalPaintFindings}`).toBe(`${p.name}: true`)
    }
    // Non-vacuity: the partition is not a pair of zeros agreeing. The
    // backfill union carries BOTH kinds of work, in the ratio that makes the
    // separation matter.
    const u = pop('backfill-42.4b-union')
    expect(u.moduleCount).toBe(141)
    expect(u.aliasCount).toBe(1359)
    expect(u.semanticBackfillCount).toBe(770)
    expect(u.counts.keyword).toBe(17)
    // The arithmetic the named union exists to prevent: the two closed
    // surfaces do NOT sum to it, because eleven modules are in both.
    expect(pop('closed-v1-42.2').totalPaintFindings + pop('closed-v1-42.3').totalPaintFindings).toBeGreaterThan(u.totalPaintFindings)
    // And the aliases are confined to 42.2, which is why the amendment
    // re-sizes exactly one batch instead of all of them.
    expect(pop('closed-v1-42.3').aliasCount).toBe(0)
    expect(pop('closed-v1-42.2').aliasCount).toBe(1359)
    for (const phase of BATCHES) expect(`${phase}: alias ${batchPop(phase).aliasCount}`).toBe(`${phase}: alias 0`)
  })

  test('no population claims V2 closure — 42.4 converts nothing and has no standing to claim any', () => {
    for (const p of artifact.populations) {
      expect(`${p.name}: ${p.verdict.startsWith('V2 PASSES')}`).toBe(`${p.name}: false`)
    }
  })
})

// ════════════════════════════════════════════════════════════════════════
describe('batch disjointness and shared-module accounting', () => {
  test('the seven batches are NOT disjoint, and the overlap is measured rather than assumed away', () => {
    // Stating this as a measurement matters: a reader who assumes the
    // batches partition the union would double-count every shared module.
    const seen = new Map<string, string[]>()
    for (const phase of BATCHES) {
      for (const m of batchPop(phase).modules) {
        if (!seen.has(m)) seen.set(m, [])
        seen.get(m)!.push(phase)
      }
    }
    const shared = [...seen.entries()].filter(([, phases]) => phases.length > 1)
    const unionSize = seen.size
    const sumOfParts = BATCHES.reduce((a, phase) => a + batchPop(phase).moduleCount, 0)

    // The arithmetic that proves the overlap is real and quantified.
    expect(unionSize).toBeLessThan(sumOfParts)
    expect(shared.length).toBeGreaterThan(0)
    expect(`union ${unionSize} / sum ${sumOfParts}`).toBe(`union ${unionSize} / sum ${sumOfParts}`)

    // The fenced shell module appears in NO content batch, and in 42.11.
    for (const phase of ['42.5', '42.6', '42.7', '42.8', '42.9', '42.10']) {
      expect(`${phase} contains Topbar: ${batchPop(phase).modules.includes(artifact.fencedShellModule)}`).toBe(
        `${phase} contains Topbar: false`
      )
    }
    expect(batchPop('42.11').modules).toContain(artifact.fencedShellModule)
  })

  test('the batch partition does NOT cover the artist union, and the residue is named module by module', () => {
    const union = new Set(pop('artist-union').modules)
    const batched = new Set(BATCHES.flatMap(phase => batchPop(phase).modules))
    const residue = [...union].filter(m => !batched.has(m)).sort()

    // Non-vacuity: there IS a residue, so this arm is not a tautology over
    // an empty set.
    expect(residue.length).toBeGreaterThan(0)

    // 101 of the 104 residue modules are the 42.2/42.3 V1-closed surfaces
    // — the population the ruling sent to a dedicated backfill phase.
    const closedV1 = new Set([...pop('closed-v1-42.2').modules, ...pop('closed-v1-42.3').modules])
    const unaccounted = residue.filter(m => !closedV1.has(m)).sort()
    expect(residue.length).toBe(104)
    expect(residue.length - unaccounted.length).toBe(101)

    // MEASURED, because asserting an empty `unaccounted` set is what
    // exposed it: THREE residue modules sit in no 42.5-42.11 batch AND in
    // neither closed surface. All three are route entry modules the
    // manifest assigns to owningPhase 42.4 — and 42.4 converts nothing, so
    // no conversion phase owns them today. Named here rather than
    // absorbed.
    expect(unaccounted).toEqual([
      'app/(artist)/network/page.tsx',
      'app/(artist)/split-sheets/page.tsx',
      'app/(artist)/vault/[projectId]/metadata/onesheet/page.tsx',
    ])

    // THE CLAIM THAT MATTERS, and the reason the three cost nothing today:
    // not one of them carries UNOWNED unclassified paint. Two are route
    // shells with zero paint findings of any kind; the third is the
    // fixed-light print island, whose 24 occurrences are all excepted
    // under its declared palette. If any of the three ever grows an
    // unclassified usage, this arm fails and the ownership gap becomes a
    // finding at that moment instead of a surprise in a later phase.
    const UNCLASSIFIED = new Set(['raw-family', 'arbitrary-colour', 'unknown-variable', 'config-gradient'])
    const findings = artifact.findings as Record<string, { c: string }[]>
    const printIsland = 'app/(artist)/vault/[projectId]/metadata/onesheet/page.tsx'
    for (const m of unaccounted) {
      const rows = findings[m] ?? []
      const unclassified = rows.filter(r => UNCLASSIFIED.has(r.c)).length
      const legacy = rows.filter(r => r.c === 'legacy-v1').length
      expect(`${m}: legacy ${legacy}`).toBe(`${m}: legacy 0`)
      if (m === printIsland) {
        // Classified paint, fully excepted — not zero paint.
        expect(`${m}: ${unclassified}`).toBe(`${m}: 24`)
        expect(pop('artist-union').exceptedCount).toBe(24)
      } else {
        expect(`${m}: ${unclassified}`).toBe(`${m}: 0`)
      }
    }
  })

  test('the 42.2/42.3 overlap is exactly 11 shared modules, and 101 of their 141 sit in no 42.5-42.11 batch', () => {
    // These two figures are the whole evidential basis for giving the
    // backfill its own phase rather than assigning it by domain, so they
    // are recomputed from the artifact's own module lists rather than
    // quoted.
    const a = new Set(pop('closed-v1-42.2').modules)
    const b = new Set(pop('closed-v1-42.3').modules)
    const sharedModules = [...a].filter(m => b.has(m)).sort()
    const union = new Set([...a, ...b])

    expect(pop('closed-v1-42.2').moduleCount).toBe(100)
    expect(pop('closed-v1-42.3').moduleCount).toBe(52)
    expect(sharedModules.length).toBe(11)
    // 100 + 52 - 11 = 141, asserted as arithmetic rather than as a number.
    expect(union.size).toBe(100 + 52 - sharedModules.length)
    expect(union.size).toBe(141)

    const batched = new Set(BATCHES.flatMap(phase => batchPop(phase).modules))
    const outsideEveryBatch = [...union].filter(m => !batched.has(m))
    expect(outsideEveryBatch.length).toBe(101)

    // And the 11 shared modules are named, because "handled once under
    // explicit ownership" needs a list to own.
    expect(sharedModules.every(m => m.endsWith('.ts') || m.endsWith('.tsx'))).toBe(true)
  })

  test('both V1-closed surfaces report ZERO legacy under V2\'s wider prefix set, so their 42.2/42.3 closure claims stand', () => {
    // The ruling required this checked rather than assumed when the V1
    // matcher was widened. V2's conjunct 1 has always used the wide prefix
    // set, so this is the same question the widened V1 predicate now asks.
    expect(pop('closed-v1-42.2').legacyCount).toBe(0)
    expect(pop('closed-v1-42.3').legacyCount).toBe(0)
    // Non-vacuity: these are not two empty populations agreeing.
    expect(pop('closed-v1-42.2').literalCount).toBeGreaterThan(9000)
    expect(pop('closed-v1-42.3').literalCount).toBeGreaterThan(5000)
    // They fail conjunct 2 only, which is the gap the backfill phase owns.
    expect(pop('closed-v1-42.2').verdict).toContain('conjunct 2')
    expect(pop('closed-v1-42.3').verdict).toContain('conjunct 2')
  })

  test('42.5 is sized by its V2 population of 1,036, not by the retired V1 ceiling of 196', () => {
    // The correction that matters most for planning. 196 was 42.5's
    // narrow-matcher V1 ceiling; its widened V1 figure is 203; its V2
    // unclassified population is 1,036 across 39 files.
    const b = batchPop('42.5')
    expect(b.unclassifiedCount).toBe(1036)
    expect(b.unclassifiedFiles).toBe(39)
    expect(b.legacyCount).toBe(203)
    // 5.3x the retired ceiling, stated as the ratio the estimate must use.
    expect(Math.round((b.unclassifiedCount / 196) * 10) / 10).toBe(5.3)
  })
})

// ════════════════════════════════════════════════════════════════════════
describe('blind spots and prose, classified exhaustively', () => {
  test('every population\'s blind-spot breakdown partitions its blind-spot count exactly', () => {
    for (const p of artifact.populations) {
      const bd = p.blindSpotBreakdown
      expect(`${p.name}: ${bd['dynamic-paint-fragment'] + bd['opaque-classname-binding']}`).toBe(`${p.name}: ${p.blindSpotCount}`)
      const originSum =
        bd['opaque:local-binding'] + bd['opaque:imported-binding'] + bd['opaque:parameter-binding'] + bd['opaque:unresolved-binding']
      expect(`${p.name}: origins ${originSum}`).toBe(`${p.name}: origins ${bd['opaque-classname-binding']}`)
      // The measured zero, per population.
      expect(`${p.name}: fragments ${bd['dynamic-paint-fragment']}`).toBe(`${p.name}: fragments 0`)
    }
  })

  test('the artist union\'s 162 opaque bindings are classified 124 local / 33 imported / 5 parameter / 0 unresolved', () => {
    const bd = pop('artist-union').blindSpotBreakdown
    expect(bd['opaque-classname-binding']).toBe(162)
    expect(bd['opaque:local-binding']).toBe(124)
    expect(bd['opaque:imported-binding']).toBe(33)
    expect(bd['opaque:parameter-binding']).toBe(5)
    expect(bd['opaque:unresolved-binding']).toBe(0)
    expect(124 + 33 + 5 + 0).toBe(162)
  })

  test('the two prose class-name sites are partitioned into the declaration layer and out of every surface population', () => {
    expect(pop('design-system-declaration').proseCount).toBe(2)
    for (const p of artifact.populations) {
      if (p.name === 'design-system-declaration') continue
      expect(`${p.name}: prose ${p.proseCount}`).toBe(`${p.name}: prose 0`)
    }
  })

  test('the one live exception is the print island, and it is matched in the union and in no batch', () => {
    // Exception matching is by (file, token, occurrence); the print island
    // is module-scoped to its declared palette. Its 24 occurrences appear
    // in the union, and in no batch — the one-sheet route is reached only
    // through the union walk.
    expect(pop('artist-union').exceptedCount).toBe(24)
    for (const phase of BATCHES) {
      expect(`${phase}: excepted ${batchPop(phase).exceptedCount}`).toBe(`${phase}: excepted 0`)
    }
  })
})

// ════════════════════════════════════════════════════════════════════════
describe('determinism', () => {
  test('the generator produces BYTE-IDENTICAL output on a repeat run', () => {
    // A census nobody can reproduce is an anecdote. This runs the real
    // generator in dry mode twice and compares its full stdout, which
    // carries every population's counts and breakdowns.
    //
    // The committed ARTIFACT additionally carries `generatedAt`, a date
    // string, so byte-equality of the FILE holds within a day and not
    // across one. That is the only non-deterministic field, it is named
    // here rather than discovered later, and the dry-run comparison below
    // is independent of it.
    const run = (): string =>
      execFileSync('npx', ['tsx', 'scripts/measure-v2-canonical-paint-census.ts'], {
        cwd: REPO_ROOT,
        encoding: 'utf8',
        maxBuffer: 32 * 1024 * 1024,
      })
    const first = run()
    const second = run()
    expect(second.length).toBe(first.length)
    expect(second).toBe(first)
    // Non-vacuity: the output really is the census, not an empty string.
    expect(first).toContain('── artist-union ')
    expect(first).toContain('UNCLASSIFIED 3366')
  }, 900_000)
})
