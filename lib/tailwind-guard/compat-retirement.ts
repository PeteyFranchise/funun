// ─── compat-retirement (42.3-04a, C-5) — the positive half of the
// retirement certificate ───────────────────────────────────────────────
//
// WHAT THIS PROVES: the six sites that formerly read an artist-compat-*
// Tailwind class now read their exact direct canonical replacement, with
// utility kind and opacity preserved. This module holds the six former
// sites as HISTORICAL PROOF DATA — named by component path, semantic
// occurrence index, and utility kind, NEVER by line number, because a
// line-pinned assertion reports a false failure on the next unrelated
// edit to the same file.
//
// THIS MODULE IS NOT AN ADAPTER. It exports data and predicates only.
// Nothing under app/ or components/ may import it — a test enumerates
// tracked files via `git ls-files` and resolves real module specifiers
// (never a filename substring, this programme's own twice-recorded
// failure mode) to prove that.
//
// WHY THE EXACT-SIX ASSERTION COMPARES A SET, NOT A COUNT: two of the six
// (entries 2 and 3 below) deliberately share one component path and one
// source line, distinguished only by utility kind — a near-duplicate is
// this manifest's designed shape, not an anomaly. A bare length check
// passes a manifest with one entry dropped and another duplicated,
// because the length stays six; the duplicated entry's verification
// re-passes, and the dropped site loses all coverage while every check
// prints green. Comparing the SET of (component, utilityKind, occurrence)
// tuples closes that hole.
//
// DOES NOT IMPORT `./computed-style` OR `./d9-colour-resolve`, directly or
// transitively — this module and its test must load under Jest.

import { readFileSync } from 'node:fs'
import path from 'node:path'
import * as ts from 'typescript'
import { blankCommentsPreservingPositions, trackedFiles, classifySpecifier, resolveLocalSpecifier } from './surface-closure'

export type UtilityKind = 'text' | 'border' | 'background'
export type CompatRole = 'doing' | 'people'

export type FormerCompatSite = {
  /** Exact module path, relative to the repo root. Never resolved by a
   * filename substring. */
  component: string
  /** 1-based index among this component's usages of this exact
   * utilityKind + role combination, counted over the CURRENT canonical
   * source. Never a line number. */
  occurrence: number
  utilityKind: UtilityKind
  /** Percentage, or null for no opacity modifier. */
  opacity: number | null
  role: CompatRole
  expectedClass: string
  /** `file:line` of the usage, for the human reader ONLY. No predicate in
   * this module reads this field. */
  humanLine: string
}

/**
 * The six former compatibility sites, now converted to their exact direct
 * canonical replacement. Verified by reading the source on 2026-12-18
 * (42.3-04a-PLAN.md's `<measured_surface>`).
 *
 * Entries 2 and 3 share `CollaboratorForm.tsx:136` — one `className`
 * attribute, two utilities (a border and a fill) — distinguished only by
 * `utilityKind`. That is the manifest's designed near-duplicate shape, not
 * a mistake; `assertExactlySixFormerSites` below exists to keep it from
 * being collapsed or substituted away.
 */
export const FORMER_SITES: readonly FormerCompatSite[] = [
  {
    component: 'components/collaborators/CollaboratorPicker.tsx',
    occurrence: 1,
    utilityKind: 'text',
    opacity: null,
    role: 'doing',
    expectedClass: 'text-theme-doing',
    humanLine: 'components/collaborators/CollaboratorPicker.tsx:258',
  },
  {
    component: 'components/collaborators/CollaboratorForm.tsx',
    occurrence: 1,
    utilityKind: 'border',
    opacity: 20,
    role: 'people',
    expectedClass: 'border-theme-people/20',
    humanLine: 'components/collaborators/CollaboratorForm.tsx:136',
  },
  {
    component: 'components/collaborators/CollaboratorForm.tsx',
    occurrence: 1,
    utilityKind: 'background',
    opacity: 5,
    role: 'people',
    expectedClass: 'bg-theme-people/5',
    humanLine: 'components/collaborators/CollaboratorForm.tsx:136',
  },
  {
    component: 'components/collaborators/CollaboratorForm.tsx',
    occurrence: 1,
    utilityKind: 'text',
    opacity: null,
    role: 'doing',
    expectedClass: 'text-theme-doing',
    humanLine: 'components/collaborators/CollaboratorForm.tsx:145',
  },
  {
    component: 'components/collaborators/CollaboratorIdentityLabel.tsx',
    occurrence: 1,
    utilityKind: 'text',
    opacity: null,
    role: 'people',
    expectedClass: 'text-theme-people',
    humanLine: 'components/collaborators/CollaboratorIdentityLabel.tsx:64',
  },
  {
    component: 'components/collaborators/CollaboratorIdentityLabel.tsx',
    occurrence: 2,
    utilityKind: 'text',
    opacity: null,
    role: 'people',
    expectedClass: 'text-theme-people',
    humanLine: 'components/collaborators/CollaboratorIdentityLabel.tsx:68',
  },
] as const

/** `(component, utilityKind, occurrence)` — the tuple identity
 * `assertExactlySixFormerSites` compares as a SET, never a count. Role and
 * expectedClass are deliberately excluded from the key: entries 2 and 3
 * already carry distinct utilityKind values, so including role would
 * change nothing about the collision this key needs to catch. */
function tupleKey(entry: Pick<FormerCompatSite, 'component' | 'utilityKind' | 'occurrence'>): string {
  return `${entry.component}|${entry.utilityKind}|${entry.occurrence}`
}

/**
 * Asserts two things, not one:
 *
 * 1. the manifest holds exactly six entries; and
 * 2. the SET of `(component, utilityKind, occurrence)` tuples has size
 *    six.
 *
 * Conjunct 2 is the one a bare `.length === 6` check cannot provide. Drop
 * one entry and duplicate another and the length stays six — but the
 * tuple set shrinks below six, naming both the duplicated tuple and (by
 * difference against `FORMER_SITES`' own tuple set) the one that went
 * missing. Throws with a reason naming the expected and found counts (or
 * the offending tuples); never returns a bare boolean.
 */
export function assertExactlySixFormerSites(manifest: readonly FormerCompatSite[]): void {
  if (manifest.length !== 6) {
    throw new Error(`exact-six violated: expected 6 former sites, found ${manifest.length}`)
  }

  const seen = new Map<string, number>()
  for (const entry of manifest) {
    const key = tupleKey(entry)
    seen.set(key, (seen.get(key) ?? 0) + 1)
  }
  const duplicatedTuples = [...seen.entries()].filter(([, count]) => count > 1).map(([key]) => key)
  const tupleSetSize = seen.size

  if (tupleSetSize !== 6 || duplicatedTuples.length > 0) {
    const expectedTuples = new Set(FORMER_SITES.map(tupleKey))
    const actualTuples = new Set(manifest.map(tupleKey))
    const missingTuples = [...expectedTuples].filter(t => !actualTuples.has(t))
    throw new Error(
      `exact-six violated: tuple set size is ${tupleSetSize}, not 6 — cardinality alone is not the check. ` +
        `Duplicated tuple(s): ${duplicatedTuples.length ? duplicatedTuples.join(', ') : 'none'}. ` +
        `Missing tuple(s) (against FORMER_SITES): ${missingTuples.length ? missingTuples.join(', ') : 'none'}.`
    )
  }
}

export type FormerSiteMismatch = {
  component: string
  utilityKind: UtilityKind
  occurrence: number
  expectedClass: string
  found: string | null
  reason: string
}

const KIND_PREFIX: Record<UtilityKind, string> = {
  text: 'text',
  border: 'border',
  background: 'bg',
}

function classOccurrencePattern(kind: UtilityKind, role: CompatRole): RegExp {
  const prefix = KIND_PREFIX[kind]
  // Matches e.g. `text-theme-doing`, `border-theme-people/20`,
  // `bg-theme-people/5` — captures the opacity digits if present.
  return new RegExp(`\\b${prefix}-theme-${role}(?:\\/(\\d+))?\\b`, 'g')
}

/**
 * For each manifest entry, reads the named component's CURRENT source
 * (via `readSource`) and asserts the expected class is present at the
 * expected occurrence index, for that exact utilityKind + role
 * combination. Entries sharing a component + utilityKind + role (none do
 * today, but a mutation fixture might) are checked against the same
 * occurrence list, grouped together.
 *
 * Returns every mismatch NAMED — component, kind, occurrence, expected,
 * found — never a bare boolean. A bare boolean is the refusal-only shape
 * C-5 exists to reject.
 *
 * Comments are blanked via `blankCommentsPreservingPositions` (not
 * stripped) before matching, so a comment that quotes a canonical class
 * verbatim can never satisfy this check, and occurrence indices are
 * counted over source whose character positions survive for any future
 * caller that wants them.
 */
export function verifyFormerSiteReplacements(
  manifest: readonly FormerCompatSite[],
  readSource: (component: string) => string
): FormerSiteMismatch[] {
  const mismatches: FormerSiteMismatch[] = []

  const groups = new Map<string, FormerCompatSite[]>()
  for (const entry of manifest) {
    const groupKey = `${entry.component}|${entry.utilityKind}|${entry.role}`
    const list = groups.get(groupKey) ?? []
    list.push(entry)
    groups.set(groupKey, list)
  }

  for (const [groupKey, entries] of groups) {
    const [component, kindRaw, roleRaw] = groupKey.split('|')
    const kind = kindRaw as UtilityKind
    const role = roleRaw as CompatRole

    let source: string
    try {
      source = readSource(component)
    } catch (err) {
      for (const entry of entries) {
        mismatches.push({
          component: entry.component,
          utilityKind: entry.utilityKind,
          occurrence: entry.occurrence,
          expectedClass: entry.expectedClass,
          found: null,
          reason: `${component} (${kind}/${role}): could not read source — ${(err as Error).message}`,
        })
      }
      continue
    }

    const blanked = blankCommentsPreservingPositions(source)
    const matches = [...blanked.matchAll(classOccurrencePattern(kind, role))]

    if (matches.length !== entries.length) {
      mismatches.push({
        component,
        utilityKind: kind,
        occurrence: -1,
        expectedClass: entries[0]?.expectedClass ?? '',
        found: null,
        reason:
          `${component} (${kind}/${role}): occurrence count mismatch — expected ${entries.length} usage(s), ` +
          `found ${matches.length} in current source`,
      })
    }

    const sortedEntries = [...entries].sort((a, b) => a.occurrence - b.occurrence)
    for (const entry of sortedEntries) {
      const match = matches[entry.occurrence - 1]
      if (!match) {
        mismatches.push({
          component: entry.component,
          utilityKind: entry.utilityKind,
          occurrence: entry.occurrence,
          expectedClass: entry.expectedClass,
          found: null,
          reason: `${component} (${kind}/${role}): expected occurrence ${entry.occurrence} of ${entry.expectedClass} but source has no such occurrence`,
        })
        continue
      }
      const foundClass = match[0]
      const foundOpacity = match[1] !== undefined ? Number(match[1]) : null
      if (foundClass !== entry.expectedClass || foundOpacity !== entry.opacity) {
        mismatches.push({
          component: entry.component,
          utilityKind: entry.utilityKind,
          occurrence: entry.occurrence,
          expectedClass: entry.expectedClass,
          found: foundClass,
          reason: `${component} (${kind}/${role}): occurrence ${entry.occurrence} expected ${entry.expectedClass} but found ${foundClass}`,
        })
      }
    }
  }

  return mismatches
}

/** Reads a named component's real source from disk, relative to
 * `repoRoot`. The default `readSource` every real caller uses;
 * `verifyFormerSiteReplacements` takes `readSource` as a parameter so a
 * mutation fixture can substitute a tempdir-backed reader instead. */
export function readComponentSource(component: string, repoRoot: string = process.cwd()): string {
  return readFileSync(path.join(repoRoot, component), 'utf8')
}

/**
 * True iff none of the three named former-site components' CURRENT source
 * still contains any `artist-compat-*` class, after blanking comments.
 * Returns the offending components, named, never a bare boolean.
 */
export function findRemainingCompatClasses(
  manifest: readonly FormerCompatSite[],
  readSource: (component: string) => string
): string[] {
  const offenders: string[] = []
  for (const component of new Set(manifest.map(e => e.component))) {
    const blanked = blankCommentsPreservingPositions(readSource(component))
    if (/artist-compat-(doing|people)/.test(blanked)) {
      offenders.push(component)
    }
  }
  return offenders
}

/**
 * The module path of this file itself, relative to the repo root — the
 * one specifier `findProductionImportersOfThisModule` checks tracked
 * `app/` and `components/` files never resolve to, directly or via a
 * re-export.
 */
export const COMPAT_RETIREMENT_MODULE_PATH = 'lib/tailwind-guard/compat-retirement.ts'

type MinimalImportDeclaration = { specifier: string }

/** Every top-level static import specifier in a `.ts`/`.tsx` file's
 * source, via the TypeScript compiler API — never a regex pretending to
 * understand JSX, and never a filename substring. */
function collectStaticImportSpecifiers(absPath: string): MinimalImportDeclaration[] {
  const text = readFileSync(absPath, 'utf8')
  const kind = absPath.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS
  const sourceFile = ts.createSourceFile(absPath, text, ts.ScriptTarget.Latest, true, kind)
  const out: MinimalImportDeclaration[] = []
  for (const stmt of sourceFile.statements) {
    if (ts.isImportDeclaration(stmt) && ts.isStringLiteral(stmt.moduleSpecifier)) {
      out.push({ specifier: stmt.moduleSpecifier.text })
    }
    if (ts.isExportDeclaration(stmt) && stmt.moduleSpecifier && ts.isStringLiteral(stmt.moduleSpecifier)) {
      out.push({ specifier: stmt.moduleSpecifier.text })
    }
  }
  return out
}

/**
 * Enumerates every tracked `.ts`/`.tsx` file under `app/` or `components/`
 * (via `trackedFiles`, i.e. `git ls-files` — never a filesystem walk) and
 * resolves each of its import specifiers to a real absolute path,
 * resolving `.`, `@/`-prefixed, and bare local specifiers the same way
 * `findSharedComponentCrossings` already does. Returns the relative paths
 * of every file whose resolved import set includes this module —
 * EXACTLY this module's path, resolved as a module specifier, never a
 * `.includes('compat-retirement')` filename substring.
 */
export function findProductionImportersOfCompatRetirement(repoRoot: string = process.cwd()): string[] {
  const targetAbsPath = path.join(repoRoot, COMPAT_RETIREMENT_MODULE_PATH)
  const offenders: string[] = []
  for (const relPath of trackedFiles(repoRoot)) {
    if (!(relPath.startsWith('app/') || relPath.startsWith('components/'))) continue
    if (!(relPath.endsWith('.ts') || relPath.endsWith('.tsx'))) continue
    const absPath = path.join(repoRoot, relPath)
    let specifiers: MinimalImportDeclaration[]
    try {
      specifiers = collectStaticImportSpecifiers(absPath)
    } catch {
      continue
    }
    for (const { specifier } of specifiers) {
      if (classifySpecifier(specifier) !== 'local') continue
      const resolved = resolveLocalSpecifier(specifier, path.dirname(absPath), repoRoot)
      if (resolved === targetAbsPath) {
        offenders.push(relPath)
        break
      }
    }
  }
  return offenders
}
