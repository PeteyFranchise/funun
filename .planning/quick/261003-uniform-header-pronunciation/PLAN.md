# Uniform Header Pronunciation

## Objective

Show the approved phonetic pronunciation `(fuh-NOON)` beside the Funūn wordmark in every primary brand header, including the anonymous marketing homepage at narrow and wide viewport widths.

## Scope

- Preserve the marketing header's existing wording and make it visible at all responsive widths.
- Introduce one reusable React pronunciation component so app headers do not drift in wording.
- Add the pronunciation beside the wordmark in the Member/workspace navigation, buyer navigation, public help header, and public release-player header.
- Preserve collapsed navigation behavior: a collapsed single-letter mark does not gain extra copy.
- Add focused tests for the shared component and the static marketing artifact contract.

## Files Expected To Change

- `components/brand/BrandPronunciation.tsx`
- `components/brand/BrandPronunciation.test.tsx`
- `components/nav/ArtistNav.tsx`
- `components/nav/WorkspaceNav.tsx`
- `components/buyer/BuyerTopNav.tsx`
- `app/(auth)/AuthBanner.tsx`
- `app/help/page.tsx`
- `app/r/[projectId]/page.tsx`
- `assets/marketing/landing.html`
- `private/bench/marketing.html` (gitignored local generation source)
- `scripts/marketing-assets.ts`
- `assets/marketing/manifest.json`
- `scripts/marketing-artifact.test.ts`

## Validation Plan

- Run the focused Jest tests for the brand component and marketing artifact.
- Run TypeScript checking.
- Confirm the marketing artifact still has the pronunciation adjacent to the header wordmark and no responsive rule hides it.
- Review the final diff and repository status without touching unrelated user files.

## Risks And Coordination Notes

- The committed marketing artifact is generated from a private, gitignored bench source. Update that local source, advance its frozen hash/line-count contract, and regenerate the committed artifact rather than hand-editing generated HTML.
- Existing untracked review/todo documents are unrelated and will remain untouched.
