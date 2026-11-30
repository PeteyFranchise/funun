-- Scratch baseline for migration 254 (D-21: a split sheet names its songs).
-- NOT the production schema. Creates only what 067 and 254 need to apply
-- and be exercised: vault_projects, tracks, split_sheets, split_sheet_parties
-- (067's own RLS policies reference the parties table in a subquery, so it
-- must exist even though this probe never reads it), then 067 itself
-- (verbatim, from supabase/migrations/) creates split_sheet_attachments.
--
-- Modelled on scripts/crate-scratch-verify/baseline.sql's lesson: use
-- gen_random_uuid() (core since PG13), never uuid_generate_v4() — uuid-ossp
-- lives in the `extensions` schema in production, not `public`, and a
-- baseline that installs it into `public` certifies SQL that fails for
-- real.

CREATE SCHEMA IF NOT EXISTS auth;
CREATE TABLE auth.users (id UUID PRIMARY KEY DEFAULT gen_random_uuid(), email TEXT);

-- 067's RLS policies call auth.uid(). Stand-in per crate-scratch-verify's
-- baseline.sql: returns NULL, which is all this probe needs — it never
-- authenticates as a particular user, it tests the CHECK constraint, which
-- applies regardless of who the row is attributed to.
CREATE OR REPLACE FUNCTION auth.uid() RETURNS UUID
  LANGUAGE sql STABLE AS $$ SELECT NULLIF(current_setting('request.jwt.claim.sub', true), '')::uuid $$;

CREATE TABLE public.vault_projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users,
  type TEXT,
  title TEXT NOT NULL
);

CREATE TABLE public.tracks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID REFERENCES public.vault_projects ON DELETE CASCADE NOT NULL,
  title TEXT
);

-- Minimal split_sheets — only the columns 067 ALTERs or reads in its
-- policies/backfill (id, initiator_user_id, vault_project_id, created_at).
-- 067 adds track_id and source itself via ALTER TABLE ... ADD COLUMN.
CREATE TABLE public.split_sheets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  initiator_user_id UUID REFERENCES auth.users NOT NULL,
  vault_project_id UUID REFERENCES public.vault_projects ON DELETE SET NULL,
  song_name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Minimal split_sheet_parties — exists only so 067's
-- "Party sees own sheet's attachments" policy (an EXISTS subquery against
-- this table) parses; this probe inserts no rows into it.
CREATE TABLE public.split_sheet_parties (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  split_sheet_id UUID REFERENCES public.split_sheets ON DELETE CASCADE NOT NULL,
  user_id UUID REFERENCES auth.users
);

-- ─── Seed data the probe uses ───────────────────────────────────────────
INSERT INTO auth.users (id) VALUES ('11111111-1111-1111-1111-111111111111');
INSERT INTO public.vault_projects (id, user_id, type, title) VALUES
  ('22222222-2222-2222-2222-222222222222', '11111111-1111-1111-1111-111111111111', 'single', 'P');
INSERT INTO public.tracks (id, project_id, title) VALUES
  ('33333333-3333-3333-3333-333333333333', '22222222-2222-2222-2222-222222222222', 'Song');
INSERT INTO public.split_sheets (id, initiator_user_id, vault_project_id, song_name) VALUES
  ('44444444-4444-4444-4444-444444444444', '11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222', 'Song');
