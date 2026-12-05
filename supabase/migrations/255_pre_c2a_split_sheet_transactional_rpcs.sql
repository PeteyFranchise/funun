-- ============================================================
-- Funūn — Phase 50.5 (buyer-song-unit), the pre-C2a RPC slice.
-- Migration 255: six transactional RPCs closing the split-sheet /
--                e-sign races the slice plan documents (50.5-PRE-C2A-
--                RPC-PLAN.md) — split_sheet_approve_or_counter,
--                split_sheet_send_for_approval, split_sheet_prepare_mint,
--                split_sheet_begin_provider_mint, split_sheet_finalize_mint,
--                split_sheet_finalize_void — plus a re-declaration of
--                migration 216's release_esign_mint_claim.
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
-- REVISED AGAIN 2026-12-01 after CODEX-RESPONSE-261201-counter-during-
-- mint.md, ruling (D), Severity Critical. That ruling corrected two
-- things this file previously claimed or implied. Primary: the
-- all-action mint-in-progress refusal in approve_or_counter and
-- send_for_approval compared the CALLER's lease duration against
-- SOMEBODY ELSE's claim, and this file previously relied on
-- finalize_mint's digest check as the primary, sufficient defense against
-- a counter landing mid-mint -- it is neither primary nor sufficient,
-- because a provider request proceeding over an active objection is
-- itself the defect, regardless of whether
-- split_percentage has been rewritten by the time finalize runs. A
-- provider request issued while a party has countered means DocuSeal is
-- billed to sign terms that party has formally disputed; that is a
-- contradictory rights record, not merely a stale-status label. This
-- revision adds split_sheet_begin_provider_mint — a durable
-- claim_state='provider_in_flight' fence established transactionally
-- immediately before the first charge-capable DocuSeal call, honored by
-- the counter refusals regardless of the original preparation lease —
-- and corrects approve_or_counter's refusal to be COUNTER-ONLY (an
-- approval must always land; it is additive assent and does not change
-- what the PDF says). Secondary, a defect neither this ruling's
-- predecessor review nor the first draft of this ruling's question had
-- named: approve_or_counter's status reducer let one party's approval
-- erase a sibling's objection at the sheet level (CASE WHEN v_all_approved
-- THEN 'approved' ELSE 'pending_approval' END had no countered branch).
-- Both defects were measured against a real PostgreSQL 17 instance, not
-- inferred -- see scripts/pre-c2a-rpc-verify/probe-mint-counter-fence.mjs
-- and its README entry for the concurrency tests and mutation verification
-- this revision added.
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
-- second privileged owner for nothing. Every NEW function this file
-- introduces for the five-RPC mint/approval protocol follows this
-- contract. TWO functions in this file are re-declarations of a migration
-- 216 function identity (release_esign_mint_claim, section (6); and
-- claim_esign_mint, section (0b), added 2026-12-03) and stay SECURITY
-- DEFINER, matching the identity they re-declare -- named explicitly here
-- rather than silently excepted by the bullet list below, which otherwise
-- describes every function in this file:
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
--
-- NAMED 2026-12-01, PARTIALLY CORRECTED 2026-12-03 -- per
-- CODEX-RESPONSE-261201-counter-during-mint.md, ruling (D): migration
-- 216's claim_esign_mint() remains the only writer the un-migrated routes
-- call, and (at that time) it never populated lease_expires_at, claim_state
-- or fence_token at all, so a split_sheet claim it wrote stayed a
-- NULL-lease, NULL-state row for as long as those routes kept calling it.
-- The counter refusals' lease arm and claim_state arm were both
-- unreachable for such a row (NULL never counts as live, by design).
--
-- CORRECTED 2026-12-03 per CODEX-RESPONSE-261203-fence-and-route-wiring.md's
-- Critical finding: that gap was not merely "unreachable until Task 2
-- wires the routes" as this note previously implied -- it was a live
-- mixed-protocol duplicate-billing path for the entire window between
-- this migration's apply and Task 2's route cutover completing (and the
-- symmetric flag-rollback window after). claim_esign_mint() is now
-- RE-DECLARED in this same file (section (0b) below) to tag every
-- split_sheet claim it writes with claim_state='legacy_provider_pending'
-- instead of leaving it NULL, and every claim_state check in this file
-- (prepare_mint's reconcile branch, both counter-refusal arms, and
-- claim_esign_mint's own reclaim check) now treats that value exactly like
-- 'provider_in_flight': never auto-reclaimed, always requiring
-- reconciliation. The residual that remains, correctly scoped this time:
-- a split_sheet claim orphaned by a legacy process death blocks
-- prepare_mint, both counter paths, and claim_esign_mint's own reclaim
-- until an operator reconciles it (see the README's operator inventory
-- query) -- the owner's explicitly accepted cost, preferred over a second
-- provider charge. Nothing in this migration calls any of these seven RPCs
-- today, so the migration itself remains inert regardless of this fix.
-- ============================================================

-- Idempotent guard matching migration 111's precedent: pgcrypto is already
-- installed on production (111 put it in `extensions`), this statement is
-- a no-op there and makes the scratch-verify harness self-sufficient.
-- ─── APPLY ENVELOPE ─────────────────────────────────────────────────────
-- Added 2026-12-05. This migration had NO explicit transaction, and it was
-- the only one in its neighbourhood without one: 247, 248, 251, 252, 253, 254
-- and the 216 it re-declares functions from are all BEGIN/COMMIT pairs.
--
-- Why that mattered. The last statement in this file is an unbounded UPDATE
-- repairing stale split_sheets.all_approved_at rows. Without an envelope, a
-- failure there leaves eight replaced functions committed, the repair not
-- done, and the PostgREST schema reload never sent -- a half-applied
-- migration whose halves disagree. The scratch harness never showed this,
-- because it sends the whole file as one multi-statement query and
-- PostgreSQL wraps that in an implicit transaction; `supabase db push` and a
-- Dashboard paste are different mechanisms and neither was verified to wrap.
--
-- SET LOCAL, so both timeouts die with this transaction and leak into no
-- later session.
--
-- lock_timeout exists because this file takes ACCESS EXCLUSIVE twice: the
-- ALTER TABLE below, and the DO block's DROP-then-ADD of the claim_state
-- CHECK constraint, which also validates by scanning. Failing fast and
-- rolling back whole is strictly better than holding that lock while
-- production queues behind it. If the apply times out, retry it in a quieter
-- window -- a timeout here is the control working, not a defect.
--
-- statement_timeout is the generous one, sized for the backfill rather than
-- the DDL. Both backfills are idempotent, so a retry after a timeout is safe.
BEGIN;

SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '120s';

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
  ADD COLUMN IF NOT EXISTS prepared_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS lease_expires_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS claim_state TEXT,
  ADD COLUMN IF NOT EXISTS fence_token BIGINT,
  ADD COLUMN IF NOT EXISTS provider_in_flight_at TIMESTAMPTZ;

-- Added 2026-12-01 after CODEX-RESPONSE-261201-counter-during-mint.md,
-- ruling (D). ADD CONSTRAINT has no IF NOT EXISTS form, so this guard
-- block is the replay-safe shape (applying this file twice must succeed
-- both times). NULL is allowed: a row written by migration 216's
-- claim_esign_mint() (still the only writer until route wiring lands) never
-- populates claim_state at all.
--
-- WIDENED 2026-12-03 per CODEX-RESPONSE-261203-fence-and-route-wiring.md's
-- Critical finding and the owner's ruling: adds 'legacy_provider_pending'.
-- A migration-216 claim_esign_mint() claim for instrument_kind='split_sheet'
-- is now tagged with this value (by the re-declared claim_esign_mint()
-- below) instead of staying NULL, because the owner ruled that such a claim
-- must be treated as potentially provider-in-flight -- never
-- auto-reclaimable, always requiring reconciliation -- rather than inferred
-- safe from a NULL/NULL/NULL column shape. blanket_agreement claims are
-- UNTOUCHED: the re-declared claim_esign_mint() only ever writes this value
-- for instrument_kind='split_sheet', so a blanket_agreement row's
-- claim_state stays NULL exactly as migration 216 left it. This guard is
-- written as DROP-IF-EXISTS-THEN-ADD rather than the narrower
-- IF-NOT-EXISTS-THEN-ADD form the 2026-12-01 revision used, because that
-- form correctly widens a constraint that may already exist with the
-- narrower two-value CHECK from an earlier application of this
-- still-unapplied file, rather than silently leaving the old, narrower
-- CHECK in place.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conname = 'esign_mint_claims_claim_state_check'
       AND conrelid = 'public.esign_mint_claims'::regclass
  ) THEN
    ALTER TABLE public.esign_mint_claims
      DROP CONSTRAINT esign_mint_claims_claim_state_check;
  END IF;
  ALTER TABLE public.esign_mint_claims
    ADD CONSTRAINT esign_mint_claims_claim_state_check
    CHECK (claim_state IS NULL OR claim_state IN ('prepared', 'provider_in_flight', 'legacy_provider_pending'));
END
$$;

-- Backfill, added 2026-12-03, same ruling. Existing esign_mint_claims rows
-- at the moment this migration applies were written exclusively by
-- migration 216's original claim_esign_mint() (nothing else has ever
-- written this table), so every split_sheet row with claim_state IS NULL at
-- apply time is, by construction, a migration-216 claim -- made explicit
-- here rather than left to be inferred from NULL at read time, which is
-- exactly the inference the Critical finding showed is unsafe.
-- blanket_agreement rows are deliberately excluded (WHERE instrument_kind =
-- 'split_sheet' only): the owner's ruling is scoped to split_sheet claims,
-- and this migration's new state machine (prepare_mint /
-- begin_provider_mint / the counter fences / finalize_mint) never reads
-- claim_state for a blanket_agreement subject_id in the first place, so
-- tagging those rows would change nothing except the value of a column
-- nothing reads for that instrument kind. Idempotent: re-running this
-- UPDATE after it has already run finds no matching rows (every split_sheet
-- row it could touch already carries 'legacy_provider_pending', and no
-- writer in this migration ever resets a split_sheet row's claim_state back
-- to NULL).
UPDATE public.esign_mint_claims
   SET claim_state = 'legacy_provider_pending'
 WHERE instrument_kind = 'split_sheet'
   AND claim_state IS NULL;

COMMENT ON COLUMN public.esign_mint_claims.lease_expires_at IS
  'Added 2026-12-01 per CODEX-RESPONSE-261201-counter-during-mint.md, ruling (D). Written by split_sheet_prepare_mint on both the insert and the reclaim path, as now() + the caller''s own p_lease_seconds. split_sheet_approve_or_counter and split_sheet_send_for_approval compare against THIS persisted value, never a fixed duration, when deciding whether a counter must be refused -- a NULL value deliberately does NOT count as lease-live (no coalesce to a fallback), because a fallback would reintroduce exactly the fixed-duration defect the ruling rejects. split_sheet_begin_provider_mint also requires this lease to still be valid before it will transition the claim.';
COMMENT ON COLUMN public.esign_mint_claims.claim_state IS
  'Added 2026-12-01 per CODEX-RESPONSE-261201-counter-during-mint.md, ruling (D). Two writers: split_sheet_prepare_mint writes ''prepared'' (insert and reclaim); split_sheet_begin_provider_mint transitions ''prepared'' -> ''provider_in_flight'' in one transaction under the sheet lock. NULL means this row was written by migration 216''s claim_esign_mint() instead -- a real case until the route wiring in Task 2 of the parent slice plan switches split_sheet mints over to prepare_mint/begin_provider_mint. Read by the counter refusal in approve_or_counter and send_for_approval (the provider_in_flight arm fires regardless of the lease), by prepare_mint''s reconcile branch, and by release_esign_mint_claim.';
COMMENT ON COLUMN public.esign_mint_claims.fence_token IS
  'Added 2026-12-01 per CODEX-RESPONSE-261201-counter-during-mint.md, ruling (D). Server-issued, never caller-supplied: 1 on insert, coalesce(fence_token,0)+1 on every reclaim by split_sheet_prepare_mint. Required by split_sheet_begin_provider_mint, which refuses (outcome fence_lost) when the caller''s token does not match the stored one. Its scope is honest and no broader than this: it discriminates WITHIN one claim row''s lifetime, which is exactly the superseded-minter case the ruling names (a minter who reclaimed after this caller observed the earlier fence value). claim_token is what discriminates ACROSS claim rows, since the row is deleted on complete/release and the fence counter restarts from 1 on the next insert.';
COMMENT ON COLUMN public.esign_mint_claims.provider_in_flight_at IS
  'Added 2026-12-01 per CODEX-RESPONSE-261201-counter-during-mint.md, ruling (D). Stamped by split_sheet_begin_provider_mint at the moment it transitions claim_state to ''provider_in_flight'', immediately before the route''s first charge-capable DocuSeal call. NULL until that transition. Diagnostic only -- the refusal logic reads claim_state, not this timestamp.';

COMMENT ON COLUMN public.esign_mint_claims.agreement_digest IS
  'sha256(hex) over every split_sheets field the rendered PDF prints -- song_name, artist_name, album_project_title, record_label -- plus every party''s id/name/email/role/split_percentage, as locked by split_sheet_prepare_mint. The three descriptive columns were added 2026-12-01 after a route survey found the PDF prints them while the digest did not cover them, so an edit in the prepare/render/finalize window produced a billed envelope whose signed document disagreed with the sheet and finalize still returned ok. split_sheet_finalize_mint and split_sheet_begin_provider_mint recompute this under the same locks and refuse (outcome snapshot_stale) if it no longer matches -- the direct fix for review finding C-1. Deliberately does NOT cover legal_name/pro/ipi/publishing_designee/administrator: those are resolved live by resolvePartyIdentitiesForSheet() in TypeScript (collaborator claims, user_profiles overlays), and a second SQL re-implementation of that resolution would be the exact multiple-sources-of-truth defect migration 228 fixed. That drift has its own existing gate (the route''s identityDriftSinceLastAction check, run fresh immediately before prepare). Also deliberately does NOT cover approval_status or counter_proposal, added 2026-12-01 per CODEX-RESPONSE-261201-counter-during-mint.md, ruling (D), answer 5: this digest answers whether the document''s REPRESENTED TERMS changed; approval_status and counter_proposal answer whether the workflow remains ELIGIBLE to send those terms for signature. Those are two separate invariants, which is why every mint RPC checks for a countered party row explicitly (outcome objection_detected / mint_in_progress) rather than folding that check into this digest -- mixing document content with lifecycle authority here would be a category error, and would also make an ordinary approval (which must always be allowed to land during a mint) look like a stale-document change it is not.';
COMMENT ON COLUMN public.esign_mint_claims.required_party_ids IS
  'Every split_sheet_parties.id on this sheet, ascending, as locked by split_sheet_prepare_mint. split_sheet_finalize_mint validates p_signers against this exact set: one signer per id, no missing, no duplicate, no id from a different sheet (impossible by construction, since this array is built from THIS sheet''s locked rows).';
COMMENT ON COLUMN public.esign_mint_claims.party_identity_snapshot IS
  'The caller-resolved identity array (resolvePartyIdentitiesForSheet() output), persisted verbatim by split_sheet_prepare_mint under lock. split_sheet_finalize_mint reads this column to build the esign_envelopes row -- finalize no longer accepts a snapshot as a parameter, so a caller cannot hand it something other than what prepare already validated and locked in.';

-- ─── (0b) public.claim_esign_mint — re-declared ─────────────────────────
-- Added 2026-12-03 per CODEX-RESPONSE-261203-fence-and-route-wiring.md's
-- Critical finding and the owner's ruling. Migration 216's FILE is
-- untouched -- it is applied in production and checksum-pinned
-- (scripts/verify-beta-security-migrations.mjs) -- but CREATE OR REPLACE
-- FUNCTION from THIS file changes the database OBJECT without touching the
-- pinned file text, the same discipline section (6)'s
-- release_esign_mint_claim re-declaration below already uses.
--
-- CRITICAL NON-REGRESSION: this function serves TWO instrument kinds.
-- 'split_sheet' from app/api/split-sheets/[id]/mint-envelope/route.ts (and
-- the other three un-migrated split-sheet routes, while the flag is off),
-- and 'blanket_agreement' from lib/sync-library/mint-agreement.ts. The
-- blanket-agreement path is unrelated to this slice and MUST behave
-- EXACTLY as migration 216 wrote it. The body below is 216's text,
-- line-for-line, with exactly two kinds of change, both scoped to
-- instrument_kind = 'split_sheet' only:
--
--   1. The INSERT and the reclaim UPDATE now also write claim_state --
--      'legacy_provider_pending' for split_sheet, NULL (unchanged) for
--      blanket_agreement -- so a NEW legacy claim created during the dark
--      period, or an EXISTING one re-touched by this same function, is
--      explicitly tagged rather than left to be inferred from NULL.
--   2. A new check -- "IF v_claim.claim_state IS NOT NULL THEN RETURN
--      'reconcile'" -- added immediately after 216's own provider_request_id
--      check and BEFORE 216's own claimed_at-age busy/reclaim check. This
--      is the owner's ruling applied symmetrically: once a split_sheet
--      claim carries either UNCERTAIN claim_state --
--      'legacy_provider_pending' (this function's own tag) or
--      'provider_in_flight' (written by split_sheet_begin_provider_mint)
--      -- it is never auto-reclaimed by age again, through any entry
--      point, by either protocol. ('prepared' was in this list until it
--      was narrowed out on 2026-12-03: it carries provably zero provider
--      exposure, and including it bought a permanent dead end rather than
--      any safety -- see the in-body comment at the gate.) This closes
--      the FLAG-ROLLBACK direction of the Critical finding: a request that
--      called split_sheet_prepare_mint while the flag was on, followed by
--      a flag rollback that routes the NEXT request for the same subject
--      back through this function, must not have this function silently
--      reclaim that still-outstanding migration-255 claim just because its
--      own claimed_at has aged past p_lease_seconds -- the exact mechanism
--      the Critical finding measured in the opposite direction. For
--      blanket_agreement, v_claim.claim_state is always NULL (nothing in
--      this migration ever sets it for that instrument kind), so this new
--      check never fires and the age-based reclaim 216 always supported
--      for blanket_agreement is byte-for-byte unchanged -- proved by this
--      revision's own test 8 (the blanket_agreement regression suite in
--      probe-legacy-cutover-fence.mjs).
--
-- Every eligibility branch, the existing/reconcile/provider_request_id
-- check, the claimed_at-age busy check, and the
-- ON CONFLICT (instrument_kind, subject_id) DO NOTHING all stay exactly as
-- 216 wrote them. SECURITY DEFINER, not INVOKER, matching 216 (this is a
-- re-declaration of that function's identity, not a new one; the other
-- five functions in this file are SECURITY INVOKER, by design, as the
-- header above states).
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
    instrument_kind, subject_id, actor_user_id, claim_token, claimed_at, claim_state
  ) VALUES (
    p_instrument_kind, p_subject_id, p_actor_user_id, p_claim_token, NOW(),
    CASE WHEN p_instrument_kind = 'split_sheet' THEN 'legacy_provider_pending' ELSE NULL END
  ) ON CONFLICT (instrument_kind, subject_id) DO NOTHING;
  IF FOUND THEN RETURN 'claimed'; END IF;

  SELECT * INTO v_claim
  FROM public.esign_mint_claims
  WHERE instrument_kind = p_instrument_kind AND subject_id = p_subject_id
  FOR UPDATE;

  -- Once a provider id exists, automatic retries stay blocked until a
  -- reconciliation worker or operator attaches/voids that provider object.
  IF v_claim.provider_request_id IS NOT NULL THEN RETURN 'reconcile'; END IF;

  -- NEW 2026-12-03, per the owner's ruling (see the function-level comment
  -- above for the full reasoning). Checked BEFORE the claimed_at-age busy
  -- check below, same ordering discipline split_sheet_prepare_mint uses
  -- for its own, symmetric check.
  --
  -- NARROWED later the same day from `IS NOT NULL` to naming the two
  -- UNCERTAIN states, matching split_sheet_prepare_mint's sibling gate
  -- exactly. The broad version also caught 'prepared', which cost a
  -- permanent dead end for no safety gain: 'prepared' means
  -- split_sheet_prepare_mint ran and nothing has reached DocuSeal, because
  -- split_sheet_begin_provider_mint is the only path to the provider and it
  -- transitions the claim to 'provider_in_flight' BEFORE the route makes
  -- that call. So a 'prepared' claim carries provably zero provider
  -- exposure, while the broad gate made it unreclaimable through this
  -- function forever -- and this function is the legacy route's ONLY entry
  -- point, so with the flag off an interrupted flag-on mint stranded its
  -- sheet permanently.
  --
  -- The flag-rollback concern the broad version was reaching for is already
  -- covered three other ways, none of which depend on this gate: the
  -- reclaim below rewrites claim_token (so a superseded minter fails
  -- split_sheet_begin_provider_mint's claim_mismatch arm), it increments
  -- fence_token (fence_lost), and begin_provider_mint independently
  -- requires its own persisted lease to still be live (lease_expired). A
  -- reclaim here also cannot happen at all until the claim is older than
  -- the caller's lease, since the age check below returns 'busy' first.
  IF v_claim.claim_state IN ('provider_in_flight', 'legacy_provider_pending') THEN
    RETURN 'reconcile';
  END IF;

  IF v_claim.claimed_at >= NOW() - make_interval(secs => p_lease_seconds) THEN RETURN 'busy'; END IF;

  UPDATE public.esign_mint_claims
  SET actor_user_id = p_actor_user_id,
      claim_token = p_claim_token,
      claimed_at = NOW(),
      provider_request_id = NULL,
      provider_template_id = NULL,
      provider_recorded_at = NULL,
      claim_state = CASE WHEN p_instrument_kind = 'split_sheet' THEN 'legacy_provider_pending' ELSE NULL END
  WHERE instrument_kind = p_instrument_kind AND subject_id = p_subject_id;
  RETURN 'claimed';
END;
$$;

REVOKE ALL ON FUNCTION public.claim_esign_mint(TEXT, UUID, UUID, UUID, INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_esign_mint(TEXT, UUID, UUID, UUID, INTEGER) TO service_role;

COMMENT ON FUNCTION public.claim_esign_mint(TEXT, UUID, UUID, UUID, INTEGER) IS
  'Re-declared here 2026-12-03 per CODEX-RESPONSE-261203-fence-and-route-wiring.md''s Critical finding and the owner''s ruling (migration 216''s file is checksum-pinned and untouched). Body is 216''s claim/reconcile/busy/reclaim logic verbatim for BOTH instrument kinds, plus: (1) the INSERT and the reclaim UPDATE now also write claim_state = ''legacy_provider_pending'' for split_sheet (NULL, unchanged, for blanket_agreement), and (2) a claim in either UNCERTAIN claim_state -- ''legacy_provider_pending'' or ''provider_in_flight'' -- is never auto-reclaimed by claimed_at age through this function either; it returns reconcile instead. Narrowed 2026-12-03 from ''any non-NULL claim_state'', which also caught ''prepared'' and so stranded any sheet whose flag-on mint was interrupted before split_sheet_begin_provider_mint ran, permanently and for no safety gain, because this function is the legacy route''s only entry point and ''prepared'' means nothing has reached the provider yet. blanket_agreement''s claim_state is always NULL, so neither change alters that instrument kind''s behaviour at all. This closes the flag-rollback direction of the mixed-protocol duplicate-billing finding: a migration-255 claim already in flight (prepared or provider_in_flight) cannot be silently reclaimed by a legacy request that lands after a flag rollback.';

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
  outcome            TEXT,    -- 'ok' | 'not_found' | 'expired' | 'already_used' | 'frozen' | 'mint_in_progress'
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
  v_any_countered BOOLEAN;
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

  -- COUNTER-ONLY refusal, revised 2026-12-01 per
  -- CODEX-RESPONSE-261201-counter-during-mint.md, ruling (D), spec items 1
  -- and 2. p_action = 'counter' is the first conjunct, gated as its own
  -- outer IF, so an APPROVAL can never reach this block: approvals are
  -- additive assent and do not change what the PDF says, so they must
  -- always land, even while a mint for this sheet is live. The predicate
  -- refuses when a claim row for this sheet satisfies ANY of three arms,
  -- each written and commented separately rather than as one dense
  -- expression. Returns before any mutation -- no counter_proposal and no
  -- approval_status is written on this path (asserted by Test 2 of the
  -- spec).
  IF p_action = 'counter' THEN
    -- Arm 1: a charge-capable provider call may have started. Fires
    -- REGARDLESS of the lease (spec item 5 and the whole reason the
    -- durable provider_in_flight state exists -- an abandoned PREPARATION
    -- may expire and become counterable, but an abandoned PROVIDER
    -- OPERATION must not). Extended 2026-12-03 per
    -- CODEX-RESPONSE-261203-fence-and-route-wiring.md's Critical finding
    -- and the owner's ruling: 'legacy_provider_pending' (a migration-216
    -- claim_esign_mint() claim, re-declared above to carry this tag
    -- instead of staying NULL) fires this arm too. A legacy claim's
    -- provider call may already be in flight and this table has no way to
    -- know whether it is -- the owner's ruling treats it as potentially
    -- provider-in-flight unconditionally, never inferring safety from the
    -- NULL/NULL/NULL shape the Critical finding showed is unsafe.
    IF EXISTS (
      SELECT 1 FROM public.esign_mint_claims
       WHERE instrument_kind = 'split_sheet'
         AND subject_id = v_sheet.id
         AND claim_state IN ('provider_in_flight', 'legacy_provider_pending')
    ) THEN
      RETURN QUERY SELECT 'mint_in_progress'::TEXT, v_sheet.id, v_party.id, v_party.name, v_sheet.song_name, v_sheet.status, v_sheet.initiator_user_id, FALSE, NULL::NUMERIC;
      RETURN;
    END IF;

    -- Arm 2: a provider object already exists and must be reconciled or
    -- voided before a counter may land (ruling, specific answer 1/4).
    IF EXISTS (
      SELECT 1 FROM public.esign_mint_claims
       WHERE instrument_kind = 'split_sheet'
         AND subject_id = v_sheet.id
         AND provider_request_id IS NOT NULL
    ) THEN
      RETURN QUERY SELECT 'mint_in_progress'::TEXT, v_sheet.id, v_party.id, v_party.name, v_sheet.song_name, v_sheet.status, v_sheet.initiator_user_id, FALSE, NULL::NUMERIC;
      RETURN;
    END IF;

    -- Arm 3: the preparation lease is still live, measured against the
    -- claim's OWN persisted lease_expires_at -- never a fixed duration
    -- (locked decision 5; this replaces the fixed 1800-second window that
    -- blocked a countering collaborator for up to half an hour after
    -- somebody else's mint crashed, while the minter themself could
    -- reclaim much sooner). A NULL lease_expires_at deliberately does NOT
    -- count as live -- no coalesce to a fallback duration, because a
    -- fallback would reintroduce exactly that defect. The only remaining
    -- writer of a lease-less split_sheet claim row is migration 216's
    -- claim_esign_mint() via the un-migrated route -- a residual that
    -- closes with Task 2 of the parent slice plan's route wiring, named
    -- here rather than hidden.
    IF EXISTS (
      SELECT 1 FROM public.esign_mint_claims
       WHERE instrument_kind = 'split_sheet'
         AND subject_id = v_sheet.id
         AND lease_expires_at IS NOT NULL
         AND lease_expires_at > v_now
    ) THEN
      RETURN QUERY SELECT 'mint_in_progress'::TEXT, v_sheet.id, v_party.id, v_party.name, v_sheet.song_name, v_sheet.status, v_sheet.initiator_user_id, FALSE, NULL::NUMERIC;
      RETURN;
    END IF;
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

    -- Status-reducer fix, 2026-12-01, per
    -- CODEX-RESPONSE-261201-counter-during-mint.md -- a defect neither
    -- reviewer had named until this ruling: the previous two-branch form
    -- (CASE WHEN v_all_approved THEN 'approved' ELSE 'pending_approval'
    -- END) let one party's approval ERASE a sibling's objection at the
    -- sheet level. Measured: A counters 40%, sheet becomes countered; B
    -- then approves, and the sheet used to flip to pending_approval while
    -- A's row still read countered with counter_proposal=40. Precedence is
    -- now explicit and in this order: countered (if ANY party is
    -- countered) > approved (if ALL are approved) > pending_approval
    -- otherwise. v_any_countered and v_all_approved are already mutually
    -- exclusive by construction (v_all_approved is NOT EXISTS ... <>
    -- 'approved', so a countered row would already make it false) -- the
    -- precedence is still written explicitly, because relying on that
    -- stale-by-construction argument instead of checking directly is
    -- exactly what the removed version did, and exactly what let the
    -- defect through.
    v_any_countered := EXISTS (
      SELECT 1 FROM public.split_sheet_parties
       WHERE split_sheet_id = v_sheet.id
         AND approval_status = 'countered'
    );

    v_new_status := CASE
      WHEN v_any_countered THEN 'countered'
      WHEN v_all_approved THEN 'approved'
      ELSE 'pending_approval'
    END;

    -- CAS on the sheet's OBSERVED status (today both branches at
    -- approve/[token]:247-256 overwrite unconditionally).
    --
    -- all_approved_at invariant (closes the Codex Medium finding this
    -- migration was revised for, 2026-12-03): the column is non-NULL if and
    -- only if every party on the sheet currently reads approved, and the
    -- value it holds is the FIRST time that became true, never re-stamped.
    -- coalesce(all_approved_at, v_now) preserves an existing consensus
    -- timestamp across a same-cycle approve-retry (the retry exemption
    -- above); the ELSE NULL clears a stale timestamp left over from a
    -- sibling's earlier full-approval that THIS write's fresh v_all_approved
    -- recompute now contradicts (e.g. a sibling previously completed
    -- consensus, then countered, then the current party approves -- v_any_
    -- countered makes v_all_approved false here, and the old timestamp must
    -- not survive that).
    UPDATE public.split_sheets
       SET status = v_new_status,
           all_approved_at = CASE WHEN v_all_approved THEN coalesce(all_approved_at, v_now) ELSE NULL END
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

  -- A counter can only land against a party that was NOT already approved
  -- (the already_used guard above refuses a countered-or-approved party
  -- outside the retry exemption, and that exemption is approve-only), so
  -- this counter necessarily breaks any existing full-approval consensus on
  -- this sheet. Clear all_approved_at unconditionally rather than
  -- recomputing v_all_approved here -- a sheet that was fully approved
  -- cannot still be fully approved the instant one of its own parties just
  -- countered.
  UPDATE public.split_sheets
     SET status = 'countered',
         all_approved_at = NULL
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
  'Atomic replacement for the approve/counter half of app/api/approve/[token]/route.ts. Resolves and locks the party BY TOKEN (never a caller id), re-reads sheet.status and party.approval_status under the lock, applies the decision with CAS on approval_status, recomputes consensus from a fresh read, and updates the sheet with CAS on its observed status. Revised 2026-12-01 per CODEX-RESPONSE-261201-counter-during-mint.md, ruling (D): a COUNTER (never an approval) is refused with mint_in_progress while a claim for this sheet is provider_in_flight, has an attached provider_request_id, or has a lease_expires_at that is still live -- measured against the claim''s own persisted lease, never a fixed duration. Approvals always land regardless of any mint, because they are additive assent and do not change what the PDF says. The sheet-status reducer''s precedence is countered (any party countered) > approved (all approved) > pending_approval, so a sibling''s approval can no longer erase a party''s objection at the sheet level. Extended 2026-12-03 per CODEX-RESPONSE-261203-fence-and-route-wiring.md: the provider_in_flight arm also fires for claim_state=''legacy_provider_pending'' (a migration-216 claim_esign_mint() claim), because a legacy claim''s provider call may already be in flight and this table cannot tell. Returns party_transitioned so the caller can decide on notification without inferring it from approval_status -- this reduces but does NOT eliminate the lost-notification window (M-5): a caller crash after reading this column and before sending still loses it, and this slice deliberately leaves durable notification delivery out of scope, the same way the plan already scopes the email outbox out. Revised again 2026-12-03 to close a Codex Medium finding: all_approved_at is now cleared to NULL on any write where v_all_approved is false (both the approve and counter branches), and preserved via coalesce rather than re-stamped when it stays true, so the column can never assert consensus that a sibling''s counter or a broken streak has since undone, and never moves once a genuine first consensus is recorded. SECURITY INVOKER, service_role only (R-21-style Option A): identity arrives from the route, which has already authenticated the token holder.';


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
  outcome          TEXT,  -- 'ok' | 'not_found' | 'forbidden' | 'frozen' | 'mint_in_progress' | 'stale' | 'empty' | 'invalid_total'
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

  -- Revised 2026-12-01 per CODEX-RESPONSE-261201-counter-during-mint.md,
  -- ruling (D). The SAME three-arm claim predicate as
  -- split_sheet_approve_or_counter's counter-only refusal, but this one
  -- deliberately stays scoped to the WHOLE call rather than one action --
  -- a re-send resets the entire approval cycle, clearing every party's
  -- approved_at and counter_proposal (M-1), so it is categorically unlike
  -- a single party's assent and must not be allowed to land while a mint
  -- is live for any of the same reasons a counter must not.
  -- claim_state arm extended 2026-12-03 per
  -- CODEX-RESPONSE-261203-fence-and-route-wiring.md's Critical finding and
  -- the owner's ruling: 'legacy_provider_pending' (a migration-216
  -- claim_esign_mint() claim) fires this refusal too, for the same reason
  -- split_sheet_approve_or_counter's Arm 1 was extended -- see that
  -- function's comment above the identical change.
  IF EXISTS (
    SELECT 1 FROM public.esign_mint_claims
     WHERE instrument_kind = 'split_sheet'
       AND subject_id = v_sheet.id
       AND (
         claim_state IN ('provider_in_flight', 'legacy_provider_pending')
         OR provider_request_id IS NOT NULL
         OR (lease_expires_at IS NOT NULL AND lease_expires_at > v_now)
       )
  ) THEN
    RETURN QUERY SELECT 'mint_in_progress'::TEXT, v_sheet.id, v_sheet.status, NULL::UUID, NULL::TEXT, NULL::TEXT, NULL::NUMERIC, NULL::TEXT;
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

  -- all_approved_at is cleared here too (closes a Codex Medium finding,
  -- 2026-12-03): a brand new approval cycle starts with no party decided
  -- (every token/approval_status/approved_at/counter_proposal was just
  -- reset above), so a timestamp asserting a PRIOR cycle's consensus must
  -- not survive into this one -- the same M-1 reasoning this function
  -- already applies to approved_at, extended to the sheet-level column.
  UPDATE public.split_sheets
     SET status = 'pending_approval',
         all_approved_at = NULL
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
  'Atomic replacement for app/api/split-sheets/[id]/send-for-approval/route.ts. Adds the lifecycle gate that route never had (refuses esign_pending/executed), re-validates ownership and the 100% split total under the sheet lock, then writes every party token and the pending_approval flip in one transaction with exact affected-row verification -- clearing each party''s approved_at/counter_proposal from the prior cycle (M-1). Revised 2026-12-01 per CODEX-RESPONSE-261201-counter-during-mint.md, ruling (D): refuses with mint_in_progress (the same lease-and-state predicate split_sheet_approve_or_counter''s counter refusal uses) while a claim for this sheet is provider_in_flight, has an attached provider_request_id, or has a still-live lease_expires_at -- kept scoped to the WHOLE call, unlike the sibling function''s counter-only scope, because a re-send resets the entire approval cycle for every party and is categorically unlike one party''s assent. Extended 2026-12-03 per CODEX-RESPONSE-261203-fence-and-route-wiring.md: the claim_state condition also fires for ''legacy_provider_pending'', same reasoning as the sibling function''s identical extension. p_expected_status is mandatory (L-2): every real caller already holds a status it just read. Returns one row per party with its fresh approval_token so the caller can send the approval emails AFTER commit. Revised 2026-12-03 to close a Codex Medium finding: clears all_approved_at to NULL on the same write that resets every party''s cycle, so a prior cycle''s consensus timestamp cannot survive into a cycle that has not yet decided anything. SECURITY INVOKER, service_role only.';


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
-- RETURNS TABLE widens below (lease_expires_at, fence_token, claim_state
-- added per CODEX-RESPONSE-261201-counter-during-mint.md, ruling (D)).
-- PostgreSQL refuses CREATE OR REPLACE across a return-type change, so this
-- file is still unapplied anywhere and the drop is safe.
DROP FUNCTION IF EXISTS public.split_sheet_prepare_mint(UUID, UUID, UUID, JSONB, INTEGER);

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
                              -- | 'objection_detected'
                              -- | 'busy' | 'reconcile' | 'existing'
  sheet_id            UUID,
  sheet_status        TEXT,
  required_party_ids  UUID[],
  agreement_digest    TEXT,
  lease_expires_at    TIMESTAMPTZ,
  fence_token         BIGINT,
  claim_state         TEXT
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
  v_lease_expires_at    TIMESTAMPTZ := v_now + pg_catalog.make_interval(secs => p_lease_seconds);
  v_fence_token         BIGINT;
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
    RETURN QUERY SELECT 'not_found'::TEXT, NULL::UUID, NULL::TEXT, NULL::UUID[], NULL::TEXT, NULL::TIMESTAMPTZ, NULL::BIGINT, NULL::TEXT;
    RETURN;
  END IF;

  IF v_sheet.initiator_user_id IS DISTINCT FROM p_actor_user_id THEN
    RETURN QUERY SELECT 'forbidden'::TEXT, v_sheet.id, v_sheet.status, NULL::UUID[], NULL::TEXT, NULL::TIMESTAMPTZ, NULL::BIGINT, NULL::TEXT;
    RETURN;
  END IF;

  -- Mirrors claim_esign_mint()'s own eligibility set (migration 216) --
  -- mintable from 'approved' or 'draft' only. Re-checked here, under the
  -- sheet lock, rather than trusted from the route's earlier unlocked
  -- read -- the exact gap C-1 found.
  IF v_sheet.status NOT IN ('approved', 'draft') THEN
    RETURN QUERY SELECT 'frozen'::TEXT, v_sheet.id, v_sheet.status, NULL::UUID[], NULL::TEXT, NULL::TIMESTAMPTZ, NULL::BIGINT, NULL::TEXT;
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

  -- Added 2026-12-01 per CODEX-RESPONSE-261201-counter-during-mint.md,
  -- ruling (D), answer 4: sheet.status is derived state and can itself be
  -- stale, so a countered party row is checked DIRECTLY rather than
  -- trusted through status. This closes a real hole: status='draft' is
  -- mintable above, so a draft sheet carrying a countered party used to
  -- return 'ok' here.
  IF EXISTS (
    SELECT 1 FROM public.split_sheet_parties
     WHERE split_sheet_id = v_sheet.id AND approval_status = 'countered'
  ) THEN
    RETURN QUERY SELECT 'objection_detected'::TEXT, v_sheet.id, v_sheet.status, NULL::UUID[], NULL::TEXT, NULL::TIMESTAMPTZ, NULL::BIGINT, NULL::TEXT;
    RETURN;
  END IF;

  SELECT array_agg(id ORDER BY id)
    INTO v_required_party_ids
    FROM public.split_sheet_parties
   WHERE split_sheet_id = v_sheet.id;

  IF v_required_party_ids IS NULL OR array_length(v_required_party_ids, 1) IS NULL THEN
    RETURN QUERY SELECT 'not_eligible'::TEXT, v_sheet.id, v_sheet.status, NULL::UUID[], NULL::TEXT, NULL::TIMESTAMPTZ, NULL::BIGINT, NULL::TEXT;
    RETURN;
  END IF;

  SELECT count(*) INTO v_missing_email_count
    FROM public.split_sheet_parties
   WHERE split_sheet_id = v_sheet.id
     AND (email IS NULL OR btrim(email) = '');

  IF v_missing_email_count > 0 THEN
    RETURN QUERY SELECT 'missing_email'::TEXT, v_sheet.id, v_sheet.status, NULL::UUID[], NULL::TEXT, NULL::TIMESTAMPTZ, NULL::BIGINT, NULL::TEXT;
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
    RETURN QUERY SELECT 'snapshot_mismatch'::TEXT, v_sheet.id, v_sheet.status, v_required_party_ids, NULL::TEXT, NULL::TIMESTAMPTZ, NULL::BIGINT, NULL::TEXT;
    RETURN;
  END IF;

  -- The digest covers only the fields this function can read and
  -- re-verify authoritatively under lock -- the sheet's title and each
  -- party's shape (name/email/role/split). It deliberately does NOT cover
  -- legal_name/pro/ipi/publishing_designee/administrator -- see the
  -- agreement_digest column comment above for why, and why that is a
  -- separate, already-existing gate rather than a gap in this one. It also
  -- deliberately does NOT cover approval_status/counter_proposal -- see
  -- the same column comment, added 2026-12-01 after
  -- CODEX-RESPONSE-261201-counter-during-mint.md: the digest answers
  -- whether the document's represented terms changed, not whether the
  -- workflow remains eligible to send those terms for signature. This
  -- expression is a VERBATIM copy of the one inside split_sheet_finalize_mint
  -- and of the one inside split_sheet_begin_provider_mint below --
  -- scripts/pre-c2a-rpc-verify/check-digest-identity.mjs asserts all three
  -- sites stay byte-identical, because any divergence makes every mint
  -- return snapshot_stale.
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
    RETURN QUERY SELECT 'existing'::TEXT, v_sheet.id, v_sheet.status, v_required_party_ids, v_digest, NULL::TIMESTAMPTZ, NULL::BIGINT, NULL::TEXT;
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
    agreement_digest, required_party_ids, party_identity_snapshot, prepared_at,
    lease_expires_at, claim_state, fence_token, provider_in_flight_at
  ) VALUES (
    'split_sheet', v_sheet.id, p_actor_user_id, p_claim_token, v_now,
    v_digest, v_required_party_ids, p_party_identity_snapshot, v_now,
    v_lease_expires_at, 'prepared', 1, NULL
  )
  ON CONFLICT (instrument_kind, subject_id) DO NOTHING
  RETURNING esign_mint_claims.fence_token INTO v_fence_token;

  IF FOUND THEN
    RETURN QUERY SELECT 'ok'::TEXT, v_sheet.id, v_sheet.status, v_required_party_ids, v_digest, v_lease_expires_at, v_fence_token, 'prepared'::TEXT;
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
    RETURN QUERY SELECT 'reconcile'::TEXT, v_sheet.id, v_sheet.status, v_required_party_ids, v_digest, v_claim.lease_expires_at, v_claim.fence_token, v_claim.claim_state;
    RETURN;
  END IF;

  -- Added per CODEX-RESPONSE-261201-counter-during-mint.md, ruling (D),
  -- recovery rule 5: once a provider operation may have started
  -- (claim_state='provider_in_flight'), that claim is never reclaimed by
  -- expiry alone -- the window between split_sheet_begin_provider_mint and
  -- record_esign_mint_provider is exactly why the provider-call state
  -- cannot be inferred from provider_request_id alone (that id is only
  -- attached AFTER the provider accepts the request, but the charge-
  -- capable call itself may already be in flight). Placed alongside the
  -- provider_request_id arm above for the same reason: both guard against
  -- reclaiming a claim whose provider call may not be safely abandonable.
  --
  -- EXTENDED 2026-12-03 per CODEX-RESPONSE-261203-fence-and-route-wiring.md's
  -- Critical finding and the owner's ruling, Rule's exact defect: this
  -- arm previously fired for 'provider_in_flight' only, so a migration-216
  -- claim_esign_mint() claim (claim_state NULL, lease_expires_at NULL,
  -- provider_request_id NULL until the provider call returns) satisfied
  -- NEITHER the provider_request_id check above NOR the old version of
  -- this check NOR the busy-lease check below, and this function reclaimed
  -- it -- while the legacy route might still be mid-DocuSeal-call. Now
  -- 'legacy_provider_pending' (written by the re-declared claim_esign_mint()
  -- above, for split_sheet claims) fires this SAME reconcile branch,
  -- BEFORE the busy-lease check below, exactly like 'provider_in_flight'
  -- already did -- treating a migration-216 claim as potentially
  -- provider-in-flight unconditionally, per the owner's accepted cost
  -- (reconciliation required, never auto-reclaimed, in exchange for no
  -- second charge).
  IF v_claim.claim_state IN ('provider_in_flight', 'legacy_provider_pending') THEN
    RETURN QUERY SELECT 'reconcile'::TEXT, v_sheet.id, v_sheet.status, v_required_party_ids, v_digest, v_claim.lease_expires_at, v_claim.fence_token, v_claim.claim_state;
    RETURN;
  END IF;

  -- Replaces the wrong-lease defect the ruling names in a second place:
  -- the previous revision compared the CALLER's p_lease_seconds against
  -- somebody else's claim. Compare against the claim's own STORED lease
  -- instead -- busy only while that stored lease is still live.
  IF v_claim.lease_expires_at IS NOT NULL AND v_claim.lease_expires_at > v_now THEN
    RETURN QUERY SELECT 'busy'::TEXT, v_sheet.id, v_sheet.status, v_required_party_ids, v_digest, v_claim.lease_expires_at, v_claim.fence_token, v_claim.claim_state;
    RETURN;
  END IF;

  -- Stale claim (lease expired, never completed) -- reclaim it, same
  -- semantics as claim_esign_mint()'s own stale-reclaim branch. fence_token
  -- increments on every reclaim (locked decision 3) so a minter who held
  -- the earlier value is fenced out of split_sheet_begin_provider_mint.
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
         prepared_at = v_now,
         lease_expires_at = v_lease_expires_at,
         claim_state = 'prepared',
         provider_in_flight_at = NULL,
         fence_token = coalesce(v_claim.fence_token, 0) + 1
   WHERE instrument_kind = 'split_sheet' AND subject_id = v_sheet.id
  RETURNING esign_mint_claims.fence_token INTO v_fence_token;

  RETURN QUERY SELECT 'ok'::TEXT, v_sheet.id, v_sheet.status, v_required_party_ids, v_digest, v_lease_expires_at, v_fence_token, 'prepared'::TEXT;
END;
$$;

REVOKE ALL ON FUNCTION public.split_sheet_prepare_mint(UUID, UUID, UUID, JSONB, INTEGER)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.split_sheet_prepare_mint(UUID, UUID, UUID, JSONB, INTEGER)
  TO service_role;

COMMENT ON FUNCTION public.split_sheet_prepare_mint(UUID, UUID, UUID, JSONB, INTEGER) IS
  'Closes review finding C-1, and revised 2026-12-01 per CODEX-RESPONSE-261201-counter-during-mint.md, ruling (D). Locks the sheet and every party row, re-derives ownership and mint eligibility, refuses outright (objection_detected) if any party row already reads countered (checked directly, never through sheet.status, which is derived and can be stale), verifies the caller''s resolved-identity snapshot names exactly the locked party set, persists that snapshot plus a digest of the sheet''s own mutable facts and the required signer set, persists a real lease_expires_at and a server-issued fence_token, and creates the mint claim with claim_state=''prepared'' -- replacing claim_esign_mint() for split_sheet so locking and claiming happen in the SAME transaction instead of two. A reclaim of an abandoned claim (lease expired, no provider call may have started) increments fence_token so a superseded minter cannot continue through split_sheet_begin_provider_mint; a claim whose claim_state is already provider_in_flight is never reclaimed by expiry alone. Extended 2026-12-03 per CODEX-RESPONSE-261203-fence-and-route-wiring.md''s Critical finding: this same reconcile branch now also fires for claim_state=''legacy_provider_pending'' (a migration-216 claim_esign_mint() claim, re-declared in this file to carry that tag) -- closing the mixed-protocol duplicate-billing path the finding measured, where this function previously treated a live legacy claim''s NULL/NULL/NULL column shape as abandoned and reclaimable. The route renders the PDF from the snapshot this call locks in, calls split_sheet_begin_provider_mint immediately before the first charge-capable DocuSeal call, then split_sheet_finalize_mint, which re-verifies the digest and signer set before writing anything. Does not hold any lock across the provider HTTP call. SECURITY INVOKER, service_role only.';


-- ─── (3b) public.split_sheet_begin_provider_mint ─────────────────────────
-- NEW 2026-12-01 per CODEX-RESPONSE-261201-counter-during-mint.md, ruling
-- (D). Closes the race the ruling's measurement found: a counter RPC that
-- treats a claim as stale the moment its PREPARATION lease is close to or
-- past expiry can land while the original minter's DocuSeal call is still
-- in flight, because the database lock prepare_mint held is released at
-- commit, well before the route's HTTP call to the provider even begins.
-- This function is called immediately before that first charge-capable
-- DocuSeal call and, in one transaction under the sheet lock, transitions
-- the claim from claim_state='prepared' to 'provider_in_flight' -- a
-- DURABLE fence that split_sheet_approve_or_counter and
-- split_sheet_send_for_approval both honor REGARDLESS of whether the
-- original preparation lease has since expired (ruling recovery rule: "An
-- expired prepared claim... may be safely released or reclaimed. A
-- provider_in_flight claim must not automatically become counterable
-- merely because time passed."). The row lock this function takes is
-- released at commit and deliberately NOT held across the HTTP call that
-- follows in the route -- holding a lock across an external HTTP call is
-- exactly what the ruling rejects (see the file header's WHAT THIS FILE
-- DOES NOT FIX section and CODEX-RESPONSE-261201's "Why (B) is necessary
-- but still insufficient" section).
--
-- split_sheet_finalize_mint's signature does NOT change and takes no
-- fence-token parameter (locked decision 4): a superseded minter reaching
-- finalize is already refused by the existing claim_token IS DISTINCT FROM
-- p_claim_token arm, because a reclaim in prepare_mint rewrites claim_token
-- too. This is stated here, not merely assumed, so a later reader knows it
-- was decided rather than forgotten -- and it is also why all fourteen
-- existing finalize_mint probe call sites and all three existing
-- prepare_mint call sites stay valid: neither function's calling
-- convention changed in a way those call sites observe (prepare_mint's
-- RETURNS TABLE widened with three new trailing columns; existing probes
-- read result columns by name through SELECT *, so no probe call site
-- breaks).
CREATE OR REPLACE FUNCTION public.split_sheet_begin_provider_mint(
  p_sheet_id      UUID,
  p_actor_user_id UUID,
  p_claim_token   UUID,
  p_fence_token   BIGINT
)
RETURNS TABLE (
  outcome          TEXT,  -- 'ok' | 'not_found' | 'forbidden' | 'claim_mismatch'
                           -- | 'fence_lost' | 'already_in_flight'
                           -- | 'lease_expired'
                           -- | 'objection_detected' | 'snapshot_stale'
                           -- | 'signer_mismatch'
  sheet_id         UUID,
  sheet_status     TEXT,
  claim_state      TEXT,
  lease_expires_at TIMESTAMPTZ,
  fence_token      BIGINT
)
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_sheet            public.split_sheets%ROWTYPE;
  v_claim            public.esign_mint_claims%ROWTYPE;
  v_now              TIMESTAMPTZ := now();
  v_current_digest   TEXT;
  v_current_party_ids UUID[];
  v_affected         INT;
BEGIN
  SET LOCAL lock_timeout = '3s';

  IF p_sheet_id IS NULL OR p_actor_user_id IS NULL OR p_claim_token IS NULL OR p_fence_token IS NULL THEN
    RAISE EXCEPTION 'p_sheet_id, p_actor_user_id, p_claim_token and p_fence_token are required'
      USING ERRCODE = 'invalid_parameter_value';
  END IF;

  -- LOCK ORDER (1 of 2): the sheet row first.
  SELECT * INTO v_sheet
    FROM public.split_sheets
   WHERE id = p_sheet_id
   FOR NO KEY UPDATE;

  IF NOT FOUND THEN
    RETURN QUERY SELECT 'not_found'::TEXT, NULL::UUID, NULL::TEXT, NULL::TEXT, NULL::TIMESTAMPTZ, NULL::BIGINT;
    RETURN;
  END IF;

  -- Re-derives authorization under its own locks (locked decision 9):
  -- this file's header claims every function here does, and a function
  -- that broke that claim was review finding L-1.
  IF v_sheet.initiator_user_id IS DISTINCT FROM p_actor_user_id THEN
    RETURN QUERY SELECT 'forbidden'::TEXT, v_sheet.id, v_sheet.status, NULL::TEXT, NULL::TIMESTAMPTZ, NULL::BIGINT;
    RETURN;
  END IF;

  -- Claim row, under its own lock. Every field read through v_claim%ROWTYPE
  -- rather than a bare column reference -- this function's RETURNS TABLE
  -- shares two names (claim_state, fence_token) with esign_mint_claims
  -- columns, and CREATE FUNCTION does not validate a plpgsql body against a
  -- 42702 ambiguous column reference at creation time, only at execution
  -- (locked decision 10; this file has already shipped that class of bug
  -- once, in split_sheet_send_for_approval's split_percentage).
  SELECT * INTO v_claim
    FROM public.esign_mint_claims
   WHERE instrument_kind = 'split_sheet' AND subject_id = v_sheet.id
   FOR UPDATE;

  IF NOT FOUND OR v_claim.claim_token IS DISTINCT FROM p_claim_token THEN
    RETURN QUERY SELECT 'claim_mismatch'::TEXT, v_sheet.id, v_sheet.status, NULL::TEXT, NULL::TIMESTAMPTZ, NULL::BIGINT;
    RETURN;
  END IF;

  IF v_claim.fence_token IS DISTINCT FROM p_fence_token THEN
    RETURN QUERY SELECT 'fence_lost'::TEXT, v_sheet.id, v_sheet.status, v_claim.claim_state, v_claim.lease_expires_at, v_claim.fence_token;
    RETURN;
  END IF;

  -- Was an "idempotent re-entry" arm returning 'ok'. CHANGED 2026-12-03 to
  -- an explicit refusal, because it was an ACCEPT arm that nothing could
  -- reach and whose acceptance authorised the billing call.
  --
  -- Why it was unreachable: the only call site is the mint route, always
  -- immediately after split_sheet_prepare_mint returned 'ok' with a freshly
  -- minted claim_token. For this arm to fire, the stored row would have to
  -- be 'provider_in_flight' AND match that fresh token -- but prepare_mint
  -- returns 'reconcile', never 'ok', on exactly that row. So the retry it
  -- described does not exist in this codebase.
  --
  -- Why that mattered anyway: the route treats 'ok' as clearance and
  -- proceeds to the DocuSeal call. The unreachability was incidental, not
  -- enforced, so any future caller that persisted a claim token across
  -- requests -- or an operator invoking this RPC by hand to resume a stuck
  -- mint, which is precisely what the missing reconciliation tooling
  -- invites -- would have been handed 'ok' on a claim whose entire purpose
  -- is to say a provider call may already be in flight.
  --
  -- A genuine idempotent retry is still served, by the route's own
  -- structure rather than here: it re-runs prepare_mint first, gets
  -- 'reconcile', and stops before reaching this function at all.
  IF v_claim.claim_state = 'provider_in_flight' THEN
    RETURN QUERY SELECT 'already_in_flight'::TEXT, v_sheet.id, v_sheet.status, v_claim.claim_state, v_claim.lease_expires_at, v_claim.fence_token;
    RETURN;
  END IF;

  -- Require the preparation lease to remain valid (ruling, recommended
  -- state machine, step 2). A NULL lease_expires_at is NOT lease-live --
  -- no coalesce to a fallback duration (locked decision 5).
  IF v_claim.lease_expires_at IS NULL OR v_claim.lease_expires_at <= v_now THEN
    RETURN QUERY SELECT 'lease_expired'::TEXT, v_sheet.id, v_sheet.status, v_claim.claim_state, v_claim.lease_expires_at, v_claim.fence_token;
    RETURN;
  END IF;

  -- LOCK ORDER (2 of 2): then the party rows, ascending id.
  PERFORM 1
    FROM public.split_sheet_parties
   WHERE split_sheet_id = v_sheet.id
   ORDER BY id
   FOR NO KEY UPDATE;

  IF v_sheet.status = 'countered' OR EXISTS (
    SELECT 1 FROM public.split_sheet_parties
     WHERE split_sheet_id = v_sheet.id AND approval_status = 'countered'
  ) THEN
    RETURN QUERY SELECT 'objection_detected'::TEXT, v_sheet.id, v_sheet.status, v_claim.claim_state, v_claim.lease_expires_at, v_claim.fence_token;
    RETURN;
  END IF;

  -- Recompute the agreement digest and refuse on any difference from what
  -- prepare_mint locked in. VERBATIM copy of the expression inside
  -- split_sheet_prepare_mint and split_sheet_finalize_mint --
  -- check-digest-identity.mjs asserts all three sites stay byte-identical.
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
    RETURN QUERY SELECT 'snapshot_stale'::TEXT, v_sheet.id, v_sheet.status, v_claim.claim_state, v_claim.lease_expires_at, v_claim.fence_token;
    RETURN;
  END IF;

  -- Recheck the signer set with no parameter: the current locked party set
  -- must equal what prepare_mint locked in as required_party_ids.
  SELECT array_agg(id ORDER BY id)
    INTO v_current_party_ids
    FROM public.split_sheet_parties
   WHERE split_sheet_id = v_sheet.id;

  IF v_current_party_ids IS DISTINCT FROM v_claim.required_party_ids THEN
    RETURN QUERY SELECT 'signer_mismatch'::TEXT, v_sheet.id, v_sheet.status, v_claim.claim_state, v_claim.lease_expires_at, v_claim.fence_token;
    RETURN;
  END IF;

  -- Transition, with the same CAS discipline split_sheet_send_for_approval
  -- and split_sheet_finalize_void already use: an explicit WHERE on every
  -- field just verified, and a RAISE if the affected count is not exactly
  -- 1 -- which should be unreachable given the locks and checks above, but
  -- costs nothing and matches this file's existing CAS belt-and-suspenders
  -- pattern.
  -- Every reference on the WHERE side is table-qualified (locked decision
  -- 10): this function's RETURNS TABLE shares both claim_state and
  -- fence_token with esign_mint_claims columns, and an unqualified
  -- reference raises 42702 ambiguous column reference only at EXECUTION
  -- time -- CREATE FUNCTION does not validate a plpgsql body against this
  -- class of error, which is exactly how this file has already shipped
  -- the bug once (split_percentage, in split_sheet_send_for_approval).
  UPDATE public.esign_mint_claims
     SET claim_state = 'provider_in_flight',
         provider_in_flight_at = v_now
   WHERE esign_mint_claims.instrument_kind = 'split_sheet'
     AND esign_mint_claims.subject_id = v_sheet.id
     AND esign_mint_claims.claim_token = p_claim_token
     AND esign_mint_claims.fence_token = p_fence_token
     AND esign_mint_claims.claim_state = 'prepared';

  GET DIAGNOSTICS v_affected = ROW_COUNT;
  IF v_affected <> 1 THEN
    RAISE EXCEPTION 'split_sheet_begin_provider_mint: claim for sheet % was not transitioned (expected exactly one row, CAS lost)', v_sheet.id
      USING ERRCODE = 'data_exception';
  END IF;

  RETURN QUERY SELECT 'ok'::TEXT, v_sheet.id, v_sheet.status, 'provider_in_flight'::TEXT, v_claim.lease_expires_at, v_claim.fence_token;
END;
$$;

REVOKE ALL ON FUNCTION public.split_sheet_begin_provider_mint(UUID, UUID, UUID, BIGINT)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.split_sheet_begin_provider_mint(UUID, UUID, UUID, BIGINT)
  TO service_role;

COMMENT ON FUNCTION public.split_sheet_begin_provider_mint(UUID, UUID, UUID, BIGINT) IS
  'NEW 2026-12-01 per CODEX-RESPONSE-261201-counter-during-mint.md, ruling (D). Called immediately before the route''s first charge-capable DocuSeal call. In one transaction under the sheet lock: re-derives authorization, validates the claim token and the server-issued fence token (refusing fence_lost for a superseded minter), requires the preparation lease to still be valid (lease_expired otherwise, no fallback duration), refuses on any countered party row or countered sheet status (objection_detected), recompares the agreement digest and the required signer set against what prepare_mint locked in (snapshot_stale / signer_mismatch), then transitions the claim from prepared to provider_in_flight. The provider_in_flight state this function writes is what keeps split_sheet_approve_or_counter and split_sheet_send_for_approval refusing a counter regardless of the original preparation lease -- it is the durable fence that closes the race a lease-only check cannot: the database lock this function holds is released at commit and deliberately NOT held across the HTTP call that follows. SECURITY INVOKER, service_role only. Revised 2026-12-03: the arm that handled a claim already in ''provider_in_flight'' returned ''ok'' as an idempotent re-entry and now returns the explicit refusal ''already_in_flight'' instead. It was an ACCEPT arm nothing could reach -- the only call site always holds a claim_token split_sheet_prepare_mint has just minted, and prepare_mint returns ''reconcile'' rather than ''ok'' on a provider_in_flight row -- but the route reads ''ok'' as clearance to make the DocuSeal call, so its unreachability was incidental rather than enforced, and a hand-invoked call or a future caller persisting a token across requests would have been cleared to bill against a claim whose whole purpose is to say a provider call may already be in flight.';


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
  outcome      TEXT,  -- 'ok' | 'not_found' | 'claim_mismatch' | 'frozen' | 'objection_detected' | 'snapshot_stale' | 'signer_mismatch'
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

  -- claim_state = 'provider_in_flight' is now REQUIRED (added 2026-12-03,
  -- closing CODEX-RESPONSE-261203-fence-and-route-wiring.md's Low finding:
  -- "finalize_mint does not require provider_in_flight, so the durable
  -- fence remains partly a route convention"). Folded into the existing
  -- claim_mismatch arm rather than a new outcome name, because this is the
  -- same category of failure the other three arms already report: the
  -- claim this call names does not match the state finalize_mint is
  -- entitled to trust. The real route always calls
  -- split_sheet_begin_provider_mint before its DocuSeal call, so this is
  -- unreachable for the migrated routes; it is reachable only by a future
  -- service-role caller that skips begin_provider_mint, and by migration
  -- 216's legacy route, WHICH NEVER CALLS finalize_mint at all (it uses
  -- its own inline writes plus complete_esign_mint_claim) -- so this
  -- change introduces no regression for the un-migrated routes.
  IF NOT FOUND
     OR v_claim.claim_token IS DISTINCT FROM p_claim_token
     OR v_claim.provider_request_id IS DISTINCT FROM p_provider_request_id
     OR v_claim.claim_state IS DISTINCT FROM 'provider_in_flight' THEN
    RETURN QUERY SELECT 'claim_mismatch'::TEXT, v_sheet.id, v_sheet.status, NULL::UUID;
    RETURN;
  END IF;

  -- LOCK ORDER (2 of 2): then the party rows, ascending id.
  PERFORM 1
    FROM public.split_sheet_parties
   WHERE split_sheet_id = v_sheet.id
   ORDER BY id
   FOR NO KEY UPDATE;

  -- No fence-token parameter here (locked decision 4): a superseded minter
  -- reaching this function is already refused by the claim_token IS
  -- DISTINCT FROM p_claim_token arm just above, because a reclaim inside
  -- split_sheet_prepare_mint rewrites claim_token too. Stated here rather
  -- than only assumed, so a later reader knows this was decided and not
  -- forgotten -- and so all fourteen existing finalize_mint probe call
  -- sites stay valid (this function's signature does not change).
  --
  -- Defensive objection gate, added 2026-12-01 per
  -- CODEX-RESPONSE-261201-counter-during-mint.md, ruling (D), spec item 6
  -- (its exact EXISTS clause). split_sheet_begin_provider_mint is the
  -- PRIMARY charge-prevention control -- it runs before the provider call
  -- even begins -- so refusing HERE, after the provider call has already
  -- been billed, cannot undo a charge. It is still required as defense in
  -- depth: without it, an objection that landed in the (tiny, remaining)
  -- window after begin_provider_mint's own check would be reported as
  -- snapshot_stale (a confusing, unrelated-sounding outcome) rather than
  -- objection_detected, and -- critically -- because this gate returns
  -- BEFORE the first mutation below, it inserts no esign_envelopes row, no
  -- signer rows, never writes esign_pending, and never calls
  -- complete_esign_mint_claim -- so the claim row survives with
  -- provider_request_id and provider_template_id intact and the billed
  -- object stays reconcilable (spec item 8) rather than being silently
  -- recorded as a normal success. The M-3 idempotent early return by
  -- (split_sheet_id, docuseal_submission_id), above, deliberately stays
  -- AHEAD of this gate: a retry of an attempt that already committed must
  -- keep returning the original envelope as ok, since refusing it would
  -- strand a recorded envelope rather than protect anything.
  IF v_sheet.status = 'countered' OR EXISTS (
    SELECT 1 FROM public.split_sheet_parties
     WHERE split_sheet_id = v_sheet.id AND approval_status = 'countered'
  ) THEN
    RETURN QUERY SELECT 'objection_detected'::TEXT, v_sheet.id, v_sheet.status, NULL::UUID;
    RETURN;
  END IF;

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
  -- all_approved_at: coalesce rather than an unconditional v_now (closes a
  -- Codex Medium finding, 2026-12-03) -- the fast lane is signature-as-
  -- approval and legitimately sets the column, but it must not re-stamp a
  -- consensus the normal approve/counter loop already recorded earlier in
  -- this same cycle (e.g. every party approved first, then the sheet
  -- proceeds through the fast-lane mint path for an unrelated reason).
  UPDATE public.split_sheets
     SET status = 'esign_pending',
         all_approved_at = CASE WHEN p_is_fast_lane THEN coalesce(all_approved_at, v_now) ELSE all_approved_at END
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
  'The LOCAL half of mint-envelope: looks up an existing envelope by provider request id first (idempotent AFTER a successful commit, M-3), then re-verifies the esign_mint_claims row split_sheet_prepare_mint created -- the claim token/request id. Revised 2026-12-01 per CODEX-RESPONSE-261201-counter-during-mint.md, ruling (D), spec item 6: next, a DEFENSIVE objection gate refuses (outcome objection_detected) when sheet.status is countered OR any locked party row is countered -- this is NOT the primary charge-prevention control (split_sheet_begin_provider_mint is, since it runs before the provider is ever billed), but it does mean a mint that slipped past that control inserts no envelope, never writes esign_pending, and never completes the claim, so the provider identifiers survive for reconciliation (spec item 8) instead of being silently recorded as success. Only then does it recompute the sheet''s current mutable-facts digest against the one prepare_mint (and begin_provider_mint) locked in (refusing with snapshot_stale on any mismatch -- the direct closure of C-1), and validate the caller''s signer set against required_party_ids (refusing with signer_mismatch on missing/duplicate/foreign signers). Only then inserts the esign_envelopes + esign_envelope_signers rows (using the party_identity_snapshot the CLAIM holds, never a parameter), applies the fast-lane backfill, freezes the sheet to esign_pending, persists missing party tokens, and completes the mint claim -- all in one transaction. Idempotent on BOTH sides of a successful commit. Takes no fence-token parameter (locked decision 4): a superseded minter is already refused by the claim_token mismatch, since a reclaim rewrites claim_token. REQUIRES claim_state=''provider_in_flight'' (added 2026-12-03, closing the Low finding that this fence was partly a route convention): folded into the same claim_mismatch arm, unreachable for the migrated routes (which always call split_sheet_begin_provider_mint first) and never reached by the legacy route (which never calls this function at all). Does NOT make the DocuSeal provider call atomic -- that call happens in the route between split_sheet_begin_provider_mint and this function and is explicitly out of scope (see file header). Revised again 2026-12-03 to close a Codex Medium finding: the fast-lane all_approved_at write now uses coalesce rather than an unconditional v_now, so it cannot re-stamp a consensus timestamp the normal approve/counter loop already recorded earlier in the same cycle. SECURITY INVOKER, service_role only.';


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
  v_sheet        public.split_sheets%ROWTYPE;
  v_envelope     public.esign_envelopes%ROWTYPE;
  v_now          TIMESTAMPTZ := now();
  v_has_counter  BOOLEAN;
  v_all_approved BOOLEAN;
  v_new_status   TEXT;
  v_affected     INT;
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

  -- Added 2026-12-03 to close a Codex Medium finding: a void withdraws the
  -- SIGNATURE REQUEST, not the approvals already given, so this function
  -- must know whether every party row STILL reads approved before deciding
  -- what status (and all_approved_at) the sheet returns to. Derived from
  -- the same locked read v_has_counter already uses.
  SELECT NOT EXISTS (
    SELECT 1 FROM public.split_sheet_parties
     WHERE split_sheet_id = v_sheet.id AND approval_status <> 'approved'
  ) INTO v_all_approved;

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

  -- Revised 2026-12-03 to close a Codex Medium finding, per the owner's
  -- ruling: a void withdraws the SIGNATURE REQUEST, not the approvals the
  -- parties already gave, so a fully-approved sheet with no counters
  -- returns to 'approved', not 'pending_approval' -- the previous two-branch
  -- form demoted it unconditionally, leaving a three-way contradiction
  -- (status pending_approval, every party row still approved, all_approved_
  -- at still set). This is the same three-branch authority
  -- split_sheet_approve_or_counter already uses: countered (any party
  -- countered) > approved (all approved) > pending_approval otherwise.
  -- THIS IS A BEHAVIOUR CHANGE, not a no-op: a void on a fully-approved
  -- sheet previously reset it to pending_approval; it now returns to
  -- approved, with no party row rewritten and no approval evidence
  -- destroyed.
  v_new_status := CASE
    WHEN v_has_counter THEN 'countered'
    WHEN v_all_approved THEN 'approved'
    ELSE 'pending_approval'
  END;

  -- CAS on the sheet's observed status, with an explicit affected-row
  -- check (M-2's second ask) -- a CAS loss here would be unreachable in
  -- practice (this function already holds the sheet's exclusive lock from
  -- the SELECT ... FOR NO KEY UPDATE above, so nothing else could have
  -- changed v_sheet.status since), but RAISEs rather than silently
  -- returning a status that was never written, matching the discipline
  -- the other three functions already use for their own CAS writes.
  --
  -- all_approved_at: preserved via coalesce when the sheet returns to
  -- approved (the parties' consensus timestamp is untouched by withdrawing
  -- the signature request -- it is not a re-stamp since no mint had
  -- completed, this function only reaches a 'pending'/CAS-eligible envelope
  -- by construction), and cleared otherwise -- a sheet that no longer reads
  -- fully approved must not keep asserting that it does.
  UPDATE public.split_sheets
     SET status = v_new_status,
         all_approved_at = CASE WHEN v_all_approved THEN coalesce(all_approved_at, v_now) ELSE NULL END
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
  'Atomic replacement for the local-write half of app/api/split-sheets/[id]/void/route.ts''s normal path (not the resume/recovery path). Re-derives authorization under the sheet lock (initiator OR named party, L-1) and derives has-counter AND all-approved fresh under the party-row lock rather than trusting a caller-supplied boolean computed before the provider archive call (M-2). Marks the named envelope voided with CAS on its observed status and resets the sheet using the same three-branch authority split_sheet_approve_or_counter uses: countered (any party countered) > approved (all approved) > pending_approval otherwise -- atomically, with CAS and an explicit affected-row check on the sheet''s observed status too. Revised 2026-12-03 per the owner''s ruling on the Codex Medium finding: a void withdraws the SIGNATURE REQUEST, not the approvals already given, so a fully-approved sheet with no counters now returns to approved (all_approved_at preserved via coalesce) rather than being demoted to pending_approval -- a behaviour change from the previous revision, not a no-op; a sheet that no longer reads fully approved has all_approved_at cleared. Refuses to void a status=completed envelope outright, regardless of the caller''s expected-status argument -- binds only this function, not a table-wide invariant (L-3; see the in-body comment). Takes sheet id and envelope id as plain arguments; assumes nothing about Task 3''s void-intent storage shape. SECURITY INVOKER, service_role only.';


-- ─── (6) public.release_esign_mint_claim ─────────────────────────────────
-- Re-declared 2026-12-01 per CODEX-RESPONSE-261201-counter-during-mint.md,
-- ruling (D), locked decision 7. Migration 216's FILE is untouched -- it is
-- applied in production and checksum-pinned (scripts/verify-beta-security-
-- migrations.mjs) -- but CREATE OR REPLACE FUNCTION from THIS file changes
-- the database OBJECT without touching the pinned file text. Body is
-- migration 216's verbatim text plus one added arm: a claim whose
-- claim_state is 'provider_in_flight' can never be released through this
-- function, because a provider operation may already be in flight and
-- releasing the row would let a reclaim or a counter proceed as though
-- nothing had started. NULL claim_state (a row written by 216's own
-- claim_esign_mint(), never by split_sheet_prepare_mint) keeps the
-- blanket_agreement behaviour byte-for-byte unchanged, since NULL IS
-- DISTINCT FROM 'provider_in_flight' is true and the added arm never
-- blocks it.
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
    AND provider_request_id IS NULL
    AND claim_state IS DISTINCT FROM 'provider_in_flight'
    AND claim_state IS DISTINCT FROM 'legacy_provider_pending';
  RETURN FOUND;
END;
$$;

REVOKE ALL ON FUNCTION public.release_esign_mint_claim(TEXT, UUID, UUID)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.release_esign_mint_claim(TEXT, UUID, UUID)
  TO service_role;

COMMENT ON FUNCTION public.release_esign_mint_claim(TEXT, UUID, UUID) IS
  'Re-declared here 2026-12-01 per CODEX-RESPONSE-261201-counter-during-mint.md, ruling (D), over migration 216''s original (216''s file is checksum-pinned and untouched). Body is 216''s claim_esign_mint release logic verbatim, plus two added arms, so this function now refuses to delete any claim whose provider outcome is UNKNOWN: AND claim_state IS DISTINCT FROM ''provider_in_flight'' (2026-12-01) and AND claim_state IS DISTINCT FROM ''legacy_provider_pending'' (2026-12-03). The second arm closes a measured Critical from CODEX-RESPONSE-261203b-completed-slice.md. The hole it closes: the two original arms looked like they covered each other and did not. 255''s claim_esign_mint tags every split_sheet claim ''legacy_provider_pending'' at insert with provider_request_id NULL, and the legacy mint route records a provider id only AFTER createRequest returns, so a DocuSeal call that was accepted (and billed) but whose response then failed left exactly the one shape both arms missed: tag set, id still NULL. The route''s own catch deleted it, and the artist''s retry opened a SECOND submission. A claim in either uncertain state must now be resolved by a caller that holds actual knowledge of the provider outcome, never by a blanket release. NULL claim_state is untouched by both arms, since NULL IS DISTINCT FROM any literal is TRUE -- so blanket_agreement, whose claim_state is always NULL, keeps migration 216''s behaviour byte for byte, and a ''prepared'' claim (prepare_mint ran, nothing reached the provider) stays releasable as before. For the one case the legacy route CAN prove -- a failure that happened before POST /submissions was ever attempted -- use release_esign_mint_claim_unsent instead, which states that precondition in its name.';


-- ─── public.release_esign_mint_claim_unsent ──────────────────────────────
-- NEW 2026-12-03, closing the Critical in
-- CODEX-RESPONSE-261203b-completed-slice.md without stranding every failed
-- legacy mint.
--
-- Why a second function rather than a parameter. Whether DocuSeal received
-- a submission-create is knowledge only the CALLER has; no predicate over
-- this table can derive it. The honest shape is therefore a function whose
-- NAME is the assertion the caller is making, so the claim shows up at the
-- call site and in a grep, rather than a boolean argument that reads as an
-- implementation detail at the point it matters most.
--
-- Its predicate is deliberately narrower than the release function it
-- supplements: it touches ONLY the exact shape 255's claim_esign_mint
-- creates for a legacy split-sheet mint (claim_state
-- 'legacy_provider_pending' with no provider id). It cannot reach a
-- 'prepared' or 'provider_in_flight' claim (migration 255's own protocol),
-- a NULL-state blanket_agreement claim, or any claim that has already
-- recorded a provider id. So a mistaken call can only ever affect the one
-- category of row its name describes.
--
-- THE PRECONDITION, which is not checkable here and must hold at the call
-- site: the provider call failed BEFORE POST /submissions was attempted.
-- DocuSeal's createRequest is two HTTP calls -- POST /templates/pdf then
-- POST /submissions -- and only the second creates the billable object. A
-- failure in the first (or in reading its template id) therefore cannot
-- have billed, and the claim is safe to drop so the artist can retry at
-- once. A failure at or after the second is ambiguous and must leave the
-- claim behind for reconciliation; that is what the strict
-- release_esign_mint_claim above now enforces.
CREATE OR REPLACE FUNCTION public.release_esign_mint_claim_unsent(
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
    AND provider_request_id IS NULL
    AND claim_state = 'legacy_provider_pending';
  RETURN FOUND;
END;
$$;

REVOKE ALL ON FUNCTION public.release_esign_mint_claim_unsent(TEXT, UUID, UUID)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.release_esign_mint_claim_unsent(TEXT, UUID, UUID)
  TO service_role;

COMMENT ON FUNCTION public.release_esign_mint_claim_unsent(TEXT, UUID, UUID) IS
  'Added 2026-12-03 alongside the second arm on release_esign_mint_claim, closing the Critical in CODEX-RESPONSE-261203b-completed-slice.md. Deletes a legacy split-sheet mint claim ONLY in the exact shape 255''s claim_esign_mint creates it (claim_state ''legacy_provider_pending'', provider_request_id NULL), and only when the caller''s token matches. The caller asserts by calling this, rather than the strict release, that the provider call failed BEFORE POST /submissions was attempted and therefore cannot have created or billed a submission -- a fact no predicate over this table can check, which is why it is in the name. In app/api/split-sheets/[id]/mint-envelope/route.ts the only permitted trigger is an EsignProviderError whose submissionAttempted is false. Unreachable for ''prepared'' and ''provider_in_flight'' (migration 255''s own protocol), for NULL-state blanket_agreement claims, and for any claim that already recorded a provider id, so a mistaken call cannot widen into those. This function exists because 255 also removed the legacy path''s self-healing 900 second lease for split_sheet: claim_esign_mint now returns reconcile for any non-NULL claim_state BEFORE its claimed_at age check, and the migration backfills every existing split_sheet claim to ''legacy_provider_pending'', so without an explicit release for the provably-unsent case a single failed render or template call would strand a sheet permanently.';

-- ─── public.record_esign_mint_provider ──────────────────────────────────
-- Re-declared here 2026-12-05 over migration 216's original (216's file is
-- checksum-pinned and untouched), the same discipline claim_esign_mint and
-- release_esign_mint_claim already use in this file.
--
-- WHY. 216's predicate ends `AND provider_request_id IS NULL`, which makes
-- this function single-shot by construction: once the column is set, the
-- UPDATE matches zero rows and it returns FALSE. That was fine while nothing
-- retried it. On 2026-12-03 the mint route gained a retry (the P9 fix), and
-- a retry against a single-shot function creates a new failure:
--
--   1. the first call COMMITS and sets provider_request_id
--   2. its response is lost (a timeout or a connection drop after commit)
--   3. the route reads "not recorded" and retries
--   4. the retry matches zero rows, because the column is no longer NULL,
--      and returns FALSE
--   5. the route reads FALSE as "still unrecorded" and ARCHIVES a DocuSeal
--      submission that was in fact recorded correctly
--
-- So the retry threw away a good mint. Found by the review archived at
-- .planning/reviews/CODEX-RESPONSE-261205-reconciliation-authority.md and
-- confirmed by reading 216's predicate.
--
-- THE FIX, and the honest bound on it. The predicate now also accepts a row
-- that ALREADY carries this exact provider id, so a same-id retry reports
-- success and the route stops archiving. A row carrying a DIFFERENT provider
-- id still matches nothing and still returns FALSE -- that case means two
-- provider objects exist for one claim and must never be papered over as
-- success; it is a reconciliation case, not a retry.
--
-- provider_recorded_at is preserved with coalesce rather than re-stamped, so
-- a retry cannot move the moment the provider object was first recorded. Same
-- rule this slice already applies to split_sheets.all_approved_at, and for
-- the same reason: a timestamp that answers "when did this first happen"
-- must not be rewritten by a repeat of the same event.
-- provider_template_id is likewise coalesced, so a retry that omits it cannot
-- erase a value the first call stored.
--
-- blanket_agreement is unaffected: this function is instrument-kind agnostic
-- and the widened arm only ever ADMITS a row the old predicate refused, so no
-- call that succeeded before can fail now.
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
      provider_template_id = coalesce(p_provider_template_id, provider_template_id),
      provider_recorded_at = coalesce(provider_recorded_at, NOW())
  WHERE instrument_kind = p_instrument_kind
    AND subject_id = p_subject_id
    AND claim_token = p_claim_token
    AND (provider_request_id IS NULL
         OR provider_request_id = p_provider_request_id);
  RETURN FOUND;
END;
$$;

REVOKE ALL ON FUNCTION public.record_esign_mint_provider(TEXT, UUID, UUID, TEXT, TEXT)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_esign_mint_provider(TEXT, UUID, UUID, TEXT, TEXT)
  TO service_role;

COMMENT ON FUNCTION public.record_esign_mint_provider(TEXT, UUID, UUID, TEXT, TEXT) IS
  'Re-declared here 2026-12-05 over migration 216''s original (216''s file is checksum-pinned and untouched), per CODEX-RESPONSE-261205-reconciliation-authority.md. Body is 216''s verbatim, with one widened arm and two coalesces. The arm: the predicate now accepts a row that already carries this exact provider_request_id, making the call IDEMPOTENT for a same-id retry. 216''s predicate ended AND provider_request_id IS NULL, which made the function single-shot -- fine until the mint route gained a retry on 2026-12-03, after which a first call that COMMITTED but lost its response caused the retry to match zero rows, return FALSE, and the route to archive a DocuSeal submission that had in fact been recorded correctly. A row carrying a DIFFERENT provider id still returns FALSE and must stay that way: two provider objects for one claim is a reconciliation case, never a retry. The coalesces: provider_recorded_at is preserved rather than re-stamped, so a retry cannot move the moment the provider object was first recorded (the same rule this slice applies to split_sheets.all_approved_at), and provider_template_id is preserved so a retry that omits it cannot erase what the first call stored. The widened arm only ever ADMITS a row the old predicate refused, so no call that succeeded before can fail now, and blanket_agreement is unaffected since this function is instrument-kind agnostic. SECURITY DEFINER (216''s own choice, unchanged), service_role only.';

-- ─── (7) all_approved_at backfill ────────────────────────────────────────
-- Added 2026-12-03 to close a Codex Medium finding: no write path before
-- this revision ever cleared split_sheets.all_approved_at, so a row written
-- under the pre-revision functions (or by any other historical writer) can
-- already assert consensus that no longer exists -- e.g. a sheet that was
-- fully approved, then had a party countered, keeps the old timestamp
-- forever under the superseded two-branch logic. This repairs every
-- existing stale row at apply time rather than leaving it for a future
-- reader to wrongly trust.
--
-- Migration 237's all_approved_at guard (the trigger that blocks a non-
-- service-role UPDATE of this column once set) exempts service_role and a
-- NULL auth.role() with an early RETURN NEW -- verified by reading
-- supabase/migrations/237_*.sql directly rather than assumed -- so this
-- migration-time UPDATE, which runs as the migration owner and not through
-- PostgREST, is not blocked by it.
--
-- A sheet with ZERO party rows is also cleared, not left alone: the
-- invariant is "every party has approved", and with no party rows the only
-- way to make that vacuously true is to treat an empty set as fully
-- approved, which does not match what the timestamp is supposed to mean --
-- nobody has actually approved anything on a sheet with no parties, so the
-- column should not assert that they have. The WHERE clause below has two
-- independent clearing conditions for exactly this reason: no party rows at
-- all, OR at least one party row that is not approved.
UPDATE public.split_sheets s
   SET all_approved_at = NULL
 WHERE s.all_approved_at IS NOT NULL
   AND (
     NOT EXISTS (
       SELECT 1 FROM public.split_sheet_parties p
        WHERE p.split_sheet_id = s.id
     )
     OR EXISTS (
       SELECT 1 FROM public.split_sheet_parties p
        WHERE p.split_sheet_id = s.id
          AND p.approval_status <> 'approved'
     )
   );

NOTIFY pgrst, 'reload schema';

COMMIT;
