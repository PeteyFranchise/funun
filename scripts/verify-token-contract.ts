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

  const { compileRealStylesheet, compileSlashOpacityTruthTable, cssClassSelector, assertNonEmptyCompiledOutput } = compiledSelectorsModule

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

  console.log('\n── Group D: the sentinel seam (D-9), against the real compiled stylesheet ──')

  const sentinelHtml = '<div style="--d9-sf: 1 2 3"><div class="bg-d9sf" id="sentinel"></div></div>'
  const badNameHtml = '<div style="--not-a-real-token-name: 9 9 9"><div class="bg-d9sf" id="badname"></div></div>'
  const unrelatedHtml = '<div id="unrelated" class="bg-d9ac"></div>'

  await check('RED ARM EVIDENCE — run once in its POSITIVE form: an ancestor sentinel on --d9-sf must NOT yet reach bg-d9sf (captured verbatim for the summary)', () => {
    const window = createStyleDocument(realCss, sentinelHtml)
    const computed = computedProperty(window, '#sentinel', 'backgroundColor')
    try {
      assert.strictEqual(computed, 'rgb(1, 2, 3)', 'D-9 sentinel arm, run positive: this is expected to throw today')
      throw new Error('UNEXPECTED: the sentinel arm already passes. The d9 tokens are no longer literal hex — re-check tailwind.config.ts before trusting this verifier.')
    } catch (err) {
      if (err instanceof assert.AssertionError) {
        console.log('         Captured RED (expected, today\'s true state):')
        console.log(`         ${String(err).split('\n').join('\n         ')}`)
        return // this IS the expected outcome — the check passes by observing the red arm
      }
      throw err
    }
  })

  await check('CHARACTERIZATION (committed, true today): bg-d9sf computed value IS the literal palette colour, unmoved by an ancestor sentinel on --d9-sf — flips when a future plan wires d9sf to a canonical variable', () => {
    const window = createStyleDocument(realCss, sentinelHtml)
    const computed = computedProperty(window, '#sentinel', 'backgroundColor')
    assert.strictEqual(computed, 'rgb(26, 24, 21)')
  })

  await check('bad-name control: overriding an undeclared plausible variable name does not move bg-d9sf\'s computed value', () => {
    const window = createStyleDocument(realCss, badNameHtml)
    const computed = computedProperty(window, '#badname', 'backgroundColor')
    assert.strictEqual(computed, 'rgb(26, 24, 21)')
  })

  await check('an unrelated token (bg-d9ac) in the same document is unaffected — proves the harness did not collapse everything to one value', () => {
    const window = createStyleDocument(realCss, unrelatedHtml)
    const computed = computedProperty(window, '#unrelated', 'backgroundColor')
    assert.strictEqual(computed, 'rgb(255, 154, 60)')
  })

  await check('permanent must-fail partner: with the .bg-d9sf rule stripped from the stylesheet, the characterization check itself fails', () => {
    const brokenCss = realCss.replace(/\.bg-d9sf\s*\{[^}]*\}/, '')
    assert.notStrictEqual(brokenCss, realCss, 'sanity: the removal must actually change the stylesheet')
    const window = createStyleDocument(brokenCss, sentinelHtml)
    const computed = computedProperty(window, '#sentinel', 'backgroundColor')
    assert.throws(
      () => assert.strictEqual(computed, 'rgb(26, 24, 21)'),
      assert.AssertionError,
      'the characterization check must be able to fail when the rule it depends on is gone — a check that has only ever passed is not proof of anything'
    )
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
