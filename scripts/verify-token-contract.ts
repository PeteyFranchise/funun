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

  await check('the dormant light room block survives: .d9-room.light is present in the artifact', () => {
    assert.ok(realCss.includes('.d9-room.light'), '.d9-room.light is missing from the compiled output')
  })

  await check('the dark .d9-room block does NOT survive compilation, while the same declaration is present in the source file (both halves asserted in one check)', () => {
    assert.ok(sourceCss.includes('--d9-bg: #0e0d0b;'), 'sanity: the dark .d9-room block must exist in app/globals.css for this to be a meaningful absence check')
    assert.ok(!realCss.includes('--d9-bg: #0e0d0b;'), 'the dark .d9-room block survived compilation — this plan expected it purged (42.1-CONTEXT.md: a live defect, the dark block is tree-shaken while only .light ships)')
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
  const { resolveCensusColours, tuplesEqual, extractColourExpression } = await import(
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

  console.log('\n── Informational: repository comments asserting jsdom\'s absence ──')

  const jsdomAbsenceCount = countJsdomAbsenceComments()
  console.log(`  ${jsdomAbsenceCount} source comment(s) still assert "no jsdom in this repo" (informational — unchanged by this plan, deferred to a cleanup wave)`)

  // ─── Report ───────────────────────────────────────────────────────────
  const failed = results.filter(r => r.status === 'fail')
  console.log(`\ntoken-contract verifier: ${results.length - failed.length}/${results.length} named checks passed`)
  if (failed.length > 0) {
    console.error(`FAILED (${failed.length}): ${failed.map(f => f.name).join('; ')}`)
    process.exitCode = 1
  }
}

/** Strips `//` line comments and `/* ... *\/` block comments, same shape as
 * the repository's own d9-inventory prototype (42.1-RESEARCH.md §4.2), so a
 * search for real usage is not fooled by a file's own prose describing the
 * thing it is checking for (this script's header included). Not a full
 * tokenizer — good enough for `.ts`/`.tsx`/`.css` source, which is all this
 * walks. */
function stripComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')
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
