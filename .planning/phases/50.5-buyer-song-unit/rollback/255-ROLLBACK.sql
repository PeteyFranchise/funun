-- ============================================================
-- ROLLBACK for migration 255 (the pre-C2a split-sheet RPC slice)
--
-- NOT A MIGRATION. Deliberately outside supabase/migrations/ so that
-- `supabase db push` can never apply it. Run it by hand, against the linked
-- production project, only on an explicit owner decision.
--
-- Written 2026-12-05 as part of the 255 apply preflight, because no rollback
-- path existed for a migration that re-declares three functions the live
-- product depends on.
--
-- ─── WHAT THIS DOES ────────────────────────────────────────────────────
--
-- 1. RESTORES migration 216's bodies for the three functions 255 re-declared.
--    Their text below was EXTRACTED PROGRAMMATICALLY from
--    supabase/migrations/216_atomic_esign_mint_claims.sql at origin/main, not
--    retyped. That matters: a retyped predicate is a known failure mode in
--    this repo, and 216's file is checksum-pinned so it is the authority.
-- 2. DROPS the seven functions 255 introduced.
-- 3. LEAVES the added columns in place. See the note below.
--
-- ─── WHAT THIS CANNOT UNDO, AND YOU MUST READ THIS FIRST ───────────────
--
-- (a) THE all_approved_at BACKFILL IS IRREVERSIBLE. 255's final statement
--     sets split_sheets.all_approved_at = NULL for every sheet with a
--     non-approved party or no parties at all. It records nothing about what
--     it cleared, so this rollback cannot restore those timestamps. They were
--     stale by definition -- the column asserted a consensus the party rows
--     contradicted -- so losing them loses no true fact. But if anything has
--     since come to depend on a value that was cleared, it stays cleared.
--
-- (b) DROPPING THE COLUMNS WOULD RE-OPEN THE DEFECT 255 EXISTS TO CLOSE,
--     which is why this file does not drop them. Removing claim_state
--     restores 216's semantics exactly -- including 216's age-based reclaim,
--     which would then free any stranded claim whose DocuSeal call may
--     already have created a submission, and a retry would create a second
--     one. That is the Critical. Leaving the columns is inert once the
--     functions are 216's again, because 216's bodies never read them.
--
--     If you have a reason to drop them anyway, the statements are at the
--     bottom of this file, commented out, with the consequence restated. That
--     is a decision to make deliberately, not a cleanup step.
--
-- (c) Any claim row already carrying claim_state = 'provider_in_flight' or
--     'legacy_provider_pending' with a NULL provider_request_id becomes
--     age-reclaimable the moment 216's claim_esign_mint is restored. INVENTORY
--     THOSE FIRST -- the query is in 255-PRE-APPLY-GATE.sql -- and resolve
--     them against the DocuSeal dashboard before running this.
-- ============================================================

BEGIN;

SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '120s';

-- ─── 1. Drop the seven functions migration 255 introduced ──────────────
-- IF EXISTS so a partial rollback can be re-run safely.
DROP FUNCTION IF EXISTS public.split_sheet_approve_or_counter;
DROP FUNCTION IF EXISTS public.split_sheet_send_for_approval;
DROP FUNCTION IF EXISTS public.split_sheet_prepare_mint;
DROP FUNCTION IF EXISTS public.split_sheet_begin_provider_mint;
DROP FUNCTION IF EXISTS public.split_sheet_finalize_mint;
DROP FUNCTION IF EXISTS public.split_sheet_finalize_void;
DROP FUNCTION IF EXISTS public.release_esign_mint_claim_unsent;

-- ─── 2. Restore migration 216's bodies, verbatim ───────────────────────
-- Extracted from 216 at origin/main. Do not hand-edit these three blocks; if
-- 216 ever changes, regenerate this file from it instead.

-- ── claim_esign_mint (from migration 216) ──
CREATE OR REPLACE FUNCTION public.claim_esign_mint(
  p_instrument_kind TEXT,
  p_subject_id UUID,
  p_actor_user_id UUID,
  p_claim_token UUID,
  p_lease_seconds INTEGER DEFAULT 900
)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_claim public.esign_mint_claims%ROWTYPE;
BEGIN
  IF p_instrument_kind NOT IN ('split_sheet', 'blanket_agreement')
     OR p_subject_id IS NULL OR p_actor_user_id IS NULL OR p_claim_token IS NULL THEN
    RAISE EXCEPTION 'valid instrument, subject, actor, and claim token are required';
  END IF;
  IF p_lease_seconds < 60 OR p_lease_seconds > 1800 THEN
    RAISE EXCEPTION 'claim lease must be between 60 and 1800 seconds';
  END IF;

  IF p_instrument_kind = 'split_sheet' THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.split_sheets
      WHERE id = p_subject_id AND initiator_user_id = p_actor_user_id
        AND status IN ('approved', 'draft')
    ) THEN RETURN 'not_eligible'; END IF;
    IF EXISTS (
      SELECT 1 FROM public.esign_envelopes
      WHERE split_sheet_id = p_subject_id AND status IN ('pending', 'completing', 'completed')
    ) THEN RETURN 'existing'; END IF;
  ELSE
    IF p_subject_id <> p_actor_user_id THEN RETURN 'not_eligible'; END IF;
    IF EXISTS (
      SELECT 1 FROM public.vault_documents
      WHERE user_id = p_subject_id AND type = 'blanket_agreement'
        AND status IN ('pending', 'signed', 'verified')
    ) THEN RETURN 'existing'; END IF;
  END IF;

  INSERT INTO public.esign_mint_claims (
    instrument_kind, subject_id, actor_user_id, claim_token, claimed_at
  ) VALUES (
    p_instrument_kind, p_subject_id, p_actor_user_id, p_claim_token, NOW()
  ) ON CONFLICT (instrument_kind, subject_id) DO NOTHING;
  IF FOUND THEN RETURN 'claimed'; END IF;

  SELECT * INTO v_claim
  FROM public.esign_mint_claims
  WHERE instrument_kind = p_instrument_kind AND subject_id = p_subject_id
  FOR UPDATE;

  -- Once a provider id exists, automatic retries stay blocked until a
  -- reconciliation worker or operator attaches/voids that provider object.
  IF v_claim.provider_request_id IS NOT NULL THEN RETURN 'reconcile'; END IF;
  IF v_claim.claimed_at >= NOW() - make_interval(secs => p_lease_seconds) THEN RETURN 'busy'; END IF;

  UPDATE public.esign_mint_claims
  SET actor_user_id = p_actor_user_id,
      claim_token = p_claim_token,
      claimed_at = NOW(),
      provider_request_id = NULL,
      provider_template_id = NULL,
      provider_recorded_at = NULL
  WHERE instrument_kind = p_instrument_kind AND subject_id = p_subject_id;
  RETURN 'claimed';
END;
$$;

-- ── release_esign_mint_claim (from migration 216) ──
CREATE OR REPLACE FUNCTION public.release_esign_mint_claim(
  p_instrument_kind TEXT,
  p_subject_id UUID,
  p_claim_token UUID
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  DELETE FROM public.esign_mint_claims
  WHERE instrument_kind = p_instrument_kind
    AND subject_id = p_subject_id
    AND claim_token = p_claim_token
    AND provider_request_id IS NULL;
  RETURN FOUND;
END;
$$;

-- ── record_esign_mint_provider (from migration 216) ──
CREATE OR REPLACE FUNCTION public.record_esign_mint_provider(
  p_instrument_kind TEXT,
  p_subject_id UUID,
  p_claim_token UUID,
  p_provider_request_id TEXT,
  p_provider_template_id TEXT DEFAULT NULL
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  UPDATE public.esign_mint_claims
  SET provider_request_id = p_provider_request_id,
      provider_template_id = p_provider_template_id,
      provider_recorded_at = NOW()
  WHERE instrument_kind = p_instrument_kind
    AND subject_id = p_subject_id
    AND claim_token = p_claim_token
    AND provider_request_id IS NULL;
  RETURN FOUND;
END;
$$;

-- ─── 3. Re-assert 216's privilege posture on the restored functions ────
-- CREATE OR REPLACE preserves existing grants, so these are belt-and-braces
-- rather than strictly required. They are here because a REVOKE that was
-- assumed rather than checked has shipped a fake control in this repo before.
REVOKE ALL ON FUNCTION public.claim_esign_mint(TEXT, UUID, UUID, UUID, INTEGER)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_esign_mint(TEXT, UUID, UUID, UUID, INTEGER)
  TO service_role;

REVOKE ALL ON FUNCTION public.release_esign_mint_claim(TEXT, UUID, UUID)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.release_esign_mint_claim(TEXT, UUID, UUID)
  TO service_role;

REVOKE ALL ON FUNCTION public.record_esign_mint_provider(TEXT, UUID, UUID, TEXT, TEXT)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_esign_mint_provider(TEXT, UUID, UUID, TEXT, TEXT)
  TO service_role;

NOTIFY pgrst, 'reload schema';

COMMIT;

-- ─── 4. De-register 255 from the migration ledger ──────────────────────
-- Run SEPARATELY and only if you intend `supabase db push` to apply 255
-- again later. Leaving it registered means push will skip it.
--
--   DELETE FROM supabase_migrations.schema_migrations WHERE version = '255';

-- ─── 5. Column removal, DELIBERATELY COMMENTED OUT ─────────────────────
-- Running these re-opens the duplicate-submission Critical described in note
-- (b) above, because 216's age-based reclaim stops being able to see that a
-- claim's provider outcome is unknown. Do not run them to "tidy up".
--
--   ALTER TABLE public.esign_mint_claims
--     DROP CONSTRAINT IF EXISTS esign_mint_claims_claim_state_valid;
--   ALTER TABLE public.esign_mint_claims
--     DROP COLUMN IF EXISTS agreement_digest,
--     DROP COLUMN IF EXISTS required_party_ids,
--     DROP COLUMN IF EXISTS party_identity_snapshot,
--     DROP COLUMN IF EXISTS prepared_at,
--     DROP COLUMN IF EXISTS lease_expires_at,
--     DROP COLUMN IF EXISTS claim_state,
--     DROP COLUMN IF EXISTS fence_token,
--     DROP COLUMN IF EXISTS provider_in_flight_at;
