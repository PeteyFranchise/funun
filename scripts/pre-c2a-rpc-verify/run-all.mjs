// Orchestrator: recreate the scratch database, apply the baseline + the
// real migration files (066, 079, 216, 237, then 255 under test), then run
// every probe in order, stopping at the first failure. Mirrors
// scripts/d21-migration-254-verify/run-all.mjs and
// scripts/crate-scratch-verify/run-all.mjs.
import { execSync } from 'node:child_process'
import { Client } from 'pg'
import { readFileSync } from 'node:fs'

const PGHOST = process.env.PGHOST ?? '/private/tmp/pgtest'
const PGPORT = Number(process.env.PGPORT ?? 54329)
// The scratch database name is a LITERAL and must stay one. It is
// interpolated into DROP DATABASE / CREATE DATABASE below, and PostgreSQL has
// no parameter form for an identifier, so an environment-sourced name is a
// genuine SQL-injection flow rather than a theoretical one (CodeQL
// js/sql-injection, and main's ruleset blocks a merge at high_or_higher).
// Do not make this configurable. PGHOST and PGPORT stay overridable because
// they only ever reach a connection config, never a query string.
const PGDATABASE = 'preC2aTest'

const admin = new Client({ host: PGHOST, port: PGPORT, user: 'postgres', database: 'postgres' })
await admin.connect()
await admin.query(`DROP DATABASE IF EXISTS "${PGDATABASE}"`)
await admin.query(`CREATE DATABASE "${PGDATABASE}"`)
await admin.end()

const db = new Client({ host: PGHOST, port: PGPORT, user: 'postgres', database: PGDATABASE })
await db.connect()
await db.query(readFileSync(new URL('./baseline.sql', import.meta.url), 'utf8'))
await db.end()

const steps = [
  'apply.mjs',
  // A cheap text check, registered first so it fails before a database is
  // built -- added 2026-12-01 per
  // CODEX-RESPONSE-261201-counter-during-mint.md, ruling (D).
  'check-digest-identity.mjs',
  'probe-happy-paths.mjs',
  'probe-lifecycle-gate.mjs',
  'probe-cas.mjs',
  'probe-rollback.mjs',
  'probe-c1-findings.mjs',
  // Declarative + behavioural EXECUTE-privilege check (H-1,
  // REVIEW-261201-fence-adversarial.md). Runs as both service_role and
  // authenticated/anon via SET ROLE, so this is the only step that
  // exercises the migration's GRANT/REVOKE as the grant, rather than
  // every other probe above calling these RPCs as the postgres
  // superuser. Placed after probe-c1-findings.mjs and before the
  // concurrency suite so a privilege regression fails fast, before the
  // slower session-pair tests below run.
  'probe-privileges.mjs',
  // The eight required concurrency tests at the mint/counter billing
  // boundary. Added 2026-12-01, same ruling as above.
  'probe-mint-counter-fence.mjs',
  // The nine required mixed-protocol/cutover tests. Added 2026-12-03 per
  // CODEX-RESPONSE-261203-fence-and-route-wiring.md's Critical finding and
  // the owner's ruling.
  'probe-legacy-cutover-fence.mjs',
  // The five ESCAPED refusal sites in split_sheet_begin_provider_mint --
  // the charge-prevention boundary between a counter and an irreversible
  // DocuSeal bill. Added 2026-12-03 after a mutation sweep over all 48
  // refusal sites in migration 255 found that disarming not_found,
  // forbidden, fence_lost, snapshot_stale or signer_mismatch left the whole
  // harness exiting 0. Every assertion here checks the protected state (no
  // transition to provider_in_flight, the claim row byte-identical, no
  // envelope) and not merely the outcome string.
  'probe-guards-begin_provider_mint.mjs',
  // The ESCAPED refusal sites in split_sheet_approve_or_counter -- the
  // three not_found causes, expired, and the SECOND arm of the counter
  // fence (provider_request_id IS NOT NULL), which no probe reached
  // because every sibling setup tripped arm 1 or arm 3 first. Added
  // 2026-12-03 by the same mutation sweep as the step above. The two
  // concurrency-only not_found causes are reached with real session pairs
  // racing under the sheet lock, and every assertion checks the protected
  // state (no counter on the party row, no counter_proposal, no
  // approved_at, the sheet never flipped to countered, the claim row and
  // its provider identifiers byte-identical, no duplicate claim, no
  // envelope) rather than the outcome string alone. It also carries one
  // explicitly-labelled STRUCTURAL check, with its own negative control,
  // for the two not_found sites that are behaviourally masked by the guard
  // that follows them -- the reasoning is written out above that block.
  'probe-guards-approve_or_counter.mjs',
  // The NINE ESCAPED refusal sites in split_sheet_prepare_mint -- the gate
  // that decides whether a mint may BEGIN at all: not_found, forbidden,
  // frozen, not_eligible, missing_email, snapshot_mismatch, existing, the
  // FIRST reconcile arm (provider_request_id IS NOT NULL -- the second arm
  // was already covered by probe-legacy-cutover-fence.mjs) and busy.
  // Added 2026-12-03 by the same mutation sweep as the two steps above;
  // all nine were re-measured as escaping on this commit before this file
  // existed. Every refusal here happens BEFORE any spend, so each block
  // asserts five pieces of protected state rather than the outcome string
  // -- no mint claim created or modified (full to_jsonb compare, provider
  // identifiers included), the claim table count unchanged, the sheet row
  // byte-identical (no freeze, no all_approved_at movement), every party
  // row byte-identical (no counter mutation), and the sheet's envelope
  // rows unchanged. busy and the reconcile arm use a deliberately
  // backdated lease and a 2099 lease rather than a wall-clock comparison,
  // so a re-stamp cannot hide inside one now() tick.
  'probe-guards-prepare_mint.mjs',
  // The FIVE ESCAPED refusal sites in split_sheet_finalize_void -- the
  // withdrawal path, which is how an artist takes back a signature request
  // DocuSeal has already billed for, so a refusal that stops working costs
  // both money and the artist's way out. Added 2026-12-03 by the same
  // mutation sweep as the three steps above; all five were re-measured as
  // escaping on this commit before this file existed: not_found on a
  // missing sheet, frozen on an executed sheet, not_found on a missing
  // envelope AND on one belonging to another sheet, and BOTH stale sites.
  // Every block asserts the protected state and not the outcome string --
  // the envelope untouched (status, voided_at, and the `billed` money
  // column the admin spend page counts), the sheet neither demoted nor
  // reset, all_approved_at neither cleared nor re-stamped (checked against
  // a value backdated to 2020, so a now() collision cannot hide a
  // re-stamp), every party row byte-identical, and no envelope or signer
  // row minted -- and each is paired with a must-succeed call on the same
  // rows. The two stale sites mask each other behaviourally (disarm the
  // pre-check and the UPDATE's own WHERE cannot match, so the affected-row
  // check refuses with a byte-identical row), so they are separated by
  // temporary instrumentation: a statement-level trigger counting UPDATE
  // statements for the pre-check, and a row-level BEFORE trigger returning
  // NULL for the affected-row check. Both are created and dropped inside
  // their own block under try/finally, and the probe asserts afterwards
  // that nothing is left installed on esign_envelopes.
  'probe-guards-finalize_void.mjs',
  // The THREE ESCAPED refusal sites in split_sheet_send_for_approval --
  // the function that RESETS THE WHOLE APPROVAL CYCLE, so a refusal that
  // leaks into its MUTATE block regenerates every party's approval_token
  // (a bearer credential for approving or countering), re-stamps
  // token_expires_at, clears approved_at and all_approved_at, and flips
  // the sheet to pending_approval. Added 2026-12-03 by the same mutation
  // sweep as the four steps above; all three were re-measured as escaping
  // on this commit before this file existed (exit 0, 588 OK, 0 FAIL with
  // each disarmed in turn): not_found on a phantom sheet id, forbidden on
  // a non-initiator, and invalid_total -- the site the original route
  // survey missed entirely, because no probe in this harness had ever
  // called the function with a split total other than 100. Every block
  // asserts the protected state and not the outcome string: one refusal
  // row rather than one per party, the sheet row byte-identical, every
  // party row byte-identical, "no party token was written" asserted
  // directly against a token set that starts NULL, all four table counts,
  // no envelope, and the mint claim with its provider identifiers.
  // Pre-existing stamps are backdated to 2020/2021 against a 2099 expiry
  // handed to every call, so a re-stamp moves a value by eight decades
  // rather than hiding inside one now() tick. forbidden's must-succeed
  // partner re-runs the same call as the real owner and asserts the cycle
  // DID reset, which is what keeps the byte-identity assertions from
  // being vacuously green over columns nothing ever writes.
  'probe-guards-send_for_approval.mjs',
  // The TWO ESCAPED refusal sites in split_sheet_finalize_mint -- the
  // function that writes the envelope AFTER the money is already spent, so
  // a refusal here cannot undo a charge and its whole remaining job is to
  // leave that charge RECONCILABLE. Added 2026-12-03 by the same mutation
  // sweep as the five steps above; both were re-measured as escaping on
  // this commit before this file existed (exit 0, 662 OK, 0 FAIL with each
  // disarmed in turn): not_found on a phantom sheet id, and frozen, the
  // executed-sheet refusal. frozen is the one that matters -- it sits past
  // the claim check, the objection gate, the digest re-check and the
  // signer-set check, so reaching it takes a fully live mint (prepare ->
  // begin_provider_mint -> record_esign_mint_provider) with the sheet then
  // set to executed; status is not part of the agreement digest, which is
  // exactly why this guard must exist separately. Disarmed, the function
  // falls into its MUTATE block and does all six things it exists to
  // prevent on signed evidence: inserts the envelope, inserts its signer
  // row, back-fills approval onto every party, DEMOTES an executed sheet
  // to esign_pending, mints a fresh bearer approval_token per tokenless
  // party, and calls complete_esign_mint_claim, which DELETES the claim row
  // (216:162) and with it provider_request_id and provider_template_id --
  // the only durable pointer from the sheet to the already-billed DocuSeal
  // object. So every refusal here asserts eight pieces of protected state
  // rather than the outcome string: no envelope for the sheet and no change
  // in the global envelope count, no signer rows, the sheet row
  // byte-identical with its status named explicitly, every party row
  // byte-identical plus "no party holds a token" asserted directly against
  // a set that starts NULL, and the claim row byte-identical with its
  // provider identifiers named individually. Pre-existing claim stamps are
  // backdated to 2020 against a 2099 lease and a 2099 token expiry handed
  // to every call, so a re-stamp moves a value by eight decades rather than
  // hiding inside one now() tick. Each must-fail case has a must-succeed
  // partner that is the BYTE-IDENTICAL call differing in the one fact under
  // test (the real sheet id; the status put back to approved) and asserts
  // all six MUTATE writes DID land, which is what stops the byte-identity
  // assertions from being vacuously green. One limitation is stated openly
  // in the probe's header rather than buried: not_found is behaviourally
  // masked -- disarmed, the all-NULL sheet rowtype makes the claim lookup
  // unmatchable and the function refuses claim_mismatch instead, writing
  // nothing either way -- so the assertion that fails under that mutant is
  // the outcome NAME, which the route distinguishes (500 "contact support"
  // at mint-envelope:1235 vs 503 "requires reconciliation" at :1242).
  'probe-guards-finalize_mint.mjs',
  // The eight required all_approved_at invariant tests, closing a Codex
  // Medium finding (the column was never cleared by any reset path).
  // Added 2026-12-03.
  'probe-all-approved-at-invariant.mjs',
  // The cross-file invariant sweep, registered absolutely last so it also
  // covers rows every OTHER probe file above left behind, not just this
  // one's own.
  'probe-invariant-sweep.mjs',
]
for (const s of steps) {
  console.log('── ' + s + ' ──')
  execSync('node ' + new URL(s, import.meta.url).pathname, {
    stdio: 'inherit',
    env: { ...process.env, PGHOST, PGPORT: String(PGPORT), PGDATABASE },
  })
}
console.log('\nAll steps passed.')
