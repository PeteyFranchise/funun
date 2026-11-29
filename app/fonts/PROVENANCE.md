# Font Provenance — Inter (SIL Open Font License)

Vendored so `next build` never depends on Google being reachable. The
`next/font/google` loader fetches the font over the network *at build time*
and, when that fetch fails, throws inside the loader and fails the whole
build:

```
An error occurred in `next/font`.
TypeError: Cannot read properties of null (reading '1')
  at node_modules/next/dist/compiled/@next/font/dist/google/loader.js:122:78
```

That hit twice on 2026-11-29 within about three hours, on two unrelated and
otherwise healthy PRs (#215, #219), each needing a manual redeploy gated on
an in-person passkey prompt. `npm run build` is deliberately not part of
CI's `validate` job, so this only ever surfaced on Vercel — as a red check
on a green PR, which trains people to ignore a failing check.

Consumed once, by `app/layout.tsx`, via `next/font/local`.

## The files

Seven subset slices of **Inter v20**, each a variable font with a single
`wght` axis (min 100 / default 400 / max 900), family name `Inter`. Google
did the subsetting upstream; nothing was modified here.

| File | Bytes | SHA256 | Subset |
|---|---|---|---|
| `inter-latin.woff2` | 48432 | `c940764593d0fe5d596be327ca7558855e018039fb78509aa21921fd3644c3e4` | latin |
| `inter-latin-ext.woff2` | 85272 | `a28eb6d3ccb534ae0c94ca999371df024aab60b08c3c8a5720ee9e32fa0faaa2` | latin-ext |
| `inter-vietnamese.woff2` | 10280 | `8db00ff46c67b22cda8bed865acf7077651cac8d2841d5b40980556b48961931` | vietnamese |
| `inter-greek.woff2` | 19044 | `46dd4cdca58c26ae87cc6927657bf83b2e8abfc39ffd0ab176e301a8d28d22bf` | greek |
| `inter-greek-ext.woff2` | 11272 | `a2e2c783ca6f9c20486e81e72a279203e86730bbf8f01ff6a5ee9dbd09e1c271` | greek-ext |
| `inter-cyrillic.woff2` | 18744 | `aebf2ab4a4ce6810d73c1ac7be7cafb4e5ec4cee2d6db5fb3e09691747ec4bd6` | cyrillic |
| `inter-cyrillic-ext.woff2` | 25844 | `fccca918fea40089dacadc7045861314d1a6bc91f1f323cc1eeb22ebcdb321b5` | cyrillic-ext |

- **Retrieved:** 2026-11-29
- **Source:** `https://fonts.gstatic.com/s/inter/v20/UcC73FwrK3iLTeHuS_nVMrMxCp50SjIa<slice>.woff2`,
  the URLs in the `css2` API response for
  `?family=Inter:wght@100..900&display=swap` fetched with a current browser
  user agent. Per-slice suffixes: latin `1ZL7W0Q5nw`, latin-ext
  `25L7W0Q5n-wU`, vietnamese `2pL7W0Q5n-wU`, greek `1pL7W0Q5n-wU`, greek-ext
  `2ZL7W0Q5n-wU`, cyrillic `0ZL7W0Q5n-wU`, cyrillic-ext `2JL7W0Q5n-wU`.
- **Modification statement:** Unmodified copies of what Google serves.
  Inter's OFL declares no Reserved Font Name, so a subset legitimately keeps
  the family name `Inter`.

### These are the same bytes the build used to fetch — measured, not assumed

The previous `next/font/google` build was run and its emitted font assets
kept, then each file above was SHA256-compared against both that output and
a fresh download from gstatic. All seven matched on both sides. So this is
not a lookalike build of Inter at a different version or subsetting — it is
byte-for-byte what the loader was downloading on 2026-11-29.

`public/marketing/fonts/` was deliberately **not** reused as the import
source, even though its `inter-400.woff2` is byte-identical to
`inter-latin.woff2` here: `scripts/marketing-assets.ts` can overwrite that
directory from `private/bench/fonts` (a gitignored path absent from a fresh
clone), and all six `inter-<weight>.woff2` files there are identical copies
of this one variable font — so the weight in each of those filenames is not
a fact about its bytes.

## What the swap preserves

Verified by diffing the generated `@font-face` CSS of a build before and
after.

- **Subsets.** The old build shipped **all seven** subsets, not just latin —
  `subsets: ['latin']` governed which slice gets a `<link rel=preload>`, not
  which ones ship. All seven are vendored, each with the exact
  `unicode-range` Google declared, so no script loses Inter. This matters
  concretely: **`ū` (U+016B) is in latin-ext, not latin** — it is in the
  product name *Funūn*, 251 occurrences across 128 source files — so a
  latin-only vendoring would have dropped the brand name to a system
  fallback on every page.
- **Preload.** latin only (`preload: false` on the other six), matching the
  `-s.p.woff2` vs `-s.woff2` split in the old build's output. The other six
  are still fetched only when a page contains their codepoints.
- **Weights.** `['400','500','600','700','800','900']` → `weight: '400 900'`
  per face. Inter is a variable font, so the old six static weights already
  resolved to one file per subset; the range reproduces them. Declared
  narrower than the file's own 100-900 axis on purpose, so a weight below
  400 still resolves to 400 as it did when no lighter face existed. Nothing
  requests one today — the only weight classes in use are `font-normal`
  (400), `medium`, `semibold`, `bold`, `extrabold`, `black`.
- **`display: 'swap'`** and the `--font-sans` variable — unchanged, so
  `tailwind.config.ts` and `app/globals.css` keep resolving through the same
  variable and **no component changed**. The six extra subsets add six more
  variables to those two font stacks; latin stays first so the codepoints
  present in more than one slice (combining marks U+0304, U+0308, U+0329)
  still resolve to latin.

### The one measured difference

The generated metric-adjusted Arial fallback face shifts slightly, because
it is now computed from the variable file's own metrics rather than
`next/font/google`'s metrics table for Inter:

| | ascent-override | descent-override | line-gap | size-adjust |
|---|---|---|---|---|
| before | 90.44% | 22.52% | 0.00% | 107.12% |
| after | 89.79% | 22.36% | 0.00% | 107.89% |

This face is only used for the moment before the webfont loads (and for
codepoints no slice covers). A 0.77pp `size-adjust` change is a sub-pixel
difference in that pre-swap frame; it does not affect text once Inter is
loaded. `adjustFontFallback` is left on for latin alone so exactly one such
face is generated, as before.

Unchanged either way: `→` (U+2192), `←` (U+2190), `✓` (U+2713), `✕`
(U+2715) and `⋯` (U+22EF) appear in the UI but fall outside every Inter
subset's `unicode-range`, so they rendered from a system fallback before and
still do.

## License

`app/fonts/OFL.txt` (SIL Open Font License 1.1) is committed alongside the
fonts as the license's first condition requires. Sourced from
https://raw.githubusercontent.com/google/fonts/main/ofl/inter/OFL.txt
(SHA256 `5b9321a4298cfeb6b34354164a1c3afc3db114569984c502b9b35d988fd58c57`),
copyright line `Copyright 2020 The Inter Project Authors
(https://github.com/rsms/inter)`. The OFL grants permission to "use, study,
copy, merge, embed, modify, redistribute, and sell" — self-hosting is
explicitly permitted, and the font declares no Reserved Font Name.

Separate from `assets/fonts/OFL.txt`, which carries the Noto Project's
copyright line and covers the PDF renderer's Noto Sans.

## Why not assets/fonts/ or public/

`next.config.mjs` bundles `./assets/fonts/**` into every `app/api/**`
serverless function so the PDF renderer can resolve them at runtime; a
browser font has no business in those bundles. `next/font/local` resolves
`src` relative to the importing file and emits content-hashed, immutably
cached static assets with the preload link handled for us — so co-locating
with the single importer under `app/fonts/` is both the Next.js convention
and the smaller deploy.
