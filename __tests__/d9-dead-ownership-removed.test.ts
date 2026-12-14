// ─── D-8: `.d9-room` deletion, proved rather than asserted (42.1-06) ──────
// Structural arms only. Per the plan's AMENDED banner, anything that
// resolves a COMPUTED STYLE through jsdom lives in
// `scripts/verify-token-contract.ts`, never in a Jest file — Jest's CJS
// loader cannot load `lib/tailwind-guard/computed-style.ts`. The colour-
// unchanged proof for every class in Wave 2's committed baseline
// (`.planning/baselines/d9-computed-colour.json`) is that kind of check: it
// already lives in `scripts/verify-token-contract.ts`'s Group F
// (`resolveCensusColours`, imported from `lib/tailwind-guard/d9-colour-resolve.ts`,
// which itself imports `computed-style.ts`), was shipped by 42.1-03, and
// re-runs against the REAL, now-POST-DELETION `app/globals.css` and
// `tailwind.config.ts` every time `npm run verify:token-contract` runs —
// no new code was needed there; see this plan's SUMMARY for the verifier's
// own re-run output. This file covers the arms that do NOT need a DOM: the
// eleven-name absence enumeration, the wrapper-reachability arm (already
// shipped by `__tests__/token-seam.test.ts`'s reachability describe and
// `scripts/verify-token-contract.ts`'s own "applied nowhere" check — not
// duplicated here), the compiled-artifact text search, and the before/after
// compiled-artifact diff.

import { readFileSync, readdirSync, statSync } from 'fs'
import path from 'path'
import postcss from 'postcss'
import type { Config } from 'tailwindcss'
import realTailwindConfig from '../tailwind.config'
import { compileStylesheet, compileRealStylesheet, cssClassSelector } from '../lib/tailwind-guard/compiled-selectors'

jest.setTimeout(30000)

const ROOT = process.cwd()

// ─── (b) the eleven zero-consumer claims, re-measured now ────────────────
// Search space, stated: all tracked files of any extension under app/,
// components/ and lib/, excluding app/globals.css itself (where the block
// used to live) and the usual build/vcs noise directories. The dotted-
// prefix pattern catches raw CSS, arbitrary values, inline styles and
// template strings alike -- a utility-class pattern would not.
const ELEVEN_DELETED_PROPERTIES = [
  '--d9-bg',
  '--d9-sf',
  '--d9-ink',
  '--d9-mu',
  '--d9-ac',
  '--d9-ac2',
  '--d9-line',
  '--d9-radius-l',
  '--d9-radius-r',
  '--d9-wave-off',
  '--d9-wave-on',
] as const

const SEARCH_ROOTS = ['app', 'components', 'lib']
const EXCLUDE_DIRS = new Set(['node_modules', '.next', '.git'])
const EXCLUDED_FILE = path.join(ROOT, 'app/globals.css')

function walkAllFiles(dir: string, out: string[] = []): string[] {
  let entries: string[]
  try {
    entries = readdirSync(dir)
  } catch {
    return out
  }
  for (const entry of entries) {
    if (EXCLUDE_DIRS.has(entry) || entry.startsWith('.')) continue
    const full = path.join(dir, entry)
    let st: ReturnType<typeof statSync>
    try {
      st = statSync(full)
    } catch {
      continue
    }
    if (st.isDirectory()) walkAllFiles(full, out)
    else if (st.isFile() && full !== EXCLUDED_FILE) out.push(full)
  }
  return out
}

/** Finds every file in the given search space whose raw text contains
 * `needle` immediately followed by a non-word, non-hyphen character (or
 * end of content) -- so `--d9-ac` does not false-match inside `--d9-ac2`. */
function filesContainingProperty(needle: string): string[] {
  const pattern = new RegExp(escapeRegExp(needle) + '(?![\\w-])')
  const offenders: string[] = []
  for (const root of SEARCH_ROOTS) {
    for (const file of walkAllFiles(path.join(ROOT, root))) {
      const content = readFileSync(file, 'utf8')
      if (pattern.test(content)) offenders.push(path.relative(ROOT, file))
    }
  }
  return offenders
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

describe('D-8: the eleven deleted --d9-* custom properties have zero consumers, re-measured at deletion time', () => {
  it.each(ELEVEN_DELETED_PROPERTIES)('%s: zero consumers under app/, components/, lib/ (excluding app/globals.css)', name => {
    const offenders = filesContainingProperty(name)
    expect(offenders).toEqual([])
  })

  it('the pairing: the SAME enumerator, handed a property name that DOES have consumers (--border), returns non-empty -- an enumerator that has only ever returned zero is indistinguishable from a broken one', () => {
    const offenders = filesContainingProperty('--border')
    expect(offenders.length).toBeGreaterThan(0)
  })
})

// ─── (c)/(e) the compiled-artifact proofs ─────────────────────────────────

const BEFORE_GLOBALS_CSS = readFileSync(path.join(ROOT, '__tests__/fixtures/42.1-06-pre-deletion-globals.css'), 'utf8')

/** Multiset of rule signatures (ancestor at-rule context + the rule's own
 * selector/declarations), so two identical-looking rules nested under
 * different at-rules (e.g. two different `@media` blocks) are not
 * conflated, and so a rule appearing twice is counted twice rather than
 * collapsed to a Set. */
function ruleSignatures(css: string): Map<string, number> {
  const root = postcss.parse(css)
  const sigs = new Map<string, number>()
  root.walkRules(rule => {
    const ancestry: string[] = []
    let parent = rule.parent
    while (parent && parent.type !== 'root') {
      if (parent.type === 'atrule') {
        const at = parent as unknown as { name: string; params: string }
        ancestry.unshift(`@${at.name} ${at.params}`)
      }
      parent = parent.parent
    }
    const sig = [...ancestry, rule.toString()].join('\n')
    sigs.set(sig, (sigs.get(sig) ?? 0) + 1)
  })
  return sigs
}

type RuleDiff = { removed: string[]; added: string[] }

function diffCompiledRules(beforeCss: string, afterCss: string): RuleDiff {
  const beforeSigs = ruleSignatures(beforeCss)
  const afterSigs = ruleSignatures(afterCss)
  const removed: string[] = []
  const added: string[] = []
  for (const [sig, count] of beforeSigs) {
    const afterCount = afterSigs.get(sig) ?? 0
    if (afterCount < count) removed.push(...Array(count - afterCount).fill(sig))
  }
  for (const [sig, count] of afterSigs) {
    const beforeCount = beforeSigs.get(sig) ?? 0
    if (count > beforeCount) added.push(...Array(count - beforeCount).fill(sig))
  }
  return { removed, added }
}

describe('D-8: the only compiled delta is the removal of one rule', () => {
  let beforeCss: string
  let afterCss: string

  beforeAll(async () => {
    // "Before": the real config (today's, unaffected by the radius-key
    // deletion below -- see the sanity check in the next describe block)
    // against the FROZEN pre-deletion globals.css fixture. "After": the
    // real, live, post-deletion compileRealStylesheet() -- the actual
    // artifact the app ships today. Per the interface_context, the input
    // paths stay literal; no caller-supplied path reaches a file read.
    beforeCss = await compileStylesheet(BEFORE_GLOBALS_CSS, realTailwindConfig as Config, 'd9-dead-ownership-removed: before fixture')
    afterCss = await compileRealStylesheet()
  })

  it('sanity: the before and after source texts actually differ', () => {
    const liveGlobalsCss = readFileSync(path.join(ROOT, 'app/globals.css'), 'utf8')
    expect(BEFORE_GLOBALS_CSS).not.toEqual(liveGlobalsCss)
    expect(BEFORE_GLOBALS_CSS).toContain('.d9-room {')
    expect(BEFORE_GLOBALS_CSS).toContain('.d9-room.light {')
    expect(liveGlobalsCss).not.toContain('.d9-room')
  })

  // 42.2-01 Task 3 (D-7, DECIDED 2026-12-14): a second, intentional delta
  // now exists between this frozen fixture and today's live globals.css —
  // the second :root rule's panel-2/ink-3/border-2 channel triplets moved
  // from their 42.1 legacy-carry values to D-7's decided warm values
  // (CODEX-RESPONSE-261214-d7-warm-steps.md). Because postcss's rule
  // signature is the WHOLE rule text, that one-role-triplet-level change
  // surfaces here as "the entire second :root rule's signature changed" —
  // one removed (the old text), one added (the new text), alongside the
  // pre-existing, unrelated .d9-room.light removal. Named explicitly
  // rather than loosening the assertion to "something changed": a widening
  // match here would stop catching a THIRD, unexpected rule-level drift.
  it('exactly two rules differ from the frozen fixture — the dormant .d9-room.light removal (42.1-06, D-8) and the second :root rule\'s D-7 value update (42.2-01) — and nothing else', () => {
    const diff = diffCompiledRules(beforeCss, afterCss)
    expect(diff.removed).toHaveLength(2)
    expect(diff.added).toHaveLength(1)

    const d9RoomLightRemoval = diff.removed.find(r => r.includes('.d9-room.light'))
    expect(d9RoomLightRemoval).toBeDefined()
    expect(d9RoomLightRemoval).toContain('--d9-bg: #f6f4f0')

    const oldSecondRoot = diff.removed.find(r => r !== d9RoomLightRemoval)
    expect(oldSecondRoot).toBeDefined()
    expect(oldSecondRoot).toContain(':root')
    // the OLD (pre-D-7) legacy-carry values, confirming the removed
    // signature is genuinely the stale one, not a false match
    expect(oldSecondRoot).toContain('--panel-2-rgb: 22 22 24')
    expect(oldSecondRoot).toContain('--ink-3-rgb: 139 139 151')
    expect(oldSecondRoot).toContain('--border-2-rgb: 255 255 255')

    const newSecondRoot = diff.added[0]
    expect(newSecondRoot).toContain(':root')
    // the NEW (D-7 decided) values, confirming the added signature is the
    // live one, not a coincidental re-match of the old text
    expect(newSecondRoot).toContain('--panel-2-rgb: 39 36 33')
    expect(newSecondRoot).toContain('--ink-3-rgb: 137 129 114')
    expect(newSecondRoot).toContain('--border-2-rgb: 236 230 218')
  })

  it('must-fail partner: a third, unaccounted-for rule-level change would push removed/added past the two expected entries, and the length assertions above would catch it', () => {
    const syntheticBefore = beforeCss + '\n.synthetic-before-only { color: red; }'
    const diff = diffCompiledRules(syntheticBefore, afterCss)
    expect(diff.removed.length).toBeGreaterThan(2)
  })

  it('the dark .d9-room rule contributes NOTHING to the delta -- it was already absent from the compiled output before this plan, confirming the one removed rule is the light half, not the dark half', () => {
    expect(beforeCss).not.toContain('.d9-room {')
    expect(beforeCss).not.toContain('--d9-bg: #0e0d0b')
  })

  it('must-fail partner: the comparator CAN report a difference -- handed an artifact with one extra rule (exercised through a synthetic raw-content entry naming a key the real theme does not define), it reports exactly that one addition and nothing removed, and an assertion of "no difference" against that pair itself fails', async () => {
    // Built the same way this phase's own census/colour-resolution modules
    // build a synthetic emission (compileStylesheet + a `raw` content
    // entry) rather than by splicing CSS text, so the "extra rule" is a
    // real Tailwind-compiled rule, not a hand-typed stand-in.
    const syntheticCss = await compileStylesheet(
      '@tailwind utilities;',
      {
        content: [{ raw: '<div class="bg-d9-dead-ownership-removed-synthetic-marker"></div>', extension: 'html' }],
        theme: { extend: { colors: { 'd9-dead-ownership-removed-synthetic-marker': '#123456' } } },
        plugins: [],
      } as unknown as Config,
      'synthetic one-extra-rule arm'
    )
    const oneExtraRuleCss = afterCss + '\n' + syntheticCss
    const diff = diffCompiledRules(afterCss, oneExtraRuleCss)
    expect(diff.removed).toEqual([])
    expect(diff.added).toHaveLength(1)
    expect(diff.added[0]).toContain('d9-dead-ownership-removed-synthetic-marker')
    // The inverse must-fail demonstration: asserting NO difference between
    // two artifacts that genuinely differ must itself fail -- a comparator
    // that always reported "equal" would pass the line above vacuously.
    expect(() => {
      expect(diff.added).toEqual([])
    }).toThrow()
  })

  it('the rules are gone from the compiled artifact', () => {
    expect(afterCss).not.toContain(cssClassSelector('d9-room'))
    expect(afterCss).not.toMatch(/\.d9-room\b/)
  })

  it('positive control: the three surviving layer siblings (.gtext, .mtext, .tnum) are intact in the post-deletion compile -- they sit in the same @layer components block as the deleted rules, so they are the control for "the deletion took its neighbours with it"', () => {
    expect(afterCss).toContain(cssClassSelector('gtext'))
    expect(afterCss).toContain(cssClassSelector('mtext'))
    expect(afterCss).toContain(cssClassSelector('tnum'))
  })
})

// ─── (c) the two deleted radius keys, asserted against the imported config
// object, never a text scan ────────────────────────────────────────────────

describe('D-8: the two zero-consumer borderRadius keys are gone from the Tailwind theme', () => {
  it('neither d9r nor d9sq is a key of the imported config object', () => {
    const borderRadius = (realTailwindConfig.theme?.extend?.borderRadius ?? {}) as Record<string, string>
    expect(Object.keys(borderRadius)).not.toContain('d9r')
    expect(Object.keys(borderRadius)).not.toContain('d9sq')
  })

  it('the card radius key, which was NOT part of this deletion, survives', () => {
    const borderRadius = (realTailwindConfig.theme?.extend?.borderRadius ?? {}) as Record<string, string>
    expect(borderRadius.card).toBe('18px')
  })

  it('removing the two keys did not change the compiled artifact at all -- neither rounded-d9r nor rounded-d9sq was ever emitted (zero utility uses), confirmed against the real compile', async () => {
    const css = await compileRealStylesheet()
    expect(css).not.toContain(cssClassSelector('rounded-d9r'))
    expect(css).not.toContain(cssClassSelector('rounded-d9sq'))
  })
})

// ─── (a) the nine provisional light values survive, relocated ────────────

describe('D-8: the nine provisional light values from the deleted .d9-room.light block survive in the contract document', () => {
  const contractDoc = readFileSync(
    path.join(
      ROOT,
      '.planning/phases/42.1-the-app-wide-d9-palette-port-and-the-token-architecture-it-n/42.1-TOKEN-CONTRACT.md'
    ),
    'utf8'
  )

  const NINE_PROVISIONAL_VALUES = [
    '#f6f4f0', // --d9-bg
    '#ffffff', // --d9-sf
    '#151515', // --d9-ink
    '#8a8780', // --d9-mu
    '#ff5a36', // --d9-ac (and --d9-wave-on, same value, asserted as its own row below)
    '#3b6cff', // --d9-ac2
    'color-mix(in srgb, #151515 11%, transparent)', // --d9-line
    'color-mix(in srgb, #8a8780 45%, transparent)', // --d9-wave-off
  ] as const

  it.each(NINE_PROVISIONAL_VALUES)('contains the provisional value %s', value => {
    expect(contractDoc).toContain(value)
  })

  it('the wave-on value is asserted as its own row, not merely implied by --d9-ac sharing the same hex', () => {
    expect(contractDoc).toContain('`--d9-wave-on` | `#ff5a36`')
  })

  it('the section marks the values provisional and owned by 42.3, not promoted into the canonical contract', () => {
    expect(contractDoc).toMatch(/provisional/i)
    expect(contractDoc).toMatch(/42\.3/)
  })

  it('the inherited color-scheme mechanism note is carried across', () => {
    expect(contractDoc).toMatch(/color-scheme[\s\S]*inherited/i)
  })
})
