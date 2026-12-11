#!/usr/bin/env node
// ─── Phase 42.1-03 Task 1(c): generate the pre-change d9 colour baseline ──
// Standalone Node program (same house convention as scripts/audit-gate.ts
// and scripts/verify-token-contract.ts), run via `tsx`, never through
// `npm test` — it resolves computed colours through jsdom, which Jest's
// CJS loader cannot load (see 42.1-01's AMENDED banner).
//
// Run ONCE, against TODAY'S unmodified tailwind.config.ts, and its output
// is committed in its OWN commit before any config edit. The commit order
// IS this baseline's validity: regenerating it after the config edit would
// compare the change to itself.
//
// Compiles against a SYNTHETIC `raw` content entry (not the real app/
// components glob) so every BARE census class emits a rule, including the
// ones this checkout only ever writes behind a variant prefix (the census
// strips the prefix; the production glob would then correctly answer
// "absent" for the bare form, which is an artifact of the method, not a
// finding — 42.1-RESEARCH.md §3).

import { writeFileSync } from 'node:fs'
import path from 'node:path'
import { enumerateD9Classes, assertCensusIsHealthy, syntheticRawHtmlFor } from '../lib/tailwind-guard/d9-census'
import { resolveCensusColours } from '../lib/tailwind-guard/d9-colour-resolve'
import { compileStylesheet } from '../lib/tailwind-guard/compiled-selectors'
import { readFileSync } from 'node:fs'
import type { Config } from 'tailwindcss'
// eslint-disable-next-line @typescript-eslint/no-var-requires
import realTailwindConfig from '../tailwind.config'

async function main() {
  const census = enumerateD9Classes()
  assertCensusIsHealthy(census)
  console.log(`census: ${census.length} classes (floor-checked, all seven d9 tokens present)`)

  const classNames = census.map(e => e.className)
  const syntheticConfig: Config = {
    ...(realTailwindConfig as Config),
    content: [{ raw: syntheticRawHtmlFor(census), extension: 'html' }],
  }
  const globalsCss = readFileSync(path.join(process.cwd(), 'app/globals.css'), 'utf8')
  const compiledCss = await compileStylesheet(globalsCss, syntheticConfig, 'generate-d9-baseline')

  const resolved = resolveCensusColours(classNames, compiledCss)

  const unresolved = resolved.filter(r => r.tuple === null)
  if (unresolved.length > 0) {
    console.error('UNRESOLVED entries (reported, not silently dropped):')
    for (const u of unresolved) {
      console.error(`  ${u.className}: declaredExpression=${JSON.stringify(u.declaredExpression)} computed=${JSON.stringify(u.computed)}`)
    }
    process.exitCode = 1
    return
  }

  const sorted = [...resolved].sort((a, b) => a.className.localeCompare(b.className))
  const outPath = path.join(process.cwd(), '.planning/baselines/d9-computed-colour.json')
  writeFileSync(outPath, JSON.stringify(sorted, null, 2) + '\n', 'utf8')
  console.log(`wrote ${outPath} (${sorted.length} entries, all resolved)`)
}

main().catch(err => {
  console.error('FATAL: generate-d9-baseline crashed')
  console.error(err)
  process.exit(1)
})
