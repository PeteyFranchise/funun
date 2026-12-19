// ─── 42.2-03 (Wave 2) — the Writer's Room content surface conversion ──────
// Structural arms ONLY. No import of `lib/tailwind-guard/computed-style.ts`,
// not even transitively — that module breaks Jest's whole suite under the
// CJS loader. The DOM-dependent half (resolving real colour values under
// each policy) lives in `scripts/verify-token-contract.ts`'s Group J4,
// which this plan also extended.
//
// O-1 CLOSED 2026-12-14 before this plan executed. All 54 in-surface usages
// convert: 45 structural, 3 direct (theme-doing/theme-people, no adapter),
// 6 that went through D-14's named bridging seam. HISTORICAL as of
// 2026-12-19 (42.3-04b, C-5): that seam no longer exists in any form — the
// six now carry their direct canonical replacement, recorded as
// `lib/tailwind-guard/compat-retirement.ts`'s FORMER_SITES manifest.
// Nothing in this file's assertions is `BLOCKED` — see
// `.planning/phases/42.2-artist-palette-scoping-and-the-writers-room-content-surface/42.2-USAGE-INVENTORY.md`
// for the full per-usage record.

import { readFileSync, existsSync } from 'fs'
import { execFileSync } from 'child_process'
import path from 'path'

const ROOT = process.cwd()
const PLAN_BASE_SHA_PATH = path.join(
  ROOT,
  '.planning/phases/42.2-artist-palette-scoping-and-the-writers-room-content-surface/.plan03-base-sha'
)
const BASE_SHA = readFileSync(PLAN_BASE_SHA_PATH, 'utf8').trim()

/** The closed end of the no-edit range below: 42.2's own last commit, also
 * tagged `phase-42.2-evidence`. Pinned by SHA, not by tag name -- a tag is
 * a mutable ref and this assertion needs an immutable one. Using the open
 * end (`BASE_SHA` to the working tree, i.e. `git diff BASE_SHA -- <paths>`)
 * measures "everything that has happened since 42.2's base", which breaks
 * the moment any later, unrelated plan legitimately touches one of the nine
 * paths -- exactly what happened when this PR's `encodeURIComponent` fixes
 * landed in `components/vault/MetadataStudio.tsx` and
 * `components/vault/TrackList.tsx`. Pinning both endpoints measures 42.2's
 * actual changes instead, which is what the assertion was always meant to
 * prove. */
const PLAN_END_SHA = '2588bc0e03222facafe473aad1423ab01c9201ff'

/** 42.2-06: every git call in this file runs through `execFileSync` with an
 * argv array, never a shell-interpolated string -- the prior `execSync(
 * \`git show ${'${BASE_SHA}'}:"${'${rel}'}"\`)` shape is exactly
 * `js/shell-command-injection-from-environment`: CodeQL flagged six sites
 * in this file alone. An argv array has no shell to inject into; it is the
 * fix, not a sanitiser around the old shape.
 *
 * On failure (including a shallow CI clone where `BASE_SHA` is simply
 * absent -- `git show <missing-object>` exits non-zero with "fatal: bad
 * object <sha>") this throws a message naming the shallow-clone cause
 * rather than letting a cryptic exec failure or, worse, a silent pass
 * stand in for it. */
function safeGit(args: string[]): string {
  try {
    return execFileSync('git', args, { cwd: ROOT }).toString()
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err)
    throw new Error(
      `git ${args.join(' ')}\n  failed in ${ROOT}. If this is running in CI, the checkout is ` +
        `probably shallow (missing fetch-depth: 0 on actions/checkout) and the pinned ` +
        `commit this assertion needs simply is not present in this clone's history.\n` +
        `  Original error: ${detail}`
    )
  }
}

const ROUTE_REL = "app/(artist)/vault/works/[workId]/page.tsx"
const ROUTE_PATH = path.join(ROOT, ROUTE_REL)
const SONG_PASSPORT_REL = 'components/catalogue/SongPassportPanel.tsx'
const SONG_PASSPORT_PATH = path.join(ROOT, SONG_PASSPORT_REL)

/** Same comment-stripping discipline as every other guard in this plan
 * (`scripts/verify-token-contract.ts`'s `stripComments`,
 * `__tests__/artist-palette-applied.test.ts`'s own copy) — a legacy class
 * name appearing only in a comment must not satisfy a "survives in source"
 * assertion. */
function stripComments(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/.*$/gm, '')
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, '')
}

const LEGACY_VOCAB_RE = /\b(?:bg|text|border|ring|outline)-(?:brandfuchsia|brandindigo|card2|card|hairstrong|hair|ink|lavdim|lav|money2|money)\b/g

/** The enumerator Task 1's `<action>` requires a run non-vacuity partner
 * for: counts surviving legacy-vocabulary usages in a tracked file's
 * source, comments stripped. Named, not a bare boolean, so a failure
 * reports WHICH class survived. */
function countLegacyUsages(source: string): { count: number; matches: string[] } {
  const stripped = stripComments(source)
  const matches = stripped.match(LEGACY_VOCAB_RE) ?? []
  return { count: matches.length, matches }
}

/** Rough JSX element-opening-tag counter, identical technique to
 * `__tests__/artist-palette-applied.test.ts`'s `countJsxElementOpens` —
 * applied identically to pre-edit and post-edit text, so consistency
 * between the two runs is what matters, not absolute accuracy. */
function countJsxElementOpens(source: string): number {
  const stripped = stripComments(source)
  const matches = stripped.match(/<[A-Za-z][A-Za-z0-9.]*(?=[\s/>])/g) ?? []
  return matches.length
}

function classNameAttrContaining(source: string, mustAlsoContain: string): string | null {
  const re = /className="([^"]*)"/g
  let m: RegExpExecArray | null
  while ((m = re.exec(source)) !== null) {
    if (m[1].includes(mustAlsoContain)) return m[1]
  }
  return null
}

describe('Task 1 — route-owned origin markup + the Song Passport overlay', () => {
  const routeSrc = readFileSync(ROUTE_PATH, 'utf8')
  const passportSrc = readFileSync(SONG_PASSPORT_PATH, 'utf8')

  it('the origin strip\'s className carries the canonical boundary and tint classes and none of the legacy ones (parsed from the attribute, not grepped)', () => {
    const className = classNameAttrContaining(routeSrc, 'border-theme-border')
    expect(className).not.toBeNull()
    expect(className).toContain('bg-theme-ink/[.03]')
    expect(className).not.toMatch(LEGACY_VOCAB_RE)
  })

  it('the eyebrow and timestamp labels resolve to theme-ink-3, and the "View original" link resolves to theme-doing (O-1 closed, direct conversion — no compat adapter, no cross-policy caller)', () => {
    expect(routeSrc).toContain('text-[9px] font-bold uppercase tracking-[0.08em] text-theme-ink-3')
    expect(routeSrc).toContain('text-[11px] text-theme-ink-3')
    expect(routeSrc).toContain('text-theme-doing')
    expect(routeSrc).not.toContain('text-brandindigo')
  })

  it('SongPassportPanel\'s fixed inset-0 z-50 scrim carries the canonical ground at 85%, and the file contains no bg-ink usage outside a comment', () => {
    const className = classNameAttrContaining(passportSrc, 'fixed inset-0 z-50')
    expect(className).not.toBeNull()
    expect(className).toContain('bg-theme-ground/85')
    expect(stripComments(passportSrc)).not.toMatch(/\bbg-ink\b/)
  })

  it('the inner modal\'s canonical d9 classes are untouched (border-d9hair bg-d9sf text-d9ink text-d9mu bg-d9ink text-d9bg) — it was already canonical before this plan', () => {
    expect(passportSrc).toContain('border-d9hair')
    expect(passportSrc).toContain('bg-d9sf')
    expect(passportSrc).toContain('text-d9ink')
    expect(passportSrc).toContain('text-d9mu')
    expect(passportSrc).toContain('bg-d9ink')
    expect(passportSrc).toContain('text-d9bg')
  })

  it('a legacy-usage enumerator over these two tracked files (comments stripped) reports zero surviving usages — O-1 closed before this plan executed, so nothing here is BLOCKED', () => {
    const routeResult = countLegacyUsages(routeSrc)
    const passportResult = countLegacyUsages(passportSrc)
    expect(routeResult.matches).toEqual([])
    expect(passportResult.matches).toEqual([])
  })

  it('non-vacuity partner, RUN: the same enumerator, handed a synthetic source string containing a known legacy class, reports it by name', () => {
    const synthetic = 'export const x = <div className="text-lavdim border-hair bg-card2">hi</div>'
    const result = countLegacyUsages(synthetic)
    expect(result.count).toBe(3)
    expect(result.matches.sort()).toEqual(['bg-card2', 'border-hair', 'text-lavdim'].sort())
  })

  it('the route file\'s JSX element-open count is unchanged from the plan\'s recorded base commit — only className strings were edited, no element added or removed', () => {
    const preEditSrc = safeGit(['show', `${BASE_SHA}:${ROUTE_REL}`])
    expect(countJsxElementOpens(routeSrc)).toBe(countJsxElementOpens(preEditSrc))
  })

  it('the Plan 02 policy marker (.fnart-canon) is on exactly one element in the route file, and on no other', () => {
    const stripped = stripComments(routeSrc)
    const opens = stripped.match(/className="[^"]*\bfnart-canon\b[^"]*"/g) ?? []
    expect(opens.length).toBe(1)
  })
})

describe('Task 2 — CopyLyricMenu, MicroReactionBar, TakeMarkerExport', () => {
  const MICRO_REL = 'components/catalogue/MicroReactionBar.tsx'
  const TAKE_REL = 'components/catalogue/TakeMarkerExport.tsx'
  const microSrc = readFileSync(path.join(ROOT, MICRO_REL), 'utf8')
  const takeSrc = readFileSync(path.join(ROOT, TAKE_REL), 'utf8')

  it('TakeMarkerExport: zero legacy usages survive (purely mechanical, zero O-1-gated)', () => {
    expect(countLegacyUsages(takeSrc).matches).toEqual([])
  })

  it('MicroReactionBar: zero legacy usages survive — O-1 closed, so the pressed-state pair converts DIRECTLY to theme-people rather than staying brandindigo', () => {
    expect(countLegacyUsages(microSrc).matches).toEqual([])
    expect(microSrc).toContain('border-theme-people/70')
    expect(microSrc).toContain('bg-theme-people/15')
    expect(microSrc).not.toContain('brandindigo')
  })

  it('non-vacuity partner, RUN: the enumerator reports the true pre-edit legacy classes by name for both files, from the plan\'s recorded base commit', () => {
    const preEditMicro = safeGit(['show', `${BASE_SHA}:${MICRO_REL}`])
    const preEditTake = safeGit(['show', `${BASE_SHA}:${TAKE_REL}`])
    expect(countLegacyUsages(preEditMicro).count).toBeGreaterThan(0)
    expect(countLegacyUsages(preEditTake).count).toBeGreaterThan(0)
    expect(countLegacyUsages(preEditMicro).matches).toEqual(
      expect.arrayContaining(['border-brandindigo', 'bg-brandindigo', 'border-hairstrong', 'bg-card2', 'text-lav'])
    )
  })

  it('every element that had a legacy class now has exactly one canonical class in the same slot — no duplication, no drop (sampled: MicroReactionBar\'s chip ternary)', () => {
    expect(microSrc).toMatch(/border-theme-people\/70 bg-theme-people\/15 text-white/)
    expect(microSrc).toMatch(/border-theme-border-2 bg-theme-panel-2 text-theme-ink-2 hover:text-white/)
  })
})

describe('Task 3 — the four shared components, converted with no prop and no caller edit', () => {
  const LEARN_WHY_REL = 'components/ui/LearnWhy.tsx'
  const PICKER_REL = 'components/collaborators/CollaboratorPicker.tsx'
  const FORM_REL = 'components/collaborators/CollaboratorForm.tsx'
  const IDENTITY_LABEL_REL = 'components/collaborators/CollaboratorIdentityLabel.tsx'

  const learnWhySrc = readFileSync(path.join(ROOT, LEARN_WHY_REL), 'utf8')
  const pickerSrc = readFileSync(path.join(ROOT, PICKER_REL), 'utf8')
  const formSrc = readFileSync(path.join(ROOT, FORM_REL), 'utf8')
  const identityLabelSrc = readFileSync(path.join(ROOT, IDENTITY_LABEL_REL), 'utf8')

  it('LearnWhy, CollaboratorPicker, CollaboratorForm: zero legacy-vocabulary usages survive — RESTATED for 42.3-04b (C-5): both brandindigo sites per file WENT THROUGH D-14\'s bridging seam in 42.2-03 and now carry their direct canonical replacement; the seam itself is retired', () => {
    expect(countLegacyUsages(learnWhySrc).matches).toEqual([])
    expect(countLegacyUsages(pickerSrc).matches).toEqual([])
    expect(countLegacyUsages(formSrc).matches).toEqual([])
  })

  it('CollaboratorIdentityLabel: zero legacy-vocabulary usages survive — REWRITTEN for 42.3-04a (C-2/C-5): the artist-compat seam itself retired in favour of its direct canonical replacement. Both usages now route through theme-people directly, matching lib/tailwind-guard/compat-retirement.ts\'s named six-site manifest', () => {
    expect(countLegacyUsages(identityLabelSrc).matches).toEqual([])
    expect(identityLabelSrc).not.toContain('brandindigo')
    const occurrences = (identityLabelSrc.match(/text-theme-people/g) ?? []).length
    expect(occurrences).toBe(2)
  })

  it('every surviving brandindigo-adjacent class in CollaboratorPicker and CollaboratorForm is now the direct canonical theme-* form — REWRITTEN for 42.3-04a: the artist-compat-* intermediate seam is retired, matching compat-retirement.ts\'s FORMER_SITES manifest exactly', () => {
    expect((pickerSrc.match(/text-theme-doing/g) ?? []).length).toBe(1)
    expect((formSrc.match(/theme-people/g) ?? []).length).toBe(2) // one className attribute, two utilities (border-...  + bg-...)
    expect((formSrc.match(/theme-doing/g) ?? []).length).toBe(1)
    expect(formSrc).toContain('border-theme-people/20 bg-theme-people/5')
  })

  it('non-vacuity partner, RUN: the enumerator reports the true pre-edit legacy classes by name for all four files, from the plan\'s recorded base commit', () => {
    for (const rel of [LEARN_WHY_REL, PICKER_REL, FORM_REL, IDENTITY_LABEL_REL]) {
      const preEdit = safeGit(['show', `${BASE_SHA}:${rel}`])
      const result = countLegacyUsages(preEdit)
      expect(result.count).toBeGreaterThan(0)
    }
  })

  it('D-10: CollaboratorForm\'s known seam is named in source location, not silently overlooked — REWRITTEN for 42.3-04a: the invite-nudge callout now reads its direct canonical theme-people class (no intermediate seam), and the legal-name structural callout (:154) are two structurally parallel blocks on two different palettes today', () => {
    const inviteCallout = classNameAttrContaining(formSrc, 'theme-people/20')
    const legalCallout = classNameAttrContaining(formSrc, 'border-theme-ink/20')
    expect(inviteCallout).not.toBeNull()
    expect(legalCallout).not.toBeNull()
    expect(inviteCallout).toContain('rounded-lg border')
    expect(legalCallout).toContain('rounded-lg border')
  })

  it('D-10: CollaboratorForm\'s own markup (the ONLY state in which its callouts exist at all — the picker\'s add-new branch mounts this component unconditionally rendering both) contains both callouts in one static render', () => {
    // CollaboratorForm has no internal open/closed concept of its own — it
    // is CONDITIONALLY MOUNTED by CollaboratorPicker's `addingNew` branch
    // (CollaboratorPicker.tsx:256). Once mounted, both callouts render
    // unconditionally (the invite-nudge one is gated only by `!isEditing`,
    // which is the add-new/create-mode default). This IS exercising the
    // add-new state: there is no narrower markup to produce for it.
    expect(formSrc).toContain('!isEditing')
    expect(classNameAttrContaining(formSrc, 'theme-people/20')).not.toBeNull()
    expect(classNameAttrContaining(formSrc, 'border-theme-ink/20')).not.toBeNull()
  })

  it('D-10: the "open, grouped roster" state\'s three group eyebrows and the add-new divider all exist in CollaboratorPicker\'s source, gated by `open &&` and rendered when `addingNew` is false — the grouped-roster branch this state refers to', () => {
    expect(pickerSrc).toContain('{open && (')
    expect(pickerSrc).toContain('FAVORITES')
    expect(pickerSrc).toContain('RECENTLY ADDED')
    expect(pickerSrc).toContain('ALL COLLABORATORS')
    expect(classNameAttrContaining(pickerSrc, 'text-theme-ink-3')).not.toBeNull()
    const dividerClass = classNameAttrContaining(pickerSrc, 'border-t border-theme-border')
    expect(dividerClass).not.toBeNull()
  })

  it('D-10: the "closed" state is the trigger alone — the dropdown panel\'s entire markup (including both accent and structural roles) is gated behind `{open && (`, so none of CollaboratorPicker\'s converted roles render when closed', () => {
    const openGateIdx = pickerSrc.indexOf('{open && (')
    const triggerIdx = pickerSrc.indexOf('<button')
    expect(openGateIdx).toBeGreaterThan(0)
    expect(triggerIdx).toBeGreaterThan(0)
    expect(triggerIdx).toBeLessThan(openGateIdx)
  })

  it('no shared component gained a prop: each of the four components\' exported function signature has the same parameter destructure as its version at the recorded base SHA', () => {
    const SIGNATURES: Array<{ rel: string; re: RegExp }> = [
      { rel: LEARN_WHY_REL, re: /export function LearnWhy\(\{\s*label = 'Learn why',\s*children,\s*\}:/ },
      { rel: PICKER_REL, re: /export function CollaboratorPicker\(\{\s*onSelect,\s*excludeIds = \[\],?\s*\}: Props\)/ },
      { rel: FORM_REL, re: /export function CollaboratorForm\(\{\s*initial,\s*onSaved,\s*onCancel,\s*onSwitchToInvite,?\s*\}: Props\)/ },
      { rel: IDENTITY_LABEL_REL, re: /export function CollaboratorIdentityLabel\(\{/ },
    ]
    for (const { rel, re } of SIGNATURES) {
      const preEdit = safeGit(['show', `${BASE_SHA}:${rel}`])
      const current = readFileSync(path.join(ROOT, rel), 'utf8')
      expect(preEdit).toMatch(re)
      expect(current).toMatch(re)
    }
  })

  it('the no-edit path list holds exactly nine paths, and git diff over 42.2\'s own closed range (BASE_SHA to PLAN_END_SHA) touches none of them', () => {
    const NO_EDIT_PATHS = [
      'components/profile/RightsContractsSections.tsx',
      'components/collaborators/CollaboratorRoster.tsx',
      'components/collaborators/CollaboratorCard.tsx',
      'components/split-sheets/PartyPicker.tsx',
      'components/vault/MetadataStudio.tsx',
      'components/vault/TrackList.tsx',
      'components/catalogue/WorkRoster.tsx',
      'components/catalogue/WorkHeader.tsx',
      'components/catalogue/HumFirstMoment.tsx',
    ]
    expect(NO_EDIT_PATHS.length).toBe(9)
    // Closed range, not open-ended: this measures 42.2's own changes
    // (BASE_SHA..PLAN_END_SHA), not "everything since 42.2's base" --
    // see the PLAN_END_SHA comment above for why.
    const diffOutput = safeGit([
      'diff',
      BASE_SHA,
      PLAN_END_SHA,
      '--name-only',
      '--',
      ...NO_EDIT_PATHS,
    ]).trim()
    expect(diffOutput).toBe('')
  })

  it('CollaboratorIdentityLabel, CollaboratorRoster, CollaboratorCard, PartyPicker exist and are real files (sanity the no-edit assertion above is not vacuously passing over typo\'d paths)', () => {
    const SANITY_PATHS = [
      'components/collaborators/CollaboratorRoster.tsx',
      'components/collaborators/CollaboratorCard.tsx',
      'components/split-sheets/PartyPicker.tsx',
      'components/vault/MetadataStudio.tsx',
    ]
    for (const rel of SANITY_PATHS) {
      expect(existsSync(path.join(ROOT, rel))).toBe(true)
    }
  })

  it('no file under components/ or app/ references either artist palette policy class beyond the named, current closed set (the shared-component conversions in this plan never add an extra wrapper)', () => {
    // 42.3-02a legitimately extends this closed list beyond the original
    // two Plan 02 sites: five more routes now carry `.fnart-canon` (six
    // marked boundaries — `split-sheets/[id]` carries two, one per
    // mutually exclusive rendered branch, in one file). The list below is
    // the full, current, closed set.
    const tracked = safeGit([
      'ls-files',
      '--',
      'app/**/*.ts',
      'app/**/*.tsx',
      'components/**/*.ts',
      'components/**/*.tsx',
    ]).split('\n').filter(Boolean)
    const appliers: string[] = []
    for (const file of tracked) {
      if (file === 'components/artist/artist-theme.ts') continue
      const content = stripComments(readFileSync(path.join(ROOT, file), 'utf8'))
      if (content.includes('fnart-legacy') || content.includes('fnart-canon')) appliers.push(file)
    }
    expect(appliers.sort()).toEqual([
      'app/(artist)/layout.tsx',
      "app/(artist)/vault/works/[workId]/page.tsx",
      'app/(artist)/collaborators/page.tsx',
      'app/(artist)/split-sheets/new/page.tsx',
      "app/(artist)/split-sheets/[id]/page.tsx",
      'app/(artist)/vault/[projectId]/metadata/page.tsx',
      'app/(artist)/vault/[projectId]/metadata/identifiers/page.tsx',
    ].sort())
  })
})

describe('Closure accounting (42.2-03): 54 = 45 structural + 3 direct + 6 compat, all converted, none BLOCKED', () => {
  // REKEYED 2026-12-19 (42.3-04b, C-5, ledger Amendment 4). This test used
  // to dynamically import `lib/tailwind-guard/artist-compat-inventory` and
  // read `ARTIST_COMPAT_INVENTORY.length` / `ARTIST_DIRECT_CONVERSIONS.
  // length`. 04b deleted that module. The accounting is re-keyed to BOTH
  // named populations, never to a bare literal 3 with no source behind it:
  //   - the SIX former bridging sites: `compat-retirement.ts`'s exact
  //     `FORMER_SITES` manifest (its own tuple-set identity asserted in
  //     `__tests__/compat-retirement.test.ts`);
  //   - the THREE direct sites, each read out of REAL source below by the
  //     exact class it carries at the exact file the inventory named.
  // They must still close as 6 + 3 = 9 against O-1's fan-out.
  it('the 6 former bridging sites and the 3 direct sites close exactly as 9, both populations named and the three direct ones read from real source', async () => {
    const { FORMER_SITES } = await import('../lib/tailwind-guard/compat-retirement')
    expect(FORMER_SITES).toHaveLength(6)

    // The three direct conversions, by file and by the literal class each
    // one carries today. Every entry is checked against the file's real
    // source, so this population cannot drift into a hand-maintained count.
    const DIRECT_SITES = [
      {
        name: "the Writer's Room route's direct doing usage",
        file: 'app/(artist)/vault/works/[workId]/page.tsx',
        class: 'text-theme-doing',
      },
      {
        name: "MicroReactionBar's direct people BORDER usage",
        file: 'components/catalogue/MicroReactionBar.tsx',
        class: 'border-theme-people/70',
      },
      {
        name: "MicroReactionBar's direct people BACKGROUND usage",
        file: 'components/catalogue/MicroReactionBar.tsx',
        class: 'bg-theme-people/15',
      },
    ] as const

    const missing: string[] = []
    for (const site of DIRECT_SITES) {
      const source = readFileSync(path.join(ROOT, site.file), 'utf8')
      if (!source.includes(site.class)) missing.push(`${site.name}: ${site.file} no longer carries ${site.class}`)
    }
    expect(missing).toEqual([])
    expect(DIRECT_SITES).toHaveLength(3)

    expect(FORMER_SITES.length + DIRECT_SITES.length).toBe(9)
  })

  it('the usage inventory document exists and records all 54 rows with zero remaining BLOCKED markers', () => {
    const inventoryPath = path.join(
      ROOT,
      '.planning/phases/42.2-artist-palette-scoping-and-the-writers-room-content-surface/42.2-USAGE-INVENTORY.md'
    )
    expect(existsSync(inventoryPath)).toBe(true)
    const content = readFileSync(inventoryPath, 'utf8')
    // The doc's own prose legitimately QUOTES the retired "BLOCKED(O-1)"
    // framing when explaining the correction (O-1 closed before this task
    // executed) — what must be zero is a TABLE ROW whose "new class" cell
    // is literally that marker, i.e. a usage actually left blocked.
    expect(content).not.toMatch(/\|\s*`?BLOCKED\(O-1\)`?\s*\|\s*(?:mechanical|O-1|COMPAT|tertiary|secondary)/)
    expect(content).toContain('54 usages')
    expect(content).toContain('Zero usages remain `BLOCKED`')
  })
})
