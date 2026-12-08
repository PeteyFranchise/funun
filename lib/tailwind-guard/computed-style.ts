// ─── The cascade-engine half of the Tailwind guard ──────────────────────
// This module proves two things about the TEST RUNTIME, and nothing about
// the production bundle:
//
// 1. RUNTIME FLOOR — is the Node process running this suite inside the
//    range jsdom's own package.json declares? Read live from
//    `node_modules/jsdom/package.json`, never retyped into this file. This
//    repository's recorded cause of false verification results is a
//    predicate that drifted from its source (a hard-coded `22.22.2` would
//    be exactly that): when jsdom raises its floor in a future release,
//    a retyped copy here keeps silently passing. The parse below is
//    deliberately strict, not a full semver grammar — an unparseable range
//    FAILS the guard rather than defaulting to satisfied.
//
// 2. CAPABILITY PROBE — does the jsdom actually resolved at `require` time
//    substitute `var(...)` custom properties inside `getComputedStyle` at
//    all? Only jsdom 31.0.x does this (42.1-RESEARCH.md §5.2); majors 26
//    through 30 return the unsubstituted string, which would make every
//    sentinel assertion in this phase (starting with
//    `__tests__/token-seam.test.ts`) pass while proving nothing. A caret
//    range on jsdom's major-31 pin cannot resolve to 30 on its own, but a
//    hand-edit, a lockfile surgery, or a deliberate major bump can — and
//    on any jsdom at or below major 30 this probe reports `substituted:
//    false`, because the computed value comes back as the literal
//    `var(...)` string. THIS PROBE IS THE GUARD. Every later sentinel
//    assertion in this phase depends on it having been checked; if it is
//    ever removed or weakened, every downstream proof in 42.1 becomes
//    green-but-meaningless rather than caught.
//
// The document factory at the bottom (3) is deliberately dumb. Every real
// caller in this phase gets its CSS from a real Tailwind compile (see
// `compileRealStylesheet` in `compiled-selectors.ts`) — this factory must
// never acquire a convenience path that lets a caller hand it hand-written
// CSS as evidence for a behavioural claim.

import fs from 'node:fs'
import { JSDOM } from 'jsdom'

// ─── (1) Runtime floor guard ─────────────────────────────────────────────

type NodeRangeClause =
  | { kind: 'caret'; major: number; minor: number; patch: number }
  | { kind: 'gte'; major: number; minor: number; patch: number }

export type FloorGuardResult = {
  satisfied: boolean
  /** false if any clause in the range, or the node version itself, could
   *  not be parsed by the strict grammar below — a parse failure is a
   *  refusal, never a silent pass. */
  parsed: boolean
  /** the raw engines.node string read from jsdom's own package.json */
  range: string
  nodeVersion: string
  reason: string
}

// jsdom's engines.node has, every release observed in 42.1-RESEARCH.md
// §5.4, used only `^x.y.z` and `>=x.y.z` clauses joined by ` || `. This is
// NOT a general semver range parser (no `~`, no `x`/`*` wildcards, no
// pre-release tags) — it is deliberately narrow, and an input outside this
// shape must fail to parse rather than be coerced into a guess.
const CLAUSE_RE = /^(\^|>=)(\d+)\.(\d+)\.(\d+)$/

function parseClause(raw: string): NodeRangeClause | null {
  const m = CLAUSE_RE.exec(raw.trim())
  if (!m) return null
  const major = Number(m[2])
  const minor = Number(m[3])
  const patch = Number(m[4])
  return m[1] === '^' ? { kind: 'caret', major, minor, patch } : { kind: 'gte', major, minor, patch }
}

function parseVersionTuple(raw: string): [number, number, number] | null {
  const m = /^v?(\d+)\.(\d+)\.(\d+)/.exec(raw.trim())
  if (!m) return null
  return [Number(m[1]), Number(m[2]), Number(m[3])]
}

function tupleGte(a: [number, number, number], b: [number, number, number]): boolean {
  if (a[0] !== b[0]) return a[0] > b[0]
  if (a[1] !== b[1]) return a[1] > b[1]
  return a[2] >= b[2]
}

function clauseSatisfiedBy(version: [number, number, number], clause: NodeRangeClause): boolean {
  const bound: [number, number, number] = [clause.major, clause.minor, clause.patch]
  if (clause.kind === 'gte') return tupleGte(version, bound)
  return version[0] === clause.major && tupleGte(version, bound)
}

/** The parsing core, separated from the jsdom package-reading wrapper
 *  below so the "refuses an unparseable range" and "refuses a version
 *  below the floor" arms can be exercised directly with a synthetic range,
 *  without needing to fabricate a second copy of jsdom on disk. */
export function evaluateNodeFloor(range: string, nodeVersion: string): FloorGuardResult {
  if (typeof range !== 'string' || range.trim().length === 0) {
    return {
      satisfied: false,
      parsed: false,
      range: String(range),
      nodeVersion,
      reason: 'no engines.node range was given',
    }
  }

  const clauseStrings = range.split('||').map(s => s.trim())
  const clauses = clauseStrings.map(parseClause)
  if (clauses.some(c => c === null)) {
    return {
      satisfied: false,
      parsed: false,
      range,
      nodeVersion,
      reason: `could not parse one or more clauses of "${range}"`,
    }
  }

  const version = parseVersionTuple(nodeVersion)
  if (version === null) {
    return {
      satisfied: false,
      parsed: false,
      range,
      nodeVersion,
      reason: `could not parse node version "${nodeVersion}"`,
    }
  }

  const satisfied = (clauses as NodeRangeClause[]).some(c => clauseSatisfiedBy(version, c))
  return {
    satisfied,
    parsed: true,
    range,
    nodeVersion,
    reason: satisfied ? `${nodeVersion} satisfies "${range}"` : `${nodeVersion} does not satisfy "${range}"`,
  }
}

/** Reads the engines.node range straight out of jsdom's own
 *  package.json — never a copy retyped into this file — and checks
 *  `nodeVersion` (defaults to the live `process.version`) against it. */
export function checkNodeFloor(nodeVersion: string = process.version): FloorGuardResult {
  let range: string
  try {
    const pkgPath = require.resolve('jsdom/package.json')
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8')) as { engines?: { node?: string } }
    const r = pkg.engines?.node
    if (typeof r !== 'string' || r.trim().length === 0) {
      return {
        satisfied: false,
        parsed: false,
        range: String(r),
        nodeVersion,
        reason: 'jsdom/package.json does not declare an engines.node range',
      }
    }
    range = r
  } catch (err) {
    return {
      satisfied: false,
      parsed: false,
      range: '',
      nodeVersion,
      reason: `could not read jsdom/package.json: ${err instanceof Error ? err.message : String(err)}`,
    }
  }

  return evaluateNodeFloor(range, nodeVersion)
}

// ─── (2) The capability probe ────────────────────────────────────────────

export type CapabilityProbeResult = {
  /** true only if the var(...) triplet rule resolved to a concrete colour
   *  AND that colour is not the unsubstituted var() string. */
  substituted: boolean
  /** the raw computed `background-color` of the var()-consuming rule */
  computedTriplet: string
  /** the raw computed `background-color` of the plain-literal control
   *  rule, so a probe that collapses everything to one value is caught */
  computedLiteral: string
  reason: string
}

// A fixture of the probe's own, deliberately NOT the real compiled
// stylesheet — this answers "can the engine substitute at all", which must
// be checkable independently of whatever Tailwind happens to emit.
const PROBE_CSS = `
  :root { --probe-triplet: 26 24 21; }
  .probe-var { background-color: rgb(var(--probe-triplet) / var(--tw-bg-opacity, 1)); }
  .probe-literal { background-color: #1a1815; }
`
const PROBE_HTML = `<!doctype html><html><body>
  <div class="probe-var" id="probe-var"></div>
  <div class="probe-literal" id="probe-literal"></div>
</body></html>`

/** Constructs a jsdom document from a minimal fixture of its own and
 *  reports whether `getComputedStyle` substituted the custom property.
 *  Returns `substituted: false` on any jsdom that only returns the literal
 *  `var(...)` string — majors 26 through 30, and any future downgrade. */
export function probeVarSubstitution(): CapabilityProbeResult {
  const dom = new JSDOM(PROBE_HTML, { url: 'http://localhost/' })
  const document = dom.window.document
  const style = dom.window.document.createElement('style')
  style.textContent = PROBE_CSS
  document.head.appendChild(style)

  const varEl = document.getElementById('probe-var')
  const litEl = document.getElementById('probe-literal')
  if (!varEl || !litEl) {
    return {
      substituted: false,
      computedTriplet: '',
      computedLiteral: '',
      reason: 'probe fixture failed to construct — missing probe elements',
    }
  }

  const computedTriplet = dom.window.getComputedStyle(varEl).backgroundColor
  const computedLiteral = dom.window.getComputedStyle(litEl).backgroundColor

  // Non-vacuity: a computed style of empty string satisfies most negative
  // assertions below without the engine having done anything at all.
  if (!computedTriplet || computedTriplet.trim().length === 0) {
    return {
      substituted: false,
      computedTriplet,
      computedLiteral,
      reason: 'probe produced an empty computed value — broken fixture, not a capability result',
    }
  }

  const substituted = !computedTriplet.includes('var(')
  return {
    substituted,
    computedTriplet,
    computedLiteral,
    reason: substituted
      ? `computed value "${computedTriplet}" is resolved, not the unsubstituted var() string`
      : `computed value "${computedTriplet}" still contains var() — this jsdom does not substitute custom properties`,
  }
}

// ─── Normalisation, stated once and reused by every caller ───────────────
//
// jsdom 31 resolves `color-mix()` to the `color(srgb r g b / a)` form
// rather than `rgba()`. Expose one normaliser so comparisons are made on
// one shape, instead of scattering defensive string parsing through every
// test that touches a color-mix() consumer.

const COLOR_SRGB_RE = /^color\(srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([\d.]+))?\s*\)$/

/** Normalises a jsdom-computed colour string to `rgb(r, g, b)` /
 *  `rgba(r, g, b, a)`, converting the `color(srgb ...)` form (0-1 channel
 *  range) to the familiar 0-255 `rgb()`/`rgba()` form. Passes any other
 *  shape through unchanged — this is a normaliser, not a full colour
 *  parser, and it must not silently coerce a shape it does not recognise. */
export function normalizeComputedColor(value: string): string {
  const m = COLOR_SRGB_RE.exec(value.trim())
  if (!m) return value
  const [, r, g, b, a] = m
  const to255 = (c: string) => Math.round(Number(c) * 255)
  const channels = `${to255(r)}, ${to255(g)}, ${to255(b)}`
  return a === undefined ? `rgb(${channels})` : `rgba(${channels}, ${a})`
}

// ─── (3) The document factory ─────────────────────────────────────────────
//
// Deliberately dumb: takes a stylesheet string and a markup string,
// returns the jsdom window plus a helper that resolves one computed
// property on one selector. Every real caller must source its CSS from a
// real compile (compileRealStylesheet) — this factory has no "just this
// once" path for hand-written CSS standing in for a behavioural claim.

export type ComputedStyleDocument = {
  window: InstanceType<typeof JSDOM>['window']
  /** resolves one computed CSS property on the first element matching
   *  `selector`. Throws if no element matches — a missing selector is a
   *  broken fixture, not a value to coerce into empty string. */
  getComputedProperty: (selector: string, property: string) => string
}

export function buildComputedStyleDocument(css: string, markup: string): ComputedStyleDocument {
  const dom = new JSDOM(markup, { url: 'http://localhost/' })
  const document = dom.window.document
  const style = document.createElement('style')
  style.textContent = css
  document.head.appendChild(style)

  const getComputedProperty = (selector: string, property: string): string => {
    const el = document.querySelector(selector)
    if (!el) {
      throw new Error(`buildComputedStyleDocument: no element matched selector "${selector}"`)
    }
    return dom.window.getComputedStyle(el).getPropertyValue(property)
  }

  return { window: dom.window, getComputedProperty }
}
