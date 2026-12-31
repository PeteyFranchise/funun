#!/usr/bin/env node
// ─── D-9 token-contract verifier — standalone Node program ───────────────
// Phase 42.1, Wave 0 (42.1-01). AMENDED 2026-12-08: the original premise —
// "jsdom 31 in an ordinary Jest node-environment test" — was executed, hit
// an architectural blocker, and was reverted cleanly. Ruling:
// `.planning/reviews/CODEX-RESPONSE-261208-harness-blocker.md`.
//
// `require('jsdom')` fails under Jest's CJS loader (jsdom/lib/api.js reaches
// `html-encoding-sniffer` -> `@exodus/bytes`, pure ESM) and
// `--experimental-vm-modules` breaks 6 suites / 37 tests via
// `@react-pdf/renderer`'s yoga-layout loader. The capability is real; the
// Jest integration is not. So this proof runs here: a standalone Node
// process, through Node's normal module loader, invoked DIRECTLY by CI
// (`npm run verify:token-contract`), never through `npm test`.
//
// This is a REAL executable test, not an informational script: every check
// below is a named assertion via `node:assert/strict`, every failure is
// caught and reported by name, and the process exits nonzero if any check
// failed. jest.config.js is untouched by this plan — the global test
// environment stays `node`, and nothing here changes that.
//
// Report the counts SEPARATELY from Jest's. This script's named-check count
// is printed at the end; it is not part of Jest's 746/9,641 and must never
// be added to it.
//
// FAIL-CLOSED STARTUP: if jsdom fails to load at all, this script must FAIL
// — it must never downgrade to source inspection or skip the DOM-dependent
// checks. See the import guard immediately below.

import assert from 'node:assert/strict'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import path from 'node:path'
import { stripComments } from '../lib/source-text/strip-comments'
// NOT `stripComments`: that helper DELETES comment text including its
// newlines and shifts every later line number. Group J5C needs only the
// blanking behaviour, and uses the gate's own exported function so the
// utility census it derives matches the gate's own scan exactly.
import { blankCommentsPreservingPositions, languageForPath } from '../lib/tailwind-guard/surface-closure'

type CheckResult = { name: string; status: 'pass' | 'fail'; error?: string }
const results: CheckResult[] = []

async function check(name: string, fn: () => void | Promise<void>): Promise<void> {
  try {
    await fn()
    results.push({ name, status: 'pass' })
    console.log(`  [PASS] ${name}`)
  } catch (err) {
    const message = err instanceof Error ? err.stack ?? err.message : String(err)
    results.push({ name, status: 'fail', error: message })
    console.error(`  [FAIL] ${name}`)
    console.error(
      message
        .split('\n')
        .map(line => `         ${line}`)
        .join('\n')
    )
  }
}

async function main() {
  // ─── Fail-closed startup: jsdom must load through Node's normal loader ─
  // per the ruling, "the verifier confirms the installed jsdom CAPABILITY,
  // not merely its version number... if jsdom fails to load, the verifier
  // fails — it must not downgrade to source inspection."
  let computedStyleModule: typeof import('../lib/tailwind-guard/computed-style')
  let compiledSelectorsModule: typeof import('../lib/tailwind-guard/compiled-selectors')
  try {
    computedStyleModule = await import('../lib/tailwind-guard/computed-style')
    compiledSelectorsModule = await import('../lib/tailwind-guard/compiled-selectors')
  } catch (err) {
    console.error('FATAL: jsdom (or a dependency of the guard modules) failed to load through the')
    console.error('normal Node module loader. This verifier does not downgrade to source')
    console.error('inspection when that happens — it fails outright.')
    console.error(err)
    process.exit(1)
    return
  }

  const {
    checkJsdomRuntimeFloor,
    evaluateNodeRange,
    probeVarSubstitutionCapability,
    probeHexSentinelIsInvalid,
    createStyleDocument,
    computedProperty,
    normalizeColor,
  } = computedStyleModule

  const { compileRealStylesheet, compileSlashOpacityTruthTable, cssClassSelector, assertNonEmptyCompiledOutput, compileStylesheet, emitsSlashVariant } =
    compiledSelectorsModule

  console.log('── Group A: runtime floor guard ──────────────────────────────')

  await check('the floor guard reads jsdom\'s own declared engines.node range (not a retyped copy) and the installed runtime satisfies it', () => {
    const result = checkJsdomRuntimeFloor()
    const jsdomPkg = JSON.parse(readFileSync(path.join(process.cwd(), 'node_modules/jsdom/package.json'), 'utf8')) as { engines?: { node?: string } }
    assert.strictEqual(result.range, jsdomPkg.engines?.node, 'the guard must read the range from node_modules/jsdom/package.json, not a hard-coded copy')
    assert.strictEqual(result.satisfied, true, `expected the installed Node (${process.version}) to satisfy jsdom's declared floor (${result.range})`)
    console.log(`         range=${result.range} version=${result.version}`)
  })

  await check('the floor guard REFUSES a version string below the parsed floor (must-fail partner)', () => {
    const result = checkJsdomRuntimeFloor('v20.0.0')
    assert.strictEqual(result.satisfied, false, 'Node 20.0.0 must not satisfy ^22.22.2 || ^24.15.0 || >=26.0.0')
  })

  await check('the floor guard REFUSES an unparseable RANGE rather than defaulting to satisfied (must-fail partner)', () => {
    const result = evaluateNodeRange('not a real semver range at all', 'v24.15.0')
    assert.strictEqual(result.satisfied, false, 'an unparseable range must not satisfy the guard')
    assert.ok(result.reason, 'the guard must explain why it refused, not fail silently')
  })

  await check('the floor guard REFUSES an unparseable VERSION rather than defaulting to satisfied (must-fail partner)', () => {
    const jsdomPkg = JSON.parse(readFileSync(path.join(process.cwd(), 'node_modules/jsdom/package.json'), 'utf8')) as { engines?: { node?: string } }
    const result = evaluateNodeRange(jsdomPkg.engines?.node ?? '', 'not-a-version')
    assert.strictEqual(result.satisfied, false, 'an unparseable version string must not satisfy the guard')
    assert.ok(result.reason, 'the guard must explain why it refused, not fail silently')
  })

  console.log('\n── Group B: capability probe (minimal fixture, not the real stylesheet) ──')

  let capabilityResult: ReturnType<typeof probeVarSubstitutionCapability> | undefined

  await check('non-vacuity: the capability probe\'s computed value is non-empty before asserting anything about its content', () => {
    capabilityResult = probeVarSubstitutionCapability()
    assert.ok(capabilityResult.computedValue.length > 0, 'a computed style of empty string satisfies most negative assertions vacuously — refuse that')
  })

  await check('the installed engine substitutes: the probe reports substitution, and the computed value equals the fixture\'s resolved triplet', () => {
    const result = capabilityResult ?? probeVarSubstitutionCapability()
    assert.strictEqual(result.substituted, true, 'jsdom 26 through 30 return the unsubstituted var() string here — this engine must not')
    assert.strictEqual(result.computedValue, 'rgb(26, 24, 21)')
  })

  await check('the unsubstituted shape is not what came back (paired negative: no var( reference survives in the computed value)', () => {
    const result = capabilityResult ?? probeVarSubstitutionCapability()
    assert.ok(!result.computedValue.includes('var('), `computed value still contains an unsubstituted var(): ${result.computedValue}`)
  })

  await check('the literal control is unchanged: the control rule\'s computed colour equals its literal, proving the engine did not collapse every rule to one value', () => {
    const result = capabilityResult ?? probeVarSubstitutionCapability()
    assert.strictEqual(result.controlValue, 'rgb(26, 24, 21)')
  })

  await check('bad-format control: a hex sentinel where a channel triplet is required produces a fully transparent computed value, not a pass', () => {
    const result = probeHexSentinelIsInvalid()
    assert.strictEqual(result.computedValue, 'rgba(0, 0, 0, 0)', 'a hex sentinel must be silently invalid, not satisfy the positive assertion')
  })

  console.log('\n── Group C: the real compiled stylesheet (compileRealStylesheet) ──')

  const realCss = await compileRealStylesheet()
  const sourceCss = readFileSync(path.join(process.cwd(), 'app/globals.css'), 'utf8')

  await check('artifact control: empty CSS fails the process rather than being accepted as "nothing to check"', () => {
    assert.throws(() => assertNonEmptyCompiledOutput('', 'test'), /empty or whitespace-only/)
    assert.throws(() => assertNonEmptyCompiledOutput('   \n\t  ', 'test'), /empty or whitespace-only/)
  })

  await check('artifact control: zero probes (an empty entries array handed to the slash-opacity compiler) fails the process', async () => {
    await assert.rejects(compileSlashOpacityTruthTable([]), /non-empty array/)
  })

  await check('artifact control: an unreadable stylesheet fails the process rather than being silently skipped', () => {
    assert.throws(() => readFileSync(path.join(process.cwd(), 'app/this-file-does-not-exist.css'), 'utf8'))
  })

  await check('artifact control: missing selectors are reported as missing, not silently absent from the check', () => {
    const { missingSelectors } = compiledSelectorsModule
    const missing = missingSelectors(realCss, ['this-selector-definitely-does-not-exist-anywhere'])
    assert.deepStrictEqual(missing, ['this-selector-definitely-does-not-exist-anywhere'])
  })

  await check('the artifact is real: output length is above a floor, and a known high-entropy selector is present', () => {
    assert.ok(realCss.length > 50_000, `compiled output is suspiciously small (${realCss.length} bytes) for the real production stylesheet`)
    assert.ok(realCss.includes(cssClassSelector('min-w-[560px]')), 'a known high-entropy Playbook selector is missing from the real compile')
  })

  await check('the :root hairline declaration survives compilation verbatim', () => {
    assert.ok(realCss.includes('--border: rgba(255, 255, 255, 0.08);'), 'the hand-written :root hairline custom property is not present verbatim in the compiled output')
  })

  // UPDATED 42.1-06: these two checks used to document a live defect —
  // the dark `.d9-room` block tree-shaken out of the compile while the
  // light half still shipped, unreachable, to production. D-8 deletes
  // BOTH blocks and both their theme-key declarations outright (zero
  // consumers, re-measured at deletion time by
  // `__tests__/d9-dead-ownership-removed.test.ts`). The two checks below
  // now assert the post-deletion state directly, rather than being
  // retired: they are still the cheapest place to catch a REGRESSION — if
  // either block's source text ever reappears, the first check below fails
  // the moment it does, by name.

  await check('the dormant light room block is GONE: .d9-room.light is absent from both the source file and the compiled artifact (42.1-06, D-8)', () => {
    assert.ok(!sourceCss.includes('.d9-room.light'), '.d9-room.light has reappeared in app/globals.css — D-8 deleted it')
    assert.ok(!realCss.includes('.d9-room.light'), '.d9-room.light is present in the compiled output — it should have been deleted (D-8) and, even if it somehow reappeared in source, the dark half of this same wrapper was already shown purged by Tailwind\'s own JIT')
  })

  await check('the dark .d9-room block is ALSO gone from the source file, not merely absent from the compile (42.1-06, D-8) — the pre-deletion state had it present in source and purged only by Tailwind\'s JIT; this asserts the stronger, post-deletion fact', () => {
    assert.ok(!sourceCss.includes('--d9-bg: #0e0d0b;'), 'the dark .d9-room block has reappeared in app/globals.css — D-8 deleted it from source, not merely relying on JIT purging')
    assert.ok(!realCss.includes('--d9-bg: #0e0d0b;'), 'the dark .d9-room block is present in the compiled output')
  })

  await check('the .d9-room wrapper is applied nowhere — search space: every tracked file under app/, components/, lib/, any extension, excluding its own declaration in app/globals.css and comment-only mentions (this harness\'s own header prose included)', () => {
    const searchRoots = ['app', 'components', 'lib']
    const offenders: string[] = []
    const walk = (dir: string) => {
      let entries: string[]
      try {
        entries = readdirSync(dir)
      } catch {
        return
      }
      for (const entry of entries) {
        if (entry === 'node_modules' || entry === '.next') continue
        const full = path.join(dir, entry)
        const st = statSync(full)
        if (st.isDirectory()) {
          walk(full)
        } else if (st.isFile()) {
          const content = readFileSync(full, 'utf8')
          const withoutComments = stripComments(content)
          if (withoutComments.includes('d9-room') && full !== path.join(process.cwd(), 'app/globals.css')) {
            offenders.push(full)
          }
        }
      }
    }
    for (const root of searchRoots) walk(path.join(process.cwd(), root))
    assert.deepStrictEqual(offenders, [], `the .d9-room wrapper is applied somewhere it should not be (D-8 expects zero): ${offenders.join(', ')}`)
  })

  console.log('\n── Group D: the sentinel seam (D-9) — WIRED (42.1-03), against the real compiled stylesheet ──')
  // FLIPPED by 42.1-03 (Task 3) from Wave 0's island characterization. Wave
  // 0 committed this group's header naming the plan that flips it; this is
  // that plan. Each arm below is named for its OWN predicate, not for "the
  // seam is wired" — the research pitfall this plan's header warns about
  // by name.

  const panelSentinelHtml = '<div style="--panel-rgb: 1 2 3"><div class="bg-d9sf" id="sentinel"></div></div>'
  const legacyNameHtml = '<div style="--d9-sf: 9 9 9"><div class="bg-d9sf" id="legacyname"></div></div>'
  const hexSentinelHtml = '<div style="--panel-rgb: #010203"><div class="bg-d9sf" id="hexsentinel"></div></div>'
  const noSentinelHtml = '<div class="bg-d9sf" id="plain"></div>'
  const unrelatedUnderSentinelHtml = '<div style="--panel-rgb: 1 2 3"><div class="bg-d9ac" id="unrelated"></div></div>'

  await check('a canonical --panel-rgb sentinel on an ancestor NOW reaches bg-d9sf\'s computed background (this is the seam D-9 exists to prove; impossible before this wave)', () => {
    const window = createStyleDocument(realCss, panelSentinelHtml)
    const computed = computedProperty(window, '#sentinel', 'backgroundColor')
    assert.strictEqual(computed, 'rgb(1, 2, 3)')
  })

  await check('bg-d9sf\'s computed background with no sentinel still equals the pre-edit palette colour — the colour did not move, it now arrives through --panel-rgb', () => {
    const window = createStyleDocument(realCss, noSentinelHtml)
    const computed = computedProperty(window, '#plain', 'backgroundColor')
    assert.strictEqual(computed, 'rgb(26, 24, 21)')
  })

  await check('legacy-name control: overriding the RETIRED .d9-room variable name --d9-sf does not move bg-d9sf — it is genuinely no longer consumed, not merely absent by coincidence', () => {
    const window = createStyleDocument(realCss, legacyNameHtml)
    const computed = computedProperty(window, '#legacyname', 'backgroundColor')
    assert.strictEqual(computed, 'rgb(26, 24, 21)')
  })

  await check('a hex sentinel where --panel-rgb needs a channel triplet is silently invalid, not a near-miss pass (the trap D-9 names: an absence-of-old-hex check alone would be satisfied by this too)', () => {
    const window = createStyleDocument(realCss, hexSentinelHtml)
    const computed = computedProperty(window, '#hexsentinel', 'backgroundColor')
    assert.strictEqual(computed, 'rgba(0, 0, 0, 0)')
  })

  await check('an unrelated canonical triplet (bg-d9ac / --doing-rgb) under the SAME panel sentinel is unaffected — proves the harness did not collapse everything to one value', () => {
    const window = createStyleDocument(realCss, unrelatedUnderSentinelHtml)
    const computed = computedProperty(window, '#unrelated', 'backgroundColor')
    assert.strictEqual(computed, 'rgb(255, 154, 60)')
  })

  await check('permanent must-fail partner: with the .bg-d9sf rule stripped from the stylesheet, the no-sentinel characterization check itself fails', () => {
    const brokenCss = realCss.replace(/\.bg-d9sf\s*\{[^}]*\}/, '')
    assert.notStrictEqual(brokenCss, realCss, 'sanity: the removal must actually change the stylesheet')
    const window = createStyleDocument(brokenCss, noSentinelHtml)
    const computed = computedProperty(window, '#plain', 'backgroundColor')
    assert.throws(
      () => assert.strictEqual(computed, 'rgb(26, 24, 21)'),
      assert.AssertionError,
      'the characterization check must be able to fail when the rule it depends on is gone — a check that has only ever passed is not proof of anything'
    )
  })

  await check('the d9hair slash modifier now emits a rule where it previously emitted none, AND zero tracked files under app/ or components/ write that form — a prospective hazard closed with no rendered change', async () => {
    const d9HairValue = 'rgb(var(--ink-rgb) / 0.11)'
    const result = await emitsSlashVariant(d9HairValue, 'd9hair')
    assert.strictEqual(result.baseEmits, true)
    assert.strictEqual(result.slashEmits, true, 'd9hair must now be able to take a /NN modifier — it could not under the pre-edit color-mix() form')
    const legacyResult = await emitsSlashVariant('color-mix(in srgb, #ece6da 11%, transparent)', 'd9hair_legacy_form')
    assert.strictEqual(legacyResult.slashEmits, false, 'sanity: the PRE-edit color-mix() form must still be unable to take a slash modifier, or this is not actually closing a hazard')
    const offenders: string[] = []
    const searchRoots = ['app', 'components']
    const walk = (dir: string) => {
      let entries: string[]
      try {
        entries = readdirSync(dir)
      } catch {
        return
      }
      for (const entry of entries) {
        if (entry === 'node_modules' || entry === '.next') continue
        const full = path.join(dir, entry)
        const st = statSync(full)
        if (st.isDirectory()) walk(full)
        else if (st.isFile() && /\.(ts|tsx)$/.test(full)) {
          const content = stripComments(readFileSync(full, 'utf8'))
          if (/d9hair\/(?:\[[0-9.]+\]|[0-9.]+)/.test(content)) offenders.push(full)
        }
      }
    }
    for (const root of searchRoots) walk(path.join(process.cwd(), root))
    assert.deepStrictEqual(offenders, [], `zero source files are expected to write a d9hair slash modifier today (search space: tracked .ts/.tsx under app/, components/): ${offenders.join(', ')}`)
  })

  console.log('\n── Group F: the d9 census, resolved through the real post-edit cascade (42.1-03) ──')

  const { enumerateD9Classes, syntheticRawHtmlFor } = await import('../lib/tailwind-guard/d9-census')
  const { resolveCensusColours, tuplesEqual, extractColourExpression, parseColourTuple } = await import(
    '../lib/tailwind-guard/d9-colour-resolve'
  )
  const realTailwindConfig = (await import('../tailwind.config')).default
  const globalsCssPath = path.join(process.cwd(), 'app/globals.css')
  const globalsCssSource = readFileSync(globalsCssPath, 'utf8')

  const census = enumerateD9Classes()
  const classNames = census.map(c => c.className)
  const baselinePath = path.join(process.cwd(), '.planning/baselines/d9-computed-colour.json')
  const baseline = JSON.parse(readFileSync(baselinePath, 'utf8')) as Array<{
    className: string
    declaredExpression: string | null
    computed: string | null
    tuple: { r: number; g: number; b: number; a: number } | null
  }>
  const baselineByClass = new Map(baseline.map(b => [b.className, b]))

  function syntheticConfigFor(config: typeof realTailwindConfig, classes: readonly string[]) {
    return {
      ...(config as object),
      content: [{ raw: syntheticRawHtmlFor(classes.map(c => ({ className: c }))), extension: 'html' }],
    }
  }

  const postEditSyntheticCss = await compileStylesheet(
    globalsCssSource,
    syntheticConfigFor(realTailwindConfig, classNames) as never,
    'verify-token-contract: Group F synthetic census compile'
  )
  const postEditResolved = resolveCensusColours(classNames, postEditSyntheticCss)

  await check('non-vacuity: the baseline entry count equals the census size before any equality claim is made', () => {
    assert.strictEqual(baseline.length, census.length, 'the committed baseline and the live census must cover the identical population')
  })

  await check('every census class\'s colour is unchanged: the resolved tuple deep-equals its committed pre-edit baseline tuple', () => {
    const mismatches: string[] = []
    for (const entry of postEditResolved) {
      const base = baselineByClass.get(entry.className)
      if (!base) {
        mismatches.push(`${entry.className}: no baseline entry`)
        continue
      }
      if (!tuplesEqual(entry.tuple, base.tuple)) {
        mismatches.push(`${entry.className}: baseline=${JSON.stringify(base.tuple)} post-edit=${JSON.stringify(entry.tuple)}`)
      }
    }
    assert.deepStrictEqual(mismatches, [])
  })

  await check('every census class\'s compiled value EXPRESSION changed (the pairing: equality alone passes over a no-op, difference alone passes over a break)', () => {
    const unchanged: string[] = []
    for (const entry of postEditResolved) {
      const base = baselineByClass.get(entry.className)
      if (base && base.declaredExpression === entry.declaredExpression) {
        unchanged.push(`${entry.className}: ${entry.declaredExpression}`)
      }
    }
    assert.deepStrictEqual(unchanged, [], 'every census class\'s expression must differ from its pre-edit baseline — identical expressions mean this wave changed nothing')
  })

  await check('removing the canonical :root triplets breaks the colours (must-fail partner — separates "same colour" from "same colour through a variable")', async () => {
    const strippedGlobalsCss = globalsCssSource.replace(
      /--ground-rgb:[^;]+;[\s\S]*?--danger-fg-rgb:[^;]+;/,
      '/* canonical triplets removed for this must-fail arm */'
    )
    assert.notStrictEqual(strippedGlobalsCss, globalsCssSource, 'sanity: the strip must actually remove the triplet block')
    const strippedCss = await compileStylesheet(
      strippedGlobalsCss,
      syntheticConfigFor(realTailwindConfig, ['bg-d9sf']) as never,
      'verify-token-contract: Group F triplets-removed must-fail arm'
    )
    const [resolved] = resolveCensusColours(['bg-d9sf'], strippedCss)
    const base = baselineByClass.get('bg-d9sf')
    assert.ok(base, 'sanity: bg-d9sf must have a baseline entry')
    assert.throws(
      () => assert.ok(tuplesEqual(resolved.tuple, base!.tuple), 'with the triplets removed, bg-d9sf must NOT still resolve to its baseline colour'),
      assert.AssertionError
    )
  })

  await check('a mis-pointed key is named: a config in which d9sf reads --ground-rgb instead of --panel-rgb reports a mismatch for exactly bg-d9sf and not for bg-d9bg (must-fail partner)', async () => {
    const misPointedConfig = {
      ...(realTailwindConfig as object),
      theme: {
        extend: {
          ...(realTailwindConfig.theme?.extend ?? {}),
          colors: {
            ...(realTailwindConfig.theme?.extend?.colors as Record<string, string>),
            d9sf: 'rgb(var(--ground-rgb) / <alpha-value>)', // deliberately wrong: should be --panel-rgb
          },
        },
      },
      content: [{ raw: syntheticRawHtmlFor([{ className: 'bg-d9sf' }, { className: 'bg-d9bg' }]), extension: 'html' }],
    }
    const misPointedCss = await compileStylesheet(globalsCssSource, misPointedConfig as never, 'verify-token-contract: Group F mis-pointed-key arm')
    const resolved = resolveCensusColours(['bg-d9sf', 'bg-d9bg'], misPointedCss)
    const sf = resolved.find(r => r.className === 'bg-d9sf')!
    const bg = resolved.find(r => r.className === 'bg-d9bg')!
    const sfBase = baselineByClass.get('bg-d9sf')!
    const bgBase = baselineByClass.get('bg-d9bg')!
    assert.ok(!tuplesEqual(sf.tuple, sfBase.tuple), 'the mis-pointed bg-d9sf must mismatch its baseline')
    assert.ok(tuplesEqual(bg.tuple, bgBase.tuple), 'bg-d9bg, which was not mis-pointed, must still match its baseline — the comparator must name only the broken class')
  })

  await check('the resolver discriminates: handed an expression naming an UNDECLARED custom property, the comparator reports a mismatch rather than a false pass (must-fail partner)', () => {
    const bogusCss = '.bg-d9sf{background-color: rgb(var(--not-a-real-token-name) / 1);}'
    const bogus = resolveCensusColours(['bg-d9sf'], bogusCss)
    assert.ok(extractColourExpression(bogusCss, 'bg-d9sf'), 'sanity: the expression itself must have been extracted')
    // An undeclared custom property resolves to jsdom's fully-transparent
    // default (research's own hex-sentinel trap: this is a CONFIDENT-looking
    // value, not a null). The guard against that trap is not a null check —
    // it is that this resolved value does not equal the real baseline, so
    // the equality comparator correctly reports a mismatch rather than a
    // vacuous pass.
    assert.strictEqual(bogus[0].computed, 'rgba(0, 0, 0, 0)')
    const sfBase = baselineByClass.get('bg-d9sf')!
    assert.strictEqual(tuplesEqual(bogus[0].tuple, sfBase.tuple), false, 'the undeclared-variable resolution must not be mistaken for the real panel colour')
  })

  console.log('\n── Group E: slash-opacity emission predicate, six forms compiled in one run ──')

  await check('emitsSlashVariant / compileSlashOpacityTruthTable discriminates across six colour-value forms in one compile', async () => {
    const rows = [
      { key: 'triplet_alpha_placeholder', colorValue: 'rgb(var(--x) / <alpha-value>)', expectBase: true, expectSlash: true },
      { key: 'triplet_fixed_alpha', colorValue: 'rgb(var(--x) / 0.11)', expectBase: true, expectSlash: true },
      { key: 'whole_colour_var', colorValue: 'var(--x)', expectBase: true, expectSlash: false },
      { key: 'color_mix_expr', colorValue: 'color-mix(in srgb, #ece6da 11%, transparent)', expectBase: true, expectSlash: false },
      { key: 'plain_hex', colorValue: '#1a1815', expectBase: true, expectSlash: true },
      { key: 'rgba_literal', colorValue: 'rgba(26,24,21,0.5)', expectBase: true, expectSlash: true },
    ]
    const table = await compileSlashOpacityTruthTable(rows.map(r => ({ key: r.key, colorValue: r.colorValue })))
    for (const row of rows) {
      const result = table[row.key]
      assert.ok(result, `missing truth-table result for ${row.key}`)
      assert.strictEqual(result.baseEmits, row.expectBase, `${row.key}: base emission mismatch`)
      assert.strictEqual(result.slashEmits, row.expectSlash, `${row.key}: slash emission mismatch`)
    }
    const emittingCount = rows.filter(r => r.expectSlash).length
    const nonEmittingCount = rows.filter(r => !r.expectSlash).length
    assert.strictEqual(emittingCount, 4)
    assert.strictEqual(nonEmittingCount, 2)
  })

  console.log('\n── Group G: the provisional light seam (42.1-04, Task 1) ──')
  // DOM-dependent per this wave's AMENDED banner: every arm below resolves
  // a computed style, so it lives here rather than in
  // __tests__/token-seam.test.ts. The light triplets are applied in THIS
  // document, as inline custom properties on an ancestor element — never
  // by editing app/globals.css, never by recompiling, never by adding a
  // class to the compiled artifact. realCss (compileRealStylesheet's
  // unmodified output) is the only stylesheet in play.

  const {
    LIGHT_SEAM_ROLES: lightSeamRoles,
    CANONICAL_DARK_TRIPLETS: canonicalDarkTriplets,
    PROVISIONAL_LIGHT_TRIPLETS: provisionalLightTriplets,
    lightOverrideStyleAttr,
    hexOverrideStyleAttr,
  } = await import('../lib/tailwind-guard/provisional-light')

  // Probes read `rgb(var(--<role>-rgb) / 1)` directly — the SAME single-
  // level form Tailwind's compiled `bg-d9sf` emits (Group D) — rather than
  // `var(--<role>)`, root's own two-level derived form
  // (`--panel: rgb(var(--panel-rgb) / 1)`). Verified live in this session:
  // jsdom resolves a SINGLE level of var() substitution against an
  // ancestor override correctly, but does NOT re-resolve the NESTED
  // var(--panel-rgb) inside root's own `--panel` declaration when
  // `--panel-rgb` is overridden on an ancestor — `var(--panel)` stays
  // frozen at root's value regardless of the override. This is a genuine
  // jsdom 31 limitation, not a defect in the seam: the real browser-facing
  // mechanism (a Tailwind utility reading the triplet directly) is exactly
  // the single-level form probed here, which both the capability probe
  // (Group B) and the sentinel seam (Group D) already proved substitutes
  // correctly.
  function roleProbeHtml(styleAttr: string | null, extraDiv?: string): string {
    const probes = lightSeamRoles.map(role => `<div id="seam-${role}" style="background-color:rgb(var(--${role}-rgb) / 1)"></div>`).join('')
    const legacy = extraDiv ?? ''
    if (!styleAttr) return `<div id="seam-wrap">${probes}${legacy}</div>`
    return `<div id="seam-wrap" style="${styleAttr}">${probes}${legacy}</div>`
  }

  const darkTupleRgb: Record<string, string> = {}
  for (const role of lightSeamRoles) {
    const [r, g, b] = canonicalDarkTriplets[role].split(' ')
    darkTupleRgb[role] = `rgb(${r}, ${g}, ${b})`
  }
  const lightTupleRgb: Record<string, string> = {}
  for (const role of lightSeamRoles) {
    const [r, g, b] = provisionalLightTriplets[role].split(' ')
    lightTupleRgb[role] = `rgb(${r}, ${g}, ${b})`
  }

  await check('the panel token computes the dark panel with no override (baseline)', () => {
    const window = createStyleDocument(realCss, roleProbeHtml(null))
    const computed = computedProperty(window, '#seam-panel', 'backgroundColor')
    assert.strictEqual(computed, darkTupleRgb.panel)
  })

  await check('the same probe computes the light panel under the light override, and the ink/doing/people probes likewise move', () => {
    const window = createStyleDocument(realCss, roleProbeHtml(lightOverrideStyleAttr()))
    for (const role of ['panel', 'ink', 'doing', 'people'] as const) {
      const computed = computedProperty(window, `#seam-${role}`, 'backgroundColor')
      assert.strictEqual(computed, lightTupleRgb[role], `role ${role} did not move to its light value`)
    }
  })

  await check('the dark value is absent under the light override (the pairing: an empty computed value would satisfy neither this nor the row above)', () => {
    const window = createStyleDocument(realCss, roleProbeHtml(lightOverrideStyleAttr()))
    for (const role of lightSeamRoles) {
      const computed = computedProperty(window, `#seam-${role}`, 'backgroundColor')
      assert.ok(computed.length > 0, `role ${role} computed an empty value — that would satisfy this arm vacuously`)
      assert.notStrictEqual(computed, darkTupleRgb[role], `role ${role} still carries its dark value under the light override`)
    }
  })

  await check('dark and light are unequal for every one of the six roles (non-vacuity: a role whose two values happened to match would pass both directions)', () => {
    for (const role of lightSeamRoles) {
      assert.notStrictEqual(darkTupleRgb[role], lightTupleRgb[role], `role ${role}: dark and light triplets are identical`)
    }
  })

  await check('an unrelated legacy token did not move: a legacy literal Tailwind colour (bg-card, #121214) is unchanged in the same document as the light override', () => {
    const legacyDiv = '<div id="seam-legacy" class="bg-card"></div>'
    const window = createStyleDocument(realCss, roleProbeHtml(lightOverrideStyleAttr(), legacyDiv))
    const computed = computedProperty(window, '#seam-legacy', 'backgroundColor')
    assert.strictEqual(computed, 'rgb(18, 18, 20)', 'bg-card must still resolve to its literal #121214 value — the light override must not have reached an unrelated legacy token')
  })

  await check('a hex override produces transparent, not a colour (the trap, kept so the reason the rule exists lives beside the rule)', () => {
    const window = createStyleDocument(realCss, roleProbeHtml(hexOverrideStyleAttr()))
    const computed = computedProperty(window, '#seam-panel', 'backgroundColor')
    assert.strictEqual(computed, 'rgba(0, 0, 0, 0)', 'a hex override where a channel triplet is required must be silently invalid, not a near-miss pass')
  })

  await check('a name Wave 1 did not declare changes nothing (must-fail partner: a wrong expectation about a plausible-but-undeclared name must itself fail)', () => {
    const bogusOverride = '--panl-rgb: 255 90 54' // plausible typo of --panel-rgb, never declared
    const window = createStyleDocument(realCss, roleProbeHtml(bogusOverride))
    const computed = computedProperty(window, '#seam-panel', 'backgroundColor')
    assert.strictEqual(computed, darkTupleRgb.panel, 'sanity: the probe must still be at its dark value under the undeclared name')
    assert.throws(
      () => assert.strictEqual(computed, lightTupleRgb.panel),
      assert.AssertionError,
      'a wrong expectation that the undeclared name moved the probe must itself fail — this is what proves the comparator reads the REAL name, not any name'
    )
  })

  console.log('\n── Group H: five-policy route isolation (42.1-04, Task 2) ──')
  // DOM-dependent per the AMENDED banner. One fresh jsdom document per
  // policy "to prevent variable leakage between arms" — each `check`
  // below that needs its own document calls createStyleDocument fresh;
  // none is reused across arms.

  const routePoliciesModule = await import('../lib/tailwind-guard/route-policies')
  const { POLICIES: policies, buildPolicyMarkup, policyCss, wrapperRuleExists: wrapperRuleExistsFn, resolvePolicyProbe, UNRESOLVED } =
    routePoliciesModule

  function cssFor(policyName: keyof typeof policies): string {
    return realCss + '\n' + policyCss(policies[policyName])
  }

  const EXPECTED_INK: Record<string, string> = {
    'artist-dark': 'rgb(236, 230, 218)', // root's canonical --ink
    'artist-shell-legacy': 'rgb(255, 255, 255)', // 42.2-01: .fnart-legacy --ink-rgb (text-white)
    'room-content-canon': 'rgb(236, 230, 218)', // 42.2-01: .fnart-canon --ink-rgb (root's canonical --ink)
    'buyer-light': 'rgb(36, 26, 77)', // .fnbl --ink:#241A4D
    'buyer-dark': 'rgb(212, 212, 216)', // .fnbl[data-theme=dark] --ink:var(--lav) -> root --lav:#d4d4d8
    'admin-dark': 'rgb(255, 255, 255)', // .fncon --ink:#FFFFFF
    'admin-light': 'rgb(36, 26, 77)', // .fncon[data-theme=light] --ink:#241A4D
  }

  await check('each of the seven policies resolves its own ink value, in its own document, with no other policy present', () => {
    for (const name of Object.keys(policies) as (keyof typeof policies)[]) {
      const policy = policies[name]
      const css = cssFor(name)
      const window = createStyleDocument(css, buildPolicyMarkup(policy, ['ink']))
      const computed = resolvePolicyProbe(window, css, policy, 'ink')
      assert.strictEqual(computed, EXPECTED_INK[name], `policy ${name} did not resolve its expected ink value`)
    }
  })

  await check('buyer-dark CONSUMES border (inherits root) and admin-dark DECLARES border (masks root) — resolved, not merely classified', () => {
    const buyerCss = cssFor('buyer-dark')
    const buyerWindow = createStyleDocument(buyerCss, buildPolicyMarkup(policies['buyer-dark'], ['border']))
    const buyerBorder = resolvePolicyProbe(buyerWindow, buyerCss, policies['buyer-dark'], 'border')
    assert.strictEqual(buyerBorder, 'rgba(255, 255, 255, 0.08)', 'buyer-dark must resolve --border through inheritance from root')

    const adminCss = cssFor('admin-dark')
    const adminWindow = createStyleDocument(adminCss, buildPolicyMarkup(policies['admin-dark'], ['border']))
    const adminBorder = resolvePolicyProbe(adminWindow, adminCss, policies['admin-dark'], 'border')
    assert.strictEqual(adminBorder, 'rgba(255, 255, 255, 0.08)', 'admin-dark DECLARES its own --border at the same numeric value — masked, not inherited, but numerically coincident today')
  })

  await check('the buyer light default (no data-theme attribute) and the explicit light attribute agree', () => {
    const css = cssFor('buyer-light')
    const defaultWindow = createStyleDocument(css, buildPolicyMarkup(policies['buyer-light'], ['ink'], false))
    const explicitWindow = createStyleDocument(css, buildPolicyMarkup(policies['buyer-light'], ['ink'], true))
    const defaultComputed = resolvePolicyProbe(defaultWindow, css, policies['buyer-light'], 'ink')
    const explicitComputed = resolvePolicyProbe(explicitWindow, css, policies['buyer-light'], 'ink')
    assert.strictEqual(defaultComputed, explicitComputed)
    assert.strictEqual(defaultComputed, EXPECTED_INK['buyer-light'])
  })

  await check('admin light differs from admin dark on every one of the eight re-declared names (sampled: ground, panel, ink, border)', () => {
    const css = cssFor('admin-dark') // same CSS constant serves both — the attribute selects the override
    for (const role of ['ground', 'panel', 'ink', 'border']) {
      const darkWindow = createStyleDocument(css, buildPolicyMarkup(policies['admin-dark'], [role]))
      const lightWindow = createStyleDocument(css, buildPolicyMarkup(policies['admin-light'], [role]))
      const darkComputed = resolvePolicyProbe(darkWindow, css, policies['admin-dark'], role)
      const lightComputed = resolvePolicyProbe(lightWindow, css, policies['admin-light'], role)
      assert.notStrictEqual(darkComputed, lightComputed, `admin dark and admin light must differ on ${role}`)
    }
  })

  await check('the ten cross-policy pairs on the shared ink probe: nine of ten are distinct; buyer-light and admin-light coincide BY DESIGN (a named finding, not a bug)', () => {
    // Scoped to the ORIGINAL five route policies this finding is about
    // (42.1-04). 42.2-01 added two more EXPECTED_INK entries, one of which
    // (room-content-canon, root's own --ink) collides with artist-dark BY
    // CONSTRUCTION — .fnart-canon restores the exact canonical contract, so
    // of course it agrees with the unwrapped document root on `ink`. That is
    // Group J's own finding, not this one; this test's fixed `names` list
    // keeps the two findings from being conflated into a single, drifting
    // number.
    const values = EXPECTED_INK
    const names = ['artist-dark', 'buyer-light', 'buyer-dark', 'admin-dark', 'admin-light']
    let distinctPairs = 0
    let totalPairs = 0
    const collisions: string[] = []
    for (let i = 0; i < names.length; i++) {
      for (let j = i + 1; j < names.length; j++) {
        totalPairs++
        if (values[names[i]] === values[names[j]]) {
          collisions.push(`${names[i]} == ${names[j]} (${values[names[i]]})`)
        } else {
          distinctPairs++
        }
      }
    }
    assert.strictEqual(totalPairs, 10)
    assert.deepStrictEqual(
      collisions,
      ['buyer-light == admin-light (rgb(36, 26, 77))'],
      'this verified finding (both ported from the same Claude Design mockup, "for cross-console visual consistency" per console-theme.ts\'s own header) must stay the ONLY collision — any other collision is a NEW finding, not this one'
    )
    assert.strictEqual(distinctPairs, 9, 'nine of the ten pairs must be distinct on the ink probe')
  })

  await check('a canonical sentinel on the document root moves artist-dark and moves NONE of the four scoped policies (the regression gate, both halves in one run)', () => {
    const sentinel = '--ink-rgb: 1 2 3'
    for (const name of Object.keys(policies) as (keyof typeof policies)[]) {
      const policy = policies[name]
      const css = cssFor(name)
      if (name === 'artist-dark') {
        // Single-level probe — see roleProbeHtml's comment above (Group G)
        // on jsdom's nested-var() limitation: root's OWN `--ink` is a
        // two-level derived form (`rgb(var(--ink-rgb) / 1)`), and jsdom
        // does not re-resolve that nesting against an ancestor override.
        // Reading the triplet directly is the real mechanism a Tailwind
        // utility uses (Group D), and it IS what a root edit changes.
        const direct = `<div style="${sentinel}"><div id="artist-sentinel-probe" style="background-color:rgb(var(--ink-rgb) / 1)"></div></div>`
        const window = createStyleDocument(css, direct)
        const computed = computedProperty(window, '#artist-sentinel-probe', 'backgroundColor')
        assert.strictEqual(computed, 'rgb(1, 2, 3)', 'the root sentinel must reach the UNWRAPPED artist-dark probe')
        continue
      }
      const markup = buildPolicyMarkup(policy, ['ink'])
      const sentinelDoc = `<div style="${sentinel}">${markup}</div>`
      const window = createStyleDocument(css, sentinelDoc)
      const computed = resolvePolicyProbe(window, css, policy, 'ink')
      assert.strictEqual(computed, EXPECTED_INK[name], `the root sentinel must NOT reach the masked, scoped policy ${name} — it must stay at its own baseline value`)
    }
  })

  await check('five wrappers as siblings in one document each still resolve their own ink value (isolation that only holds alone is not isolation)', () => {
    const allCss = (Object.keys(policies) as (keyof typeof policies)[]).map(n => policyCss(policies[n])).join('\n')
    const combinedCss = realCss + '\n' + allCss
    const combinedMarkup = (Object.keys(policies) as (keyof typeof policies)[]).map(n => buildPolicyMarkup(policies[n], ['ink'])).join('')
    const window = createStyleDocument(combinedCss, combinedMarkup)
    for (const name of Object.keys(policies) as (keyof typeof policies)[]) {
      const computed = resolvePolicyProbe(window, combinedCss, policies[name], 'ink')
      assert.strictEqual(computed, EXPECTED_INK[name], `policy ${name} did not keep its own value as a sibling of the other four`)
    }
  })

  await check('the resolver refuses an unmatched wrapper rather than reading the root value (must-fail partner)', () => {
    const bogusPolicy = { name: 'bogus' as never, extraCss: null, wrapperClass: 'not-a-real-wrapper-class-anywhere', themeAttr: null }
    const css = realCss
    const window = createStyleDocument(css, buildPolicyMarkup(bogusPolicy, ['ink']))
    assert.strictEqual(wrapperRuleExistsFn(css, 'not-a-real-wrapper-class-anywhere'), false)
    const computed = resolvePolicyProbe(window, css, bogusPolicy, 'ink')
    assert.strictEqual(computed, UNRESOLVED, 'a wrapper class matching no rule must report UNRESOLVED, not fall through to the root value (which would read as "this surface absorbed the contract")')
  })

  await check('the inequality matrix can fail (must-fail partner): with admin\'s light override rule removed, admin-light stops differing from admin-dark', () => {
    const css = cssFor('admin-dark')
    const strippedCss = css.replace(/\.fncon\[data-theme="light"\]\{[^}]*\}/, '')
    assert.notStrictEqual(strippedCss, css, 'sanity: the strip must actually remove the light override rule')
    const darkWindow = createStyleDocument(strippedCss, buildPolicyMarkup(policies['admin-dark'], ['ink']))
    const lightWindow = createStyleDocument(strippedCss, buildPolicyMarkup(policies['admin-light'], ['ink']))
    const darkComputed = resolvePolicyProbe(darkWindow, strippedCss, policies['admin-dark'], 'ink')
    const lightComputed = resolvePolicyProbe(lightWindow, strippedCss, policies['admin-light'], 'ink')
    assert.throws(
      () => assert.notStrictEqual(lightComputed, darkComputed),
      assert.AssertionError,
      'with the light override rule gone, admin-light must fall back to admin-dark\'s own value — the inequality check must be able to fail'
    )
  })

  await check('a known buyer defect: a nested, unthemed .fnbl wrapper resolves the LIGHT token set regardless of the outer cookie (characterisation, not a fix — routed to a todo)', () => {
    // app/sync/catalog/page.tsx:67 renders <CatalogBrowserLight isPublic ...>
    // with no `embedded` prop; CatalogBrowserLight.tsx:551 then renders its
    // OWN nested `<div className={embedded ? undefined : 'fnbl'}>` with no
    // data-theme attribute of its own. Modelled here as an outer themed
    // wrapper (dark, from the cookie) containing an inner unthemed .fnbl.
    const css = cssFor('buyer-dark')
    const outerDark = `<div class="fnbl" data-theme="dark"><div class="fnbl" id="nested-probe"><div style="background-color:var(--ink)" id="nested-ink"></div></div></div>`
    const window = createStyleDocument(css, outerDark)
    const computed = computedProperty(window, '#nested-ink', 'backgroundColor')
    assert.strictEqual(
      computed,
      EXPECTED_INK['buyer-light'],
      'DEFECT (named, not fixed): a buyer wrapper nested inside a dark-themed buyer wrapper, with no theme attribute of its own, resolves the LIGHT ink value regardless of the outer dark cookie — a "white island." Routed to .planning/todos/pending/2026-12-10-nested-buyer-wrapper-theme-defect.md; not fixed here, per D-2 (buyer behaviour preserved) and this plan\'s scope fence (no file under app/ or components/ touched).'
    )
  })

  console.log('\n── Group I: the unplayed-waveform role, resolved through the cascade (42.1-07, D-11) ──')
  // DOM-dependent per the AMENDED banner: every arm below resolves a
  // COMPUTED colour (through resolveColourExpression, which calls
  // getComputedStyle via computed-style.ts), so it lives here rather than
  // in __tests__/wave-unplayed-role.test.ts. The structural/compiled-TEXT
  // half (the key's value form, the typo guard, the divergence gate, the
  // consumer set) lives in that Jest file — this group never duplicates
  // it, only the arms that need a real cascade.

  const WAVE_ROLE_CLASS = 'bg-theme-wave-unplayed'
  const WAVE_ROLE_SELECTOR_HTML = syntheticRawHtmlFor([{ className: WAVE_ROLE_CLASS }])
  const waveRoleSyntheticConfig = {
    ...(realTailwindConfig as object),
    content: [{ raw: WAVE_ROLE_SELECTOR_HTML, extension: 'html' }],
  }
  const waveRoleCss = await compileStylesheet(
    globalsCssSource,
    waveRoleSyntheticConfig as never,
    'verify-token-contract: Group I role compile'
  )
  const [waveRoleResolved] = resolveCensusColours([WAVE_ROLE_CLASS], waveRoleCss)

  // The two frozen Wave 2 (42.1-03) baseline tuples for the two class
  // strings this plan retires — read from the SAME committed baseline file
  // Group F reads, before this plan's own regeneration removed these two
  // entries from it. Captured here as literal tuples (not re-read from the
  // now-regenerated baseline, which no longer carries them) so the
  // unchanged-site and the two-outliers-moved arms compare against the
  // real measured pre-edit values, not a retyped guess.
  const PRE_EDIT_ROOM_STREAM_TUPLE = { r: 138, g: 130, b: 115, a: 0.45 } // bg-d9mu/[0.45], RoomStream.tsx:243 — already agreed
  const PRE_EDIT_OUTLIER_TUPLE = { r: 138, g: 130, b: 115, a: 0.35 } // bg-d9mu/35, TimedTrackPlayer.tsx:942 & VersionComparisonPanel.tsx:446 — the outlier
  const DECIDED_TUPLE = { r: 138, g: 130, b: 115, a: 0.45 } // the owner's decision, D-11

  await check('non-vacuity: the role class actually resolved to a colour expression before any equality claim is made', () => {
    assert.ok(waveRoleResolved.declaredExpression, 'the role class did not emit a rule at all')
    assert.ok(waveRoleResolved.computed, 'the role class resolved to no computed value')
  })

  await check('the role resolves to the decided value: channels equal the canonical ink step\'s triplet, alpha equals 0.45 to four decimal places', () => {
    assert.ok(tuplesEqual(waveRoleResolved.tuple, DECIDED_TUPLE), `expected ${JSON.stringify(DECIDED_TUPLE)}, got ${JSON.stringify(waveRoleResolved.tuple)}`)
  })

  await check('the unchanged site: the role\'s resolved tuple equals RoomStream.tsx:243\'s Wave 2 baseline tuple EXACTLY — the site that already agreed is measurably unmoved', () => {
    assert.ok(
      tuplesEqual(waveRoleResolved.tuple, PRE_EDIT_ROOM_STREAM_TUPLE),
      `RoomStream.tsx:243 must be unmoved: baseline=${JSON.stringify(PRE_EDIT_ROOM_STREAM_TUPLE)} role=${JSON.stringify(waveRoleResolved.tuple)}`
    )
  })

  await check('the two outliers moved: the role\'s resolved tuple differs from the pre-edit bg-d9mu/35 baseline tuple (TimedTrackPlayer.tsx:942 and VersionComparisonPanel.tsx:446), AND equals the decided value — both halves, so neither a no-op nor an overshoot passes', () => {
    assert.ok(
      !tuplesEqual(waveRoleResolved.tuple, PRE_EDIT_OUTLIER_TUPLE),
      `the two outlying sites must no longer resolve to their pre-edit 35% alpha: ${JSON.stringify(waveRoleResolved.tuple)}`
    )
    assert.ok(
      tuplesEqual(waveRoleResolved.tuple, DECIDED_TUPLE),
      `the two outlying sites must resolve to the decided 45% alpha: ${JSON.stringify(waveRoleResolved.tuple)}`
    )
  })

  await check('removing the canonical :root triplets breaks the role\'s colour (must-fail partner — separates "the right colour" from "the right colour through the contract")', async () => {
    const strippedGlobalsCss = globalsCssSource.replace(
      /--ground-rgb:[^;]+;[\s\S]*?--danger-fg-rgb:[^;]+;/,
      '/* canonical triplets removed for this must-fail arm */'
    )
    assert.notStrictEqual(strippedGlobalsCss, globalsCssSource, 'sanity: the strip must actually remove the triplet block')
    const strippedCss = await compileStylesheet(
      strippedGlobalsCss,
      waveRoleSyntheticConfig as never,
      'verify-token-contract: Group I triplets-removed must-fail arm'
    )
    const [strippedResolved] = resolveCensusColours([WAVE_ROLE_CLASS], strippedCss)
    assert.throws(
      () => assert.ok(tuplesEqual(strippedResolved.tuple, DECIDED_TUPLE), 'with the canonical triplets removed, the role must NOT still resolve to the decided colour'),
      assert.AssertionError,
      'the role\'s colour-correctness check must be able to fail when the --ink-2-rgb declaration it depends on is gone'
    )
  })

  await check('a reference to --wave-unplayed itself (the pre-existing, zero-consumer derived whole colour) does NOT move the role — the bridge key reads --ink-2-rgb directly, never the derived property, so overriding the unused one changes nothing', () => {
    const html = `<div style="--wave-unplayed: rgb(1 2 3 / 1)">${WAVE_ROLE_SELECTOR_HTML}</div>`
    const window = createStyleDocument(waveRoleCss, html)
    const computed = computedProperty(window, cssClassSelector(WAVE_ROLE_CLASS), 'backgroundColor')
    assert.strictEqual(computed, 'rgba(138, 130, 115, 0.45)', 'overriding the unused --wave-unplayed property must not move the role, which reads --ink-2-rgb directly')
  })

  console.log('\n── Group J: the two artist palette policies (42.2-01, D-6/D-7/D-9) ──')
  // DOM-dependent per the AMENDED banner. This plan applies NEITHER wrapper
  // class anywhere under app/ or components/ — these checks resolve the
  // two policies against the real compiled stylesheet purely to prove the
  // MECHANISM, exactly the way Group H already proves the five route
  // policies without any of them being "applied" by this repository's own
  // routes beyond their real, shipped locations.

  const artistThemeModule = await import('../components/artist/artist-theme')
  const { ARTIST_LEGACY_VALUES: artistLegacyValues, ARTIST_PALETTE_CSS } = artistThemeModule

  // The seven roles with a declared WHOLE colour under both artist
  // policies (`<cascade_mechanics>`). `border` is excluded from this raw
  // `var(--role)` probe set on purpose — per the module's own header, the
  // whole-colour `--border` property is declared by NEITHER rule (root's
  // literal `rgba(255,255,255,.08)` stays untouched, D-8), so a raw
  // `var(--border)` probe would read root's value under BOTH policies,
  // telling us nothing about either rule. `border`'s own channel-masking is
  // proved separately below, through the `theme-border` bridge key, which
  // is its only reader.
  const WHOLE_COLOUR_ROLES = ['ground', 'panel', 'panel-2', 'ink', 'ink-2', 'ink-3', 'border-2'] as const

  const ARTIST_EXPECTED_LEGACY: Record<string, string> = {
    ground: 'rgb(0, 0, 0)',
    panel: 'rgb(18, 18, 20)',
    'panel-2': 'rgb(22, 22, 24)',
    ink: 'rgb(255, 255, 255)',
    'ink-2': 'rgb(212, 212, 216)',
    'ink-3': 'rgb(139, 139, 151)',
    'border-2': 'rgba(255, 255, 255, 0.16)',
  }
  const ARTIST_EXPECTED_CANON: Record<string, string> = {
    ground: 'rgb(14, 13, 11)',
    panel: 'rgb(26, 24, 21)',
    'panel-2': 'rgb(39, 36, 33)', // D-7 DECIDED 2026-12-14 (decide-now): warm raised surface
    ink: 'rgb(236, 230, 218)',
    'ink-2': 'rgb(138, 130, 115)',
    'ink-3': 'rgb(137, 129, 114)', // D-7 DECIDED: warm tertiary text, min 4.5:1 vs panel
    'border-2': 'rgba(236, 230, 218, 0.16)', // D-7 DECIDED: cream emphasis boundary, paired with theme-border's cream .11
  }

  function sanityCheckArtistExpectedAgainstDerivation() {
    for (const role of ['ground', 'panel', 'panel-2', 'ink', 'ink-2', 'ink-3']) {
      const triplet = artistLegacyValues[role].rgb
      const expectedRgb = `rgb(${triplet.split(' ').join(', ')})`
      assert.strictEqual(ARTIST_EXPECTED_LEGACY[role], expectedRgb, `ARTIST_EXPECTED_LEGACY[${role}] must agree with the module's own derived triplet`)
    }
    const border2Triplet = artistLegacyValues['border-2'].rgb
    assert.strictEqual(ARTIST_EXPECTED_LEGACY['border-2'], `rgba(${border2Triplet.split(' ').join(', ')}, 0.16)`)
  }
  sanityCheckArtistExpectedAgainstDerivation()

  function artistCssFor(policyName: 'artist-shell-legacy' | 'room-content-canon'): string {
    return realCss + '\n' + policyCss(policies[policyName])
  }

  await check('non-vacuity: every one of the fourteen raw var() probes (seven roles x two policies) resolved to a parseable, non-UNRESOLVED colour before any equality claim is made', () => {
    for (const policyName of ['artist-shell-legacy', 'room-content-canon'] as const) {
      const css = artistCssFor(policyName)
      for (const role of WHOLE_COLOUR_ROLES) {
        const window = createStyleDocument(css, buildPolicyMarkup(policies[policyName], [role]))
        const computed = resolvePolicyProbe(window, css, policies[policyName], role)
        assert.notStrictEqual(computed, UNRESOLVED, `${policyName}/${role} must not be UNRESOLVED`)
        assert.ok(computed.length > 0, `${policyName}/${role} resolved to an empty string`)
      }
    }
  })

  await check('legacy equality: each of the seven roles resolves, through the real cascade, to the exact value derived from its cited tailwind.config.ts key', () => {
    const css = artistCssFor('artist-shell-legacy')
    for (const role of WHOLE_COLOUR_ROLES) {
      const window = createStyleDocument(css, buildPolicyMarkup(policies['artist-shell-legacy'], [role]))
      const computed = resolvePolicyProbe(window, css, policies['artist-shell-legacy'], role)
      assert.strictEqual(computed, ARTIST_EXPECTED_LEGACY[role], `legacy/${role}: expected ${ARTIST_EXPECTED_LEGACY[role]}, got ${computed}`)
    }
  })

  await check('canonical equality: each of the seven roles resolves to the value app/globals.css\'s second :root rule declares', () => {
    const css = artistCssFor('room-content-canon')
    for (const role of WHOLE_COLOUR_ROLES) {
      const window = createStyleDocument(css, buildPolicyMarkup(policies['room-content-canon'], [role]))
      const computed = resolvePolicyProbe(window, css, policies['room-content-canon'], role)
      assert.strictEqual(computed, ARTIST_EXPECTED_CANON[role], `canon/${role}: expected ${ARTIST_EXPECTED_CANON[role]}, got ${computed}`)
    }
  })

  await check('the nesting arm: .fnart-canon nested INSIDE .fnart-legacy, in one document, still resolves the canonical values — the nesting the real DOM will have (not redundant with the arms above: scripts/verify-token-contract.ts:715 already documents a nested-wrapper defect elsewhere in this repo)', () => {
    const css = artistCssFor('room-content-canon') // same extraCss (ARTIST_PALETTE_CSS) serves both rules
    for (const role of WHOLE_COLOUR_ROLES) {
      const innerMarkup = buildPolicyMarkup(policies['room-content-canon'], [role])
      const nested = `<div class="fnart-legacy" id="wrap-artist-shell-legacy">${innerMarkup}</div>`
      const window = createStyleDocument(css, nested)
      const computed = resolvePolicyProbe(window, css, policies['room-content-canon'], role)
      assert.strictEqual(computed, ARTIST_EXPECTED_CANON[role], `nested canon/${role}: expected ${ARTIST_EXPECTED_CANON[role]}, got ${computed}`)
    }
  })

  await check('paired inequality: every role whose legacy and canonical values genuinely differ resolves to two different tuples — AND the comparator itself can report two identical tuples as equal (the partner that makes the inequality meaningful, D-9: two wrong colours still differ). D-7 DECIDED 2026-12-14: panel-2/ink-3/border-2 now differ too, same as the other four roles', () => {
    assert.strictEqual(WHOLE_COLOUR_ROLES.length, 7, 'sanity: all seven roles are expected to differ post-D-7')
    for (const role of WHOLE_COLOUR_ROLES) {
      assert.notStrictEqual(ARTIST_EXPECTED_LEGACY[role], ARTIST_EXPECTED_CANON[role], `${role} was expected to differ between legacy and canon`)
    }
    // must-fail partner: the comparator itself can detect two identical
    // tuples as NOT differing -- proving the inequality assertion above
    // isn't vacuously true for any input.
    assert.throws(
      () => assert.notStrictEqual('rgb(1, 2, 3)', 'rgb(1, 2, 3)'),
      assert.AssertionError,
      'notStrictEqual must be able to fail when the two values are identical'
    )
  })

  await check('must-fail partner: a misspelled wrapper class reports UNRESOLVED rather than falling through to root\'s canonical value', () => {
    const bogusPolicy = { name: 'bogus-artist' as never, extraCss: ARTIST_PALETTE_CSS, wrapperClass: 'fnart-legacyyyy-typo', themeAttr: null }
    const css = realCss + '\n' + policyCss(bogusPolicy)
    assert.strictEqual(wrapperRuleExistsFn(css, 'fnart-legacyyyy-typo'), false)
    const window = createStyleDocument(css, buildPolicyMarkup(bogusPolicy, ['ink']))
    const computed = resolvePolicyProbe(window, css, bogusPolicy, 'ink')
    assert.strictEqual(computed, UNRESOLVED, 'a misspelled wrapper class must report UNRESOLVED, not root\'s canonical --ink')
  })

  await check('must-fail partner: removing one role\'s declaration from .fnart-legacy makes that role resolve to root\'s canonical value instead, and the legacy-equality assertion fails naming the role', () => {
    // `ground` (not panel-2/ink-3/border-2 — the D-7-pending roles, whose
    // legacy and canonical values are IDENTICAL today, which would make
    // this partner vacuously "pass" by never actually diverging).
    const legacyBlock = extractRuleBodyLocal(ARTIST_PALETTE_CSS, /\.fnart-legacy/)
    const strippedLegacyBlock = legacyBlock.replace('--ground-rgb:0 0 0;', '').replace('--ground:rgb(var(--ground-rgb) / 1);', '')
    assert.notStrictEqual(strippedLegacyBlock, legacyBlock, 'sanity: the strip must actually remove ground\'s declarations')
    const strippedCss = ARTIST_PALETTE_CSS.replace(legacyBlock, strippedLegacyBlock)
    const strippedPolicy = { name: 'artist-shell-legacy' as const, extraCss: strippedCss, wrapperClass: 'fnart-legacy', themeAttr: null }
    const css = realCss + '\n' + policyCss(strippedPolicy)
    const window = createStyleDocument(css, buildPolicyMarkup(strippedPolicy, ['ground']))
    const computed = resolvePolicyProbe(window, css, strippedPolicy, 'ground')
    assert.strictEqual(computed, ARTIST_EXPECTED_CANON['ground'], 'with ground\'s declaration stripped from .fnart-legacy, it must fall through to root\'s canonical value')
    assert.throws(
      () => assert.strictEqual(computed, ARTIST_EXPECTED_LEGACY['ground']),
      assert.AssertionError,
      'the legacy-equality assertion for ground must fail once its declaration is removed'
    )
  })

  await check('the whole-colour arm (<cascade_mechanics>): a raw var(--role) consumer resolves each policy\'s own value, and a control with ONLY the whole-colour declaration removed (channel left in place) falls through to root — proving a channel-only override does not cover a raw consumer', () => {
    const legacyBlock = extractRuleBodyLocal(ARTIST_PALETTE_CSS, /\.fnart-legacy/)
    const channelOnlyBlock = legacyBlock.replace('--panel-2:rgb(var(--panel-2-rgb) / 1);', '')
    assert.notStrictEqual(channelOnlyBlock, legacyBlock, 'sanity: the strip must remove only the whole-colour declaration, keeping the channel')
    assert.ok(channelOnlyBlock.includes('--panel-2-rgb:22 22 24;'), 'sanity: the channel declaration must survive the strip')
    const controlCss = ARTIST_PALETTE_CSS.replace(legacyBlock, channelOnlyBlock)
    const controlPolicy = { name: 'artist-shell-legacy' as const, extraCss: controlCss, wrapperClass: 'fnart-legacy', themeAttr: null }
    const css = realCss + '\n' + policyCss(controlPolicy)
    const window = createStyleDocument(css, buildPolicyMarkup(controlPolicy, ['panel-2']))
    const computed = resolvePolicyProbe(window, css, controlPolicy, 'panel-2')
    assert.strictEqual(
      computed,
      ARTIST_EXPECTED_CANON['panel-2'],
      'with ONLY the whole-colour declaration removed (channel intact), a raw var(--panel-2) consumer must fall through to root\'s canonical value -- if this does NOT fall through, <cascade_mechanics> is wrong and this plan\'s whole shape is built on a false premise'
    )
  })

  const WAVE_ROLE_SYNTHETIC_HTML_FOR_BORDER = syntheticRawHtmlFor([{ className: 'bg-theme-border' }, { className: 'bg-d9hair' }])
  const themeBorderSyntheticConfig = {
    ...(realTailwindConfig as object),
    content: [{ raw: WAVE_ROLE_SYNTHETIC_HTML_FOR_BORDER, extension: 'html' }],
  }
  const themeBorderCompiledCss = await compileStylesheet(globalsCssSource, themeBorderSyntheticConfig as never, 'verify-token-contract: Group J theme-border compile')

  function themeBorderDocFor(policyName: 'artist-shell-legacy' | 'room-content-canon'): { css: string; markup: string } {
    const css = themeBorderCompiledCss + '\n' + policyCss(policies[policyName])
    const wrapperClass = policies[policyName].wrapperClass
    const markup = `<div class="${wrapperClass}"><div id="theme-border-probe-${policyName}" class="bg-theme-border"></div><div id="d9hair-probe-${policyName}" class="bg-d9hair"></div></div>`
    return { css, markup }
  }

  await check('the border bridge — equality, not plausibility: border-theme-border resolves to EXACTLY rgba(255,255,255,0.08) under .fnart-legacy and EXACTLY rgba(236,230,218,0.11) under .fnart-canon', () => {
    for (const [policyName, expected] of [
      ['artist-shell-legacy', 'rgba(255, 255, 255, 0.08)'],
      ['room-content-canon', 'rgba(236, 230, 218, 0.11)'],
    ] as const) {
      const { css, markup } = themeBorderDocFor(policyName)
      const window = createStyleDocument(css, markup)
      const computed = normalizeColor(computedProperty(window, `#theme-border-probe-${policyName}`, 'backgroundColor'))
      console.log(`         theme-border under ${policyName} = ${computed} (expected ${expected})`)
      assert.strictEqual(computed, expected, `theme-border under ${policyName}: expected ${expected}, got ${computed}`)
    }
  })

  await check('the paired assertion that gives the border bridge meaning: under .fnart-canon, border-theme-border EQUALS border-d9hair in the same document — one hairline in the room, not two', () => {
    const { css, markup } = themeBorderDocFor('room-content-canon')
    const window = createStyleDocument(css, markup)
    const themeBorder = normalizeColor(computedProperty(window, '#theme-border-probe-room-content-canon', 'backgroundColor'))
    const d9hair = normalizeColor(computedProperty(window, '#d9hair-probe-room-content-canon', 'backgroundColor'))
    assert.strictEqual(themeBorder, d9hair, `border-theme-border (${themeBorder}) must equal border-d9hair (${d9hair}) under the canonical policy`)
  })

  await check('must-fail partner: a third --border-rgb value in .fnart-canon makes the border-bridge equality fail, naming the policy and both tuples', () => {
    const canonBlock = extractRuleBodyLocal(ARTIST_PALETTE_CSS, /\.fnart-canon/)
    const mutatedCanonBlock = canonBlock.replace('--border-rgb:236 230 218;', '--border-rgb:9 9 9;')
    assert.notStrictEqual(mutatedCanonBlock, canonBlock, 'sanity: the mutation must actually change the block')
    const mutatedCss = ARTIST_PALETTE_CSS.replace(canonBlock, mutatedCanonBlock)
    const mutatedPolicy = { name: 'room-content-canon' as const, extraCss: mutatedCss, wrapperClass: 'fnart-canon', themeAttr: null }
    const css = themeBorderCompiledCss + '\n' + policyCss(mutatedPolicy)
    const wrapperOpen = `<div class="fnart-canon">`
    const markup = `${wrapperOpen}<div id="mutated-theme-border-probe" class="bg-theme-border"></div><div id="mutated-d9hair-probe" class="bg-d9hair"></div></div>`
    const window = createStyleDocument(css, markup)
    const mutatedThemeBorder = normalizeColor(computedProperty(window, '#mutated-theme-border-probe', 'backgroundColor'))
    const mutatedD9hair = normalizeColor(computedProperty(window, '#mutated-d9hair-probe', 'backgroundColor'))
    assert.notStrictEqual(mutatedThemeBorder, 'rgba(236, 230, 218, 0.11)', `policy room-content-canon: mutated theme-border must not still be the correct cream tuple, got ${mutatedThemeBorder}`)
    assert.throws(
      () => assert.strictEqual(mutatedThemeBorder, mutatedD9hair),
      assert.AssertionError,
      `the border-bridge equality must fail once --border-rgb is mutated: theme-border=${mutatedThemeBorder} d9hair=${mutatedD9hair}`
    )
  })

  // RETIRED 2026-12-14: Group J previously declared `doing`/`people` accent
  // channels as brandindigo in `.fnart-legacy` (O-1) and asserted both
  // resolved to the brandindigo tuple. That inverted O-1's direction (see
  // `components/artist/artist-theme.ts`'s header) and has been removed along
  // with the accent-only synthetic compile it required. No accent or status
  // role is declared by either policy; both fall through to `:root`.

  console.log('\n── Group J2: the APPLIED arms (42.2-02, Wave 1) — the mechanism, run against the real nesting ──')
  // Group J above proves the MECHANISM: the two policies, resolved against
  // the real compiled stylesheet, in isolation. This section proves the
  // APPLICATION: `.fnart-legacy` is now really on
  // `app/(artist)/layout.tsx:138` and `.fnart-canon` is now really on
  // `app/(artist)/vault/works/[workId]/page.tsx:998` (Task 1), nested the
  // way the real DOM nests them. "The policy declares the right values" and
  // "the applied policy produces the right colours in the real nesting" are
  // two different claims; only the first one is cheap.

  const { censusSearchSpace, stripVariants, PREFIX_GROUP, VARIANT_CHAIN, MODIFIER_GROUP } = await import(
    '../lib/tailwind-guard/d9-census'
  )

  /** Resolves ONE class's declared colour expression (lifted verbatim from
   * `compiledCss`, same technique as `resolveCensusColours`) against a
   * document where the probe sits `.fnart-legacy` > `.fnart-canon` — the
   * real nesting Task 1 produced, not the document root Group F resolves
   * against. Returns `null` if the class has no rule in `compiledCss` at
   * all (never silently coerced into a false "pass"). */
  function resolveClassUnderAppliedRoom(compiledCss: string, cascadeCss: string, className: string): string | null {
    const expression = extractColourExpression(compiledCss, className)
    if (expression === null) return null
    const wrapperCss = `${cascadeCss}\n.room-applied-probe-wrapper{background-color: ${expression};}`
    const window = createStyleDocument(
      wrapperCss,
      '<div class="fnart-legacy"><div class="fnart-canon"><div class="room-applied-probe-wrapper" id="room-applied-probe"></div></div></div>'
    )
    const raw = computedProperty(window, '#room-applied-probe', 'backgroundColor')
    return normalizeColor(raw)
  }

  const roomAppliedCascadeCss = postEditSyntheticCss + '\n' + ARTIST_PALETTE_CSS

  // The theme-* half of the room-unchanged arm's population. `d9-census.ts`
  // only enumerates the seven `d9*` token names (Group F already covers
  // those via the shared `census`/`classNames` built above); the Tailwind
  // `theme-*` bridge keys are a DISTINCT, separately-named population this
  // plan's `<d7_branch_note>` requires covering too. Token NAMES are read
  // from the real `tailwind.config.ts` colours object (every key beginning
  // `theme-`) rather than hand-listed, and the SEARCH itself reuses
  // `d9-census.ts`'s own exported `PREFIX_GROUP`/`VARIANT_CHAIN`/
  // `MODIFIER_GROUP` pieces rather than a hand-written matcher — the same
  // "never a hand-written class list" discipline the plan names by name.
  function themeTokenSuffixes(): string[] {
    const colors = (realTailwindConfig.theme?.extend?.colors ?? {}) as Record<string, string>
    return Object.keys(colors)
      .filter(k => k.startsWith('theme-'))
      .map(k => k.slice('theme-'.length))
  }

  function escapeRegExp(s: string): string {
    return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  }

  function enumerateThemeClasses(): Array<{ className: string; files: string[] }> {
    const suffixes = themeTokenSuffixes()
    assert.ok(suffixes.length > 0, 'sanity: the real tailwind.config.ts must declare at least one theme-* key')
    const alternation = [...suffixes].sort((a, b) => b.length - a.length).map(escapeRegExp).join('|')
    const regexStr = `(?<![\\w:-])${VARIANT_CHAIN}${PREFIX_GROUP}-theme-(?:${alternation})${MODIFIER_GROUP}(?![\\w])`
    const regex = new RegExp(regexStr, 'g')
    const byClass = new Map<string, Set<string>>()
    for (const file of censusSearchSpace()) {
      const content = readFileSync(file, 'utf8')
      const re = new RegExp(regex.source, regex.flags)
      let m: RegExpExecArray | null
      while ((m = re.exec(content)) !== null) {
        const bare = stripVariants(m[0])
        if (!byClass.has(bare)) byClass.set(bare, new Set())
        byClass.get(bare)!.add(path.relative(process.cwd(), file))
      }
    }
    return [...byClass.entries()]
      .map(([className, files]) => ({ className, files: [...files].sort() }))
      .sort((a, b) => a.className.localeCompare(b.className))
  }

  const themeCensus = enumerateThemeClasses()
  const themeClassNames = themeCensus.map(e => e.className)
  const themeSyntheticCss = await compileStylesheet(
    globalsCssSource,
    syntheticConfigFor(realTailwindConfig, themeClassNames) as never,
    'verify-token-contract: Group J2 theme-* synthetic compile'
  )

  await check('non-vacuity: the room-unchanged enumeration (d9 census + theme-* census) found a realistic population, and every probe resolved to a parseable colour', () => {
    assert.ok(census.length >= 40, `d9 census of ${census.length} is implausibly small`)
    assert.ok(themeCensus.length >= 1, 'the theme-* census must find at least one real usage (bg-theme-wave-unplayed)')
    for (const className of classNames) {
      const resolved = resolveClassUnderAppliedRoom(postEditSyntheticCss, roomAppliedCascadeCss, className)
      assert.ok(resolved && resolved.length > 0, `${className}: resolved to an empty or null value under the applied room`)
    }
    for (const className of themeClassNames) {
      const resolved = resolveClassUnderAppliedRoom(themeSyntheticCss, themeSyntheticCss + '\n' + ARTIST_PALETTE_CSS, className)
      assert.ok(resolved && resolved.length > 0, `${className}: resolved to an empty or null value under the applied room`)
    }
  })

  await check('the room-unchanged arm (baseline-keyed, not enumeration-keyed): every d9 census class with a committed baseline entry resolves, nested .fnart-legacy > .fnart-canon the real way, to that SAME baseline tuple', () => {
    const mismatches: string[] = []
    for (const className of classNames) {
      const base = baselineByClass.get(className)
      if (!base) continue // the unmatched-report check below is the one that asserts on this population
      const resolved = resolveClassUnderAppliedRoom(postEditSyntheticCss, roomAppliedCascadeCss, className)
      const tuple = resolved ? parseColourTuple(resolved) : null
      if (!tuplesEqual(tuple, base.tuple)) {
        mismatches.push(`${className}: baseline=${JSON.stringify(base.tuple)} applied=${resolved}`)
      }
    }
    assert.deepStrictEqual(mismatches, [], 'every baseline-covered class must resolve, under the real applied nesting, to its committed pre-change tuple')
  })

  await check('the enumeration vs. baseline gap, named: the ONLY enumerated d9 classes with no baseline entry are none; the theme-* population now ALSO carries 42.2-03\'s own converted roles, named explicitly rather than silently absorbed', () => {
    const unmatchedD9 = classNames.filter(c => !baselineByClass.has(c))
    assert.deepStrictEqual(unmatchedD9, [], 'every d9 census class is expected to have a baseline entry (42.1-03 generated the baseline from this exact census)')
    // UPDATED 2026-12-18 (42.3-02b, C-2 wave 1): extended again (Rule 1 —
    // stale assertion, same shape as 42.2-03's own prior extension). This
    // plan's 94 conversions across collaborators/ and split-sheets/ added
    // `theme-people`, `theme-doing` (new call sites), `theme-warning-*` and
    // `theme-danger-*` to the live population for the first time. Every new
    // entry below is a real class one of THIS plan's conversions introduced
    // (`42.3-USAGE-INVENTORY.md`), named individually rather than absorbed
    // into a widened inequality or count — the same discipline the 42.2-03
    // comment above describes.
    //
    // UPDATED AGAIN 2026-12-18 (42.3-03, C-2 wave 3): `bg-theme-ink-2/20`
    // and `border-theme-ink-2/50` added. `MetadataStudio.tsx`'s two
    // selected-chip/toggle treatments (`:1239`, `:1249`) converted
    // `bg-lav/20`/`border-lav/50` — a neutral translucent wash, not identity
    // or action — to `theme-ink-2` with the same alpha modifiers carried
    // through unchanged (`42.3-USAGE-INVENTORY.md`, 42.3-03 section).
    //
    // UPDATED AGAIN 2026-12-18 (42.3-04a, C-2/C-5): `bg-theme-people/5`
    // added. Task 1 converted CollaboratorForm.tsx:136's invite-nudge
    // callout from D-14's people bridging class, since RETIRED in full by
    // 42.3-04b, directly to its canonical theme-people replacement,
    // preserving the exact 5 percent fill opacity (`42.3-04a-PLAN.md`'s
    // `<measured_surface>` table, entries 2-3). `text-theme-doing`,
    // `text-theme-people`, and `border-theme-people/20` were already
    // present from prior plans and need no new entry.
    const EXPECTED_THEME_CLASSES_POST_PLAN_03 = [
      'accent-theme-doing',
      'bg-theme-danger-bg',
      'bg-theme-doing',
      'bg-theme-ground',
      'bg-theme-ground/85',
      'bg-theme-ink-2/20',
      'bg-theme-ink/[.03]',
      'bg-theme-ink/[.06]',
      'bg-theme-ink/10',
      'bg-theme-ink/5',
      'bg-theme-panel',
      'bg-theme-panel-2',
      'bg-theme-people/[0.04]',
      'bg-theme-people/10',
      'bg-theme-people/15',
      'bg-theme-people/5',
      'bg-theme-warning-bg',
      'bg-theme-wave-unplayed',
      'border-theme-border',
      'border-theme-border-2',
      'border-theme-danger-line',
      'border-theme-doing',
      'border-theme-ink-2/50',
      'border-theme-ink/20',
      'border-theme-people/20',
      'border-theme-people/30',
      'border-theme-people/70',
      'border-theme-warning-line',
      'text-theme-danger-fg',
      'text-theme-doing',
      'text-theme-ink-2',
      'text-theme-ink-2/80',
      'text-theme-ink-3',
      'text-theme-ink-3/60',
      'text-theme-people',
    ].sort((a, b) => a.localeCompare(b))
    assert.deepStrictEqual(themeClassNames, EXPECTED_THEME_CLASSES_POST_PLAN_03, 'the theme-* population must be exactly this plan\'s named conversions plus every prior plan\'s — any other name is a NEW surface this check must not silently pass over')
    const waveUnplayed = themeCensus.find(e => e.className === 'bg-theme-wave-unplayed')
    assert.ok(waveUnplayed, 'sanity: the enumerator must have found bg-theme-wave-unplayed at all')
    assert.deepStrictEqual(
      waveUnplayed!.files,
      [
        'components/catalogue/RoomStream.tsx',
        'components/catalogue/TimedTrackPlayer.tsx',
        'components/catalogue/VersionComparisonPanel.tsx',
      ].sort(),
      'bg-theme-wave-unplayed must be found at exactly the three cited call sites, by name'
    )
  })

  await check('must-fail partner: stripping panel\'s declaration out of .fnart-canon makes at least one room class\'s resolved tuple diverge from its baseline, and the comparator names the class and both tuples', () => {
    const canonBlock = extractRuleBodyLocal(ARTIST_PALETTE_CSS, /\.fnart-canon/)
    const strippedCanonBlock = canonBlock.replace('--panel-rgb:26 24 21;', '').replace('--panel:rgb(var(--panel-rgb) / 1);', '')
    assert.notStrictEqual(strippedCanonBlock, canonBlock, 'sanity: the strip must actually remove panel\'s declarations')
    const strippedCss = ARTIST_PALETTE_CSS.replace(canonBlock, strippedCanonBlock)
    const strippedCascadeCss = postEditSyntheticCss + '\n' + strippedCss
    // REPOINTED 2026-12-14: this arm stripped --panel-2-rgb, which NO census
    // class reads. The census is the d9 bridge keys and they read ground,
    // panel, ink, ink-2, doing and people only (tailwind.config.ts:98-104), so
    // the arm was structurally vacuous and its own sanity assertion caught
    // that, which is that assertion doing its job.
    const candidateClasses = classNames.filter(c => {
      const expr = extractColourExpression(postEditSyntheticCss, c)
      return expr !== null && expr.includes('--panel-rgb')
    })
    assert.ok(candidateClasses.length > 0, 'sanity: at least one census class must read --panel-rgb for this must-fail arm to mean anything')
    const mismatches: string[] = []
    for (const className of candidateClasses) {
      const base = baselineByClass.get(className)
      if (!base) continue
      const resolved = resolveClassUnderAppliedRoom(postEditSyntheticCss, strippedCascadeCss, className)
      const tuple = resolved ? parseColourTuple(resolved) : null
      if (!tuplesEqual(tuple, base.tuple)) {
        mismatches.push(`${className}: baseline=${JSON.stringify(base.tuple)} applied=${resolved}`)
      }
    }
    assert.ok(mismatches.length > 0, 'stripping --panel-2-rgb from .fnart-canon must move at least one room class away from its baseline')
    assert.throws(() => assert.deepStrictEqual(mismatches, []), assert.AssertionError, `the room-unchanged assertion must be able to fail, naming: ${mismatches.join('; ')}`)
  })

  await check('must-fail partner: the unchanged-colour comparator (tuplesEqual) itself can report a difference when handed a deliberately shifted tuple, naming both tuples', () => {
    const real = { r: 39, g: 36, b: 33, a: 1 }
    const shifted = { r: 1, g: 2, b: 3, a: 1 }
    assert.ok(!tuplesEqual(real, shifted), `tuplesEqual must be able to report these as different: ${JSON.stringify(real)} vs ${JSON.stringify(shifted)}`)
  })

  await check('the unported-side arm: the eight masked roles resolve to their legacy values inside .fnart-legacy ALONE (no .fnart-canon descendant) — standing for the 14 other Topbar routes and everything else under the shell', () => {
    for (const role of WHOLE_COLOUR_ROLES) {
      const css = artistCssFor('artist-shell-legacy')
      const window = createStyleDocument(css, buildPolicyMarkup(policies['artist-shell-legacy'], [role]))
      const computed = resolvePolicyProbe(window, css, policies['artist-shell-legacy'], role)
      assert.strictEqual(computed, ARTIST_EXPECTED_LEGACY[role], `unported-side/${role}: expected ${ARTIST_EXPECTED_LEGACY[role]}, got ${computed}`)
    }
    // border (no whole-colour form) via its only reader, theme-border.
    const { css, markup } = themeBorderDocFor('artist-shell-legacy')
    const window = createStyleDocument(css, markup)
    const computed = normalizeColor(computedProperty(window, '#theme-border-probe-artist-shell-legacy', 'backgroundColor'))
    assert.strictEqual(computed, 'rgba(255, 255, 255, 0.08)', `unported-side/border: expected the legacy hairline, got ${computed}`)
  })

  await check('D-5\'s inheritance claim, resolved rather than reasoned about: a position:fixed descendant of .fnart-canon (nested inside .fnart-legacy, the real DOM shape) still resolves the canonical panel-2 value', () => {
    const css = artistCssFor('room-content-canon')
    const fixedMarkup = '<div class="fnart-legacy"><div class="fnart-canon"><div id="fixed-overlay-probe" style="position:fixed;background-color:var(--panel-2)"></div></div></div>'
    const window = createStyleDocument(css, fixedMarkup)
    const computed = normalizeColor(computedProperty(window, '#fixed-overlay-probe', 'backgroundColor'))
    assert.strictEqual(computed, ARTIST_EXPECTED_CANON['panel-2'], `fixed-overlay probe: expected ${ARTIST_EXPECTED_CANON['panel-2']}, got ${computed}`)
  })

  await check('.d9-room has not reappeared under any name the real compiled stylesheet or the artist policy CSS would carry', () => {
    assert.ok(!realCss.includes('.d9-room'), 'the real compiled stylesheet must not contain .d9-room')
    assert.ok(!ARTIST_PALETTE_CSS.includes('.d9-room'), 'the artist policy CSS must not contain .d9-room')
  })

  console.log('\n── Group J3R: the compatibility-seam RETIREMENT certificate (42.3-04b, C-5) — the computed half, replacing retired Group J3 ──')
  // RETIRED 2026-12-19 (42.3-04b, ledger Amendment 5): Group J3's twelve
  // named checks proved D-14's bridging MECHANISM — two Tailwind keys, two
  // policy channels per policy, and a refusal-only retirement predicate.
  // All of it is deleted, so those twelve checks' subject no longer exists
  // for anything to prove and they retire with it. They do NOT become
  // twelve absence assertions: certificate conjuncts 6-8 below carry that,
  // and twelve negatives would be duplication.
  //
  // The zero-replacement outcome was REJECTED by the owner: it would drop
  // the computed chain from the six replacements, through the real nested
  // policies, to the compiled stylesheet. Three named checks replace the
  // twelve, one per guarantee. Verifier arithmetic: 98 - 12 + 3 = 89.
  //
  // The three helpers Group J3 defined -- `resolveClassUnderArtistWrapper`,
  // `underLegacyAlone`, `underNestedCanon` -- are KEPT (Group J4 already
  // depends on the latter two) and reused here, verbatim. No second cascade
  // implementation is written.

  /** Resolves one class's declared colour expression against a given
   * cascade, inside whatever wrapper markup the caller supplies —
   * deliberately NOT hardcoded to the nested shape the way Group J2's
   * `resolveClassUnderAppliedRoom` is, because this group needs BOTH the
   * legacy-alone and the nested arrangements. Returns `null` if the class
   * has no compiled rule at all, never silently coerced into a false pass. */
  function resolveClassUnderArtistWrapper(compiledCss: string, cascadeCss: string, className: string, wrapperHtml: (inner: string) => string): string | null {
    const expression = extractColourExpression(compiledCss, className)
    if (expression === null) return null
    const probeId = 'artist-wrapper-probe'
    const wrapperCss = `${cascadeCss}\n#${probeId}{background-color: ${expression};}`
    const window = createStyleDocument(wrapperCss, wrapperHtml(`<div id="${probeId}"></div>`))
    const raw = computedProperty(window, `#${probeId}`, 'backgroundColor')
    return normalizeColor(raw)
  }

  const underLegacyAlone = (inner: string) => `<div class="fnart-legacy">${inner}</div>`
  const underNestedCanon = (inner: string) => `<div class="fnart-legacy"><div class="fnart-canon">${inner}</div></div>`

  const { missingSelectors: missingSelectorsFn } = compiledSelectorsModule

  /** The four retired names, read from the single source of truth in
   * `lib/tailwind-guard/compat-retirement.ts` rather than retyped here — a
   * second copy of a vocabulary is how a vocabulary goes stale. */
  const { FORMER_SITES, RETIRED_COMPAT_NAMES: RETIRED_COMPAT_NAMES_FOR_VERIFIER } = await import('../lib/tailwind-guard/compat-retirement')

  /** The four DISTINCT replacement utilities the six former sites carry.
   * Six sites, four distinct classes: `text-theme-doing` and
   * `text-theme-people` each appear at more than one site. Derived from
   * `lib/tailwind-guard/compat-retirement.ts`'s FORMER_SITES manifest below
   * rather than retyped, so the two populations cannot diverge. */
  const REPLACEMENT_CLASSES = [...new Set(FORMER_SITES.map(s => s.expectedClass))].sort()

  const replacementSyntheticCss = await compileStylesheet(
    globalsCssSource,
    syntheticConfigFor(realTailwindConfig, REPLACEMENT_CLASSES) as never,
    'verify-token-contract: Group J3R replacement-class synthetic compile'
  )
  const replacementCascadeCss = replacementSyntheticCss + '\n' + ARTIST_PALETTE_CSS
  const resolveReplacement = (className: string, wrapperHtml: (inner: string) => string) =>
    resolveClassUnderArtistWrapper(replacementSyntheticCss, replacementCascadeCss, className, wrapperHtml)

  /** The exact tuples each replacement must resolve to under the REAL
   * nested arrangement. `app/(artist)/layout.tsx:139` carries
   * `.fnart-legacy`; the seven marked roots carry `.fnart-canon` inside it,
   * so nesting -- not a flat cascade -- is the shape actually shipped. */
  const REPLACEMENT_EXPECTED_NESTED: Record<string, string> = {
    'text-theme-doing': 'rgb(255, 154, 60)',
    'text-theme-people': 'rgb(60, 200, 255)',
    'border-theme-people/20': 'rgba(60, 200, 255, 0.2)',
    'bg-theme-people/5': 'rgba(60, 200, 255, 0.05)',
  }

  await check('certificate conjunct 6 (real nesting): the four distinct replacement utilities resolve NON-EMPTY under both the legacy-alone and the real nested .fnart-legacy > .fnart-canon arrangements BEFORE any equality claim, then resolve nested to their exact canonical tuples, opacity included', () => {
    assert.strictEqual(REPLACEMENT_CLASSES.length, 4, `expected 4 distinct replacement utilities across the 6 former sites, found ${REPLACEMENT_CLASSES.length}: ${REPLACEMENT_CLASSES.join(', ')}`)
    assert.deepStrictEqual(REPLACEMENT_CLASSES, Object.keys(REPLACEMENT_EXPECTED_NESTED).sort(), 'the manifest-derived replacement set must be exactly the named expected set — a drift here means the manifest moved without this check moving')
    // Non-vacuity FIRST, exactly as retired Group J3's own first check did:
    // an equality over a null is a pass that proves nothing.
    for (const className of REPLACEMENT_CLASSES) {
      for (const [arrangement, wrapperHtml] of [['legacy-alone', underLegacyAlone], ['nested-canon', underNestedCanon]] as const) {
        const resolved = resolveReplacement(className, wrapperHtml)
        assert.ok(resolved && resolved.length > 0, `${className} resolved to an empty or null value under ${arrangement}`)
      }
    }
    const mismatches: string[] = []
    for (const className of REPLACEMENT_CLASSES) {
      const nested = resolveReplacement(className, underNestedCanon)
      if (nested !== REPLACEMENT_EXPECTED_NESTED[className]) {
        mismatches.push(`${className} nested: expected ${REPLACEMENT_EXPECTED_NESTED[className]}, got ${nested}`)
      }
      // Post-retirement these canonical roles deliberately do NOT fork
      // between the two policies: neither policy declares --doing-rgb or
      // --people-rgb, so both arrangements fall through to :root's literal
      // triplets. Asserting it is what proves the retired bridging channels
      // are not quietly re-forking the two arms.
      const legacyAlone = resolveReplacement(className, underLegacyAlone)
      if (legacyAlone !== REPLACEMENT_EXPECTED_NESTED[className]) {
        mismatches.push(`${className} legacy-alone: expected ${REPLACEMENT_EXPECTED_NESTED[className]} (no policy declares the accent channels post-retirement), got ${legacyAlone}`)
      }
    }
    assert.deepStrictEqual(mismatches, [], `replacement utilities must resolve their exact canonical tuples under the real nesting: ${mismatches.join('; ')}`)
  })

  await check('certificate conjunct 7 (production compilation): the REAL compiled production stylesheet exceeds its 50,000-byte floor and carries every canonical replacement selector by name (must-succeed partner), and carries NO compatibility selector in class or channel form (the absence claim)', () => {
    // MUST-SUCCEED FIRST. "No compatibility selectors" is satisfied by a
    // stylesheet that failed to compile; the byte floor and the named
    // presence of the canonical selectors are what make the absence claim
    // mean something. Group C asserts the same floor at its own check
    // (scripts/verify-token-contract.ts, Group C) -- asserted again here so
    // this conjunct does not depend on another group having run.
    assert.ok(realCss.length > 50_000, `compiled output is suspiciously small (${realCss.length} bytes) — the absence claim below would be vacuous over it`)
    const missingCanonical = missingSelectorsFn(realCss, REPLACEMENT_CLASSES)
    assert.deepStrictEqual(missingCanonical, [], `the compiled stylesheet must carry every canonical replacement selector by name; missing: ${missingCanonical.join(', ')}`)
    // THEN the absence claim, over four retired names (both Tailwind class
    // forms AND both policy channel forms), not two.
    const retiredInCompiledOutput = RETIRED_COMPAT_NAMES_FOR_VERIFIER.filter(name => realCss.includes(name))
    assert.deepStrictEqual(retiredInCompiledOutput, [], `the compiled stylesheet must carry no compatibility selector or channel; found: ${retiredInCompiledOutput.join(', ')}`)
    // And the policy CSS itself, which the compiled stylesheet does not
    // contain (it is injected by the artist layout, not by Tailwind).
    const retiredInPolicyCss = RETIRED_COMPAT_NAMES_FOR_VERIFIER.filter(name => ARTIST_PALETTE_CSS.includes(name))
    assert.deepStrictEqual(retiredInPolicyCss, [], `neither artist policy may declare a retired compatibility channel; found: ${retiredInPolicyCss.join(', ')}`)
  })

  await check('certificate conjunct 8 (direct utility compilation): every distinct replacement utility has an EXTRACTABLE compiled colour expression — a null result is reported by name rather than silently skipped, which is what keeps conjunct 6 from passing over a class Tailwind purged', () => {
    const uncompiled: string[] = []
    for (const className of REPLACEMENT_CLASSES) {
      const expression = extractColourExpression(replacementSyntheticCss, className)
      if (expression === null) uncompiled.push(className)
    }
    assert.deepStrictEqual(uncompiled, [], `every replacement utility must have a real compiled rule; these produced a null expression (never compiled): ${uncompiled.join(', ')}`)
    // Must-fail partner, run: the extractor must be able to RETURN null, so
    // the deepStrictEqual above is a discriminating check and not one that
    // can only ever pass.
    const neverCompiled = extractColourExpression(replacementSyntheticCss, 'text-theme-this-utility-does-not-exist')
    assert.strictEqual(neverCompiled, null, 'extractColourExpression must return null for a class with no compiled rule — otherwise this conjunct cannot discriminate')
  })

  console.log('\n── Group J4: the four shared components (42.2-03, Wave 2) — every converted structural role, tied to the real source, under both policies plus the one root-only arm ──')
  // HISTORICAL: Group J3 proved D-14's bridging-class mechanism generically
  // (proofs 1-10) until 42.3-04b retired it; Group J3R above now proves the
  // canonical REPLACEMENTS instead. This group ties the policy mechanism to
  // the REAL source of the four shared components 42.2-03 converted —
  // extracting each component's literal className attribute from its real
  // file (never a hand-typed approximation) and resolving the structural
  // theme-* roles each one now
  // carries, under .fnart-legacy alone, nested .fnart-legacy > .fnart-canon,
  // and — for LearnWhy's one policy-less caller (<policy_coverage> Arm 3) —
  // with no wrapper at all.

  const SHARED_COMPONENT_PATHS = {
    learnWhy: 'components/ui/LearnWhy.tsx',
    collaboratorPicker: 'components/collaborators/CollaboratorPicker.tsx',
    collaboratorForm: 'components/collaborators/CollaboratorForm.tsx',
    collaboratorIdentityLabel: 'components/collaborators/CollaboratorIdentityLabel.tsx',
  } as const

  function readComponentSource(key: keyof typeof SHARED_COMPONENT_PATHS): string {
    return readFileSync(path.join(process.cwd(), SHARED_COMPONENT_PATHS[key]), 'utf8')
  }

  /** Same discipline as the Jest suite's `classNameAttrContaining`: finds the
   * `className="..."` STRING attribute value that contains `mustAlsoContain`,
   * so a proof reads the REAL attribute off the REAL file rather than a
   * retyped guess. Returns null if no such attribute exists — never
   * silently coerced into a pass. */
  function classNameAttrContainingLocal(source: string, mustAlsoContain: string): string | null {
    const re = /className="([^"]*)"/g
    let m: RegExpExecArray | null
    while ((m = re.exec(source)) !== null) {
      if (m[1].includes(mustAlsoContain)) return m[1]
    }
    return null
  }

  // J4_ROLES: one entry per converted structural role this group proves.
  // `realClass` is the LITERAL class the real source file carries (proved
  // present, verbatim, below) -- `probeClass` is the `bg-*` form of the SAME
  // Tailwind colour key, used ONLY to pick the computed-value property this
  // repository's own guard has proven resolves `var()` substitution
  // correctly (`background-color`, via every other group in this script --
  // Group J/J2/J3R never resolve through `color`/`outlineColor`/
  // `borderTopColor`, because this repo's own jsdom-floor research only
  // establishes substitution-correctness for `background-color`). Since
  // `bg-*` and the real prefix share the identical `var()` expression for
  // the same colour key, the computed VALUE is identical by construction --
  // only the CSS property differs, and that is exactly the proven-safe one.
  const J4_ROLES = [
    { key: 'learnWhyColor', component: 'learnWhy', realClass: 'text-theme-ink-2/80', probeClass: 'bg-theme-ink-2/80', legacy: 'rgba(212, 212, 216, 0.8)', canon: 'rgba(138, 130, 115, 0.8)' },
    { key: 'learnWhyOutline', component: 'learnWhy', realClass: 'outline-theme-ink-2/50', probeClass: 'bg-theme-ink-2/50', legacy: 'rgba(212, 212, 216, 0.5)', canon: 'rgba(138, 130, 115, 0.5)' },
    { key: 'pickerPanelBorder', component: 'collaboratorPicker', realClass: 'border-theme-border-2', probeClass: 'bg-theme-border-2', legacy: 'rgba(255, 255, 255, 0.16)', canon: 'rgba(236, 230, 218, 0.16)' },
    { key: 'pickerPanelSurface', component: 'collaboratorPicker', realClass: 'bg-theme-panel', probeClass: 'bg-theme-panel', legacy: 'rgb(18, 18, 20)', canon: 'rgb(26, 24, 21)' },
    { key: 'pickerEyebrow', component: 'collaboratorPicker', realClass: 'text-theme-ink-3', probeClass: 'bg-theme-ink-3', legacy: 'rgb(139, 139, 151)', canon: 'rgb(137, 129, 114)' },
    { key: 'pickerDivider', component: 'collaboratorPicker', realClass: 'border-theme-border', probeClass: 'bg-theme-border', legacy: 'rgba(255, 255, 255, 0.08)', canon: 'rgba(236, 230, 218, 0.11)' },
    { key: 'formLegalBorder', component: 'collaboratorForm', realClass: 'border-theme-ink/20', probeClass: 'bg-theme-ink/20', legacy: 'rgba(255, 255, 255, 0.2)', canon: 'rgba(236, 230, 218, 0.2)' },
    { key: 'formLegalFill', component: 'collaboratorForm', realClass: 'bg-theme-ink/5', probeClass: 'bg-theme-ink/5', legacy: 'rgba(255, 255, 255, 0.05)', canon: 'rgba(236, 230, 218, 0.05)' },
  ] as const

  const J4_PROBE_CLASSES = J4_ROLES.map(r => r.probeClass)
  const j4SyntheticCss = await compileStylesheet(
    globalsCssSource,
    syntheticConfigFor(realTailwindConfig, J4_PROBE_CLASSES) as never,
    'verify-token-contract: Group J4 shared-component synthetic compile'
  )
  const j4CascadeCss = j4SyntheticCss + '\n' + ARTIST_PALETTE_CSS

  function resolveJ4(probeClass: string, wrapperHtml: (inner: string) => string, cascadeCss = j4CascadeCss): string {
    const probeId = 'j4-probe'
    const markup = wrapperHtml(`<div id="${probeId}" class="${probeClass}"></div>`)
    const window = createStyleDocument(cascadeCss, markup)
    return normalizeColor(computedProperty(window, `#${probeId}`, 'backgroundColor'))
  }

  await check('non-vacuity: every J4 role\'s REAL class (not the bg-probe substitute) is found, verbatim, inside a real className attribute of the component the inventory names it under', () => {
    for (const role of J4_ROLES) {
      const source = readComponentSource(role.component)
      const attr = classNameAttrContainingLocal(source, role.realClass)
      assert.ok(attr, `${SHARED_COMPONENT_PATHS[role.component]}: expected a className attribute containing ${role.realClass}, found none`)
    }
  })

  await check('non-vacuity: every J4 probe resolves to a parseable colour under legacy-alone, nested-canon, and (where applicable) root-only, before any equality claim is made', () => {
    for (const role of J4_ROLES) {
      for (const wrapperHtml of [underLegacyAlone, underNestedCanon]) {
        const resolved = resolveJ4(role.probeClass, wrapperHtml)
        assert.ok(resolved && resolved.length > 0, `${role.key}: resolved to an empty value`)
      }
    }
    for (const role of J4_ROLES.filter(r => r.component === 'learnWhy')) {
      const resolved = resolveJ4(role.probeClass, inner => inner, j4SyntheticCss)
      assert.ok(resolved && resolved.length > 0, `${role.key} (root-only): resolved to an empty value`)
    }
  })

  await check('legacy equality: every J4 role, resolved under .fnart-legacy alone, equals its pre-port baseline tuple — the exact value its cited legacy key carried before this plan converted it', () => {
    const mismatches: string[] = []
    for (const role of J4_ROLES) {
      const resolved = resolveJ4(role.probeClass, underLegacyAlone)
      if (resolved !== role.legacy) mismatches.push(`${role.key} (${SHARED_COMPONENT_PATHS[role.component]}): expected ${role.legacy}, got ${resolved}`)
    }
    assert.deepStrictEqual(mismatches, [], `every J4 role must preserve its legacy baseline under .fnart-legacy alone: ${mismatches.join('; ')}`)
  })

  await check('canonical equality: every J4 role, resolved nested .fnart-legacy > .fnart-canon (the real DOM shape), equals its canonical warm value', () => {
    const mismatches: string[] = []
    for (const role of J4_ROLES) {
      const resolved = resolveJ4(role.probeClass, underNestedCanon)
      if (resolved !== role.canon) mismatches.push(`${role.key} (${SHARED_COMPONENT_PATHS[role.component]}): expected ${role.canon}, got ${resolved}`)
    }
    assert.deepStrictEqual(mismatches, [], `every J4 role must resolve its canonical value under the nested room policy: ${mismatches.join('; ')}`)
  })

  await check('paired inequality: every J4 role\'s legacy and canonical tuples genuinely differ, paired with the comparator\'s own must-fail partner (D-9: two wrong colours still differ)', () => {
    for (const role of J4_ROLES) {
      assert.notStrictEqual(role.legacy, role.canon, `${role.key} was expected to differ between legacy and canon`)
    }
    assert.throws(() => assert.notStrictEqual('rgb(1, 2, 3)', 'rgb(1, 2, 3)'), assert.AssertionError, 'notStrictEqual must be able to fail when the two values are identical')
  })

  await check('must-fail partner (named by component and role): stripping .fnart-legacy\'s ink-2 declaration moves LearnWhy\'s resolved label colour away from its pre-port baseline', () => {
    const legacyBlock = extractRuleBodyLocal(ARTIST_PALETTE_CSS, /\.fnart-legacy/)
    const stripped = legacyBlock.replace('--ink-2-rgb:212 212 216;', '').replace('--ink-2:rgb(var(--ink-2-rgb) / 1);', '')
    assert.notStrictEqual(stripped, legacyBlock, 'sanity: the strip must actually remove ink-2\'s declarations')
    const strippedCss = j4SyntheticCss + '\n' + ARTIST_PALETTE_CSS.replace(legacyBlock, stripped)
    const role = J4_ROLES.find(r => r.key === 'learnWhyColor')!
    const resolved = resolveJ4(role.probeClass, underLegacyAlone, strippedCss)
    assert.notStrictEqual(resolved, role.legacy, `LearnWhy's ${role.realClass} must move once .fnart-legacy's ink-2 declaration is removed, but still reads ${resolved}`)
    assert.throws(
      () => assert.strictEqual(resolved, role.legacy),
      assert.AssertionError,
      `the legacy-equality assertion for LearnWhy/${role.realClass} must fail once the declaration is removed, naming LearnWhy and the ink-2 role — got ${resolved}`
    )
  })

  await check('the root-only arm (<policy_coverage> Arm 3): LearnWhy\'s two converted roles, resolved with NO policy wrapper at all, equal the canonical values parsed from app/globals.css\'s second :root rule — the one surface this plan\'s conversion genuinely moves a colour, standing for app/profile-preview/page.tsx', () => {
    const ROOT_ONLY_EXPECTED: Record<string, string> = {
      learnWhyColor: 'rgba(138, 130, 115, 0.8)',
      learnWhyOutline: 'rgba(138, 130, 115, 0.5)',
    }
    for (const role of J4_ROLES.filter(r => r.component === 'learnWhy')) {
      const resolved = resolveJ4(role.probeClass, inner => inner, j4SyntheticCss)
      assert.strictEqual(resolved, ROOT_ONLY_EXPECTED[role.key], `root-only/${role.key}: expected ${ROOT_ONLY_EXPECTED[role.key]}, got ${resolved}`)
      // Paired inequality: the root-only value differs from the legacy value
      // this same role carried before conversion — both numbers in the record.
      assert.notStrictEqual(ROOT_ONLY_EXPECTED[role.key], role.legacy, `root-only/${role.key} must differ from the pre-port legacy value — this IS the accepted colour change`)
    }
    console.log(`         LearnWhy root-only: ${J4_ROLES[0].realClass} was ${J4_ROLES[0].legacy}, now ${ROOT_ONLY_EXPECTED.learnWhyColor} (app/profile-preview/page.tsx, dev-gated, mock data)`)
  })

  console.log('\n── Group J5: 42.2-04 Task 2, mutation proof 5 Half B — the computed half of "removing the marker changes the colour" ──')
  // Half A (structural, __tests__/surface-closure-gate.test.ts) proves the
  // STRING is gone: removing the canonical policy class from the entry
  // module's marked element fails the gate with the missing-scope-marker
  // reason. That proves a marker is absent; it cannot prove the marker
  // CONTROLLED anything, because with no boundary there is no intersection
  // to resolve. D-6's own reason for existing is a COLOUR claim --
  // "without an outer policy, removing the room marker still yields the
  // same warm colours inherited from :root, so the mutation would prove
  // only that a marker string exists, not that the marker controls the
  // palette" -- so the other half of this proof has to resolve a real
  // colour, which means it belongs here, not in Jest.
  //
  // What the REAL tree becomes when the marker is deleted is NOT "no
  // wrapper at all" -- the outer `.fnart-legacy` shell (applied once, at
  // app/(artist)/layout.tsx:138) is untouched by a change to the INNER
  // marker. So the correct mutation is: render the room's own converted
  // classes inside `.fnart-legacy` ALONE (no nested `.fnart-canon`), and
  // assert they resolve to the LEGACY policy's values -- paired, in the
  // SAME check, with the unmutated nested arrangement resolving warm.

  const j5SyntheticCss = await compileStylesheet(
    globalsCssSource,
    syntheticConfigFor(realTailwindConfig, ['bg-theme-panel', 'bg-theme-ink', 'bg-theme-ink-2']) as never,
    'verify-token-contract: Group J5 marker-removal synthetic compile'
  )
  const j5CascadeCss = j5SyntheticCss + '\n' + ARTIST_PALETTE_CSS

  function resolveJ5(probeClass: string, nested: boolean): string {
    const probeId = 'j5-probe'
    const inner = `<div id="${probeId}" class="${probeClass}"></div>`
    const markup = nested ? `<div class="fnart-legacy"><div class="fnart-canon">${inner}</div></div>` : `<div class="fnart-legacy">${inner}</div>`
    const window = createStyleDocument(j5CascadeCss, markup)
    return normalizeColor(computedProperty(window, `#${probeId}`, 'backgroundColor'))
  }

  const J5_ROLES: { probeClass: string; legacy: string; canon: string }[] = [
    { probeClass: 'bg-theme-panel', legacy: 'rgb(18, 18, 20)', canon: 'rgb(26, 24, 21)' },
    { probeClass: 'bg-theme-ink', legacy: 'rgb(255, 255, 255)', canon: 'rgb(236, 230, 218)' },
    { probeClass: 'bg-theme-ink-2', legacy: 'rgb(212, 212, 216)', canon: 'rgb(138, 130, 115)' },
  ]

  await check('non-vacuity: every Group J5 probe resolves to a parseable colour under BOTH the legacy-alone and nested-canon arrangements before any equality claim is made', () => {
    for (const role of J5_ROLES) {
      assert.notStrictEqual(resolveJ5(role.probeClass, false), 'UNRESOLVED', `${role.probeClass} (legacy-alone) resolved to UNRESOLVED`)
      assert.notStrictEqual(resolveJ5(role.probeClass, true), 'UNRESOLVED', `${role.probeClass} (nested-canon) resolved to UNRESOLVED`)
    }
  })

  await check(
    'mutation proof 5, Half B (the computed half): rendering the room\'s own converted classes inside .fnart-legacy ALONE -- the real tree\'s shape once the inner .fnart-canon marker is deleted -- resolves EVERY role to the LEGACY policy\'s value, paired with the SAME roles under the real nested arrangement resolving the canonical warm value. Two numbers per role, bracketing the one the mutation produces.',
    () => {
      for (const role of J5_ROLES) {
        const legacyAlone = resolveJ5(role.probeClass, false)
        const nestedCanon = resolveJ5(role.probeClass, true)
        assert.strictEqual(legacyAlone, role.legacy, `${role.probeClass} under .fnart-legacy alone (marker deleted): expected ${role.legacy}, got ${legacyAlone}`)
        assert.strictEqual(nestedCanon, role.canon, `${role.probeClass} nested .fnart-legacy > .fnart-canon (marker present): expected ${role.canon}, got ${nestedCanon}`)
        assert.notStrictEqual(legacyAlone, nestedCanon, `${role.probeClass}: the marker-deleted value must differ from the marker-present value -- otherwise the marker controls nothing`)
        console.log(`         ${role.probeClass}: marker deleted -> ${legacyAlone} | marker present -> ${nestedCanon}`)
      }
    }
  )

  await check('must-fail partner: a wrong expectation about the marker-deleted arrangement (claiming it resolves the CANONICAL value) itself fails -- proving the comparator discriminates rather than passing either number', () => {
    assert.throws(
      () => assert.strictEqual(resolveJ5('bg-theme-panel', false), 'rgb(26, 24, 21)'),
      assert.AssertionError,
      'a wrong expectation that the marker-deleted arrangement resolves canonical must itself fail'
    )
  })

  console.log('\n── Group J5C: 42.3-05 Task 2, mutation proof 5 Half B for the RIGHTS-AND-IDENTITY CLUSTER — the computed half, against THIS surface rather than the Writer\'s Room ──')
  // §4 of the surface handoff template requires all seven proofs RUN
  // against the surface being closed. Group J5 above ran Half B against the
  // Writer's Room; a proof run against a different graph proves something
  // about that graph, so this cluster's own converted roles are resolved
  // here. The HELPERS are reused verbatim (`resolveClassUnderArtistWrapper`,
  // `underLegacyAlone`, `underNestedCanon`, defined in Group J3R above) --
  // no second cascade implementation is written.
  //
  // WHAT THE REAL TREE BECOMES when an inner `.fnart-canon` marker is
  // deleted is NOT "no wrapper at all": `app/(artist)/layout.tsx:139`
  // carries `.fnart-legacy` over every artist route, so the real DOM
  // becomes the OUTER policy alone. That is the arrangement asserted here,
  // paired in the same check with the real nested arrangement.

  /** This surface's converted theme utilities, read out of the REAL source
   * of the committed union rather than retyped. The union itself is
   * asserted against a live gate walk by
   * `__tests__/rights-identity-cluster-closure.test.ts`, so this list
   * cannot quietly drift from the surface it claims to describe. */
  const clusterUnionFiles = (
    JSON.parse(readFileSync(path.join(process.cwd(), '.planning/baselines/rights-identity-cluster-reachable-set.json'), 'utf8')) as {
      union: { reachableFromBoundary: string[] }
    }
  ).union.reachableFromBoundary

  /** The variant chain and the opacity modifier come from the ONE canonical
   * pair `lib/tailwind-guard/d9-census.ts` exports and
   * `lib/tailwind-guard/surface-closure.ts` already reuses — never a second
   * hand-typed variant list. A hand-typed list is exactly how this census
   * first missed `placeholder:text-theme-ink-3/60`
   * (`components/collaborators/QuickInviteModal.tsx:36`): `placeholder:`
   * was not in the list, and the `(?<![\w:-])` lookbehind then refused the
   * match outright rather than falling back to the bare form, so the class
   * vanished from the census silently. */
  const { VARIANT_CHAIN: CLUSTER_VARIANT_CHAIN, MODIFIER_GROUP: CLUSTER_MODIFIER_GROUP } = await import('../lib/tailwind-guard/d9-census')
  const CLUSTER_UTILITY_PREFIX_GROUP = '(?:bg|text|border|outline|accent|decoration|ring|divide|from|to|via|shadow|fill|stroke)'
  const CLUSTER_UTILITY_PATTERN = new RegExp(
    `(?<![\\w:-])${CLUSTER_VARIANT_CHAIN}${CLUSTER_UTILITY_PREFIX_GROUP}-theme-[\\w-]+${CLUSTER_MODIFIER_GROUP}(?![\\w])`,
    'g'
  )

  /** TWO POPULATIONS, TWO QUESTIONS, both named — the same discipline §2 of
   * the handoff template imposes on counts.
   *
   * `clusterRenderedClasses` is every utility AS WRITTEN, variant chain
   * included (`focus:border-theme-doing`). That is the unit the COMPILED
   * STYLESHEET must carry, because Tailwind emits `.focus\:border-theme-
   * doing:focus` and never the bare form unless the bare form is written
   * somewhere too.
   *
   * `clusterUtilities` is the same census with the variant chain stripped.
   * That is the unit the CASCADE resolution needs, because Half B asks what
   * colour a role resolves to under each policy, which is a question about
   * the role and not about the state that triggers it.
   *
   * Measured consequence, recorded rather than smoothed over:
   * `border-theme-doing` exists ONLY as `focus:border-theme-doing`
   * (`components/collaborators/QuickInviteModal.tsx:36`), so it is present
   * in the variant-bearing population and ABSENT from the compiled
   * stylesheet in bare form. Asserting the bare form against the compiled
   * output failed on exactly that, which is the detector working. */
  const clusterRenderedClasses = [
    ...new Set(
      clusterUnionFiles.flatMap(relFile => {
        const source = blankCommentsPreservingPositions(readFileSync(path.join(process.cwd(), relFile), 'utf8'), languageForPath(relFile))
        return [...source.matchAll(CLUSTER_UTILITY_PATTERN)].map(m => m[0])
      })
    ),
  ].sort()

  const clusterUtilities = [...new Set(clusterRenderedClasses.map(c => c.replace(/^(?:\w+:)*/, '')))].sort()

  /** The role names BOTH artist policies actually declare, derived from the
   * policy string itself -- never a hand-typed list of eight. A utility
   * whose role is declared FORKS between the two policies; one whose role
   * is not declared falls through to `:root` identically under both, which
   * is a finding about the accent and status roles, not an omission. */
  const DECLARED_POLICY_ROLES = new Set(
    [...ARTIST_PALETTE_CSS.matchAll(/--([a-z0-9-]+)-rgb:/g)].map(m => m[1])
  )
  const roleOf = (utility: string) => utility.replace(/^[a-z-]+-theme-/, '').replace(/\/\d+$/, '')
  const forkingUtilities = clusterUtilities.filter(u => DECLARED_POLICY_ROLES.has(roleOf(u)))
  const nonForkingUtilities = clusterUtilities.filter(u => !DECLARED_POLICY_ROLES.has(roleOf(u)))

  const j5cSyntheticCss = await compileStylesheet(
    globalsCssSource,
    syntheticConfigFor(realTailwindConfig, clusterUtilities) as never,
    'verify-token-contract: Group J5C cluster marker-removal synthetic compile'
  )
  const j5cCascadeCss = j5cSyntheticCss + '\n' + ARTIST_PALETTE_CSS
  const resolveJ5C = (className: string, wrapperHtml: (inner: string) => string) =>
    resolveClassUnderArtistWrapper(j5cSyntheticCss, j5cCascadeCss, className, wrapperHtml)

  await check(
    'Group J5C partition: every converted theme utility this surface carries is accounted for by NAME in exactly one of the two arms — forking (its role is declared by both policies) or non-forking (no policy declares its role) — so nothing is silently omitted from Half B',
    () => {
      assert.ok(clusterUtilities.length > 0, 'zero theme utilities found across the committed union — an empty population, never a clean answer')
      assert.deepStrictEqual(
        [...forkingUtilities, ...nonForkingUtilities].sort(),
        clusterUtilities,
        'the two arms must partition the derived utility set exactly'
      )
      assert.ok(forkingUtilities.length > 0, 'zero forking utilities — Half B would be vacuous over this surface')
      assert.ok(nonForkingUtilities.length > 0, 'zero non-forking utilities — the accent/status finding would be vacuous')
      console.log(`         ${clusterUtilities.length} converted utilities: ${forkingUtilities.length} forking, ${nonForkingUtilities.length} non-forking`)
      console.log(`         forking: ${forkingUtilities.join(', ')}`)
      console.log(`         non-forking: ${nonForkingUtilities.join(', ')}`)
    }
  )

  await check(
    '42.3-05 Task 3 (production compilation for THIS surface): the REAL compiled production stylesheet exceeds its 50,000-byte floor and carries every one of this cluster\'s canonical selectors by NAME (must-succeed first), and only then carries NO compatibility selector in class or channel form',
    () => {
      // MUST-SUCCEED FIRST, for the same reason conjunct 7 states it: "no
      // compatibility selectors" is satisfied by a stylesheet that failed
      // to compile. The byte floor and the named presence of this
      // surface's own selectors are what make the absence claim mean
      // anything.
      assert.ok(realCss.length > 50_000, `compiled output is suspiciously small (${realCss.length} bytes) — the absence claim below would be vacuous over it`)
      assert.ok(clusterRenderedClasses.length > 0, 'zero rendered classes derived from the committed union — an empty population, never a clean answer')
      const missingClusterSelectors = missingSelectorsFn(realCss, clusterRenderedClasses)
      assert.deepStrictEqual(
        missingClusterSelectors,
        [],
        `the compiled stylesheet must carry every canonical selector this surface renders AS WRITTEN (variant chain included); missing: ${missingClusterSelectors.join(', ')}`
      )
      const retiredInCompiled = RETIRED_COMPAT_NAMES_FOR_VERIFIER.filter(name => realCss.includes(name))
      assert.deepStrictEqual(retiredInCompiled, [], `the compiled stylesheet must carry no compatibility selector or channel; found: ${retiredInCompiled.join(', ')}`)
      console.log(`         compiled stylesheet ${realCss.length} bytes; all ${clusterRenderedClasses.length} rendered cluster selectors present (${clusterUtilities.length} distinct roles once variant chains are stripped); 0 of ${RETIRED_COMPAT_NAMES_FOR_VERIFIER.length} retired names present`)
    }
  )

  await check(
    'must-fail partner, RUN: the missing-selector detector reports a canonical-looking selector this surface does NOT render — so the presence claim above discriminates rather than only ever passing',
    () => {
      const absent = missingSelectorsFn(realCss, ['bg-theme-this-role-does-not-exist'])
      assert.deepStrictEqual(absent, ['bg-theme-this-role-does-not-exist'], 'the detector must report a selector the stylesheet does not carry')
    }
  )

  await check(
    'non-vacuity: every one of this surface\'s converted utilities resolves to a parseable colour under BOTH the legacy-alone and the nested-canon arrangements, asserted BEFORE any equality claim — an equality over a null is a pass that proves nothing',
    () => {
      const unresolved: string[] = []
      for (const className of clusterUtilities) {
        for (const [arrangement, wrapperHtml] of [['legacy-alone', underLegacyAlone], ['nested-canon', underNestedCanon]] as const) {
          const resolved = resolveJ5C(className, wrapperHtml)
          if (!resolved || resolved.length === 0 || resolved === 'UNRESOLVED') unresolved.push(`${className} (${arrangement})`)
        }
      }
      assert.deepStrictEqual(unresolved, [], `every converted utility must resolve under both arrangements; these did not: ${unresolved.join(', ')}`)
    }
  )

  await check(
    'mutation proof 5, Half B (computed), run against THIS surface: every FORKING converted role resolves to the OUTER policy\'s value under .fnart-legacy ALONE — the real tree\'s shape once the inner marker is deleted — paired in the same check with the SAME roles under the real nested arrangement resolving the canonical value, and the two differing. Half A proves a string is absent; only this proves the marker controls the palette.',
    () => {
      const sameUnderBoth: string[] = []
      for (const className of forkingUtilities) {
        const legacyAlone = resolveJ5C(className, underLegacyAlone)
        const nestedCanon = resolveJ5C(className, underNestedCanon)
        if (legacyAlone === nestedCanon) sameUnderBoth.push(`${className} resolved ${legacyAlone} under BOTH arrangements`)
        console.log(`         ${className}: marker deleted -> ${legacyAlone} | marker present -> ${nestedCanon}`)
      }
      assert.deepStrictEqual(
        sameUnderBoth,
        [],
        `a forking role that resolves identically with and without the inner marker is a role the marker does not control: ${sameUnderBoth.join('; ')}`
      )
    }
  )

  await check(
    'the non-forking arm, stated as a measured FINDING rather than left unasked: this surface\'s accent and status utilities resolve IDENTICALLY under both arrangements, because neither artist policy declares their channels — so the marker\'s observable consequence on them is reachability, not colour',
    () => {
      const unexpectedFork: string[] = []
      for (const className of nonForkingUtilities) {
        const legacyAlone = resolveJ5C(className, underLegacyAlone)
        const nestedCanon = resolveJ5C(className, underNestedCanon)
        if (legacyAlone !== nestedCanon) unexpectedFork.push(`${className}: legacy-alone ${legacyAlone} vs nested ${nestedCanon}`)
        console.log(`         ${className}: ${legacyAlone} under both arrangements`)
      }
      assert.deepStrictEqual(
        unexpectedFork,
        [],
        `a role no policy declares must not fork; a fork here means a policy quietly grew a channel: ${unexpectedFork.join('; ')}`
      )
    }
  )

  await check(
    'must-fail partner, RUN: claiming a forking role resolves its CANONICAL value under the marker-deleted arrangement itself fails — proving the comparator discriminates rather than passing either number',
    () => {
      const probe = forkingUtilities[0]
      const nested = resolveJ5C(probe, underNestedCanon)
      assert.throws(
        () => assert.strictEqual(resolveJ5C(probe, underLegacyAlone), nested),
        assert.AssertionError,
        `a wrong expectation that ${probe} resolves its canonical value with the marker deleted must itself fail`
      )
    }
  )

  console.log('\n── Group J6: D-7\'s 4.5:1 floor on ink-3, enforced rather than merely re-derived (42.2 gap closure) ──')
  // D-7 ruled ink-3 (137 129 114) sits "one channel step" above the 4.5:1
  // floor, with only 0.09 of headroom above its own stated minimum, and
  // the no-darker-step claim is arithmetic, re-derivable from the real
  // committed triplets. `42.2-VERIFICATION.md`'s caveat: the four files
  // that compute contrast in this repo (lib/tailwind-guard/contrast.ts,
  // __tests__/status-contrast.test.ts, __tests__/status-contrast-source.
  // test.ts, scripts/generate-status-contrast-baseline.ts) reference none
  // of panel-2/ink-3/border-2 — so nothing in CI would catch a future
  // re-space of ink-2/panel breaking ink-3's floor. This group is that
  // arm: pure arithmetic (no DOM), against app/globals.css's own
  // committed triplets, never a retyped literal.
  const { relativeLuminanceWCAG: ink3RelLum, contrastRatio: ink3ContrastRatio } = await import('../lib/tailwind-guard/contrast')

  function extractRootRgbTriplet(css: string, varName: string): [number, number, number] {
    const re = new RegExp(`--${varName}-rgb:\\s*(\\d+)\\s+(\\d+)\\s+(\\d+)`)
    const m = css.match(re)
    if (!m) throw new Error(`extractRootRgbTriplet: no match for --${varName}-rgb in app/globals.css`)
    return [Number(m[1]), Number(m[2]), Number(m[3])]
  }

  const d7Panel = extractRootRgbTriplet(globalsCssSource, 'panel')
  const d7Ground = extractRootRgbTriplet(globalsCssSource, 'ground')
  const d7Ink3 = extractRootRgbTriplet(globalsCssSource, 'ink-3')

  const contrastOf = (fg: readonly [number, number, number], bg: readonly [number, number, number]) =>
    ink3ContrastRatio(ink3RelLum(...fg), ink3RelLum(...bg))

  await check("D-7's floor: ink-3 (137,129,114) resolves >= 4.5:1 against BOTH panel and ground, re-derived from app/globals.css's own committed triplets (not a retyped literal) — the room's two surfaces ink-3 actually sits on", () => {
    const vsPanel = contrastOf(d7Ink3, d7Panel)
    const vsGround = contrastOf(d7Ink3, d7Ground)
    assert.ok(vsPanel >= 4.5, `ink-3 vs panel: expected >= 4.5:1, got ${vsPanel.toFixed(2)}:1`)
    assert.ok(vsGround >= 4.5, `ink-3 vs ground: expected >= 4.5:1, got ${vsGround.toFixed(2)}:1`)
    console.log(`         ink-3 vs panel: ${vsPanel.toFixed(2)}:1 | ink-3 vs ground: ${vsGround.toFixed(2)}:1`)
  })

  await check('must-fail partner, run: darkening ink-3 past D-7\'s own stated floor (one channel step below the ruling\'s cited (136,128,113)) breaches 4.5:1 against panel, by name -- proving this arm discriminates rather than passing any value', () => {
    const darkened: [number, number, number] = [135, 127, 112]
    const vsPanel = contrastOf(darkened, d7Panel)
    assert.ok(vsPanel < 4.5, `sanity: the darkened triplet must actually breach the floor against panel, got ${vsPanel.toFixed(2)}:1`)
    assert.throws(
      () => assert.ok(vsPanel >= 4.5, `ink-3 vs panel: expected >= 4.5:1, got ${vsPanel.toFixed(2)}:1`),
      assert.AssertionError,
      'the floor assertion must fail once ink-3 is darkened past the floor'
    )
  })

  console.log('\n── Informational: repository comments asserting jsdom\'s absence ──')

  const jsdomAbsenceCount = countJsdomAbsenceComments()
  console.log(`  ${jsdomAbsenceCount} source file(s) still assert "no jsdom in this repo" (informational — unchanged by this plan, deferred to a cleanup wave)`)

  // ─── Report ───────────────────────────────────────────────────────────
  const failed = results.filter(r => r.status === 'fail')
  console.log(`\ntoken-contract verifier: ${results.length - failed.length}/${results.length} named checks passed`)
  if (failed.length > 0) {
    console.error(`FAILED (${failed.length}): ${failed.map(f => f.name).join('; ')}`)
    process.exitCode = 1
  }
}

/** Extracts one top-level CSS rule's interior (no braces), matched by
 * selector pattern. Local to this script (mirrors
 * lib/tailwind-guard/token-scope.ts's own private helper of the same
 * shape) -- Group J's must-fail partners need to splice a mutated copy of
 * one named declaration out of ARTIST_PALETTE_CSS, and this is how they
 * locate the original block to replace. */
function extractRuleBodyLocal(css: string, selectorPattern: RegExp): string {
  const re = new RegExp(selectorPattern.source + '\\{([^}]*)\\}')
  const m = css.match(re)
  if (!m) throw new Error(`extractRuleBodyLocal: no match for ${selectorPattern.source}`)
  return m[1]
}

function countJsdomAbsenceComments(): number {
  const needles = ['no jsdom in this repo', 'jsdom is not installed in this repo', 'no jsdom test environment']
  let count = 0
  const searchRoots = ['app', 'components', 'lib', '__tests__']
  const walk = (dir: string) => {
    let entries: string[]
    try {
      entries = readdirSync(dir)
    } catch {
      return
    }
    for (const entry of entries) {
      if (entry === 'node_modules' || entry === '.next') continue
      const full = path.join(dir, entry)
      const st = statSync(full)
      if (st.isDirectory()) {
        walk(full)
      } else if (st.isFile() && /\.(ts|tsx|md)$/.test(full)) {
        const content = readFileSync(full, 'utf8').toLowerCase()
        if (needles.some(n => content.includes(n))) count += 1
      }
    }
  }
  for (const root of searchRoots) walk(path.join(process.cwd(), root))
  return count
}

main().catch(err => {
  console.error('FATAL: verify-token-contract crashed outside the named-check harness')
  console.error(err)
  process.exit(1)
})
