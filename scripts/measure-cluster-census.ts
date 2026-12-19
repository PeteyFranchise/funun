#!/usr/bin/env node
// ─── Phase 42.3, Wave 0, Task 4 — the rights-and-identity cluster census ──
// C-1 step 6: recompute the five-route union, the caller sets of the three
// components that then carried D-14's bridging seam (retired in full by
// 42.3-04b; the three are now canonical), and the legacy census AFTER #252
// landed
// (`73cf6764`). The 2026-12-18 pre-#252 numbers (53 modules / 14 files /
// 116 usages) in `42.3-CONTEXT.md` and `42.3-01-PLAN.md`'s
// `<measured_inputs>` are this script's INPUT for the symmetric-difference
// check, never its output.
//
// ONE walk implementation (`transitiveClosure`), ONE vocabulary
// (`LEGACY_VOCABULARY`), ONE comment handler
// (`blankCommentsPreservingPositions`, never `stripComments` —
// `lib/source-text/strip-comments.ts:45` deletes block-comment newlines and
// shifts every later coordinate; measured on this tree,
// `CollaboratorCard.tsx` loses 13 lines before its first usage). All four
// come from `lib/tailwind-guard/surface-closure.ts`, never a second
// hand-written copy — the 65% undercount in
// `42.2-SURFACE-HANDOFF-TEMPLATE.md` §7 trap 2 came from exactly that
// mistake.
//
// Standalone Node program, run via `tsx`, same precedent as
// `scripts/generate-route-policy-baseline.ts` — never a Jest test.
//
// Two modes:
//   `tsx scripts/measure-cluster-census.ts`                — full census,
//     writes the committed JSON and exits non-zero on any invariant break.
//   `tsx scripts/measure-cluster-census.ts --assert-clean <file...>`
//     — scans exactly the named files for surviving legacy usages (position-
//     preserving, same vocabulary) and exits non-zero naming every one,
//     after proving every named path was actually read. Plans 02b and 03
//     call this instead of hand-rolling a grep.

import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import path from 'node:path'
import {
  transitiveClosure,
  findLegacyUsages,
  trackedFiles,
  blankCommentsPreservingPositions,
  LEGACY_VOCABULARY,
  type LegacyToken,
} from '../lib/tailwind-guard/surface-closure'
import { stripComments } from '../lib/source-text/strip-comments'

const REPO_ROOT = process.cwd()

// ─── The five route entry modules (C-3), the ONLY roots the module walk
// starts from. Classification below matches EXACT entry paths, never a
// directory prefix — `metadata/cwr`, `metadata/onesheet` and
// `metadata/registrations` sit physically under `metadata/` but are named
// SCOPE FENCES in `42.3-CONTEXT.md` C-4, and a prefix match would silently
// pull them into "in-cluster". ─────────────────────────────────────────────
const ROUTE_ENTRY_MODULES = [
  'app/(artist)/collaborators/page.tsx',
  'app/(artist)/split-sheets/new/page.tsx',
  'app/(artist)/split-sheets/[id]/page.tsx',
  'app/(artist)/vault/[projectId]/metadata/page.tsx',
  'app/(artist)/vault/[projectId]/metadata/identifiers/page.tsx',
] as const

const ALREADY_PORTED_ENTRY_MODULE = 'app/(artist)/vault/works/[workId]/page.tsx'

type WaveAssignment = 'wave-1' | 'wave-2' | 'scope-fence'

// The fourteen legacy-carrying files named in `42.3-01-PLAN.md`'s
// `<measured_inputs>`, with their wave assignment. This script does not
// assume the set is still exactly these fourteen — it measures the real
// union below and reports ANY file the real walk finds that is absent from
// this map, rather than silently default-assigning it.
const KNOWN_WAVE_ASSIGNMENT: Record<string, WaveAssignment> = {
  'app/(artist)/split-sheets/[id]/page.tsx': 'wave-1',
  'app/(artist)/split-sheets/new/page.tsx': 'wave-1',
  'components/collaborators/CollaboratorCard.tsx': 'wave-1',
  'components/collaborators/CollaboratorInvitePrompt.tsx': 'wave-1',
  'components/collaborators/CollaboratorRoster.tsx': 'wave-1',
  'components/collaborators/QuickInviteModal.tsx': 'wave-1',
  'components/split-sheets/PartyPicker.tsx': 'wave-1',
  'components/split-sheets/SplitSheetBuilder.tsx': 'wave-1',
  'components/split-sheets/StagedFlagPanel.tsx': 'wave-1',
  'app/(artist)/vault/[projectId]/metadata/page.tsx': 'wave-2',
  'app/(artist)/vault/[projectId]/metadata/identifiers/page.tsx': 'wave-2',
  'components/vault/IdentifierGuide.tsx': 'wave-2',
  'components/vault/MetadataStudio.tsx': 'wave-2',
  'components/layout/Topbar.tsx': 'scope-fence',
}

// The pre-#252 measurement (2026-12-18), recorded verbatim from
// `42.3-01-PLAN.md`'s `<measured_inputs>` — this script's INPUT for the
// symmetric-difference check, never its output.
const PRE_252_MEASUREMENT = {
  date: '2026-12-18',
  modules: 53,
  files: 14,
  usages: 116,
  fileUsages: {
    'app/(artist)/split-sheets/[id]/page.tsx': 5,
    'app/(artist)/split-sheets/new/page.tsx': 2,
    'components/collaborators/CollaboratorCard.tsx': 19,
    'components/collaborators/CollaboratorInvitePrompt.tsx': 7,
    'components/collaborators/CollaboratorRoster.tsx': 11,
    'components/collaborators/QuickInviteModal.tsx': 22,
    'components/split-sheets/PartyPicker.tsx': 8,
    'components/split-sheets/SplitSheetBuilder.tsx': 12,
    'components/split-sheets/StagedFlagPanel.tsx': 8,
    'app/(artist)/vault/[projectId]/metadata/page.tsx': 3,
    'app/(artist)/vault/[projectId]/metadata/identifiers/page.tsx': 3,
    'components/vault/IdentifierGuide.tsx': 2,
    'components/vault/MetadataStudio.tsx': 9,
    'components/layout/Topbar.tsx': 5,
  } as Record<string, number>,
}

const COMPAT_COMPONENTS = [
  'components/collaborators/CollaboratorPicker.tsx',
  'components/collaborators/CollaboratorForm.tsx',
  'components/collaborators/CollaboratorIdentityLabel.tsx',
] as const

// The nine components waves 1 and 2 convert directly (historically: not
// through D-14's bridging seam, which 42.3-04b retired in full, so the
// distinction this census drew is now a record of how the conversion ran
// rather than a live difference) — same caller-policy classification
// applies to them,
// per `42.3-01-PLAN.md`'s own instruction ("`sharedComponentCallers` — the
// same classification for the nine components waves 1 and 2 convert
// directly").
const SHARED_DIRECT_COMPONENTS = [
  'components/collaborators/CollaboratorCard.tsx',
  'components/collaborators/CollaboratorInvitePrompt.tsx',
  'components/collaborators/CollaboratorRoster.tsx',
  'components/collaborators/QuickInviteModal.tsx',
  'components/split-sheets/PartyPicker.tsx',
  'components/split-sheets/SplitSheetBuilder.tsx',
  'components/split-sheets/StagedFlagPanel.tsx',
  'components/vault/IdentifierGuide.tsx',
  'components/vault/MetadataStudio.tsx',
] as const

const UI_ENTRY_PATTERN = /\/(page|layout|template|error|loading|not-found|default)\.tsx$/

type CallerClassification = 'in-cluster' | 'already-ported' | 'OUT-OF-POLICY'

type ComponentCallerRow = {
  component: string
  callers: { entry: string; classification: CallerClassification }[]
}

type LegacyConsumerRow = { site: string; token: LegacyToken }

function abs(relPath: string): string {
  return path.join(REPO_ROOT, relPath)
}

function rel(absPath: string): string {
  return path.relative(REPO_ROOT, absPath).split(path.sep).join('/')
}

function readTextFile(relPath: string): string {
  return readFileSync(abs(relPath), 'utf8')
}

function classifyEntry(entryRel: string): CallerClassification {
  if ((ROUTE_ENTRY_MODULES as readonly string[]).includes(entryRel)) return 'in-cluster'
  if (entryRel === ALREADY_PORTED_ENTRY_MODULE) return 'already-ported'
  return 'OUT-OF-POLICY'
}

// ─── Step 1: the five-route module-walk union ───────────────────────────
// `transitiveClosure([entryAbsPath], repoRoot)` is exactly the "module
// walk": every static import reachable from the entry module's own import
// graph, PLUS the entry module itself (the queue enqueues the root and
// `reached.add(file)` runs on every dequeue, including roots) — the same
// shape `buildSurfaceClosureReport`'s module walk computes, just invoked
// per route rather than per surface.
function computeModuleWalk(entryRel: string): {
  reached: Set<string>
  unresolvedImportEdges: string[]
  unknownCandidates: string[]
  externalSpecifiers: Map<string, Set<string>>
} {
  const entryAbs = abs(entryRel)
  if (!existsSync(entryAbs)) {
    throw new Error(`route entry module does not exist: ${entryRel}`)
  }
  const closure = transitiveClosure([entryAbs], REPO_ROOT)
  return closure
}

function main() {
  const args = process.argv.slice(2)
  if (args[0] === '--assert-clean') {
    runAssertClean(args.slice(1))
    return
  }
  runFullCensus()
}

// ─── `--assert-clean <file...>` mode ────────────────────────────────────
function runAssertClean(fileArgs: string[]): void {
  if (fileArgs.length === 0) {
    console.error('--assert-clean requires at least one file argument')
    process.exitCode = 1
    return
  }
  const tracked = trackedFiles(REPO_ROOT)
  let anyFailed = false
  let resolvedCount = 0
  for (const relFile of fileArgs) {
    if (!tracked.has(relFile) || !existsSync(abs(relFile))) {
      console.error(`--assert-clean: path does not resolve: ${relFile}`)
      anyFailed = true
      continue
    }
    const raw = readTextFile(relFile)
    resolvedCount++
    const blanked = blankCommentsPreservingPositions(raw)
    const usages = findLegacyUsages(blanked)
    for (const u of usages) {
      console.error(`--assert-clean: surviving legacy usage ${relFile}:${u.line} (${u.token})`)
      anyFailed = true
    }
  }
  if (resolvedCount !== fileArgs.length) {
    console.error('--assert-clean: not every named path resolved — reporting zero would be unproven')
    process.exitCode = 1
    return
  }
  if (anyFailed) {
    process.exitCode = 1
    return
  }
  console.log(`--assert-clean: ${resolvedCount} path(s) resolved and read; zero surviving legacy usages`)
}

function runFullCensus(): void {
  // ─── Union the five module walks ──────────────────────────────────────
  const unionReached = new Set<string>()
  const unresolvedImportEdges: string[] = []
  const unknownCandidates: string[] = []
  const externalSpecifiers = new Map<string, Set<string>>()

  for (const entryRel of ROUTE_ENTRY_MODULES) {
    const walk = computeModuleWalk(entryRel)
    for (const f of walk.reached) unionReached.add(f)
    unresolvedImportEdges.push(...walk.unresolvedImportEdges)
    unknownCandidates.push(...walk.unknownCandidates)
    for (const [spec, files] of walk.externalSpecifiers) {
      if (!externalSpecifiers.has(spec)) externalSpecifiers.set(spec, new Set())
      for (const f of files) externalSpecifiers.get(spec)!.add(f)
    }
  }

  if (unionReached.size === 0) {
    console.error('empty reachable set: the five-route union reached zero modules — the most dangerous green')
    process.exitCode = 1
    return
  }

  const unionReachableModules = [...unionReached].map(rel).sort()

  // ─── Legacy consumers over the union, comment-blanked in place ────────
  const legacyConsumers: LegacyConsumerRow[] = []
  for (const relFile of unionReachableModules) {
    const raw = readTextFile(relFile)
    const blanked = blankCommentsPreservingPositions(raw)
    for (const usage of findLegacyUsages(blanked)) {
      legacyConsumers.push({ site: `${relFile}:${usage.line}`, token: usage.token })
    }
  }
  legacyConsumers.sort((a, b) => a.site.localeCompare(b.site))

  if (legacyConsumers.length === 0) {
    console.error('empty legacyConsumers array — the most dangerous green over a non-empty module union')
    process.exitCode = 1
    return
  }

  // ─── Positive coordinate-resolution assertion ─────────────────────────
  // Every emitted `file:line` must literally contain the token attributed
  // to it. Generalised over the WHOLE array, not three spot checks — the
  // three named anchors below are the must-succeed partners that prove
  // this check runs against real files, not an always-true tautology.
  let resolvedCoordinates = 0
  for (const consumer of legacyConsumers) {
    const idx = consumer.site.lastIndexOf(':')
    const relFile = consumer.site.slice(0, idx)
    const lineNo = Number(consumer.site.slice(idx + 1))
    const lines = readTextFile(relFile).split('\n')
    const text = lines[lineNo - 1]
    if (text === undefined || !text.includes(consumer.token)) {
      console.error(
        `COORDINATE DOES NOT RESOLVE: ${consumer.site} expected token "${consumer.token}", got: ${JSON.stringify(text)}`
      )
      process.exitCode = 1
      return
    }
    resolvedCoordinates++
  }
  if (resolvedCoordinates !== legacyConsumers.length) {
    console.error('coordinate resolution check skipped rows')
    process.exitCode = 1
    return
  }

  // ─── Pinned-anchor re-measurement (42.3-03, Task 1) ───────────────────
  // This anchor originally pinned to `components/collaborators/CollaboratorCard.tsx:140`
  // / `hairstrong`, true only while the collaborators side was still unconverted.
  // Plan 02b converted all 94 of its wave-1 usages (CollaboratorCard.tsx included),
  // so that coordinate no longer carries a legacy token — not a regression, the
  // intended outcome of 02b landing. Re-pointed to a wave-2 coordinate that is
  // still unconverted as this script runs in plan 03's Task 1, preserving the
  // check's actual purpose (proving coordinate resolution against a real,
  // single-token line, not a tautology).
  const pinnedAnchor = legacyConsumers.find(
    c => c.site === 'components/vault/MetadataStudio.tsx:531'
  )
  if (!pinnedAnchor || pinnedAnchor.token !== 'card') {
    console.error(
      'pinned anchor components/vault/MetadataStudio.tsx:531 / card is absent — re-measure before adjusting this assertion'
    )
    process.exitCode = 1
    return
  }

  // `components/split-sheets/PartyPicker.tsx` was also fully converted by 02b
  // (wave-1), so it no longer carries a legacy usage either. Re-pointed to the
  // other wave-2 route file so the two anchors below still probe two distinct
  // files, same as originally intended.
  const metadataRouteAnchor = legacyConsumers.find(c =>
    c.site.startsWith('app/(artist)/vault/[projectId]/metadata/page.tsx:')
  )
  const metadataStudioAnchor = legacyConsumers.find(c => c.site.startsWith('components/vault/MetadataStudio.tsx:'))
  if (!metadataRouteAnchor) {
    console.error(
      'no anchor found in app/(artist)/vault/[projectId]/metadata/page.tsx — expected at least one usage'
    )
    process.exitCode = 1
    return
  }
  if (!metadataStudioAnchor) {
    console.error('no anchor found in components/vault/MetadataStudio.tsx — expected at least one usage')
    process.exitCode = 1
    return
  }

  // ─── Must-fail partner: the SAME resolution check, run over a census
  // generated with `stripComments` in place of
  // `blankCommentsPreservingPositions`, must FAIL on CollaboratorCard.tsx. ──
  runStripCommentsMustFailProbe(unionReachableModules)

  // ─── Per-file usage counts and wave assignment ────────────────────────
  const usageCountByFile = new Map<string, number>()
  for (const c of legacyConsumers) {
    const relFile = c.site.slice(0, c.site.lastIndexOf(':'))
    usageCountByFile.set(relFile, (usageCountByFile.get(relFile) ?? 0) + 1)
  }

  const perFileAssignment: {
    file: string
    usages: number
    assignment: WaveAssignment | 'UNASSIGNED'
  }[] = []
  for (const [file, usages] of usageCountByFile) {
    const assignment = KNOWN_WAVE_ASSIGNMENT[file] ?? 'UNASSIGNED'
    perFileAssignment.push({ file, usages, assignment })
  }
  perFileAssignment.sort((a, b) => a.file.localeCompare(b.file))

  const unassigned = perFileAssignment.filter(p => p.assignment === 'UNASSIGNED')
  if (unassigned.length > 0) {
    console.error(
      'legacy-carrying files with no wave/scope-fence assignment — every file in the union must be assigned:',
      JSON.stringify(unassigned)
    )
    process.exitCode = 1
    return
  }

  const wave1Sum = perFileAssignment.filter(p => p.assignment === 'wave-1').reduce((s, p) => s + p.usages, 0)
  const wave2Sum = perFileAssignment.filter(p => p.assignment === 'wave-2').reduce((s, p) => s + p.usages, 0)
  const fencedSum = perFileAssignment.filter(p => p.assignment === 'scope-fence').reduce((s, p) => s + p.usages, 0)

  if (wave1Sum + wave2Sum + fencedSum !== legacyConsumers.length) {
    console.error(
      `per-wave sums do not close against the union total: wave-1=${wave1Sum} wave-2=${wave2Sum} fenced=${fencedSum} sum=${wave1Sum + wave2Sum + fencedSum} total=${legacyConsumers.length}`
    )
    process.exitCode = 1
    return
  }

  // ─── Caller sets for compat + shared components, over ALL UI entries ──
  const uiEntries = [...trackedFiles(REPO_ROOT)].filter(f => f.startsWith('app/') && UI_ENTRY_PATTERN.test(f)).sort()

  const entryClosureCache = new Map<string, Set<string>>()
  function entryClosure(entryRel: string): Set<string> {
    const cached = entryClosureCache.get(entryRel)
    if (cached) return cached
    const walk = transitiveClosure([abs(entryRel)], REPO_ROOT)
    const relSet = new Set([...walk.reached].map(rel))
    entryClosureCache.set(entryRel, relSet)
    return relSet
  }

  function callerRowsFor(componentRelPaths: readonly string[]): ComponentCallerRow[] {
    return componentRelPaths.map(component => {
      const callers: { entry: string; classification: CallerClassification }[] = []
      for (const entryRel of uiEntries) {
        const closure = entryClosure(entryRel)
        if (closure.has(component)) {
          callers.push({ entry: entryRel, classification: classifyEntry(entryRel) })
        }
      }
      callers.sort((a, b) => a.entry.localeCompare(b.entry))
      return { component, callers }
    })
  }

  const compatComponentCallers = callerRowsFor(COMPAT_COMPONENTS)
  const sharedComponentCallers = callerRowsFor(SHARED_DIRECT_COMPONENTS)

  const outOfPolicy = [...compatComponentCallers, ...sharedComponentCallers].flatMap(row =>
    row.callers.filter(c => c.classification === 'OUT-OF-POLICY').map(c => ({ component: row.component, ...c }))
  )
  if (outOfPolicy.length > 0) {
    console.error(
      'OUT-OF-POLICY caller(s) found — a caller outside the cluster and outside the ported room invalidates C-2\'s retirement claim:',
      JSON.stringify(outOfPolicy)
    )
    process.exitCode = 1
    return
  }

  // ─── Symmetric difference against the pre-#252 measurement ───────────
  const preFiles = new Set(Object.keys(PRE_252_MEASUREMENT.fileUsages))
  const postFiles = new Set(usageCountByFile.keys())
  const addedFiles = [...postFiles].filter(f => !preFiles.has(f)).sort()
  const removedFiles = [...preFiles].filter(f => !postFiles.has(f)).sort()
  const usageDeltaByFile: Record<string, { pre: number; post: number; delta: number }> = {}
  for (const f of new Set([...preFiles, ...postFiles])) {
    const pre = PRE_252_MEASUREMENT.fileUsages[f] ?? 0
    const post = usageCountByFile.get(f) ?? 0
    if (pre !== post) usageDeltaByFile[f] = { pre, post, delta: post - pre }
  }

  const symmetricDifference = {
    preMeasurement: PRE_252_MEASUREMENT,
    postMeasurement: { modules: unionReachableModules.length, files: postFiles.size, usages: legacyConsumers.length },
    addedFiles,
    removedFiles,
    usageDeltaByFile,
  }

  // ─── Emit the JSON artifact ────────────────────────────────────────────
  const now = new Date().toISOString().slice(0, 10)
  const census = {
    generatedAt: now,
    searchSpace: {
      enumeration: 'git ls-files (trackedFiles) — never readdirSync, so .claude/worktrees/ cannot enter this census',
      routeEntryModules: [...ROUTE_ENTRY_MODULES],
      alreadyPortedEntryModule: ALREADY_PORTED_ENTRY_MODULE,
      uiEntryPattern: UI_ENTRY_PATTERN.source,
      uiEntryCount: uiEntries.length,
      legacyVocabulary: [...LEGACY_VOCABULARY],
    },
    unionReachableModules,
    legacyConsumers,
    perFileAssignment,
    waveSums: { wave1: wave1Sum, wave2: wave2Sum, fenced: fencedSum, total: wave1Sum + wave2Sum + fencedSum },
    compatComponentCallers,
    sharedComponentCallers,
    unresolvedImportEdges,
    unknownCandidates,
    externalSpecifiers: [...externalSpecifiers.entries()].map(([specifier, usedBy]) => ({
      specifier,
      usedBy: [...usedBy].map(rel).sort(),
    })),
    symmetricDifference,
  }

  const outPath = path.join(REPO_ROOT, '.planning/baselines/rights-identity-cluster-census.json')
  writeFileSync(outPath, JSON.stringify(census, null, 2) + '\n')

  console.log(
    `census ok: ${unionReachableModules.length} modules, ${legacyConsumers.length} usages, ${resolvedCoordinates} coordinates resolved, ${postFiles.size} legacy-carrying files`
  )
  console.log(`wrote ${outPath}`)
}

// ─── Must-fail partner: a `stripComments` census must fail the coordinate
// check, naming CollaboratorCard.tsx and a 13-line discrepancy. Run against
// a throwaway in-memory comparison, never a mutated file on disk — nothing
// is written and nothing survives in `git status`. ─────────────────────────
function runStripCommentsMustFailProbe(unionReachableModules: string[]): void {
  // Originally targeted `components/collaborators/CollaboratorCard.tsx`
  // (the file 42.3-01's own comment named as losing 13 lines under
  // `stripComments`). Plan 02b converted every legacy usage in that file,
  // so it no longer carries any coordinate for the probe to discriminate
  // on — not a regression, the intended outcome of 02b landing. Re-pointed
  // to `components/vault/MetadataStudio.tsx`, the file 42.3-03's own
  // `<measured_surface>` names as shifting by exactly 4 lines under
  // `stripComments`; still unconverted as this probe runs in Task 1,
  // confirmed to discriminate (all 9 coordinates mismatch under
  // `stripComments`) before relying on it.
  const target = 'components/vault/MetadataStudio.tsx'
  if (!unionReachableModules.includes(target)) {
    throw new Error(`must-fail probe requires ${target} in the union — it is absent; re-measure`)
  }
  const raw = readTextFile(target)
  const positionPreserving = blankCommentsPreservingPositions(raw)
  const positionDestroying = stripComments(raw)

  const positionPreservingUsages = findLegacyUsages(positionPreserving)
  const positionDestroyingUsages = findLegacyUsages(positionDestroying)

  // Re-derive what the (correct) position-preserving census already
  // asserted: every emitted line, read against the REAL file, contains its
  // attributed token.
  const realLines = raw.split('\n')
  let preservingFailures = 0
  for (const u of positionPreservingUsages) {
    const text = realLines[u.line - 1]
    if (text === undefined || !text.includes(u.token)) preservingFailures++
  }
  let destroyingFailures = 0
  const destroyingExamples: string[] = []
  for (const u of positionDestroyingUsages) {
    const text = realLines[u.line - 1]
    if (text === undefined || !text.includes(u.token)) {
      destroyingFailures++
      if (destroyingExamples.length < 3) {
        destroyingExamples.push(`${target}:${u.line} expected "${u.token}", real line: ${JSON.stringify(text)}`)
      }
    }
  }

  if (preservingFailures !== 0) {
    throw new Error(
      `must-succeed partner broke: blankCommentsPreservingPositions produced ${preservingFailures} non-resolving coordinate(s) in ${target}`
    )
  }
  if (destroyingFailures === 0) {
    throw new Error(
      `must-fail probe did not fail: a stripComments-generated census over ${target} resolved every coordinate — the probe is not discriminating`
    )
  }

  console.log(
    `must-fail probe ok: stripComments over ${target} breaks ${destroyingFailures}/${positionDestroyingUsages.length} coordinate(s) (examples: ${destroyingExamples.join(' | ')}); blankCommentsPreservingPositions breaks 0/${positionPreservingUsages.length}`
  )
}

main()
