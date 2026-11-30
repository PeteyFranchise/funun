-- ============================================================================
-- Funūn — inventory of split sheets stranded by the unchecked writes fixed in
-- quick task 261129-74v. READ ONLY: every statement is a SELECT. Nothing here
-- mutates, and it is for the OWNER to run against production. It was never
-- executed from the session that wrote it.
--
-- WHY AN INVENTORY AND NOT A REPAIR. The code fix stops new sheets from
-- entering these states and gives two of them a way out, but it cannot know
-- how many sheets are ALREADY in them. Each query below counts one failure
-- mode and returns enough to act per sheet. Repair is deliberately not
-- scripted: sections A and B are now self-healing through the product (the
-- collaborator re-opens their link, the artist clicks Void again), and section
-- C involves a live billed envelope at DocuSeal, which must be reconciled
-- against the provider rather than patched in the database.
--
-- HOW TO READ A ZERO. A zero row count here means "no sheet is in this state
-- right now". It does not mean the defect never fired: a sheet an artist gave
-- up on and deleted, or re-created from scratch, leaves no trace in these
-- shapes. Treat zero as "nothing to repair", not as "this never happened".
-- ============================================================================


-- ─── A. Consensus never completed (defect 1, IRRECOVERABLE before the fix) ──
-- Every party approved, but the sheet never left 'pending_approval' because
-- the sheet-status flip was swallowed. The collaborator saw "Split approved".
-- The sheet cannot be minted for signature in this state.
--
-- NOW SELF-HEALING: the party's approval link no longer 410s for an
-- already-approved party, so re-opening it and approving again finishes the
-- consensus flip. `latest_party_approval` is the timestamp to quote when
-- asking an artist to nudge their collaborators.
SELECT
  s.id                        AS sheet_id,
  s.song_name,
  s.initiator_user_id,
  s.status                    AS sheet_status,
  COUNT(p.id)                 AS party_count,
  MAX(p.approved_at)          AS latest_party_approval,
  s.created_at                AS sheet_created_at
FROM public.split_sheets s
JOIN public.split_sheet_parties p ON p.split_sheet_id = s.id
WHERE s.status = 'pending_approval'
  AND s.all_approved_at IS NULL
GROUP BY s.id, s.song_name, s.initiator_user_id, s.status, s.created_at
HAVING COUNT(*) FILTER (WHERE p.approval_status <> 'approved') = 0
ORDER BY latest_party_approval DESC NULLS LAST;


-- ─── A2. A counter that the sheet never recorded (defect 1, counter path) ───
-- A party countered, but the sheet still reads 'pending_approval'. Lower
-- stakes than A: the counter IS on the party row, and a sheet in
-- 'pending_approval' is still editable, so the initiator has a way forward.
-- Listed so the count is known rather than assumed.
SELECT
  s.id            AS sheet_id,
  s.song_name,
  s.initiator_user_id,
  s.status        AS sheet_status,
  p.id            AS party_id,
  p.name          AS party_name,
  p.counter_proposal
FROM public.split_sheets s
JOIN public.split_sheet_parties p ON p.split_sheet_id = s.id
WHERE s.status = 'pending_approval'
  AND p.approval_status = 'countered'
ORDER BY s.created_at DESC;


-- ─── B. Void left halfway (defect 2, IRRECOVERABLE before the fix) ──────────
-- The envelope is voided but the sheet is still frozen at 'esign_pending', so
-- it rendered read-only AND refused a retry: uneditable, unsignable, no way
-- out. The response had already reported the status it failed to persist.
--
-- NOW SELF-HEALING: the void route's resume path (step 3b) finishes the reset
-- on the next attempt. Tell these artists to click Void once more.
SELECT
  s.id                AS sheet_id,
  s.song_name,
  s.initiator_user_id,
  s.status            AS sheet_status,
  e.id                AS envelope_id,
  e.status            AS envelope_status,
  e.voided_at,
  e.docuseal_submission_id
FROM public.split_sheets s
JOIN public.esign_envelopes e ON e.split_sheet_id = s.id
WHERE s.status = 'esign_pending'
  AND e.status = 'voided'
  -- No live attempt alongside the voided one: a sheet that was re-minted
  -- after its void is healthy and must not appear here.
  AND NOT EXISTS (
    SELECT 1 FROM public.esign_envelopes e2
    WHERE e2.split_sheet_id = s.id
      AND e2.status IN ('pending', 'completing', 'completed')
  )
ORDER BY e.voided_at DESC NULLS LAST;


-- ─── C. A LIVE ENVELOPE OVER AN EDITABLE SHEET (defect 3) ───────────────────
-- THE ONE TO LOOK AT FIRST. A real, billed DocuSeal envelope is out for
-- signature, signing emails have been sent, and the sheet never moved past the
-- freeze boundary — so assertEditable() still allows edits and the artist
-- could have changed parties or percentages underneath a live signature
-- request on a legal document.
--
-- Each row needs a decision against DocuSeal, not a database patch:
--   - If nobody has signed: void it (the void route now accepts these, which
--     it previously refused with a 409), then re-mint cleanly.
--   - If anyone HAS signed: the signed document and the sheet may describe
--     different terms. Compare esign_envelopes.party_identity_snapshot (the
--     exact identities the PDF was rendered from) against the current party
--     rows before deciding anything.
--
-- `identity_changed_after_mint` IS that comparison, not a stand-in for it.
-- An earlier draft of this query used `(s.updated_at > e.created_at)` —
-- CONFIRMED WRONG before this file shipped: `split_sheets.updated_at` is
-- never maintained. It is a plain `DEFAULT NOW()` column from migration 018
-- with no `BEFORE UPDATE` trigger ever attached to this table across any
-- migration in this repo (the shared `update_updated_at()` from migration
-- 001 is attached to vault_projects/artist_profiles/subscriptions/tracks,
-- never split_sheets; migrations 079 and 237 add triggers that fire on
-- split_sheets changes but neither one touches `updated_at`), and no
-- application write sets it either. That expression was `false` on every
-- row, every time — a named signal that nothing underneath it checked.
-- `identity_changed_after_mint` instead reads the actual evidence D-17/D-18
-- already point at: it unnests `party_identity_snapshot` (the identities the
-- PDF was rendered from, migration 228) and compares each snapshotted
-- party's legal_name/pro/ipi/publishing_designee/administrator against that
-- same party's CURRENT row. NULL means "no snapshot to compare against" —
-- read that as unknown, not as false; TRUE is the serious case this section
-- exists to surface.
SELECT
  s.id                        AS sheet_id,
  s.song_name,
  s.initiator_user_id,
  s.status                    AS sheet_status,
  e.id                        AS envelope_id,
  e.docuseal_submission_id,
  e.created_at                AS envelope_created_at,
  e.billed,
  CASE
    WHEN e.party_identity_snapshot IS NULL THEN NULL
    ELSE EXISTS (
      SELECT 1
      FROM jsonb_array_elements(e.party_identity_snapshot) AS snap
      JOIN public.split_sheet_parties p2
        ON p2.id = (snap->>'partyId')::uuid
       AND p2.split_sheet_id = s.id
      WHERE COALESCE(p2.legal_name, '')            IS DISTINCT FROM COALESCE(snap->'identity'->>'legal_name', '')
         OR COALESCE(p2.pro, '')                    IS DISTINCT FROM COALESCE(snap->'identity'->>'pro', '')
         OR COALESCE(p2.ipi, '')                     IS DISTINCT FROM COALESCE(snap->'identity'->>'ipi', '')
         OR COALESCE(p2.publishing_designee, '')     IS DISTINCT FROM COALESCE(snap->'identity'->>'publishing_designee', '')
         OR COALESCE(p2.administrator, '')           IS DISTINCT FROM COALESCE(snap->'identity'->>'administrator', '')
    )
  END                                                AS identity_changed_after_mint,
  COUNT(sg.id)                        AS signer_rows,
  COUNT(sg.id) FILTER (WHERE sg.status = 'completed') AS signers_completed
FROM public.split_sheets s
JOIN public.esign_envelopes e ON e.split_sheet_id = s.id
LEFT JOIN public.esign_envelope_signers sg ON sg.envelope_id = e.id
WHERE e.status IN ('pending', 'completing')
  AND s.status NOT IN ('esign_pending', 'executed')
GROUP BY s.id, s.song_name, s.initiator_user_id, s.status,
         e.id, e.docuseal_submission_id, e.created_at, e.billed,
         e.party_identity_snapshot
ORDER BY identity_changed_after_mint DESC NULLS LAST, e.created_at DESC;


-- ─── C2. Mint claims left in reconcile (defect 3, the fix's own signal) ─────
-- A claim row holding a provider_request_id means a DocuSeal envelope was
-- created and the mint never completed. claim_esign_mint() returns 'reconcile'
-- for these, so the artist gets a 409 and cannot re-mint until one is cleared.
-- Expect this set to grow slightly AFTER the fix ships: that is the fix
-- working, because the route now stops instead of reporting success. Cross
-- reference against section C by subject_id.
SELECT
  c.instrument_kind,
  c.subject_id,
  c.actor_user_id,
  c.claimed_at,
  c.provider_request_id,
  c.provider_recorded_at,
  e.id      AS matching_envelope_id,
  e.status  AS matching_envelope_status
FROM public.esign_mint_claims c
LEFT JOIN public.esign_envelopes e
  ON e.docuseal_submission_id = c.provider_request_id
WHERE c.provider_request_id IS NOT NULL
ORDER BY c.claimed_at DESC;


-- ─── D. Approval links that cannot resolve (defect 4) ───────────────────────
-- A party on a sheet that is out for approval with no approval_token on its
-- row. The route built the emailed /approve/<token> URL from an in-memory map
-- and sent regardless, so a lost token write mailed a real link pointing at a
-- token that is in no row.
--
-- WHAT THIS QUERY CANNOT TELL YOU. Whether an email actually went out. Resend
-- holds that, not this database, so a row here is "this party has no usable
-- link", which is worth fixing either way. Do NOT read a row as proof that a
-- dead link was delivered, and do not read an empty result as proof none was:
-- a later successful send-for-approval overwrites the token and erases the
-- evidence. Resend's delivery log for the subject line
-- 'Split sheet approval requested for' is the independent source.
--
-- REMEDY: the initiator re-sends for approval, which regenerates every token.
SELECT
  s.id            AS sheet_id,
  s.song_name,
  s.initiator_user_id,
  s.status        AS sheet_status,
  p.id            AS party_id,
  p.name          AS party_name,
  p.email         AS party_email,
  p.approval_status,
  p.token_expires_at
FROM public.split_sheets s
JOIN public.split_sheet_parties p ON p.split_sheet_id = s.id
WHERE s.status IN ('pending_approval', 'esign_pending')
  AND p.email IS NOT NULL
  AND p.approval_token IS NULL
ORDER BY s.created_at DESC;


-- ─── E. One-line count of everything above ─────────────────────────────────
-- Run this first. If every number is zero there is nothing to repair, subject
-- to the "HOW TO READ A ZERO" note in the header.
SELECT
  (SELECT COUNT(*) FROM (
     SELECT s.id FROM public.split_sheets s
     JOIN public.split_sheet_parties p ON p.split_sheet_id = s.id
     WHERE s.status = 'pending_approval' AND s.all_approved_at IS NULL
     GROUP BY s.id
     HAVING COUNT(*) FILTER (WHERE p.approval_status <> 'approved') = 0
   ) a) AS a_consensus_never_completed,
  (SELECT COUNT(DISTINCT s.id) FROM public.split_sheets s
     JOIN public.split_sheet_parties p ON p.split_sheet_id = s.id
     WHERE s.status = 'pending_approval' AND p.approval_status = 'countered'
  ) AS a2_counter_not_recorded,
  (SELECT COUNT(DISTINCT s.id) FROM public.split_sheets s
     JOIN public.esign_envelopes e ON e.split_sheet_id = s.id
     WHERE s.status = 'esign_pending' AND e.status = 'voided'
       AND NOT EXISTS (
         SELECT 1 FROM public.esign_envelopes e2
         WHERE e2.split_sheet_id = s.id
           AND e2.status IN ('pending', 'completing', 'completed'))
  ) AS b_void_left_halfway,
  (SELECT COUNT(DISTINCT s.id) FROM public.split_sheets s
     JOIN public.esign_envelopes e ON e.split_sheet_id = s.id
     WHERE e.status IN ('pending', 'completing')
       AND s.status NOT IN ('esign_pending', 'executed')
  ) AS c_live_envelope_over_editable_sheet,
  (SELECT COUNT(*) FROM public.esign_mint_claims
     WHERE provider_request_id IS NOT NULL
  ) AS c2_claims_in_reconcile,
  (SELECT COUNT(*) FROM public.split_sheets s
     JOIN public.split_sheet_parties p ON p.split_sheet_id = s.id
     WHERE s.status IN ('pending_approval', 'esign_pending')
       AND p.email IS NOT NULL AND p.approval_token IS NULL
  ) AS d_unresolvable_approval_links;
