// ─── The unplayed-waveform role (D-11, plan 07) — pure, no jsdom ────────
// Per the AMENDED banner: anything that resolves a COMPUTED STYLE (actual
// cascade resolution through getComputedStyle) runs OUTSIDE Jest, in
// scripts/verify-token-contract.ts's Group I. This file keeps every arm
// provable from compiled CSS TEXT or from source-tree structure alone —
// `compileStylesheet` / `compileSlashOpacityTruthTable` / `cssClassSelector`
// (lib/tailwind-guard/compiled-selectors.ts) are pure postcss/Tailwind
// compiles with no jsdom import, directly or transitively, so they load
// here without the ESM wall `lib/tailwind-guard/computed-style.ts` hits.
//
// ROLE: "wave-unplayed" — the part of the song you have not reached yet
// (D-11's own vocabulary, "the unplayed bars" — not "muted grey at an
// alpha"). Bridge key `theme-wave-unplayed`, added to tailwind.config.ts
// by Wave 1 (42.1-02) ALONGSIDE the other 19 canonical roles, already at
// the owner's decided form: `rgb(var(--ink-2-rgb) / 0.45)` — the canonical
// ink step's channel triplet at a FIXED alpha (D-11 chose 45%, the
// RoomStream/written-source value, not the 35% TimedTrackPlayer/
// VersionComparisonPanel shipped). This plan's Task 1 does not need to add
// the key or its value — both already exist, verified below rather than
// assumed. What Task 1 adds is the PROOF (this file + the contract's
// expanded §1 note) and, in Task 2, the three consumers.
//
// TASK 1 (role half) vs TASK 2 (consumer half): this file is written in two
// passes, same shape 42.1-03's census work used (role proof, then
// consumer wiring) and the plan's own instruction ("then finish this file
// with the consumer half"). The describe blocks below are labelled by task.

import { readFileSync } from 'node:fs'
import path from 'node:path'
import tailwindConfig from '../tailwind.config'
import { compileStylesheet, compileSlashOpacityTruthTable, cssClassSelector } from '../lib/tailwind-guard/compiled-selectors'
import { extractColourExpression, isLiteralColour, referencedCustomProperties } from '../lib/tailwind-guard/d9-colour-expression'
import {
  censusSearchSpace,
  enumerateD9Classes,
  PREFIX_GROUP,
  VARIANT_CHAIN,
  MODIFIER_GROUP,
  stripVariants,
} from '../lib/tailwind-guard/d9-census'

const ROLE_KEY = 'theme-wave-unplayed'
const ROLE_CLASS = `bg-${ROLE_KEY}`
const ROLE_VALUE = 'rgb(var(--ink-2-rgb) / 0.45)'

function getConfiguredColors(): Record<string, string> {
  const colors = tailwindConfig.theme?.extend?.colors
  if (!colors || typeof colors !== 'object') {
    throw new Error('getConfiguredColors: tailwind.config.ts has no theme.extend.colors object')
  }
  return colors as Record<string, string>
}

/** Mirrors scripts/verify-token-contract.ts's own `stripComments` verbatim
 * (same two replacements) — this repository's established, independently-
 * duplicated pattern (also __tests__/storage-usage-rpc-caller-lock.test.ts,
 * __tests__/buyer-rights-two-states.test.ts, several migration tests) —
 * rather than inventing a different comment-stripping approach. Collapses
 * embedded newlines inside a block comment; safe here because the three
 * waveform call sites use only `//` line comments, verified by reading all
 * three files before writing this scanner. */
function stripComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')
}

/** Compiles the REAL app/globals.css against a config identical to the real
 * one except for a synthetic `raw` content entry — the same technique
 * Group F of scripts/verify-token-contract.ts and this phase's own
 * `compileSlashOpacityTruthTable` use so the compiler can see a class
 * nothing in the real tree writes yet (Task 1 runs before Task 2 wires any
 * consumer). Never used to claim a rendered site — only to prove the KEY's
 * compiled shape. */
async function compileRoleAgainstRealGlobals(classNames: readonly string[]): Promise<string> {
  const globalsCssPath = path.join(process.cwd(), 'app/globals.css')
  const css = readFileSync(globalsCssPath, 'utf8')
  const raw = classNames.map(c => `<div class="${c}"></div>`).join('\n')
  const config = {
    ...(tailwindConfig as object),
    content: [{ raw, extension: 'html' }],
  }
  return compileStylesheet(css, config as never, 'wave-unplayed-role: synthetic role compile')
}

// ═══════════════════════════════════════════════════════════════════════
// TASK 1 — the role has one authority, reachable from Tailwind
// ═══════════════════════════════════════════════════════════════════════

describe('Task 1: the role key, read from the imported config object, not config source text', () => {
  it('non-vacuity: the key exists and its value is the canonical ink-step triplet at the owner-decided fixed alpha', () => {
    const colors = getConfiguredColors()
    expect(colors[ROLE_KEY]).toBe(ROLE_VALUE)
  })

  it('the role name contains no hue word and no design-version name (D-3)', () => {
    const forbidden = ['red', 'orange', 'blue', 'indigo', 'fuchsia', 'd9', 'muted', 'grey', 'gray']
    const lower = ROLE_KEY.toLowerCase()
    const hits = forbidden.filter(word => lower.includes(word))
    expect(hits).toEqual([])
  })
})

describe('Task 1: the key emits its base rule and survives a slash modifier (MUST SUCCEED, paired with a MUST-FAIL partner)', () => {
  it('the base utility emits through a synthetic raw-content compile — a production compile answers "absent" for a class nothing has written yet', async () => {
    const css = await compileRoleAgainstRealGlobals([ROLE_CLASS])
    expect(css.includes(cssClassSelector(ROLE_CLASS))).toBe(true)
  })

  it('the triplet-at-fixed-alpha FORM survives a /NN slash modifier, AND a whole-colour var() reference for the SAME role does not (must-fail partner, same compile)', async () => {
    const table = await compileSlashOpacityTruthTable([
      { key: 'wave_unplayed_real_form', colorValue: ROLE_VALUE },
      { key: 'wave_unplayed_unparseable_form', colorValue: 'var(--wave-unplayed)' },
    ])
    expect(table.wave_unplayed_real_form.baseEmits).toBe(true)
    expect(table.wave_unplayed_real_form.slashEmits).toBe(true)
    // must-fail partner, in the SAME compile: a whole-colour var() reference
    // emits the base rule but cannot take a modifier at all — this is what
    // makes the predicate a discriminator rather than a function that
    // always answers "emits".
    expect(table.wave_unplayed_unparseable_form.baseEmits).toBe(true)
    expect(table.wave_unplayed_unparseable_form.slashEmits).toBe(false)
  })
})

describe('Task 1: the role reads the contract through a variable, not a literal (assert on the compiled artifact, never on config source text)', () => {
  it('the compiled rule\'s colour expression names --ink-2-rgb and carries no hex and no bare channel triplet', async () => {
    const css = await compileRoleAgainstRealGlobals([ROLE_CLASS])
    const expression = extractColourExpression(css, ROLE_CLASS)
    expect(expression).not.toBeNull()
    expect(isLiteralColour(expression as string)).toBe(false)
    expect((expression as string).includes('var(--ink-2-rgb)')).toBe(true)
    expect(/#[0-9a-fA-F]{3,8}\b/.test(expression as string)).toBe(false)
  })

  it('every custom property the role references is declared somewhere in the compiled :root (the typo guard — a mis-spelled var() reference renders nothing and passes the build, lint and typecheck)', async () => {
    const css = await compileRoleAgainstRealGlobals([ROLE_CLASS])
    const expression = extractColourExpression(css, ROLE_CLASS) as string
    const refs = referencedCustomProperties(expression)
    expect(refs.length).toBeGreaterThan(0)
    for (const ref of refs) {
      const declPattern = new RegExp(`${ref.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*:`)
      expect(declPattern.test(css)).toBe(true)
    }
  })

  it('must-fail partner: a reference to an undeclared custom property would NOT be found declared anywhere in the compiled output', () => {
    const bogusCss = '.bg-fake{background-color: rgb(var(--not-a-real-token) / 0.45);}'
    const refs = referencedCustomProperties('rgb(var(--not-a-real-token) / 0.45)')
    expect(refs).toEqual(['--not-a-real-token'])
    expect(new RegExp(`${refs[0]}\\s*:`).test(bogusCss)).toBe(false)
  })
})

describe('Task 1: declares no new custom property — a finding, stated precisely rather than assumed', () => {
  // Wave 1 (42.1-02) already declared a DERIVED WHOLE COLOUR `--wave-unplayed`
  // in app/globals.css's second :root rule, as part of the uniform pattern
  // every one of the 20 canonical roles gets (triplet + derived whole
  // colour). This plan's own instruction — "declare no new custom property,
  // because nothing writes raw CSS for a waveform bar" — is correct about
  // what THIS plan adds (nothing) but was written assuming no property
  // existed yet. One already does, predating this plan, for the SAME reason
  // every other role's derived whole colour currently has zero raw-CSS
  // consumers (42.1-TOKEN-CONTRACT.md §5: "No surface is claimed as
  // absorbed into the canonical contract" — true of all 20 roles today, not
  // uniquely this one). The load-bearing fact this plan's own reasoning
  // protects is narrower and still holds: the TAILWIND BRIDGE KEY reads
  // `--ink-2-rgb` directly, never `var(--wave-unplayed)`, so the alpha is
  // written in exactly ONE place — the key's own value expression — and
  // this plan introduces zero NEW `var(--wave-unplayed)` consumers.
  it('the bridge key value expression reads --ink-2-rgb directly, never var(--wave-unplayed) — the alpha lives in one place', () => {
    const colors = getConfiguredColors()
    expect(colors[ROLE_KEY].includes('var(--wave-unplayed)')).toBe(false)
    expect(colors[ROLE_KEY].includes('var(--ink-2-rgb)')).toBe(true)
  })

  it('this plan adds zero new var(--wave-unplayed) consumers anywhere under app/ or components/ (search space stated; the one declaration in app/globals.css itself is excluded)', () => {
    const offenders: string[] = []
    for (const file of censusSearchSpace()) {
      const content = readFileSync(file, 'utf8')
      if (stripComments(content).includes('var(--wave-unplayed)')) {
        offenders.push(path.relative(process.cwd(), file))
      }
    }
    expect(offenders).toEqual([])
  })
})

// ═══════════════════════════════════════════════════════════════════════
// TASK 2 — every consumer moves onto the role, and the next divergence
// fails a test (role half ends above; consumer half begins here)
// ═══════════════════════════════════════════════════════════════════════

const CONSUMER_FILES = [
  'components/catalogue/RoomStream.tsx',
  'components/catalogue/TimedTrackPlayer.tsx',
  'components/catalogue/VersionComparisonPanel.tsx',
] as const

describe('Task 2: the consumer set is exactly three named files, each consuming the role class literally', () => {
  it('each of the three named sites contains the role class, and the search space contains no fourth site', () => {
    const found: string[] = []
    for (const file of censusSearchSpace()) {
      const rel = path.relative(process.cwd(), file)
      const content = readFileSync(file, 'utf8')
      if (content.includes(ROLE_CLASS) && !rel.endsWith('.test.tsx') && !rel.endsWith('.test.ts')) {
        found.push(rel)
      }
    }
    expect(found.sort()).toEqual([...CONSUMER_FILES].sort())
  })

  it('none of the three retired class strings (bg-d9mu/[0.45], bg-d9mu/35) survives in any of the three consumer files', () => {
    for (const rel of CONSUMER_FILES) {
      const content = readFileSync(path.join(process.cwd(), rel), 'utf8')
      expect(content.includes('bg-d9mu/[0.45]')).toBe(false)
      expect(content.includes('bg-d9mu/35')).toBe(false)
    }
  })
})

describe('Task 2: the rest-state bars are untouched (the fence — a different value, a different reason, never folded into this role)', () => {
  it('both rest-state bars still write bg-d9mu/20, and their own comments still explain why', () => {
    const player = readFileSync(path.join(process.cwd(), 'components/catalogue/TimedTrackPlayer.tsx'), 'utf8')
    const panel = readFileSync(path.join(process.cwd(), 'components/catalogue/VersionComparisonPanel.tsx'), 'utf8')
    expect(player.includes('bg-d9mu/20')).toBe(true)
    expect(panel.includes('bg-d9mu/20')).toBe(true)
    const restStateReason = /structurally impossible to[\s\S]*?read as data/
    expect(restStateReason.test(player)).toBe(true)
    expect(restStateReason.test(panel)).toBe(true)
  })

  it('the two markup-assertion locks on the rest state still exist, unchanged', () => {
    const playerTest = readFileSync(path.join(process.cwd(), 'components/catalogue/TimedTrackPlayer.test.tsx'), 'utf8')
    const panelTest = readFileSync(path.join(process.cwd(), 'components/catalogue/VersionComparisonPanel.test.tsx'), 'utf8')
    expect(playerTest.includes("toContain('bg-d9mu/20')")).toBe(true)
    expect(panelTest.includes("toContain('bg-d9mu/20')")).toBe(true)
  })
})

// ─── The divergence gate: a named allowlist, not a count ────────────────
// Every remaining modifier usage of d9mu (the canonical ink step) across
// the real tree, AFTER the three waveform sites move to the role, named
// with its own reason. A fifth waveform divergence — a NEW bg-d9mu/NN bar
// written anywhere — is not on this list and fails the gate by path.

type UsageEntry = { file: string; line: number; match: string }
type AllowlistEntry = { file: string; line: number; reason: string }

/** The required-modifier variant of d9-census's own MODIFIER_GROUP — the
 * SAME inner alternation (bare-decimal OR bracketed, both spellings),
 * with the trailing `?` that makes the whole group OPTIONAL in the census
 * module removed, because a bare `text-d9mu` (no modifier at all) is not a
 * "modifier usage" this gate cares about. Built from the exported group,
 * never redefined independently. */
const REQUIRED_MODIFIER_GROUP = MODIFIER_GROUP.endsWith('?') ? MODIFIER_GROUP.slice(0, -1) : MODIFIER_GROUP

function buildD9MuModifierRegex(): RegExp {
  return new RegExp(`(?<![\\w:-])${VARIANT_CHAIN}${PREFIX_GROUP}-d9mu${REQUIRED_MODIFIER_GROUP}(?![\\w])`, 'g')
}

/** Scans the real tree (censusSearchSpace's own search space — tracked
 * .ts/.tsx under app/ and components/, test files included) for every
 * modifier usage of d9mu, comments stripped PER LINE (not across the whole
 * file, which would collapse multi-line block comments and shift line
 * numbers) so a comment naming a retired value can neither satisfy nor
 * break this gate for the wrong reason. */
function scanD9MuModifierUsages(cwd: string = process.cwd()): UsageEntry[] {
  const out: UsageEntry[] = []
  for (const file of censusSearchSpace(cwd)) {
    const content = readFileSync(file, 'utf8')
    const lines = content.split('\n')
    for (let i = 0; i < lines.length; i++) {
      const strippedLine = stripComments(lines[i])
      const re = buildD9MuModifierRegex()
      let m: RegExpExecArray | null
      while ((m = re.exec(strippedLine)) !== null) {
        out.push({ file: path.relative(cwd, file), line: i + 1, match: stripVariants(m[0]) })
      }
    }
  }
  return out.sort((a, b) => (a.file === b.file ? a.line - b.line : a.file.localeCompare(b.file)))
}

/** Pure comparator, testable with a synthetic entries array independent of
 * the real file-walk — this is what the must-fail partner below exercises
 * without needing a real extra file on disk. */
function allowlistViolations(entries: readonly UsageEntry[], allowlist: readonly AllowlistEntry[]): string[] {
  const allowedKeys = new Set(allowlist.map(e => `${e.file}:${e.line}`))
  const violations: string[] = []
  for (const entry of entries) {
    const key = `${entry.file}:${entry.line}`
    if (!allowedKeys.has(key)) violations.push(`${key} (${entry.match})`)
  }
  return violations
}

// The sanctioned allowlist — a NAMED SET, not a count. Every entry below is
// a d9mu modifier usage that is NOT a waveform bar: five decorative/placeholder
// usages unrelated to any waveform, the two rest-state bars (a different
// value, a different reason — the fence), and the two markup-assertion
// locks on that rest state. The three waveform sites (RoomStream:243,
// TimedTrackPlayer:942, VersionComparisonPanel:446) are deliberately ABSENT
// from this list — they moved to the role in the same commit as this gate.
const SANCTIONED_ALLOWLIST: AllowlistEntry[] = [
  { file: 'components/catalogue/DiaryFeed.tsx', line: 163, reason: 'unrelated: an avatar-initials chip background, not a waveform' },
  { file: 'components/catalogue/LyricBlockCard.tsx', line: 306, reason: 'unrelated: a small pill badge background' },
  { file: 'components/catalogue/LyricBlockCard.tsx', line: 325, reason: 'unrelated: the same pill badge background, second instance' },
  { file: 'components/catalogue/SingerPicker.tsx', line: 178, reason: 'unrelated: input placeholder text colour' },
  { file: 'components/catalogue/SingerPicker.tsx', line: 200, reason: 'unrelated: input placeholder text colour, second input' },
  { file: 'components/catalogue/WorkRoster.tsx', line: 143, reason: 'unrelated: input placeholder text colour' },
  { file: 'components/catalogue/WriterRoomPresence.tsx', line: 195, reason: 'unrelated: a presence indicator dot, not a waveform' },
  { file: 'components/catalogue/TimedTrackPlayer.tsx', line: 953, reason: 'the rest-state bar — deliberately flat and uniform, a different value with its own reason, never this role' },
  { file: 'components/catalogue/VersionComparisonPanel.tsx', line: 457, reason: 'the rest-state bar — same reason as TimedTrackPlayer.tsx:953' },
  { file: 'components/catalogue/TimedTrackPlayer.test.tsx', line: 169, reason: 'a markup-assertion lock on the rest state, not a render site' },
  { file: 'components/catalogue/VersionComparisonPanel.test.tsx', line: 113, reason: 'a markup-assertion lock on the rest state, not a render site' },
]

describe('Task 2: the divergence gate — a named allowlist, comments stripped, with a must-fail partner', () => {
  it('MUST SUCCEED: every live d9mu modifier usage in the real tree is on the sanctioned allowlist, and the allowlist has no entry the live scan does not confirm', () => {
    const live = scanD9MuModifierUsages()
    const violations = allowlistViolations(live, SANCTIONED_ALLOWLIST)
    expect(violations).toEqual([])
    const liveKeys = live.map(e => `${e.file}:${e.line}`).sort()
    const allowedKeys = SANCTIONED_ALLOWLIST.map(e => `${e.file}:${e.line}`).sort()
    expect(liveKeys).toEqual(allowedKeys)
  })

  it('MUST FAIL (must-fail partner): a synthetic extra modifier usage not on the allowlist is reported by its own path, not swallowed', () => {
    const live = scanD9MuModifierUsages()
    const synthetic: UsageEntry = { file: 'components/catalogue/FakeFifthWaveform.tsx', line: 99, match: 'bg-d9mu/40' }
    const violations = allowlistViolations([...live, synthetic], SANCTIONED_ALLOWLIST)
    expect(violations).toEqual(['components/catalogue/FakeFifthWaveform.tsx:99 (bg-d9mu/40)'])
  })

  it('comments are stripped before matching: a comment that merely MENTIONS a retired class string does not count as a usage', () => {
    const synthetic = ['// this file used to write bg-d9mu/35 here', 'const x = 1'].join('\n')
    const stripped = stripComments(synthetic)
    expect(stripped.includes('bg-d9mu/35')).toBe(false)
  })

  it('non-vacuity: the census still covers at least one bracketed-modifier d9 usage after this edit — Wave 2\'s coverage arm was not quietly emptied', () => {
    const census = enumerateD9Classes()
    const bracketed = census.filter(e => e.className.includes('/['))
    expect(bracketed.length).toBeGreaterThan(0)
  })
})
