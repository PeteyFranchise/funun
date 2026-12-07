-- ============================================================
-- Funūn — Writer's Room share links
-- Migration 262: remove coarse-location collection from the share-link
--                access log, and repair the live comments that assert a
--                lawful basis nobody ratified.
--
-- HUMAN-GATED. Do not apply from an agent. The project owner runs
-- `supabase db push` after reviewing this file.
--
-- Migration A of two. B (the parent-prune function) is separate on
-- purpose: these are independent policy changes, and if B fails this one
-- still stands as a complete privacy correction.
-- ============================================================

BEGIN;

-- ═══ WHY ═════════════════════════════════════════════════════════════════
--
-- D-36, owner-routed to an external review on 2026-12-06. The review was
-- asked which lawful basis to record for `geo_country` / `geo_region` and
-- answered that NONE is available yet, because the necessity limb fails:
--
--   * Migration 261's own table comment states the basis as "legitimate
--     interest in protecting unreleased material". The product
--     justification actually discussed was showing an artist where their
--     song was opened. Those are DIFFERENT PURPOSES, and a lawful basis
--     attaches to a purpose. Nobody noticed the mismatch for a week.
--   * No application reader for `list_work_version_share_link_opens()`
--     exists. Without a reader, storing coarse location advances no stated
--     interest, so it cannot be necessary for one.
--   * The columns may be NULL in practice anyway (42-RESEARCH A3 found
--     zero in-repo usages of any `x-vercel-ip-*` header). That is NOT a
--     lawful basis. Data being absent sometimes does not license
--     collecting it when present.
--
-- Consent was considered and REFUSED, not deferred: gating playback on a
-- geo prompt makes the consent unfree, and it adds withdrawal and
-- record-keeping duties for a field nothing reads.
--
-- The table currently holds ZERO rows and no mint route exists, so nothing
-- is lost. Should a reader, a documented purpose, a completed
-- legitimate-interests assessment and a privacy notice all arrive later,
-- the columns can return under their own review.

-- ═══ (1) the dependent function must go FIRST ════════════════════════════
--
-- `list_work_version_share_link_opens(UUID)` names both geo columns in its
-- RETURNS TABLE clause (261:96-113), so the columns cannot be dropped out
-- from under it. CREATE OR REPLACE cannot change a function's return type
-- — PostgreSQL rejects it — so this is a DROP and a fresh CREATE, not a
-- replace. Dropping first also means a failed apply cannot leave a
-- function whose declared shape disagrees with its table.
DROP FUNCTION IF EXISTS public.list_work_version_share_link_opens(UUID);

-- ═══ (2) the columns ═════════════════════════════════════════════════════
ALTER TABLE public.work_version_share_link_opens
  DROP COLUMN IF EXISTS geo_country,
  DROP COLUMN IF EXISTS geo_region;

-- ═══ (3) the function, recreated at its smaller shape ════════════════════
--
-- Every security property of 261's version is preserved EXACTLY: SECURITY
-- DEFINER, the empty search_path, schema-qualified relations, the revoke
-- from every role including service_role, and the single grant back to
-- service_role. The ONLY change is that two columns are gone from the
-- return type and the select list.
--
-- No SELECT policy is added for `authenticated` here, and none should be:
-- that would reopen the table to direct PostgREST and undo the
-- zero-policy RLS posture this log depends on.
CREATE FUNCTION public.list_work_version_share_link_opens(p_work_id UUID)
RETURNS TABLE(
  id            UUID,
  share_link_id UUID,
  opened_at     TIMESTAMPTZ
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT o.id, o.share_link_id, o.opened_at
  FROM public.work_version_share_link_opens o
  JOIN public.work_version_share_links l ON l.id = o.share_link_id
  WHERE l.work_id = p_work_id
  ORDER BY o.opened_at DESC;
$$;

REVOKE ALL ON FUNCTION public.list_work_version_share_link_opens(UUID)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.list_work_version_share_link_opens(UUID)
  TO service_role;

-- ═══ (4) repair the live comments ════════════════════════════════════════
--
-- 261's installed COMMENT ON TABLE makes three claims that are now wrong.
-- Migration 261 is APPLIED, so it is not edited; the claims are repaired
-- FORWARD, the way 256 repaired 239's guard text.
--
--   1. "RETENTION: 30 days (proposed default, owner to confirm)" — STALE.
--      The owner confirmed 30 days on 2026-12-06 and signed off personally.
--   2. "Lawful basis ... legitimate interest ... (proposed, owner to
--      confirm)" — NEVER ESTABLISHED, and now moot: the columns are gone.
--      A legal conclusion does not belong in a schema comment regardless;
--      the governance record is the place for it.
--   3. "append-only and prunable only through prune_...()" — TOO ABSOLUTE.
--      The table owner retains UPDATE/DELETE, as on every Postgres table,
--      and a parent-link deletion cascades. "Append-only" is a statement
--      about the APPLICATION's grants, not an immutability guarantee.
COMMENT ON TABLE public.work_version_share_link_opens IS
  'H3''s access log: one row per share-link open, carrying a timestamp and NOTHING ELSE about the opener. No IP in any form, no user agent, no referrer, no reference to auth.users, and as of migration 262 no coarse location either -- the geo_country/geo_region columns were removed because no reader existed, so their collection could not be necessary for any stated purpose (D-36). RLS is on with ZERO policies; the table is REVOKEd from PUBLIC, anon, authenticated and service_role, then SELECT+INSERT only is granted back to service_role. APPEND-ONLY IS A STATEMENT ABOUT THE APPLICATION, NOT AN IMMUTABILITY GUARANTEE: the table owner retains UPDATE/DELETE as on any Postgres table, and deleting a parent row in work_version_share_links cascades to these rows. Retention is 30 days after opened_at, OWNER-CONFIRMED 2026-12-06, and prune_work_version_share_link_opens() is its only executable authority -- no other code path may carry a second copy of that period. A row here carries no direct member identity and MUST NEVER be joined to member identity for presence or productivity monitoring; note this is a narrower claim than "structurally incapable of attribution", because a one-to-one share link plus an exact timestamp can still imply a recipient to whoever sent it.';

COMMENT ON FUNCTION public.list_work_version_share_link_opens(UUID) IS
  'The artist''s own read of the access log for one work (D-17 obligation 4). SECURITY DEFINER with an empty search_path, service-role execute only, called by a server component ONLY after resolveWorkAccess() has already confirmed the caller may see this work -- it performs no access check of its own. Recreated at a smaller return type by migration 262, which removed geo_country and geo_region; CREATE OR REPLACE cannot change a return type, so this is a fresh CREATE and any future column change to the returned shape needs the same DROP-and-CREATE treatment.';

COMMIT;

-- ─── OWNER-RUN BEHAVIORAL VERIFICATION ────────────────────────────────────
--
-- Ask whether the thing is GONE, not whether the statement ran. Both arms,
-- not refusals alone.
--
--   A1  MUST RETURN ZERO ROWS -- the columns are actually gone:
--         SELECT column_name FROM information_schema.columns
--          WHERE table_schema = 'public'
--            AND table_name = 'work_version_share_link_opens'
--            AND column_name IN ('geo_country','geo_region');
--
--   A2  MUST RETURN THREE ROWS, and no geo -- the function's new shape,
--       read from the catalogue rather than from this file:
--         SELECT p.proname, pg_get_function_result(p.oid)
--           FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
--          WHERE n.nspname = 'public'
--            AND p.proname = 'list_work_version_share_link_opens';
--       Confirm the result type names id, share_link_id and opened_at only.
--
--   A3  MUST SUCCEED (the positive control) -- the function still runs and
--       still returns rows for a work that has opens, or zero rows cleanly
--       for one that does not:
--         SELECT * FROM public.list_work_version_share_link_opens(
--           (SELECT id FROM public.works LIMIT 1));
--       A refusals-only pass would not prove the recreate worked.
--
--   A4  MUST SHOW service_role ONLY -- execute privilege did not widen in
--       the DROP/CREATE. Use a LEFT JOIN and COALESCE the grantee name:
--       aclexplode represents a PUBLIC grant as OID 0, which has no
--       pg_roles row, so an inner join would make a wide-open grant
--       INVISIBLE and this probe would pass while being wrong:
--         SELECT COALESCE(r.rolname, 'PUBLIC') AS grantee, a.privilege_type
--           FROM pg_proc p
--           JOIN pg_namespace n ON n.oid = p.pronamespace
--           CROSS JOIN LATERAL aclexplode(p.proacl) a
--           LEFT JOIN pg_roles r ON r.oid = a.grantee
--          WHERE n.nspname = 'public'
--            AND p.proname = 'list_work_version_share_link_opens';
--       Expect the owner plus service_role. Any PUBLIC, anon or
--       authenticated row is a FAILURE.
--
--   A5  CLAIM CHECK, not a privilege check -- read the live comment back
--       out of the catalogue and confirm it no longer asserts a lawful
--       basis or "owner to confirm":
--         SELECT obj_description('public.work_version_share_link_opens'::regclass);
