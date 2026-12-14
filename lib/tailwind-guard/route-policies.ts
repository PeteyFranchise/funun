// ─── Five route policies — data + markup, no jsdom import (42.1-04, Task 2) ─
//
// This module is deliberately loadable by an ordinary Jest test: it imports
// `DOMWindow` as a TYPE only (`import type`, erased at compile — no runtime
// `require('jsdom')`), and every function here that touches a `DOMWindow`
// takes one as a parameter rather than constructing one. Construction
// (`createStyleDocument`) and resolution against the REAL compiled artifact
// happen in `scripts/verify-token-contract.ts`, per this wave's AMENDED
// banner: "anything that resolves a computed style runs outside Jest."
//
// WHY THIS IS A GATE, NOT A NICETY (42.1-CONTEXT.md, the rediscuss
// correction): `.fncon` re-declares eight of the names Wave 1 added to
// `:root` (ground, panel, panel-2, ink, ink-2, ink-3, border, border-2).
// Re-declaring MASKS root — admin is immune to a canonical root edit and
// will not inherit one either. `.fnbl`'s dark override reads legacy root
// names (`var(--border)`, `var(--lav)`) without re-declaring them, so it
// DOES inherit a root edit to those legacy names (not to the NEW canonical
// names, which it never reads at all). Buyer light and admin light both
// ship to real users today. Nothing in this repository has ever resolved
// any of these values before this plan.
//
// Theme strings are IMPORTED from the real theme modules, never retyped —
// the plan's own warning: after Wave 1, a misspelled wrapper selector
// reads ROOT's canonical value, which looks exactly like "this surface
// absorbed the contract."

import type { DOMWindow } from 'jsdom'
import { FNBL_CSS } from '../../components/buyer/fnbl-theme'
import { ADMIN_CONSOLE_CSS } from '../../components/admin/console-theme'
import { ARTIST_PALETTE_CSS } from '../../components/artist/artist-theme'

// 42.2-01: two artist palette policies added (5 -> 7). `ARTIST_PALETTE_CSS`
// is IMPORTED from the real theme module, never retyped, same discipline as
// FNBL_CSS and ADMIN_CONSOLE_CSS above. `artist-dark` is left exactly as it
// was -- "document root, no wrapper at all" -- which stays true for the
// curator portal and the auth routes; Group H in
// scripts/verify-token-contract.ts depends on that remaining true.
export const POLICY_NAMES = [
  'artist-dark',
  'artist-shell-legacy',
  'room-content-canon',
  'buyer-light',
  'buyer-dark',
  'admin-dark',
  'admin-light',
] as const
export type PolicyName = (typeof POLICY_NAMES)[number]

export type PolicyDef = {
  name: PolicyName
  /** Raw CSS text from the theme module's own exported constant. `null`
   * for artist-dark, which has no scoped wrapper at all — the probe sits
   * directly under the document root. */
  extraCss: string | null
  wrapperClass: string | null
  themeAttr: { name: string; value: string } | null
}

export const POLICIES: Record<PolicyName, PolicyDef> = {
  'artist-dark': { name: 'artist-dark', extraCss: null, wrapperClass: null, themeAttr: null },
  // 42.2-01: the Writer's Room's two artist palette policies. Neither is
  // applied anywhere yet (this plan is Wave 0 of the ruling -- "define the
  // mechanism... do not apply"); registering them here only makes them
  // provable against the real compiled stylesheet.
  'artist-shell-legacy': {
    name: 'artist-shell-legacy',
    extraCss: ARTIST_PALETTE_CSS,
    wrapperClass: 'fnart-legacy',
    themeAttr: null,
  },
  'room-content-canon': {
    name: 'room-content-canon',
    extraCss: ARTIST_PALETTE_CSS,
    wrapperClass: 'fnart-canon',
    themeAttr: null,
  },
  'buyer-light': {
    name: 'buyer-light',
    extraCss: FNBL_CSS,
    wrapperClass: 'fnbl',
    themeAttr: { name: 'data-theme', value: 'light' },
  },
  'buyer-dark': {
    name: 'buyer-dark',
    extraCss: FNBL_CSS,
    wrapperClass: 'fnbl',
    themeAttr: { name: 'data-theme', value: 'dark' },
  },
  // app/(admin)/layout.tsx:34 — `<div className="fncon" data-theme={theme}>`
  'admin-dark': {
    name: 'admin-dark',
    extraCss: ADMIN_CONSOLE_CSS,
    wrapperClass: 'fncon',
    themeAttr: { name: 'data-theme', value: 'dark' },
  },
  'admin-light': {
    name: 'admin-light',
    extraCss: ADMIN_CONSOLE_CSS,
    wrapperClass: 'fncon',
    themeAttr: { name: 'data-theme', value: 'light' },
  },
}

/** The probe set, as canonical role names — the question is what a
 * canonical name resolves to at each mount point, not what each policy's
 * own vocabulary happens to call it. `ink` is the sharpest single probe
 * (DECLARES in all four scoped policies per `token-scope.ts`'s table, so a
 * root sentinel on it is a real regression gate, not a vacuous one); the
 * rest give each policy's "resolves its own values" arm something to show
 * beyond ink alone. */
export const PROBE_ROLES = ['ink', 'ground', 'panel', 'border', 'success-fg'] as const
export type ProbeRole = (typeof PROBE_ROLES)[number]

/** Builds the markup for one policy's probe set. `withThemeAttr: false`
 * omits the `data-theme` attribute entirely (the base-rule/no-override
 * case), used by the "buyer light default and explicit attribute agree"
 * arm. IDs are namespaced by policy so the five-sibling document can host
 * all five without collision. */
export function buildPolicyMarkup(policy: PolicyDef, roles: readonly string[] = PROBE_ROLES, withThemeAttr = true): string {
  const probes = roles.map(role => `<div id="probe-${policy.name}-${role}" style="background-color:var(--${role})"></div>`).join('')
  if (!policy.wrapperClass) {
    return `<div id="wrap-${policy.name}">${probes}</div>`
  }
  const attr = policy.themeAttr && withThemeAttr ? ` ${policy.themeAttr.name}="${policy.themeAttr.value}"` : ''
  return `<div class="${policy.wrapperClass}"${attr} id="wrap-${policy.name}">${probes}</div>`
}

/** The raw CSS text this policy contributes beyond the real compiled
 * artifact — empty for artist-dark, which has no scoped wrapper. */
export function policyCss(policy: PolicyDef): string {
  return policy.extraCss ?? ''
}

/**
 * True only if the compiled CSS actually contains a rule selecting this
 * wrapper class. The resolver below refuses rather than falling through
 * to the DOM's computed value when this is false — a wrapper class typo
 * would otherwise make the probe fall through to the document root, which
 * now carries the canonical contract (post Wave 1), reading exactly like
 * "this surface absorbed the contract."
 */
export function wrapperRuleExists(css: string, wrapperClass: string): boolean {
  return css.includes(`.${wrapperClass}`)
}

export const UNRESOLVED = 'UNRESOLVED' as const

/**
 * Resolves one probe's computed background-color inside a built document.
 * Refuses (`UNRESOLVED`) rather than reading root's value when the wrapper
 * class this policy names does not exist anywhere in the CSS handed to it.
 * `window` and `css` are both caller-supplied — this module never
 * constructs either, keeping it jsdom-import-free.
 */
export function resolvePolicyProbe(window: DOMWindow, css: string, policy: PolicyDef, role: string): string {
  if (policy.wrapperClass && !wrapperRuleExists(css, policy.wrapperClass)) {
    return UNRESOLVED
  }
  const selector = `#probe-${policy.name}-${role}`
  const el = window.document.querySelector(selector)
  if (!el) return UNRESOLVED
  const style = window.getComputedStyle(el) as unknown as Record<string, string>
  return style.backgroundColor
}
