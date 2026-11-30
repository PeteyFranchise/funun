# Uniform Header Pronunciation — Summary

## What Changed

- Added a shared `BrandPronunciation` component whose approved copy is exactly `(fuh-NOON)`.
- Reused it in the authentication banner, Member navigation, organization-workspace navigation, buyer navigation, public Help header, and public release-player header.
- Preserved the compact Member navigation behavior: its collapsed `F` mark remains intentionally copy-free.
- Kept the marketing homepage's existing pronunciation beside the wordmark and removed the narrow-screen rule that hid it.
- Updated the frozen private marketing source contract and regenerated the committed marketing artifact.
- Added focused tests for the shared React component and the marketing header's desktop/mobile contract.

## Validation Run

- `npx jest --runInBand --runTestsByPath components/brand/BrandPronunciation.test.tsx scripts/marketing-artifact.test.ts` — passed, 108 tests.
- `npm run typecheck` — passed.
- `npm run marketing:verify` — passed.
- Targeted ESLint over all changed TypeScript/TSX files with the repository's legacy-config flag — passed with zero warnings.
- `git diff --check` — passed.
- Regenerated `assets/marketing/landing.html`; the only rendered-artifact delta is removal of the mobile-only pronunciation hide rule.

## Remaining Risks Or Follow-Ups

- No browser screenshot pass was required for this copy-level change; responsive behavior is protected by the artifact assertion and existing flex layouts.
- The marketing source remains intentionally gitignored under `private/bench/`; its new SHA-256 and line count are recorded in the committed builder contract and manifest.
- Unrelated untracked review/todo documents were not modified.
