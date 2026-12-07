-- ============================================================
-- Funūn — Writer's Room share links
-- Migration 263: the parent-prune function for work_version_share_links.
--
-- HUMAN-GATED. Do not apply from an agent. The project owner runs
-- `supabase db push` after reviewing this file.
--
-- Migration B of two. A (262) removed coarse location. These are kept
-- separate deliberately: independent policy changes, and if THIS one
-- fails, 262 still stands as a complete privacy correction.
-- ============================================================

BEGIN;

-- ═══ THE RULE, AND WHY IT IS SHAPED THIS WAY ═════════════════════════════
--
-- A dead share link should not accumulate forever: the row carries
-- `created_by`, a real auth.users FK, which makes it MORE identifying than
-- anything in the access log. But deleting it on expiry alone would
-- cascade-delete the open rows beneath it (261:37, ON DELETE CASCADE) and
-- silently turn a 30-day audit window into "history vanishes the moment
-- the link expires."
--
-- So the condition is not a second retention period. It is a DEPENDENCY:
-- delete a terminal parent only once nothing references it.
--
--   terminal  = revoked_at IS NOT NULL OR expires_at <= now()
--   unreferenced = NOT EXISTS (any row in work_version_share_link_opens)
--
-- The effect: a parent survives at least until its last open has aged out
-- under the child prune's 30 days, and a never-opened link is collected
-- promptly after it dies. ONE executable retention period exists in this
-- database and it lives in prune_work_version_share_link_opens(). THIS
-- FUNCTION DELIBERATELY CONTAINS NO INTERVAL. If you find yourself adding
-- one here, the design has been misunderstood.
--
-- CRON ORDER IS LOAD-BEARING: prune opens FIRST, parents SECOND. If a
-- bounded child run leaves old opens behind, NOT EXISTS simply keeps their
-- parents until the next pass. Reversing the order does not corrupt
-- anything, but it wastes a cycle.
--
-- ═══ THE DEPENDENCY THAT IS INVISIBLE IN THIS SQL ════════════════════════
--
-- This design terminates ONLY because a dead link cannot accrue new opens.
-- If resolve_work_version_share_link() were ever loosened to accept an
-- expired or revoked token, NOT EXISTS could never settle and links would
-- accumulate forever -- option 1 by accident, with no error anywhere.
--
-- That the resolver refuses is VERIFIED, not assumed: on 2026-12-06 it was
-- called against production with three minted hashes inside a rolled-back
-- transaction, and revoked, expired and never-issued all returned
-- [P0001] share_link_unavailable with distinct_payloads = 1.
--
-- A SECOND, NARROWER RACE the probe does NOT cover, which binds the mint
-- route that does not exist yet: request A resolves a live link, the
-- transaction ends and releases its row lock, the link then expires, this
-- prune deletes the parent, and A finally inserts its open against a
-- vanished FK. Therefore the future route MUST insert the open BEFORE
-- minting or returning a signed URL, treat a foreign-key violation as
-- share_link_unavailable, and never return playback after logging failed.
-- A route that mints first and logs afterward is incorrect. Performing
-- resolution and logging in one transaction is equally acceptable.

CREATE OR REPLACE FUNCTION public.prune_work_version_share_links(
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
  -- Bounded, and bounded LOUDLY. A null or absurd batch size is a caller
  -- bug; failing closed beats quietly deleting far more than intended.
  IF p_batch_size IS NULL OR p_batch_size < 1 OR p_batch_size > 50000 THEN
    RAISE EXCEPTION 'prune batch size must be between 1 and 50000'
      USING ERRCODE = '22023';
  END IF;

  WITH candidates AS (
    SELECT l.id
    FROM public.work_version_share_links l
    WHERE (l.revoked_at IS NOT NULL OR l.expires_at <= now())
      AND NOT EXISTS (
        SELECT 1
        FROM public.work_version_share_link_opens o
        WHERE o.share_link_id = l.id
      )
    ORDER BY l.expires_at, l.id
    FOR UPDATE SKIP LOCKED
    LIMIT p_batch_size
  )
  DELETE FROM public.work_version_share_links l
  USING candidates c
  WHERE l.id = c.id
    -- Rechecked INSIDE the delete, not only in the CTE. Between the
    -- candidate scan and the delete, a concurrent open could land on a
    -- link that was terminal-but-unreferenced a moment ago. SKIP LOCKED
    -- keeps two workers off the same rows; it does not stop an inserter.
    AND NOT EXISTS (
      SELECT 1
      FROM public.work_version_share_link_opens o
      WHERE o.share_link_id = l.id
    );

  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  RETURN v_deleted;
END;
$$;

REVOKE ALL ON FUNCTION public.prune_work_version_share_links(INT)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.prune_work_version_share_links(INT)
  TO service_role;

COMMENT ON FUNCTION public.prune_work_version_share_links(INT) IS
  'Batched deletion of share links that are terminal (revoked or expired) AND have no remaining rows in work_version_share_link_opens. CARRIES NO RETENTION INTERVAL BY DESIGN: prune_work_version_share_link_opens() owns the only executable retention period in this database (30 days after opened_at, owner-confirmed 2026-12-06), and this function inherits it as a dependency rather than as a second copy that could drift. Never delete a parent merely because it expired -- work_version_share_link_opens.share_link_id is ON DELETE CASCADE, so that would erase retained audit history early. The cron must prune opens FIRST and parents SECOND. TERMINATION DEPENDS ON A FACT THIS SQL DOES NOT SHOW: resolve_work_version_share_link() refuses revoked, expired and never-issued tokens identically (verified against production 2026-12-06, distinct_payloads = 1), so a dead link cannot accrue new opens; loosening that resolver would make NOT EXISTS unsettleable and break this function silently. The future mint route must insert its open BEFORE returning a signed URL and treat a foreign-key violation as share_link_unavailable, because a link can expire and be pruned between resolution and logging.';

COMMIT;

-- ─── OWNER-RUN BEHAVIORAL VERIFICATION ────────────────────────────────────
--
-- Run inside a ROLLED-BACK transaction. Check every must-SUCCEED arm as
-- carefully as every must-FAIL one; a refusals-only result is not a pass.
--
--   B1  MUST RETAIN -- a live link with no opens is NOT deleted
--       (expires_at in the future, revoked_at null).
--
--   B2  MUST RETAIN -- an EXPIRED link that still has an open row.
--       This is the cascade guard. If this one deletes, audit history is
--       being erased early and the function is wrong.
--
--   B3  MUST RETAIN -- a REVOKED link that still has an open row.
--
--   B4  MUST DELETE -- a terminal link with NO opens. The positive
--       control. Without it the other three prove only that nothing
--       happens, which an empty function would also satisfy.
--
--   B5  MUST BECOME ELIGIBLE -- take B2's row, delete its last open (as
--       the 30-day child prune eventually would), rerun, and confirm the
--       parent is now collected. This proves the two functions compose.
--
--   B6  MUST FAIL 22023 -- p_batch_size of 0, -1, NULL and 50001 each
--       raise. Confirm the error code, not just that it threw.
--
--   B7  MUST HONOUR THE LIMIT -- with N terminal unreferenced links and a
--       batch size of 1, exactly one row is deleted and the return value
--       is 1.
--
--   B8  MUST SHOW service_role ONLY -- execute privilege. LEFT JOIN
--       pg_roles and COALESCE the grantee to 'PUBLIC': aclexplode gives a
--       PUBLIC grant OID 0, which has no pg_roles row, so an inner join
--       would hide a wide-open grant and this probe would pass while
--       being wrong:
--         SELECT COALESCE(r.rolname,'PUBLIC') AS grantee, a.privilege_type
--           FROM pg_proc p
--           JOIN pg_namespace n ON n.oid = p.pronamespace
--           CROSS JOIN LATERAL aclexplode(p.proacl) a
--           LEFT JOIN pg_roles r ON r.oid = a.grantee
--          WHERE n.nspname = 'public'
--            AND p.proname = 'prune_work_version_share_links';
--
--   B9  RESOLVER STILL REFUSES -- re-run 42-08's oracle probe and confirm
--       revoked, expired and never-issued still return
--       [P0001] share_link_unavailable identically. This function's
--       termination depends on it, and nothing else in the schema will
--       notice if it changes.
