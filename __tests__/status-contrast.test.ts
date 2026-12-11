// ─── Status values at their real surface, in WCAG terms (42.1-04, Task 3) ─
// ENTIRELY pure: `lib/tailwind-guard/contrast.ts` imports no jsdom, and
// every row this file asserts against was pre-resolved by
// `scripts/generate-status-contrast-baseline.ts` (a standalone Node
// program, committed, never re-run casually — see that script's own
// header on 42.1-03's near-miss) and committed to
// `.planning/baselines/status-contrast.json`. Per this wave's AMENDED
// banner: "pure Node functions prove alpha compositing, sRGB
// linearisation, relative luminance, contrast ratios and threshold
// comparisons" — this file is exactly that, and nothing here opens a
// jsdom document.

import { readFileSync } from 'fs'
import path from 'path'
import {
  bt709LumaPercent,
  relativeLuminanceWCAGPercent,
  relativeLuminanceWCAG,
  contrastRatio,
  compositeSourceOver,
  colorsDiffer,
  hexToRgb,
  verdictAgainstPublishedMinimum,
  verdictUnderBothThresholds,
  parseComputedColor,
  WCAG_2_0_THRESHOLD,
  WCAG_ERRATA_THRESHOLD,
} from '../lib/tailwind-guard/contrast'

type Row = {
  surface: string
  role: 'pass' | 'warn' | 'danger'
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
const baseline: Row[] = JSON.parse(readFileSync(BASELINE_PATH, 'utf8'))

// Phase 42's five published numbers, reproduced here as committed DATA —
// never a threshold. 42-LIGHT-CHIP-TEST.md's own Method section and
// .planning/deliberations/2026-12-05-d9-becomes-the-app-palette.md:291-296.
const DISCRIMINATOR_HEXES: { name: string; hex: string; bt709: number; wcag: number }[] = [
  { name: 'playback', hex: '#ff9a3c', bt709: 66.2, wcag: 44.7 },
  { name: 'money', hex: '#F59E0B', bt709: 65.1, wcag: 43.9 },
  { name: 'warn', hex: '#fbbf24', bt709: 75.5, wcag: 57.9 },
  { name: 'earnings', hex: '#2dd4bf', bt709: 68.6, wcag: 51.4 },
  { name: 'pass', hex: '#34d399', bt709: 67.8, wcag: 49.6 },
]

describe('the two luminance methods are different functions (discriminator, non-vacuity)', () => {
  it('BT.709 reproduces Phase 42\'s published numbers AND the WCAG function reproduces the numbers that document quotes for the SAME inputs, in one run', () => {
    for (const row of DISCRIMINATOR_HEXES) {
      const { r, g, b } = hexToRgb(row.hex)
      const bt709 = bt709LumaPercent(r, g, b)
      const wcag = relativeLuminanceWCAGPercent(r, g, b)
      expect(Number(bt709.toFixed(1))).toBe(row.bt709)
      expect(Number(wcag.toFixed(1))).toBe(row.wcag)
      // The pairing that makes this a discriminator, not two separate
      // coincidences: for every one of the five, the two methods disagree.
      expect(bt709).not.toBeCloseTo(wcag, 0)
    }
  })
})

describe('the linearisation threshold constant cannot change a verdict', () => {
  it('every row in the committed baseline yields the same pass/below-minimum verdict under WCAG 2.0 (0.03928) and the errata constant (0.04045)', () => {
    expect(WCAG_2_0_THRESHOLD).toBe(0.03928)
    expect(WCAG_ERRATA_THRESHOLD).toBe(0.04045)
    const disagreements: string[] = []
    for (const row of baseline) {
      const fillResult = verdictUnderBothThresholds(row.fillComposited, row.panel, 'non-text')
      const fgResult = verdictUnderBothThresholds(row.fgRgb, row.fillComposited, 'text')
      if (!fillResult.agree) disagreements.push(`${row.surface}/${row.role} fillVsPanel: ${JSON.stringify(fillResult)}`)
      if (!fgResult.agree) disagreements.push(`${row.surface}/${row.role} fgVsFill: ${JSON.stringify(fgResult)}`)
    }
    expect(disagreements).toEqual([])
  })

  it('for the accent pair specifically, the two constants agree to six decimal places (measured before this plan was written)', () => {
    const people = hexToRgb('#3cc8ff')
    const pass = hexToRgb('#34d399')
    const lumPeopleA = relativeLuminanceWCAG(people.r, people.g, people.b, WCAG_2_0_THRESHOLD)
    const lumPeopleB = relativeLuminanceWCAG(people.r, people.g, people.b, WCAG_ERRATA_THRESHOLD)
    const lumPassA = relativeLuminanceWCAG(pass.r, pass.g, pass.b, WCAG_2_0_THRESHOLD)
    const lumPassB = relativeLuminanceWCAG(pass.r, pass.g, pass.b, WCAG_ERRATA_THRESHOLD)
    const ratioA = contrastRatio(lumPeopleA, lumPassA)
    const ratioB = contrastRatio(lumPeopleB, lumPassB)
    expect(Math.abs(ratioA - ratioB)).toBeLessThan(0.000001)
  })
})

describe('compositing produces neither input (non-vacuity)', () => {
  it('a translucent fill composited over its panel equals neither the fill nor the panel', () => {
    for (const row of baseline) {
      if (row.fillAlpha >= 1) continue // opaque rows (admin/buyer light) have nothing to prove here
      expect(colorsDiffer(row.fillComposited, row.panel, 0)).toBe(true)
    }
  })

  it('compositing refuses an out-of-range alpha (must-fail partner)', () => {
    expect(() => compositeSourceOver({ r: 1, g: 2, b: 3 }, 1.5, { r: 0, g: 0, b: 0 })).toThrow(/alpha must be in/)
    expect(() => compositeSourceOver({ r: 1, g: 2, b: 3 }, -0.1, { r: 0, g: 0, b: 0 })).toThrow(/alpha must be in/)
  })
})

describe('the baseline reproduces, and every entry carries a non-null ratio', () => {
  it('the committed baseline has at least the five surfaces x three roles this plan measured', () => {
    expect(baseline.length).toBeGreaterThanOrEqual(15)
    for (const row of baseline) {
      expect(row.ratios.fillVsPanel).toBeGreaterThan(0)
      expect(row.ratios.fgVsFill).toBeGreaterThan(0)
      expect(row.ratios.lineOutsideVsPanel).toBeGreaterThan(0)
      expect(row.ratios.lineInsideVsFill).toBeGreaterThan(0)
    }
  })

  it('recomputing a sample row from the raw colours reproduces its committed ratio', () => {
    const row = baseline.find(r => r.surface === 'admin-dark' && r.role === 'pass')!
    const lumFill = relativeLuminanceWCAG(row.fillComposited.r, row.fillComposited.g, row.fillComposited.b)
    const lumPanel = relativeLuminanceWCAG(row.panel.r, row.panel.g, row.panel.b)
    expect(Number(contrastRatio(lumFill, lumPanel).toFixed(3))).toBe(row.ratios.fillVsPanel)
  })
})

describe('every panel\'s committed number matches a literal re-check against app/globals.css (the LIVE resolution proof lives in status-contrast-source.test.ts)', () => {
  it('the canonical surface\'s panel equals the committed canonical --panel-rgb triplet (app/globals.css:52)', () => {
    const row = baseline.find(r => r.surface === 'canonical' && r.role === 'pass')!
    expect(row.panel).toEqual({ r: 26, g: 24, b: 21 })
  })
})

describe('every composited fill is distinguishable from its panel (the gate)', () => {
  it('for every row, the composited fill differs from the panel beyond tolerance', () => {
    const invisible: string[] = []
    for (const row of baseline) {
      if (!colorsDiffer(row.fillComposited, row.panel, 1)) invisible.push(`${row.surface}/${row.role}`)
    }
    expect(invisible).toEqual([])
  })
})

describe('the three roles do not composite to one another (the gate)', () => {
  it('within each surface, pass/warn/danger composited fills are pairwise distinct', () => {
    const surfaces = [...new Set(baseline.map(r => r.surface))]
    const collisions: string[] = []
    for (const surface of surfaces) {
      const rows = baseline.filter(r => r.surface === surface)
      for (let i = 0; i < rows.length; i++) {
        for (let j = i + 1; j < rows.length; j++) {
          if (!colorsDiffer(rows[i].fillComposited, rows[j].fillComposited, 1)) {
            collisions.push(`${surface}: ${rows[i].role} == ${rows[j].role}`)
          }
        }
      }
    }
    expect(collisions).toEqual([])
  })
})

describe('the comparator can report below-minimum (must-fail partner)', () => {
  it('a known low-contrast pair reports below-minimum, not pass', () => {
    const lowContrastFg = hexToRgb('#34d399')
    const lowContrastBg = hexToRgb('#161618')
    // A translucent fill at 11% over a near-black panel, same shape as the
    // real admin/buyer dark rows — deliberately low, to prove the verdict
    // column can say something other than "pass."
    const composited = compositeSourceOver(lowContrastFg, 0.11, lowContrastBg)
    const lum1 = relativeLuminanceWCAG(composited.r, composited.g, composited.b)
    const lum2 = relativeLuminanceWCAG(lowContrastBg.r, lowContrastBg.g, lowContrastBg.b)
    const ratio = contrastRatio(lum1, lum2)
    expect(verdictAgainstPublishedMinimum(ratio, 'non-text')).toBe('below-minimum')
  })

  it('a known high-contrast pair reports pass (the must-succeed partner to the row above)', () => {
    const fg = hexToRgb('#ffffff')
    const bg = hexToRgb('#000000')
    const lum1 = relativeLuminanceWCAG(fg.r, fg.g, fg.b)
    const lum2 = relativeLuminanceWCAG(bg.r, bg.g, bg.b)
    expect(verdictAgainstPublishedMinimum(contrastRatio(lum1, lum2), 'text')).toBe('pass')
  })
})

describe('parseComputedColor refuses an unresolved input', () => {
  it('parses a resolved rgb()/rgba() string', () => {
    expect(parseComputedColor('rgb(26, 24, 21)')).toEqual({ rgb: { r: 26, g: 24, b: 21 }, alpha: 1 })
    expect(parseComputedColor('rgba(26, 24, 21, 0.11)')).toEqual({ rgb: { r: 26, g: 24, b: 21 }, alpha: 0.11 })
  })
  it('throws on an unsubstituted var() string rather than a false pass', () => {
    expect(() => parseComputedColor('rgb(var(--panel-rgb) / 1)')).toThrow()
  })
})

describe('the accent pair is formally indistinguishable (the finding)', () => {
  it('people (#3cc8ff) vs pass (#34d399): the WCAG ratio is below the published 3:1 non-text minimum', () => {
    const people = hexToRgb('#3cc8ff')
    const pass = hexToRgb('#34d399')
    const ratio = contrastRatio(
      relativeLuminanceWCAG(people.r, people.g, people.b),
      relativeLuminanceWCAG(pass.r, pass.g, pass.b)
    )
    expect(Number(ratio.toFixed(3))).toBe(1.002)
    expect(verdictAgainstPublishedMinimum(ratio, 'non-text')).toBe('below-minimum')
  })

  it('earnings (#2dd4bf) vs pass (#34d399): same class, measured separately', () => {
    const earnings = hexToRgb('#2dd4bf')
    const pass = hexToRgb('#34d399')
    const ratio = contrastRatio(
      relativeLuminanceWCAG(earnings.r, earnings.g, earnings.b),
      relativeLuminanceWCAG(pass.r, pass.g, pass.b)
    )
    expect(Number(ratio.toFixed(3))).toBe(1.033)
    expect(verdictAgainstPublishedMinimum(ratio, 'non-text')).toBe('below-minimum')
  })
})

describe('every pairing site carries a non-colour cue', () => {
  const CUE_BASELINE_PATH = path.join(process.cwd(), '.planning/baselines/accent-cue-sites.json')
  const cueBaseline = JSON.parse(readFileSync(CUE_BASELINE_PATH, 'utf8')) as {
    searchSpace: string
    sites: { file: string; cue: { kind: string; verified: string } }[]
    fixtures: { colourOnlyMustFail: string; labeledMustSucceed: string }
  }

  it('the search space is stated, and is non-empty (non-vacuity: the enumeration is not empty, floor not a remembered count)', () => {
    expect(cueBaseline.searchSpace.length).toBeGreaterThan(0)
    expect(cueBaseline.sites.length).toBeGreaterThan(2) // a floor, not the measured 5 — the population will move
  })

  it('each enumerated site carries a non-colour cue (label, accessible name, glyph or shape) and is recorded clean', () => {
    for (const site of cueBaseline.sites) {
      expect(['text-label', 'rail-chip-label', 'accessible-name', 'glyph', 'shape']).toContain(site.cue.kind)
      expect(site.cue.verified).toBe('clean')
    }
  })

  it('each enumerated site file actually exists and actually contains "d9ac2" (the enumeration is not invented)', () => {
    for (const site of cueBaseline.sites) {
      const full = path.join(process.cwd(), site.file)
      const content = readFileSync(full, 'utf8')
      expect(content).toContain('d9ac2')
    }
  })
})

describe('a colour-only pairing is a violation; the same fixture with a label is not (must-fail partner)', () => {
  // A minimal, decidable fixture-level predicate for "does this pairing
  // carry a non-colour cue": true if the markup contains visible text
  // content beyond the two colour-bearing elements, or an aria-label.
  function hasNonColourCue(html: string): boolean {
    const hasAriaLabel = /aria-label="[^"]+"/.test(html)
    const hasVisibleText = />[^<>]*[A-Za-z][^<>]*</.test(html)
    return hasAriaLabel || hasVisibleText
  }

  it('a colour-only fixture (two empty spans, differentiated only by background-color) is reported a violation', () => {
    const colourOnlyFixture = '<span class="bg-d9ac2"></span><span class="bg-emerald-400"></span>'
    expect(hasNonColourCue(colourOnlyFixture)).toBe(false)
  })

  it('the same fixture with a label added passes', () => {
    const labeledFixture = '<span class="bg-d9ac2" aria-label="Collaborator">Ada</span><span class="bg-emerald-400">Live</span>'
    expect(hasNonColourCue(labeledFixture)).toBe(true)
  })
})
