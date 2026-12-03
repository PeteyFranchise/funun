# Codex prompt — 2026-12-03 — review the counter fence, the route wiring, and the coverage gap

Archived per the standing rule: verbatim, including the claims of mine it may need to correct.
Paste the block below.

---

````
Please review a two day stretch of work on a music-rights product and answer in ONE fenced code
block so I can copy it back whole. You previously ruled on part of this (ruling D, below), so some
of it is your own prescription being implemented. Judge the implementation, not the prescription.

## THE DOMAIN, briefly

A "split sheet" records what share of a song each collaborator owns. Parties APPROVE it or COUNTER
it (formally proposing a different percentage). Once agreed, the initiator MINTS an e-signature
envelope: a PDF is rendered and sent to DocuSeal, which BILLS on send.

Migration 255 holds six SECURITY INVOKER Postgres RPCs for these paths, all granted to
`service_role` only. It is COMMITTED but NOT APPLIED to any database. Four live artist-facing API
routes now call it behind a flag that is OFF, so nothing is live yet.

## WHAT YOU RULED, AND WHAT GOT BUILT

You ruled (D): counter-only refusal, the claim's real persisted lease rather than a hardcoded
window, plus a durable provider-operation fence, because a lease-only check leaves a race where the
lease expires during the render and the original request then bills over a landed counter.

Implemented:

    split_sheet_prepare_mint         locks sheet+parties, persists agreement_digest,
                                     lease_expires_at, fence_token, claim_state='prepared'
    split_sheet_begin_provider_mint  NEW. Transitions 'prepared' -> 'provider_in_flight'
                                     immediately before the first charge-capable call.
    [ DocuSeal POST /templates/pdf, POST /submissions ]   <-- BILLING COMMITS
    split_sheet_finalize_mint        recomputes the digest, refuses snapshot_stale /
                                     signer_mismatch / objection_detected

The counter refusal in `split_sheet_approve_or_counter` has three arms, all gated on
`p_action = 'counter'` so approvals ALWAYS land (an explicit owner decision):

    Arm 1: a claim row exists with claim_state = 'provider_in_flight'   (fires regardless of lease)
    Arm 2: a claim row exists with provider_request_id IS NOT NULL
    Arm 3: a claim row exists with lease_expires_at IS NOT NULL AND lease_expires_at > now()

A NULL `lease_expires_at` deliberately does NOT count as live, with no coalesce fallback, because a
fallback would reintroduce the defect you rejected.

The sheet-status reducer became three-branch: `countered` (any party countered) > `approved` (all
approved) > `pending_approval`. Previously it had no countered branch, so one party's approval
ERASED a sibling's objection at sheet level.

`finalize_mint` gained `objection_detected`, refusing when `sheet.status = 'countered'` OR any
locked party row has `approval_status = 'countered'`, without inserting the envelope or setting
`esign_pending`, and preserving the claim and provider identifiers for reconciliation.

## MEASURED RESULTS, not claims

Before the fix, against a real PostgreSQL 17 instance: a party countered 40%, `finalize_mint`
returned `ok`, an envelope was BILLED against a document assigning them 100%, and the sheet's
`countered` status was overwritten with `esign_pending`.

After, verified independently by seven behavioural checks written from scratch:
- a counter during a prepared mint is refused (`mint_in_progress`)
- an approve during a live mint still returns 200 (the owner decision)
- a counter stays refused during `provider_in_flight` with the lease FORCED EXPIRED
- `finalize_mint` returns `objection_detected`, no envelope written, no `esign_pending` freeze
- the reducer keeps the sheet `countered` when a sibling approves

## THE ROUTE WIRING (Task 2), all four routes, flag OFF by default

The mint route makes FOUR RPC calls in this order:

    prepare_mint -> re-read sheet+parties -> renderSplitSheet (local, free)
      -> begin_provider_mint -> createRequest (BILLS) -> record_esign_mint_provider
      -> finalize_mint

The fence sits AFTER the local render and immediately before the first billed call, on the
reasoning that the render costs nothing so a failure before the fence needs no cleanup, and the
fence should block collaborators' counters for as little time as possible.

All 46 RPC outcomes are mapped with a fail-closed 500 default. The legacy path is preserved
byte-for-byte: across the four routes the diff is 1298 lines added, 1 removed (a `POST` signature).

## A COVERAGE MEASUREMENT THAT IS WORSE THAN WE THOUGHT

An adversarial review said five guards could be disarmed with the test harness still exiting 0. I
re-measured systematically: for each of the 48 `RETURN QUERY SELECT '<outcome>'` refusal sites in
migration 255, I replaced the refusal with `NULL;` so the guard evaluates but falls through, applied
the migration, and ran the harness.

**32 of 48 escaped. 16 caught.** By function: `prepare_mint` 10, `begin_provider_mint` 6,
`finalize_void` 5, `approve_or_counter` 5, `send_for_approval` 4, `finalize_mint` 2.

`begin_provider_mint` is the newest and most security-relevant function, the entire subject of your
ruling, and 6 of its 8 refusals are uncovered. The 16 caught are almost exactly the ones with
purpose-built probes from the C-1 and fence work.

This is coverage, not correctness: every guard is present and correct in the SQL.

## MY OWN ERRORS IN THIS STRETCH, since they bear on how much to trust the above

1. I told the owner that removing the old mint-in-progress refusal was safe because
   `finalize_mint` would make the mint yield via `snapshot_stale`. False: the digest covers
   `split_percentage` while a counter writes `counter_proposal`. The owner chose on that basis. You
   corrected it, and also found the reducer defect neither of us had named.
2. I merged migration 255 the previous day calling it verified, with the digest omitting three
   `split_sheets` columns the signed PDF prints (`artist_name`, `album_project_title`,
   `record_label`). Fixed, but I had already called it verified.
3. I briefed an executor that `send_for_approval`'s `frozen` shares one outcome value with the
   mint-in-progress cause. Wrong; they are distinct outcomes. My fact was true before your ruling
   split them, and I reused it after.
4. I gave an executor wrong line numbers read from a transiently edited file.
5. My first mutation test of the fence was invalid: I swallowed an `apply.mjs` failure with
   `|| true`, so the unmutated function stayed installed and the test "passed".
6. I wrote a README instruction to symlink `node_modules/pg` into a worktree. `npm ci` follows such
   a symlink and wipes the target, which silently destroyed the shared test instance for every
   worktree on the machine.

Every one of 1, 3, 4 and 5 was caught by something other than my own reading: you, an executor
reading the SQL, or an assertion firing.

## WHAT I WANT FROM YOU

1. **Is the fence placement right?** It sits after the local render, before `createRequest`. Is
   there an argument for fencing BEFORE the render instead, and does the current placement leave
   any window you would not accept?

2. **Arm 2 keys on `provider_request_id IS NOT NULL`**, a migration-216 column written by 216's own
   `record_esign_mint_provider`. A verifier argued this means the pre-fence blind window is only
   `claim_esign_mint` -> `record_esign_mint_provider` rather than "every row the old path writes".
   Is that reasoning sound, and does it hold once Task 2's flag flips and both paths can coexist?

3. **The three-arm refusal with NULL-not-live semantics.** Is there a claim-row shape, reachable
   once the flag flips, where all three arms evaluate false while a charge-capable call is in
   flight? I am specifically worried about rows written by 216's `claim_esign_mint` during the
   transition.

4. **32 of 48 refusal paths uncovered.** How would you prioritise? Is "write a probe for every
   escaped mutant" the right goal, or are some of these paths genuinely not worth covering, and
   which would you insist on before this migration is applied to production?

5. **Is the reducer precedence `countered > approved > pending_approval` complete?** Consider a
   counter landing on a sheet already `approved` with `all_approved_at` set. A known pre-existing
   defect is that `all_approved_at` is never cleared by ANY reset path, so a sheet can read
   `status = 'countered'` while that column still asserts consensus. Is that a correctness problem
   or a cosmetic one, and does it interact with the fence?

6. **The flag.** One switch, default off, with the legacy path preserved byte-for-byte and both
   branches tested. Is shipping dark the right call here, and is there a failure mode in having
   four routes read one flag that I should be guarding against?

7. **Anything the adversarial review and I both missed.** It produced 28 findings of which 9 were
   refuted outright and every critical was downgraded, so it had a high false-positive rate. Given
   my error list above, what would you look at that nobody has?
````
