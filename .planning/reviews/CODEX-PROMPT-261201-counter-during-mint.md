# Codex prompt — 2026-12-01 — may a counter land while a mint is in flight?

Archived per the standing rule: prompt verbatim, including the claim of mine that turned out to be
wrong. Paste the block below to Codex.

---

````
I need a ruling on a money-path ordering question in a music-rights product. Please answer in ONE
fenced code block so I can copy it back whole.

## THE SYSTEM

A "split sheet" is the agreement recording what percentage of a song each collaborator owns.
Parties approve it, or COUNTER it (formally proposing a different percentage). Once everyone
agrees, the initiator "mints" an e-signature envelope: a PDF is rendered and sent to DocuSeal for
signature.

Migration 255 (committed, NOT yet applied to any database) made these paths transactional via five
Postgres RPCs. The mint is deliberately TWO calls because of a prior review finding, C-1:

    split_sheet_prepare_mint   -- locks sheet + all party rows, persists an "agreement_digest",
                               -- claims the mint
          |
          v
    render the PDF             -- Node, outside any transaction
          |
          v
    DocuSeal POST /templates/pdf then POST /submissions   <-- *** BILLING IS COMMITTED HERE ***
          |                                                   No ROLLBACK reaches it.
          v
    split_sheet_finalize_mint  -- recomputes the digest under the same locks; refuses
                               -- 'snapshot_stale' if the sheet changed since prepare

C-1 existed because the ORIGINAL design rendered and sent the PDF before taking any lock, so a
sheet edited mid-mint could receive a billed envelope describing splits nobody agreed to.

## THE DIGEST — what it does and does not cover

    v_sheet.song_name || '|' ||
    coalesce(v_sheet.artist_name, '')         || '|' ||
    coalesce(v_sheet.album_project_title, '') || '|' ||
    coalesce(v_sheet.record_label, '')        || '|' ||
    string_agg(
      p.id || ':' || p.name || ':' || coalesce(p.email,'') || ':' ||
      coalesce(p.role,'') || ':' || p.split_percentage,
      ',' ORDER BY p.id
    )

It does NOT cover: split_sheet_parties.approval_status, split_sheet_parties.approved_at,
split_sheet_parties.counter_proposal, or split_sheets.status.

## WHAT split_sheet_finalize_mint CHECKS BEFORE WRITING THE ENVELOPE

In order: required args; sheet exists ('not_found'); an existing envelope for this provider request
id (idempotent 'ok'); the claim matches ('claim_mismatch'); the digest matches
('snapshot_stale'); the signer set matches ('signer_mismatch'); and then exactly one lifecycle
check:

    IF v_sheet.status = 'executed' THEN
      RETURN QUERY SELECT 'frozen', ...

That is the ONLY status it refuses. It does not refuse 'countered'.

## THE CODE I REMOVED

split_sheet_approve_or_counter handles both the approve and the counter action. It used to contain
this, which I removed today on the owner's instruction:

    -- C-1's "freeze edits" requirement, best-effort half: while a mint is in
    -- progress for this sheet (a live, unexpired esign_mint_claims row --
    -- prepared but not yet committed or expired), refuse an approve/counter
    -- rather than let it land underneath a document already being rendered
    -- and sent to the provider. This is NOT the mechanism that makes the
    -- mint safe -- the digest check inside split_sheet_finalize_mint is, and
    -- remains correct even if this check is somehow bypassed or the claim
    -- has already expired.
    IF EXISTS (
      SELECT 1 FROM public.esign_mint_claims
       WHERE instrument_kind = 'split_sheet'
         AND subject_id = v_sheet.id
         AND claimed_at >= v_now - INTERVAL '1800 seconds'
    ) THEN
      RETURN QUERY SELECT 'frozen', ...
      RETURN;
    END IF;

## WHY IT WAS REMOVED, AND MY CLAIM THAT WAS WRONG

Two reasons were given, the first sound and the second mine and WRONG.

Sound: the window was asymmetric against the wrong party. prepare_mint's lease is
`p_lease_seconds DEFAULT 900` (bounded 60..1800), but the refusal above used a HARDCODED 1800. So
an ABANDONED mint (process died between prepare and finalize) stopped blocking a retrying minter at
900s while it kept refusing an approving collaborator for a further 900s. A collaborator who gets a
200 today would get a 409 for up to half an hour because somebody else's mint crashed.

**MY WRONG CLAIM, quoted verbatim from what I wrote into the migration and told the owner:**

> "OWNER DECISION 2026-12-01: a mint in progress does NOT refuse an approve or a counter. The
> collaborator's decision always lands, and the MINT is what yields -- split_sheet_finalize_mint
> recomputes the digest under its own locks and refuses that mint with 'snapshot_stale', so the
> minter re-mints against the sheet as it now stands."

The owner chose to remove the refusal on the strength of that. It is false: finalize_mint does NOT
refuse, because a counter changes `counter_proposal` and `approval_status`, and the digest covers
neither.

## THE MEASUREMENT

I ran both actions against a real PostgreSQL 17 instance with the refusal removed:

    [approve] prepare_mint -> ok
    [approve] approve_or_counter DURING a live mint -> ok (sheet now: approved)
    [approve] finalize_mint -> ok  *** ENVELOPE BILLED ***
    [approve] FINAL sheet status=esign_pending  party=approved  counter_proposal=null

    [counter] prepare_mint -> ok
    [counter] approve_or_counter DURING a live mint -> ok (sheet now: countered)
    [counter] finalize_mint -> ok  *** ENVELOPE BILLED ***
    [counter] FINAL sheet status=esign_pending  party=countered  counter_proposal=40.000

So after the removal: a party formally proposes 40%, and the signature request goes out anyway
against a document assigning them 100%. The sheet's 'countered' status is overwritten with
'esign_pending'. The objection survives only in `counter_proposal`.

## CONSTRAINTS THAT BOUND THE ANSWER

1. Billing happens BEFORE finalize_mint. Refusing at finalize cannot prevent the charge; it only
   orphans it. So any protection must act at or before prepare, or must prevent the write landing
   in the prepare-to-finalize window.
2. Migration 255 is committed but NOT APPLIED and is not checksum-pinned, so changing it now is
   cheap. After it applies, a change costs a new migration.
3. The routes do not call these RPCs yet (that is the next task), so there is no deployed behaviour
   to preserve.
4. This codebase already treats the two actions differently elsewhere: the retry exemption in the
   same function says "'countered' is never exempt -- a countered party's sheet stays [countered]".
5. No feature flag exists inside the database layer; the flag being built is route-side.

## THE QUESTION

Which is correct, and why?

(A) Refuse only counters while a mint is live. Approvals always land. Rationale: an approve is
    additive and measures clean; a counter is a change of position, and letting it land means a
    signature request goes out over an active objection.

(B) (A), plus narrow the refusal window from the hardcoded 1800s to the claim's actual
    `p_lease_seconds`, so a countering party is never blocked longer than the minter who abandoned
    the mint.

(C) Keep the full removal. Accept that a counter during a mint is steamrolled: envelope bills, sheet
    freezes to esign_pending, objection lives only in counter_proposal.

(D) Something none of us has proposed. For example: add `counter_proposal`/`approval_status` to the
    digest; have prepare_mint take a stronger lock or a shorter lease; refuse at prepare and make
    the route re-check immediately before the provider call; or treat the counter as valid and
    auto-void the envelope afterwards.

Please also answer these specifically:

1. Is my reading correct that refusing at finalize_mint is useless here because billing precedes it?
2. Does option (A) leave any window where a counter can still land between the last check and the
   provider call? If so, is that window acceptable, and what closes it?
3. Is there an argument that the 'countered' status being overwritten is the real defect rather
   than the mint proceeding, i.e. that the mint is legitimate and only the status write is wrong?
4. Should split_sheet_finalize_mint refuse a 'countered' sheet as well, even though by then the
   money is spent, so the orphan is at least detectable rather than silently committed?
5. Am I wrong that the digest cannot cover this? Is adding counter_proposal to the digest a sound
   fix or a category error, given the digest's stated purpose is "what the signed document says"?
````
