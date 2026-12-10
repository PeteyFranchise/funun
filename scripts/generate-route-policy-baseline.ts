#!/usr/bin/env node
// ─── Generates .planning/baselines/route-policy.json (42.1-04, Task 2) ──
// Standalone Node, via `tsx`, never through Jest — same precedent as
// `scripts/generate-d9-baseline.ts` and
// `scripts/generate-status-contrast-baseline.ts`. Run ONCE, committed, and
// never re-run casually (42.1-03's own recorded near-miss on this exact
// mistake). One entry per policy per probe, resolved through the REAL
// compiled artifact plus the real imported theme CSS — never retyped —
// carrying the classifier's verdict from `token-scope.ts` alongside the
// resolved value, so a reader sees both facts about the same cell.

import { writeFileSync } from 'node:fs'
import path from 'node:path'
import { compileRealStylesheet } from '../lib/tailwind-guard/compiled-selectors'
import { createStyleDocument, computedProperty } from '../lib/tailwind-guard/computed-style'
import { POLICIES, POLICY_NAMES, PROBE_ROLES, buildPolicyMarkup, policyCss, resolvePolicyProbe, UNRESOLVED } from '../lib/tailwind-guard/route-policies'
import { buildScopeTable, extractPolicyBlocks, type PolicyName as ScopePolicyName } from '../lib/tailwind-guard/token-scope'

const SCOPE_POLICY_FOR: Partial<Record<(typeof POLICY_NAMES)[number], ScopePolicyName>> = {
  'buyer-light': 'buyer-light-base',
  'buyer-dark': 'buyer-dark-override',
  'admin-dark': 'admin-dark-base',
  'admin-light': 'admin-light-override',
}

async function main() {
  const realCss = await compileRealStylesheet()
  const scopeTable = buildScopeTable(extractPolicyBlocks())

  type Row = { policy: string; role: string; computed: string; scopeVerdict: string | null }
  const rows: Row[] = []

  for (const name of POLICY_NAMES) {
    const policy = POLICIES[name]
    const css = realCss + '\n' + policyCss(policy)
    for (const role of PROBE_ROLES) {
      let computed: string
      if (name === 'artist-dark') {
        // No ancestor override is in play for this baseline (that only
        // matters for the sentinel-specific checks in
        // scripts/verify-token-contract.ts's Group H, which build their
        // own single-level probe to work around jsdom's nested-var()
        // limitation). Absent an override, jsdom resolves root's own
        // nested derived form (`--panel: rgb(var(--panel-rgb) / 1)`)
        // correctly — verified directly in this session — so the plain
        // canonical whole-colour name is the right, simplest probe here.
        const html = `<div id="probe" style="background-color:var(--${role})"></div>`
        const window = createStyleDocument(css, html)
        computed = computedProperty(window, '#probe', 'backgroundColor')
      } else {
        const window = createStyleDocument(css, buildPolicyMarkup(policy, [role]))
        computed = resolvePolicyProbe(window, css, policy, role)
      }
      const scopePolicy = SCOPE_POLICY_FOR[name]
      const scopeVerdict =
        scopePolicy && role in scopeTable ? scopeTable[role as keyof typeof scopeTable][scopePolicy] : null
      rows.push({ policy: name, role, computed, scopeVerdict })
    }
  }

  rows.sort((a, b) => (a.policy + a.role).localeCompare(b.policy + b.role))
  const outPath = path.join(process.cwd(), '.planning/baselines/route-policy.json')
  writeFileSync(outPath, JSON.stringify(rows, null, 2) + '\n')
  console.log(`wrote ${rows.length} rows to ${outPath}`)
  const unresolved = rows.filter(r => r.computed === UNRESOLVED)
  if (unresolved.length > 0) {
    console.error('UNRESOLVED rows (should be none for the five real policies):', unresolved)
    process.exitCode = 1
  }
}

main()
