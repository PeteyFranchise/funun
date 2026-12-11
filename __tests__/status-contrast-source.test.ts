// ─── The status-chip contrast baseline resolves through the real theme
// sources, not a frozen copy (42.1-08, gap closure — 42.1-VERIFICATION.md
// gaps[0]) ────────────────────────────────────────────────────────────
//
// This suite imports `deriveStatusContrastInputs` from
// `lib/tailwind-guard/status-contrast-source.ts`, which parses
// `ADMIN_CONSOLE_CSS`, `FNBL_CSS` and `app/globals.css` LIVE — exactly the
// same theme constants `token-scope.ts` and `route-policies.ts` already
// import into Jest-loaded tests. No jsdom, no `computed-style.ts`. A
// colour edit in any of the three real source files changes what this
// suite reads, which the "reproduces the committed baseline" test below
// catches by name — see its must-fail-partner demonstration in the
// SUMMARY.

import { readFileSync } from 'fs'
import path from 'path'
import {
  deriveStatusContrastInputs,
  resolveColorValue,
  extractRuleBody,
  type Surface,
  type Role,
} from '../lib/tailwind-guard/status-contrast-source'
import { compositeSourceOver, relativeLuminanceWCAG, contrastRatio, verdictAgainstPublishedMinimum } from '../lib/tailwind-guard/contrast'

type Row = {
  surface: Surface
  role: Role
  panel: { r: number; g: number; b: number }
  fillComposited: { r: number; g: number; b: number }
  fillAlpha: number
  lineOutsideComposited: { r: number; g: number; b: number }
  lineInsideComposited: { r: number; g: number; b: number }
  fgRgb: { r: number; g: number; b: number }
  ratios: { fillVsPanel: number; fgVsFill: number; lineOutsideVsPanel: number; lineInsideVsFill: number }
  verdicts: Record<'fillVsPanel' | 'fgVsFill' | 'lineOutsideVsPanel' | 'lineInsideVsFill', 'pass' | 'below-minimum'>
}

const BASELINE_PATH = path.join(process.cwd(), '.planning/baselines/status-contrast.json')
const committedBaseline: Row[] = JSON.parse(readFileSync(BASELINE_PATH, 'utf8'))

/** Reproduces `scripts/generate-status-contrast-baseline.ts`'s exact row
 * computation, over whatever `SURFACES` it is handed — the live-parsed
 * surfaces by default, or a synthetic override for a must-fail-partner
 * test. Kept in this test file (not the generator) because the generator
 * is a run-once, committed-output script per its own header; this suite
 * needs to run the SAME maths every test run, against whatever the live
 * sources currently say. */
function computeRows(surfaces: ReturnType<typeof deriveStatusContrastInputs>): Row[] {
  const rows: Row[] = []
  for (const surface of Object.keys(surfaces) as Surface[]) {
    const { panel, roles } = surfaces[surface]
    for (const role of Object.keys(roles) as Role[]) {
      const t = roles[role]
      const fillComposited = compositeSourceOver(t.fill, t.fillAlpha, panel)
      const lineOutsideComposited = compositeSourceOver(t.line, t.lineAlpha, panel)
      const lineInsideComposited = compositeSourceOver(t.line, t.lineAlpha, fillComposited)

      const lumPanel = relativeLuminanceWCAG(panel.r, panel.g, panel.b)
      const lumFill = relativeLuminanceWCAG(fillComposited.r, fillComposited.g, fillComposited.b)
      const lumFg = relativeLuminanceWCAG(t.fg.r, t.fg.g, t.fg.b)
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
        fgRgb: t.fg,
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
  return rows
}

describe('the committed status-contrast baseline resolves through the live theme sources, not a frozen copy', () => {
  it('MUST SUCCEED: re-deriving every row from the real ADMIN_CONSOLE_CSS/FNBL_CSS/app-globals.css sources today reproduces the committed baseline exactly', () => {
    const liveRows = computeRows(deriveStatusContrastInputs())
    expect(liveRows).toEqual(committedBaseline)
  })

  it('MUST FAIL (must-fail partner): a mutated admin-dark --green-fg changes the live-derived row and no longer matches the committed baseline', () => {
    // A synthetic override of the exact shape ADMIN_CONSOLE_CSS declares,
    // with --green-fg's real #34D399 replaced — the console-theme.ts
    // mutation this gap's reproduction cites, applied to a string this
    // test owns rather than editing the real file on disk.
    const mutatedAdminCss =
      '.fncon{--ground:var(--bg);--panel:var(--card);--panel-2:var(--card-2);--ink:#FFFFFF;--ink-2:var(--lav);--ink-3:var(--lav-dim);--border:rgba(255,255,255,.08);--border-2:rgba(255,255,255,.16);--indigo:#818CF8;--fuchsia:#D946EF;--grad:linear-gradient(105deg,#818CF8 0%,#D946EF 100%);--green-fg:#FF0000;--green-bg:rgba(52,211,153,.11);--green-line:rgba(52,211,153,.3);--amber-fg:#F4C77B;--amber-bg:rgba(245,158,11,.11);--amber-line:rgba(245,158,11,.3);--rose-fg:#F9A8C0;--rose-bg:rgba(244,63,94,.1);--rose-line:rgba(244,63,94,.3);}\n' +
      '.fncon[data-theme="light"]{--ground:#FFFFFF;--panel:#F1EDFE;--panel-2:#E7E1FC;--ink:#241A4D;--ink-2:#5F5885;--ink-3:#8B85AB;--border:#DED7FB;--border-2:#CFC5F7;--indigo:#6D5AE0;--fuchsia:#B22BC9;--grad:linear-gradient(105deg,#6D5AE0 0%,#B22BC9 100%);--green-fg:#0B7A57;--green-bg:#E4F6EF;--green-line:#B6E4D3;--amber-fg:#8A5B04;--amber-bg:#FDF3E0;--amber-line:#F0DCB2;--rose-fg:#A62742;--rose-bg:#FDEBEF;--rose-line:#F5C9D3;}\n'

    const mutatedInputs = deriveStatusContrastInputs({ adminConsoleCss: mutatedAdminCss })
    const mutatedRows = computeRows(mutatedInputs)
    expect(mutatedRows).not.toEqual(committedBaseline)

    const mutatedPassRow = mutatedRows.find(r => r.surface === 'admin-dark' && r.role === 'pass')!
    const committedPassRow = committedBaseline.find(r => r.surface === 'admin-dark' && r.role === 'pass')!
    expect(mutatedPassRow.fgRgb).not.toEqual(committedPassRow.fgRgb)
    expect(mutatedPassRow.fgRgb).toEqual({ r: 255, g: 0, b: 0 })
  })
})

describe('resolveColorValue fails loudly on an unresolvable reference, never defaults or skips (gap 1, requirement 1)', () => {
  it('throws on a var() reference to a name declared nowhere in the lookup chain', () => {
    expect(() => resolveColorValue('var(--totally-undeclared-name)', [new Map()])).toThrow(/could not resolve/)
  })

  it('throws on a value that is none of the recognised colour shapes, rather than returning a default', () => {
    expect(() => resolveColorValue('not-a-colour-at-all', [new Map()])).toThrow(/unrecognised colour value/)
  })

  it('throws on an rgb(var(--x) / alpha) form whose inner var() is unresolvable, rather than silently yielding 0,0,0', () => {
    expect(() => resolveColorValue('rgb(var(--nowhere-rgb) / 0.11)', [new Map()])).toThrow(/could not resolve/)
  })

  it('MUST SUCCEED (partner): the same shapes resolve correctly when the reference IS declared', () => {
    const lookup = new Map([['--success-rgb', '52 211 153']])
    expect(resolveColorValue('rgb(var(--success-rgb) / 0.11)', [lookup])).toEqual({ rgb: { r: 52, g: 211, b: 153 }, alpha: 0.11 })
  })
})

describe('extractRuleBody resolves var() indirection honestly (gap 1, requirement 1)', () => {
  it('admin-dark\'s panel really is var(--card), not a literal — the raw declaration before resolution', () => {
    const body = extractRuleBody('.fncon{--panel:var(--card);}', '.fncon')
    expect(body).toContain('var(--card)')
  })
})
