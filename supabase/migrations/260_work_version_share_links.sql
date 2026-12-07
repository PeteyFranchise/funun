-- ============================================================
-- Funūn - take share links for the Writer's Room (anonymous playback)
--
-- HUMAN-GATED: do not apply from an executor/agent session. The owner must
-- review and apply this explicitly.
--
-- ROADMAP.md risk register H3 states the remedy verbatim: "Scope every link
-- to one version and permission, store only a token hash, enforce
-- expiry/revocation on every request, issue a short-lived signed playback
-- URL only after validation, separate streaming from download, keep an
-- audit trail." D-13 through D-17 (42-CONTEXT.md) answer each clause:
--
--   D-13: anonymous playback, no sign-in — a share token holder is a limited
--         guest context (per the account vocabulary), never a Member.
--   D-14: stream only, never the file, in this phase.
--   D-15: 7-day default expiry; the sharer picks 1, 7 or 30 days.
--   D-16: live links surface in a collapsed Takes-tab section.
--   D-17: the audit trail is a full access log — migration 261.
--
-- There is NO storage-tier backstop for this path. buildVersionPath()
-- (lib/catalogue/audio-mime.ts:126-133) returns `{workId}/{versionId}.{ext}`
-- with deliberately no owner-id prefix, and its own comment records that
-- migration 004's storage.objects policies check the first folder segment
-- against the caller's auth id — so those policies never match a
-- work-version path. resolve_work_version_share_link below, called only by
-- the service role from a server component that then mints a short-lived
-- signed URL, is the entire gate. Nothing in storage RLS helps here.
-- ============================================================

BEGIN;

-- A composite FK needs a matching unique key on the referenced side.
-- work_versions_id_work_id_key already exists (migration 224, for
-- work_version_pins), so this table reuses it rather than re-adding it.
CREATE TABLE public.work_version_share_links (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  work_id     UUID NOT NULL,
  version_id  UUID NOT NULL,
  -- A base64url token of 32 random bytes is not 64 hex characters. This
  -- length CHECK is a security control, not hygiene: it makes a
  -- plaintext-token leak into this column structurally visible, because the
  -- plaintext the sharer receives can never satisfy it.
  token_hash  TEXT NOT NULL UNIQUE CHECK (char_length(token_hash) = 64),
  created_by  UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  expires_at  TIMESTAMPTZ NOT NULL,
  revoked_at  TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- Composite, not two independent keys: a link whose version belongs to
  -- some OTHER work is incoherent, and separate FKs to works(id) and
  -- work_versions(id) would each pass while permitting exactly that — the
  -- same reasoning work_version_pins uses (224:382-391), and here the
  -- incoherence is a cross-work information-disclosure bug, not merely a
  -- data-integrity one.
  CONSTRAINT work_version_share_links_version_in_work
    FOREIGN KEY (version_id, work_id)
    REFERENCES public.work_versions (id, work_id) ON DELETE CASCADE
);

-- Deliberately absent, and the reason is label integrity in each case —
-- state it here so a later reader does not restore any of the three:
--
--   claimed_by / claimed_at — idea_share_links (169:48-60) is a claim-to-join
--     RPC: lock the row, reject a second claimant, insert an idea_members
--     row. D-13 is anonymous playback, anyone with the link, no sign-in. A
--     single-use claim column on a link meant for "anyone with the link" is
--     a name asserting single use while the data would permit many.
--
--   permission — D-14 is stream-only, exactly one permission. A column with
--     exactly one legal value invites a second value nobody designed.
--
--   any membership grant — the resolver below grants nothing and writes
--     nothing to work_members. A share-token holder is a limited guest
--     context, not a Member; this table must never become a second way to
--     join a room.

CREATE INDEX idx_work_version_share_links_owner
  ON public.work_version_share_links (created_by, created_at DESC);

-- D-16's live-links section: active (not revoked) links for a work, ordered
-- by how soon they expire.
CREATE INDEX idx_work_version_share_links_live
  ON public.work_version_share_links (work_id, expires_at)
  WHERE revoked_at IS NULL;

ALTER TABLE public.work_version_share_links ENABLE ROW LEVEL SECURITY;

-- Sharer-only, matching idea_share_links_select (169:181-183). Nobody else
-- may read a link row directly — the resolver below is how an anonymous
-- holder of the plaintext token gets anywhere, and it runs as service_role.
CREATE POLICY work_version_share_links_select
  ON public.work_version_share_links FOR SELECT TO authenticated
  USING (created_by = auth.uid());

REVOKE ALL ON public.work_version_share_links FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.work_version_share_links TO authenticated;

-- The sharer creates and revokes their own links through a service-role
-- route (not direct PostgREST INSERT/DELETE), matching the posture above:
-- authenticated gets SELECT only, so creation and revocation both validate
-- work access server-side before touching this table.

CREATE OR REPLACE FUNCTION public.resolve_work_version_share_link(p_token_hash TEXT)
RETURNS TABLE(
  share_link_id UUID,
  work_id       UUID,
  version_id    UUID,
  audio_path    TEXT,
  audio_ext     TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  link_row public.work_version_share_links%ROWTYPE;
BEGIN
  SELECT * INTO link_row FROM public.work_version_share_links
  WHERE token_hash = p_token_hash FOR UPDATE;

  -- One identical error for all three refusal classes: absent, revoked, and
  -- expired. A revoked link, an expired link and a never-existing link must
  -- be indistinguishable to the caller — the same 404-over-403 rule as
  -- app/api/works/[workId]/notes/[eventId]/route.ts:60-63 ("a row in
  -- another work is indistinguishable from a missing one — never confirm
  -- the existence of an entry the caller can't see"). Three different
  -- messages here would be a token-enumeration oracle.
  IF link_row.id IS NULL
     OR link_row.revoked_at IS NOT NULL
     OR link_row.expires_at <= now()
  THEN
    RAISE EXCEPTION 'share_link_unavailable' USING ERRCODE = 'P0001';
  END IF;

  -- Re-check the composite scope at read time, not only at write time: join
  -- back to work_versions on both columns so a row that the FK permitted at
  -- insert time but that has since diverged (it cannot, by the FK, but the
  -- join re-states the invariant rather than trusting the link row alone)
  -- is still re-verified before any path reaches the caller.
  RETURN QUERY
  SELECT link_row.id, link_row.work_id, link_row.version_id,
         wv.audio_path, wv.audio_ext
  FROM public.work_versions wv
  WHERE wv.id = link_row.version_id AND wv.work_id = link_row.work_id;
END;
$$;

REVOKE ALL ON FUNCTION public.resolve_work_version_share_link(TEXT)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.resolve_work_version_share_link(TEXT)
  TO service_role;

COMMENT ON TABLE public.work_version_share_links IS
  'Anonymous-playback links scoped to exactly one work_version by a composite FK. No claim column, no permission column, no membership grant: a token holder is a limited guest context, never a Member. There is no storage-tier backstop (lib/catalogue/audio-mime.ts:126-133) — resolve_work_version_share_link plus the server-side signed-URL mint are the only gate.';

COMMENT ON FUNCTION public.resolve_work_version_share_link(TEXT) IS
  'Service-only, row-locked token resolver. Raises one identical error for an absent, a revoked, and an expired link so the three are indistinguishable to the caller. Grants nothing: no membership insert, no claim, no permission write.';

NOTIFY pgrst, 'reload schema';

COMMIT;

-- ============================================================
-- OWNER-RUN PROBE FOOTER — do not apply this migration, or run these
-- probes, without the owner's explicit approval. Every probe below is
-- read-only against live data created for the probe itself; none mutate
-- schema. Run after APPLY, against a disposable row set.
-- ============================================================
--
-- Setup (not part of the migration — run manually to seed a probe link):
--   INSERT INTO public.work_version_share_links
--     (work_id, version_id, token_hash, created_by, expires_at)
--   VALUES ('<a real work_id>', '<its own version_id>', repeat('a', 64),
--           '<a real auth.users id>', now() + interval '7 days')
--   RETURNING id;
--
-- MUST-FAIL (1 of 3) — anon cannot call the resolver:
--   SET ROLE anon;
--   SELECT * FROM public.resolve_work_version_share_link(repeat('a', 64));
--   -- expect: permission denied for function resolve_work_version_share_link
--   RESET ROLE;
--
-- MUST-FAIL (2 of 3) — authenticated (even the sharer) cannot call it:
--   SET ROLE authenticated;
--   SELECT * FROM public.resolve_work_version_share_link(repeat('a', 64));
--   -- expect: permission denied, identical class to the anon probe above
--   RESET ROLE;
--
-- MUST-SUCCEED — service_role calls it with a live token and gets one row:
--   SET ROLE service_role;
--   SELECT * FROM public.resolve_work_version_share_link(repeat('a', 64));
--   -- expect: exactly one row, matching the seeded work_id/version_id
--
-- MUST-FAIL, paired, proving indistinguishability — compare three error
-- payloads under service_role: a revoked hash, an expired hash, and a hash
-- that was never issued. All three SQLSTATEs and messages must be identical:
--   UPDATE public.work_version_share_links SET revoked_at = now()
--     WHERE token_hash = repeat('a', 64);
--   SELECT * FROM public.resolve_work_version_share_link(repeat('a', 64));
--   -- capture the error text, then:
--   -- (separately, with a fresh row) set expires_at in the past and repeat
--   -- (separately) call with repeat('z', 64), never inserted, and repeat
--   -- all three error texts must read: share_link_unavailable
--
-- MUST-FAIL — a cross-work insert is refused by the composite FK:
--   INSERT INTO public.work_version_share_links
--     (work_id, version_id, token_hash, created_by, expires_at)
--   VALUES ('<some OTHER work_id>', '<a version_id belonging to a DIFFERENT
--            work>', repeat('b', 64), '<a real auth.users id>',
--           now() + interval '7 days');
--   -- expect: violates foreign key constraint
--     "work_version_share_links_version_in_work"
--
-- MUST-SUCCEED / MUST-FAIL pair — RLS on the table itself:
--   SET ROLE authenticated; SET request.jwt.claims.sub = '<the sharer id>';
--   SELECT * FROM public.work_version_share_links WHERE id = '<the probe id>';
--   -- expect: one row (the sharer's own link)
--   SET request.jwt.claims.sub = '<a different member id>';
--   SELECT * FROM public.work_version_share_links WHERE id = '<the probe id>';
--   -- expect: zero rows
--   RESET ROLE;
--
-- Teardown (not part of the migration):
--   DELETE FROM public.work_version_share_links WHERE token_hash IN
--     (repeat('a', 64), repeat('b', 64), repeat('z', 64));
-- ============================================================
