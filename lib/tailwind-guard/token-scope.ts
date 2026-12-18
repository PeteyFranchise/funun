// ─── Per-token declare/consume/absent scope table (42.1-02, D-2/D-9 Pitfall 4) ─
//
// WHAT THIS PROVES: for every canonical token in D-3's vocabulary and every
// one of the FIVE scoped policies (buyer light/dark, admin dark/light, and
// the Selects player), whether that policy DECLARES the name (masks root —
// a root edit cannot reach it, and it will not inherit a canonical one
// either), CONSUMES it (reads root without declaring — inherits), or is
// ABSENT (touches it at all).
//
// UPDATED 2026-12-10 (42.1-06): this table originally carried SEVEN
// policies — the five above plus the Writer's Room wrapper, dark and
// light. D-8 deleted `.d9-room` / `.d9-room.light` from `app/globals.css`
// outright (zero consumers, re-measured at deletion time by
// `__tests__/d9-dead-ownership-removed.test.ts`), so there is no longer a
// room-wrapper policy to classify against — not "ABSENT," which would
// imply the policy still exists and simply does not touch a given token,
// but genuinely gone. `POLICY_NAMES` dropped `room-dark` / `room-light`
// in the same change; `extractPolicyBlocks` no longer reads
// `app/globals.css` at all, because the three remaining theme constants
// (`FNBL_CSS`, `ADMIN_CONSOLE_CSS`, `SELP_CSS`) are already in memory via
// import. `.planning/baselines/token-scope.json` and
// `42.1-TOKEN-CONTRACT.md` §4 were regenerated/updated in the same commit.
//
// WHAT THIS DOES NOT CLAIM: that any surface is absorbed into the canonical
// contract. "Absorption" means editing a scoped module (fnbl-theme.ts,
// console-theme.ts, selects-player/theme.ts) so it reads or re-expresses a
// canonical name — that is a later chunk's work, and whether it happens at
// all is an open question this module does not answer. A plan that edits a
// root token and expects a scoped policy to follow produces NO EFFECT and NO
// ERROR; this table is what makes that distinction checkable instead of a
// label. See 42.1-TOKEN-CONTRACT.md §5.
//
// The three theme constants (FNBL_CSS, ADMIN_CONSOLE_CSS, SELP_CSS) are
// IMPORTED, never retyped. A retyped copy is a predicate drifting from its
// source, which is this repository's recorded cause of false verification
// results (feedback_verification_predicate_errors).
//
// The classifier matches FULL, BOUNDED property names. `.selp` declares
// `--panel2` and `--border2` (no hyphen) — near-misses of the canonical
// `--panel-2` / `--border-2`. A substring match would misclassify both as
// DECLARES; this one correctly reports ABSENT for both.

import { FNBL_CSS } from '../../components/buyer/fnbl-theme'
import { ADMIN_CONSOLE_CSS } from '../../components/admin/console-theme'
import { SELP_CSS } from '../../components/selects-player/theme'
import { ARTIST_PALETTE_CSS } from '../../components/artist/artist-theme'

export type Classification = 'DECLARES' | 'CONSUMES' | 'ABSENT'

// 20 roles newly declared in 42.1-TOKEN-CONTRACT.md §1, plus `border`
// itself — canonical per D-3, not re-declared or bridged in this wave
// (D-8), but tracked here because it is the single highest-consequence
// case in the whole table: `.fncon` and `.selp` both declare their own
// `--border`, masking root's.
export const CANONICAL_TOKENS = [
  'ground',
  'panel',
  'panel-2',
  'ink',
  'ink-2',
  'ink-3',
  'border',
  'border-2',
  'doing',
  'people',
  'earnings',
  'success-fg',
  'success-bg',
  'success-line',
  'warning-fg',
  'warning-bg',
  'warning-line',
  'danger-fg',
  'danger-bg',
  'danger-line',
  'wave-unplayed',
] as const
export type CanonicalToken = (typeof CANONICAL_TOKENS)[number]

// 42.2-01: two artist palette policies added (5 -> 7) -- the highest-
// consequence masking entry in this whole table, since each one masks all
// eight of D-6's roles at the shell boundary. This list is independent of
// `lib/tailwind-guard/route-policies.ts`'s own `POLICY_NAMES` (a different
// list, the jsdom probe set) -- do not conflate the two.
export const POLICY_NAMES = [
  'artist-shell-legacy',
  'room-content-canon',
  'buyer-light-base',
  'buyer-dark-override',
  'admin-dark-base',
  'admin-light-override',
  'selp-dark',
] as const
export type PolicyName = (typeof POLICY_NAMES)[number]

export type ScopeTable = Record<CanonicalToken, Record<PolicyName, Classification>>

/** Escapes a token for use inside a RegExp literal. Tokens here only ever
 * contain `[a-z0-9-]`, but this stays defensive rather than assuming. */
function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/**
 * True if `blockText` declares a custom property named EXACTLY `--<token>`.
 * Bounded: `--panel\s*:` does not match `--panel-2:` (the character right
 * after "panel" is "-", which fails the `\s*:` requirement), and does not
 * match `--panel2:` (no hyphen — selp's near-miss) for the same reason.
 */
function declares(blockText: string, token: string): boolean {
  const re = new RegExp(`--${escapeRegExp(token)}\\s*:`)
  return re.test(blockText)
}

/**
 * True if `blockText` reads `var(--<token>` as a bounded reference — i.e.
 * immediately followed (after optional whitespace) by `,` (a var() fallback
 * separator) or `)` (end of the var() call). `var(--border)` matches for
 * token `border`; `var(--border-strong)` does not (the character after
 * "border" is "-", not `,`/`)`).
 */
function consumes(blockText: string, token: string): boolean {
  const re = new RegExp(`var\\(\\s*--${escapeRegExp(token)}\\s*[,)]`)
  return re.test(blockText)
}

/**
 * Classifies one token against one policy's block text. DECLARES takes
 * priority over CONSUMES: masking is about whether root's name is shadowed
 * in this scope, independent of what the policy's own declaration happens
 * to read internally (e.g. `.fncon`'s `--panel: var(--card)` DECLARES
 * `panel` and separately CONSUMES `card` — two different facts about two
 * different token names, not a conflict).
 *
 * Refuses an empty or non-string block rather than returning a clean sheet
 * of ABSENT — a parser that returns a valid-looking empty answer is how a
 * guard passes over nothing.
 */
export function classifyToken(blockText: string, token: CanonicalToken): Classification {
  if (typeof blockText !== 'string' || blockText.trim().length === 0) {
    throw new Error(
      `classifyToken: refusing an empty or non-string policy block for token "${token}" — this is a parse failure, not a clean ABSENT sheet`
    )
  }
  if (declares(blockText, token)) return 'DECLARES'
  if (consumes(blockText, token)) return 'CONSUMES'
  return 'ABSENT'
}

/** Extracts the first top-level CSS rule in `css` whose selector matches
 * `selectorPattern` (a RegExp with no capture group, matched against the
 * selector text up to and including the opening `{`), returning the block's
 * interior (no braces). None of the five policy blocks this module reads
 * contain nested `{`/`}` inside property values, so a non-greedy
 * `[^}]*` capture to the first `}` is exact, not an approximation. */
function extractRuleBody(css: string, selectorPattern: RegExp): string {
  const re = new RegExp(selectorPattern.source + '\\{([^}]*)\\}')
  const m = css.match(re)
  if (!m) {
    throw new Error(`extractRuleBody: no match for pattern ${selectorPattern.source} in the given CSS`)
  }
  return m[1]
}

export type PolicyBlocks = Record<PolicyName, string>

/**
 * Reads the five policy block bodies from the three imported theme
 * constants. UPDATED 42.1-06: this used to also read a sixth and seventh
 * block — the Writer's Room wrapper's dark and light rules — out of
 * `app/globals.css`, and took an overridable `globalsCssPath` for a
 * must-fail-partner test to hand it a mutated copy. D-8 deleted both room
 * rules outright, so there is no longer a file to read here at all; this
 * function now only reads the three in-memory theme-module constants.
 */
export function extractPolicyBlocks(): PolicyBlocks {
  return {
    'artist-shell-legacy': extractRuleBody(ARTIST_PALETTE_CSS, /\.fnart-legacy/),
    'room-content-canon': extractRuleBody(ARTIST_PALETTE_CSS, /\.fnart-canon/),
    'buyer-light-base': extractRuleBody(FNBL_CSS, /\.fnbl/),
    'buyer-dark-override': extractRuleBody(FNBL_CSS, /\.fnbl\[data-theme="dark"\]/),
    'admin-dark-base': extractRuleBody(ADMIN_CONSOLE_CSS, /\.fncon/),
    'admin-light-override': extractRuleBody(ADMIN_CONSOLE_CSS, /\.fncon\[data-theme="light"\]/),
    'selp-dark': extractRuleBody(SELP_CSS, /\.selp/),
  }
}

/** Builds the full scope table from a set of policy blocks (real or, for a
 * must-fail-partner test, mutated). */
export function buildScopeTable(blocks: PolicyBlocks): ScopeTable {
  const table = {} as ScopeTable
  for (const token of CANONICAL_TOKENS) {
    table[token] = {} as Record<PolicyName, Classification>
    for (const policy of POLICY_NAMES) {
      table[token][policy] = classifyToken(blocks[policy], token)
    }
  }
  return table
}

// ─── Provenance (CODEX-RESPONSE-261208-contract-gaps-and-ids.md, ruling 1) ──
//
// The MACHINE-CHECKED half of the two durable records the ruling requires
// for the three sourceless roles ("a machine-checked provenance table used
// by the contract/inventory test... should prevent a future document from
// labeling these values as d9-derived"). The source-adjacent half is
// 42.1-TOKEN-CONTRACT.md §2 and the comment in app/globals.css's second
// :root rule.
//
// Lifecycle metadata (legacy-carry / provisional-value / not-from-d9 /
// design-owner / visual-change-in-42.1) is recorded HERE, in this table —
// never in the public variable names themselves ("no --panel-2-provisional").

export type Provenance =
  | { kind: 'd9-mapped'; d9Role: string; d9Hex: string }
  | { kind: 'legacy-carry'; legacySource: string; legacyValue: string; provisionalValue: true; notFromD9: true; designOwner: '42.2'; visualChangeIn42_1: 'none' }
  | { kind: 'phase-42-lock'; lockedValue: string }
  | { kind: 'derived-from-console'; consoleSource: string; consoleValue: string }
  | { kind: 'open-role'; note: string }
  // D-7 (42.2-01 Task 3, CODEX-RESPONSE-261214-d7-warm-steps.md): the
  // retirement states for a role that left `legacy-carry` behind. `decided`
  // names the checkpoint that set the value and the value itself, so a
  // comment can cite this table instead of re-typing the hex.
  // `decided-by-deferral` exists for the recorded-default branch (not taken
  // here — all three sourceless roles took `decide-now`) and still forbids
  // `provisionalValue`/`designOwner: '42.2'` from outliving the phase that
  // owned them.
  | { kind: 'decided'; decidedValue: string; decidedIn: string; note: string }
  | { kind: 'decided-by-deferral'; checkpoint: string; carriedValue: string }

export const PROVENANCE: Partial<Record<CanonicalToken, Provenance>> = {
  ground: { kind: 'd9-mapped', d9Role: 'd9bg', d9Hex: '#0e0d0b' },
  panel: { kind: 'd9-mapped', d9Role: 'd9sf', d9Hex: '#1a1815' },
  ink: { kind: 'd9-mapped', d9Role: 'd9ink', d9Hex: '#ece6da' },
  'ink-2': { kind: 'd9-mapped', d9Role: 'd9mu', d9Hex: '#8a8273' },
  doing: { kind: 'd9-mapped', d9Role: 'd9ac', d9Hex: '#ff9a3c' },
  people: { kind: 'd9-mapped', d9Role: 'd9ac2', d9Hex: '#3cc8ff' },
  earnings: { kind: 'phase-42-lock', lockedValue: '#2dd4bf' },
  'warning-fg': { kind: 'phase-42-lock', lockedValue: '#fbbf24' },
  'danger-fg': { kind: 'derived-from-console', consoleSource: '--rose-fg', consoleValue: '#F9A8C0' },
  // The three sourceless roles. d9 has six colour roles plus one derived
  // line and defines NONE of these. 42.1 carried the cool legacy values
  // here as `legacy-carry`/`provisional-value`; that carry expired in
  // Phase 42.2 D-7 (decided 2026-12-14, `decide-now` — not
  // `decided-by-deferral`). No role below still carries
  // `provisionalValue: true` or `designOwner: '42.2'`.
  'panel-2': {
    kind: 'decided',
    decidedValue: '#272421',
    decidedIn: 'Phase 42.2 D-7 (2026-12-14, CODEX-RESPONSE-261214-d7-warm-steps.md)',
    note: 'warm raised surface; lifted ~6% toward canonical cream ink off the inherited cool/darker carry; no WCAG ratio claimed (neither an essential boundary nor text)',
  },
  'ink-3': {
    kind: 'decided',
    decidedValue: '#898172',
    decidedIn: 'Phase 42.2 D-7 (2026-12-14, CODEX-RESPONSE-261214-d7-warm-steps.md)',
    note: 'warm tertiary text; minimum 4.5:1 against the room panel (measured 4.59:1); do not darken below the 4.5:1 floor to manufacture separation',
  },
  'border-2': {
    kind: 'decided',
    decidedValue: '#ece6da',
    decidedIn: 'Phase 42.2 D-7 (2026-12-14, CODEX-RESPONSE-261214-d7-warm-steps.md)',
    note: 'cream emphasis boundary paired with theme-border (cream .11 quiet / cream .16 emphasis); supplemental boundary, never a 3:1 state indicator, never the sole focus/selection/validation/status cue',
  },
}

/** The three roles d9 supplies no value for — named as open rather than
 * filled by invention. Exported separately so a test can assert this set
 * by name, not by re-deriving it from PROVENANCE's `kind` field. */
export const SOURCELESS_ROLES: readonly CanonicalToken[] = ['panel-2', 'ink-3', 'border-2']

/**
 * Asserts that a legacy-carry role's channel triplet in `globalsCss` still
 * equals the channel triplet of its cited legacy source. Per the ruling:
 * "if the channel-triplet form forces a literal copy, add a test asserting
 * the carried value still equals its cited legacy source — otherwise the
 * carry silently becomes an independent value the first time [the legacy
 * token] moves." Returns the two triplets found so a test can report both
 * on failure, rather than only a boolean.
 */
export function carriedTripletStillMatchesSource(
  globalsCss: string,
  canonicalRgbVarName: string,
  legacyColorVarName: string
): { canonicalTriplet: string | null; legacyHexOrRgba: string | null; matches: boolean } {
  const canonicalMatch = globalsCss.match(new RegExp(`--${escapeRegExp(canonicalRgbVarName)}:\\s*([0-9 ]+);`))
  const legacyMatch = globalsCss.match(new RegExp(`--${escapeRegExp(legacyColorVarName)}:\\s*([^;]+);`))
  const canonicalTriplet = canonicalMatch ? canonicalMatch[1].trim() : null
  const legacyRaw = legacyMatch ? legacyMatch[1].trim() : null
  if (!canonicalTriplet || !legacyRaw) {
    return { canonicalTriplet, legacyHexOrRgba: legacyRaw, matches: false }
  }
  const legacyTriplet = hexOrRgbaToTriplet(legacyRaw)
  return { canonicalTriplet, legacyHexOrRgba: legacyRaw, matches: legacyTriplet === canonicalTriplet }
}

/** Converts a `#rrggbb` hex literal or an `rgba(r,g,b,a)` literal to the
 * space-separated channel triplet Tailwind's `<alpha-value>` form needs.
 * Returns an empty string (never matches a real triplet) for anything else,
 * so a malformed legacy value fails the comparison rather than throwing. */
function hexOrRgbaToTriplet(raw: string): string {
  const hexMatch = raw.match(/^#([0-9a-fA-F]{6})$/)
  if (hexMatch) {
    const hex = hexMatch[1]
    const r = parseInt(hex.slice(0, 2), 16)
    const g = parseInt(hex.slice(2, 4), 16)
    const b = parseInt(hex.slice(4, 6), 16)
    return `${r} ${g} ${b}`
  }
  const rgbaMatch = raw.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/)
  if (rgbaMatch) {
    return `${rgbaMatch[1]} ${rgbaMatch[2]} ${rgbaMatch[3]}`
  }
  return ''
}
