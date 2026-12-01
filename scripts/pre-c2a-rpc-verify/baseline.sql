-- Scratch baseline for migration 255 (the pre-C2a split-sheet RPC slice).
--
-- NOT the production schema. Creates only what the real migrations applied
-- after this file (066, 079, 216, 237, then 255 itself) reference or
-- require to exist, following the pattern scripts/d21-migration-254-verify
-- and scripts/crate-scratch-verify established: apply the REAL migration
-- file wherever that file's own scope is narrow enough, and reconstruct a
-- minimal supporting table directly (verbatim DDL, cited by file:line)
-- wherever the real file that created it has unrelated scope this probe
-- does not need.
--
-- Tables reconstructed directly rather than replayed, and why:
--   public.project_members     078:69-76 verbatim. Migration 078 itself
--                               also adds is_project_owner()/RLS policies
--                               unrelated to this slice.
--   public.esign_envelopes,
--   public.esign_envelope_signers
--                               Cumulative shape after 062 (table create),
--                               065 (certificate_path), 124 (completing
--                               status + completion_claim columns), 228
--                               (party_identity_snapshot) -- replaying 062
--                               verbatim would also redefine
--                               calculate_vault_readiness(), which needs
--                               tracks/vault_documents/readiness
--                               machinery this probe does not exercise.
--   public.work_diary_events + capture_split_sheet_party_event() +
--     trg_capture_split_sheet_party
--                               138:63-73 (table), 138:399-437 (function +
--                               trigger) verbatim. Migration 138 is a
--                               900-line multi-concern file covering eight
--                               OTHER diary kinds (lyric blocks, AI
--                               entries, work versions, work members) this
--                               slice never touches; replaying it whole
--                               would require stubbing all of those too.
--   public.vault_documents     Minimal stub (id, user_id, type, status)
--                               -- only so migration 216's second unique
--                               index (on blanket_agreement) can be
--                               created; no row is ever inserted into it.
--
-- Real migration files applied verbatim by apply.mjs, in order:
--   066_split_sheet_identity_foundation.sql
--   079_project_membership_auto.sql
--   216_atomic_esign_mint_claims.sql
--   237_split_sheets_executed_immutability.sql
--   255_pre_c2a_split_sheet_transactional_rpcs.sql  (the migration under test)
--
-- gen_random_uuid() only (core since PG13), never uuid_generate_v4()
-- (crate-scratch-verify's own lesson: uuid-ossp lives in `extensions` in
-- production, not `public`).

CREATE SCHEMA IF NOT EXISTS auth;
CREATE TABLE auth.users (id UUID PRIMARY KEY DEFAULT gen_random_uuid(), email TEXT);

-- 066/079/237's RLS policies and guard functions call auth.uid()/auth.role().
-- auth.uid() returns NULL (this probe never authenticates as a particular
-- user -- every write below goes through the functions under test, which
-- are SECURITY INVOKER and called directly as the migration_runner/current
-- session role, standing in for service_role). auth.role() mirrors
-- migration 237's own v_privileged check: NULL counts as privileged, same
-- as a service-role session with no request JWT.
CREATE OR REPLACE FUNCTION auth.uid() RETURNS UUID
  LANGUAGE sql STABLE AS $$ SELECT NULLIF(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
CREATE OR REPLACE FUNCTION auth.role() RETURNS TEXT
  LANGUAGE sql STABLE AS $$ SELECT NULLIF(current_setting('request.jwt.claim.role', true), '') $$;

-- pgcrypto, matching production (migration 111 installs it into
-- `extensions`) -- migration 255 itself also guards this with IF NOT
-- EXISTS, but the probe needs the schema name resolvable before that.
CREATE SCHEMA IF NOT EXISTS extensions;
CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

CREATE TABLE public.vault_projects (
  id      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users,
  type    TEXT,
  title   TEXT NOT NULL
);

-- 135:77-87, minimal: only id/user_id are read by anything in this slice's
-- path (split_sheets.work_id -> works, and the diary's work_id FK).
CREATE TABLE public.works (
  id      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users ON DELETE CASCADE NOT NULL,
  title   TEXT NOT NULL DEFAULT 'Untitled'
);

-- 018:13-26 + 066's additive columns (applied below via the real file).
CREATE TABLE public.collaborators (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    UUID REFERENCES auth.users ON DELETE CASCADE NOT NULL,
  name       TEXT NOT NULL,
  email      TEXT,
  pro        TEXT,
  ipi        TEXT,
  claimed_by UUID REFERENCES auth.users,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Stub for migration 066's legal_name_locked_at ADD COLUMN target. Nothing
-- in this probe reads or writes any other artist_profiles column.
CREATE TABLE public.artist_profiles (
  user_id UUID PRIMARY KEY REFERENCES auth.users
);

-- 018:38-48 + 062's status widening + 137's work_id column (applied
-- directly here since 062/137 are themselves out of scope; the CHECK
-- below already reflects the post-062 widened set, matching 062:144-146).
CREATE TABLE public.split_sheets (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  initiator_user_id UUID REFERENCES auth.users ON DELETE CASCADE NOT NULL,
  vault_project_id  UUID REFERENCES public.vault_projects ON DELETE SET NULL,
  work_id           UUID REFERENCES public.works ON DELETE SET NULL,
  song_name         TEXT NOT NULL,
  -- Added 2026-12-01. These three came from 063:50-52 and were missing from
  -- this hand-written baseline, so the harness could not exercise the real
  -- split_sheets at all. They are not decoration: renderSplitSheet prints all
  -- three into the signed PDF, and migration 255's agreement_digest now covers
  -- them, so without them split_sheet_prepare_mint fails at runtime with a
  -- plpgsql datum-type error rather than running. A baseline that has drifted
  -- from the schema under test verifies the wrong thing, which is the standing
  -- lesson here; this one at least failed loudly instead of passing green.
  artist_name         TEXT,
  album_project_title TEXT,
  record_label        TEXT,
  status            TEXT NOT NULL DEFAULT 'draft'
                    CHECK (status IN ('draft', 'pending_approval', 'approved', 'countered', 'esign_pending', 'executed')),
  all_approved_at   TIMESTAMPTZ,
  created_at        TIMESTAMPTZ DEFAULT NOW(),
  updated_at        TIMESTAMPTZ DEFAULT NOW()
);

-- 018:61-80, plus 228's identity-provenance columns are NOT needed by this
-- probe (that gate lives in the route, not in these RPCs) so they are
-- omitted deliberately.
CREATE TABLE public.split_sheet_parties (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  split_sheet_id   UUID REFERENCES public.split_sheets ON DELETE CASCADE NOT NULL,
  collaborator_id  UUID REFERENCES public.collaborators ON DELETE SET NULL,
  user_id          UUID REFERENCES auth.users ON DELETE SET NULL,
  name             TEXT NOT NULL,
  email            TEXT,
  pro              TEXT,
  ipi              TEXT,
  split_percentage NUMERIC(6,3) NOT NULL CHECK (split_percentage >= 0 AND split_percentage <= 100),
  role             TEXT,
  approval_status  TEXT NOT NULL DEFAULT 'pending'
                   CHECK (approval_status IN ('pending', 'approved', 'countered')),
  counter_proposal NUMERIC(6,3),
  approval_token   TEXT UNIQUE,
  token_expires_at TIMESTAMPTZ,
  approved_at      TIMESTAMPTZ,
  created_at       TIMESTAMPTZ DEFAULT NOW()
);

-- 078:69-76, verbatim.
CREATE TABLE public.project_members (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID REFERENCES public.vault_projects ON DELETE CASCADE NOT NULL,
  user_id    UUID REFERENCES auth.users ON DELETE CASCADE NOT NULL,
  role       TEXT NOT NULL CHECK (role IN ('owner', 'co-owner', 'editor', 'viewer')),
  added_by   UUID REFERENCES auth.users,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (project_id, user_id)
);

-- Cumulative shape after 062 + 065 + 124 + 228 (see header note).
CREATE TABLE public.esign_envelopes (
  id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  split_sheet_id          UUID REFERENCES public.split_sheets ON DELETE CASCADE NOT NULL,
  docuseal_submission_id  TEXT,
  docuseal_template_id    TEXT,
  status                  TEXT NOT NULL DEFAULT 'pending'
                          CHECK (status IN ('pending', 'completing', 'completed', 'voided', 'expired')),
  order_mode              TEXT NOT NULL DEFAULT 'random',
  executed_file_path      TEXT,
  audit_log_path          TEXT,
  certificate_path        TEXT,
  billed                  BOOLEAN,
  party_identity_snapshot JSONB,
  completion_claim_token  UUID,
  completion_claimed_at   TIMESTAMPTZ,
  created_at              TIMESTAMPTZ DEFAULT NOW(),
  voided_at               TIMESTAMPTZ,
  completed_at            TIMESTAMPTZ
);

CREATE TABLE public.esign_envelope_signers (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  envelope_id           UUID REFERENCES public.esign_envelopes ON DELETE CASCADE NOT NULL,
  split_sheet_party_id  UUID REFERENCES public.split_sheet_parties ON DELETE CASCADE NOT NULL,
  docuseal_submitter_id TEXT,
  signer_slug           TEXT,
  status                TEXT NOT NULL DEFAULT 'pending'
                        CHECK (status IN ('pending', 'opened', 'completed', 'declined')),
  opened_at             TIMESTAMPTZ,
  signed_at             TIMESTAMPTZ
);

-- Stub only -- see header note. No row is ever inserted.
CREATE TABLE public.vault_documents (
  id      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users NOT NULL,
  type    TEXT NOT NULL,
  status  TEXT NOT NULL
);

-- 138:63-73, verbatim.
CREATE TABLE public.work_diary_events (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  work_id       UUID REFERENCES public.works ON DELETE CASCADE NOT NULL,
  kind          TEXT NOT NULL CHECK (kind IN (
                  'version', 'lyric_edit', 'roster', 'sheet', 'ai_entry',
                  'rename', 'reorder', 'detach', 'note'
                )),
  actor_user_id UUID REFERENCES auth.users,
  payload       JSONB NOT NULL DEFAULT '{}',
  created_at    TIMESTAMPTZ DEFAULT NOW()
);

-- 138:399-437, verbatim -- the ONE capture trigger this slice can reach
-- (AFTER INSERT ON split_sheet_parties). The other eight diary kinds
-- (lyric edits, AI entries, work versions/members, reorder, rename) are
-- deliberately not reconstructed; nothing in this slice touches their
-- source tables.
CREATE OR REPLACE FUNCTION public.capture_split_sheet_party_event()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_work_id   UUID;
  v_initiator UUID;
BEGIN
  SELECT sheet.work_id, sheet.initiator_user_id
    INTO v_work_id, v_initiator
  FROM public.split_sheets AS sheet
  WHERE sheet.id = NEW.split_sheet_id;

  IF v_work_id IS NULL THEN
    RETURN NEW;
  END IF;

  INSERT INTO public.work_diary_events (work_id, kind, actor_user_id, payload)
  VALUES (
    v_work_id,
    'sheet',
    COALESCE(auth.uid(), v_initiator),
    jsonb_build_object(
      'sheetId', NEW.split_sheet_id,
      'partyId', NEW.id,
      'name', NEW.name,
      'collaboratorId', NEW.collaborator_id,
      'operation', 'party_added'
    )
  );
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_capture_split_sheet_party ON public.split_sheet_parties;
CREATE TRIGGER trg_capture_split_sheet_party
  AFTER INSERT ON public.split_sheet_parties
  FOR EACH ROW EXECUTE FUNCTION public.capture_split_sheet_party_event();

-- ─── Seed data the probes use ───────────────────────────────────────────
INSERT INTO auth.users (id) VALUES
  ('11111111-1111-1111-1111-111111111111'), -- initiator
  ('22222222-2222-2222-2222-222222222222'), -- party A, claimed
  ('33333333-3333-3333-3333-333333333333'); -- party B, claimed

INSERT INTO public.vault_projects (id, user_id, type, title) VALUES
  ('aaaaaaaa-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'single', 'P');

INSERT INTO public.works (id, user_id, title) VALUES
  ('aaaaaaaa-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111', 'Song');

INSERT INTO public.collaborators (id, user_id, name, email, claimed_by) VALUES
  ('aaaaaaaa-0000-0000-0000-000000000003', '11111111-1111-1111-1111-111111111111', 'Party A', 'a@example.com', '22222222-2222-2222-2222-222222222222'),
  ('aaaaaaaa-0000-0000-0000-000000000004', '11111111-1111-1111-1111-111111111111', 'Party B', 'b@example.com', '33333333-3333-3333-3333-333333333333');
