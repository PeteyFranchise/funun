# H-2 re-measured — 2026-12-03 — 32 escaped mutants, not five

The adversarial review (`REVIEW-261201-fence-adversarial.md`, finding H-2) said **five** reachable
guards could be disarmed with the harness still exiting 0. That was a sample, not a census.

**A systematic sweep of all 48 refusal sites in migration 255 finds 32 escaped.**

## Method, so it can be re-run

For each `RETURN QUERY SELECT '<outcome>'::TEXT` site that is not `ok`, the refusal was replaced
with `NULL; -- MUTANT` (and its following bare `RETURN;` blanked). That leaves the guard's condition
evaluating but makes it fall through instead of refusing, which is precisely "the guard is
disarmed". The migration was then applied and `scripts/pre-c2a-rpc-verify/run-all.mjs` run; exit 0
means the mutant escaped. The file was restored from a pristine copy after every iteration and
verified byte-identical at the end.

Baseline before the sweep: exit 0, 147 assertions. Caught: 16. Escaped: 32.

## Escaped, by function

| function | escaped |
|---|---|
| `split_sheet_prepare_mint` | 10 |
| `split_sheet_begin_provider_mint` | 6 |
| `split_sheet_finalize_void` | 5 |
| `split_sheet_approve_or_counter` | 5 |
| `split_sheet_send_for_approval` | 4 |
| `split_sheet_finalize_mint` | 2 |

## What this does and does not mean

It does **not** mean 32 defects. Every one of these guards is present and correct in the SQL; the
sweep measures **test coverage of the refusal paths**, not correctness. A disarmed guard that no
probe notices is a guard that could regress silently in a later edit.

It does mean the harness's 147 assertions concentrate on the happy paths and the handful of
refusals the C-1 and fence work specifically targeted. The sixteen caught are mostly the ones with
purpose-built probes: `objection_detected` (2), `snapshot_stale`, `signer_mismatch`, `fence_lost`,
`lease_expired`, `claim_mismatch`, `frozen`, `forbidden`.

Note the asymmetry: `begin_provider_mint`, the newest and most security-relevant function, has 6 of
its 8 refusals uncovered despite being the subject of ruling (D).

## Full sweep output

[23/48] ESCAPED split_sheet_prepare_mint:899 snapshot_mismatch
[24/48] ESCAPED split_sheet_prepare_mint:957 existing
[25/48] ESCAPED split_sheet_prepare_mint:993 reconcile
[26/48] ESCAPED split_sheet_prepare_mint:1008 reconcile
[27/48] ESCAPED split_sheet_prepare_mint:1017 busy
[28/48] ESCAPED split_sheet_begin_provider_mint:1133 not_found
[29/48] ESCAPED split_sheet_begin_provider_mint:1141 forbidden
[30/48] ESCAPED split_sheet_begin_provider_mint:1158 claim_mismatch
[31/48] ESCAPED split_sheet_begin_provider_mint:1163 fence_lost
[32/48] caught  split_sheet_begin_provider_mint:1180 lease_expired
[33/48] caught  split_sheet_begin_provider_mint:1195 objection_detected
[34/48] ESCAPED split_sheet_begin_provider_mint:1234 snapshot_stale
[35/48] ESCAPED split_sheet_begin_provider_mint:1246 signer_mismatch
[36/48] ESCAPED split_sheet_finalize_mint:1370 not_found
[37/48] caught  split_sheet_finalize_mint:1404 claim_mismatch
[38/48] caught  split_sheet_finalize_mint:1447 objection_detected
[39/48] caught  split_sheet_finalize_mint:1489 snapshot_stale
[40/48] caught  split_sheet_finalize_mint:1504 signer_mismatch
[41/48] ESCAPED split_sheet_finalize_mint:1512 frozen
[42/48] ESCAPED split_sheet_finalize_void:1650 not_found
[43/48] caught  split_sheet_finalize_void:1664 forbidden
[44/48] ESCAPED split_sheet_finalize_void:1672 frozen
[45/48] ESCAPED split_sheet_finalize_void:1696 not_found
[46/48] caught  split_sheet_finalize_void:1718 frozen
[47/48] ESCAPED split_sheet_finalize_void:1723 stale
[48/48] ESCAPED split_sheet_finalize_void:1735 stale

### Escaped list

- ESCAPED  split_sheet_approve_or_counter  not_found  (line 337)
- ESCAPED  split_sheet_approve_or_counter  not_found  (line 349)
- ESCAPED  split_sheet_approve_or_counter  not_found  (line 365)
- ESCAPED  split_sheet_approve_or_counter  expired  (line 370)
- ESCAPED  split_sheet_approve_or_counter  mint_in_progress  (line 416)
- ESCAPED  split_sheet_send_for_approval  not_found  (line 611)
- ESCAPED  split_sheet_send_for_approval  forbidden  (line 616)
- ESCAPED  split_sheet_send_for_approval  mint_in_progress  (line 647)
- ESCAPED  split_sheet_send_for_approval  invalid_total  (line 682)
- ESCAPED  split_sheet_prepare_mint  not_found  (line 825)
- ESCAPED  split_sheet_prepare_mint  forbidden  (line 830)
- ESCAPED  split_sheet_prepare_mint  frozen  (line 839)
- ESCAPED  split_sheet_prepare_mint  not_eligible  (line 872)
- ESCAPED  split_sheet_prepare_mint  missing_email  (line 882)
- ESCAPED  split_sheet_prepare_mint  snapshot_mismatch  (line 899)
- ESCAPED  split_sheet_prepare_mint  existing  (line 957)
- ESCAPED  split_sheet_prepare_mint  reconcile  (line 993)
- ESCAPED  split_sheet_prepare_mint  reconcile  (line 1008)
- ESCAPED  split_sheet_prepare_mint  busy  (line 1017)
- ESCAPED  split_sheet_begin_provider_mint  not_found  (line 1133)
- ESCAPED  split_sheet_begin_provider_mint  forbidden  (line 1141)
- ESCAPED  split_sheet_begin_provider_mint  claim_mismatch  (line 1158)
- ESCAPED  split_sheet_begin_provider_mint  fence_lost  (line 1163)
- ESCAPED  split_sheet_begin_provider_mint  snapshot_stale  (line 1234)
- ESCAPED  split_sheet_begin_provider_mint  signer_mismatch  (line 1246)
- ESCAPED  split_sheet_finalize_mint  not_found  (line 1370)
- ESCAPED  split_sheet_finalize_mint  frozen  (line 1512)
- ESCAPED  split_sheet_finalize_void  not_found  (line 1650)
- ESCAPED  split_sheet_finalize_void  frozen  (line 1672)
- ESCAPED  split_sheet_finalize_void  not_found  (line 1696)
- ESCAPED  split_sheet_finalize_void  stale  (line 1723)
- ESCAPED  split_sheet_finalize_void  stale  (line 1735)
