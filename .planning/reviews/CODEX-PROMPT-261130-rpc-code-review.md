# CODEX PROMPT — 2026-11-30 — adversarial review of the four pre-C2a transactional RPCs

Migration code, not a plan. Archived per the standing rule.

---

## HOW TO FORMAT YOUR ANSWER, READ THIS FIRST

Return your ENTIRE answer inside ONE single fenced code block so it can be copied in one action.

Previous answers arrived split because they contained triple-backtick fences, which terminate the
outer fence early. Inside your single outer fence:

- Do NOT use triple backticks anywhere.
- Show SQL using FOUR-SPACE INDENTATION.
- Plain hyphens and simple text tables only.

One block. Nothing before it, nothing after it.

---

You are reviewing a migration for **Funūn** (Next.js 15, TypeScript, Supabase/Postgres 17.6) at
/Users/peterzora/Desktop/funun. The repository is PUBLIC. `origin/main` is `3e8cd986`.

**This is a rights product. These four functions sit on the path that decides who gets paid.**

## What it is

Four split-sheet routes performed multi-step state transitions as separate supabase-js calls,
which are separate transactions (`198:89-98`). You ruled that this blocks Phase 50.5 C2a, because
C2a adds triggers inside the artist's own transaction with no feature flag, turning an
intermittent race into a deterministic partial-state failure. This migration gives those four
transitions real boundaries.

The plan is on main at
`.planning/phases/50.5-buyer-song-unit/50.5-PRE-C2A-RPC-PLAN.md`, revision 4, after two
plan-checks.

## The contract it is built to, which you also ruled

- `SECURITY INVOKER`, not DEFINER — `service_role` already holds the table privileges
- `SET search_path = ''`
- `REVOKE ALL ... FROM PUBLIC, anon, authenticated`; `GRANT EXECUTE ... TO service_role`
- Migration 237 unchanged; it is bypassed for `service_role`, which is how all four routes write
- Identity arrives from the route, so each RPC re-checks authority **after** taking its locks

## Six participant tables, not four

Each transaction already spans more than the tables its own SQL names:

    066:129-146   AFTER UPDATE OF approval_status on parties  -> writes collaborators
    079:143-146   AFTER INSERT OR UPDATE on parties, no column list -> writes project_members
    079:152-160   on split_sheets                              -> same
    138:435-437   AFTER INSERT on parties                      -> writes work_diary_events
    237:93-120    BEFORE UPDATE on split_sheets                -> raises 42501 for non-service roles

`collaborators` was missed by the first plan draft and found by the second plan-check — two lines
below the rule the document itself states about not designing as if only the named tables are
touched.

## What I want you to attack

1. **The CAS logic.** Every status update is meant to be compare-and-set on the value observed
   under the lock. Find any write that can still clobber a concurrent change. The old code
   overwrote `split_sheets.status` unconditionally on both branches.
2. **The lock order.** All four are supposed to take the sheet row first, then party rows,
   identically, so they cannot deadlock against each other. Verify. Then check them against the
   existing commercial paths and against `216`'s mint claim.
3. **`SECURITY INVOKER` in practice.** Does `service_role` actually hold every privilege each
   function needs, including on tables written only by triggers? If any path needs a grant it
   does not have, INVOKER fails where DEFINER would have worked, and the failure is at runtime.
4. **`SET search_path = ''` means every reference must be schema-qualified.** One unqualified
   name is a 42P01 at runtime, not at apply. Check every one.
5. **Idempotency of `finalize_mint`.** It claims a retry with the same claim token is a clean
   first attempt. Is that true, or does a partial prior run leave something that makes the retry
   fail or double-write?
6. **What the functions claim in their COMMENTs.** This project has repeatedly shipped names and
   comments asserting more than the code delivers — `owner_segment`, a `MOVES SPLITS` comment over
   a column nothing reads, a `billed` column no reader consumes. Hold every COMMENT to its code.
7. **Anything the plan got wrong.** It has been corrected four times and each correction improved
   it. If the implementation is right and the plan is wrong, say so.

## The code

`supabase/migrations/255_pre_c2a_split_sheet_transactional_rpcs.sql`,      741 lines, verbatim:

    -- ============================================================
    -- Funūn — Phase 50.5 (buyer-song-unit), the pre-C2a RPC slice.
    -- Migration 255: four transactional RPCs closing the split-sheet /
    --                e-sign races the slice plan documents (50.5-PRE-C2A-
    --                RPC-PLAN.md) — split_sheet_approve_or_counter,
    --                split_sheet_send_for_approval, split_sheet_finalize_mint,
    --                split_sheet_finalize_void.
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
    -- (migrations 078, 080, 136, 177, 181-254 and this project's CLAUDE.md all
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
    --     parameter
    --
    -- Migration 237 (split_sheets_guard_execution) is UNCHANGED and is not
    -- bypassed by a trick: it already exempts current_user = service_role (or
    -- a NULL auth.role(), the service-client case) in its own v_privileged
    -- check, which these functions ride on by virtue of being invoked AS
    -- service_role (SECURITY INVOKER), the same way the four routes already
    -- write today.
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
    --                FUNCTION IN THIS FILE: none of the four INSERTs a party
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
    -- identical in all four so they cannot deadlock against each other. This is
    -- a disjoint lock domain from migration 248's commercial song-row chain —
    -- see the plan's note on why that citation does not apply here, and why
    -- C2a's enqueue trigger will need its own check once it lands.
    --
    -- ─── WHAT THIS FILE DOES NOT FIX ─────────────────────────────────────────
    -- mint-envelope's DocuSeal calls (createRequest, the PDF render) happen
    -- OUTSIDE any transaction, before split_sheet_finalize_mint is ever called.
    -- A billed object can exist at the provider with no local row to show for
    -- it if the process dies between the provider call and this RPC; the
    -- atomic mint claim (migration 216) prevents a DUPLICATE bill, it does not
    -- prevent an ORPHAN one. This migration makes the LOCAL half atomic and
    -- idempotent at the claim boundary; the durable void-intent ledger that
    -- makes the orphan case recoverable is Task 3 of the plan, not this file.
    --
    -- The void intent is also not assumed here: split_sheet_finalize_void
    -- takes the sheet id and envelope id as plain arguments rather than
    -- reading a void-intent table or an esign_envelopes column, because the
    -- plan has not yet decided which of those two shapes the intent takes.
    -- ============================================================
    
    -- Idempotent guard matching migration 111's precedent: pgcrypto is already
    -- installed on production (111 put it in `extensions`), this statement is
    -- a no-op there and makes the scratch-verify harness self-sufficient.
    CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;
    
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
    
      -- LOCK ORDER (1 of 2): the sheet row first, in every one of these four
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
      'Atomic replacement for the approve/counter half of app/api/approve/[token]/route.ts. Resolves and locks the party BY TOKEN (never a caller id), re-reads sheet.status and party.approval_status under the lock, applies the decision with CAS on approval_status, recomputes consensus from a fresh read, and updates the sheet with CAS on its observed status. Returns party_transitioned so the caller can decide on notification without inferring it from approval_status. SECURITY INVOKER, service_role only (R-21-style Option A): identity arrives from the route, which has already authenticated the token holder.';
    
    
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
    CREATE OR REPLACE FUNCTION public.split_sheet_send_for_approval(
      p_sheet_id         UUID,
      p_actor_id         UUID,   -- asserted by the route after its own session check
      p_token_expires_at TIMESTAMPTZ,
      p_expected_status  TEXT DEFAULT NULL  -- caller-side CAS token, 198-style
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
      v_total       NUMERIC;
      v_party_count INT;
      v_affected    INT;
    BEGIN
      SET LOCAL lock_timeout = '3s';
    
      IF p_sheet_id IS NULL OR p_actor_id IS NULL OR p_token_expires_at IS NULL THEN
        RAISE EXCEPTION 'p_sheet_id, p_actor_id and p_token_expires_at are required'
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
    
      IF p_expected_status IS NOT NULL AND v_sheet.status IS DISTINCT FROM p_expected_status THEN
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
      UPDATE public.split_sheet_parties
         SET approval_token   = encode(extensions.gen_random_bytes(32), 'hex'),
             token_expires_at = p_token_expires_at,
             approval_status  = 'pending'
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
      'Atomic replacement for app/api/split-sheets/[id]/send-for-approval/route.ts. Adds the lifecycle gate that route never had (refuses esign_pending/executed), re-validates ownership and the 100% split total under the sheet lock, then writes every party token and the pending_approval flip in one transaction with exact affected-row verification. Returns one row per party with its fresh approval_token so the caller can send the approval emails AFTER commit. SECURITY INVOKER, service_role only.';
    
    
    -- ─── (3) public.split_sheet_finalize_mint ────────────────────────────────
    -- The LOCAL half of app/api/split-sheets/[id]/mint-envelope/route.ts's
    -- steps 6-8 (persist the envelope + signers, apply the fast-lane backfill,
    -- freeze the sheet, persist tokens) PLUS completing the atomic mint claim
    -- (migration 216) in the SAME transaction. Everything before this call --
    -- the pre-flight gates, the PDF render, the DocuSeal createRequest call,
    -- claim_esign_mint() and record_esign_mint_provider() -- stays in the
    -- route exactly where it is: an RPC cannot make an external HTTP call
    -- transactional, and this function does not pretend otherwise (see the
    -- file header).
    --
    -- IDEMPOTENT BY CONSTRUCTION, not by a dedup column: because this whole
    -- function is one transaction, any failure anywhere below rolls back
    -- EVERYTHING it wrote, including the envelope and signer inserts. A retry
    -- after a crash is therefore a clean first attempt from the database's
    -- point of view, as long as the matching esign_mint_claims row is still
    -- live -- which is exactly what the claim-match check below verifies
    -- before writing anything.
    CREATE OR REPLACE FUNCTION public.split_sheet_finalize_mint(
      p_sheet_id                UUID,
      p_claim_token             UUID,
      p_provider_request_id     TEXT,
      p_provider_template_id    TEXT,
      p_party_identity_snapshot JSONB,
      p_signers                 JSONB,   -- [{party_id, docuseal_submitter_id, signer_slug}, ...]
      p_is_fast_lane             BOOLEAN,
      p_token_expires_at         TIMESTAMPTZ
    )
    RETURNS TABLE (
      outcome      TEXT,  -- 'ok' | 'not_found' | 'claim_mismatch' | 'frozen'
      sheet_id     UUID,
      sheet_status TEXT,
      envelope_id  UUID
    )
    LANGUAGE plpgsql
    SECURITY INVOKER
    SET search_path = ''
    AS $$
    DECLARE
      v_sheet       public.split_sheets%ROWTYPE;
      v_claim       public.esign_mint_claims%ROWTYPE;
      v_envelope_id UUID;
      v_now         TIMESTAMPTZ := now();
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
    
      -- The claim, not the sheet's status, is the idempotency boundary:
      -- migration 216's claim_esign_mint()/record_esign_mint_provider() have
      -- already run (in the route, before this call) and left exactly one
      -- esign_mint_claims row naming this sheet, this token, this provider
      -- request id. If no such row matches, either this call is a stale
      -- retry of an attempt a PREVIOUS call to this function already
      -- completed (which deletes the claim row, see below), or the token/
      -- request id were forged -- either way, nothing is written.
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
    
      -- (4) MUTATE -- a fresh envelope row per attempt (P17-02: a void→re-mint
      -- cycle never overwrites the voided attempt).
      INSERT INTO public.esign_envelopes (
        split_sheet_id, docuseal_submission_id, docuseal_template_id,
        status, order_mode, billed, party_identity_snapshot
      ) VALUES (
        v_sheet.id, p_provider_request_id, p_provider_template_id,
        'pending', 'random', FALSE, p_party_identity_snapshot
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
         SET approval_token   = encode(extensions.gen_random_bytes(32), 'hex'),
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
    
    REVOKE ALL ON FUNCTION public.split_sheet_finalize_mint(UUID, UUID, TEXT, TEXT, JSONB, JSONB, BOOLEAN, TIMESTAMPTZ)
      FROM PUBLIC, anon, authenticated;
    GRANT EXECUTE ON FUNCTION public.split_sheet_finalize_mint(UUID, UUID, TEXT, TEXT, JSONB, JSONB, BOOLEAN, TIMESTAMPTZ)
      TO service_role;
    
    COMMENT ON FUNCTION public.split_sheet_finalize_mint(UUID, UUID, TEXT, TEXT, JSONB, JSONB, BOOLEAN, TIMESTAMPTZ) IS
      'The LOCAL half of mint-envelope: inserts the esign_envelopes + esign_envelope_signers rows, applies the fast-lane backfill, freezes the sheet to esign_pending, persists missing party tokens, and completes the migration 216 mint claim -- all in one transaction. Idempotent at the claim boundary: any failure rolls back everything this function wrote, so a retry with the same claim_token/provider_request_id is a clean first attempt. Does NOT make the DocuSeal provider call atomic -- that call happens in the route before this function is invoked and is explicitly out of scope (see file header). SECURITY INVOKER, service_role only.';
    
    
    -- ─── (4) public.split_sheet_finalize_void ────────────────────────────────
    -- Replaces the write half of app/api/split-sheets/[id]/void/route.ts's
    -- normal path (steps 4-5: the local writes after the provider archive
    -- call, which stays in the route since it is an external call this RPC
    -- cannot make transactional). The resume path (void route 3b, no pending
    -- envelope found) is a distinct recovery flow and is left to Task 2 to
    -- decide whether it also calls an RPC.
    --
    -- Takes the sheet id and envelope id as PLAIN ARGUMENTS rather than
    -- reading a void-intent table or an esign_envelopes column -- Task 3 (the
    -- durable void intent) has not yet decided which of those two shapes it
    -- takes, and this function must not assume either.
    CREATE OR REPLACE FUNCTION public.split_sheet_finalize_void(
      p_sheet_id                 UUID,
      p_envelope_id              UUID,
      p_expected_envelope_status TEXT,   -- caller-side CAS token, 198-style
      p_has_counter               BOOLEAN
    )
    RETURNS TABLE (
      outcome         TEXT,  -- 'ok' | 'not_found' | 'stale' | 'frozen'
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
      v_sheet      public.split_sheets%ROWTYPE;
      v_envelope   public.esign_envelopes%ROWTYPE;
      v_now        TIMESTAMPTZ := now();
      v_new_status TEXT;
      v_affected   INT;
    BEGIN
      SET LOCAL lock_timeout = '3s';
    
      IF p_sheet_id IS NULL OR p_envelope_id IS NULL OR p_expected_envelope_status IS NULL THEN
        RAISE EXCEPTION 'p_sheet_id, p_envelope_id and p_expected_envelope_status are required'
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
    
      -- A fully executed document is immutable (lib/split-sheets/lifecycle.ts)
      -- and is never withdrawn through this path -- matches the route's own
      -- gate.
      IF v_sheet.status = 'executed' THEN
        RETURN QUERY SELECT 'frozen'::TEXT, v_sheet.id, v_sheet.status, NULL::UUID, NULL::TEXT;
        RETURN;
      END IF;
    
      -- LOCK ORDER (2 of 2): then the party rows, ascending id. Not written
      -- here -- hasCounter is derived by the caller from its own read -- but
      -- locked anyway so a concurrent approve/counter on the SAME sheet queues
      -- behind this transaction rather than racing the sheet-status reset
      -- below.
      PERFORM 1
        FROM public.split_sheet_parties
       WHERE split_sheet_id = v_sheet.id
       ORDER BY id
       FOR NO KEY UPDATE;
    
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
      -- what the caller claims to expect. This is the direct DB-level fix for
      -- the money-column finding in the plan survey (#2): the real spend
      -- surface (app/(admin)/admin/esign-usage) counts status='completed', and
      -- an unconditional status: 'completed' -> 'voided' write silently
      -- decrements that estimate. Today's route only reaches this path
      -- through a query already filtered to status='pending', so the bug is
      -- latent rather than reachable from the UI -- this function closes the
      -- path at the data layer so a future caller cannot reopen it.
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
    
      v_new_status := CASE WHEN p_has_counter THEN 'countered' ELSE 'pending_approval' END;
    
      -- CAS on the sheet's observed status.
      UPDATE public.split_sheets
         SET status = v_new_status
       WHERE id = v_sheet.id
         AND status = v_sheet.status;
    
      RETURN QUERY SELECT 'ok'::TEXT, v_sheet.id, v_new_status, v_envelope.id, 'voided'::TEXT;
    END;
    $$;
    
    REVOKE ALL ON FUNCTION public.split_sheet_finalize_void(UUID, UUID, TEXT, BOOLEAN)
      FROM PUBLIC, anon, authenticated;
    GRANT EXECUTE ON FUNCTION public.split_sheet_finalize_void(UUID, UUID, TEXT, BOOLEAN)
      TO service_role;
    
    COMMENT ON FUNCTION public.split_sheet_finalize_void(UUID, UUID, TEXT, BOOLEAN) IS
      'Atomic replacement for the local-write half of app/api/split-sheets/[id]/void/route.ts''s normal path (not the resume/recovery path). Marks the named envelope voided with CAS on its observed status and resets the sheet to countered or pending_approval, atomically, with CAS on the sheet''s observed status too. Refuses to void a status=completed envelope outright, regardless of the caller''s expected-status argument -- the direct fix for the plan survey''s money-column finding. Takes sheet id and envelope id as plain arguments; assumes nothing about Task 3''s void-intent storage shape. SECURITY INVOKER, service_role only.';
    
    NOTIFY pgrst, 'reload schema';

## What my own verification already established, so you do not repeat it

I ran the author's harness against a real embedded PostgreSQL 17. The rollback probe is sound and
not vacuous — it proves the writes LANDED mid-transaction before proving the rollback reverted
them:

    BEFORE            parties pending  · sheet draft         · members 2 · collab pending · envelopes 0
    MID-TRANSACTION   parties approved · sheet esign_pending · members 3 · collab confirmed · envelopes 1
    forced 23514
    AFTER             parties pending  · sheet draft         · members 2 · collab pending · envelopes 0

`work_diary_events` held at its pre-call count throughout, confirming the author's correction to
the plan: it is never reached, because none of these four functions inserts a party row.

Also already checked: every table reference is schema-qualified; `SECURITY INVOKER` and
`SET search_path = ''` on all four; `REVOKE ALL` then `GRANT EXECUTE TO service_role` on all four.

Running the harness also caught a bug static review had missed — `send_for_approval` read
`split_percentage` unqualified where it is also an OUT parameter, a `42702` detectable only at
execution. Already fixed with a table alias. **Look for more of that class**: plpgsql bodies are
not validated at CREATE time, so a name collision or a wrong type only surfaces when the line
runs, and a probe that never reaches that branch will not find it.

## One addition the author made beyond the plan, which I want judged

`split_sheet_finalize_void` refuses to void an envelope whose `status = 'completed'`, regardless
of the caller's claimed expected status. The reasoning was that the spend surface counts
`status = 'completed'`, so letting a completed envelope be voided silently decrements a money
figure. That is a real defect, but this is a behaviour change beyond the plan's scope, added at
the data layer rather than in the route. Is it correct, is it in the right place, and does it
break any legitimate flow that needs to void a completed envelope?

Remember: ONE fenced block, four-space indentation, no triple backticks inside.
