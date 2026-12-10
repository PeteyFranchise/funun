#!/usr/bin/env node
// ─── Token inventory CLI ──────────────────────────────────────────────────
// Thin wrapper over `lib/tailwind-guard/token-inventory.ts`'s collector —
// the house pattern (`scripts/audit-gate.ts`) of a module plus a thin
// entry point run under `tsx`, with the assertions living in a Jest suite.
// CI runs exactly five commands; a new script entry point does not run in
// CI unless the workflow is edited, so `__tests__/token-inventory.test.ts`
// imports the collector directly and does NOT shell out to this script.
// This CLI exists for human use: `npm run tokens:inventory` to print the
// report, `npm run tokens:inventory -- --write-baseline` to regenerate
// the committed baseline (`.planning/baselines/token-inventory.json`).
//
// CLI:
//   npx tsx scripts/token-inventory.ts [--json] [--write-baseline]

import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import path from 'node:path'
import {
  buildTokenInventory,
  buildGateReport,
  tokenInventoryGatePassed,
  type TokenInventory,
  type InventoryRow,
} from '../lib/tailwind-guard/token-inventory'

// ─── The seven historical figures, each with the named filter that
//     reproduces it. Run once per regeneration, not asserted as equality
//     targets anywhere in the test suite — the discrepancy between
//     filters IS the requirement (42.1-05's objective). ─────────────────

type Figure = { value: number; filter: string; note?: string }

function runGrepCount(args: string[], cwd: string): number {
  try {
    const out = execFileSync('bash', ['-c', args.join(' ')], { cwd, encoding: 'utf8' })
    const trimmed = out.trim()
    const asNumber = Number(trimmed)
    // Each filter below pipes through `wc -l`, which prints a single
    // count — parse it directly rather than counting lines of output.
    return Number.isFinite(asNumber) ? asNumber : 0
  } catch {
    return 0
  }
}

function computeFigures(cwd: string): Record<string, Figure> {
  const tokenAlt = 'd9(bg|sf|ink|mu|ac2|ac|hair)'
  const utilityAlt = `(bg|text|border|accent|decoration|ring)-${tokenAlt}`

  return {
    'bare_token_files_app_components': {
      value: runGrepCount([`grep -rloE '${tokenAlt}' app components --include='*.ts' --include='*.tsx' | wc -l`], cwd),
      filter: `grep -rloE '${tokenAlt}' app components --include='*.ts' --include='*.tsx' | wc -l`,
      note: 'historically cited as 47/48 files; the bare-token-name file filter, production directories only',
    },
    'bare_token_occurrences_app_components': {
      value: runGrepCount([`grep -roE '${tokenAlt}' app components --include='*.ts' --include='*.tsx' | wc -l`], cwd),
      filter: `grep -roE '${tokenAlt}' app components --include='*.ts' --include='*.tsx' | wc -l`,
      note: 'historically cited as 1,431 / ~1,541 / 1,527 depending on scan breadth; this filter is the bare-token-name, production-directories-only count',
    },
    'utility_shaped_occurrences_app_components': {
      value: runGrepCount([`grep -roE '${utilityAlt}' app components --include='*.ts' --include='*.tsx' | wc -l`], cwd),
      filter: `grep -roE '${utilityAlt}' app components --include='*.ts' --include='*.tsx' | wc -l`,
      note: 'historically cited as 1,441, then 1,444 during this planning pass (drifted again, which is the point) — the utility-prefix-shaped-string restriction',
    },
    'all_tracked_files_with_token': {
      value: runGrepCount(["git ls-files '*.ts' '*.tsx' '*.md' '*.json' | xargs grep -lE '" + tokenAlt + "' 2>/dev/null | wc -l"], cwd),
      filter: "git ls-files '*.ts' '*.tsx' '*.md' '*.json' | xargs grep -lE 'd9(bg|sf|ink|mu|ac2|ac|hair)' 2>/dev/null | wc -l",
      note: 'historically cited as 75 files, then 79 during this planning pass — the all-tracked-files scan that pulls in .planning/. Measured during this wave at a different value again; see the summary for the exact run and the named discrepancy.',
    },
    'comment_only_lines_app_components': {
      value: runGrepCount([`grep -rnoE '.*${tokenAlt}.*' app components --include='*.ts' --include='*.tsx' | grep -cE '^\\S+:[0-9]+:\\s*(//|\\*|/\\*)'`], cwd),
      filter: `grep -rnoE '.*${tokenAlt}.*' app components --include='*.ts' --include='*.tsx' | grep -cE '^\\S+:[0-9]+:\\s*(//|\\*|/\\*)'`,
      note: 'historically cited as 37 comment-only lines, out of 1,358 rendered-consumer occurrences / 49 in tests — comments-stripped filter, library directory included. The 1,358/49 split is not reproduced by a single grep filter here; see the summary.',
    },
    'bracket_aware_vs_naive_d9_classes': {
      value: 0, // populated below from the collector's own discriminator — not a second census
      filter: 'lib/tailwind-guard/token-inventory.ts bracketCoverageDiscriminator() — reuses d9-census.ts enumerateD9Classes vs enumerateD9ClassesNaive',
      note: 'historically cited as 59 (naive) vs 68 (bracket-aware); see inventory.bracketDiscriminator in the baseline body for the live measured pair',
    },
  }
}

function tokenSummary(rows: readonly InventoryRow[]) {
  const byClass: Record<
    string,
    { source: string; reachability: string; compilation: string; effectiveness: { label: string; failing: boolean }; fileCount: number; emittedOnlyViaDuplicate: boolean }
  > = {}
  for (const row of rows) {
    byClass[row.className] = {
      source: row.source,
      reachability: row.reachability,
      compilation: row.compilation,
      effectiveness: row.effectiveness,
      fileCount: row.files.length,
      emittedOnlyViaDuplicate: row.emittedOnlyViaDuplicate,
    }
  }
  return Object.fromEntries(Object.entries(byClass).sort(([a], [b]) => a.localeCompare(b)))
}

async function main() {
  const args = process.argv.slice(2)
  const asJson = args.includes('--json')
  const writeBaseline = args.includes('--write-baseline')
  const cwd = process.cwd()

  const inventory: TokenInventory = await buildTokenInventory({ cwd })
  const gateReport = buildGateReport(inventory.candidates)
  const passed = tokenInventoryGatePassed(gateReport)

  if (writeBaseline) {
    const figures = computeFigures(cwd)
    figures.bracket_aware_vs_naive_d9_classes.value = inventory.bracketDiscriminator.awareCount
    const baseline = {
      generatedAt: new Date().toISOString(),
      candidateCount: inventory.candidates.length,
      definitionsCount: inventory.definitions.length,
      aliasesCount: inventory.aliases.length,
      bracketDiscriminator: inventory.bracketDiscriminator,
      tokens: tokenSummary(inventory.candidates),
      definitions: Object.fromEntries(
        inventory.definitions
          .map(d => [d.key, { value: d.value, group: d.group, isAlias: d.isAlias }] as const)
          .sort(([a], [b]) => a.localeCompare(b))
      ),
      figures,
    }
    const outPath = path.join(cwd, '.planning/baselines/token-inventory.json')
    writeFileSync(outPath, JSON.stringify(baseline, null, 2) + '\n')
    // eslint-disable-next-line no-console
    console.log(`wrote ${outPath}`)
    return
  }

  if (asJson) {
    // eslint-disable-next-line no-console
    console.log(JSON.stringify({ gateReport, passed, inventory }, null, 2))
    return
  }

  // eslint-disable-next-line no-console
  console.log(`token-inventory: ${inventory.candidates.length} candidates, ${gateReport.failingRows.length} failing, gate ${passed ? 'PASSED' : 'FAILED'}`)
  // eslint-disable-next-line no-console
  console.log(`definitions: ${inventory.definitions.length}, aliases: ${inventory.aliases.length}`)
  // eslint-disable-next-line no-console
  console.log(`bracket discriminator: aware=${inventory.bracketDiscriminator.awareCount} naive=${inventory.bracketDiscriminator.naiveCount} diff=${inventory.bracketDiscriminator.difference.length}`)
  for (const row of gateReport.failingRows) {
    // eslint-disable-next-line no-console
    console.log(`  FAILING: ${row.className} (${row.effectiveness.label}) — files: ${row.files.join(', ')}`)
  }
}

if (require.main === module) {
  main().catch(err => {
    // eslint-disable-next-line no-console
    console.error(err)
    process.exit(1)
  })
}
