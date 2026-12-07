-- Read-only production gate for owner-applied candidate 255.
-- Run against the linked production project BEFORE applying. Every row whose
-- `blocking` is true must have `ok` = true.
--
-- Written 2026-12-05. Nothing like this existed for 255, and two earlier
-- applies in this project failed and rolled back whole for reasons a gate
-- would have caught in seconds (STATE.md: "uuid-ossp in public" and
-- "ALTER ROLE NOSUPERUSER needing superuser"). Check 40 below is the direct
-- descendant of the first of those.

SELECT 10 AS ord, 'Predecessor 254 is registered' AS check_name,
  EXISTS (SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = '254') AS ok,
  true AS blocking,
  'D-21 shipped as 254. If this is false the ledger is not where this slice assumes.' AS detail
UNION ALL
SELECT 20, '255 is NOT yet registered',
  NOT EXISTS (SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = '255'),
  true,
  'A registered 255 means some apply already ran; stop and reconcile before re-running.'
UNION ALL
SELECT 30, 'no later migration has been applied ahead of this slice',
  NOT EXISTS (SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = '256'),
  false,
  'Informational. RELEASED 2026-12-06: C2a no longer holds 256 — Phase 42 does, unapplied. '
  'This check still guards the real hazard: do not renumber on top of an APPLIED 256.'

-- ─── THE EXTENSION CHECK. This is the one that has actually bitten. ────
-- 255 calls extensions.digest(...) in three places. CREATE EXTENSION IF NOT
-- EXISTS ... WITH SCHEMA extensions is a NO-OP when the extension already
-- exists in ANY schema -- the schema clause is ignored. So if pgcrypto lives
-- in public on production, the migration applies clean and then EVERY mint
-- fails with "function extensions.digest(text, text) does not exist", which
-- is a runtime failure after a green apply. The same shape as the uuid-ossp
-- failure recorded in STATE.md.
UNION ALL
SELECT 40, 'extensions.digest(text,text) actually resolves',
  to_regprocedure('extensions.digest(text,text)') IS NOT NULL,
  true,
  'If false: pgcrypto is absent or installed in the wrong schema. Check 41 says which. Do NOT apply until this is true.'
UNION ALL
SELECT 41, 'pgcrypto is installed in the extensions schema',
  EXISTS (
    SELECT 1 FROM pg_extension e
      JOIN pg_namespace n ON n.oid = e.extnamespace
     WHERE e.extname = 'pgcrypto' AND n.nspname = 'extensions'
  ),
  false,
  'Diagnostic for check 40. If pgcrypto exists in another schema, 40 fails and the fix is ALTER EXTENSION pgcrypto SET SCHEMA extensions, run separately and verified before applying 255.'

-- ─── THE APPLY-SESSION ROLE CHECK ─────────────────────────────────────
-- 255's final statement updates split_sheets.all_approved_at, which fires
-- migration 237's BEFORE UPDATE trigger. That trigger raises 42501 unless
-- auth.role() is NULL or 'service_role'. The scratch harness STUBS auth.role()
-- to read a GUC that is unset in a bare session, so it is privileged BY
-- CONSTRUCTION there and the green harness result proves nothing about this.
-- Run it in the session you will actually apply from.
UNION ALL
SELECT 50, 'This session is privileged for the 237 all_approved_at trigger',
  (SELECT auth.role()) IS NULL OR (SELECT auth.role()) = 'service_role',
  true,
  'If false, the backfill raises 42501 and -- now that 255 is wrapped in BEGIN/COMMIT -- the whole migration rolls back. Apply from a session where this is true.'

-- ─── TARGET NAMES ARE FREE (or already correct) ───────────────────────
UNION ALL
SELECT 60, 'The six split_sheet_* RPC names are unused',
  to_regprocedure('public.split_sheet_prepare_mint(uuid,uuid,uuid,jsonb,integer)') IS NULL
    AND to_regprocedure('public.split_sheet_begin_provider_mint(uuid,uuid,uuid,bigint)') IS NULL
    AND to_regprocedure('public.split_sheet_finalize_void(uuid,uuid,uuid,text)') IS NULL,
  false,
  'Informational: CREATE OR REPLACE handles an existing identical signature. A DIFFERENT signature would leave an orphan overload, which is why prepare_mint carries its own DROP FUNCTION in 255.'
UNION ALL
SELECT 61, 'Required relations exist',
  to_regclass('public.esign_mint_claims') IS NOT NULL
    AND to_regclass('public.split_sheets') IS NOT NULL
    AND to_regclass('public.split_sheet_parties') IS NOT NULL
    AND to_regclass('public.esign_envelopes') IS NOT NULL
    AND to_regclass('public.esign_envelope_signers') IS NOT NULL,
  true,
  'All five are written by this migration.'
UNION ALL
SELECT 62, 'Migration 216 functions are present to be re-declared',
  to_regprocedure('public.claim_esign_mint(text,uuid,uuid,uuid,integer)') IS NOT NULL
    AND to_regprocedure('public.release_esign_mint_claim(text,uuid,uuid)') IS NOT NULL
    AND to_regprocedure('public.record_esign_mint_provider(text,uuid,uuid,text,text)') IS NOT NULL,
  true,
  '255 re-declares all three. If any is missing the live shape is not what this slice was written against.'

-- ─── THE 237 TRIGGER IS WHAT WE THINK IT IS ───────────────────────────
UNION ALL
SELECT 70, 'The 237 all_approved_at guard trigger exists',
  EXISTS (
    SELECT 1 FROM pg_trigger t
      JOIN pg_class c ON c.oid = t.tgrelid
     WHERE c.relname = 'split_sheets' AND NOT t.tgisinternal
  ),
  false,
  'Diagnostic. Check 50 is the one that decides whether the backfill can write.'

ORDER BY ord;
