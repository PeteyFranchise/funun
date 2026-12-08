// ─── The sentinel, and the truth table it depends on ─────────────────────
//
// D-9 (42.1-CONTEXT.md): override a canonical variable with a sentinel
// value present in neither palette, render `bg-d9sf` from the REAL
// compiled stylesheet, and assert the computed background IS the
// sentinel. A generic "changing a variable changes a border" test would
// already pass today through `--border`'s 506 consumers, proving nothing
// about the new seam -- that would be the fifth structurally-green check
// designed in from the start (42.1-CONTEXT.md D-9).
//
// THIS FILE DOES NOT FLIP ANY TOKEN. The characterisation arms below
// assert the island state that is TRUE TODAY: `bg-d9sf` is literal hex and
// does not read `--panel-rgb` (or any variable). They are named for what
// they check, not for the intent ("the seam is not wired yet" would be too
// wide -- 42.1-RESEARCH.md Pitfall 7). They are EXPECTED TO FLIP when a
// later plan in this phase wires the d9 Tailwind tokens to the channel-
// triplet form (42.1-RESEARCH.md §3.4). When that plan lands, this file's
// characterisation arms must be updated in the same change -- a red suite
// here after that point means the flip did not happen, not that this file
// is stale.
//
// Before anything here was committed, the positive form of the sentinel
// arm was written and RUN. It failed with the received value
// `rgb(26, 24, 21)` -- the literal `#1a1815` palette colour, not a compile
// error, an empty document, or a selector typo. That verbatim output is
// recorded in 42.1-01-SUMMARY.md. Only after that failure was confirmed to
// be for the right reason was this file inverted into the committed,
// true-today form below.

import fs from 'node:fs'
import path from 'node:path'
import { readdirSync, statSync } from 'node:fs'
import {
  compileRealStylesheet,
  cssClassSelector,
  emitsSlashVariant,
} from '@/lib/tailwind-guard/compiled-selectors'
import { buildComputedStyleDocument } from '@/lib/tailwind-guard/computed-style'

jest.setTimeout(30000)

const ROOT = path.join(__dirname, '..')
const GLOBALS_CSS_PATH = path.join(ROOT, 'app', 'globals.css')

// The variable name 42.1-RESEARCH.md §3.4 recommends `bg-d9sf` move to
// consuming: `d9sf: 'rgb(var(--panel-rgb) / <alpha-value>)'`. Named here so
// the next reader can grep for exactly what this file will watch flip.
const CANONICAL_PANEL_VAR = '--panel-rgb'
const SENTINEL_TRIPLET = '1 2 3'
const SENTINEL_RGB = 'rgb(1, 2, 3)'

/** Builds a document with `utilityClass` rendered on a descendant of an
 *  ancestor carrying the sentinel override on `CANONICAL_PANEL_VAR`, and
 *  reports whether the sentinel reached the utility's computed
 *  background. This is "the sentinel checker" the must-fail partner below
 *  exercises directly. */
function sentinelReachesUtility(css: string, utilityClass: string): { reached: boolean; computed: string } {
  const markup = `<!doctype html><html><body>
    <div id="ancestor" style="${CANONICAL_PANEL_VAR}: ${SENTINEL_TRIPLET}">
      <div id="target" class="${utilityClass}"></div>
    </div>
  </body></html>`
  const doc = buildComputedStyleDocument(css, markup)
  const computed = doc.getComputedProperty('#target', 'background-color')
  return { reached: computed === SENTINEL_RGB, computed }
}

describe('token seam -- the sentinel, against the real compiled stylesheet', () => {
  it('[characterization, TRUE TODAY -- flips when bg-d9sf is wired to --panel-rgb] a sentinel on --panel-rgb does NOT reach bg-d9sf; its computed background is still the literal palette hex', async () => {
    const css = await compileRealStylesheet()
    const { reached, computed } = sentinelReachesUtility(css, 'bg-d9sf')
    expect(reached).toBe(false)
    // #1a1815 == rgb(26, 24, 21) -- today's literal d9sf hex, unchanged.
    expect(computed).toBe('rgb(26, 24, 21)')
  })

  it('[characterization, TRUE TODAY] an unrelated token (bg-d9bg) in the same document is also literal -- the whole island moved together, not just one class', async () => {
    const css = await compileRealStylesheet()
    const { reached, computed } = sentinelReachesUtility(css, 'bg-d9bg')
    expect(reached).toBe(false)
    // #0e0d0b == rgb(14, 13, 11) -- today's literal d9bg hex, unchanged.
    expect(computed).toBe('rgb(14, 13, 11)')
  })

  it('[MUST-FAIL partner, permanent] the sentinel checker reports failure when the consuming rule is removed entirely', () => {
    // A deliberately broken stylesheet: the variable exists at :root, but
    // no rule consumes it for .bg-d9sf at all. Models
    // __tests__/tailwind-compiled-output.test.ts:66-76, which proves its
    // check can fail by handing it a config that cannot see the Playbook
    // source. This arm proves the sentinel checker can still report
    // failure after the characterisation arms above start asserting a
    // stable (today-true) state.
    const brokenCss = `:root { ${CANONICAL_PANEL_VAR}: 26 24 21; }`
    const { reached, computed } = sentinelReachesUtility(brokenCss, 'bg-d9sf')
    expect(reached).toBe(false)
    expect(computed).not.toBe(SENTINEL_RGB)
  })
})

describe('the real compiled stylesheet -- artifact arms', () => {
  it('[MUST SUCCEED] the artifact is real: length is above a floor, and a known high-entropy selector is present', async () => {
    const css = await compileRealStylesheet()
    // A floor, never an exact byte count -- later waves in this phase add
    // to this stylesheet, and an exact-byte assertion would break on
    // every one of them for no reason related to this check's purpose.
    expect(css.length).toBeGreaterThan(50_000)
    expect(css).toContain(cssClassSelector('min-w-[560px]'))
  })

  it('[MUST SUCCEED] the :root hairline declaration survives compilation verbatim', async () => {
    const css = await compileRealStylesheet()
    expect(css).toContain('--border: rgba(255, 255, 255, 0.08);')
  })

  it('[MUST SUCCEED] the dormant .d9-room.light block survives compilation', async () => {
    const css = await compileRealStylesheet()
    expect(css).toContain('.d9-room.light {')
  })

  it('[MUST FAIL (negative)] the dark .d9-room block does NOT survive compilation, while the same string is present in the source file', async () => {
    // 42.1-RESEARCH.md §1.3: __tests__/d9-token-scope.test.ts passes 8 of
    // 8 asserting these blocks exist in SOURCE. Both statements below are
    // true of the file; only one is true of the build. Proving both
    // halves in the same test is what retires a source-text lock as
    // behavioural evidence.
    const source = fs.readFileSync(GLOBALS_CSS_PATH, 'utf8')
    expect(source).toContain('.d9-room {')

    const compiled = await compileRealStylesheet()
    expect(compiled).not.toContain('.d9-room {')
  })

  it('[MUST SUCCEED] the room wrapper is applied nowhere -- verified at zero, search space stated', () => {
    // Search space: every tracked file under app/, components/ and lib/,
    // any extension -- not just .ts/.tsx/.css. An absence claim with no
    // stated search space is how this repository has twice been wrong
    // (42.1-CONTEXT.md). This walker deliberately does not filter by
    // extension for that reason.
    const SCAN_DIRS = ['app', 'components', 'lib']
    function walk(dir: string, out: string[] = []): string[] {
      for (const entry of readdirSync(dir)) {
        if (entry === 'node_modules' || entry.startsWith('.')) continue
        const full = path.join(dir, entry)
        if (statSync(full).isDirectory()) walk(full, out)
        else out.push(full)
      }
      return out
    }
    // Comments stripped before searching -- unlike
    // palette-single-source.test.ts's retired-value scan (which deliberately
    // keeps comments because naming a retired value in prose is itself a
    // stale claim), THIS check asks whether the wrapper is APPLIED, so a doc
    // comment naming `.d9-room` to describe what it is (as this very test
    // suite's own lib module does) is not a consumer and must not count as
    // one. Line-based approximation, stated as such.
    function stripComments(text: string): string {
      return text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')
    }
    const files = SCAN_DIRS.flatMap(d => walk(path.join(ROOT, d)))
    expect(files.length).toBeGreaterThan(200) // non-vacuity

    const offenders: string[] = []
    for (const file of files) {
      const rel = path.relative(ROOT, file)
      // app/globals.css is the DEFINITION site; everything else would be a
      // CONSUMER, which is what this arm is checking is absent.
      if (rel === path.join('app', 'globals.css')) continue
      const raw = fs.readFileSync(file, 'utf8')
      if (stripComments(raw).includes('d9-room')) offenders.push(rel)
    }
    expect(offenders).toEqual([])
  })
})

describe('emitsSlashVariant -- the slash-opacity emission predicate, truth table', () => {
  // Six rows, measured in this checkout (42.1-RESEARCH.md §3.1/§3.2): four
  // forms emit a slash rule, two do not. A predicate that answered "emits"
  // for everything would fail two rows below; one that answered "absent"
  // for everything would fail four.
  const TRUTH_TABLE: Array<{ label: string; value: string; base: boolean; slash: boolean }> = [
    { label: 'channel triplet, alpha placeholder', value: 'rgb(var(--p) / <alpha-value>)', base: true, slash: true },
    { label: 'channel triplet, fixed decimal alpha', value: 'rgb(var(--p) / 0.11)', base: true, slash: true },
    { label: 'whole-colour variable reference', value: 'var(--border)', base: true, slash: false },
    {
      label: 'color-mix() expression',
      value: 'color-mix(in srgb, #ece6da 11%, transparent)',
      base: true,
      slash: false,
    },
    { label: 'plain hex', value: '#1a1815', base: true, slash: true },
    { label: 'rgba literal', value: 'rgba(255,255,255,.08)', base: true, slash: true },
  ]

  it.each(TRUTH_TABLE)('$label -> base: $base, slash: $slash', async ({ value, base, slash }) => {
    const result = await emitsSlashVariant(value, 'bg')
    expect(result).toEqual({ base, slash })
  })

  it('[non-vacuity] the truth table exercises both emitting and non-emitting outcomes, not all of one', () => {
    const slashResults = TRUTH_TABLE.map(r => r.slash)
    expect(slashResults.some(s => s === true)).toBe(true)
    expect(slashResults.some(s => s === false)).toBe(true)
  })
})
