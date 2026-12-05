-- ============================================================
-- Funūn — Writer's Room chat
-- Migration 258: public.work_room_messages — the room's chat stream (D-04).
--
-- HUMAN-GATED. Do not apply from an agent. The project owner runs
-- `supabase db push` after reviewing this file. Nothing in this migration
-- is applied by this plan — see 42-08-PLAN.md for live establishment.
--
-- ─── WHAT THIS TABLE IS, AND WHAT IT DELIBERATELY IS NOT ─────────────────
-- A chat message is an announcement, not evidence. D-03 draws that line at
-- the database tier rather than by convention: migration 138's diary table
-- is the immutable record — one SELECT policy, no UPDATE
-- policy, no DELETE policy, and none may be added to it. This table is the
-- other half of that line. It is deletable and prunable by design, and
-- because it is deletable it must never be the thing anything depends on
-- for proof. If the stream were the record, deleting a message would
-- delete evidence.
--
-- Migration 138's doctrine states this twice, and both statements bind
-- this table too:
--   138:16-19   "There is deliberately no UPDATE policy and no DELETE
--                policy anywhere in this phase, and none may be added."
--   138:108-114 "THE ONE DELIBERATE EXCEPTION: kind 'note' has no trigger
--                ... It is the only app-authored diary kind and it must
--                stay the only one — the moment a second kind is written
--                from app code, the never-depends-on-discipline guarantee
--                becomes a convention again."
-- This table adds NO diary kind, app-authored or otherwise, and carries NO
-- trigger that writes into the diary table. A message is rendered into
-- the room's stream by `lib/catalogue/room-stream.ts` reading this table
-- directly (RoomMessageRowLike), never by this table announcing itself into
-- the diary.
--
-- Security posture is copied wholesale from `work_studio_notes`
-- (migration 180:36-50), the nearest in-repo analogue: RLS, exactly one
-- SELECT policy through migration 136's owner-or-member helper pair, a
-- table-level REVOKE before a column-scoped GRANT SELECT, and a BEFORE
-- INSERT validator trigger proving every human referenced in the row (the
-- author, every mention) is a participant in the work. Unlike 180, this
-- table carries NO INSERT policy and NO app-callable SECURITY DEFINER
-- write function for authenticated — per this phase's CONTEXT.md, writes
-- arrive only through the service role after a route resolves access, so
-- every guardrail here is restated as a WHERE filter in that route.
-- ============================================================

CREATE TABLE public.work_room_messages (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  work_id             UUID NOT NULL REFERENCES public.works(id) ON DELETE CASCADE,
  author_user_id      UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  body                TEXT NOT NULL,
  mentioned_user_ids  UUID[] NOT NULL DEFAULT '{}'::UUID[],
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- Second validation layer behind the route's zod schema. This is the
  -- phase's highest-volume client-authored write, so both bounds are
  -- explicit rather than left open:
  --   body: 1-4000 chars, trimmed — four times work_studio_notes' 2000-char
  --   ceiling, because a chat message plausibly carries a pasted lyric
  --   draft or a longer note than a threaded studio comment would.
  --   mentions: capped at 25, matching work_studio_notes (180:26) — the
  --   realistic ceiling on a work's membership, not a different number
  --   invented for no reason.
  CHECK (body = btrim(body) AND char_length(body) BETWEEN 1 AND 4000),
  CHECK (cardinality(mentioned_user_ids) <= 25)
);

-- Matches the shape 138:77 uses for the diary: the stream's read is the
-- same keyset (work, newest first).
CREATE INDEX idx_work_room_messages_work_created
  ON public.work_room_messages (work_id, created_at DESC);

ALTER TABLE public.work_room_messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY work_room_messages_select
ON public.work_room_messages
FOR SELECT TO authenticated
USING (
  public.is_work_owner(work_id, auth.uid())
  OR public.work_member_tier(work_id, auth.uid()) IS NOT NULL
);

-- No INSERT, UPDATE or DELETE policy for authenticated: writes go through
-- the service role after the route resolves access (CONTEXT.md). The
-- table-level REVOKE precedes the column-scoped GRANT, the ordering the
-- 231 post-mortem makes load-bearing.
REVOKE ALL ON TABLE public.work_room_messages FROM PUBLIC, anon, authenticated;
GRANT SELECT (
  id, work_id, author_user_id, body, mentioned_user_ids, created_at
) ON public.work_room_messages TO authenticated;

COMMENT ON TABLE public.work_room_messages IS
  'The Writer''s Room chat stream (D-04). An announcement, not evidence: deletable and prunable by design, with no diary trigger and no reference to the diary table from migration 138. D-03 enforced at the database tier — if this table were the record, deleting a message would delete evidence. This table adds no diary kind; the only app-authored diary kind remains ''note'' per migration 138''s doctrine. Writes arrive only through the service role after a route resolves access — no INSERT, UPDATE or DELETE policy exists for authenticated.';

CREATE OR REPLACE FUNCTION public.validate_work_room_message()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_mentioned_user_id UUID;
BEGIN
  IF NEW.author_user_id IS NULL OR NOT (
    public.is_work_owner(NEW.work_id, NEW.author_user_id)
    OR public.work_member_tier(NEW.work_id, NEW.author_user_id) IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'room_message_author_not_participant' USING ERRCODE = 'P0001';
  END IF;

  FOREACH v_mentioned_user_id IN ARRAY NEW.mentioned_user_ids LOOP
    IF NOT (
      public.is_work_owner(NEW.work_id, v_mentioned_user_id)
      OR public.work_member_tier(NEW.work_id, v_mentioned_user_id) IS NOT NULL
    ) THEN
      RAISE EXCEPTION 'room_message_recipient_not_participant' USING ERRCODE = 'P0001';
    END IF;
  END LOOP;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_validate_work_room_message
  BEFORE INSERT OR UPDATE OF work_id, author_user_id, mentioned_user_ids
  ON public.work_room_messages
  FOR EACH ROW EXECUTE FUNCTION public.validate_work_room_message();

NOTIFY pgrst, 'reload schema';

-- ─── OWNER-RUN BEHAVIORAL VERIFICATION ────────────────────────────────────
--
-- Four probes, each asking whether the privilege is gone (or present) and
-- each paired with a positive control, so a probe that "passes" against a
-- table nobody can touch at all is not mistaken for a working guardrail.
--
--   P1  MUST FAIL    -- an authenticated session attempts a direct
--                        PostgREST INSERT into work_room_messages and is
--                        refused (no INSERT policy exists for
--                        authenticated; REVOKE ALL precedes the SELECT
--                        grant).
--   P2  MUST FAIL     -- an authenticated session that is NOT a member of
--                        the work attempts a SELECT and sees zero rows.
--   P3  MUST SUCCEED   -- an authenticated session that IS a member of the
--                        work SELECTs and sees the room's messages. (The
--                        positive control for P2: a refusal-only probe set
--                        cannot distinguish "RLS is correct" from "nobody
--                        can read this table at all".)
--   P4a MUST SUCCEED   -- a service-role INSERT whose author_user_id is an
--                        actual participant in the work is accepted.
--   P4b MUST FAIL      -- a service-role INSERT whose author_user_id is
--                        NOT a participant in the work is refused by
--                        trg_validate_work_room_message, proving the
--                        validator runs even for the service role rather
--                        than only gating the (nonexistent) authenticated
--                        INSERT path.
