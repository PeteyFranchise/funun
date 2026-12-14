import type { Config } from 'tailwindcss'

// ─── Funun design tokens ─────────────────────────────────────────────
// Accent hexes (indigo #818CF8, fuchsia #D946EF, emerald #34D399,
// rose #F43F5E, amber #F59E0B) already match Tailwind's indigo-400 /
// fuchsia-500 / emerald-400 / rose-500 / amber-500, so we only add the
// dark surfaces, lavender text, gradients, hairline borders, and font.
const config: Config = {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // ─── legacy ink key — FROZEN (D-4, 42.1-02) ─────────────────────
        // `ink` means the page ground here and TEXT everywhere else (d9,
        // buyer, admin all use "ink" for text). Redefining this key in
        // place would make the 52 `*-ink` call sites ambiguous or
        // inverted with nothing failing to compile — two of them
        // (FirstSignInWelcome.tsx:51, RightsSetupCompanion.tsx:151) are
        // already black text on a white button; redefining `ink` in
        // place turns that into cream-on-white. The canonical, TEXT
        // meaning of "ink" lives at the namespaced `theme-ink` key
        // below. RETIREMENT GATE: this key is removed when its
        // reachable consumer count reaches zero — that is a PER-SURFACE
        // gate each surface wave owns as it ports off this key, not a
        // single phase's closure gate. 42.2 is one such surface wave: it
        // defines two artist palette policies and, once applied, ports
        // the Writer's Room content surface off this key for its own
        // reachable usages — it deletes no repository-wide definition
        // (scope ruling, "The gate, replaced";
        // __tests__/palette-single-source.test.ts carries the twin of
        // this correction). Never two Tailwind definitions named `ink`
        // with different meanings.
        ink: '#000000', // page background (pure black, neutral ground) — frozen
        card: '#121214', // card / panel surface
        card2: '#161618', // raised surface (nav active, chips, icon tiles)
        lav: '#d4d4d8', // secondary text (neutral grey)
        lavdim: '#8b8b97', // tertiary / muted / inactive nav
        brandindigo: '#818CF8', // legacy brand-gradient start; also overloaded as a general accent
        brandfuchsia: '#D946EF', // legacy brand-gradient end; still used by surviving gradients
        money: '#F59E0B', // money / earnings
        money2: '#F4C77B',
        hair: 'rgba(255,255,255,.08)', // hairline border
        hairstrong: 'rgba(255,255,255,.16)', // emphasis border

        // ─── d9 tokens (42-04, wired 42.1-03) — additive, now canonical ──
        // 1. Temporary fork by decision: Phase 42 applied d9 to the
        //    Writer's Room only. Phase 42.1-03 (this edit) repoints these
        //    seven keys at the canonical channel triplets 42.1-02 declared
        //    in app/globals.css's second `:root` rule, so `bg-d9sf` reads
        //    `--panel-rgb` instead of a literal hex. The `d9`-prefixed
        //    KEY NAMES are still transitional — the rename to the
        //    canonical names (`theme-panel` etc.) is the route-level
        //    port's work, not this wave's. No consumer was migrated here:
        //    the 47 files under components/catalogue/ that write `bg-d9sf`
        //    etc. are untouched, and render the identical colour because
        //    the canonical triplets were declared, by this ruling's own
        //    mapping, to equal the d9 values exactly (42.1-TOKEN-CONTRACT.md §1).
        // 2. Six of the seven are now `var()` references via the
        //    channel-triplet form below — a scoped custom-property block
        //    COULD in principle re-skin one of these utilities if it ever
        //    declared one of the six `--<role>-rgb` names. Verified it does
        //    not, for any of the seven scoped policies
        //    (`lib/tailwind-guard/token-scope.ts`'s classifier, asserted in
        //    `scripts/verify-token-contract.ts`). The legacy keys just
        //    above (`card`, `lav`, `hair`, ...) remain literal hex and
        //    stay immune, unaffected by this edit.
        // 3. Phase 42.1-02 already declared the channel-triplet
        //    (`rgb(var(--x) / <alpha-value>)`) form for the canonical
        //    `theme-*` bridge keys below; this edit applies that same form
        //    to the seven d9 keys so the 371 existing slash-opacity
        //    call sites across app/ and components/ resolve through a
        //    variable. `lib/` stays outside this config's `content` glob,
        //    so any class literal written there never compiles regardless
        //    of this conversion (42.1-RESEARCH.md §3.3).
        // 4. The two-visual-worlds state this comment described under
        //    Phase 42 — the Writer's Room looking like d9 while the rest
        //    of the app does not — is UNCHANGED by this edit: no component
        //    outside components/catalogue/ consumes a d9 key, and no
        //    rendered colour moved anywhere. The remaining D-9 proof chunk
        //    (provisional light seam, five-policy route isolation, status
        //    values at their real surface, inventory movement) is still
        //    outstanding and is not claimed here.
        //
        // The mapping (42.1-TOKEN-CONTRACT.md §1, "d9, ruling's mapping"):
        // d9bg -> ground, d9sf -> panel, d9ink -> ink, d9mu -> ink-2,
        // d9ac -> doing, d9ac2 -> people. Six take the `<alpha-value>`
        // placeholder; `d9hair` takes a FIXED alpha instead, because
        // Tailwind 3 cannot multiply a token's own alpha by a modifier —
        // a placeholder on `d9hair` would make its 247 base-utility
        // consumers fully opaque with no modifier. The replacement is
        // exact, not approximate: `color-mix(in srgb, #ece6da 11%,
        // transparent)` resolves to the canonical ink channels at eleven
        // hundredths, which `rgb(var(--ink-rgb) / 0.11)` states directly
        // (42.1-RESEARCH.md §3.2(b), verified end to end in jsdom 31).
        // Zero source files write a slash modifier on `d9hair` today
        // (verified across tracked files under app/ and components/) —
        // the hazard this closes is prospective, not a live defect.
        d9bg: 'rgb(var(--ground-rgb) / <alpha-value>)',
        d9sf: 'rgb(var(--panel-rgb) / <alpha-value>)',
        d9ink: 'rgb(var(--ink-rgb) / <alpha-value>)',
        d9mu: 'rgb(var(--ink-2-rgb) / <alpha-value>)',
        d9ac: 'rgb(var(--doing-rgb) / <alpha-value>)',
        d9ac2: 'rgb(var(--people-rgb) / <alpha-value>)',
        d9hair: 'rgb(var(--ink-rgb) / 0.11)',

        // ─── theme-* bridge (42.1-02, D-4) — the canonical contract ─────
        // One namespaced key per canonical role declared in app/globals.css's
        // second :root rule (see 42.1-TOKEN-CONTRACT.md §1). Opaque roles use
        // the `<alpha-value>` placeholder (Tailwind substitutes the slash
        // modifier, or defaults to fully opaque with none). Roles that are
        // already translucent by design (the `-bg`/`-line` status triplets,
        // `theme-border-2`, `theme-wave-unplayed`) use a FIXED decimal alpha
        // instead — `<alpha-value>` would make them fully opaque with no
        // modifier, and `color-mix()` cannot take a `/NN` modifier at all
        // (42.1-RESEARCH.md §3.2(b); proved in
        // __tests__/token-contract-bridge.test.ts).
        //
        // `theme-border` (42.2-01, D-6/D-7/D-9): added here because the
        // Writer's Room's two artist palette policies
        // (components/artist/artist-theme.ts) need ONE bridge key whose
        // CHANNEL differs per policy, not merely its alpha. `--border`
        // itself stays a literal at app/globals.css:24, never repointed
        // (D-8; 535 raw consumers) — this key reads the channel instead, and
        // is that channel's only reader today (verified: `--border-rgb`
        // occurs exactly once across app/, components/, lib/, scripts/ and
        // this file — its own declaration at app/globals.css:78). The
        // `var(--border-a, 0.08)` fallback makes `.fnart-legacy` (which sets
        // no `--border-a`) resolve exactly `hair`'s `.08`, while
        // `.fnart-canon` sets `--border-a: 0.11` and a cream `--border-rgb`
        // to resolve exactly `d9hair` — one hairline in the room, not a
        // cream one and a white one. No `<alpha-value>` placeholder, so this
        // key takes no slash modifier, same constraint as `theme-border-2`
        // directly below.
        'theme-border': 'rgb(var(--border-rgb) / var(--border-a, 0.08))',
        'theme-ground': 'rgb(var(--ground-rgb) / <alpha-value>)',
        'theme-panel': 'rgb(var(--panel-rgb) / <alpha-value>)',
        'theme-panel-2': 'rgb(var(--panel-2-rgb) / <alpha-value>)',
        'theme-ink': 'rgb(var(--ink-rgb) / <alpha-value>)',
        'theme-ink-2': 'rgb(var(--ink-2-rgb) / <alpha-value>)',
        'theme-ink-3': 'rgb(var(--ink-3-rgb) / <alpha-value>)',
        'theme-border-2': 'rgb(var(--border-2-rgb) / 0.16)',
        'theme-doing': 'rgb(var(--doing-rgb) / <alpha-value>)',
        'theme-people': 'rgb(var(--people-rgb) / <alpha-value>)',
        'theme-earnings': 'rgb(var(--earnings-rgb) / <alpha-value>)',
        'theme-success-fg': 'rgb(var(--success-rgb) / <alpha-value>)',
        'theme-success-bg': 'rgb(var(--success-rgb) / 0.11)',
        'theme-success-line': 'rgb(var(--success-rgb) / 0.3)',
        'theme-warning-fg': 'rgb(var(--warning-rgb) / <alpha-value>)',
        'theme-warning-bg': 'rgb(var(--warning-rgb) / 0.11)',
        'theme-warning-line': 'rgb(var(--warning-rgb) / 0.3)',
        'theme-danger-fg': 'rgb(var(--danger-fg-rgb) / <alpha-value>)',
        'theme-danger-bg': 'rgb(var(--danger-rgb) / 0.1)',
        'theme-danger-line': 'rgb(var(--danger-rgb) / 0.3)',
        // theme-wave-unplayed (D-11, plan 07): the part of a waveform you
        // have not reached yet — not "muted grey at an alpha." It drifted
        // to two shipped values (35%, 45%) plus a third, written-but-never-
        // rendered one precisely because it was a bare alpha on d9mu that
        // nobody read; this name and this one value expression are the
        // fix. No separate `--wave-unplayed-rgb` triplet exists — the role
        // ALIASES --ink-2-rgb directly (42.1-TOKEN-CONTRACT.md §1), so the
        // alpha is written in exactly this one place.
        //
        // DECLARES NO NEW CUSTOM PROPERTY FOR THIS ROLE, in terms of
        // CONSUMER COUNT, not style: a `--wave-unplayed` derived whole
        // colour already exists in app/globals.css's second :root rule
        // (Wave 1, 42.1-02, part of the uniform 20-role pattern), but THIS
        // key never reads it — it reads `--ink-2-rgb` directly, the same
        // way `theme-success-bg` reads `--success-rgb` directly rather
        // than `var(--success-bg)`. That :root declaration has zero raw-CSS
        // consumers today, same as all 20 roles pending 42.2/42.3 surface
        // absorption (42.1-TOKEN-CONTRACT.md §5) — not a mistake unique to
        // this role, and not grown by this plan, which adds zero new
        // `var(--wave-unplayed)` consumers (verified in
        // __tests__/wave-unplayed-role.test.ts).
        'theme-wave-unplayed': 'rgb(var(--ink-2-rgb) / 0.45)',

        // ─── artist-compat-* (42.2 D-14) — a BOUNDED, TEMPORARY migration ──
        // adapter, not a third palette and not a canonical role. Ruling:
        // .planning/reviews/CODEX-RESPONSE-261214-shared-component-accent-
        // conflict.md. Named `artist-compat-*` (not `theme-compat-*`) on
        // purpose — these are NOT part of the `theme-*` canonical contract
        // above; they exist only so the four shared components named in
        // `lib/tailwind-guard/artist-compat-inventory.ts` can keep rendering
        // their historical `brandindigo` value for an unported caller while
        // rendering the real canonical accent for a ported one, with NO
        // prop telling the component which. The names carry `compat` so no
        // reader mistakes either for a canonical role — never call these
        // `theme-doing`/`theme-people`, and never name either brandindigo.
        //
        // Each reads its OWN channel (`--artist-compat-doing-rgb` /
        // `--artist-compat-people-rgb`), with a FALLBACK to the real
        // canonical channel — same two-argument `var(--x, var(--y))` shape
        // `theme-border` above already uses for `--border-a`, so this is a
        // proven-to-compile pattern, not a new one. NEITHER channel is
        // declared at `:root` (that would make it a root-level ALIAS of
        // `--doing-rgb`/`--people-rgb`, which `__tests__/token-inventory-
        // classify.test.ts` asserts root channel definitions never are —
        // deliberately: the fallback belongs in the Tailwind KEY, not in a
        // third declaration site). The two artist palette policies
        // (components/artist/artist-theme.ts) are the ONLY place either
        // channel is ever declared: `.fnart-legacy` sets the literal
        // historical `brandindigo` triplet; `.fnart-canon` sets a var
        // reference to the real accent channel. Everywhere else — no
        // policy at all, or a policy whose declaration was removed — the
        // fallback resolves the real canonical channel directly, because
        // `--doing-rgb`/`--people-rgb` themselves ARE literal root
        // declarations (never aliases). Both take `<alpha-value>`, same as
        // `theme-doing`/`theme-people`, because the recorded inventory's
        // usages include slash-modified forms (`/20`, `/5`, `/70`, `/15`).
        //
        // RETIREMENT (D-14's own condition, restated here so this file does
        // not drift from it): this pair may exist only while at least one
        // named shared component in the inventory has both a canonical-
        // policy caller and a legacy-policy caller. When every reachable
        // artist caller is canonical, replace `artist-compat-doing`/
        // `artist-compat-people` with `theme-doing`/`theme-people` at every
        // call site, delete both channels from artist-theme.ts, and delete
        // these two keys.
        'artist-compat-doing': 'rgb(var(--artist-compat-doing-rgb, var(--doing-rgb)) / <alpha-value>)',
        'artist-compat-people': 'rgb(var(--artist-compat-people-rgb, var(--people-rgb)) / <alpha-value>)',
      },
      backgroundImage: {
        grad: 'linear-gradient(105deg,#818CF8 0%,#D946EF 100%)',
        'grad-money': 'linear-gradient(105deg,#F4C77B 0%,#F59E0B 100%)',
        'nav-rail': 'linear-gradient(180deg,#0d0c1c 0%,#09080f 100%)',
      },
      fontFamily: {
        // Mirrors the body stack in app/globals.css: one generated family per
        // Inter subset, latin first (see app/layout.tsx).
        sans: [
          'var(--font-sans)',
          'var(--font-sans-latin-ext)',
          'var(--font-sans-vietnamese)',
          'var(--font-sans-greek)',
          'var(--font-sans-greek-ext)',
          'var(--font-sans-cyrillic)',
          'var(--font-sans-cyrillic-ext)',
          'system-ui',
          'sans-serif',
        ],
        // d9 fonts (42-04): point at the CSS variables declared in
        // app/layout.tsx. D-26 — Instrument Serif is the display face,
        // Instrument Sans is the body face at 15.5px / 1.55.
        d9serif: ['var(--font-d9-serif)', 'Georgia', 'serif'],
        d9sans: [
          'var(--font-d9-sans)',
          '-apple-system',
          'Segoe UI',
          'Roboto',
          'Helvetica',
          'Arial',
          'sans-serif',
        ],
      },
      boxShadow: {
        cta: '0 12px 30px -10px rgba(217,70,239,.5)',
      },
      borderRadius: {
        card: '18px',
      },
    },
  },
  plugins: [],
}

export default config
