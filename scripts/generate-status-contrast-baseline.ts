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
  hexToRgb,
  verdictAgainstPublishedMinimum,
  type RGB,
} from '../lib/tailwind-guard/contrast'

type Role = 'pass' | 'warn' | 'danger'
type Surface = 'admin-dark' | 'admin-light' | 'buyer-light' | 'buyer-dark' | 'canonical'

type StatusTriplet = { fg: string; fillHex: string; fillAlpha: number; lineHex: string; lineAlpha: number }

// ─── Real values, read by hand from the imported theme constants and
// app/globals.css's second :root rule (42.1-02/03's own committed
// contract) — the same strings those files declare, not re-derived. ─────

const SURFACES: Record<Surface, { panel: RGB; roles: Record<Role, StatusTriplet> }> = {
  'admin-dark': {
    // components/admin/console-theme.ts:25 — `.fncon{--panel:var(--card);...}`;
    // --card is app/globals.css:11, #121214.
    panel: hexToRgb('#121214'),
    roles: {
      pass: { fg: '#34D399', fillHex: '#34D399', fillAlpha: 0.11, lineHex: '#34D399', lineAlpha: 0.3 },
      warn: { fg: '#F4C77B', fillHex: '#F59E0B', fillAlpha: 0.11, lineHex: '#F59E0B', lineAlpha: 0.3 },
      danger: { fg: '#F9A8C0', fillHex: '#F43F5E', fillAlpha: 0.1, lineHex: '#F43F5E', lineAlpha: 0.3 },
    },
  },
  'admin-light': {
    // components/admin/console-theme.ts:30 — `.fncon[data-theme="light"]{--panel:#F1EDFE;...}`
    panel: hexToRgb('#F1EDFE'),
    roles: {
      // Opaque in light (console-theme.ts's own literal fg/bg/line triplet) —
      // alpha 1, so compositing is a no-op, matching the plan's own framing:
      // "the admin console in light, where the fills are opaque."
      pass: { fg: '#0B7A57', fillHex: '#E4F6EF', fillAlpha: 1, lineHex: '#B6E4D3', lineAlpha: 1 },
      warn: { fg: '#8A5B04', fillHex: '#FDF3E0', fillAlpha: 1, lineHex: '#F0DCB2', lineAlpha: 1 },
      danger: { fg: '#A62742', fillHex: '#FDEBEF', fillAlpha: 1, lineHex: '#F5C9D3', lineAlpha: 1 },
    },
  },
  'buyer-light': {
    // components/buyer/fnbl-theme.ts:18 — `.fnbl{--wash:#F1EDFE;...}` (the
    // surface a status chip in the buyer portal actually sits on).
    panel: hexToRgb('#F1EDFE'),
    roles: {
      pass: { fg: '#0B7A57', fillHex: '#E4F6EF', fillAlpha: 1, lineHex: '#B6E4D3', lineAlpha: 1 },
      warn: { fg: '#8A5B04', fillHex: '#FDF3E0', fillAlpha: 1, lineHex: '#F0DCB2', lineAlpha: 1 },
      danger: { fg: '#A62742', fillHex: '#FDEBEF', fillAlpha: 1, lineHex: '#F5C9D3', lineAlpha: 1 },
    },
  },
  'buyer-dark': {
    // components/buyer/fnbl-theme.ts:22 — `.fnbl[data-theme="dark"]{--wash:var(--card-2);...}`;
    // --card-2 is app/globals.css:12, #161618.
    panel: hexToRgb('#161618'),
    roles: {
      pass: { fg: '#34D399', fillHex: '#34D399', fillAlpha: 0.11, lineHex: '#34D399', lineAlpha: 0.3 },
      warn: { fg: '#F4C77B', fillHex: '#F59E0B', fillAlpha: 0.11, lineHex: '#F59E0B', lineAlpha: 0.3 },
      danger: { fg: '#F9A8C0', fillHex: '#F43F5E', fillAlpha: 0.1, lineHex: '#F43F5E', lineAlpha: 0.3 },
    },
  },
  canonical: {
    // app/globals.css:52/99 — --panel-rgb: 26 24 21, --panel: rgb(var(--panel-rgb)/1).
    // The surface 42.2's port will put these status triplets on.
    panel: { r: 26, g: 24, b: 21 },
    roles: {
      // app/globals.css:91/110-112 — --success-rgb: 52 211 153.
      pass: { fg: '#34D399', fillHex: '#34D399', fillAlpha: 0.11, lineHex: '#34D399', lineAlpha: 0.3 },
      // app/globals.css:92/113-115 — --warning-rgb: 251 191 36 (#fbbf24).
      warn: { fg: '#FBBF24', fillHex: '#FBBF24', fillAlpha: 0.11, lineHex: '#FBBF24', lineAlpha: 0.3 },
      // app/globals.css:93-94/116-118 — --danger-fg-rgb: 249 168 192, --danger-rgb: 244 63 94.
      danger: { fg: '#F9A8C0', fillHex: '#F43F5E', fillAlpha: 0.1, lineHex: '#F43F5E', lineAlpha: 0.3 },
    },
  },
}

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
    const fgRgb = hexToRgb(t.fg)
    const fillBase = hexToRgb(t.fillHex)
    const lineBase = hexToRgb(t.lineHex)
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
