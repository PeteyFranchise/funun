-- ============================================================
-- Funūn — Phase 50.5 (buyer-song-unit), the pre-C2a RPC slice.
-- Migration 255: five transactional RPCs closing the split-sheet /
--                e-sign races the slice plan documents (50.5-PRE-C2A-
--                RPC-PLAN.md) — split_sheet_approve_or_counter,
--                split_sheet_send_for_approval, split_sheet_prepare_mint,
--                split_sheet_finalize_mint, split_sheet_finalize_void.
--
-- REVISED after CODEX-RESPONSE-261130-rpc-code-review.md (NO-GO on commit
-- d3daa0e7, the first four-RPC version of this file). That review's C-1
-- found the original split_sheet_finalize_mint closed only the LOCAL
-- post-render half of the mint race: nothing held the sheet between the
-- route's unlocked read (mint-envelope:128), the PDF render (:356), and
-- the mint claim (:365), so another authorized request could edit the
-- sheet in that window and leave DocuSeal holding one agreement while
-- Funūn's own tables described a different one. This revision adds
-- split_sheet_prepare_mint — a new, separately-locked transaction that
-- runs BEFORE the route renders anything — and narrows finalize_mint to
-- verify what prepare_mint locked in, rather than trusting whatever the
-- caller hands it at finalize time. See CODEX-RESPONSE-261130's "C-1"
-- section and this file's section (3) below for the full shape. Five of
-- the review's other findings (M-1 through M-5, L-1 through L-3) are also
-- closed in this revision; each is cited at its fix site below.
--
-- NUMBER TAKEN AGAINST THE CEILING AT THIS COMMIT. Ceiling was 254
-- (254_split_sheet_attachments_name_their_songs.sql, D-21) with 255/256/257
-- reserved for C2a/C2b/C2c in 50.5C2-DECOMPOSITION.md:52. This slice takes
-- 255 ahead of that reservation -- the decomposition table is corrected in
-- this same commit to 256/257/258, per its own rule ("numbers are allocated
-- at merge time against the production ceiling, never reserved ahead").
--
-- HUMAN-GATED — this project never runs `supabase db push`, `supabase db
-- reset`, `supabase migration up`, or `supabase db query` from an agent
-- (migrations 078, 080, 136, 177, 181-255 and this project's CLAUDE.md all
-- restate the same convention). This file is authored and verified against
-- a scratch PostgreSQL instance (scripts/pre-c2a-rpc-verify/) but must not
-- be applied automatically. The owner performs the push.
--
-- ─── WHY THIS FILE EXISTS ────────────────────────────────────────────────
-- Four split-sheet/e-sign routes perform multi-step state transitions as
-- separate supabase-js calls today, which PostgREST wraps as SEPARATE
-- transactions (migration 198's own header states the same fact about this
-- repo: "The RPC itself is one database transaction"). A process death
-- between two calls today leaves the party row and the sheet row
-- disagreeing, with no way back except the ad-hoc recovery paths each
-- route has grown (the approve-retry exemption, the void resume path) —
-- themselves sources of the omission/duplication defects the plan survey
-- found. Folding each route's writes into ONE RPC removes the race
-- entirely rather than adding a second patch on top of the first.
--
-- ─── THE SECURITY CONTRACT, SETTLED BY REVIEW ────────────────────────────
-- SECURITY INVOKER, not DEFINER. service_role already holds the table
-- privileges these functions need (migrations 018/062/079/138/216/237 all
-- grant it directly or exempt it from RLS); a DEFINER identity would add a
-- second privileged owner for nothing. Every function here:
--
--   * is LANGUAGE plpgsql, SECURITY INVOKER, SET search_path = ''
--   * REVOKEs EXECUTE from PUBLIC, anon, authenticated
--   * GRANTs EXECUTE to service_role ONLY
--   * re-derives every authorization and lifecycle fact from the database
--     AFTER taking its locks — identity still arrives from the route
--     (createApiClient()'s already-proven session), never from a role
--     parameter. split_sheet_finalize_void now re-derives authorization
--     too (L-1 below): the first version of this file took only a sheet
--     id and envelope id and re-derived no caller identity at all, which
--     contradicted this very claim for that one function.
--
-- Migration 237 (split_sheets_guard_execution) is UNCHANGED and is not
-- bypassed by a trick: it exempts `v_role IS NULL OR v_role = 'service_role'`
-- in its own v_privileged check (237:58-59). Both arms matter and are NOT
-- the same case, despite the previous revision of this header conflating
-- them (L-3): a normal call through this project's service-role Supabase
-- client reports `auth.role() = 'service_role'` — PostgREST sets
-- `request.jwt.claim.role` from the service-role JWT like any other
-- authenticated call, so that is the ordinary, expected branch every one
-- of these five functions rides on by virtue of being invoked AS
-- service_role (SECURITY INVOKER), the same way the four routes already
-- write today. `auth.role() IS NULL` is a DIFFERENT, narrower case — a
-- session with no request JWT context at all, e.g. a direct `psql`
-- connection or this repo's own scratch-verify harness (baseline.sql:58-64
-- states this explicitly for exactly this reason). Neither arm is this
-- file's own doing; both predate it in 237 and are read here, not written.
--
-- ─── THE SIX-TABLE PARTICIPANT SET ───────────────────────────────────────
-- Every one of these RPCs can fan out, through pre-existing triggers, into
-- tables its own SQL never names:
--
--   066:129-146  AFTER UPDATE OF approval_status ON split_sheet_parties,
--                SECURITY DEFINER -> writes public.collaborators
--                (status='confirmed') when a party's approval_status
--                LEAVES 'pending'.
--   079:143-146  AFTER INSERT OR UPDATE ON split_sheet_parties, no column
--                list -> writes public.project_members for a claimed
--                collaborator on a non-draft, project-linked sheet.
--   079:152-160  AFTER UPDATE OF status, vault_project_id ON split_sheets,
--                WHEN either changed -> same fan-out, sheet-triggered.
--   138:434-437  AFTER INSERT ON split_sheet_parties -> writes
--                public.work_diary_events. VERIFIED NOT REACHABLE BY ANY
--                FUNCTION IN THIS FILE: none of the five INSERTs a party
--                row (party creation lives in the separate create/attach
--                routes, out of this slice's scope). Included in the
--                verification harness as an always-zero-delta assertion
--                rather than silently omitted — the plan's "where reached"
--                qualifier is honoured by checking it stays unreached, not
--                by skipping the check.
--   237:93-120   BEFORE UPDATE ON split_sheets -> v_privileged exempts
--                service_role; every write below relies on that exemption
--                for the exact column set 237 otherwise guards
--                (all_approved_at, track_id, work_id, status into
--                esign_pending/executed).
--
-- Lock order inside EVERY function below: the sheet row first (FOR NO KEY
-- UPDATE), then its party rows in ascending id order (FOR NO KEY UPDATE),
-- identical in all five so NONE OF THESE FIVE FUNCTIONS CAN DEADLOCK
-- AGAINST ONE ANOTHER. That is the full, correctly-scoped claim (M-4):
-- the earlier revision of this header stated it without the bold
-- qualifier above and the review correctly flagged that as unestablished
-- for the broader case. It does NOT extend to transactions outside this
-- file that touch the trigger-fanned-out tables (collaborators,
-- project_members) through some OTHER entry point in a different row
-- order — two such transactions on two different sheets could acquire a
-- shared collaborators or project_members row in opposite orders.
-- Postgres's own deadlock detector aborts one side of that with error
-- 40P01 when it happens; nothing is corrupted, and the aborted
-- transaction's caller sees a normal retryable error. The guarantee this
-- file makes is narrower than "deadlock-proof against everything" — it is
-- "deadlock-proof among these five functions," which is what the shared
-- internal lock order actually establishes.
--
-- This is a disjoint lock domain from migration 248's commercial song-row
-- chain — see the plan's note on why that citation does not apply here.
-- That disjointness holds only until C2a ships: C2a's enqueue trigger will
-- take an FK lock on a crate_songs row from inside a split_sheets write,
-- pulling these five functions into 248's lock domain at that point. Not a
-- blocker for this slice; C2a's own revision must check its enqueue
-- trigger against 248's song-row-first order when it lands.
--
-- ─── WHAT THIS FILE DOES NOT FIX ─────────────────────────────────────────
-- mint-envelope's DocuSeal calls (createRequest, the PDF render) happen
-- OUTSIDE any transaction, between split_sheet_prepare_mint and
-- split_sheet_finalize_mint. A billed object can exist at the provider
-- with no local row to show for it if the process dies between the
-- provider call and finalize_mint; the atomic mint claim prevents a
-- DUPLICATE bill, it does not prevent an ORPHAN one. This migration makes
-- the LOCAL state atomic, internally consistent across the prepare/render/
-- finalize window (C-1), and idempotent at the claim boundary on BOTH
-- sides of a successful commit (M-3). The durable void-intent ledger that
-- makes the orphan case recoverable is Task 3 of the plan, not this file.
-- ============================================================

-- Idempotent guard matching migration 111's precedent: pgcrypto is already
-- installed on production (111 put it in `extensions`), this statement is
-- a no-op there and makes the scratch-verify harness self-sufficient.
CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

-- ─── (0) public.esign_mint_claims: four columns for the prepare/finalize
-- boundary (C-1) ───────────────────────────────────────────────────────
-- Additive, nullable, backward compatible with migration 216's existing
-- blanket_agreement rows (which never populate any of these four — only
-- split_sheet_prepare_mint writes them). agreement_digest and
-- required_party_ids are the two facts split_sheet_finalize_mint re-checks
-- under lock before writing anything; party_identity_snapshot is the one
-- persisted copy of the resolved identity array the PDF was rendered from,
-- now captured at PREPARE time instead of trusted as a finalize-time
-- parameter.
ALTER TABLE public.esign_mint_claims
  ADD COLUMN IF NOT EXISTS agreement_digest TEXT,
  ADD COLUMN IF NOT EXISTS required_party_ids UUID[],
  ADD COLUMN IF NOT EXISTS party_identity_snapshot JSONB,
  ADD COLUMN IF NOT EXISTS prepared_at TIMESTAMPTZ;

COMMENT ON COLUMN public.esign_mint_claims.agreement_digest IS
  'sha256(hex) over every split_sheets field the rendered PDF prints -- song_name, artist_name, album_project_title, record_label -- plus every party''s id/name/email/role/split_percentage, as locked by split_sheet_prepare_mint. The three descriptive columns were added 2026-12-01 after a route survey found the PDF prints them while the digest did not cover them, so an edit in the prepare/render/finalize window produced a billed envelope whose signed document disagreed with the sheet and finalize still returned ok. split_sheet_finalize_mint recomputes this under the same locks and refuses (outcome snapshot_stale) if it no longer matches -- the direct fix for review finding C-1. Deliberately does NOT cover legal_name/pro/ipi/publishing_designee/administrator: those are resolved live by resolvePartyIdentitiesForSheet() in TypeScript (collaborator claims, user_profiles overlays), and a second SQL re-implementation of that resolution would be the exact multiple-sources-of-truth defect migration 228 fixed. That drift has its own existing gate (the route''s identityDriftSinceLastAction check, run fresh immediately before prepare).';
COMMENT ON COLUMN public.esign_mint_claims.required_party_ids IS
  'Every split_sheet_parties.id on this sheet, ascending, as locked by split_sheet_prepare_mint. split_sheet_finalize_mint validates p_signers against this exact set: one signer per id, no missing, no duplicate, no id from a different sheet (impossible by construction, since this array is built from THIS sheet''s locked rows).';
COMMENT ON COLUMN public.esign_mint_claims.party_identity_snapshot IS
  'The caller-resolved identity array (resolvePartyIdentitiesForSheet() output), persisted verbatim by split_sheet_prepare_mint under lock. split_sheet_finalize_mint reads this column to build the esign_envelopes row -- finalize no longer accepts a snapshot as a parameter, so a caller cannot hand it something other than what prepare already validated and locked in.';

-- ─── (1) public.split_sheet_approve_or_counter ───────────────────────────
-- Replaces the party-response half of app/api/approve/[token]/route.ts
-- (POST, action IN ('approve','counter')). The update_identity action is
-- OUT OF SCOPE for this RPC — it is a single-row write with no consensus
-- recompute and is left as a direct service-client write (Task 2 decides
-- whether to fold it in later).
--
-- Resolves and locks the PARTY BY TOKEN, never by a caller-supplied party
-- id (T-01-13/V4) — mirrors the route's own discipline. Re-reads
-- sheet.status and party.approval_status UNDER the lock before deciding
-- anything; today's route decides on a stale snapshot taken before either
-- write.
CREATE OR REPLACE FUNCTION public.split_sheet_approve_or_counter(
  p_token         TEXT,
  p_action        TEXT,              -- 'approve' | 'counter'
  p_counter_split NUMERIC DEFAULT NULL
)
RETURNS TABLE (
  outcome            TEXT,    -- 'ok' | 'not_found' | 'expired' | 'already_used' | 'frozen'
  sheet_id           UUID,
  party_id           UUID,
  party_name         TEXT,
  sheet_song_name    TEXT,
  sheet_status       TEXT,
  initiator_user_id  UUID,
  party_transitioned BOOLEAN, -- TRUE only when THIS call actually flipped approval_status.
                               -- Task 2 uses this instead of inferring from
                               -- approval_status, which is how a notification
                               -- is lost entirely after a mid-flight death today.
                               -- NOT A DURABILITY GUARANTEE (M-5): this column
                               -- tells the caller, within THIS call, whether a
                               -- notification is owed. If the CALLER dies after
                               -- reading it but before the send completes, the
                               -- notification is still lost -- a retry re-reads
                               -- the row at 'approved'/'countered' and the
                               -- column is false again. Closing that window
                               -- needs a durable notification record, which
                               -- this slice deliberately does not add (see the
                               -- M-5 note below this function), consistent
                               -- with the plan's own choice to leave the email
                               -- outbox out of scope: "a committed token stays
                               -- usable and resendable, so delivery is a
                               -- reliability slice of its own."
  counter_split      NUMERIC
)
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_sheet_id     UUID;
  v_sheet        public.split_sheets%ROWTYPE;
  v_party        public.split_sheet_parties%ROWTYPE;
  v_now          TIMESTAMPTZ := now();
  v_is_retry     BOOLEAN;
  v_transitioned BOOLEAN := FALSE;
  v_all_approved BOOLEAN;
  v_new_status   TEXT;
BEGIN
  SET LOCAL lock_timeout = '3s';

  -- Validation error, not audited anywhere in this flow today, so RAISE
  -- is correct: a correct caller (Task 2's route) never sends anything but
  -- 'approve' or 'counter'.
  IF p_action NOT IN ('approve', 'counter') THEN
    RAISE EXCEPTION 'p_action must be approve or counter'
      USING ERRCODE = 'invalid_parameter_value';
  END IF;

  -- Resolve which sheet to lock from the token. No lock taken yet -- which
  -- row to lock is not known until this read completes, and
  -- split_sheet_id is immutable on a party row once inserted (237 guards
  -- against a client ever reassigning it; nothing in this codebase ever
  -- does).
  SELECT split_sheet_id INTO v_sheet_id
    FROM public.split_sheet_parties
   WHERE approval_token = p_token;

  IF v_sheet_id IS NULL THEN
    RETURN QUERY SELECT 'not_found'::TEXT, NULL::UUID, NULL::UUID, NULL::TEXT, NULL::TEXT, NULL::TEXT, NULL::UUID, NULL::BOOLEAN, NULL::NUMERIC;
    RETURN;
  END IF;

  -- LOCK ORDER (1 of 2): the sheet row first, in every one of these five
  -- functions.
  SELECT * INTO v_sheet
    FROM public.split_sheets
   WHERE id = v_sheet_id
   FOR NO KEY UPDATE;

  IF NOT FOUND THEN
    RETURN QUERY SELECT 'not_found'::TEXT, NULL::UUID, NULL::UUID, NULL::TEXT, NULL::TEXT, NULL::TEXT, NULL::UUID, NULL::BOOLEAN, NULL::NUMERIC;
    RETURN;
  END IF;

  -- LOCK ORDER (2 of 2): then the party row -- resolved BY TOKEN AGAIN,
  -- now under the sheet lock. If the token no longer matches any party of
  -- this sheet (e.g. a concurrent send-for-approval regenerated it between
  -- the unlocked read above and this point) the lookup legitimately finds
  -- nothing, which is correct: that token is dead.
  SELECT * INTO v_party
    FROM public.split_sheet_parties
   WHERE approval_token = p_token
     AND split_sheet_id = v_sheet.id
   FOR NO KEY UPDATE;

  IF NOT FOUND THEN
    RETURN QUERY SELECT 'not_found'::TEXT, v_sheet.id, NULL::UUID, NULL::TEXT, v_sheet.song_name, v_sheet.status, v_sheet.initiator_user_id, NULL::BOOLEAN, NULL::NUMERIC;
    RETURN;
  END IF;

  IF v_party.token_expires_at IS NOT NULL AND v_party.token_expires_at < v_now THEN
    RETURN QUERY SELECT 'expired'::TEXT, v_sheet.id, v_party.id, v_party.name, v_sheet.song_name, v_sheet.status, v_sheet.initiator_user_id, FALSE, NULL::NUMERIC;
    RETURN;
  END IF;

  -- Freeze boundary (lib/split-sheets/lifecycle.ts), re-read UNDER the
  -- lock -- never the stale snapshot assertEditable() was handed before.
  IF v_sheet.status IN ('esign_pending', 'executed') THEN
    RETURN QUERY SELECT 'frozen'::TEXT, v_sheet.id, v_party.id, v_party.name, v_sheet.song_name, v_sheet.status, v_sheet.initiator_user_id, FALSE, NULL::NUMERIC;
    RETURN;
  END IF;

  -- C-1's "freeze edits" requirement, best-effort half: while a mint is in
  -- progress for this sheet (a live, unexpired esign_mint_claims row --
  -- prepared but not yet committed or expired), refuse an approve/counter
  -- rather than let it land underneath a document already being rendered
  -- and sent to the provider. This is NOT the mechanism that makes the
  -- mint safe -- the digest check inside split_sheet_finalize_mint is, and
  -- remains correct even if this check is somehow bypassed or the claim
  -- has already expired. This check only narrows the window in which an
  -- edit lands and is later discovered stale rather than being refused
  -- immediately.
  IF EXISTS (
    SELECT 1 FROM public.esign_mint_claims
     WHERE instrument_kind = 'split_sheet'
       AND subject_id = v_sheet.id
       AND claimed_at >= v_now - INTERVAL '1800 seconds'
  ) THEN
    RETURN QUERY SELECT 'frozen'::TEXT, v_sheet.id, v_party.id, v_party.name, v_sheet.song_name, v_sheet.status, v_sheet.initiator_user_id, FALSE, NULL::NUMERIC;
    RETURN;
  END IF;

  -- THE ONE RETRY EXEMPTION (plan's Open Question 1, kept as the survey
  -- found it): an 'approve' whose own row ALREADY reads 'approved' is let
  -- through to re-run the consensus flip, never to re-stamp approved_at.
  -- 'countered' is never exempt -- a countered party's sheet stays
  -- editable, so the initiator has a way forward without this escape
  -- hatch.
  v_is_retry := (p_action = 'approve' AND v_party.approval_status = 'approved');

  IF v_party.approval_status IN ('approved', 'countered') AND NOT v_is_retry THEN
    RETURN QUERY SELECT 'already_used'::TEXT, v_sheet.id, v_party.id, v_party.name, v_sheet.song_name, v_sheet.status, v_sheet.initiator_user_id, FALSE, NULL::NUMERIC;
    RETURN;
  END IF;

  IF p_action = 'approve' THEN
    IF NOT v_is_retry THEN
      -- CAS on approval_status. The row lock above already makes this
      -- unconditional in practice -- nothing else can have changed this
      -- row since we locked it -- but the explicit WHERE is the contract
      -- the plan states and the belt costs nothing.
      UPDATE public.split_sheet_parties
         SET approval_status = 'approved', approved_at = v_now
       WHERE id = v_party.id
         AND approval_status = 'pending';
      v_transitioned := TRUE;
    END IF;

    -- Recompute consensus from a FRESH read of every party on this sheet.
    -- The sheet lock above is what makes this read trustworthy: any
    -- concurrent approve/counter on a SIBLING party of the SAME sheet must
    -- queue behind this transaction (it would block acquiring the same
    -- sheet lock), so there is no window where this SELECT sees a
    -- half-written sibling.
    v_all_approved := NOT EXISTS (
      SELECT 1 FROM public.split_sheet_parties
       WHERE split_sheet_id = v_sheet.id
         AND approval_status <> 'approved'
    );

    v_new_status := CASE WHEN v_all_approved THEN 'approved' ELSE 'pending_approval' END;

    -- CAS on the sheet's OBSERVED status (today both branches at
    -- approve/[token]:247-256 overwrite unconditionally).
    UPDATE public.split_sheets
       SET status = v_new_status,
           all_approved_at = CASE WHEN v_all_approved THEN v_now ELSE all_approved_at END
     WHERE id = v_sheet.id
       AND status = v_sheet.status;

    RETURN QUERY SELECT 'ok'::TEXT, v_sheet.id, v_party.id, v_party.name, v_sheet.song_name, v_new_status, v_sheet.initiator_user_id, v_transitioned, NULL::NUMERIC;
    RETURN;
  END IF;

  -- p_action = 'counter'. Validation error (not audited), RAISE is correct.
  IF p_counter_split IS NULL OR p_counter_split < 0 OR p_counter_split > 100 THEN
    RAISE EXCEPTION 'p_counter_split must be between 0 and 100'
      USING ERRCODE = 'invalid_parameter_value';
  END IF;

  UPDATE public.split_sheet_parties
     SET approval_status = 'countered', counter_proposal = p_counter_split
   WHERE id = v_party.id
     AND approval_status = 'pending';
  v_transitioned := TRUE;

  UPDATE public.split_sheets
     SET status = 'countered'
   WHERE id = v_sheet.id
     AND status = v_sheet.status;  -- CAS on observed status

  RETURN QUERY SELECT 'ok'::TEXT, v_sheet.id, v_party.id, v_party.name, v_sheet.song_name, 'countered'::TEXT, v_sheet.initiator_user_id, v_transitioned, p_counter_split;
END;
$$;

REVOKE ALL ON FUNCTION public.split_sheet_approve_or_counter(TEXT, TEXT, NUMERIC)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.split_sheet_approve_or_counter(TEXT, TEXT, NUMERIC)
  TO service_role;

COMMENT ON FUNCTION public.split_sheet_approve_or_counter(TEXT, TEXT, NUMERIC) IS
  'Atomic replacement for the approve/counter half of app/api/approve/[token]/route.ts. Resolves and locks the party BY TOKEN (never a caller id), re-reads sheet.status and party.approval_status under the lock, refuses while a mint is in progress for this sheet (best-effort -- see split_sheet_finalize_mint for the authoritative defense), applies the decision with CAS on approval_status, recomputes consensus from a fresh read, and updates the sheet with CAS on its observed status. Returns party_transitioned so the caller can decide on notification without inferring it from approval_status -- this reduces but does NOT eliminate the lost-notification window (M-5): a caller crash after reading this column and before sending still loses it, and this slice deliberately leaves durable notification delivery out of scope, the same way the plan already scopes the email outbox out. SECURITY INVOKER, service_role only (R-21-style Option A): identity arrives from the route, which has already authenticated the token holder.';


-- ─── (2) public.split_sheet_send_for_approval ────────────────────────────
-- Replaces app/api/split-sheets/[id]/send-for-approval/route.ts's token
-- generation + sheet-status write. Adds the missing server-side lifecycle
-- gate the survey found absent: today this route has NO status check at
-- all and can regenerate tokens for parties on a frozen (esign_pending /
-- executed) sheet.
--
-- p_token_expires_at is caller-supplied rather than computed here: the
-- 30-day constant (APPROVAL_TOKEN_EXPIRY_DAYS) lives in TypeScript
-- (lib/split-sheets/approval.ts) and this function deliberately does not
-- grow a second copy of it that could drift.
--
-- p_expected_status is now MANDATORY (L-2; was DEFAULT NULL, making the
-- CAS optional so a stale caller could skip it entirely). Every real
-- caller already holds a status it just read -- the route reads `sheet`
-- before deciding to call this function at all -- so there is no
-- legitimate caller with nothing to pass.
CREATE OR REPLACE FUNCTION public.split_sheet_send_for_approval(
  p_sheet_id         UUID,
  p_actor_id         UUID,   -- asserted by the route after its own session check
  p_token_expires_at TIMESTAMPTZ,
  p_expected_status  TEXT    -- caller-side CAS token, 198-style, MANDATORY (L-2)
)
RETURNS TABLE (
  outcome          TEXT,  -- 'ok' | 'not_found' | 'forbidden' | 'frozen' | 'stale' | 'empty' | 'invalid_total'
  sheet_id         UUID,
  sheet_status     TEXT,
  party_id         UUID,
  party_name       TEXT,
  party_email      TEXT,
  split_percentage NUMERIC,
  approval_token   TEXT
)
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_sheet       public.split_sheets%ROWTYPE;
  v_now         TIMESTAMPTZ := now();
  v_total       NUMERIC;
  v_party_count INT;
  v_affected    INT;
BEGIN
  SET LOCAL lock_timeout = '3s';

  IF p_sheet_id IS NULL OR p_actor_id IS NULL OR p_token_expires_at IS NULL OR p_expected_status IS NULL THEN
    RAISE EXCEPTION 'p_sheet_id, p_actor_id, p_token_expires_at and p_expected_status are required'
      USING ERRCODE = 'invalid_parameter_value';
  END IF;

  -- LOCK ORDER (1 of 2): the sheet row first.
  SELECT * INTO v_sheet
    FROM public.split_sheets
   WHERE id = p_sheet_id
   FOR NO KEY UPDATE;

  IF NOT FOUND THEN
    RETURN QUERY SELECT 'not_found'::TEXT, NULL::UUID, NULL::TEXT, NULL::UUID, NULL::TEXT, NULL::TEXT, NULL::NUMERIC, NULL::TEXT;
    RETURN;
  END IF;

  IF v_sheet.initiator_user_id IS DISTINCT FROM p_actor_id THEN
    RETURN QUERY SELECT 'forbidden'::TEXT, v_sheet.id, v_sheet.status, NULL::UUID, NULL::TEXT, NULL::TEXT, NULL::NUMERIC, NULL::TEXT;
    RETURN;
  END IF;

  -- THE MISSING LIFECYCLE GATE (survey finding, Task 1 line 144-146).
  -- lib/split-sheets/lifecycle.ts's freeze boundary already refuses an
  -- edit on these two statuses everywhere else; this route never checked
  -- it.
  IF v_sheet.status IN ('esign_pending', 'executed') THEN
    RETURN QUERY SELECT 'frozen'::TEXT, v_sheet.id, v_sheet.status, NULL::UUID, NULL::TEXT, NULL::TEXT, NULL::NUMERIC, NULL::TEXT;
    RETURN;
  END IF;

  -- C-1's "freeze edits" requirement, best-effort half -- see the matching
  -- comment in split_sheet_approve_or_counter. The authoritative defense
  -- against a sheet edited mid-mint is the digest re-check inside
  -- split_sheet_finalize_mint, not this check.
  IF EXISTS (
    SELECT 1 FROM public.esign_mint_claims
     WHERE instrument_kind = 'split_sheet'
       AND subject_id = v_sheet.id
       AND claimed_at >= v_now - INTERVAL '1800 seconds'
  ) THEN
    RETURN QUERY SELECT 'frozen'::TEXT, v_sheet.id, v_sheet.status, NULL::UUID, NULL::TEXT, NULL::TEXT, NULL::NUMERIC, NULL::TEXT;
    RETURN;
  END IF;

  -- p_expected_status is mandatory (L-2) -- no longer an optional branch.
  IF v_sheet.status IS DISTINCT FROM p_expected_status THEN
    RETURN QUERY SELECT 'stale'::TEXT, v_sheet.id, v_sheet.status, NULL::UUID, NULL::TEXT, NULL::TEXT, NULL::NUMERIC, NULL::TEXT;
    RETURN;
  END IF;

  -- LOCK ORDER (2 of 2): then the party rows, ascending id.
  PERFORM 1
    FROM public.split_sheet_parties
   WHERE split_sheet_id = v_sheet.id
   ORDER BY id
   FOR NO KEY UPDATE;

  -- Table-aliased and column-qualified deliberately: this function's OUT
  -- parameter list includes `split_percentage`, so an unqualified
  -- `split_percentage` here raises 42702 (ambiguous between the column and
  -- the implicit OUT-parameter variable) -- found by running this probe
  -- against a real instance, not by static review.
  SELECT count(*), coalesce(sum(p.split_percentage), 0)
    INTO v_party_count, v_total
    FROM public.split_sheet_parties p
   WHERE p.split_sheet_id = v_sheet.id;

  IF v_party_count = 0 THEN
    RETURN QUERY SELECT 'empty'::TEXT, v_sheet.id, v_sheet.status, NULL::UUID, NULL::TEXT, NULL::TEXT, NULL::NUMERIC, NULL::TEXT;
    RETURN;
  END IF;

  -- Mirrors validateApprovalTotal()'s three-decimal rounding exactly
  -- (lib/split-sheets/approval.ts) so the two never silently disagree.
  IF round(v_total * 1000) / 1000 <> 100 THEN
    RETURN QUERY SELECT 'invalid_total'::TEXT, v_sheet.id, v_sheet.status, NULL::UUID, NULL::TEXT, NULL::TEXT, NULL::NUMERIC, NULL::TEXT;
    RETURN;
  END IF;

  -- MUTATE: every party token + the sheet flip, one transaction, with
  -- EXACT affected-row verification -- the plan's explicit ask, and the
  -- thing an unchecked UPDATE in this route could not give today.
  --
  -- approved_at and counter_proposal are CLEARED here (M-1; the previous
  -- revision left them standing from the prior cycle). A regenerated
  -- token means a fresh approval cycle with no decision recorded yet --
  -- carrying forward a stale approved_at would let a 'pending' party
  -- display an approval timestamp from a cycle that no longer exists, and
  -- a stale counter_proposal would show a number nobody is being asked to
  -- respond to. There is no reader anywhere in this codebase that keys off
  -- a cross-cycle counter_proposal/approved_at history, so clearing is the
  -- simpler and correct choice over adding a cycle identifier.
  UPDATE public.split_sheet_parties
     SET approval_token   = pg_catalog.encode(extensions.gen_random_bytes(32), 'hex'),
         token_expires_at = p_token_expires_at,
         approval_status  = 'pending',
         approved_at      = NULL,
         counter_proposal = NULL
   WHERE split_sheet_id = v_sheet.id;

  GET DIAGNOSTICS v_affected = ROW_COUNT;
  IF v_affected <> v_party_count THEN
    RAISE EXCEPTION 'split_sheet_send_for_approval: expected to update % party rows, affected %', v_party_count, v_affected
      USING ERRCODE = 'data_exception';
  END IF;

  UPDATE public.split_sheets
     SET status = 'pending_approval'
   WHERE id = v_sheet.id
     AND status = v_sheet.status;  -- CAS on observed status

  GET DIAGNOSTICS v_affected = ROW_COUNT;
  IF v_affected <> 1 THEN
    RAISE EXCEPTION 'split_sheet_send_for_approval: sheet % was not updated (expected exactly one row, CAS lost)', v_sheet.id
      USING ERRCODE = 'data_exception';
  END IF;

  RETURN QUERY
  SELECT 'ok'::TEXT, v_sheet.id, 'pending_approval'::TEXT,
         p.id, p.name, p.email, p.split_percentage, p.approval_token
    FROM public.split_sheet_parties p
   WHERE p.split_sheet_id = v_sheet.id;
END;
$$;

REVOKE ALL ON FUNCTION public.split_sheet_send_for_approval(UUID, UUID, TIMESTAMPTZ, TEXT)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.split_sheet_send_for_approval(UUID, UUID, TIMESTAMPTZ, TEXT)
  TO service_role;

COMMENT ON FUNCTION public.split_sheet_send_for_approval(UUID, UUID, TIMESTAMPTZ, TEXT) IS
  'Atomic replacement for app/api/split-sheets/[id]/send-for-approval/route.ts. Adds the lifecycle gate that route never had (refuses esign_pending/executed, and refuses while a mint is in progress for this sheet), re-validates ownership and the 100% split total under the sheet lock, then writes every party token and the pending_approval flip in one transaction with exact affected-row verification -- clearing each party''s approved_at/counter_proposal from the prior cycle (M-1). p_expected_status is mandatory (L-2): every real caller already holds a status it just read. Returns one row per party with its fresh approval_token so the caller can send the approval emails AFTER commit. SECURITY INVOKER, service_role only.';


-- ─── (3) public.split_sheet_prepare_mint ─────────────────────────────────
-- NEW IN THIS REVISION — closes CODEX-RESPONSE-261130's C-1. Runs BEFORE
-- the route renders the PDF or calls DocuSeal: locks the sheet and every
-- party row, re-derives ownership and lifecycle eligibility, verifies the
-- caller's resolved-identity snapshot names exactly the locked party set
-- (no party added/removed since the caller resolved it), persists that
-- snapshot plus a digest of the sheet's own mutable facts (title, and
-- each party's name/email/role/split), persists the required signer set,
-- and creates the mint claim -- all under the SAME locks, in ONE
-- transaction. The route then renders the PDF from the snapshot this
-- function just locked in, calls DocuSeal, and finally calls
-- split_sheet_finalize_mint, which re-verifies the digest and signer set
-- before writing anything.
--
-- This function REPLACES claim_esign_mint() (migration 216) for the
-- split_sheet instrument kind specifically -- it reimplements that
-- function's eligibility/busy/reconcile/existing logic inline, under the
-- sheet lock, rather than calling it as a separate nested transaction step
-- (which would reopen exactly the gap this function exists to close: two
-- separate lock scopes instead of one). migration 216's functions remain
-- unchanged and still serve blanket_agreement, which this slice does not
-- touch, and record_esign_mint_provider()/release_esign_mint_claim()/
-- complete_esign_mint_claim() are reused as-is for split_sheet too -- none
-- of those three touch the four new columns this function writes.
CREATE OR REPLACE FUNCTION public.split_sheet_prepare_mint(
  p_sheet_id                UUID,
  p_actor_user_id           UUID,
  p_claim_token             UUID,
  p_party_identity_snapshot JSONB,
  p_lease_seconds           INTEGER DEFAULT 900
)
RETURNS TABLE (
  outcome             TEXT,  -- 'ok' | 'not_found' | 'forbidden' | 'frozen' | 'not_eligible'
                              -- | 'missing_email' | 'snapshot_mismatch'
                              -- | 'busy' | 'reconcile' | 'existing'
  sheet_id            UUID,
  sheet_status        TEXT,
  required_party_ids  UUID[],
  agreement_digest    TEXT
)
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_sheet               public.split_sheets%ROWTYPE;
  v_claim               public.esign_mint_claims%ROWTYPE;
  v_now                 TIMESTAMPTZ := now();
  v_required_party_ids  UUID[];
  v_snapshot_party_ids  UUID[];
  v_digest              TEXT;
  v_missing_email_count INT;
BEGIN
  SET LOCAL lock_timeout = '3s';

  IF p_sheet_id IS NULL OR p_actor_user_id IS NULL OR p_claim_token IS NULL OR p_party_identity_snapshot IS NULL THEN
    RAISE EXCEPTION 'p_sheet_id, p_actor_user_id, p_claim_token and p_party_identity_snapshot are required'
      USING ERRCODE = 'invalid_parameter_value';
  END IF;

  IF p_lease_seconds < 60 OR p_lease_seconds > 1800 THEN
    RAISE EXCEPTION 'claim lease must be between 60 and 1800 seconds'
      USING ERRCODE = 'invalid_parameter_value';
  END IF;

  -- LOCK ORDER (1 of 2): the sheet row first.
  SELECT * INTO v_sheet
    FROM public.split_sheets
   WHERE id = p_sheet_id
   FOR NO KEY UPDATE;

  IF NOT FOUND THEN
    RETURN QUERY SELECT 'not_found'::TEXT, NULL::UUID, NULL::TEXT, NULL::UUID[], NULL::TEXT;
    RETURN;
  END IF;

  IF v_sheet.initiator_user_id IS DISTINCT FROM p_actor_user_id THEN
    RETURN QUERY SELECT 'forbidden'::TEXT, v_sheet.id, v_sheet.status, NULL::UUID[], NULL::TEXT;
    RETURN;
  END IF;

  -- Mirrors claim_esign_mint()'s own eligibility set (migration 216) --
  -- mintable from 'approved' or 'draft' only. Re-checked here, under the
  -- sheet lock, rather than trusted from the route's earlier unlocked
  -- read -- the exact gap C-1 found.
  IF v_sheet.status NOT IN ('approved', 'draft') THEN
    RETURN QUERY SELECT 'frozen'::TEXT, v_sheet.id, v_sheet.status, NULL::UUID[], NULL::TEXT;
    RETURN;
  END IF;

  -- LOCK ORDER (2 of 2): then the party rows, ascending id. FOR NO KEY
  -- UPDATE cannot appear in the same SELECT as an aggregate (postgres
  -- raises 0A000), so the lock and the array_agg below are two statements.
  PERFORM 1
    FROM public.split_sheet_parties
   WHERE split_sheet_id = v_sheet.id
   ORDER BY id
   FOR NO KEY UPDATE;

  SELECT array_agg(id ORDER BY id)
    INTO v_required_party_ids
    FROM public.split_sheet_parties
   WHERE split_sheet_id = v_sheet.id;

  IF v_required_party_ids IS NULL OR array_length(v_required_party_ids, 1) IS NULL THEN
    RETURN QUERY SELECT 'not_eligible'::TEXT, v_sheet.id, v_sheet.status, NULL::UUID[], NULL::TEXT;
    RETURN;
  END IF;

  SELECT count(*) INTO v_missing_email_count
    FROM public.split_sheet_parties
   WHERE split_sheet_id = v_sheet.id
     AND (email IS NULL OR btrim(email) = '');

  IF v_missing_email_count > 0 THEN
    RETURN QUERY SELECT 'missing_email'::TEXT, v_sheet.id, v_sheet.status, NULL::UUID[], NULL::TEXT;
    RETURN;
  END IF;

  -- The caller's resolved-identity snapshot must name EXACTLY the parties
  -- locked above -- no fewer (a party added after the caller resolved
  -- identities, before this call), no more (a stale snapshot from before a
  -- party was removed), and no party id belonging to a different sheet (a
  -- snapshot built for the wrong sheet entirely). This is C-1's second
  -- compound finding: "p_signers... never validated for membership in the
  -- locked sheet" -- checked HERE at prepare time for the snapshot, and
  -- again at finalize time for the actual signer set (below).
  SELECT array_agg(DISTINCT (elem->>'partyId')::UUID ORDER BY (elem->>'partyId')::UUID)
    INTO v_snapshot_party_ids
    FROM jsonb_array_elements(p_party_identity_snapshot) AS elem;

  IF v_snapshot_party_ids IS DISTINCT FROM v_required_party_ids THEN
    RETURN QUERY SELECT 'snapshot_mismatch'::TEXT, v_sheet.id, v_sheet.status, v_required_party_ids, NULL::TEXT;
    RETURN;
  END IF;

  -- The digest covers only the fields this function can read and
  -- re-verify authoritatively under lock -- the sheet's title and each
  -- party's shape (name/email/role/split). It deliberately does NOT cover
  -- legal_name/pro/ipi/publishing_designee/administrator -- see the
  -- agreement_digest column comment above for why, and why that is a
  -- separate, already-existing gate rather than a gap in this one.
  SELECT pg_catalog.encode(
    extensions.digest(
      v_sheet.song_name || '|' ||
      -- The three descriptive split_sheets columns the rendered PDF prints
      -- alongside the splits (renderSplitSheet's artistName, albumProjectTitle
      -- and recordLabel, built into agreementInput by mint-envelope). Omitting
      -- them let an edit in the prepare -> render -> finalize window produce a
      -- BILLED, recorded envelope whose signed document named a different
      -- artist, album or label than the sheet held, with split_sheet_finalize_mint
      -- still returning 'ok'. No money moved, splits and party identity being
      -- covered already, but the signed document is the artifact C-1 exists to
      -- protect. coalesce because all three are nullable TEXT (063:50-52) and a
      -- NULL anywhere in a || chain makes the WHOLE digest NULL -- which would
      -- compare equal on both sides and silently disarm the check.
      coalesce(v_sheet.artist_name, '') || '|' ||
      coalesce(v_sheet.album_project_title, '') || '|' ||
      coalesce(v_sheet.record_label, '') || '|' ||
      string_agg(
        p.id::text || ':' || p.name || ':' || coalesce(p.email, '') || ':' ||
        coalesce(p.role, '') || ':' || p.split_percentage::text,
        ',' ORDER BY p.id
      ),
      'sha256'
    ),
    'hex'
  )
    INTO v_digest
    FROM public.split_sheet_parties p
   WHERE p.split_sheet_id = v_sheet.id;

  -- Existing envelope check, mirroring claim_esign_mint()'s own
  -- eligibility (migration 216) -- an active or completed envelope
  -- already exists for this sheet.
  IF EXISTS (
    SELECT 1 FROM public.esign_envelopes
     WHERE split_sheet_id = v_sheet.id
       AND status IN ('pending', 'completing', 'completed')
  ) THEN
    RETURN QUERY SELECT 'existing'::TEXT, v_sheet.id, v_sheet.status, v_required_party_ids, v_digest;
    RETURN;
  END IF;

  -- Claim creation. No separate lock needed on esign_mint_claims: every
  -- caller reaches this line only after taking the EXCLUSIVE sheet lock
  -- above, so two concurrent prepare calls for the SAME sheet can never
  -- race each other here -- the second one queues behind the first at the
  -- sheet lock, and by the time it proceeds the first has already
  -- committed or rolled back.
  INSERT INTO public.esign_mint_claims (
    instrument_kind, subject_id, actor_user_id, claim_token, claimed_at,
    agreement_digest, required_party_ids, party_identity_snapshot, prepared_at
  ) VALUES (
    'split_sheet', v_sheet.id, p_actor_user_id, p_claim_token, v_now,
    v_digest, v_required_party_ids, p_party_identity_snapshot, v_now
  )
  ON CONFLICT (instrument_kind, subject_id) DO NOTHING;

  IF FOUND THEN
    RETURN QUERY SELECT 'ok'::TEXT, v_sheet.id, v_sheet.status, v_required_party_ids, v_digest;
    RETURN;
  END IF;

  SELECT * INTO v_claim
    FROM public.esign_mint_claims
   WHERE instrument_kind = 'split_sheet' AND subject_id = v_sheet.id
   FOR UPDATE;

  -- Once a provider id exists, automatic retries stay blocked until a
  -- reconciliation worker or operator attaches/voids that provider object
  -- (same discipline as claim_esign_mint()).
  IF v_claim.provider_request_id IS NOT NULL THEN
    RETURN QUERY SELECT 'reconcile'::TEXT, v_sheet.id, v_sheet.status, v_required_party_ids, v_digest;
    RETURN;
  END IF;

  IF v_claim.claimed_at >= v_now - make_interval(secs => p_lease_seconds) THEN
    RETURN QUERY SELECT 'busy'::TEXT, v_sheet.id, v_sheet.status, v_required_party_ids, v_digest;
    RETURN;
  END IF;

  -- Stale claim (lease expired, never completed) -- reclaim it, same
  -- semantics as claim_esign_mint()'s own stale-reclaim branch.
  UPDATE public.esign_mint_claims
     SET actor_user_id = p_actor_user_id,
         claim_token = p_claim_token,
         claimed_at = v_now,
         provider_request_id = NULL,
         provider_template_id = NULL,
         provider_recorded_at = NULL,
         agreement_digest = v_digest,
         required_party_ids = v_required_party_ids,
         party_identity_snapshot = p_party_identity_snapshot,
         prepared_at = v_now
   WHERE instrument_kind = 'split_sheet' AND subject_id = v_sheet.id;

  RETURN QUERY SELECT 'ok'::TEXT, v_sheet.id, v_sheet.status, v_required_party_ids, v_digest;
END;
$$;

REVOKE ALL ON FUNCTION public.split_sheet_prepare_mint(UUID, UUID, UUID, JSONB, INTEGER)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.split_sheet_prepare_mint(UUID, UUID, UUID, JSONB, INTEGER)
  TO service_role;

COMMENT ON FUNCTION public.split_sheet_prepare_mint(UUID, UUID, UUID, JSONB, INTEGER) IS
  'NEW (closes review finding C-1). Locks the sheet and every party row, re-derives ownership and mint eligibility, verifies the caller''s resolved-identity snapshot names exactly the locked party set, persists that snapshot plus a digest of the sheet''s own mutable facts and the required signer set, and creates the mint claim -- replacing claim_esign_mint() for split_sheet so locking and claiming happen in the SAME transaction instead of two. The route renders the PDF from the snapshot this call locks in, then calls split_sheet_finalize_mint, which re-verifies the digest and signer set before writing anything. Does not hold any lock across the provider HTTP call -- that call happens entirely between this function and finalize_mint. SECURITY INVOKER, service_role only.';


-- ─── (4) public.split_sheet_finalize_mint ────────────────────────────────
-- The LOCAL half of app/api/split-sheets/[id]/mint-envelope/route.ts's
-- steps 6-8 (persist the envelope + signers, apply the fast-lane backfill,
-- freeze the sheet, persist tokens) PLUS completing the atomic mint claim
-- in the SAME transaction. Everything before this call -- the pre-flight
-- gates, split_sheet_prepare_mint, the PDF render, the DocuSeal
-- createRequest call, record_esign_mint_provider() -- stays in the route
-- exactly where it is: an RPC cannot make an external HTTP call
-- transactional, and this function does not pretend otherwise (see the
-- file header).
--
-- REVISED for C-1: no longer accepts a party-identity snapshot as a
-- parameter (that invited exactly the binding review found -- a caller
-- could hand this function anything). The snapshot it writes into
-- esign_envelopes now comes from the esign_mint_claims row
-- split_sheet_prepare_mint locked in. This function instead re-derives
-- the sheet's current mutable-facts digest under lock and refuses
-- (outcome snapshot_stale) if it no longer matches what prepare_mint
-- computed -- the direct proof that nothing edited the sheet in the
-- window between prepare and this call. It also validates p_signers
-- against the required_party_ids prepare_mint locked in (outcome
-- signer_mismatch on anything missing, duplicated, or foreign).
--
-- IDEMPOTENT ON BOTH SIDES OF A SUCCESSFUL COMMIT (M-3; the previous
-- revision was idempotent only BEFORE a commit). Any failure before the
-- final RETURN rolls back everything this function wrote, including the
-- envelope and signer inserts, so a retry before success is a clean first
-- attempt. A retry AFTER a successful commit is different: that commit
-- already deleted the matching esign_mint_claims row (via
-- complete_esign_mint_claim below), so the earlier revision's claim
-- lookup would find nothing and report claim_mismatch -- indistinguishable
-- from a forged or expired request, and wrong for a legitimate retry (a
-- lost response, a reconciliation worker re-running the same call). This
-- revision looks up an existing esign_envelopes row by
-- (split_sheet_id, docuseal_submission_id) FIRST, before the claim lookup
-- can fail, and returns it as a normal 'ok' when found.
CREATE OR REPLACE FUNCTION public.split_sheet_finalize_mint(
  p_sheet_id                UUID,
  p_claim_token             UUID,
  p_provider_request_id     TEXT,
  p_provider_template_id    TEXT,
  p_signers                 JSONB,   -- [{party_id, docuseal_submitter_id, signer_slug}, ...]
  p_is_fast_lane             BOOLEAN,
  p_token_expires_at         TIMESTAMPTZ
)
RETURNS TABLE (
  outcome      TEXT,  -- 'ok' | 'not_found' | 'claim_mismatch' | 'frozen' | 'snapshot_stale' | 'signer_mismatch'
  sheet_id     UUID,
  sheet_status TEXT,
  envelope_id  UUID
)
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_sheet                public.split_sheets%ROWTYPE;
  v_claim                public.esign_mint_claims%ROWTYPE;
  v_envelope_id          UUID;
  v_existing_envelope_id UUID;
  v_now                  TIMESTAMPTZ := now();
  v_current_digest       TEXT;
  v_signer_raw_count     INT;
  v_signer_party_ids     UUID[];
BEGIN
  SET LOCAL lock_timeout = '3s';

  IF p_sheet_id IS NULL OR p_claim_token IS NULL OR p_provider_request_id IS NULL THEN
    RAISE EXCEPTION 'p_sheet_id, p_claim_token and p_provider_request_id are required'
      USING ERRCODE = 'invalid_parameter_value';
  END IF;

  -- LOCK ORDER (1 of 2): the sheet row first.
  SELECT * INTO v_sheet
    FROM public.split_sheets
   WHERE id = p_sheet_id
   FOR NO KEY UPDATE;

  IF NOT FOUND THEN
    RETURN QUERY SELECT 'not_found'::TEXT, NULL::UUID, NULL::TEXT, NULL::UUID;
    RETURN;
  END IF;

  -- M-3 IDEMPOTENCY, checked BEFORE the claim lookup can fail (a prior
  -- successful call already deleted the claim row -- see the function
  -- comment above).
  SELECT id INTO v_existing_envelope_id
    FROM public.esign_envelopes
   WHERE split_sheet_id = v_sheet.id
     AND docuseal_submission_id = p_provider_request_id
   LIMIT 1;

  IF v_existing_envelope_id IS NOT NULL THEN
    RETURN QUERY SELECT 'ok'::TEXT, v_sheet.id, v_sheet.status, v_existing_envelope_id;
    RETURN;
  END IF;

  -- The claim is the idempotency boundary BEFORE a successful commit:
  -- split_sheet_prepare_mint has already run (in the route, before this
  -- call) and left exactly one esign_mint_claims row naming this sheet,
  -- this token, this provider request id. If no such row matches, either
  -- this call is a stale retry of an attempt a PREVIOUS call to this
  -- function already completed (checked above and already handled) or the
  -- token/request id were forged -- either way, nothing is written.
  SELECT * INTO v_claim
    FROM public.esign_mint_claims
   WHERE instrument_kind = 'split_sheet'
     AND subject_id = v_sheet.id
   FOR UPDATE;

  IF NOT FOUND
     OR v_claim.claim_token IS DISTINCT FROM p_claim_token
     OR v_claim.provider_request_id IS DISTINCT FROM p_provider_request_id THEN
    RETURN QUERY SELECT 'claim_mismatch'::TEXT, v_sheet.id, v_sheet.status, NULL::UUID;
    RETURN;
  END IF;

  -- LOCK ORDER (2 of 2): then the party rows, ascending id.
  PERFORM 1
    FROM public.split_sheet_parties
   WHERE split_sheet_id = v_sheet.id
   ORDER BY id
   FOR NO KEY UPDATE;

  -- C-1's CORE CLOSURE: recompute the SAME digest split_sheet_prepare_mint
  -- computed, under the SAME lock order, and refuse outright if the
  -- sheet's own rows changed since prepare. This is the direct proof that
  -- the document about to be recorded still matches the document that was
  -- rendered and sent to DocuSeal -- the window the review's verified-by-
  -- hand trace named (read at mint-envelope:128, render at :356, claim at
  -- :365, nothing holding the sheet across any of it).
  SELECT pg_catalog.encode(
    extensions.digest(
      v_sheet.song_name || '|' ||
      -- The three descriptive split_sheets columns the rendered PDF prints
      -- alongside the splits (renderSplitSheet's artistName, albumProjectTitle
      -- and recordLabel, built into agreementInput by mint-envelope). Omitting
      -- them let an edit in the prepare -> render -> finalize window produce a
      -- BILLED, recorded envelope whose signed document named a different
      -- artist, album or label than the sheet held, with split_sheet_finalize_mint
      -- still returning 'ok'. No money moved, splits and party identity being
      -- covered already, but the signed document is the artifact C-1 exists to
      -- protect. coalesce because all three are nullable TEXT (063:50-52) and a
      -- NULL anywhere in a || chain makes the WHOLE digest NULL -- which would
      -- compare equal on both sides and silently disarm the check.
      coalesce(v_sheet.artist_name, '') || '|' ||
      coalesce(v_sheet.album_project_title, '') || '|' ||
      coalesce(v_sheet.record_label, '') || '|' ||
      string_agg(
        p.id::text || ':' || p.name || ':' || coalesce(p.email, '') || ':' ||
        coalesce(p.role, '') || ':' || p.split_percentage::text,
        ',' ORDER BY p.id
      ),
      'sha256'
    ),
    'hex'
  )
    INTO v_current_digest
    FROM public.split_sheet_parties p
   WHERE p.split_sheet_id = v_sheet.id;

  IF v_current_digest IS DISTINCT FROM v_claim.agreement_digest THEN
    RETURN QUERY SELECT 'snapshot_stale'::TEXT, v_sheet.id, v_sheet.status, NULL::UUID;
    RETURN;
  END IF;

  -- Signer-set validation (C-1's compound finding on p_signers): exactly
  -- one signer per party in required_party_ids -- no missing, no
  -- duplicate, no party id from a different sheet (a foreign id cannot
  -- appear in required_party_ids by construction, since that array was
  -- built from THIS sheet's locked rows at prepare time).
  SELECT count(*), array_agg(DISTINCT (s->>'party_id')::UUID ORDER BY (s->>'party_id')::UUID)
    INTO v_signer_raw_count, v_signer_party_ids
    FROM jsonb_array_elements(p_signers) AS s;

  IF v_signer_raw_count IS DISTINCT FROM coalesce(array_length(v_signer_party_ids, 1), 0)
     OR v_signer_party_ids IS DISTINCT FROM v_claim.required_party_ids THEN
    RETURN QUERY SELECT 'signer_mismatch'::TEXT, v_sheet.id, v_sheet.status, NULL::UUID;
    RETURN;
  END IF;

  -- Defensive lifecycle re-check. Should be unreachable given the claim
  -- and digest checks above (both would already have failed), but costs
  -- nothing and matches the vocabulary the other three functions use.
  IF v_sheet.status = 'executed' THEN
    RETURN QUERY SELECT 'frozen'::TEXT, v_sheet.id, v_sheet.status, NULL::UUID;
    RETURN;
  END IF;

  -- MUTATE -- a fresh envelope row per attempt (P17-02: a void→re-mint
  -- cycle never overwrites the voided attempt). party_identity_snapshot
  -- comes from the LOCKED CLAIM ROW, never from a parameter (C-1).
  INSERT INTO public.esign_envelopes (
    split_sheet_id, docuseal_submission_id, docuseal_template_id,
    status, order_mode, billed, party_identity_snapshot
  ) VALUES (
    v_sheet.id, p_provider_request_id, p_provider_template_id,
    'pending', 'random', FALSE, v_claim.party_identity_snapshot
  )
  RETURNING id INTO v_envelope_id;

  INSERT INTO public.esign_envelope_signers (
    envelope_id, split_sheet_party_id, docuseal_submitter_id, signer_slug, status
  )
  SELECT v_envelope_id,
         (s->>'party_id')::UUID,
         s->>'docuseal_submitter_id',
         s->>'signer_slug',
         'pending'
    FROM jsonb_array_elements(p_signers) AS s;

  -- Fast lane backfills approval onto every party (P17-01, signature ⊃
  -- approval) so the sheet enters esign_pending at the same tier as one
  -- that reached it through the normal approve/counter loop.
  IF p_is_fast_lane THEN
    UPDATE public.split_sheet_parties
       SET approval_status = 'approved', approved_at = v_now
     WHERE split_sheet_id = v_sheet.id;
  END IF;

  -- Freeze the sheet. One write for both lanes, same as the route today.
  UPDATE public.split_sheets
     SET status = 'esign_pending',
         all_approved_at = CASE WHEN p_is_fast_lane THEN v_now ELSE all_approved_at END
   WHERE id = v_sheet.id;

  -- Persist tokens for every party lacking a live one -- mirrors the
  -- route's own reuse-existing-token-or-mint-fresh step exactly.
  UPDATE public.split_sheet_parties
     SET approval_token   = pg_catalog.encode(extensions.gen_random_bytes(32), 'hex'),
         token_expires_at = p_token_expires_at
   WHERE split_sheet_id = v_sheet.id
     AND approval_token IS NULL;

  -- Complete the mint claim IN THE SAME TRANSACTION -- a nested SECURITY
  -- DEFINER call (migration 216), the same atomicity discipline migration
  -- 198 section (h) uses for transfer_vault_project_custody(). On any
  -- failure above this call never runs and the claim stays live with its
  -- provider_request_id intact, which is exactly the state the void route
  -- needs to withdraw the orphaned envelope.
  PERFORM public.complete_esign_mint_claim(
    'split_sheet', v_sheet.id, p_claim_token, p_provider_request_id
  );

  RETURN QUERY SELECT 'ok'::TEXT, v_sheet.id, 'esign_pending'::TEXT, v_envelope_id;
END;
$$;

REVOKE ALL ON FUNCTION public.split_sheet_finalize_mint(UUID, UUID, TEXT, TEXT, JSONB, BOOLEAN, TIMESTAMPTZ)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.split_sheet_finalize_mint(UUID, UUID, TEXT, TEXT, JSONB, BOOLEAN, TIMESTAMPTZ)
  TO service_role;

COMMENT ON FUNCTION public.split_sheet_finalize_mint(UUID, UUID, TEXT, TEXT, JSONB, BOOLEAN, TIMESTAMPTZ) IS
  'The LOCAL half of mint-envelope: looks up an existing envelope by provider request id first (idempotent AFTER a successful commit, M-3), then re-verifies the esign_mint_claims row split_sheet_prepare_mint created -- the claim token/request id, the sheet''s current mutable-facts digest against the one prepare_mint locked in (refusing with snapshot_stale on any mismatch -- the direct closure of C-1), and the caller''s signer set against the required_party_ids prepare_mint locked in (refusing with signer_mismatch on missing/duplicate/foreign signers). Only then inserts the esign_envelopes + esign_envelope_signers rows (using the party_identity_snapshot the CLAIM holds, never a parameter), applies the fast-lane backfill, freezes the sheet to esign_pending, persists missing party tokens, and completes the mint claim -- all in one transaction. Idempotent on BOTH sides of a successful commit. Does NOT make the DocuSeal provider call atomic -- that call happens in the route between split_sheet_prepare_mint and this function and is explicitly out of scope (see file header). SECURITY INVOKER, service_role only.';


-- ─── (5) public.split_sheet_finalize_void ────────────────────────────────
-- Replaces the write half of app/api/split-sheets/[id]/void/route.ts's
-- normal path (steps 4-5: the local writes after the provider archive
-- call, which stays in the route since it is an external call this RPC
-- cannot make transactional). The resume path (void route 3b, no pending
-- envelope found) is a distinct recovery flow and is left to Task 2 to
-- decide whether it also calls an RPC.
--
-- REVISED for L-1/M-2. The previous revision took no actor parameter at
-- all and re-derived no authorization under its locks, directly
-- contradicting this file's header claim that every function re-derives
-- authorization after taking its locks -- true for the other four, false
-- for this one as written. p_actor_user_id is now required and checked
-- against initiator_user_id OR party membership, mirroring the route's
-- own `isInitiator || isParty` gate (void/route.ts:53-58) exactly.
--
-- p_has_counter is REMOVED (M-2): the previous revision trusted a boolean
-- the caller computed from an UNLOCKED read taken before the provider
-- archive call (void:81, used at :189 after the archive at :177) -- a
-- collaborator could counter during that network call and this function
-- would reset the sheet based on a now-stale snapshot. v_has_counter is
-- derived HERE, under the party-row lock, from a fresh read.
--
-- Takes the sheet id and envelope id as PLAIN ARGUMENTS rather than
-- reading a void-intent table or an esign_envelopes column -- Task 3 (the
-- durable void intent) has not yet decided which of those two shapes it
-- takes, and this function must not assume either.
CREATE OR REPLACE FUNCTION public.split_sheet_finalize_void(
  p_sheet_id                 UUID,
  p_actor_user_id             UUID,
  p_envelope_id              UUID,
  p_expected_envelope_status TEXT   -- caller-side CAS token, 198-style
)
RETURNS TABLE (
  outcome         TEXT,  -- 'ok' | 'not_found' | 'forbidden' | 'stale' | 'frozen'
  sheet_id        UUID,
  sheet_status    TEXT,
  envelope_id     UUID,
  envelope_status TEXT
)
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_sheet       public.split_sheets%ROWTYPE;
  v_envelope    public.esign_envelopes%ROWTYPE;
  v_now         TIMESTAMPTZ := now();
  v_has_counter BOOLEAN;
  v_new_status  TEXT;
  v_affected    INT;
BEGIN
  SET LOCAL lock_timeout = '3s';

  IF p_sheet_id IS NULL OR p_actor_user_id IS NULL OR p_envelope_id IS NULL OR p_expected_envelope_status IS NULL THEN
    RAISE EXCEPTION 'p_sheet_id, p_actor_user_id, p_envelope_id and p_expected_envelope_status are required'
      USING ERRCODE = 'invalid_parameter_value';
  END IF;

  -- LOCK ORDER (1 of 2): the sheet row first.
  SELECT * INTO v_sheet
    FROM public.split_sheets
   WHERE id = p_sheet_id
   FOR NO KEY UPDATE;

  IF NOT FOUND THEN
    RETURN QUERY SELECT 'not_found'::TEXT, NULL::UUID, NULL::TEXT, NULL::UUID, NULL::TEXT;
    RETURN;
  END IF;

  -- AUTHORIZATION, RE-DERIVED UNDER THE LOCK (L-1). Mirrors
  -- void/route.ts:53-58's `isInitiator || isParty` exactly: ANY named
  -- party may void, not only the initiator (P17-02, ESIGN-05) -- a
  -- collaborator who disagrees must be able to stop it without being at
  -- the mercy of the person they are objecting to.
  IF v_sheet.initiator_user_id IS DISTINCT FROM p_actor_user_id
     AND NOT EXISTS (
       SELECT 1 FROM public.split_sheet_parties
        WHERE split_sheet_id = v_sheet.id AND user_id = p_actor_user_id
     ) THEN
    RETURN QUERY SELECT 'forbidden'::TEXT, v_sheet.id, v_sheet.status, NULL::UUID, NULL::TEXT;
    RETURN;
  END IF;

  -- A fully executed document is immutable (lib/split-sheets/lifecycle.ts)
  -- and is never withdrawn through this path -- matches the route's own
  -- gate.
  IF v_sheet.status = 'executed' THEN
    RETURN QUERY SELECT 'frozen'::TEXT, v_sheet.id, v_sheet.status, NULL::UUID, NULL::TEXT;
    RETURN;
  END IF;

  -- LOCK ORDER (2 of 2): then the party rows, ascending id. v_has_counter
  -- is derived from THIS locked read (M-2), never from a caller-supplied
  -- boolean computed before the provider archive call.
  PERFORM 1
    FROM public.split_sheet_parties
   WHERE split_sheet_id = v_sheet.id
   ORDER BY id
   FOR NO KEY UPDATE;

  SELECT EXISTS (
    SELECT 1 FROM public.split_sheet_parties
     WHERE split_sheet_id = v_sheet.id AND approval_status = 'countered'
  ) INTO v_has_counter;

  SELECT * INTO v_envelope
    FROM public.esign_envelopes
   WHERE id = p_envelope_id AND split_sheet_id = v_sheet.id
   FOR NO KEY UPDATE;

  IF NOT FOUND THEN
    RETURN QUERY SELECT 'not_found'::TEXT, v_sheet.id, v_sheet.status, NULL::UUID, NULL::TEXT;
    RETURN;
  END IF;

  -- RULE 2 ADDITION, beyond what today's route checks: a completed
  -- envelope can NEVER be voided through this function, regardless of
  -- what the caller claims to expect. This is the direct fix for the
  -- plan survey's money-column finding (#2): the real spend surface
  -- (app/(admin)/admin/esign-usage) counts status='completed', and an
  -- unconditional status: 'completed' -> 'voided' write silently
  -- decrements that estimate. BINDS ONLY THIS FUNCTION (L-3; the previous
  -- revision's comment called this a "database-level fix", which
  -- overstated its reach): a direct service-role UPDATE against
  -- esign_envelopes, outside this function, could still flip a completed
  -- envelope to voided -- there is no trigger on esign_envelopes enforcing
  -- this as a table-wide invariant. Today's route only reaches this path
  -- through a query already filtered to status='pending', so that other
  -- path is latent rather than reachable from the UI; this function closes
  -- the path for ITS OWN callers only. A universal guarantee would need a
  -- transition trigger on esign_envelopes covering every write path, which
  -- is explicitly not what this migration adds.
  IF v_envelope.status = 'completed' THEN
    RETURN QUERY SELECT 'frozen'::TEXT, v_sheet.id, v_sheet.status, v_envelope.id, v_envelope.status;
    RETURN;
  END IF;

  IF v_envelope.status IS DISTINCT FROM p_expected_envelope_status THEN
    RETURN QUERY SELECT 'stale'::TEXT, v_sheet.id, v_sheet.status, v_envelope.id, v_envelope.status;
    RETURN;
  END IF;

  -- CAS on the envelope's observed status, literal per the plan's ask.
  UPDATE public.esign_envelopes
     SET status = 'voided', voided_at = v_now, billed = FALSE
   WHERE id = v_envelope.id
     AND status = p_expected_envelope_status;

  GET DIAGNOSTICS v_affected = ROW_COUNT;
  IF v_affected <> 1 THEN
    RETURN QUERY SELECT 'stale'::TEXT, v_sheet.id, v_sheet.status, v_envelope.id, v_envelope.status;
    RETURN;
  END IF;

  v_new_status := CASE WHEN v_has_counter THEN 'countered' ELSE 'pending_approval' END;

  -- CAS on the sheet's observed status, with an explicit affected-row
  -- check (M-2's second ask) -- a CAS loss here would be unreachable in
  -- practice (this function already holds the sheet's exclusive lock from
  -- the SELECT ... FOR NO KEY UPDATE above, so nothing else could have
  -- changed v_sheet.status since), but RAISEs rather than silently
  -- returning a status that was never written, matching the discipline
  -- the other three functions already use for their own CAS writes.
  UPDATE public.split_sheets
     SET status = v_new_status
   WHERE id = v_sheet.id
     AND status = v_sheet.status;

  GET DIAGNOSTICS v_affected = ROW_COUNT;
  IF v_affected <> 1 THEN
    RAISE EXCEPTION 'split_sheet_finalize_void: sheet % was not updated (expected exactly one row, CAS lost)', v_sheet.id
      USING ERRCODE = 'data_exception';
  END IF;

  RETURN QUERY SELECT 'ok'::TEXT, v_sheet.id, v_new_status, v_envelope.id, 'voided'::TEXT;
END;
$$;

REVOKE ALL ON FUNCTION public.split_sheet_finalize_void(UUID, UUID, UUID, TEXT)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.split_sheet_finalize_void(UUID, UUID, UUID, TEXT)
  TO service_role;

COMMENT ON FUNCTION public.split_sheet_finalize_void(UUID, UUID, UUID, TEXT) IS
  'Atomic replacement for the local-write half of app/api/split-sheets/[id]/void/route.ts''s normal path (not the resume/recovery path). Re-derives authorization under the sheet lock (initiator OR named party, L-1) and derives has-counter fresh under the party-row lock rather than trusting a caller-supplied boolean computed before the provider archive call (M-2). Marks the named envelope voided with CAS on its observed status and resets the sheet to countered or pending_approval, atomically, with CAS and an explicit affected-row check on the sheet''s observed status too. Refuses to void a status=completed envelope outright, regardless of the caller''s expected-status argument -- binds only this function, not a table-wide invariant (L-3; see the in-body comment). Takes sheet id and envelope id as plain arguments; assumes nothing about Task 3''s void-intent storage shape. SECURITY INVOKER, service_role only.';

NOTIFY pgrst, 'reload schema';
