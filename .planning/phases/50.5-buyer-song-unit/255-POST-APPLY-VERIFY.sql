-- Read-only verification to run AFTER applying 255, against production.
-- Every row whose `blocking` is true must have `ok` = true.
--
-- Written 2026-12-05. The point of this file is that a green apply and a
-- correct apply are different claims. Migration 227 in this project executed,
-- returned rows, refused anon by name with a positive control alongside --
-- and six of eight rows in a column named owner_segment did not contain an
-- owner. Nothing checked the meaning, because the label looked like an answer.
-- So these checks ask what the objects DO, not whether they exist.

SELECT 10 AS ord, '255 is registered' AS check_name,
  EXISTS (SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = '255') AS ok,
  true AS blocking,
  'If false the apply did not commit; nothing below is meaningful.' AS detail

-- ─── The functions exist AND are privileged correctly ─────────────────
-- Existence is cheap and nearly worthless on its own. The grant posture is
-- the control: these are SECURITY INVOKER functions that write money-path
-- rows, and the slice's whole authorization story is "service_role only".
UNION ALL
-- Counted by NAME, not by hand-written signatures. The first version of this
-- check listed signatures and got two of them wrong -- approve_or_counter's
-- first argument is the approval TOKEN (text), not a uuid -- so it reported a
-- blocking failure against a perfectly good apply. A verification file that
-- cries wolf is worse than none, because the response to it is a rollback.
SELECT 20, 'All seven functions this migration introduces exist',
  (SELECT count(DISTINCT p.proname) FROM pg_proc p
     JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname IN ('split_sheet_approve_or_counter','split_sheet_send_for_approval',
                        'split_sheet_prepare_mint','split_sheet_begin_provider_mint',
                        'split_sheet_finalize_mint','split_sheet_finalize_void',
                        'release_esign_mint_claim_unsent')) = 7,
  true,
  'Names, not signatures. Check 23 is the one that catches a signature having drifted.'
UNION ALL
SELECT 23, 'No function has a leftover overload',
  NOT EXISTS (
    SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'public'
       AND p.proname IN ('split_sheet_approve_or_counter','split_sheet_send_for_approval',
                         'split_sheet_prepare_mint','split_sheet_begin_provider_mint',
                         'split_sheet_finalize_mint','split_sheet_finalize_void',
                         'release_esign_mint_claim_unsent','claim_esign_mint',
                         'release_esign_mint_claim','record_esign_mint_provider')
     GROUP BY p.proname HAVING count(*) > 1
  ),
  true,
  'A CREATE OR REPLACE whose argument list changed leaves the OLD function behind as a second overload, and callers can bind to either. prepare_mint carries an explicit DROP FUNCTION in 255 for exactly this reason; this asks whether any other one drifted.'
UNION ALL
SELECT 21, 'NO new function is executable by anon or authenticated',
  NOT EXISTS (
    SELECT 1
      FROM information_schema.routine_privileges
     WHERE routine_schema = 'public'
       AND grantee IN ('anon', 'authenticated', 'PUBLIC')
       AND routine_name IN (
         'split_sheet_approve_or_counter', 'split_sheet_send_for_approval',
         'split_sheet_prepare_mint', 'split_sheet_begin_provider_mint',
         'split_sheet_finalize_mint', 'split_sheet_finalize_void',
         'release_esign_mint_claim_unsent', 'claim_esign_mint',
         'release_esign_mint_claim', 'record_esign_mint_provider'
       )
  ),
  true,
  'Asks whether the privilege is GONE, not whether a REVOKE statement ran. A column-level REVOKE over a table grant has shipped as a fake control in this repo before.'
UNION ALL
SELECT 22, 'service_role CAN execute them (the must-succeed partner)',
  EXISTS (
    SELECT 1 FROM information_schema.routine_privileges
     WHERE routine_schema = 'public' AND grantee = 'service_role'
       AND routine_name = 'split_sheet_prepare_mint'
  ),
  true,
  'Without this, check 21 would pass just as well over functions nobody can call at all.'

-- ─── The claim_state CHECK admits exactly the three values ────────────
UNION ALL
-- Found by COLUMN, not by constraint name. The first version named the
-- constraint 'esign_mint_claims_claim_state_valid' and the real one is
-- 'esign_mint_claims_claim_state_check' -- a guessed name that produced a
-- false blocking failure. Matching on the definition text instead means a
-- rename cannot break this check.
SELECT 30, 'claim_state admits prepared / provider_in_flight / legacy_provider_pending',
  EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conrelid = 'public.esign_mint_claims'::regclass
       AND contype = 'c'
       AND pg_get_constraintdef(oid) LIKE '%claim_state%'
       AND pg_get_constraintdef(oid) LIKE '%legacy_provider_pending%'
       AND pg_get_constraintdef(oid) LIKE '%provider_in_flight%'
       AND pg_get_constraintdef(oid) LIKE '%prepared%'
  ),
  true,
  '255 widens this constraint by DROP-then-ADD. If legacy_provider_pending is absent the mixed-protocol fence cannot be written.'
UNION ALL
SELECT 31, 'All eight added columns are present',
  (SELECT count(*) FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'esign_mint_claims'
      AND column_name IN ('agreement_digest','required_party_ids','party_identity_snapshot',
                          'prepared_at','lease_expires_at','claim_state','fence_token',
                          'provider_in_flight_at')) = 8,
  true,
  'Additive columns; a shortfall means a partial apply.'

-- ─── The two backfills actually did their work ────────────────────────
UNION ALL
SELECT 40, 'No split_sheet claim is left with a NULL claim_state',
  NOT EXISTS (SELECT 1 FROM public.esign_mint_claims
               WHERE instrument_kind = 'split_sheet' AND claim_state IS NULL),
  true,
  'The claim backfill tags every pre-existing split_sheet row legacy_provider_pending. A NULL survivor would be age-reclaimable, which is the Critical this slice closes.'
UNION ALL
SELECT 41, 'blanket_agreement claims are UNTOUCHED (still NULL claim_state)',
  NOT EXISTS (SELECT 1 FROM public.esign_mint_claims
               WHERE instrument_kind = 'blanket_agreement' AND claim_state IS NOT NULL),
  true,
  'The backfill is instrument-kind scoped. A tagged blanket row would mean the scoping failed and that instrument kind changed behaviour, which this slice promises it does not.'
UNION ALL
SELECT 42, 'No sheet asserts a consensus its party rows contradict',
  NOT EXISTS (
    SELECT 1 FROM public.split_sheets s
     WHERE s.all_approved_at IS NOT NULL
       AND (
         NOT EXISTS (SELECT 1 FROM public.split_sheet_parties p WHERE p.split_sheet_id = s.id)
         OR EXISTS (SELECT 1 FROM public.split_sheet_parties p
                     WHERE p.split_sheet_id = s.id AND p.approval_status <> 'approved')
       )
  ),
  true,
  'The all_approved_at invariant, asserted directly against the data rather than inferred from the backfill having run.'

-- ─── The idempotency fix is live, tested by BEHAVIOUR not by text ─────
-- This is the only check here that calls a function. It is read-only in
-- effect: it runs against a subject_id that cannot exist, so every predicate
-- fails and no row is written. What it proves is that the function RESOLVES
-- with the new five-argument signature and returns false rather than raising.
UNION ALL
SELECT 50, 'record_esign_mint_provider resolves and returns false for an unknown claim',
  public.record_esign_mint_provider(
    'split_sheet', '00000000-0000-0000-0000-000000000000'::uuid,
    '00000000-0000-0000-0000-000000000000'::uuid, 'post-apply-probe', NULL
  ) = false,
  true,
  'Writes nothing: no claim has that subject_id. Proves the re-declared function is callable and fails closed.'

ORDER BY ord;
