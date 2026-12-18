// ─── artist-compat inventory (42.2 D-14) — the named set, not a count ──────
//
// `.planning/reviews/CODEX-RESPONSE-261214-shared-component-accent-
// conflict.md`: "Commit the inventory as a named set, not a count — a count
// passes when one member is swapped for another, which is a defect this
// phase has already corrected once." This module is that named set, as
// data, so a gate can check membership rather than a reviewer re-typing it.
//
// THIS WAVE (the mechanism amendment) CONVERTS NO COMPONENT. The six
// `COMPAT` entries below describe usages that still read `text-brandindigo`
// / `border-brandindigo` / `bg-brandindigo` in source today — Wave 2
// converts them to `artist-compat-doing` / `artist-compat-people`. The
// three `DIRECT` entries describe usages that convert straight to
// `theme-doing` / `theme-people` with no adapter at all, because they have
// no cross-policy caller to preserve (Rule 5: no compatibility key without
// a proven cross-policy caller). Recording them here too is what makes
// "6 compat + 3 direct = 9, closing exactly against O-1's nine" a checkable
// fact rather than a sentence in a document nothing reads.

export type ArtistCompatRole = 'doing' | 'people'

export type ArtistCompatUsage = {
  /** The shared component this usage lives in, by its real module path —
   * NOT a display name, so `isNamedCompatComponent` below can match an
   * import specifier exactly rather than a filename substring (this
   * phase's own recorded failure mode: "filename matching has produced two
   * wrong caller claims"). */
  component: string
  /** `file:line` of the usage, for the human reader — not load-bearing for
   * any gate below. */
  site: string
  role: ArtistCompatRole
  /** The import specifier of the caller that proves this usage is
   * cross-policy — i.e. reachable from BOTH a `.fnart-canon`-scoped route
   * and a caller outside it. Verified by import specifier per the ruling,
   * not by filename match. */
  crossPolicyCaller: string
}

/**
 * The six usages across three components that DO need the compat seam,
 * because each straddles a ported and an unported caller with no prop
 * telling it which. Verified by import specifier (D-14's own correction of
 * the four-usage, two-component draft).
 */
export const ARTIST_COMPAT_INVENTORY: readonly ArtistCompatUsage[] = [
  {
    component: 'components/collaborators/CollaboratorPicker.tsx',
    site: 'components/collaborators/CollaboratorPicker.tsx:258',
    role: 'doing',
    crossPolicyCaller: 'components/vault/MetadataStudio.tsx',
  },
  {
    component: 'components/collaborators/CollaboratorForm.tsx',
    site: 'components/collaborators/CollaboratorForm.tsx:136 (border)',
    role: 'people',
    crossPolicyCaller: 'components/collaborators/CollaboratorRoster.tsx',
  },
  {
    component: 'components/collaborators/CollaboratorForm.tsx',
    site: 'components/collaborators/CollaboratorForm.tsx:136 (background)',
    role: 'people',
    crossPolicyCaller: 'components/collaborators/CollaboratorRoster.tsx',
  },
  {
    component: 'components/collaborators/CollaboratorForm.tsx',
    site: 'components/collaborators/CollaboratorForm.tsx:145',
    role: 'doing',
    crossPolicyCaller: 'components/collaborators/CollaboratorRoster.tsx',
  },
  {
    component: 'components/collaborators/CollaboratorIdentityLabel.tsx',
    site: 'components/collaborators/CollaboratorIdentityLabel.tsx:64',
    role: 'people',
    crossPolicyCaller: 'components/collaborators/CollaboratorCard.tsx',
  },
  {
    component: 'components/collaborators/CollaboratorIdentityLabel.tsx',
    site: 'components/collaborators/CollaboratorIdentityLabel.tsx:68',
    role: 'people',
    crossPolicyCaller: 'components/split-sheets/PartyPicker.tsx',
  },
] as const

export type ArtistDirectUsage = {
  /** The room-internal component/site converting straight to a canonical
   * `theme-*` key, no adapter — it has no caller outside the room's own
   * canonical policy, so there is nothing for a compat seam to preserve. */
  site: string
  role: ArtistCompatRole
}

/**
 * The three room-only usages that convert DIRECTLY to `theme-doing` /
 * `theme-people`, recorded here only so the closure arithmetic (6 + 3 = 9)
 * is a checkable fact against this same module, not a number restated by
 * hand in a SUMMARY. Converting these is Wave 2's work, not this
 * amendment's — recording them is.
 */
export const ARTIST_DIRECT_CONVERSIONS: readonly ArtistDirectUsage[] = [
  { site: 'components/catalogue/MicroReactionBar.tsx:68 (border, pressed)', role: 'people' },
  { site: 'components/catalogue/MicroReactionBar.tsx:68 (background, pressed)', role: 'people' },
  { site: "app/(artist)/vault/works/[workId]/page.tsx:1008", role: 'doing' },
] as const

/** True iff `componentPath` names one of the inventory's recorded
 * components — exact match against the recorded module path, never a
 * substring/filename match (that is this phase's own recorded failure
 * mode). */
export function isNamedCompatComponent(componentPath: string): boolean {
  return ARTIST_COMPAT_INVENTORY.some(u => u.component === componentPath)
}

/**
 * The inventory gate (proof #10): given the real set of component paths
 * found to consume an `artist-compat-*` Tailwind class, returns every one
 * NOT present in the named inventory. An empty result means every
 * discovered consumer is accounted for; a non-empty result names the
 * offending component(s) rather than failing as a bare count.
 */
export function unknownCompatConsumers(discoveredComponentPaths: readonly string[]): string[] {
  return discoveredComponentPaths.filter(p => !isNamedCompatComponent(p))
}

/** Strips the `(border)`/`(background)` qualifier the inventory records
 * for two usages sharing one source line, leaving a bare `file:line`
 * string. Qualifiers exist for the human reader (see `ArtistCompatUsage.
 * site`'s own comment); they must never participate in site comparison. */
function stripSiteQualifier(site: string): string {
  return site.replace(/\s*\([^)]*\)\s*$/, '')
}

/**
 * True iff `site` — a bare `file:line` string as computed by a source
 * scan — is named in the inventory. EXACT match only, after stripping any
 * inventory-side qualifier: this is deliberately NOT a prefix/`startsWith`
 * test, because a decimal prefix of a longer inventoried line (`:13`
 * against an inventoried `:136`) must never be treated as a match. Lives
 * here, not in the gate, so there is exactly one compat-site-membership
 * predicate rather than a second copy of it (this module's own header
 * warns against exactly that).
 */
export function isKnownCompatSite(site: string, inventory: readonly ArtistCompatUsage[] = ARTIST_COMPAT_INVENTORY): boolean {
  return inventory.some(u => stripSiteQualifier(u.site) === site)
}

/** The minimal shape `compatSeamStillNeeded` needs from a real caller-set
 * walk (`SharedComponentCrossing` in `./surface-closure`) — declared
 * structurally rather than imported, so this module never depends on the
 * gate module (surface-closure.ts already depends on this one; importing
 * back would make the two modules circular for no reason, since every
 * field this predicate reads is already present on the real type). */
type CompatCallerCrossing = {
  component: string
  inSurfaceCallers: readonly string[]
  outOfSurfaceCallers: readonly string[]
}

/**
 * D-14's retirement condition, read from the REAL import graph rather than
 * from whether someone hand-emptied an array: the compat seam may exist
 * ONLY while at least one NAMED inventory component still has BOTH a
 * canonical-policy (in-surface) caller AND a legacy-policy (out-of-
 * surface) caller. `crossings` is the gate's own `sharedComponentsCrossing
 * Policies` output (`findSharedComponentCrossings` in `./surface-closure`)
 * — this predicate asserts on data the gate already computes, instead of
 * leaving it reported and unchecked.
 *
 * Passing `[]` must report `false` (see `compatSeamRetirementCondition
 * CanBeFalse` below) — that is the real non-vacuity case this predicate
 * must satisfy, not merely "an empty array has length 0".
 */
export function compatSeamStillNeeded(crossings: readonly CompatCallerCrossing[]): boolean {
  return crossings.some(
    c => isNamedCompatComponent(c.component) && c.inSurfaceCallers.length > 0 && c.outOfSurfaceCallers.length > 0
  )
}

/**
 * Non-vacuity partner for `compatSeamStillNeeded`: it must be able to
 * report `false`. Exported as a named assertion-shaped helper (rather than
 * inlined in a test) so both the Jest suite and the computed-proof script
 * can call the identical check.
 */
export function compatSeamRetirementConditionCanBeFalse(): boolean {
  return compatSeamStillNeeded([]) === false
}
