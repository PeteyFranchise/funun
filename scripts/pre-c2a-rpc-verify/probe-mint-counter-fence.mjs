// The eight required concurrency tests from
// CODEX-RESPONSE-261201-counter-during-mint.md, ruling (D), plus the
// must-succeed partner for the release_esign_mint_claim change. Each
// labelled block below is cited back to the spec test it closes.
//
//   Test 1  counter wins before prepare -- a sheet already countered, and
//           a draft sheet carrying one countered party, both refuse
//           prepare_mint.
//   Test 2  prepare wins, counter arrives before provider start -- the
//           counter is refused (mint_in_progress) and writes nothing.
//   Test 3  abandoned preparation -- an expired, never-started claim is
//           reclaimed by a counter; the stale minter is then fenced out
//           of split_sheet_begin_provider_mint (lease_expired).
//   Test 4  a provider operation outlives the preparation lease -- the
//           counter stays refused even after lease_expires_at has passed,
//           because claim_state='provider_in_flight' fires independently
//           of the lease.
//   Test 5  counter at the provider boundary -- (a) an objection already
//           on a party row is still caught by begin_provider_mint's own
//           defensive check; (b) begin_provider_mint committing first
//           fences a later counter; (c) two real sessions race under the
//           sheet lock and the loser gets 55P03 (lock_timeout), never
//           40P01 (deadlock).
//   Test 6  defensive finalization -- a countered party forces
//           objection_detected out of finalize_mint, writes no envelope,
//           and the claim (with its provider identifiers) survives and is
//           actually reconcilable.
//   Test 7  approval during a mint -- an approval lands, the digest stays
//           unchanged, and the mint still completes end to end.
//   Test 8  approval after a sibling counter -- the reducer defect: the
//           sheet must stay countered, not flip to pending_approval.
//
// Reuses the seeded identities and helper shapes from probe-c1-findings.mjs
// (newSheet / newParty / prepare / recordProvider), extended with an
// approval_token on every party (required for approve_or_counter, which
// resolves the party BY TOKEN and by nothing else) and a
// beginProviderMint() helper for the new sixth RPC.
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
const expIso = () => new Date(Date.now() + 30 * 86400000).toISOString()
let tokenSeq = 0
// approval_token is TEXT (any string); claim_token is UUID and must be a
// real UUID or Postgres raises 22P02 before the RPC body ever runs.
const nextToken = () => `fence-token-${process.pid}-${Date.now()}-${tokenSeq++}`
const nextClaimToken = () => randomUUID()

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

async function newParty(sheetId, collaboratorId, pct, approvalStatus = 'approved') {
  const { rows } = await c.query(
    `INSERT INTO public.split_sheet_parties (split_sheet_id, collaborator_id, name, email, split_percentage, approval_status, approval_token)
     VALUES ($1, $2, 'Party', 'p@example.com', $3, $4, $5) RETURNING id, approval_token`,
    [sheetId, collaboratorId, pct, approvalStatus, nextToken()]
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

/** Mirrors the route's call to migration 216's record_esign_mint_provider()
 * between prepare_mint and finalize_mint. */
async function recordProvider(sheetId, claimToken, requestId, templateId = 'tmpl') {
  await c.query('SELECT public.record_esign_mint_provider($1,$2,$3,$4,$5)', [
    'split_sheet', sheetId, claimToken, requestId, templateId,
  ])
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

/** Backdates a claim's lease (and, optionally, claimed_at) into the past so
 * it reads as abandoned/expired, without going through prepare_mint again.
 * Mirrors probe-c1-findings.mjs's own technique of mutating the row
 * directly to simulate a window the RPCs themselves cannot reach from the
 * outside. */
async function expireLease(sheetId) {
  await c.query(
    `UPDATE public.esign_mint_claims
        SET lease_expires_at = now() - interval '1 hour',
            claimed_at = now() - interval '1 hour'
      WHERE instrument_kind = 'split_sheet' AND subject_id = $1`,
    [sheetId]
  )
}

async function claimRow(sheetId) {
  const { rows } = await c.query(
    `SELECT * FROM public.esign_mint_claims WHERE instrument_kind='split_sheet' AND subject_id=$1`,
    [sheetId]
  )
  return rows[0] ?? null
}

// ── Test 1 — counter wins before prepare ───────────────────────────────
// (a) a sheet already status='countered' refuses prepare_mint.
{
  const sheet = await newSheet('approved')
  const pA = await newParty(sheet, COLLAB_A, 100, 'pending')
  const countered = await counterByToken(pA.approval_token, 40)
  if (countered.outcome !== 'ok') fail('Test 1a setup: counter did not land: ' + JSON.stringify(countered))

  const claimToken = nextClaimToken()
  const prepared = await prepare(sheet, [pA.id], claimToken)
  if (prepared.outcome !== 'ok') ok('Test 1a: prepare_mint refuses a sheet already status=countered (outcome: ' + prepared.outcome + ')')
  else fail('Test 1a: prepare_mint unexpectedly returned ok on a countered sheet')

  const claim = await claimRow(sheet)
  if (claim === null) ok('Test 1a: no claim row was created')
  else fail('Test 1a: a claim row was created despite the countered sheet: ' + JSON.stringify(claim))
}

// (b) a draft sheet carrying one countered PARTY (sheet.status itself
// still 'draft') -- the hole Task 1 closed. The party is set countered
// directly rather than through the counter RPC, because the counter RPC
// itself always writes sheet.status='countered' too -- this case exists
// specifically to prove prepare_mint checks the party rows directly rather
// than trusting the (potentially stale) sheet.status column.
{
  const sheet = await newSheet('draft')
  const pA = await newParty(sheet, COLLAB_A, 60, 'pending')
  const pB = await newParty(sheet, COLLAB_B, 40, 'pending')
  await c.query(`UPDATE public.split_sheet_parties SET approval_status='countered', counter_proposal=15 WHERE id=$1`, [pA.id])

  const claimToken = nextClaimToken()
  const prepared = await prepare(sheet, [pA.id, pB.id], claimToken)
  if (prepared.outcome === 'objection_detected') ok('Test 1b: prepare_mint refuses a draft sheet carrying one countered party (objection_detected)')
  else fail('Test 1b: expected objection_detected, got: ' + JSON.stringify(prepared))

  const claim = await claimRow(sheet)
  if (claim === null) ok('Test 1b: no claim row was created')
  else fail('Test 1b: a claim row was created despite the countered party: ' + JSON.stringify(claim))
}

// ── Test 2 — prepare wins, counter arrives before provider start ──────
{
  const sheet = await newSheet('approved')
  const pA = await newParty(sheet, COLLAB_A, 100, 'pending')
  const claimToken = nextClaimToken()

  const prepared = await prepare(sheet, [pA.id], claimToken)
  if (prepared.outcome !== 'ok') fail('Test 2 setup: prepare_mint did not return ok: ' + JSON.stringify(prepared))

  const countered = await counterByToken(pA.approval_token, 55)
  if (countered.outcome === 'mint_in_progress') ok('Test 2: a counter arriving while the preparation lease is live is refused (mint_in_progress)')
  else fail('Test 2: expected mint_in_progress, got: ' + JSON.stringify(countered))

  // Refused BEFORE any mutation -- a refusal that quietly wrote the
  // counter anyway would pass an outcome-only assertion.
  const party = (await c.query('SELECT approval_status, counter_proposal FROM public.split_sheet_parties WHERE id=$1', [pA.id])).rows[0]
  if (party.approval_status === 'pending' && party.counter_proposal === null) ok('Test 2: the party row is untouched (still pending, counter_proposal NULL)')
  else fail('Test 2: the party row was mutated despite the refusal: ' + JSON.stringify(party))

  const sheetRow = (await c.query('SELECT status FROM public.split_sheets WHERE id=$1', [sheet])).rows[0]
  if (sheetRow.status === 'approved') ok('Test 2: the sheet status is unchanged')
  else fail('Test 2: the sheet status changed despite the refusal: ' + sheetRow.status)
}

// ── Test 3 — abandoned preparation ──────────────────────────────────────
{
  const sheet = await newSheet('approved')
  const pA = await newParty(sheet, COLLAB_A, 100, 'pending')
  const claimToken = nextClaimToken()

  const prepared = await prepare(sheet, [pA.id], claimToken)
  if (prepared.outcome !== 'ok') fail('Test 3 setup: prepare_mint did not return ok: ' + JSON.stringify(prepared))
  // No provider-start transition occurs. Actual lease expires.
  await expireLease(sheet)

  const countered = await counterByToken(pA.approval_token, 70)
  if (countered.outcome === 'ok') ok('Test 3: a counter lands once the actual (persisted) lease has expired, with no reclaim needed')
  else fail('Test 3: expected the counter to land on an abandoned preparation, got: ' + JSON.stringify(countered))

  // The stale minter is fenced: the SAME claim row (not yet reclaimed)
  // still carries the original claim_token/fence_token, and its lease is
  // expired, so begin_provider_mint must refuse it rather than let the
  // abandoned minter proceed to the provider call.
  const refused = await beginProviderMint(sheet, claimToken, prepared.fence_token)
  if (refused.outcome === 'lease_expired') ok('Test 3: the stale minter is fenced out of begin_provider_mint (lease_expired)')
  else fail('Test 3: expected lease_expired for the stale minter, got: ' + JSON.stringify(refused))
}

// ── Test 4 — provider operation outlives the preparation lease ────────
{
  const sheet = await newSheet('approved')
  const pA = await newParty(sheet, COLLAB_A, 100, 'pending')
  const claimToken = nextClaimToken()

  const prepared = await prepare(sheet, [pA.id], claimToken)
  if (prepared.outcome !== 'ok') fail('Test 4 setup: prepare_mint did not return ok: ' + JSON.stringify(prepared))

  const began = await beginProviderMint(sheet, claimToken, prepared.fence_token)
  if (began.outcome !== 'ok') fail('Test 4 setup: begin_provider_mint did not return ok: ' + JSON.stringify(began))

  // The original preparation lease expires AFTER the provider operation
  // has already started.
  await c.query(`UPDATE public.esign_mint_claims SET lease_expires_at = now() - interval '1 hour' WHERE instrument_kind='split_sheet' AND subject_id=$1`, [sheet])

  const countered = await counterByToken(pA.approval_token, 33)
  if (countered.outcome === 'mint_in_progress') {
    ok('Test 4: the counter stays refused (mint_in_progress) even though the preparation lease has expired -- this is the single most important assertion in this file, proving the provider_in_flight arm fires independently of the lease')
  } else {
    fail('Test 4: expected mint_in_progress despite the expired lease, got: ' + JSON.stringify(countered))
  }
}

// ── Test 5 — counter attempts at the provider boundary ────────────────
// (a) an objection already on a party row is still caught by
// begin_provider_mint's own defensive check -- written at the data level
// (as probe-c1-findings.mjs does for its own race simulations) because the
// counter RPC's own mint-in-progress refusal makes it impossible for a
// counter to land through that RPC while the SAME claim's lease is live;
// this proves begin_provider_mint does not blindly trust that invariant
// and checks the party rows itself too.
{
  const sheet = await newSheet('approved')
  const pA = await newParty(sheet, COLLAB_A, 100, 'pending')
  const claimToken = nextClaimToken()

  const prepared = await prepare(sheet, [pA.id], claimToken)
  if (prepared.outcome !== 'ok') fail('Test 5a setup: prepare_mint did not return ok: ' + JSON.stringify(prepared))

  await c.query(`UPDATE public.split_sheet_parties SET approval_status='countered', counter_proposal=20 WHERE id=$1`, [pA.id])

  const refused = await beginProviderMint(sheet, claimToken, prepared.fence_token)
  if (refused.outcome === 'objection_detected') ok('Test 5a: begin_provider_mint refuses when a party row already reads countered (objection_detected)')
  else fail('Test 5a: expected objection_detected, got: ' + JSON.stringify(refused))
}

// (b) begin_provider_mint commits first, then the counter refuses.
{
  const sheet = await newSheet('approved')
  const pA = await newParty(sheet, COLLAB_A, 100, 'pending')
  const claimToken = nextClaimToken()

  const prepared = await prepare(sheet, [pA.id], claimToken)
  if (prepared.outcome !== 'ok') fail('Test 5b setup: prepare_mint did not return ok: ' + JSON.stringify(prepared))

  const began = await beginProviderMint(sheet, claimToken, prepared.fence_token)
  if (began.outcome !== 'ok') fail('Test 5b setup: begin_provider_mint did not return ok: ' + JSON.stringify(began))

  const countered = await counterByToken(pA.approval_token, 44)
  if (countered.outcome === 'mint_in_progress') ok('Test 5b: a counter after begin_provider_mint has already committed is refused (mint_in_progress)')
  else fail('Test 5b: expected mint_in_progress, got: ' + JSON.stringify(countered))
}

// (c) true concurrency: session A holds the sheet lock inside an open
// begin_provider_mint call (no COMMIT yet); session B's counter must BLOCK
// and then lose cleanly on the functions' own SET LOCAL lock_timeout =
// '3s' -- asserting the error code is 55P03 (lock_not_available) and
// explicitly NOT 40P01 (deadlock), because a deadlock here would mean the
// shared lock order between these functions broke.
{
  const sheet = await newSheet('approved')
  const pA = await newParty(sheet, COLLAB_A, 100, 'pending')
  const claimToken = nextClaimToken()

  const prepared = await prepare(sheet, [pA.id], claimToken)
  if (prepared.outcome !== 'ok') fail('Test 5c setup: prepare_mint did not return ok: ' + JSON.stringify(prepared))

  const sessionA = new Client({ host: PGHOST, port: PGPORT, user: 'postgres', database: PGDATABASE })
  const sessionB = new Client({ host: PGHOST, port: PGPORT, user: 'postgres', database: PGDATABASE })
  await sessionA.connect()
  await sessionB.connect()

  try {
    await sessionA.query('BEGIN')
    const began = (await sessionA.query(
      'SELECT * FROM public.split_sheet_begin_provider_mint($1,$2,$3,$4)',
      [sheet, INITIATOR, claimToken, prepared.fence_token]
    )).rows[0]
    if (began.outcome !== 'ok') fail('Test 5c setup: begin_provider_mint (session A, uncommitted) did not return ok: ' + JSON.stringify(began))

    // Session-level safety net, NOT the thing under test. The functions'
    // own `SET LOCAL lock_timeout = '3s'` is what is actually being
    // verified here, and in the healthy case it fires first (3s < 10s) so
    // this statement_timeout never trips. It exists only so that if that
    // guard regresses -- is removed from the function body, or a future
    // edit drops the SET LOCAL -- session B blocks on the open row lock
    // FOREVER instead of returning an error, and this test would hang
    // rather than fail (the exact H-3 defect this probe closes). A bounded
    // 57014 is a distinguishable, fast FAIL; an unbounded hang is a CI
    // timeout that reads as flakiness and never names the cause.
    await sessionB.query("SET statement_timeout = '10s'")

    let caught = null
    const startedAt = Date.now()
    try {
      await sessionB.query(
        `SELECT * FROM public.split_sheet_approve_or_counter($1,'counter',$2)`,
        [pA.approval_token, 60]
      )
      fail("Test 5c: session B's counter unexpectedly succeeded while session A held the sheet lock uncommitted")
    } catch (e) {
      caught = e
    }
    const elapsedMs = Date.now() - startedAt

    if (caught && caught.code === '55P03') {
      ok(`Test 5c: session B's counter blocks on the still-open session A and then loses cleanly on lock_timeout (55P03) after ${elapsedMs}ms`)
    } else if (caught && caught.code === '57014') {
      fail(`Test 5c: session B's counter hit the statement_timeout safety net (57014) after ${elapsedMs}ms instead of the function's own lock_timeout (55P03) -- the function's SET LOCAL lock_timeout is missing or no longer fires, so without this safety net the test would have hung forever rather than failed`)
    } else if (caught && caught.code === '40P01') {
      fail(`Test 5c: session B's counter raised a DEADLOCK (40P01) after ${elapsedMs}ms -- the shared lock order between these functions is broken`)
    } else {
      fail(`Test 5c: expected error code 55P03, got: ${JSON.stringify(caught && { code: caught.code, message: caught.message })} after ${elapsedMs}ms`)
    }

    await sessionA.query('COMMIT')
  } finally {
    await sessionA.end()
    await sessionB.end()
  }
}

// ── Test 6 — defensive finalization ─────────────────────────────────────
{
  const sheet = await newSheet('approved')
  const pA = await newParty(sheet, COLLAB_A, 100, 'pending')
  const claimToken = nextClaimToken()
  const reqId = 'req-test6-' + claimToken

  const prepared = await prepare(sheet, [pA.id], claimToken)
  if (prepared.outcome !== 'ok') fail('Test 6 setup: prepare_mint did not return ok: ' + JSON.stringify(prepared))
  // begin_provider_mint, required 2026-12-03 so finalize_mint's
  // claim_state='provider_in_flight' requirement (closing the Low finding)
  // does not refuse this test before it ever reaches the objection gate --
  // mirrors the real route, which always calls this before DocuSeal.
  const beganTest6 = await beginProviderMint(sheet, claimToken, prepared.fence_token)
  if (beganTest6.outcome !== 'ok') fail('Test 6 setup: begin_provider_mint did not return ok: ' + JSON.stringify(beganTest6))
  await recordProvider(sheet, claimToken, reqId)

  // Force a countered party state AFTER prepare and AFTER the provider
  // request has already been recorded -- the exact "billed, then
  // objected" ordering the ruling's measurement found.
  await c.query(`UPDATE public.split_sheet_parties SET approval_status='countered', counter_proposal=25 WHERE id=$1`, [pA.id])

  const signers = JSON.stringify([{ party_id: pA.id, docuseal_submitter_id: 'sub-a', signer_slug: 'slug-a' }])
  const finalized = (await c.query(
    'SELECT * FROM public.split_sheet_finalize_mint($1,$2,$3,$4,$5,$6,$7)',
    [sheet, claimToken, reqId, 'tmpl', signers, false, expIso()]
  )).rows[0]
  if (finalized.outcome === 'objection_detected') ok('Test 6: finalize_mint refuses a countered party with objection_detected')
  else fail('Test 6: expected objection_detected, got: ' + JSON.stringify(finalized))

  const envelopeCount = (await c.query('SELECT count(*)::int AS n FROM public.esign_envelopes WHERE split_sheet_id=$1', [sheet])).rows[0].n
  if (envelopeCount === 0) ok('Test 6: no envelope was inserted')
  else fail('Test 6: an envelope was inserted despite the objection: ' + envelopeCount)

  const sheetRow = (await c.query('SELECT status FROM public.split_sheets WHERE id=$1', [sheet])).rows[0]
  if (sheetRow.status !== 'esign_pending') ok('Test 6: the sheet was not overwritten to esign_pending (stays ' + sheetRow.status + ')')
  else fail('Test 6: the sheet was overwritten to esign_pending despite the objection')

  const claim = await claimRow(sheet)
  if (claim && claim.provider_request_id === reqId && claim.provider_template_id === 'tmpl') {
    ok('Test 6: the claim row survives with its provider_request_id and provider_template_id intact')
  } else {
    fail('Test 6: expected the claim row to survive with its provider identifiers intact, got: ' + JSON.stringify(claim))
  }

  // Prove the surviving information is actually USABLE for reconciliation,
  // not merely present: complete (reconcile) the claim using the exact
  // provider identifiers it preserved, mirroring what a reconciliation
  // worker or operator would do after voiding or confirming the DocuSeal
  // object out-of-band.
  const { rows: reconcileRows } = await c.query(
    'SELECT public.complete_esign_mint_claim($1,$2,$3,$4) AS completed',
    ['split_sheet', sheet, claimToken, reqId]
  )
  if (reconcileRows[0].completed === true) ok('Test 6: the preserved provider identifiers are usable -- complete_esign_mint_claim reconciles the claim using exactly what finalize_mint left behind')
  else fail('Test 6: complete_esign_mint_claim could not reconcile the claim using the preserved identifiers')

  const claimAfter = await claimRow(sheet)
  if (claimAfter === null) ok('Test 6: the claim row is gone after reconciliation')
  else fail('Test 6: the claim row still exists after reconciliation: ' + JSON.stringify(claimAfter))
}

// ── Test 7 — approval during a mint ─────────────────────────────────────
{
  const sheet = await newSheet('approved')
  const pA = await newParty(sheet, COLLAB_A, 100, 'pending')
  const claimToken = nextClaimToken()

  const prepared = await prepare(sheet, [pA.id], claimToken)
  if (prepared.outcome !== 'ok') fail('Test 7 setup: prepare_mint did not return ok: ' + JSON.stringify(prepared))

  const approved = await approveByToken(pA.approval_token)
  if (approved.outcome === 'ok' && approved.party_transitioned === true) {
    ok('Test 7: an approval lands during a live mint (outcome ok, party_transitioned true)')
  } else {
    fail('Test 7: expected ok with party_transitioned true, got: ' + JSON.stringify(approved))
  }

  // No document facts change: begin_provider_mint recomputes the digest
  // and must still see it as matching what prepare_mint locked in. If the
  // approval had moved the digest, this would return snapshot_stale
  // instead of ok.
  const began = await beginProviderMint(sheet, claimToken, prepared.fence_token)
  if (began.outcome === 'ok') ok('Test 7: the recomputed digest is unchanged by the approval (begin_provider_mint still returns ok)')
  else fail('Test 7: expected ok (digest unchanged), got: ' + JSON.stringify(began))

  await recordProvider(sheet, claimToken, 'req-test7')
  const signers = JSON.stringify([{ party_id: pA.id, docuseal_submitter_id: 'sub-a', signer_slug: 'slug-a' }])
  const finalized = (await c.query(
    'SELECT * FROM public.split_sheet_finalize_mint($1,$2,$3,$4,$5,$6,$7)',
    [sheet, claimToken, 'req-test7', 'tmpl', signers, false, expIso()]
  )).rows[0]
  if (finalized.outcome === 'ok' && finalized.envelope_id) ok('Test 7: finalize_mint still succeeds after an approval landed mid-mint')
  else fail('Test 7: expected finalize_mint to succeed, got: ' + JSON.stringify(finalized))

  const party = (await c.query('SELECT approval_status, approved_at FROM public.split_sheet_parties WHERE id=$1', [pA.id])).rows[0]
  if (party.approval_status === 'approved' && party.approved_at !== null) ok('Test 7: the party row is approved with a non-null approved_at')
  else fail('Test 7: expected an approved party with a non-null approved_at, got: ' + JSON.stringify(party))
}

// ── Test 8 — approval after a sibling counter (the reducer defect) ─────
{
  const sheet = await newSheet('approved')
  const pA = await newParty(sheet, COLLAB_A, 60, 'pending')
  const pB = await newParty(sheet, COLLAB_B, 40, 'pending')

  const countered = await counterByToken(pA.approval_token, 70)
  if (countered.outcome !== 'ok') fail('Test 8 setup: the counter did not land: ' + JSON.stringify(countered))

  const approved = await approveByToken(pB.approval_token)
  if (approved.outcome !== 'ok') fail('Test 8 setup: the sibling approval did not land: ' + JSON.stringify(approved))

  if (approved.sheet_status === 'countered') ok('Test 8: approve_or_counter itself reports sheet_status=countered immediately after the sibling approval')
  else fail('Test 8: expected sheet_status=countered from the approval call, got: ' + approved.sheet_status)

  const sheetRow = (await c.query('SELECT status FROM public.split_sheets WHERE id=$1', [sheet])).rows[0]
  if (sheetRow.status === 'countered') ok('Test 8: the sheet remains countered after a sibling approval (reducer precedence holds)')
  else fail('Test 8: the sheet flipped away from countered after a sibling approval: ' + sheetRow.status)

  const partyA = (await c.query('SELECT approval_status, counter_proposal FROM public.split_sheet_parties WHERE id=$1', [pA.id])).rows[0]
  if (partyA.approval_status === 'countered' && Number(partyA.counter_proposal) === 70) ok('Test 8: party A still reads countered with its original counter_proposal')
  else fail("Test 8: party A's row changed: " + JSON.stringify(partyA))

  const partyB = (await c.query('SELECT approval_status FROM public.split_sheet_parties WHERE id=$1', [pB.id])).rows[0]
  if (partyB.approval_status === 'approved') ok('Test 8: party B reads approved')
  else fail("Test 8: party B's row is not approved: " + JSON.stringify(partyB))
}

// ── release_esign_mint_claim: must-fail / must-succeed pair ────────────
// A file asserting only refusals passes just as well over a function that
// refuses everything, so this pairs the new provider_in_flight refusal
// with the pre-existing release behaviour it must not have broken.
{
  // Must-fail half: a provider_in_flight claim cannot be released.
  const sheet = await newSheet('approved')
  const pA = await newParty(sheet, COLLAB_A, 100, 'pending')
  const claimToken = nextClaimToken()
  const prepared = await prepare(sheet, [pA.id], claimToken)
  if (prepared.outcome !== 'ok') fail('release pair setup: prepare_mint did not return ok: ' + JSON.stringify(prepared))
  const began = await beginProviderMint(sheet, claimToken, prepared.fence_token)
  if (began.outcome !== 'ok') fail('release pair setup: begin_provider_mint did not return ok: ' + JSON.stringify(began))

  const { rows: releaseRows } = await c.query(
    'SELECT public.release_esign_mint_claim($1,$2,$3) AS released',
    ['split_sheet', sheet, claimToken]
  )
  if (releaseRows[0].released === false) ok('release pair: a provider_in_flight claim is refused release (returns false)')
  else fail('release pair: a provider_in_flight claim was released -- expected false')

  const claimStillThere = await claimRow(sheet)
  if (claimStillThere !== null) ok('release pair: the provider_in_flight claim row survives the refused release')
  else fail('release pair: the claim row is gone after a refused release -- it should survive')
}
{
  // Must-succeed half: a 'prepared' claim with no provider id still
  // releases exactly as migration 216's original behaviour did.
  const sheet = await newSheet('approved')
  const pA = await newParty(sheet, COLLAB_A, 100, 'pending')
  const claimToken = nextClaimToken()
  const prepared = await prepare(sheet, [pA.id], claimToken)
  if (prepared.outcome !== 'ok') fail('release pair setup: prepare_mint did not return ok: ' + JSON.stringify(prepared))

  const { rows: releaseRows } = await c.query(
    'SELECT public.release_esign_mint_claim($1,$2,$3) AS released',
    ['split_sheet', sheet, claimToken]
  )
  if (releaseRows[0].released === true) ok('release pair: a prepared claim with no provider id still releases (returns true)')
  else fail('release pair: a releasable prepared claim was refused -- expected true')

  const claimGone = await claimRow(sheet)
  if (claimGone === null) ok('release pair: the claim row is gone after a successful release')
  else fail('release pair: the claim row survives a successful release: ' + JSON.stringify(claimGone))
}

await c.end()

if (failures > 0) {
  console.log(`\n${failures} failure(s).`)
  process.exit(1)
}
console.log('\nAll mint-counter-fence probes passed.')
