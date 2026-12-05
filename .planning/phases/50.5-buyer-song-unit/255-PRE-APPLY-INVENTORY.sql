-- Read-only INVENTORY to run alongside 255-PRE-APPLY-GATE.sql.
-- Not pass/fail: these are the numbers the gate cannot judge for you, and the
-- rows you must look at before applying.
--
-- Written 2026-12-05. The review that prompted this asked for production
-- counts the scratch harness cannot supply -- it seeds its own data, so its
-- green result says nothing about how much work the backfill does here.

-- 1. How much work the all_approved_at backfill will actually do.
--    This is the final statement in 255 and the one with no bound. If the
--    third number is large, apply in a quiet window.
SELECT 'split_sheets total' AS metric, count(*)::text AS value FROM public.split_sheets
UNION ALL
SELECT 'with a non-null all_approved_at', count(*)::text
  FROM public.split_sheets WHERE all_approved_at IS NOT NULL
UNION ALL
SELECT 'rows the backfill WILL clear', count(*)::text
  FROM public.split_sheets s
 WHERE s.all_approved_at IS NOT NULL
   AND (
     NOT EXISTS (SELECT 1 FROM public.split_sheet_parties p WHERE p.split_sheet_id = s.id)
     OR EXISTS (SELECT 1 FROM public.split_sheet_parties p
                 WHERE p.split_sheet_id = s.id AND p.approval_status <> 'approved')
   );

-- 2. Existing mint claims, by shape. Every split_sheet row here gets tagged
--    'legacy_provider_pending' by 255's claim backfill, which makes it
--    NON-reclaimable by age. Any row with a NULL provider_request_id is one
--    whose DocuSeal outcome is unknown, and after the apply it needs a human
--    rather than time. Resolve these FIRST if you can.
SELECT instrument_kind,
       coalesce(claim_state, '(null)') AS claim_state,
       (provider_request_id IS NOT NULL) AS has_provider_id,
       count(*) AS rows,
       min(claimed_at) AS oldest,
       max(claimed_at) AS newest
  FROM public.esign_mint_claims
 GROUP BY 1, 2, 3
 ORDER BY 1, 2, 3;

-- 3. The individual claims that will become human-only after the apply.
--    For each, check the DocuSeal dashboard before applying: the sheet UUID
--    is in the uploaded filename as split-sheet-<subject_id>.pdf.
SELECT instrument_kind, subject_id, actor_user_id, claimed_at,
       now() - claimed_at AS age, provider_request_id, claim_state
  FROM public.esign_mint_claims
 WHERE instrument_kind = 'split_sheet'
   AND provider_request_id IS NULL
 ORDER BY claimed_at;

-- 4. Is anything holding a lock on the two tables 255 takes ACCESS EXCLUSIVE
--    on? A non-empty result means the apply will wait, and with lock_timeout
--    at 5s it will fail fast and roll back. Prefer an empty result.
SELECT l.pid, a.state, a.wait_event_type, now() - a.xact_start AS xact_age,
       c.relname, l.mode, l.granted,
       left(a.query, 120) AS query
  FROM pg_locks l
  JOIN pg_class c ON c.oid = l.relation
  LEFT JOIN pg_stat_activity a ON a.pid = l.pid
 WHERE c.relname IN ('esign_mint_claims', 'split_sheets', 'split_sheet_parties')
   AND l.pid <> pg_backend_pid()
 ORDER BY xact_age DESC NULLS LAST;
