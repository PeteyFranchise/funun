-- ============================================================
-- Funūn - the access log for take share links (H3's audit trail)
--
-- HUMAN-GATED: do not apply from an executor/agent session. The owner must
-- review and apply this explicitly.
--
-- THE REPOSITORY IS PUBLIC. This table's schema, its retention period and
-- its viewer-notice text all land on the public internet the moment this
-- file is committed. Do not put a sample IP, a sample token or sample geo
-- data in this file, in its test, or in any fixture — a value that looks
-- like a placeholder here reads as a real one to anyone who clones the repo.
--
-- D-17 (42-CONTEXT.md) chose the strongest reading of H3's "keep an audit
-- trail": a full access log, a row per open, with timestamp and coarse
-- location. That choice creates four obligations, and this migration is
-- scoped to keep each one as a schema fact:
--
--   1. Coarse location derives from an IP, and IP is personal data — it
--      needs a stated lawful basis and a stated retention period. BOTH ARE
--      OPEN (42-MIGRATION-LEDGER.md "Open assumptions"): the proposed
--      default is 30 days / legitimate interest, and that proposal is
--      recorded below as the owner's to confirm, not ratified here.
--   2. The people logged here are not users and have agreed to nothing —
--      so this table stores no identity at all (obligation 5, below).
--   3. A purge job ships with this migration, not after it — the prune
--      function at the end of this file, modelled on
--      supabase/migrations/125_rate_limit_retention.sql.
--   4. Grants and RLS on this table are stricter than on
--      work_version_share_links around it — see the posture below, copied
--      from supabase/migrations/218_auth_diagnostic_events.sql (218:40-67).
-- ============================================================

BEGIN;

CREATE TABLE public.work_version_share_link_opens (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  share_link_id  UUID NOT NULL REFERENCES public.work_version_share_links(id) ON DELETE CASCADE,
  opened_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  geo_country    TEXT CHECK (geo_country IS NULL OR geo_country ~ '^[A-Z]{2}$'),
  geo_region     TEXT CHECK (geo_region IS NULL OR char_length(geo_region) <= 16)
);

-- geo_country / geo_region: COARSE LOCATION ONLY, and NEVER the IP itself.
-- A two-letter country and an optional short region code, derived at
-- request time from a platform geo header and then discarded — no octet of
-- the originating address is stored anywhere in this row. NULL means "the
-- request carried no usable geo signal," never "somewhere unknown" — that
-- distinction matters because the platform-header availability is
-- unverified (42-RESEARCH.md A3 found zero in-repo usages of any
-- x-vercel-ip-* header), so NULL will be a common and honest value, not an
-- error case. getClientIp() (lib/security/rate-limit.ts:129-141) exists and
-- is used for rate limiting only, never for storage; its documented
-- preference for x-real-ip over the LAST x-forwarded-for hop matters for a
-- limiter key and is irrelevant to this table, which stores no IP in any
-- form.

CREATE INDEX idx_work_version_share_link_opens_link
  ON public.work_version_share_link_opens (share_link_id, opened_at DESC);

ALTER TABLE public.work_version_share_link_opens ENABLE ROW LEVEL SECURITY;

-- This posture is stricter than work_version_share_links around it, and
-- that is deliberate because this table holds personal data. It copies
-- migration 218 (218:40-67) exactly:
--   (a) RLS on, with ZERO policies — not a narrow one, zero. That makes the
--       table unreachable by anon and by authenticated no matter what a
--       future grant says, the same fail-closed structure verified against
--       production for the funun_crate_evidence tables on 2026-11-28.
--   (b) REVOKE at TABLE level from all FOUR roles, including service_role.
--       A column-level REVOKE over an ambient table grant is a no-op
--       (239:66-84, migration 231's post-mortem); a table-level
--       revoke-then-grant has no such shadowing relationship.
--   (c) GRANT back SELECT and INSERT to service_role ONLY — no UPDATE, no
--       DELETE. That is what makes the log append-only and prunable at the
--       same time: deletion happens only through the DEFINER prune
--       function below, which runs as the function owner, not as
--       service_role acting directly on the table.
REVOKE ALL ON TABLE public.work_version_share_link_opens
  FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT ON TABLE public.work_version_share_link_opens TO service_role;

-- D-17 obligation 5, as a schema fact rather than a promise: nothing in
-- this table references auth.users. A room member who opens a share link
-- produces a row carrying a country and a timestamp and no identity, so it
-- is structurally impossible to surface as presence or activity about that
-- member. That is how components/catalogue/WriterRoomPresence.tsx:162's
-- promise ("Creative context only — no keystrokes or productivity
-- tracking") is kept by construction here, not by discipline.

-- The artist's own read (D-17 obligation 4): a second SECURITY DEFINER
-- function, scoped to one work, called by a server component only after
-- resolveWorkAccess() (lib/catalogue/access.ts:112) has already confirmed
-- that caller may see this work. No SELECT policy is added for
-- authenticated on this table for this purpose — that would reopen the
-- table to direct PostgREST and undo point (a) above.
CREATE OR REPLACE FUNCTION public.list_work_version_share_link_opens(p_work_id UUID)
RETURNS TABLE(
  id            UUID,
  share_link_id UUID,
  opened_at     TIMESTAMPTZ,
  geo_country   TEXT,
  geo_region    TEXT
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT o.id, o.share_link_id, o.opened_at, o.geo_country, o.geo_region
  FROM public.work_version_share_link_opens o
  JOIN public.work_version_share_links l ON l.id = o.share_link_id
  WHERE l.work_id = p_work_id
  ORDER BY o.opened_at DESC;
$$;

REVOKE ALL ON FUNCTION public.list_work_version_share_link_opens(UUID)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.list_work_version_share_link_opens(UUID)
  TO service_role;

-- The purge job, shipped with this migration rather than after it
-- (obligation 3). RETENTION_DAYS below is 30, matching
-- auth_diagnostic_events (migration 218), proposed as the default and
-- OWNER-GATED per 42-MIGRATION-LEDGER.md "Open assumptions" §1 — not
-- ratified here. The lawful-basis framing proposed there — legitimate
-- interest in protecting unreleased material — is likewise OWNER-GATED and
-- not ratified here. The interval below and the one named in this
-- paragraph must never drift apart: a comment that disagrees with the SQL
-- is worse than no comment.
--
-- RETENTION: 30 days (proposed default, owner to confirm).
--
-- Uses the batched physical-row-identifier delete shape from
-- cleanup_rate_limit_hits (125:62-88) rather than a plain predicate delete,
-- because this table is unbounded in principle: one call deletes at most
-- p_batch_size rows selected by an ordered LIMIT, so one call cannot lock
-- the table. The calling cron route loops with a bounded batch count,
-- modelled on app/api/cron/cleanup-rate-limits/route.ts:4-30.
CREATE OR REPLACE FUNCTION public.prune_work_version_share_link_opens(
  p_batch_size INT DEFAULT 10000
)
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_deleted INT;
BEGIN
  IF p_batch_size IS NULL OR p_batch_size < 1 OR p_batch_size > 50000 THEN
    RAISE EXCEPTION 'prune batch size must be between 1 and 50000';
  END IF;

  DELETE FROM public.work_version_share_link_opens
  WHERE ctid IN (
    SELECT ctid
    FROM public.work_version_share_link_opens
    WHERE opened_at < now() - interval '30 days'
    ORDER BY opened_at
    LIMIT p_batch_size
  );

  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  RETURN v_deleted;
END;
$$;

REVOKE ALL ON FUNCTION public.prune_work_version_share_link_opens(INT)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.prune_work_version_share_link_opens(INT)
  TO service_role;

COMMENT ON TABLE public.work_version_share_link_opens IS
  'H3''s access log: a row per share-link open, timestamp plus coarse (never IP) location, no reference to auth.users. RLS on with ZERO policies; table-level REVOKE from PUBLIC, anon, authenticated and service_role, then SELECT+INSERT back to service_role only — no UPDATE, no DELETE, so the log is append-only and prunable only through prune_work_version_share_link_opens. RETENTION: 30 days (proposed default, owner to confirm per 42-MIGRATION-LEDGER.md). Lawful basis for deriving coarse location from the request IP: legitimate interest in protecting unreleased material (proposed, owner to confirm).';

COMMENT ON FUNCTION public.prune_work_version_share_link_opens(INT) IS
  'Service-only, batched (physical-row-identifier) deletion of rows older than 30 days, matching the retention period stated on the table comment. The purge job this migration ships with, not after it.';

NOTIFY pgrst, 'reload schema';

COMMIT;

-- ============================================================
-- OWNER-RUN PROBE FOOTER — do not apply this migration, or run these
-- probes, without the owner's explicit approval. Every probe below is
-- read-only against live data created for the probe itself; none mutate
-- schema. Run after APPLY, against a disposable row set.
-- ============================================================
--
-- Setup (not part of the migration — seed one probe row; reuses the 260
-- probe share link):
--   SET ROLE service_role;
--   INSERT INTO public.work_version_share_link_opens (share_link_id)
--   VALUES ('<the 260 probe share_link_id>') RETURNING id;
--
-- MUST-FAIL (4 of 4) — anon and authenticated, SELECT and INSERT, all
-- refused:
--   SET ROLE anon;
--   SELECT * FROM public.work_version_share_link_opens;
--   -- expect: permission denied for table work_version_share_link_opens
--   INSERT INTO public.work_version_share_link_opens (share_link_id)
--     VALUES ('<any uuid>');
--   -- expect: permission denied
--   RESET ROLE;
--   SET ROLE authenticated;
--   SELECT * FROM public.work_version_share_link_opens;
--   -- expect: permission denied
--   INSERT INTO public.work_version_share_link_opens (share_link_id)
--     VALUES ('<any uuid>');
--   -- expect: permission denied
--   RESET ROLE;
--
-- MUST-FAIL, the pair that proves append-only rather than merely
-- asserting it — service_role itself cannot UPDATE or DELETE:
--   SET ROLE service_role;
--   UPDATE public.work_version_share_link_opens SET geo_country = '<any 2-letter code>'
--     WHERE id = '<the probe id>';
--   -- expect: permission denied for table work_version_share_link_opens
--   DELETE FROM public.work_version_share_link_opens WHERE id = '<the probe id>';
--   -- expect: permission denied
--   RESET ROLE;
--
-- MUST-SUCCEED — service_role INSERT of a row with a null country (the
-- common real case given A3):
--   SET ROLE service_role;
--   INSERT INTO public.work_version_share_link_opens (share_link_id)
--     VALUES ('<the 260 probe share_link_id>') RETURNING id;
--   -- expect: one row inserted, geo_country and geo_region both null
--
-- MUST-SUCCEED — service_role SELECT returns rows:
--   SELECT count(*) FROM public.work_version_share_link_opens
--   WHERE share_link_id = '<the 260 probe share_link_id>';
--   -- expect: >= 1
--
-- MUST-SUCCEED — the prune function executes as service_role and returns a
-- count. UPDATE is refused per the append-only probe above, so age a row
-- for this probe by inserting it pre-aged rather than updating one:
--   INSERT INTO public.work_version_share_link_opens
--     (share_link_id, opened_at)
--   VALUES ('<the 260 probe share_link_id>', now() - interval '31 days');
--   SELECT public.prune_work_version_share_link_opens(10000);
--   -- expect: an integer >= 1, and the pre-aged row gone from a follow-up SELECT
--   RESET ROLE;
--
-- MUST-FAIL — authenticated cannot EXECUTE the prune function:
--   SET ROLE authenticated;
--   SELECT public.prune_work_version_share_link_opens(10000);
--   -- expect: permission denied for function prune_work_version_share_link_opens
--   RESET ROLE;
--
-- COLUMN CHECK — confirm the answer, not merely that the statement ran
-- (the migrations 227/230 lesson): no column of this table references
-- auth.users, and no column name suggests an address, an agent, a URL or a
-- token.
--   SELECT a.attname
--   FROM pg_attribute a
--   JOIN pg_class c ON c.oid = a.attrelid
--   JOIN pg_namespace n ON n.oid = c.relnamespace
--   WHERE n.nspname = 'public' AND c.relname = 'work_version_share_link_opens'
--     AND a.attnum > 0 AND NOT a.attisdropped;
--   -- expect columns: id, share_link_id, opened_at, geo_country, geo_region
--   -- — none named ip, user_agent, url, token, email, or referencing
--   -- auth.users anywhere in their FK definitions (confirm no row in
--   -- information_schema.table_constraints/key_column_usage for this table
--   -- points at auth.users).
--
-- Teardown (not part of the migration):
--   DELETE FROM public.work_version_share_link_opens
--   WHERE share_link_id = '<the 260 probe share_link_id>';
-- ============================================================
