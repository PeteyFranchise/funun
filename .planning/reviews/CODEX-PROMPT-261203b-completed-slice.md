# Codex prompt — 2026-12-03 (second pass) — the seams between four fixes, and a suspected terminal claim state

Archived per the standing rule: verbatim, including the claims of mine it may need to correct.
This is the second pass over the same slice. The first pass (`CODEX-PROMPT/RESPONSE-261203-fence-and-route-wiring.md`)
returned one Critical and two blockers; all three are now closed and merged. This pass is deliberately
NOT a re-review of those four fixes individually. It is aimed at what happens where they meet, because
the first pass's Critical came from exactly that: a refutation that was true when it was written and
false after a later merge nobody revisited.

Paste the block below.

---

````
Please review the seams between four fixes that landed on a music-rights product over two days, and
answer in ONE fenced code block so I can copy it back whole. You ruled on earlier parts of this work
(rulings referenced below), so some of it is your own prescription implemented. Judge the
implementation, not the prescription.

I am bringing you one finding I believe is real and found by reading the source while writing this
prompt, plus three seams I have NOT checked. Please check my finding first, then the seams.

## THE DOMAIN, briefly

A "split sheet" records what share of a song each collaborator owns. Parties APPROVE it or COUNTER it
(formally proposing a different percentage). Once agreed, the initiator MINTS an e-signature envelope:
a PDF is rendered and sent to DocuSeal, which BILLS ON SEND.

Migration 255 is a single SQL file (~2180 lines) holding six `SECURITY INVOKER` Postgres RPCs for these
paths, all `SET search_path = ''`, all revoked from `PUBLIC, anon, authenticated` and granted to
`service_role` only:

- `split_sheet_approve_or_counter`   (one party's decision)
- `split_sheet_send_for_approval`    (resets the whole approval cycle)
- `split_sheet_prepare_mint`         (locks the sheet, takes a digest, creates the mint claim)
- `split_sheet_begin_provider_mint`  (called immediately before the first charge-capable DocuSeal call)
- `split_sheet_finalize_mint`        (records the envelope after the provider call returns)
- `split_sheet_finalize_void`        (withdraws a signature request)

It also re-declares `release_esign_mint_claim` over migration 216's original, because 216 is
checksum-pinned and untouched.

STATE, so you can calibrate: migration 255 is COMMITTED but NOT APPLIED to any database. Four live
artist-facing API routes now call these RPCs behind a flag `SPLIT_SHEET_RPC_WRITES = false`, with a
byte-identical `handleLegacy` fallback on each. Nothing is live. Apply and activation are both NO-GO
pending the owner's ruling. So you are reviewing unapplied SQL, which means a fix is still free.

## WHAT LANDED, AND IN WHAT ORDER

Four merges to `main`, in this order. The order matters for the finding below.

1. `feadd265` Task 2: all four routes wired behind the flag, shipped dark. 11 files, +3622/-1.
2. `e976e94a` the Critical from your first pass: a mixed-protocol duplicate-billing path.
   Added a third claim state `legacy_provider_pending` so a migration-216 `claim_esign_mint()` claim
   (whose column shape is NULL/NULL/NULL and therefore looked abandoned and reclaimable) is treated as
   potentially provider-in-flight. 12 files, +1975/-46.
3. `a59e952d` a Medium from your first pass: `split_sheets.all_approved_at` was never cleared by any
   write path, so it could assert a consensus a later counter had undone. Now
   `all_approved_at = CASE WHEN <all parties approved> THEN coalesce(all_approved_at, v_now) ELSE NULL END`
   at every write site, plus a migration-time backfill that repairs existing stale rows.
   6 files, +819/-21.
4. `0302e896` a Low from your first pass about coverage: 29 escaped refusal mutants closed.
   The verification harness went from 210 to 717 passing assertions; 0 of 48 mutation sites now escape.
   7 files, +3938/-0.

Three fixes changed behaviour. The fourth only added measurement. Nobody has reviewed the three
interacting, and the `finalize_void` reducer change in (3) landed AFTER the fence work in (2).

## THE FINDING I BELIEVE IS REAL: `provider_in_flight` looks terminal

The claim table `esign_mint_claims` carries `claim_state IN ('prepared','provider_in_flight','legacy_provider_pending')`.
`provider_in_flight` means "a charge-capable DocuSeal call may already have been issued".

Two refusals read it. Both are correct in isolation:

- `split_sheet_approve_or_counter` refuses `p_action='counter'` with `mint_in_progress` while the claim
  is `provider_in_flight` or `legacy_provider_pending`, OR has a non-null `provider_request_id`, OR has
  a still-live `lease_expires_at`. The first arm fires REGARDLESS of the lease having expired, which is
  what you asked for: expiry alone must not make counters writable once a provider call may have
  started. Approvals always land (the arm is counter-only).
- `split_sheet_send_for_approval` refuses the WHOLE call on the same predicate, because a re-send resets
  every party's cycle.

Now I enumerated every path that can clear `provider_in_flight`, by reading the file rather than
inferring:

1. `split_sheet_prepare_mint` (line 1271): returns outcome `reconcile` and WRITES NOTHING.
2. `split_sheet_begin_provider_mint` (line 1534): its CAS is `AND claim_state = 'prepared'`, so refused.
3. `split_sheet_finalize_mint`: completes (deletes) the claim ONLY on success. Its defensive objection
   gate returns `objection_detected` and DELIBERATELY PRESERVES the claim and the provider identifiers,
   per your own earlier spec item 8, so a billed envelope stays reconcilable.
4. `release_esign_mint_claim` (line 2124): its DELETE predicate is
   `AND provider_request_id IS NULL AND claim_state IS DISTINCT FROM 'provider_in_flight'`, so it
   cannot touch it. Its own COMMENT says such a claim "must first be reconciled or voided".
5. `split_sheet_finalize_void`: contains ZERO references to `esign_mint_claims`. I grepped its whole
   body. The void route does not call `release_esign_mint_claim` either.

So the comment's "or voided" escape is not implemented. Concretely, the sequence I think strands a
sheet permanently:

  prepare_mint -> begin_provider_mint (claim becomes provider_in_flight) -> DocuSeal is BILLED
  -> a party counters (allowed: the counter fence has not yet been crossed for that party, or the
     counter won the race) -> finalize_mint returns objection_detected and preserves the claim

From that state:
- every further counter by any party is refused `mint_in_progress`, forever, because arm 1 ignores the lease
- `send_for_approval` is refused `mint_in_progress`, forever, for the same reason
- `prepare_mint` returns `reconcile` and writes nothing, so the sheet cannot be re-minted
- `release_esign_mint_claim` cannot delete the claim
- `finalize_void` resets the sheet and the envelope but leaves the claim exactly as it was

Approvals still land, so the parties can reach unanimous approval and STILL not mint. As far as I can
tell the only exit is a manual `DELETE` by a human with database access, and there is no runbook for it.

Questions on this one:
(a) Is my enumeration right, or did I miss a writer? Claims about absence are the ones I get wrong most.
(b) If right, is this a defect or an intended "stop and have a human reconcile a billed envelope" design?
    It plausibly IS the intended shape, since the thing being protected is a real charge. But if so the
    refusals are mislabelled: `mint_in_progress` tells the artist to wait for something that will never
    finish.
(c) What is the minimum correct fix in unapplied SQL? The candidates I see are: a terminal
    `reconciled`/`abandoned` claim state that a void or an explicit reconcile RPC can move it to; or
    making `finalize_void` release the claim it finds; or an explicit `split_sheet_reconcile_mint_claim`
    RPC. I do not want to pick this myself, because every one of them changes who can decide that a
    billed envelope is dead.

## THREE SEAMS I HAVE NOT CHECKED

SEAM 1 — `legacy_provider_pending` has no drain, and no route writes it.
Fix (2) added that state so a 216-era claim is not reclaimed as abandoned. The only writer is the
re-declared `claim_esign_mint()` in 255, which tags `claim_state='legacy_provider_pending'` for
`instrument_kind='split_sheet'`. The legacy route never calls `finalize_mint` at all. So after apply,
every claim the still-active legacy route creates lands in a state that: fences counters and re-sends
exactly like `provider_in_flight`, is excluded from `release_esign_mint_claim` only via the
`provider_request_id IS NULL` arm (NOT via the `claim_state` arm, which names only `provider_in_flight`
— so a legacy claim with a NULL `provider_request_id` CAN still be released; I think that is deliberate
but I have not confirmed it is sufficient), and returns `reconcile` from `prepare_mint`. Does the same
terminal-state problem apply to the legacy path, in the window between apply and activation when the
legacy route is the only writer? That window is the one the owner will actually be standing in.

SEAM 2 — the `finalize_void` reducer change versus the fence.
Fix (3) changed `finalize_void` so a fully-approved sheet with no counters returns to `approved` with
`all_approved_at` preserved via `coalesce`, instead of being demoted to `pending_approval`. The owner's
reasoning: a void withdraws the SIGNATURE REQUEST, not the approvals already given. That is a real
behaviour change and it landed after the fence work. The reducer is:

```sql
  UPDATE public.split_sheets
     SET status = v_new_status,
         all_approved_at = CASE WHEN v_all_approved THEN coalesce(all_approved_at, v_now) ELSE NULL END
   WHERE id = v_sheet.id
     AND status = v_sheet.status;
```

with precedence `countered (any party countered) > approved (all approved) > pending_approval`, derived
fresh under the party-row lock. Combined with the finding above: after a void, the sheet can read
`approved` with a live consensus timestamp while a `provider_in_flight` claim still sits behind it. To a
reader, and to any future code that trusts `status='approved' AND all_approved_at IS NOT NULL`, that
sheet looks ready to mint. It is not. Is that an acceptable split between the sheet's status and the
claim's, or does the void need to clear one of them?

SEAM 3 — the migration-time backfill.
Fix (3) added an unconditional `UPDATE public.split_sheets SET all_approved_at = NULL` at the end of the
migration, for rows where no party row exists OR any party row is not `approved`. It runs as the
migration owner, not through PostgREST, so migration 237's trigger (which blocks a non-`service_role`
UPDATE of that column once set) exempts it via an early `RETURN NEW` on a NULL `auth.role()` — that was
verified by reading 237 directly, not assumed. Two things I want checked rather than trusted: whether
clearing the column for a sheet with ZERO party rows is right (the author's argument is that nobody has
approved anything on a sheet with no parties, so the column must not assert that they have), and whether
an unbounded single-statement UPDATE over that table is safe at apply time on production without a
`lock_timeout`, given the rest of the file sets `SET LOCAL lock_timeout` inside the functions but this
statement is bare.

## HOW MUCH TO TRUST THE MEASUREMENTS, INCLUDING MINE

The harness is 18 files against a real PostgreSQL 17 instance (not a mock, not a linter), reporting 717
passing assertions, with every refusal mutation-verified: the guard is disarmed, the named probe must
fail, the guard is restored, the probe must pass. 0 of 48 mutation sites escape. Every must-fail probe
has a must-succeed partner, because a file asserting only refusals passes just as well over an RPC that
always throws.

I want to be explicit that this says less than it sounds like. Mutation completeness proves the refusals
FIRE. It says nothing about whether a legal state has a path out, which is why 48/48 did not catch the
finding above. Every refusal in that sequence is individually correct and individually tested. It is the
conjunction that has no exit, and no refusal-oriented harness was ever going to notice.

And my own error rate over this stretch, since it bears on how much of the above you should take on faith:
- four no-op `.replace()` mutations, where my indentation assumption was wrong and the edit silently
  matched nothing. Each was caught ONLY by an `assert count == 1` on the mutation, not by the test result.
  Once I reported `MUTATED_EXIT=0` as a pass from a run against an unmutated file.
- three exit codes misread through a pipe, where `$?` after `| sed` is sed's status, not the harness's.
  Including reporting one probe suite "exited 0" when it exits 1.
- one apply failure swallowed by `|| true`, leaving the unmutated function installed while the test
  "passed". Caught only because a timeout was suspiciously exactly the unmutated duration.
- I raised a false alarm that an agent had "left a mutation in place" when the acceptance sweep was
  simply mid-iteration.
- I wrote a README instruction telling future runs to symlink `node_modules`, which let `npm ci` gut a
  shared Postgres install, and then my repair of it pruned a package. Both are now fixed, both were mine.
- the Critical your last pass found came from my accepting a refutation that had expired: two findings
  were dismissed as "not reachable through the intended route sequence", which was true before the route
  wiring merged and false after, and I never revisited them.

So: treat the harness numbers as real measurements of what they measure, and treat my enumerations of
ABSENCE ("nothing clears this state", "zero references") as the claims most likely to be wrong.

## WHAT I WANT BACK

1. A verdict on my finding: right, wrong, or right-but-intended. If right, the minimum fix in unapplied SQL.
2. A verdict on each of the three seams.
3. Anything in the three-fix interaction I did not think to ask about. That is the real reason for this pass.
4. Whether apply should still be gated, and if so on what specifically.

Severity-tag each finding, and please say plainly when you are reasoning rather than reading, so I know
which of your claims to go measure.
````
