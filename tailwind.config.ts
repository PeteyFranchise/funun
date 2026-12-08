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
        ink: '#000000', // page background (pure black, neutral ground)
        card: '#121214', // card / panel surface
        card2: '#161618', // raised surface (nav active, chips, icon tiles)
        lav: '#d4d4d8', // secondary text (neutral grey)
        lavdim: '#8b8b97', // tertiary / muted / inactive nav
        brandindigo: '#818CF8', // gradient start
        brandfuchsia: '#D946EF', // gradient end
        money: '#F59E0B', // money / earnings
        money2: '#F4C77B',
        hair: 'rgba(255,255,255,.08)', // hairline border
        hairstrong: 'rgba(255,255,255,.16)', // emphasis border

        // ─── d9 tokens (42-04) — additive, temporary fork ───────────────
        // 1. Temporary fork by decision: Phase 42 applies d9 to the
        //    Writer's Room only; Phase 42.1 ports it app-wide and these
        //    `d9`-prefixed names are renamed to the canonical ones.
        // 2. The colours above (`card`, `lav`, `hair`, ...) are literal
        //    hex, not `var()` references, so a scoped custom-property
        //    block cannot re-skin an existing utility — that is why these
        //    are new names rather than an override of the existing keys.
        // 3. Phase 42.1 converts the theme to the `rgb(var(--x) /
        //    <alpha-value>)` channel-triplet form, because 356 existing
        //    slash-opacity usages across app/ and components/ depend on
        //    it; these d9 literals are not yet in that form. `lib/` is
        //    outside this config's `content` glob below, so any
        //    slash-opacity (or other Tailwind) class literal written in
        //    `lib/` never compiles regardless of this conversion — see
        //    the 2026-12-08 Playbook markdown-components fix, which moved
        //    the one `lib/` file that rendered JSX with Tailwind classes
        //    into `components/` rather than widening this glob.
        // 4. Accepted consequence (see
        //    .planning/deliberations/2026-12-05-d9-becomes-the-app-palette.md):
        //    between 42 and 42.1 the Writer's Room looks like d9 and the
        //    rest of the app does not. That two-visual-worlds state is
        //    accepted as a transition — if 42.1 slips, the split becomes
        //    permanent by default.
        d9bg: '#0e0d0b',
        d9sf: '#1a1815',
        d9ink: '#ece6da',
        d9mu: '#8a8273',
        d9ac: '#ff9a3c',
        d9ac2: '#3cc8ff',
        d9hair: 'color-mix(in srgb, #ece6da 11%, transparent)',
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
        // d9 radii (42-04, D-28): the 22px signature radius and the 4px
        // tail corner. The signature is a large radius with exactly one
        // 4px corner acting as the tail, applied to bubbles and to the
        // composer so the composer reads as part of the conversation.
        d9r: '22px',
        d9sq: '4px',
      },
    },
  },
  plugins: [],
}

export default config
