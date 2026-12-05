// The nine required regression tests from the owner's 2026-12-03 ruling on
// CODEX-RESPONSE-261203-fence-and-route-wiring.md's Critical finding ("the
// flag cutover can run the migration-216 and migration-255 mint protocols
// concurrently and duplicate billing"). Each labelled block is cited back
// to the task's own numbering, and every refusal is paired with a
// must-succeed case per this harness's own stated discipline ("A
// refusal-only probe proves nothing").
//
//   Test 1  legacy claim exists, provider not recorded -- prepare_mint
//           must NOT reclaim it (outcome reconcile, row untouched); a
//           clean sheet with no claim still prepares normally.
//   Test 2  legacy provider call in flight -- a new counter must NOT land
//           (mint_in_progress); an APPROVAL still lands, because
//           approvals are additive assent regardless of protocol vintage.
//   Test 3  legacy provider call in flight -- a new mint must NOT start:
//           prepare_mint already refuses (test 1), and a fresh
//           begin_provider_mint call against the legacy claim's subject,
//           with a token prepare_mint never issued, is refused
//           claim_mismatch rather than ever reaching the provider-call
//           boundary; a clean sheet still completes the full
//           prepare -> begin -> finalize protocol end to end.
//   Test 4  a new (migration-255) provider fence exists -- the one counter
//           RPC this repo has must not bypass it regardless of which
//           protocol's caller it serves; an unrelated sheet's counter
//           still lands.
//   Test 5  flag rollback after a new-protocol claim exists must fail
//           safely -- claim_esign_mint() (the function the reverted
//           legacy route calls) must not reclaim a still-'prepared' OR a
//           'provider_in_flight' migration-255 claim; a fresh sheet with
//           no claim still claims normally through the same function.
//   Test 6  existing NULL-state claims require reconciliation, not
//           automatic reclaim -- exercises the migration's own backfill
//           UPDATE statement directly against a manually inserted
//           pre-migration-shaped row, then proves prepare_mint still
//           refuses the now-tagged row exactly like test 1.
//   Test 7  release_esign_mint_claim still releases a legacy claim when
//           token-matched (the ONLY cleanup path a legacy claim has); the
//           must-fail partner proves this is not a blanket allow -- once
//           a provider_request_id is attached, release still refuses,
//           exactly as migration 216 already behaved.
//   Test 8  blanket_agreement claims are unaffected by every change above:
//           claim_esign_mint still claims and reclaims them with
//           claim_state staying NULL throughout, the backfill statement
//           never touches them, and release_esign_mint_claim still
//           releases a NULL-state blanket_agreement claim exactly as
//           migration 216 did.
//   Test 9  finalize_mint refuses a prepared-but-never-fenced claim
//           (closing the Low finding that the durable fence was partly a
//           route convention); the must-succeed partner is the real
//           prepare -> begin -> record -> finalize sequence.
import { Client } from 'pg'
import { randomUUID } from 'node:crypto'

const PGHOST = process.env.PGHOST ?? '/private/tmp/pgtest'
const PGPORT = Number(process.env.PGPORT ?? 54329)
const PGDATABASE = process.env.PGDATABASE ?? 'preC2aTest'

const c = new Client({ host: PGHOST, port: PGPORT, user: 'postgres', database: PGDATABASE })
await c.connect()

const INITIATOR = '11111111-1111-1111-1111-111111111111'
const COLLAB_A = 'aaaaaaaa-0000-0000-0000-000000000003'
const COLLAB_B = 'aaaaaaaa-0000-0000-0000-000000000004'
// The blanket_agreement tests need subject_id = actor_user_id (216's own
// rule) referencing a REAL auth.users row -- baseline.sql seeds exactly
// three (INITIATOR, COLLAB_A's underlying user, COLLAB_B's underlying
// user), so reuse INITIATOR rather than inventing a fourth seed row this
// probe alone would need. split_sheet claims key on subject_id = a sheet
// id, so there is no collision with any split_sheet test above.
const SOLO_WRITER = INITIATOR

let failures = 0
function ok(msg) { console.log('OK    ' + msg) }
function fail(msg) { console.log('FAIL  ' + msg); failures++ }

async function newSheet(status = 'approved') {
  const { rows } = await c.query(
    `INSERT INTO public.split_sheets (initiator_user_id, song_name, status) VALUES ($1,'Song',$2) RETURNING id`,
    [INITIATOR, status]
  )
  return rows[0].id
}

let tokenSeq = 0
const nextApprovalToken = () => `legacy-cutover-token-${process.pid}-${Date.now()}-${tokenSeq++}`

async function newParty(sheetId, collaboratorId, pct, approvalStatus = 'pending') {
  const { rows } = await c.query(
    `INSERT INTO public.split_sheet_parties (split_sheet_id, collaborator_id, name, email, split_percentage, approval_status, approval_token)
     VALUES ($1, $2, 'Party', 'p@example.com', $3, $4, $5) RETURNING id, approval_token`,
    [sheetId, collaboratorId, pct, approvalStatus, nextApprovalToken()]
  )
  return rows[0]
}

async function prepare(sheetId, partyIds, claimToken, leaseSeconds = 900) {
  const snapshot = JSON.stringify(partyIds.map(id => ({ partyId: id, identity: {} })))
  return (await c.query(
    'SELECT * FROM public.split_sheet_prepare_mint($1,$2,$3,$4,$5)',
    [sheetId, INITIATOR, claimToken, snapshot, leaseSeconds]
  )).rows[0]
}

async function beginProviderMint(sheetId, claimToken, fenceToken, actor = INITIATOR) {
  return (await c.query(
    'SELECT * FROM public.split_sheet_begin_provider_mint($1,$2,$3,$4)',
    [sheetId, actor, claimToken, fenceToken]
  )).rows[0]
}

async function recordProvider(sheetId, claimToken, requestId, templateId = 'tmpl') {
  await c.query('SELECT public.record_esign_mint_provider($1,$2,$3,$4,$5)', [
    'split_sheet', sheetId, claimToken, requestId, templateId,
  ])
}

/** Same call, but RETURNING the boolean. Added 2026-12-05 for the
 *  idempotency tests: the existing helper above discards it, which is
 *  exactly why nothing noticed the function was single-shot. */
async function recordProviderReturning(sheetId, claimToken, requestId, templateId = 'tmpl') {
  return (await c.query('SELECT public.record_esign_mint_provider($1,$2,$3,$4,$5) AS recorded', [
    'split_sheet', sheetId, claimToken, requestId, templateId,
  ])).rows[0].recorded
}

async function finalize(sheetId, claimToken, requestId, partyIds) {
  const signers = JSON.stringify(partyIds.map((id, i) => ({ party_id: id, docuseal_submitter_id: `sub-${i}`, signer_slug: `slug-${i}` })))
  return (await c.query(
    'SELECT * FROM public.split_sheet_finalize_mint($1,$2,$3,$4,$5,$6,$7)',
    [sheetId, claimToken, requestId, 'tmpl', signers, false, new Date(Date.now() + 30 * 86400000).toISOString()]
  )).rows[0]
}

/** Calls the LEGACY entry point -- migration 216's claim_esign_mint(),
 * re-declared in migration 255 -- exactly as the un-migrated routes and
 * lib/sync-library/mint-agreement.ts do today. */
async function claimEsignMint(instrumentKind, subjectId, actorId, claimToken, leaseSeconds = 900) {
  return (await c.query(
    'SELECT public.claim_esign_mint($1,$2,$3,$4,$5) AS outcome',
    [instrumentKind, subjectId, actorId, claimToken, leaseSeconds]
  )).rows[0].outcome
}

async function releaseClaim(instrumentKind, subjectId, claimToken) {
  return (await c.query(
    'SELECT public.release_esign_mint_claim($1,$2,$3) AS released',
    [instrumentKind, subjectId, claimToken]
  )).rows[0].released
}

/** The narrow release the legacy route may use ONLY when the DocuSeal
 * failure provably predates POST /submissions. Added 2026-12-03 with the
 * Critical fix in CODEX-RESPONSE-261203b-completed-slice.md. */
async function releaseUnsent(instrumentKind, subjectId, claimToken) {
  return (await c.query(
    'SELECT public.release_esign_mint_claim_unsent($1,$2,$3) AS released',
    [instrumentKind, subjectId, claimToken]
  )).rows[0].released
}

async function counterByToken(token, split) {
  return (await c.query(
    `SELECT * FROM public.split_sheet_approve_or_counter($1,'counter',$2)`,
    [token, split]
  )).rows[0]
}

async function approveByToken(token) {
  return (await c.query(
    `SELECT * FROM public.split_sheet_approve_or_counter($1,'approve',NULL)`,
    [token]
  )).rows[0]
}

async function claimRow(instrumentKind, subjectId) {
  const { rows } = await c.query(
    `SELECT * FROM public.esign_mint_claims WHERE instrument_kind=$1 AND subject_id=$2`,
    [instrumentKind, subjectId]
  )
  return rows[0] ?? null
}

/** Backdates claimed_at (and, for the new-protocol tests, lease_expires_at
 * too) into the past -- mirrors probe-mint-counter-fence.mjs's own
 * expireLease() technique of mutating the row directly to simulate a
 * window the RPCs themselves cannot reach from the outside. */
async function backdateClaimedAt(instrumentKind, subjectId, hoursAgo = 1) {
  await c.query(
    `UPDATE public.esign_mint_claims SET claimed_at = now() - interval '${hoursAgo} hour'
      WHERE instrument_kind = $1 AND subject_id = $2`,
    [instrumentKind, subjectId]
  )
}

async function sendForApproval(sheetId, expectedStatus, actor = INITIATOR) {
  return (await c.query(
    'SELECT * FROM public.split_sheet_send_for_approval($1,$2,$3,$4)',
    [sheetId, actor, new Date(Date.now() + 30 * 86400000).toISOString(), expectedStatus]
  )).rows[0]
}

// ── Test 2b — legacy provider call in flight: send_for_approval must not
// re-send either (the WHOLE-CALL sibling of Test 2's per-party counter
// refusal -- its own, separately written claim_state condition, extended
// by this same change). ────────────────────────────────────────────────
{
  const sheet = await newSheet('approved')
  await newParty(sheet, COLLAB_A, 100)
  const legacyToken = randomUUID()
  const claimed = await claimEsignMint('split_sheet', sheet, INITIATOR, legacyToken)
  if (claimed !== 'claimed') fail('Test 2b setup: claim_esign_mint did not return claimed: ' + claimed)

  const resent = await sendForApproval(sheet, 'approved')
  if (resent.outcome === 'mint_in_progress') ok('Test 2b: send_for_approval refuses to re-send while a legacy claim is live (mint_in_progress)')
  else fail('Test 2b: expected mint_in_progress, got: ' + JSON.stringify(resent))
}
// Test 2b must-succeed partner: an unrelated, unclaimed sheet still sends.
{
  const sheet = await newSheet('draft')
  await newParty(sheet, COLLAB_A, 100)
  const sent = await sendForApproval(sheet, 'draft')
  if (sent.outcome === 'ok') ok('Test 2b (must-succeed): send_for_approval still works on an unrelated, unclaimed sheet')
  else fail('Test 2b (must-succeed): expected ok, got: ' + JSON.stringify(sent))
}

// ── Test 1 — legacy claim exists, provider not recorded ────────────────
{
  const sheet = await newSheet('approved')
  const pA = await newParty(sheet, COLLAB_A, 100)
  const legacyToken = randomUUID()

  const claimed = await claimEsignMint('split_sheet', sheet, INITIATOR, legacyToken)
  if (claimed !== 'claimed') fail('Test 1 setup: claim_esign_mint did not return claimed: ' + claimed)

  const before = await claimRow('split_sheet', sheet)
  if (before?.claim_state !== 'legacy_provider_pending') fail('Test 1 setup: legacy claim was not tagged legacy_provider_pending: ' + JSON.stringify(before))

  const newToken = randomUUID()
  const prepared = await prepare(sheet, [pA.id], newToken)
  if (prepared.outcome === 'reconcile') ok('Test 1: prepare_mint refuses to reclaim a live legacy claim (reconcile)')
  else fail('Test 1: expected reconcile, got: ' + JSON.stringify(prepared))

  const after = await claimRow('split_sheet', sheet)
  if (after.claim_token === legacyToken) ok('Test 1: the legacy claim row is untouched (claim_token unchanged)')
  else fail('Test 1: the claim row was mutated despite the refusal: ' + JSON.stringify(after))
}
// Test 1 must-succeed partner: a clean sheet with no claim prepares fine.
{
  const sheet = await newSheet('approved')
  const pA = await newParty(sheet, COLLAB_A, 100)
  const prepared = await prepare(sheet, [pA.id], randomUUID())
  if (prepared.outcome === 'ok') ok('Test 1 (must-succeed): a clean sheet with no existing claim prepares normally')
  else fail('Test 1 (must-succeed): expected ok on a clean sheet, got: ' + JSON.stringify(prepared))
}

// ── Test 2 — legacy provider call in flight: counter must not land ─────
{
  const sheet = await newSheet('approved')
  const pA = await newParty(sheet, COLLAB_A, 100)
  const legacyToken = randomUUID()
  const claimed = await claimEsignMint('split_sheet', sheet, INITIATOR, legacyToken)
  if (claimed !== 'claimed') fail('Test 2 setup: claim_esign_mint did not return claimed: ' + claimed)

  const countered = await counterByToken(pA.approval_token, 40)
  if (countered.outcome === 'mint_in_progress') ok('Test 2: a counter against a live legacy claim is refused (mint_in_progress)')
  else fail('Test 2: expected mint_in_progress, got: ' + JSON.stringify(countered))

  const partyRow = (await c.query('SELECT approval_status, counter_proposal FROM public.split_sheet_parties WHERE id=$1', [pA.id])).rows[0]
  if (partyRow.approval_status === 'pending' && partyRow.counter_proposal === null) ok('Test 2: the party row is untouched by the refused counter')
  else fail('Test 2: the party row was mutated despite the refusal: ' + JSON.stringify(partyRow))
}
// Test 2 must-succeed partner: an APPROVAL still lands during the same
// legacy-claim window -- approvals are additive assent regardless of
// protocol vintage (the same owner decision that exempts them from the
// migration-255-native counter-only gate).
{
  const sheet = await newSheet('approved')
  const pA = await newParty(sheet, COLLAB_A, 100)
  const legacyToken = randomUUID()
  const claimed = await claimEsignMint('split_sheet', sheet, INITIATOR, legacyToken)
  if (claimed !== 'claimed') fail('Test 2 (must-succeed) setup: claim_esign_mint did not return claimed: ' + claimed)

  const approved = await approveByToken(pA.approval_token)
  if (approved.outcome === 'ok' && approved.party_transitioned === true) {
    ok('Test 2 (must-succeed): an approval still lands during a live legacy claim')
  } else {
    fail('Test 2 (must-succeed): expected ok with party_transitioned true, got: ' + JSON.stringify(approved))
  }
}

// ── Test 3 — legacy provider call in flight: a new mint must not start ─
{
  const sheet = await newSheet('approved')
  const pA = await newParty(sheet, COLLAB_A, 100)
  const legacyToken = randomUUID()
  const claimed = await claimEsignMint('split_sheet', sheet, INITIATOR, legacyToken)
  if (claimed !== 'claimed') fail('Test 3 setup: claim_esign_mint did not return claimed: ' + claimed)

  // prepare_mint already refuses (test 1's same assertion, re-proved on an
  // independent sheet for this test's own setup clarity).
  const prepared = await prepare(sheet, [pA.id], randomUUID())
  if (prepared.outcome === 'reconcile') ok('Test 3: prepare_mint refuses to reclaim the live legacy claim (reconcile), so no new mint can be prepared')
  else fail('Test 3: expected reconcile from prepare_mint, got: ' + JSON.stringify(prepared))

  // Even if a caller fabricated a fresh claim_token and tried to drive
  // begin_provider_mint directly against this subject (skipping
  // prepare_mint entirely), it is refused: the stored claim_token is the
  // legacy one, which a fabricated token can never match.
  const fabricatedToken = randomUUID()
  const began = await beginProviderMint(sheet, fabricatedToken, 1)
  if (began.outcome === 'claim_mismatch') ok('Test 3: begin_provider_mint refuses a fabricated claim/fence pair against the legacy claim (claim_mismatch) -- no new mint can reach the provider-call boundary')
  else fail('Test 3: expected claim_mismatch from begin_provider_mint, got: ' + JSON.stringify(began))
}
// Test 3 must-succeed partner: a clean sheet completes the FULL new
// protocol end to end.
{
  const sheet = await newSheet('approved')
  const pA = await newParty(sheet, COLLAB_A, 100)
  const claimToken = randomUUID()
  const prepared = await prepare(sheet, [pA.id], claimToken)
  if (prepared.outcome !== 'ok') fail('Test 3 (must-succeed) setup: prepare_mint did not return ok: ' + JSON.stringify(prepared))
  const began = await beginProviderMint(sheet, claimToken, prepared.fence_token)
  if (began.outcome !== 'ok') fail('Test 3 (must-succeed) setup: begin_provider_mint did not return ok: ' + JSON.stringify(began))
  await recordProvider(sheet, claimToken, 'req-test3-clean')
  const finalized = await finalize(sheet, claimToken, 'req-test3-clean', [pA.id])
  if (finalized.outcome === 'ok' && finalized.envelope_id) ok('Test 3 (must-succeed): a clean sheet completes prepare -> begin -> finalize end to end')
  else fail('Test 3 (must-succeed): expected the full protocol to succeed, got: ' + JSON.stringify(finalized))
}

// ── Test 4 — a new provider fence exists: no counter bypasses it ───────
{
  const sheet = await newSheet('approved')
  const pA = await newParty(sheet, COLLAB_A, 100)
  const claimToken = randomUUID()
  const prepared = await prepare(sheet, [pA.id], claimToken)
  if (prepared.outcome !== 'ok') fail('Test 4 setup: prepare_mint did not return ok: ' + JSON.stringify(prepared))
  const began = await beginProviderMint(sheet, claimToken, prepared.fence_token)
  if (began.outcome !== 'ok') fail('Test 4 setup: begin_provider_mint did not return ok: ' + JSON.stringify(began))

  // There is exactly one counter-writing RPC in this schema
  // (split_sheet_approve_or_counter) -- both the migrated and the
  // un-migrated UI call it once the flag is on. This proves it refuses a
  // counter against the new provider fence regardless of which caller
  // (old or new route) reaches it.
  const countered = await counterByToken(pA.approval_token, 50)
  if (countered.outcome === 'mint_in_progress') ok('Test 4: the one counter RPC in this schema refuses while the new provider fence is active, regardless of caller')
  else fail('Test 4: expected mint_in_progress, got: ' + JSON.stringify(countered))
}
// Test 4 must-succeed partner: an unrelated sheet's counter lands fine.
{
  const sheet = await newSheet('approved')
  const pA = await newParty(sheet, COLLAB_A, 100)
  const countered = await counterByToken(pA.approval_token, 25)
  if (countered.outcome === 'ok') ok('Test 4 (must-succeed): a counter on an unrelated, unfenced sheet lands normally')
  else fail('Test 4 (must-succeed): expected ok, got: ' + JSON.stringify(countered))
}

// ── Test 5 — flag rollback after a new-protocol claim exists ───────────
// (a) a still-'prepared' (never fenced to the provider) claim.
//
// REVISED 2026-12-03. This block used to assert 'reconcile' here, which was
// true of the broad `claim_state IS NOT NULL` gate and cost a permanent
// dead end: 'prepared' means split_sheet_prepare_mint ran and NOTHING has
// reached DocuSeal, because split_sheet_begin_provider_mint is the only
// path to the provider and transitions the claim to 'provider_in_flight'
// first. The gate now names the two uncertain states only, so a 'prepared'
// claim behaves like any ordinary lease: 'busy' while live, reclaimable
// once abandoned. The old assertion tested the refusal where it was free
// and never tested the case where it cost something, which is why this
// needed a clock advance to see at all.
{
  const sheet = await newSheet('approved')
  const pA = await newParty(sheet, COLLAB_A, 100)
  const claimToken = randomUUID()
  const prepared = await prepare(sheet, [pA.id], claimToken)
  if (prepared.outcome !== 'ok') fail('Test 5a setup: prepare_mint did not return ok: ' + JSON.stringify(prepared))

  // While the lease is live, a legacy request must still not take it.
  const whileLive = await claimEsignMint('split_sheet', sheet, INITIATOR, randomUUID())
  if (whileLive === 'busy') ok("Test 5a: a LIVE 'prepared' claim makes the legacy entry point return busy, so a flag rollback cannot steal an active mint")
  else fail('Test 5a: expected busy for a live prepared claim, got: ' + whileLive)

  const untouched = await claimRow('split_sheet', sheet)
  if (untouched.claim_token === claimToken && untouched.claim_state === 'prepared') {
    ok('Test 5a: the live prepared claim row is untouched by the refused legacy reclaim')
  } else {
    fail('Test 5a: the claim row was mutated despite the refusal: ' + JSON.stringify(untouched))
  }

  // LIVENESS, the half the old assertion could not see: once the claim is
  // genuinely abandoned, the legacy route can take it over. Before this
  // revision it returned 'reconcile' forever and the sheet could never be
  // minted again while the flag was off.
  await backdateClaimedAt('split_sheet', sheet, 1)
  const afterAbandon = await claimEsignMint('split_sheet', sheet, INITIATOR, randomUUID(), 60)
  if (afterAbandon === 'claimed') ok("Test 5a: an ABANDONED 'prepared' claim is reclaimable by the legacy entry point, so an interrupted flag-on mint is not a permanent dead end")
  else fail('Test 5a: expected claimed for an abandoned prepared claim, got: ' + afterAbandon)

  const reclaimed = await claimRow('split_sheet', sheet)
  if (reclaimed.claim_token !== claimToken && reclaimed.claim_state === 'legacy_provider_pending') {
    ok("Test 5a: the reclaimed row carries a NEW claim_token and the legacy tag, so the superseded flag-on minter is fenced out by claim_mismatch")
  } else {
    fail('Test 5a: the reclaimed row is wrong: ' + JSON.stringify(reclaimed))
  }
}
// (a2) MUST-FAIL PARTNER for the narrowing: the two UNCERTAIN states stay
// un-reclaimable no matter how old they are. Without this, (a) above would
// pass just as well over a gate that was deleted outright.
{
  const sheet = await newSheet('approved')
  await newParty(sheet, COLLAB_A, 100)
  const legacyToken = randomUUID()
  if (await claimEsignMint('split_sheet', sheet, INITIATOR, legacyToken) !== 'claimed') fail('Test 5a2 setup: legacy claim did not return claimed')
  await backdateClaimedAt('split_sheet', sheet, 24)
  const aged = await claimEsignMint('split_sheet', sheet, INITIATOR, randomUUID(), 60)
  if (aged === 'reconcile') ok("Test 5a2: a 'legacy_provider_pending' claim is STILL reconcile after 24 hours -- age never makes an uncertain provider outcome reclaimable")
  else fail('Test 5a2: expected reconcile for an aged legacy claim, got: ' + aged)
}
{
  const sheet = await newSheet('approved')
  const pA = await newParty(sheet, COLLAB_A, 100)
  const claimToken = randomUUID()
  const prepared = await prepare(sheet, [pA.id], claimToken)
  if (prepared.outcome !== 'ok') fail('Test 5a3 setup: prepare_mint did not return ok')
  const began = await beginProviderMint(sheet, claimToken, prepared.fence_token)
  if (began.outcome !== 'ok') fail('Test 5a3 setup: begin_provider_mint did not return ok: ' + JSON.stringify(began))
  await backdateClaimedAt('split_sheet', sheet, 24)
  const aged = await claimEsignMint('split_sheet', sheet, INITIATOR, randomUUID(), 60)
  if (aged === 'reconcile') ok("Test 5a3: a 'provider_in_flight' claim is STILL reconcile after 24 hours")
  else fail('Test 5a3: expected reconcile for an aged provider_in_flight claim, got: ' + aged)
}

// ── Test 5c — begin_provider_mint refuses a claim already in flight ────
// P4. This arm used to return 'ok' as an "idempotent re-entry", which the
// route reads as clearance to make the DocuSeal call. Nothing could reach
// it (prepare_mint returns reconcile on such a row, so the route never
// holds a matching token), but the acceptance was not enforced -- a
// hand-invoked call to "resume a stuck mint" would have been cleared to
// bill against a claim whose whole purpose is to say a provider call may
// already be in flight.
{
  const sheet = await newSheet('approved')
  const pA = await newParty(sheet, COLLAB_A, 100)
  const claimToken = randomUUID()
  const prepared = await prepare(sheet, [pA.id], claimToken)
  if (prepared.outcome !== 'ok') fail('Test 5c setup: prepare_mint did not return ok')
  const first = await beginProviderMint(sheet, claimToken, prepared.fence_token)
  if (first.outcome !== 'ok') fail('Test 5c setup: the first begin_provider_mint did not return ok: ' + JSON.stringify(first))

  const stampedAt = (await claimRow('split_sheet', sheet)).provider_in_flight_at

  // Same tokens, same everything -- the exact call the old arm called an
  // idempotent retry.
  const second = await beginProviderMint(sheet, claimToken, prepared.fence_token)
  if (second.outcome === 'already_in_flight') ok("Test 5c: a second begin_provider_mint with matching tokens returns 'already_in_flight', not 'ok'")
  else fail("Test 5c: expected 'already_in_flight', got: " + JSON.stringify(second))

  const after = await claimRow('split_sheet', sheet)
  if (Date.parse(after.provider_in_flight_at) === Date.parse(stampedAt)) {
    ok('Test 5c: provider_in_flight_at is not rewritten by the refused re-entry')
  } else {
    fail('Test 5c: provider_in_flight_at moved: ' + JSON.stringify({ stampedAt, after: after.provider_in_flight_at }))
  }
}
// (b) a 'provider_in_flight' claim -- the more dangerous shape, since a
// charge-capable call may already have been made under the new protocol.
{
  const sheet = await newSheet('approved')
  const pA = await newParty(sheet, COLLAB_A, 100)
  const claimToken = randomUUID()
  const prepared = await prepare(sheet, [pA.id], claimToken)
  if (prepared.outcome !== 'ok') fail('Test 5b setup: prepare_mint did not return ok: ' + JSON.stringify(prepared))
  const began = await beginProviderMint(sheet, claimToken, prepared.fence_token)
  if (began.outcome !== 'ok') fail('Test 5b setup: begin_provider_mint did not return ok: ' + JSON.stringify(began))

  const rolledBack = await claimEsignMint('split_sheet', sheet, INITIATOR, randomUUID())
  if (rolledBack === 'reconcile') ok("Test 5b: claim_esign_mint() refuses to reclaim a 'provider_in_flight' migration-255 claim after a flag rollback")
  else fail('Test 5b: expected reconcile, got: ' + rolledBack)
}
// Test 5 must-succeed partner: a fresh sheet with no claim still claims
// normally through the SAME function a flag rollback would route through.
{
  const sheet = await newSheet('approved')
  await newParty(sheet, COLLAB_A, 100)
  const claimed = await claimEsignMint('split_sheet', sheet, INITIATOR, randomUUID())
  if (claimed === 'claimed') ok('Test 5 (must-succeed): claim_esign_mint() still claims normally when no prior claim of either protocol exists')
  else fail('Test 5 (must-succeed): expected claimed, got: ' + claimed)
}

// ── Test 6 — existing NULL-state claims require reconciliation ─────────
// Simulates data that predates this migration: a split_sheet claim row
// written directly (bypassing every RPC), carrying the exact NULL-state
// shape migration 216's ORIGINAL claim_esign_mint() always left. Then runs
// the migration's own backfill UPDATE statement -- the literal text from
// migration 255 -- and proves it is this statement, not inference at read
// time, that makes the row safe to protect against.
{
  const sheet = await newSheet('approved')
  const pA = await newParty(sheet, COLLAB_A, 100)
  const rawToken = randomUUID()
  await c.query(
    `INSERT INTO public.esign_mint_claims (instrument_kind, subject_id, actor_user_id, claim_token, claimed_at)
     VALUES ('split_sheet', $1, $2, $3, now())`,
    [sheet, INITIATOR, rawToken]
  )
  const beforeBackfill = await claimRow('split_sheet', sheet)
  if (beforeBackfill?.claim_state === null) ok('Test 6: a manually inserted pre-migration-shaped row starts with claim_state NULL')
  else fail('Test 6 setup: expected a NULL claim_state before the backfill, got: ' + JSON.stringify(beforeBackfill))

  // Verbatim text of migration 255's own backfill statement.
  await c.query(
    `UPDATE public.esign_mint_claims
        SET claim_state = 'legacy_provider_pending'
      WHERE instrument_kind = 'split_sheet'
        AND claim_state IS NULL`
  )

  const afterBackfill = await claimRow('split_sheet', sheet)
  if (afterBackfill.claim_state === 'legacy_provider_pending') ok('Test 6: the backfill statement tags the pre-migration row legacy_provider_pending')
  else fail('Test 6: the backfill did not tag the row: ' + JSON.stringify(afterBackfill))

  const prepared = await prepare(sheet, [pA.id], randomUUID())
  if (prepared.outcome === 'reconcile') ok('Test 6: prepare_mint refuses the now-backfilled row exactly like a freshly claimed legacy row (reconcile)')
  else fail('Test 6: expected reconcile after the backfill, got: ' + JSON.stringify(prepared))

  // Re-running the backfill a second time (replay safety) must not error
  // and must leave the row exactly as it is -- there is no NULL left for
  // it to match.
  await c.query(
    `UPDATE public.esign_mint_claims
        SET claim_state = 'legacy_provider_pending'
      WHERE instrument_kind = 'split_sheet'
        AND claim_state IS NULL`
  )
  const afterReplay = await claimRow('split_sheet', sheet)
  if (afterReplay.claim_token === rawToken && afterReplay.claim_state === 'legacy_provider_pending') {
    ok('Test 6: re-running the backfill a second time is a no-op (idempotent)')
  } else {
    fail('Test 6: the row changed on a second backfill run: ' + JSON.stringify(afterReplay))
  }
}

// ── Test 7 — an UNCERTAIN legacy claim must survive release ────────────
// REWRITTEN 2026-12-03. The previous Test 7 asserted the opposite: that
// release_esign_mint_claim deletes a legacy claim. That was the Critical in
// CODEX-RESPONSE-261203b-completed-slice.md, and this file encoded it as
// required behaviour, which is why 717 passing assertions did not catch it.
//
// The shape that matters: 255's claim_esign_mint tags every split_sheet
// claim 'legacy_provider_pending' with provider_request_id NULL, and the
// legacy route records a provider id only AFTER createRequest returns. So a
// DocuSeal call that was accepted and BILLED, and whose response then
// failed, leaves exactly this row. The old predicate deleted it and the
// artist's retry opened a second billable submission.
{
  const sheet = await newSheet('approved')
  await newParty(sheet, COLLAB_A, 100)
  const legacyToken = randomUUID()
  const claimed = await claimEsignMint('split_sheet', sheet, INITIATOR, legacyToken)
  if (claimed !== 'claimed') fail('Test 7 setup: claim_esign_mint did not return claimed: ' + claimed)

  const shape = await claimRow('split_sheet', sheet)
  if (shape.claim_state === 'legacy_provider_pending' && shape.provider_request_id === null) {
    ok('Test 7 setup: the legacy claim really is (legacy_provider_pending, NULL provider id) -- the shape the Critical turns on')
  } else {
    fail('Test 7 setup: unexpected claim shape, the rest of this test proves nothing: ' + JSON.stringify(shape))
  }

  const released = await releaseClaim('split_sheet', sheet, legacyToken)
  if (released === false) ok('Test 7: release_esign_mint_claim REFUSES a legacy_provider_pending claim whose provider outcome is unknown')
  else fail('Test 7: a claim whose DocuSeal call may have billed was released -- expected false, got: ' + released)

  const survives = await claimRow('split_sheet', sheet)
  if (survives !== null) ok('Test 7: the uncertain claim row survives the refused release')
  else fail('Test 7: the uncertain claim row was deleted -- a retry can now double charge')

  // And the retry is fenced rather than silently minting again.
  const retry = await claimEsignMint('split_sheet', sheet, INITIATOR, randomUUID())
  if (retry === 'reconcile') ok('Test 7: a retry against the surviving uncertain claim returns reconcile, so no second submission is opened')
  else fail('Test 7: expected reconcile on retry, got: ' + retry)
}

// Test 7 must-succeed partner: the provably-unsent exit. Without this the
// strict refusal above would strand every failed legacy mint permanently,
// because 255 also removed the 900 second age-reclaim for split_sheet
// (claim_esign_mint returns reconcile for any non-NULL claim_state BEFORE
// its claimed_at check, and the migration backfills every existing row).
{
  const sheet = await newSheet('approved')
  await newParty(sheet, COLLAB_A, 100)
  const legacyToken = randomUUID()
  const claimed = await claimEsignMint('split_sheet', sheet, INITIATOR, legacyToken)
  if (claimed !== 'claimed') fail('Test 7 (unsent) setup: claim_esign_mint did not return claimed: ' + claimed)

  const released = await releaseUnsent('split_sheet', sheet, legacyToken)
  if (released === true) ok('Test 7 (unsent): release_esign_mint_claim_unsent DOES release the same claim when the caller asserts the submission was never sent')
  else fail('Test 7 (unsent): expected true, got: ' + released)

  const gone = await claimRow('split_sheet', sheet)
  if (gone === null) ok('Test 7 (unsent): the claim row is gone')
  else fail('Test 7 (unsent): the claim row survives: ' + JSON.stringify(gone))

  // Liveness, which is the whole point of this function existing: the
  // artist can actually mint again afterwards.
  const again = await claimEsignMint('split_sheet', sheet, INITIATOR, randomUUID())
  if (again === 'claimed') ok('Test 7 (unsent): a fresh legacy mint claims normally afterwards, so a provably-unsent failure is not a dead end')
  else fail('Test 7 (unsent): expected claimed after an unsent release, got: ' + again)
}

// Test 7 must-fail set for the new function: it must not widen into any
// other claim shape. One block per shape, because a single combined
// assertion cannot say WHICH arm of the predicate did the work.
{
  // (a) a legacy claim that already recorded a provider id
  const sheet = await newSheet('approved')
  await newParty(sheet, COLLAB_A, 100)
  const legacyToken = randomUUID()
  if (await claimEsignMint('split_sheet', sheet, INITIATOR, legacyToken) !== 'claimed') fail('Test 7 (unsent must-fail a) setup failed')
  await recordProvider(sheet, legacyToken, 'req-unsent-attached')
  const r = await releaseUnsent('split_sheet', sheet, legacyToken)
  if (r === false) ok('Test 7 (unsent must-fail a): refuses a legacy claim that already recorded a provider id')
  else fail('Test 7 (unsent must-fail a): expected false, got: ' + r)
}
{
  // (b) a 'prepared' claim -- migration 255's own protocol, not legacy
  const sheet = await newSheet('approved')
  const pA = await newParty(sheet, COLLAB_A, 100)
  const claimToken = randomUUID()
  const prepared = await prepare(sheet, [pA.id], claimToken)
  if (prepared.outcome !== 'ok') fail('Test 7 (unsent must-fail b) setup: prepare_mint did not return ok: ' + JSON.stringify(prepared))
  const r = await releaseUnsent('split_sheet', sheet, claimToken)
  if (r === false) ok("Test 7 (unsent must-fail b): refuses a 'prepared' claim, so it cannot reach migration 255's own protocol")
  else fail('Test 7 (unsent must-fail b): expected false, got: ' + r)
}
{
  // (c) a 'provider_in_flight' claim -- the state the first arm protects
  const sheet = await newSheet('approved')
  const pA = await newParty(sheet, COLLAB_A, 100)
  const claimToken = randomUUID()
  const prepared = await prepare(sheet, [pA.id], claimToken)
  if (prepared.outcome !== 'ok') fail('Test 7 (unsent must-fail c) setup: prepare_mint did not return ok')
  const began = await beginProviderMint(sheet, claimToken, prepared.fence_token)
  if (began.outcome !== 'ok') fail('Test 7 (unsent must-fail c) setup: begin_provider_mint did not return ok: ' + JSON.stringify(began))
  const r = await releaseUnsent('split_sheet', sheet, claimToken)
  if (r === false) ok("Test 7 (unsent must-fail c): refuses a 'provider_in_flight' claim")
  else fail('Test 7 (unsent must-fail c): expected false, got: ' + r)
}
{
  // (d) a NULL-state blanket_agreement claim -- a different instrument
  //     kind entirely, and the one migration 216 still owns
  const token = randomUUID()
  if (await claimEsignMint('blanket_agreement', SOLO_WRITER, SOLO_WRITER, token) !== 'claimed') {
    fail('Test 7 (unsent must-fail d) setup: blanket_agreement claim did not return claimed')
  }
  const r = await releaseUnsent('blanket_agreement', SOLO_WRITER, token)
  if (r === false) ok('Test 7 (unsent must-fail d): refuses a NULL-state blanket_agreement claim, so migration 216 keeps its own release path')
  else fail('Test 7 (unsent must-fail d): expected false, got: ' + r)
  // Release through the NORMAL path (permitted for NULL state) so Test 8
  // below still sees no row for this subject and its fresh-claim assertion
  // means what it says. This block runs before Test 8 on purpose.
  await releaseClaim('blanket_agreement', SOLO_WRITER, token)
}

// ── Test 7e — record_esign_mint_provider is idempotent for the SAME id ─
// Added 2026-12-05. Migration 216's predicate ended
// `AND provider_request_id IS NULL`, making the function single-shot: once
// set, a repeat matched zero rows and returned FALSE. Harmless until the
// mint route gained a retry on 2026-12-03, after which a first call that
// COMMITTED but lost its response made the retry report failure and the
// route archive a submission that had been recorded correctly.
//
// So the must-succeed half here is the actual fix, and the must-fail half
// is the line it must not cross: a DIFFERENT provider id is a
// reconciliation case, never a retry.
{
  const sheet = await newSheet('approved')
  await newParty(sheet, COLLAB_A, 100)
  const legacyToken = randomUUID()
  if (await claimEsignMint('split_sheet', sheet, INITIATOR, legacyToken) !== 'claimed') {
    fail('Test 7e setup: claim_esign_mint did not return claimed')
  }

  // Baseline: the first record lands. Without this the retry assertion
  // below would pass just as well over a function that always returns true.
  const first = await recordProviderReturning(sheet, legacyToken, 'req-7e', 'tmpl-7e')
  if (first === true) ok('Test 7e: the first record_esign_mint_provider call records the provider id (returns true)')
  else fail('Test 7e: expected true on the first record, got: ' + first)

  const afterFirst = await claimRow('split_sheet', sheet)
  if (afterFirst.provider_request_id === 'req-7e' && afterFirst.provider_recorded_at !== null) {
    ok('Test 7e: the claim carries the provider id and a provider_recorded_at')
  } else {
    fail('Test 7e: the claim is wrong after the first record: ' + JSON.stringify(afterFirst))
  }

  // THE FIX: the same call again must report success, because the route
  // cannot tell a lost response from a failure.
  const retry = await recordProviderReturning(sheet, legacyToken, 'req-7e', 'tmpl-7e')
  if (retry === true) ok('Test 7e: a SAME-ID retry returns true, so a lost response can no longer be read as "never recorded"')
  else fail('Test 7e: expected true on a same-id retry, got: ' + retry + ' -- the route would archive a recorded submission')

  // And it must not move the moment the provider object was first recorded.
  //
  // BACKDATED on purpose. The first version of this assertion compared the
  // two observed timestamps directly, and a mutation that replaced the
  // coalesce with a bare NOW() ESCAPED it: both calls landed inside the same
  // millisecond, the pg driver returns millisecond-precision Dates, and the
  // comparison passed by coincidence. Pinning the value to a known past
  // instant first makes the assertion deterministic -- a re-stamp has to move
  // it by five minutes, which no clock accident can hide.
  const PINNED = '2026-01-02T03:04:05.000Z'
  await c.query(
    `UPDATE public.esign_mint_claims SET provider_recorded_at = $1
      WHERE instrument_kind='split_sheet' AND subject_id=$2`,
    [PINNED, sheet]
  )
  const retryAfterPin = await recordProviderReturning(sheet, legacyToken, 'req-7e', 'tmpl-7e')
  if (retryAfterPin !== true) fail('Test 7e: the pinned-timestamp retry did not return true: ' + retryAfterPin)
  const afterRetry = await claimRow('split_sheet', sheet)
  if (Date.parse(afterRetry.provider_recorded_at) === Date.parse(PINNED)) {
    ok('Test 7e: provider_recorded_at is preserved by the retry, not re-stamped (pinned to a past instant, so this cannot pass by clock accident)')
  } else {
    fail('Test 7e: provider_recorded_at moved off the pinned value: ' + JSON.stringify({ pinned: PINNED, after: afterRetry.provider_recorded_at }))
  }

  // A retry that omits the template id must not erase the stored one.
  const retryNoTemplate = await recordProviderReturning(sheet, legacyToken, 'req-7e', null)
  if (retryNoTemplate === true) ok('Test 7e: a same-id retry with a NULL template id still returns true')
  else fail('Test 7e: expected true, got: ' + retryNoTemplate)
  const afterNullTemplate = await claimRow('split_sheet', sheet)
  if (afterNullTemplate.provider_template_id === 'tmpl-7e') {
    ok('Test 7e: provider_template_id survives a retry that omits it')
  } else {
    fail('Test 7e: the template id was erased by a retry: ' + JSON.stringify(afterNullTemplate))
  }
}
// Test 7e must-fail set: the widened arm must not become a blanket allow.
{
  // (a) a DIFFERENT provider id is refused and overwrites nothing. Two
  //     provider objects for one claim is a reconciliation case.
  const sheet = await newSheet('approved')
  await newParty(sheet, COLLAB_A, 100)
  const legacyToken = randomUUID()
  if (await claimEsignMint('split_sheet', sheet, INITIATOR, legacyToken) !== 'claimed') fail('Test 7e (must-fail a) setup failed')
  if (await recordProviderReturning(sheet, legacyToken, 'req-7e-first') !== true) fail('Test 7e (must-fail a) setup: first record did not land')

  const other = await recordProviderReturning(sheet, legacyToken, 'req-7e-DIFFERENT')
  if (other === false) ok('Test 7e (must-fail a): a DIFFERENT provider id is refused (returns false)')
  else fail('Test 7e (must-fail a): expected false for a different provider id, got: ' + other)

  const unchanged = await claimRow('split_sheet', sheet)
  if (unchanged.provider_request_id === 'req-7e-first') {
    ok('Test 7e (must-fail a): the originally recorded provider id is NOT overwritten')
  } else {
    fail('Test 7e (must-fail a): the provider id was overwritten: ' + JSON.stringify(unchanged))
  }
}
{
  // (b) a wrong claim_token is still refused -- unchanged from 216, and the
  //     proof that the widened arm did not weaken token matching.
  const sheet = await newSheet('approved')
  await newParty(sheet, COLLAB_A, 100)
  const legacyToken = randomUUID()
  if (await claimEsignMint('split_sheet', sheet, INITIATOR, legacyToken) !== 'claimed') fail('Test 7e (must-fail b) setup failed')
  const wrong = await recordProviderReturning(sheet, randomUUID(), 'req-7e-stranger')
  if (wrong === false) ok('Test 7e (must-fail b): a stranger claim_token is still refused -- unchanged from migration 216')
  else fail('Test 7e (must-fail b): expected false for a wrong token, got: ' + wrong)
}

// ── Test 8 — blanket_agreement is unaffected by every change above ─────
{
  const token1 = randomUUID()
  const claimed1 = await claimEsignMint('blanket_agreement', SOLO_WRITER, SOLO_WRITER, token1)
  if (claimed1 === 'claimed') ok('Test 8: claim_esign_mint still claims a blanket_agreement subject normally')
  else fail('Test 8: expected claimed for a fresh blanket_agreement claim, got: ' + claimed1)

  const row1 = await claimRow('blanket_agreement', SOLO_WRITER)
  if (row1.claim_state === null) ok('Test 8: a freshly claimed blanket_agreement row has claim_state NULL')
  else fail('Test 8: expected NULL claim_state for a blanket_agreement claim, got: ' + JSON.stringify(row1))

  // Abandon it (age past the lease) and reclaim -- 216's own age-based
  // reclaim path, which this revision's new `v_claim.claim_state IS NOT
  // NULL` guard must NEVER block for blanket_agreement, since claim_state
  // never leaves NULL for this instrument kind.
  await backdateClaimedAt('blanket_agreement', SOLO_WRITER, 1)
  const token2 = randomUUID()
  const reclaimed = await claimEsignMint('blanket_agreement', SOLO_WRITER, SOLO_WRITER, token2, 60)
  if (reclaimed === 'claimed') ok('Test 8: an abandoned blanket_agreement claim is still age-reclaimed exactly as migration 216 always did')
  else fail('Test 8: expected the abandoned blanket_agreement claim to be reclaimed, got: ' + reclaimed)

  const row2 = await claimRow('blanket_agreement', SOLO_WRITER)
  if (row2.claim_token === token2 && row2.claim_state === null) {
    ok('Test 8: the reclaimed blanket_agreement row still has claim_state NULL and the new claim_token')
  } else {
    fail('Test 8: the reclaimed row is wrong: ' + JSON.stringify(row2))
  }

  // The backfill statement must never touch this row (instrument_kind
  // scoping, verbatim migration text again).
  await c.query(
    `UPDATE public.esign_mint_claims
        SET claim_state = 'legacy_provider_pending'
      WHERE instrument_kind = 'split_sheet'
        AND claim_state IS NULL`
  )
  const row3 = await claimRow('blanket_agreement', SOLO_WRITER)
  if (row3.claim_state === null) ok('Test 8: the split_sheet-scoped backfill statement never touches a blanket_agreement row')
  else fail('Test 8: the backfill touched a blanket_agreement row: ' + JSON.stringify(row3))

  // release_esign_mint_claim still releases a NULL-state blanket_agreement
  // claim exactly as migration 216 did (the re-declared function's added
  // arm -- claim_state IS DISTINCT FROM 'provider_in_flight' -- is true
  // for NULL, so it never blocks this case).
  const released = await releaseClaim('blanket_agreement', SOLO_WRITER, token2)
  if (released === true) ok('Test 8: release_esign_mint_claim still releases a NULL-state blanket_agreement claim')
  else fail('Test 8: expected release to succeed for a NULL-state blanket_agreement claim, got: ' + released)
}

// ── Test 9 — finalize_mint refuses a prepared-but-never-fenced claim ───
{
  const sheet = await newSheet('approved')
  const pA = await newParty(sheet, COLLAB_A, 100)
  const claimToken = randomUUID()
  const prepared = await prepare(sheet, [pA.id], claimToken)
  if (prepared.outcome !== 'ok') fail('Test 9 setup: prepare_mint did not return ok: ' + JSON.stringify(prepared))
  // record_esign_mint_provider called WITHOUT ever calling
  // begin_provider_mint -- the exact gap the Low finding named: the
  // durable fence was only a route convention, never enforced in the RPC.
  await recordProvider(sheet, claimToken, 'req-test9-unfenced')

  const finalized = await finalize(sheet, claimToken, 'req-test9-unfenced', [pA.id])
  if (finalized.outcome === 'claim_mismatch') ok('Test 9: finalize_mint refuses a prepared-but-never-fenced claim (claim_mismatch)')
  else fail('Test 9: expected claim_mismatch, got: ' + JSON.stringify(finalized))

  const envelopeCount = (await c.query('SELECT count(*)::int AS n FROM public.esign_envelopes WHERE split_sheet_id=$1', [sheet])).rows[0].n
  if (envelopeCount === 0) ok('Test 9: no envelope was written for the unfenced finalize attempt')
  else fail('Test 9: an envelope was written despite the missing fence: ' + envelopeCount)
}
// Test 9 must-succeed partner: the real sequence, including
// begin_provider_mint, succeeds.
{
  const sheet = await newSheet('approved')
  const pA = await newParty(sheet, COLLAB_A, 100)
  const claimToken = randomUUID()
  const prepared = await prepare(sheet, [pA.id], claimToken)
  if (prepared.outcome !== 'ok') fail('Test 9 (must-succeed) setup: prepare_mint did not return ok: ' + JSON.stringify(prepared))
  const began = await beginProviderMint(sheet, claimToken, prepared.fence_token)
  if (began.outcome !== 'ok') fail('Test 9 (must-succeed) setup: begin_provider_mint did not return ok: ' + JSON.stringify(began))
  await recordProvider(sheet, claimToken, 'req-test9-fenced')
  const finalized = await finalize(sheet, claimToken, 'req-test9-fenced', [pA.id])
  if (finalized.outcome === 'ok' && finalized.envelope_id) ok('Test 9 (must-succeed): the real prepare -> begin -> record -> finalize sequence succeeds')
  else fail('Test 9 (must-succeed): expected ok, got: ' + JSON.stringify(finalized))
}

await c.end()

if (failures > 0) {
  console.log(`\n${failures} failure(s).`)
  process.exit(1)
}
console.log('\nAll legacy-cutover-fence probes passed.')
