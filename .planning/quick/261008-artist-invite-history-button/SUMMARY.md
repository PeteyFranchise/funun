# Artist Invite History and Button State Fix Summary

## What changed

- The Artist Invites page now loads artist invitation records as well as waiting-list records.
- A separate Invitation history section shows each invite's email, source, age and lifecycle state.
- Pending invitations whose token date has passed are presented as expired.
- Invitation history refreshes after a direct invite is created, rotated or reused.
- The Send invite button is disabled only while the request is running, so it returns to its full
  gradient after the form clears; the required email input still provides native empty-submit validation.
- The waiting-list area now has its own heading and description so it is not confused with sent invitations.

## Validation run

- `npm test -- --runInBand components/admin/ArtistInvitesAdmin.test.tsx app/api/admin/artist-invites/route.test.ts`
  - 2 suites passed; 14 tests passed.
- `npm run typecheck`
  - Passed.
- `ESLINT_USE_FLAT_CONFIG=false npx eslint 'app/(admin)/admin/artist-invites/page.tsx' app/api/admin/artist-invites/route.ts components/admin/ArtistInvitesAdmin.tsx components/admin/ArtistInvitesAdmin.test.tsx --max-warnings=0`
  - Passed with only the repository's existing ESLint configuration deprecation notice.

## Remaining risks or follow-ups

- The displayed state is Funūn's invitation lifecycle, not Resend inbox-delivery telemetry.
- No deployment was performed as part of this fix.
