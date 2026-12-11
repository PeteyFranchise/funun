---
created: 2026-12-10T00:00:00Z
title: Nested, unthemed .fnbl wrapper ignores the buyer theme cookie ("white island")
area: buyer-theming
files:
  - app/sync/catalog/page.tsx:67
  - components/buyer/CatalogBrowserLight.tsx:551
---

## Status (2026-12-10) — named during 42.1-04 (Wave 3), not fixed

Found and characterised while building the five-policy route-isolation proof
(`scripts/verify-token-contract.ts`, Group H — "a known buyer defect" check), and first
recorded as a live defect in `42.1-CONTEXT.md`'s rediscuss corrections ("three `.fnbl`
sites ignoring the buyer theme cookie, two of them nested inside the dark shell").

**The defect:** `app/sync/catalog/page.tsx:67` renders `<CatalogBrowserLight isPublic
.../>` on the anonymous/public branch with no `embedded` prop. `CatalogBrowserLight.tsx:551`
then renders its own nested `<div className={embedded ? undefined : 'fnbl'}>` — a SECOND
`.fnbl` wrapper, with no `data-theme` attribute of its own. Since `.fnbl`'s base rule (no
attribute) IS the light-token set, this nested wrapper resolves LIGHT regardless of what
theme the OUTER `app/sync/layout.tsx` wrapper carries from the reader's cookie
(`readBuyerTheme`). A buyer who has opted into dark sees a light "island" inside the public
catalogue view.

**Verified, resolved value (not just classified):** `scripts/verify-token-contract.ts`'s
Group H reproduces this directly — an outer `.fnbl[data-theme="dark"]` containing a nested,
unthemed `.fnbl` resolves `--ink` to `rgb(36, 26, 77)` (the LIGHT value) regardless of the
outer dark attribute.

**Why not fixed in 42.1:** D-2 preserves buyer theming BEHAVIOUR as independent policy;
42.1 is contract reconciliation only, and its scope fence is explicit that no file under
`app/` or `components/` is touched. This is also the ONE path (the anonymous/public
catalogue) where `CatalogBrowserLight` renders non-embedded — the staff/member branch at
`app/sync/catalog/page.tsx:101` passes `embedded` and is unaffected.

## Fix shape (for whoever picks this up)

Either (a) pass the resolved theme down to `CatalogBrowserLight` and have its own nested
wrapper carry the same `data-theme` attribute as the outer layout wrapper, or (b) always
render `CatalogBrowserLight`'s public branch as `embedded` and let the one real `.fnbl`
wrapper (from `app/sync/layout.tsx`) be the only themed boundary. Either requires editing
`components/buyer/CatalogBrowserLight.tsx` and/or `app/sync/catalog/page.tsx` — out of
scope for 42.1's token-architecture-only wave.
