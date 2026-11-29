import type { Metadata } from 'next'
import localFont from 'next/font/local'
import './globals.css'

// ─── Inter, self-hosted ─────────────────────────────────────────────────
// `next/font/google` fetches the font from Google *during `next build`* and
// fails the whole build when that fetch fails. That hit twice on
// 2026-11-29 within about three hours, on two unrelated and otherwise
// healthy PRs (#215, #219), each needing a manual redeploy gated on an
// in-person passkey prompt. `npm run build` is deliberately outside CI's
// validate job, so it only ever surfaced on Vercel — a red check on a
// green PR, which trains people to ignore a failing check.
//
// These are the exact files that loader was downloading: each one's SHA256
// was matched against both the previous build's own output and what gstatic
// serves today. Inter on Google Fonts is a variable font, so one file per
// subset covers the whole 400-900 range the six static weights used to ask
// for. See app/fonts/PROVENANCE.md for per-file URL, SHA256 and licence.
//
// One `localFont()` call per subset, because `declarations` applies to the
// whole call and each subset needs its own `unicode-range`. Listing all
// seven reproduces the previous face set exactly, so no script loses Inter:
// `ū` (U+016B, in *Funūn* itself, 251 occurrences across 128 files) lives in
// latin-ext, not latin.
//
// Only latin is preloaded, matching what the google loader did with
// `subsets: ['latin']` — that option governed preloading, not which subsets
// shipped. The rest are fetched by the browser only when a page actually
// contains their codepoints, which is what `unicode-range` is for.
//
// `adjustFontFallback` stays on for latin alone so exactly one metric-
// adjusted Arial fallback face is generated, as before.

const interLatin = localFont({
  src: './fonts/inter-latin.woff2',
  weight: '400 900',
  display: 'swap',
  variable: '--font-sans',
  declarations: [
    {
      prop: 'unicode-range',
      value:
        'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD',
    },
  ],
})

const interLatinExt = localFont({
  src: './fonts/inter-latin-ext.woff2',
  weight: '400 900',
  display: 'swap',
  variable: '--font-sans-latin-ext',
  preload: false,
  adjustFontFallback: false,
  declarations: [
    {
      prop: 'unicode-range',
      value:
        'U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF',
    },
  ],
})

const interVietnamese = localFont({
  src: './fonts/inter-vietnamese.woff2',
  weight: '400 900',
  display: 'swap',
  variable: '--font-sans-vietnamese',
  preload: false,
  adjustFontFallback: false,
  declarations: [
    {
      prop: 'unicode-range',
      value:
        'U+0102-0103, U+0110-0111, U+0128-0129, U+0168-0169, U+01A0-01A1, U+01AF-01B0, U+0300-0301, U+0303-0304, U+0308-0309, U+0323, U+0329, U+1EA0-1EF9, U+20AB',
    },
  ],
})

const interGreek = localFont({
  src: './fonts/inter-greek.woff2',
  weight: '400 900',
  display: 'swap',
  variable: '--font-sans-greek',
  preload: false,
  adjustFontFallback: false,
  declarations: [
    {
      prop: 'unicode-range',
      value: 'U+0370-0377, U+037A-037F, U+0384-038A, U+038C, U+038E-03A1, U+03A3-03FF',
    },
  ],
})

const interGreekExt = localFont({
  src: './fonts/inter-greek-ext.woff2',
  weight: '400 900',
  display: 'swap',
  variable: '--font-sans-greek-ext',
  preload: false,
  adjustFontFallback: false,
  declarations: [{ prop: 'unicode-range', value: 'U+1F00-1FFF' }],
})

const interCyrillic = localFont({
  src: './fonts/inter-cyrillic.woff2',
  weight: '400 900',
  display: 'swap',
  variable: '--font-sans-cyrillic',
  preload: false,
  adjustFontFallback: false,
  declarations: [
    { prop: 'unicode-range', value: 'U+0301, U+0400-045F, U+0490-0491, U+04B0-04B1, U+2116' },
  ],
})

const interCyrillicExt = localFont({
  src: './fonts/inter-cyrillic-ext.woff2',
  weight: '400 900',
  display: 'swap',
  variable: '--font-sans-cyrillic-ext',
  preload: false,
  adjustFontFallback: false,
  declarations: [
    {
      prop: 'unicode-range',
      value: 'U+0460-052F, U+1C80-1C8A, U+20B4, U+2DE0-2DFF, U+A640-A69F, U+FE2E-FE2F',
    },
  ],
})

// Each subset is its own generated family, so precedence is the font-stack
// order in globals.css / tailwind.config.ts rather than CSS cascade order.
// latin is listed first there, which keeps the codepoints that appear in
// more than one slice (the combining marks U+0304, U+0308, U+0329) resolving
// to latin exactly as they did before — and they are slices of one font, so
// the glyph is the same either way.
const fontVariables = [
  interLatin,
  interLatinExt,
  interVietnamese,
  interGreek,
  interGreekExt,
  interCyrillic,
  interCyrillicExt,
]
  .map(font => font.variable)
  .join(' ')

export const metadata: Metadata = {
  title: 'Funūn',
  description: 'Where songs get written and the rights get recorded — Writer’s Room, Sound Vault, split sheets and registrations in one place.',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={fontVariables}>
      <body>{children}</body>
    </html>
  )
}
