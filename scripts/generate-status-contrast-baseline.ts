#!/usr/bin/env node
// ─── Generates .planning/baselines/status-contrast.json (42.1-04, Task 3) ─
// Standalone Node, run via `tsx`, never through Jest — matches
// `scripts/generate-d9-baseline.ts`'s own precedent (42.1-03). Run ONCE,
// committed, and never re-run casually: 42.1-03's own summary records a
// near-miss where re-running a baseline generator after a later edit would
// have made an equality arm compare the new state against itself. This
// script reads the FIVE theme surfaces' real status triplets and panels —
// imported/read from the real source modules, never retyped — composites
// each fill and line over its resolved panel (and the line's inside edge
// over the composited fill), and records both the BT.709 and WCAG numbers
// so the discriminator arm in `status-contrast.test.ts` has committed data
// to assert against.

import { writeFileSync } from 'node:fs'
import path from 'node:path'
import {
  compositeSourceOver,
  relativeLuminanceWCAG,
  contrastRatio,
  verdictAgainstPublishedMinimum,
  type RGB,
} from '../lib/tailwind-guard/contrast'
import { deriveStatusContrastInputs, type Role, type Surface } from '../lib/tailwind-guard/status-contrast-source'

// ─── Real values, PARSED from the imported theme constants and
// app/globals.css's second :root rule (42.1-02/03's own committed
// contract) — not retyped. `deriveStatusContrastInputs` (42.1-08 gap
// closure) reads `ADMIN_CONSOLE_CSS`, `FNBL_CSS` and `app/globals.css`
// directly and resolves every `var()` indirection it finds, failing
// loudly on anything it cannot resolve. A future colour edit in any of
// the three sources changes what this script reads, and
// `__tests__/status-contrast-source.test.ts` catches the resulting drift
// against the committed baseline by name. ─────────────────────────────

const SURFACES = deriveStatusContrastInputs()

type Row = {
  surface: Surface
  role: Role
  panel: RGB
  fillComposited: RGB
  fillAlpha: number
  lineOutsideComposited: RGB
  lineInsideComposited: RGB
  fgRgb: RGB
  ratios: {
    fillVsPanel: number
    fgVsFill: number
    lineOutsideVsPanel: number
    lineInsideVsFill: number
  }
  verdicts: {
    fillVsPanel: 'pass' | 'below-minimum'
    fgVsFill: 'pass' | 'below-minimum'
    lineOutsideVsPanel: 'pass' | 'below-minimum'
    lineInsideVsFill: 'pass' | 'below-minimum'
  }
}

const rows: Row[] = []

for (const surface of Object.keys(SURFACES) as Surface[]) {
  const { panel, roles } = SURFACES[surface]
  for (const role of Object.keys(roles) as Role[]) {
    const t = roles[role]
    const fgRgb = t.fg
    const fillBase = t.fill
    const lineBase = t.line
    const fillComposited = compositeSourceOver(fillBase, t.fillAlpha, panel)
    const lineOutsideComposited = compositeSourceOver(lineBase, t.lineAlpha, panel)
    const lineInsideComposited = compositeSourceOver(lineBase, t.lineAlpha, fillComposited)

    const lumPanel = relativeLuminanceWCAG(panel.r, panel.g, panel.b)
    const lumFill = relativeLuminanceWCAG(fillComposited.r, fillComposited.g, fillComposited.b)
    const lumFg = relativeLuminanceWCAG(fgRgb.r, fgRgb.g, fgRgb.b)
    const lumLineOutside = relativeLuminanceWCAG(lineOutsideComposited.r, lineOutsideComposited.g, lineOutsideComposited.b)
    const lumLineInside = relativeLuminanceWCAG(lineInsideComposited.r, lineInsideComposited.g, lineInsideComposited.b)

    const fillVsPanel = contrastRatio(lumFill, lumPanel)
    const fgVsFill = contrastRatio(lumFg, lumFill)
    const lineOutsideVsPanel = contrastRatio(lumLineOutside, lumPanel)
    const lineInsideVsFill = contrastRatio(lumLineInside, lumFill)

    rows.push({
      surface,
      role,
      panel,
      fillComposited,
      fillAlpha: t.fillAlpha,
      lineOutsideComposited,
      lineInsideComposited,
      fgRgb,
      ratios: {
        fillVsPanel: Number(fillVsPanel.toFixed(3)),
        fgVsFill: Number(fgVsFill.toFixed(3)),
        lineOutsideVsPanel: Number(lineOutsideVsPanel.toFixed(3)),
        lineInsideVsFill: Number(lineInsideVsFill.toFixed(3)),
      },
      verdicts: {
        fillVsPanel: verdictAgainstPublishedMinimum(fillVsPanel, 'non-text'),
        fgVsFill: verdictAgainstPublishedMinimum(fgVsFill, 'text'),
        lineOutsideVsPanel: verdictAgainstPublishedMinimum(lineOutsideVsPanel, 'non-text'),
        lineInsideVsFill: verdictAgainstPublishedMinimum(lineInsideVsFill, 'non-text'),
      },
    })
  }
}

rows.sort((a, b) => (a.surface + a.role).localeCompare(b.surface + b.role))

const outPath = path.join(process.cwd(), '.planning/baselines/status-contrast.json')
writeFileSync(outPath, JSON.stringify(rows, null, 2) + '\n')
console.log(`wrote ${rows.length} rows to ${outPath}`)
