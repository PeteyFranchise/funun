# Artist Invite History and Button State Fix

## Objective

Make successful direct artist invitations visible on the Artist Invites page and restore the
Send invite button's normal visual treatment after a request finishes.

## Scope

- Load existing artist invite records alongside the waiting list for authorized Team Members.
- Render recent invitation lifecycle state without presenting provider acceptance as inbox delivery.
- Refresh invitation history after a direct invite is created or reused.
- Keep the submit button disabled only while a request is in flight; retain native required-email validation.
- Add focused component coverage for invitation history and the empty-form button state.

## Files expected to change

- `app/(admin)/admin/artist-invites/page.tsx`
- `app/api/admin/artist-invites/route.ts`
- `components/admin/ArtistInvitesAdmin.tsx`
- `components/admin/ArtistInvitesAdmin.test.tsx`
- `.planning/quick/261008-artist-invite-history-button/SUMMARY.md`

## Validation plan

- Run the Artist Invites component and API route tests.
- Run TypeScript type checking.
- Run lint on the changed application files.
- Review the focused diff and final repository status without altering unrelated work.

## Risks and coordination notes

- Invitation status is the application lifecycle (`pending`, `accepted`, or `expired`), not an email-provider delivery receipt.
- Existing unrelated working-tree changes belong to other work and must remain untouched.
- No schema migration or production data mutation is required.
