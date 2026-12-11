// ─── jsdom computed-style guard ─────────────────────────────────────────
// What this module proves: that this process is running an engine capable of
// substituting a CSS custom property inside `getComputedStyle`, and that the
// engine is new enough to do so. What it does NOT prove: anything about the
// real stylesheet, the sentinel seam, or the slash-opacity predicate — those
// live in `compiled-selectors.ts` and `scripts/verify-token-contract.ts`.
//
// WHY THIS MODULE EXISTS (42.1-RESEARCH.md §5.2, verified against six
// installed jsdom majors): jsdom 26 through 30 return the UNSUBSTITUTED
// string from `getComputedStyle` for any property that reads a custom
// property through `var()` — e.g. `"rgb(var(--p) / var(--tw-bg-opacity,1))"`
// literally, not a resolved colour. A test asserting equality against a
// resolved value correctly fails on those engines. But a test asserting
// `not.toContain(oldHexValue)` or `not.toBe(null)` PASSES on them vacuously,
// because the unsubstituted string also doesn't contain the old hex and also
// isn't null. That is a structurally-green check: it reports success while
// having verified nothing about the cascade. Only jsdom 31.0.x resolves
// `var()` the way a real browser does.
//
// A silent downgrade — a hand-edited lockfile, a future `jsdom@32` that
// regresses the behaviour, a transitive resolution pulling in jsdom 30 for
// some other reason — would reintroduce that exact failure mode with no
// signal. `probeVarSubstitutionCapability` below is the guard against it:
// every later sentinel assertion in this phase is only as trustworthy as
// this probe returning `substituted: true` on the engine actually in use.
// If this probe is ever removed or weakened, every proof downstream of it
// becomes a label with nothing behind it.

import { createRequire } from 'node:module'
import { JSDOM, type DOMWindow } from 'jsdom'

const require = createRequire(import.meta.url)

// ─── Runtime floor guard ─────────────────────────────────────────────────

export type RuntimeFloorResult = {
  satisfied: boolean
  range: string
  version: string
  reason?: string
}

type ParsedSegment = { op: '^' | '>='; major: number; minor: number; patch: number }

// Deliberately NOT a full semver grammar. jsdom's own `engines.node` range
// at the time of writing is `^22.22.2 || ^24.15.0 || >=26.0.0` — three
// OR-separated segments, each either a caret range or a `>=` range, each a
// plain `major.minor.patch` triple. That is the only shape this parser
// needs to understand. An input outside that shape is UNPARSEABLE, and an
// unparseable range must FAIL the guard, not pass it — see
// `refuseUnparseableRange` below and its must-fail-partner test. Pulling in
// a semver library for three segments would hide exactly the failure mode
// this guard exists to catch: a parser that silently accepts something it
// does not understand.
function parseSegment(raw: string): ParsedSegment | null {
  const trimmed = raw.trim()
  const caret = trimmed.match(/^\^(\d+)\.(\d+)\.(\d+)$/)
  if (caret) {
    return { op: '^', major: Number(caret[1]), minor: Number(caret[2]), patch: Number(caret[3]) }
  }
  const gte = trimmed.match(/^>=(\d+)\.(\d+)\.(\d+)$/)
  if (gte) {
    return { op: '>=', major: Number(gte[1]), minor: Number(gte[2]), patch: Number(gte[3]) }
  }
  return null
}

function parseVersion(raw: string): [number, number, number] | null {
  // process.version carries a leading "v" (e.g. "v24.15.0"); a synthetic
  // test input may or may not.
  const m = raw.trim().replace(/^v/, '').match(/^(\d+)\.(\d+)\.(\d+)/)
  if (!m) return null
  return [Number(m[1]), Number(m[2]), Number(m[3])]
}

function tupleGte(a: [number, number, number], b: [number, number, number]): boolean {
  if (a[0] !== b[0]) return a[0] > b[0]
  if (a[1] !== b[1]) return a[1] > b[1]
  return a[2] >= b[2]
}

function segmentSatisfied(segment: ParsedSegment, version: [number, number, number]): boolean {
  if (segment.op === '>=') {
    return tupleGte(version, [segment.major, segment.minor, segment.patch])
  }
  // Caret, major >= 1 semantics only (jsdom's major is always >= 22 here):
  // same major, and minor.patch at or above the floor.
  if (version[0] !== segment.major) return false
  return tupleGte([0, version[1], version[2]], [0, segment.minor, segment.patch])
}

/**
 * Reads the `engines.node` range from jsdom's OWN installed package.json —
 * never a retyped copy — and checks a version string against it. Defaults
 * to `process.version` so the common call site needs no argument, but
 * accepts an override so the must-fail-partner tests can hand it a version
 * below the floor without needing to actually run on that version.
 */
export function checkJsdomRuntimeFloor(versionOverride?: string): RuntimeFloorResult {
  const jsdomPkg = require('jsdom/package.json') as { engines?: { node?: string } }
  const range = jsdomPkg.engines?.node
  const version = versionOverride ?? process.version

  if (!range || typeof range !== 'string') {
    return { satisfied: false, range: String(range), version, reason: 'jsdom/package.json has no engines.node range' }
  }
  return evaluateNodeRange(range, version)
}

/**
 * The pure comparison `checkJsdomRuntimeFloor` delegates to, exported
 * separately so the must-fail-partner tests can hand it a synthetic,
 * deliberately unparseable RANGE directly — without monkey-patching module
 * resolution to fake a corrupt `jsdom/package.json` on disk. Never defaults
 * to `satisfied: true` on anything it cannot parse.
 */
export function evaluateNodeRange(range: string, version: string): RuntimeFloorResult {
  const parsedVersion = parseVersion(version)
  if (!parsedVersion) {
    return { satisfied: false, range, version, reason: `could not parse version string: ${version}` }
  }

  const segments = range.split('||').map(s => s.trim())
  const parsedSegments = segments.map(parseSegment)
  if (parsedSegments.some(s => s === null)) {
    // Fail closed: an unparseable segment means this guard does not
    // understand the range it was handed, and a guard that cannot parse
    // its input must never default to "satisfied."
    return { satisfied: false, range, version, reason: `unparseable segment in range: ${range}` }
  }

  const satisfied = (parsedSegments as ParsedSegment[]).some(s => segmentSatisfied(s, parsedVersion))
  return { satisfied, range, version }
}

// ─── Capability probe ────────────────────────────────────────────────────

export type CapabilityProbeResult = {
  substituted: boolean
  computedValue: string
  controlValue: string
}

// A fixture of this module's own, deliberately NOT the real stylesheet.
// `.x` mirrors the exact shape Tailwind's triplet theme form compiles to
// (`rgb(var(--p) / 1)`); `.lit` is a plain literal control proving the
// engine did not collapse every rule to one value.
const CAPABILITY_FIXTURE_CSS = ':root{--p:26 24 21}.x{background-color:rgb(var(--p) / 1)}.lit{background-color:#1a1815}'
const CAPABILITY_FIXTURE_HTML = '<div class="x" id="x"></div><div class="lit" id="lit"></div>'
const CAPABILITY_FIXTURE_TRIPLET = 'rgb(26, 24, 21)'

/**
 * Constructs a minimal jsdom document (not the real stylesheet — see
 * `compileRealStylesheet` in `compiled-selectors.ts` for that) and reports
 * whether `getComputedStyle` substituted the custom property. On jsdom 31
 * this returns `substituted: true`; on jsdom 26 through 30 it returns
 * `false`, because the computed value comes back as the literal
 * unsubstituted string. A hand-edit, a lockfile surgery, or a future major
 * bump that lands on an engine at or below jsdom 30 is caught here.
 */
export function probeVarSubstitutionCapability(): CapabilityProbeResult {
  const dom = new JSDOM(`<style>${CAPABILITY_FIXTURE_CSS}</style>${CAPABILITY_FIXTURE_HTML}`)
  const { window } = dom
  const computedValue = window.getComputedStyle(window.document.getElementById('x')!).backgroundColor
  const controlValue = window.getComputedStyle(window.document.getElementById('lit')!).backgroundColor
  const substituted = computedValue.length > 0 && !computedValue.includes('var(') && computedValue === CAPABILITY_FIXTURE_TRIPLET
  dom.window.close()
  return { substituted, computedValue, controlValue }
}

/**
 * The bad-format control from D-9's table: a hex value where the sentinel
 * mechanism requires a channel triplet is not a near-miss, it is silently
 * invalid — `getComputedStyle` returns a fully transparent colour. Proven
 * against this module's own fixture shape (not the real stylesheet) so the
 * capability-probe arms stay self-contained.
 */
export function probeHexSentinelIsInvalid(): { computedValue: string } {
  const html = '<div style="--p: #010203"><div class="x" id="x"></div></div>'
  const dom = new JSDOM(`<style>${CAPABILITY_FIXTURE_CSS}</style>${html}`)
  const { window } = dom
  const computedValue = window.getComputedStyle(window.document.getElementById('x')!).backgroundColor
  dom.window.close()
  return { computedValue }
}

// ─── Document factory ────────────────────────────────────────────────────

/**
 * A thin, deliberately dumb factory: a stylesheet string and a markup
 * string in, a jsdom window out. No caller gets a convenience path for
 * hand-written CSS standing in for a real compile — every caller in this
 * phase that makes a behavioural claim about the token contract gets its
 * CSS from `compileRealStylesheet()`. Callers that only need to exercise
 * the cascade engine itself (the capability probe, the floor guard's
 * neighbours) use their own small fixtures, which is a capability claim,
 * not a contract claim.
 */
export function createStyleDocument(css: string, html: string): DOMWindow {
  const dom = new JSDOM(`<style>${css}</style>${html}`)
  return dom.window
}

export function computedProperty(window: DOMWindow, selector: string, property: string): string {
  const el = window.document.querySelector(selector)
  if (!el) {
    throw new Error(`computedProperty: no element matched selector ${JSON.stringify(selector)}`)
  }
  const style = window.getComputedStyle(el) as unknown as Record<string, string>
  return style[property]
}

// ─── Normalisation ───────────────────────────────────────────────────────

// jsdom 31 resolves `color-mix()` to the `color(srgb r g b / a)` form
// rather than `rgba()`. Comparisons in this phase are made on one shape by
// normalising here, rather than scattering defensive string parsing through
// every caller that might touch a color-mix() consumer.
const COLOR_SRGB_PATTERN = /^color\(srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([\d.]+))?\)$/

export function normalizeColor(value: string): string {
  const match = value.match(COLOR_SRGB_PATTERN)
  if (!match) return value
  const [, r, g, b, a] = match
  const r255 = Math.round(Number(r) * 255)
  const g255 = Math.round(Number(g) * 255)
  const b255 = Math.round(Number(b) * 255)
  if (a === undefined) return `rgb(${r255}, ${g255}, ${b255})`
  return `rgba(${r255}, ${g255}, ${b255}, ${a})`
}
