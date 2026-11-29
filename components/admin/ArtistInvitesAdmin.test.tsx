import { renderToStaticMarkup } from 'react-dom/server'
import { ArtistInvitesAdmin } from './ArtistInvitesAdmin'

describe('ArtistInvitesAdmin', () => {
  it('gives every Team Member a one-person artist invite form', () => {
    const markup = renderToStaticMarkup(
      <ArtistInvitesAdmin initialWaitlist={[]} initialInvites={[]} isLeadership={false} />
    )

    expect(markup).toContain('Invite one artist')
    expect(markup).toContain('Artist name')
    expect(markup).toContain('type="email"')
    expect(markup).toContain('Send invite')
    expect(markup).not.toContain('type="submit" disabled=""')
    expect(markup).not.toContain('Reopen &amp; notify waitlist')
  })

  it('keeps the direct invite form separate from the leadership-only broadcast', () => {
    const markup = renderToStaticMarkup(
      <ArtistInvitesAdmin initialWaitlist={[]} initialInvites={[]} isLeadership />
    )

    expect(markup).toContain('Invite one artist')
    expect(markup).toContain('Reopen &amp; notify waitlist')
  })

  it('shows recent invitation lifecycle state separately from the waiting list', () => {
    const markup = renderToStaticMarkup(
      <ArtistInvitesAdmin
        initialWaitlist={[]}
        initialInvites={[
          {
            id: 'invite-1',
            email: 'artist@example.com',
            status: 'pending',
            source: 'staff',
            invited_by_user_id: 'staff-1',
            accepted_at: null,
            token_expires_at: '2999-01-01T00:00:00.000Z',
            created_at: new Date().toISOString(),
          },
        ]}
        isLeadership={false}
      />
    )

    expect(markup).toContain('Invitation history')
    expect(markup).toContain('artist@example.com')
    expect(markup).toContain('Direct invite')
    expect(markup).toContain('pending')
    expect(markup).toContain('Waiting list')
    expect(markup).toContain('No one on the waiting list yet')
  })
})
