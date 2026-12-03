// Closes the five ESCAPED refusal sites in
// public.split_sheet_begin_provider_mint -- the function that stands
// between a counter and an irreversible DocuSeal charge. A 2026-12-03
// mutation sweep over all 48 refusal sites in migration 255 disarmed each
// of these five (replacing its `RETURN QUERY SELECT '<outcome>' ...;` and
// the bare `RETURN;` after it with `NULL; -- MUTANT`, so the condition
// still evaluates but the function falls through instead of refusing) and
// the whole harness still exited 0. Every guard was present and correct:
// this was a COVERAGE gap, and a guard no probe notices is one a later
// edit can delete silently.
//
//   G1  not_found        -- a phantom sheet id must refuse, invent no
//                          claim, and leave a real sheet's live claim
//                          alone. Disarmed, the function falls through to
//                          the forbidden arm with a NULL sheet.
//   G2  forbidden        -- a non-initiator holding BOTH valid tokens must
//                          refuse. Disarmed, the function transitions the
//                          claim to provider_in_flight for a stranger,
//                          i.e. authorises a charge on someone else's
//                          sheet.
//   G3  fence_lost       -- the SUPERSEDED minter. prepare_mint increments
//                          fence_token on every reclaim, so a minter who
//                          read the earlier value must not proceed to the
//                          provider call. Covered in the shape that
//                          actually reaches this guard (a reclaim that
//                          reuses the SAME claim_token, so the earlier
//                          claim_mismatch arm cannot mask it) plus a
//                          forged higher token; the legitimate current
//                          token still passes.
//   G4  snapshot_stale   -- the document's represented terms changed after
//                          prepare locked the digest (a sheet rename, and
//                          separately a split_percentage edit, which is
//                          the money fact). Disarmed, the charge is
//                          authorised for a document that no longer
//                          matches the sheet.
//   G5  signer_mismatch  -- the stored required signer set no longer equals
//                          the locked party set. Disarmed, the charge is
//                          authorised against a signer set prepare never
//                          validated. G5b documents the guard ORDER: a
//                          real party-set change is caught one guard
//                          earlier, by the digest.
//
// WHAT "NO PROVIDER CALL" MEANS HERE. The provider is HTTP and this
// harness is SQL, so there is no DocuSeal call to observe. The durable
// evidence the route depends on is this function's own transition: the
// route calls it immediately before its first charge-capable DocuSeal
// call, so a claim still reading claim_state='prepared' with
// provider_in_flight_at IS NULL and provider_request_id IS NULL is proof
// that no charge was ever authorised. Every refusal below asserts that,
// AND that the claim row is otherwise byte-identical (full to_jsonb
// comparison -- claim_token, fence_token, agreement_digest,
// required_party_ids, the lease, every timestamp), AND that no envelope
// exists. An outcome-string assertion alone would pass over an RPC that
// refused everything, which is the failure mode this repo keeps hitting.
//
// Every must-fail case below has a must-succeed partner that differs in
// exactly the one fact the guard tests, so a refusal cannot be green for a
// trivial reason (wrong argument order, a dead sheet, a function that
// refuses everything).
//
// TIMESTAMPS. Claim stamps are deliberately backdated to 2020-01-01 before
// each refusal rather than compared against a wall clock read moments
// earlier: an earlier probe on this harness compared before/after now()
// and passed vacuously because two RPC calls can land in the same now()
// tick. No now() can coincidentally equal 2020-01-01.
import { Client } from 'pg'
import { randomUUID } from 'node:crypto'

const PGHOST = process.env.PGHOST ?? '/private/tmp/pgtest'
const PGPORT = Number(process.env.PGPORT ?? 54329)
const PGDATABASE = process.env.PGDATABASE ?? 'preC2aTest'

const c = new Client({ host: PGHOST, port: PGPORT, user: 'postgres', database: PGDATABASE })
await c.connect()

const INITIATOR = '11111111-1111-1111-1111-111111111111'
// A REAL auth.users row (baseline.sql seeds three) that is not the
// initiator of anything this file creates -- the G2 stranger.
const OTHER_USER = '22222222-2222-2222-2222-222222222222'
const COLLAB_A = 'aaaaaaaa-0000-0000-0000-000000000003'
const COLLAB_B = 'aaaaaaaa-0000-0000-0000-000000000004'

// See TIMESTAMPS in the header.
const ANCIENT = '2020-01-01T00:00:00+00:00'
const ANCIENT_LEASE = '2019-06-01T00:00:00+00:00'

let failures = 0
function ok(msg) { console.log('OK    ' + msg) }
function fail(msg) { console.log('FAIL  ' + msg); failures++ }

// BIGINT arrives from node-postgres as a string; compare as strings so a
// '1' vs 1 mismatch can never read as a difference that is not there.
const fence = (v) => (v === null || v === undefined ? v : String(v))

const createdSheets = []

async function newSheet(status = 'approved') {
  const { rows } = await c.query(
    `INSERT INTO public.split_sheets (initiator_user_id, song_name, status) VALUES ($1,'Song',$2) RETURNING id`,
    [INITIATOR, status]
  )
  createdSheets.push(rows[0].id)
  return rows[0].id
}

let tokenSeq = 0
const nextApprovalToken = () => `begin-mint-guard-token-${process.pid}-${Date.now()}-${tokenSeq++}`

async function newParty(sheetId, collaboratorId, pct, approvalStatus = 'approved') {
  const { rows } = await c.query(
    `INSERT INTO public.split_sheet_parties (split_sheet_id, collaborator_id, name, email, split_percentage, approval_status, approval_token)
     VALUES ($1,$2,'Party','p@example.com',$3,$4,$5) RETURNING id`,
    [sheetId, collaboratorId, pct, approvalStatus, nextApprovalToken()]
  )
  return rows[0].id
}

async function prepare(sheetId, partyIds, claimToken, actor = INITIATOR) {
  const snapshot = JSON.stringify(partyIds.map(id => ({ partyId: id, identity: {} })))
  return (await c.query(
    'SELECT * FROM public.split_sheet_prepare_mint($1,$2,$3,$4,$5)',
    [sheetId, actor, claimToken, snapshot, 900]
  )).rows[0]
}

/** The call the route makes immediately before its first charge-capable
 * DocuSeal call. Returns { row } or { error } -- a disarmed guard can make
 * this function RAISE instead of refusing (the CAS arm fires when the
 * fall-through UPDATE matches zero rows), and an uncaught throw here would
 * report as a crash rather than as THIS file's named probe failing. */
async function begin(sheetId, claimToken, fenceToken, actor = INITIATOR) {
  try {
    const { rows } = await c.query(
      'SELECT * FROM public.split_sheet_begin_provider_mint($1,$2,$3,$4)',
      [sheetId, actor, claimToken, fenceToken]
    )
    return { row: rows[0] }
  } catch (e) {
    return { error: { code: e.code, message: e.message } }
  }
}

async function claimJson(sheetId) {
  const { rows } = await c.query(
    `SELECT to_jsonb(t) AS row FROM public.esign_mint_claims t
      WHERE t.instrument_kind='split_sheet' AND t.subject_id=$1`,
    [sheetId]
  )
  return rows[0]?.row ?? null
}

async function claimCount() {
  return (await c.query('SELECT count(*)::int AS n FROM public.esign_mint_claims')).rows[0].n
}

async function envelopeCount(sheetId) {
  return (await c.query('SELECT count(*)::int AS n FROM public.esign_envelopes WHERE split_sheet_id=$1', [sheetId])).rows[0].n
}

async function partyIds(sheetId) {
  const { rows } = await c.query('SELECT id FROM public.split_sheet_parties WHERE split_sheet_id=$1 ORDER BY id', [sheetId])
  return rows.map(r => r.id)
}

/** Backdates every stamp on the claim that a fall-through could re-write,
 * so a re-stamp cannot hide inside the same now() tick. Touches no column
 * any guard reads for its decision (the lease is set separately, below). */
async function backdateClaimStamps(sheetId) {
  await c.query(
    `UPDATE public.esign_mint_claims SET claimed_at=$2::timestamptz, prepared_at=$2::timestamptz
      WHERE instrument_kind='split_sheet' AND subject_id=$1`,
    [sheetId, ANCIENT]
  )
}

/** Expires the preparation lease so prepare_mint's stale-reclaim branch
 * (the fence_token increment) is reachable -- the RPCs cannot reach this
 * window from outside, exactly as probe-mint-counter-fence.mjs does. */
async function expireLease(sheetId) {
  await c.query(
    `UPDATE public.esign_mint_claims SET lease_expires_at=$2::timestamptz
      WHERE instrument_kind='split_sheet' AND subject_id=$1`,
    [sheetId, ANCIENT_LEASE]
  )
}

/** The "otherwise untouched" assertion: the WHOLE claim row, not a chosen
 * column. Names every differing key so a failure says what moved. */
function sameClaimRow(label, before, after) {
  if (before === null || after === null) {
    fail(`${label}: claim row vanished or appeared (before=${JSON.stringify(before)}, after=${JSON.stringify(after)})`)
    return
  }
  const keys = [...new Set([...Object.keys(before), ...Object.keys(after)])].sort()
  const moved = keys.filter(k => JSON.stringify(before[k]) !== JSON.stringify(after[k]))
  if (moved.length === 0) ok(`${label}: the claim row is byte-identical across the refusal (all ${keys.length} columns)`)
  else fail(`${label}: the claim row was mutated by a refusal -- ${moved.map(k => `${k}: ${JSON.stringify(before[k])} -> ${JSON.stringify(after[k])}`).join('; ')}`)
}

/** The charge-prevention assertion, stated once: no transition happened. */
function assertNoTransition(label, row) {
  if (row === null) { fail(`${label}: no claim row to check`); return }
  const problems = []
  if (row.claim_state !== 'prepared') problems.push(`claim_state=${JSON.stringify(row.claim_state)}`)
  if (row.provider_in_flight_at !== null) problems.push(`provider_in_flight_at=${JSON.stringify(row.provider_in_flight_at)}`)
  if (row.provider_request_id !== null) problems.push(`provider_request_id=${JSON.stringify(row.provider_request_id)}`)
  if (problems.length === 0) ok(`${label}: NO transition to provider_in_flight (claim_state still prepared, provider_in_flight_at and provider_request_id still NULL)`)
  else fail(`${label}: the claim crossed the charge boundary -- ${problems.join(', ')}`)
}

async function assertNoEnvelope(label, sheetId) {
  const n = await envelopeCount(sheetId)
  if (n === 0) ok(`${label}: no envelope exists for this sheet`)
  else fail(`${label}: ${n} envelope row(s) exist despite the refusal`)
}

/** Shared setup: an approved sheet with one approved party, prepared, with
 * its stamps backdated. Returns everything the guards need. */
async function preparedSheet() {
  const sheet = await newSheet('approved')
  const pA = await newParty(sheet, COLLAB_A, 100)
  const claimToken = randomUUID()
  const prepared = await prepare(sheet, [pA], claimToken)
  if (prepared.outcome !== 'ok') fail('setup: prepare_mint did not return ok: ' + JSON.stringify(prepared))
  await backdateClaimStamps(sheet)
  return { sheet, pA, claimToken, fenceToken: prepared.fence_token, digest: prepared.agreement_digest }
}

// ── G1 — not_found: a phantom sheet id ─────────────────────────────────
// The must-fail case deliberately carries a REAL, live claim's token and
// fence (sheet B's), so the only thing wrong with it is the sheet id. A
// disarmed guard falls through to the forbidden arm with a NULL sheet row
// (NULL IS DISTINCT FROM the actor), which this block's outcome assertion
// catches; the state assertions catch anything worse.
{
  const b = await preparedSheet()
  const phantom = randomUUID()

  const beforeB = await claimJson(b.sheet)
  const beforeCount = await claimCount()

  const { row, error } = await begin(phantom, b.claimToken, b.fenceToken)
  if (error) fail('G1 not_found: the call raised instead of refusing: ' + JSON.stringify(error))
  else if (row.outcome === 'not_found') ok('G1 not_found: a phantom sheet id is refused (not_found)')
  else fail('G1 not_found: expected not_found, got: ' + JSON.stringify(row))

  if (row && row.sheet_id === null && row.claim_state === null && row.fence_token === null) {
    ok('G1 not_found: the refusal discloses nothing (sheet_id, claim_state and fence_token all NULL)')
  } else if (row) {
    fail('G1 not_found: expected an all-NULL payload beside the outcome, got: ' + JSON.stringify(row))
  }

  const afterCount = await claimCount()
  if (afterCount === beforeCount) ok('G1 not_found: no claim row was invented (table count unchanged at ' + afterCount + ')')
  else fail(`G1 not_found: the claim table grew from ${beforeCount} to ${afterCount}`)

  const phantomClaim = await claimJson(phantom)
  if (phantomClaim === null) ok('G1 not_found: no claim exists for the phantom subject id')
  else fail('G1 not_found: a claim was created for a sheet that does not exist: ' + JSON.stringify(phantomClaim))

  sameClaimRow('G1 not_found', beforeB, await claimJson(b.sheet))
  assertNoTransition('G1 not_found', await claimJson(b.sheet))
  await assertNoEnvelope('G1 not_found', b.sheet)
}
// G1 must-succeed partner: the SAME arguments with the real sheet id
// transition normally -- so not_found was about the sheet, not about a
// bad token, a bad fence, a wrong argument order or a dead RPC.
{
  const b = await preparedSheet()
  const { row, error } = await begin(b.sheet, b.claimToken, b.fenceToken)
  if (error) fail('G1 (must-succeed): the call raised: ' + JSON.stringify(error))
  else if (row.outcome === 'ok' && row.claim_state === 'provider_in_flight') ok('G1 (must-succeed): the same call against the real sheet id returns ok and reports provider_in_flight')
  else fail('G1 (must-succeed): expected ok, got: ' + JSON.stringify(row))

  const after = await claimJson(b.sheet)
  // prepared_at comes back rendered in the session time zone, so compare
  // instants rather than text -- the point is only that the deliberately
  // backdated 2020 value survived, which no now() could produce.
  if (after.claim_state === 'provider_in_flight' && after.provider_in_flight_at !== null && Date.parse(after.prepared_at) === Date.parse(ANCIENT)) {
    ok('G1 (must-succeed): the claim really transitioned (provider_in_flight stamped, prepared_at left at its backdated value)')
  } else {
    fail('G1 (must-succeed): the claim did not transition as expected: ' + JSON.stringify(after))
  }
}

// ── G2 — forbidden: a stranger holding BOTH valid tokens ───────────────
// Disarmed, this is the worst of the five: every later check passes (the
// tokens ARE the live ones, the lease is live, nothing is countered, the
// digest and signer set match), so the fall-through UPDATE succeeds and a
// non-initiator authorises a DocuSeal charge on someone else's sheet.
{
  const s = await preparedSheet()
  const before = await claimJson(s.sheet)

  const { row, error } = await begin(s.sheet, s.claimToken, s.fenceToken, OTHER_USER)
  if (error) fail('G2 forbidden: the call raised instead of refusing: ' + JSON.stringify(error))
  else if (row.outcome === 'forbidden') ok('G2 forbidden: a non-initiator holding both valid tokens is refused (forbidden)')
  else fail('G2 forbidden: expected forbidden, got: ' + JSON.stringify(row))

  if (row && row.claim_state === null && row.fence_token === null && row.lease_expires_at === null) {
    ok('G2 forbidden: the refusal leaks no claim state to the stranger (claim_state, fence_token, lease_expires_at all NULL)')
  } else if (row) {
    fail('G2 forbidden: claim state was disclosed to a non-initiator: ' + JSON.stringify(row))
  }

  sameClaimRow('G2 forbidden', before, await claimJson(s.sheet))
  assertNoTransition('G2 forbidden', await claimJson(s.sheet))
  await assertNoEnvelope('G2 forbidden', s.sheet)
}
// G2 must-succeed partner: the real initiator, same sheet, same tokens.
{
  const s = await preparedSheet()
  const refused = await begin(s.sheet, s.claimToken, s.fenceToken, OTHER_USER)
  if (refused.row?.outcome !== 'forbidden') fail('G2 (must-succeed) setup: expected the stranger to be refused first, got: ' + JSON.stringify(refused))

  const { row, error } = await begin(s.sheet, s.claimToken, s.fenceToken, INITIATOR)
  if (error) fail('G2 (must-succeed): the call raised: ' + JSON.stringify(error))
  else if (row.outcome === 'ok') ok('G2 (must-succeed): the initiator still transitions the very claim the stranger could not')
  else fail('G2 (must-succeed): expected ok, got: ' + JSON.stringify(row))

  const after = await claimJson(s.sheet)
  if (after.claim_state === 'provider_in_flight' && fence(after.fence_token) === fence(s.fenceToken) && after.claim_token === s.claimToken) {
    ok('G2 (must-succeed): the transition preserved both identifiers (claim_token and fence_token unchanged)')
  } else {
    fail('G2 (must-succeed): identifiers moved during the transition: ' + JSON.stringify(after))
  }
}

// ── G3 — fence_lost: the SUPERSEDED minter ─────────────────────────────
// Reached in the only shape that isolates this guard. prepare_mint's
// stale-reclaim branch rewrites claim_token AND increments fence_token, so
// a reclaim by a DIFFERENT token is already stopped one guard earlier, by
// claim_mismatch (covered by probe-legacy-cutover-fence.mjs Test 3). A
// reclaim that REUSES the same claim token -- a route retry with a
// deterministic token -- leaves claim_token matching and the fence as the
// only thing that discriminates, which is exactly the scope the
// fence_token column comment claims for it: "it discriminates WITHIN one
// claim row's lifetime".
{
  const sheet = await newSheet('approved')
  const pA = await newParty(sheet, COLLAB_A, 100)
  const claimToken = randomUUID()

  const first = await prepare(sheet, [pA], claimToken)
  if (first.outcome !== 'ok') fail('G3 setup: first prepare_mint did not return ok: ' + JSON.stringify(first))
  if (fence(first.fence_token) !== '1') fail('G3 setup: expected fence_token 1 on insert, got: ' + JSON.stringify(first.fence_token))

  await expireLease(sheet)
  const second = await prepare(sheet, [pA], claimToken)
  if (second.outcome !== 'ok') fail('G3 setup: the reclaim did not return ok: ' + JSON.stringify(second))
  if (fence(second.fence_token) !== '2') fail('G3 setup: expected the reclaim to increment fence_token to 2, got: ' + JSON.stringify(second.fence_token))
  await backdateClaimStamps(sheet)

  const before = await claimJson(sheet)
  if (before.claim_token !== claimToken) fail('G3 setup: the reclaim was expected to keep the same claim_token: ' + JSON.stringify(before.claim_token))

  // The superseded minter: it read fence 1 before the reclaim and is now
  // about to charge DocuSeal.
  const { row, error } = await begin(sheet, claimToken, first.fence_token)
  if (error) fail('G3 fence_lost: the call raised instead of refusing (a disarmed guard reaches the CAS arm): ' + JSON.stringify(error))
  else if (row.outcome === 'fence_lost') ok('G3 fence_lost: a superseded minter holding the pre-reclaim fence token is refused (fence_lost)')
  else fail('G3 fence_lost: expected fence_lost, got: ' + JSON.stringify(row))

  if (row && fence(row.fence_token) === '2') ok('G3 fence_lost: the refusal reports the STORED fence token (2), not the caller’s stale 1')
  else if (row) fail('G3 fence_lost: expected the stored fence token 2 in the payload, got: ' + JSON.stringify(row.fence_token))

  sameClaimRow('G3 fence_lost', before, await claimJson(sheet))
  assertNoTransition('G3 fence_lost', await claimJson(sheet))
  await assertNoEnvelope('G3 fence_lost', sheet)

  // Must-succeed partner, on the SAME claim: the legitimate post-reclaim
  // token still can. This is the half that proves the fence is a fence and
  // not a wall.
  const allowed = await begin(sheet, claimToken, second.fence_token)
  if (allowed.error) fail('G3 (must-succeed): the call raised: ' + JSON.stringify(allowed.error))
  else if (allowed.row.outcome === 'ok') ok('G3 (must-succeed): the current fence token still transitions the same claim')
  else fail('G3 (must-succeed): expected ok with the current fence token, got: ' + JSON.stringify(allowed.row))

  const after = await claimJson(sheet)
  if (after.claim_state === 'provider_in_flight' && fence(after.fence_token) === '2' && after.claim_token === claimToken) {
    ok('G3 (must-succeed): the transition kept fence_token at 2 and the claim_token unchanged')
  } else {
    fail('G3 (must-succeed): unexpected claim row after the transition: ' + JSON.stringify(after))
  }

  // And the superseded minter is STILL refused after the real one has
  // crossed the boundary -- it must not ride the idempotent re-entry arm,
  // which returns ok for provider_in_flight before the lease check.
  const retry = await begin(sheet, claimToken, first.fence_token)
  if (retry.error) fail('G3 fence_lost (post-transition): the call raised: ' + JSON.stringify(retry.error))
  else if (retry.row.outcome === 'fence_lost') ok('G3 fence_lost: the superseded minter is still refused once the legitimate one is provider_in_flight (no idempotent re-entry on a stale fence)')
  else fail('G3 fence_lost (post-transition): expected fence_lost, got: ' + JSON.stringify(retry.row))
}
// G3b — a forged / guessed fence token nobody ever issued.
{
  const s = await preparedSheet()
  const before = await claimJson(s.sheet)

  const { row, error } = await begin(s.sheet, s.claimToken, '999')
  if (error) fail('G3b fence_lost: the call raised instead of refusing: ' + JSON.stringify(error))
  else if (row.outcome === 'fence_lost') ok('G3b fence_lost: a fence token nobody issued is refused (fence_lost)')
  else fail('G3b fence_lost: expected fence_lost, got: ' + JSON.stringify(row))

  sameClaimRow('G3b fence_lost', before, await claimJson(s.sheet))
  assertNoTransition('G3b fence_lost', await claimJson(s.sheet))
  await assertNoEnvelope('G3b fence_lost', s.sheet)

  const allowed = await begin(s.sheet, s.claimToken, s.fenceToken)
  if (allowed.row?.outcome === 'ok') ok('G3b (must-succeed): the issued fence token still transitions the same claim')
  else fail('G3b (must-succeed): expected ok, got: ' + JSON.stringify(allowed))
}

// ── G4 — snapshot_stale: the represented terms changed ─────────────────
// Both cases change a field the digest covers while leaving the PARTY ID
// SET alone, so the signer guard one step further down cannot mask this
// one. Disarmed, the charge is authorised for a document that no longer
// says what the sheet says.
{
  const s = await preparedSheet()
  await c.query(`UPDATE public.split_sheets SET song_name='Renamed After Prepare' WHERE id=$1`, [s.sheet])
  const before = await claimJson(s.sheet)

  const { row, error } = await begin(s.sheet, s.claimToken, s.fenceToken)
  if (error) fail('G4 snapshot_stale: the call raised instead of refusing: ' + JSON.stringify(error))
  else if (row.outcome === 'snapshot_stale') ok('G4 snapshot_stale: a sheet renamed after prepare is refused (snapshot_stale)')
  else fail('G4 snapshot_stale: expected snapshot_stale, got: ' + JSON.stringify(row))

  const after = await claimJson(s.sheet)
  sameClaimRow('G4 snapshot_stale', before, after)
  assertNoTransition('G4 snapshot_stale', after)
  if (after.agreement_digest === s.digest) ok('G4 snapshot_stale: the locked agreement_digest was NOT re-stamped to the drifted value')
  else fail('G4 snapshot_stale: the stored digest was rewritten: ' + JSON.stringify(after.agreement_digest))
  await assertNoEnvelope('G4 snapshot_stale', s.sheet)

  // Must-succeed partner: undo the one drifted field on the SAME claim.
  await c.query(`UPDATE public.split_sheets SET song_name='Song' WHERE id=$1`, [s.sheet])
  const allowed = await begin(s.sheet, s.claimToken, s.fenceToken)
  if (allowed.row?.outcome === 'ok') ok('G4 (must-succeed): restoring the song name lets the same claim transition')
  else fail('G4 (must-succeed): expected ok after restoring the sheet, got: ' + JSON.stringify(allowed))
}
// G4b — the money fact: a split_percentage edited after prepare.
{
  const s = await preparedSheet()
  await c.query(`UPDATE public.split_sheet_parties SET split_percentage=99.5 WHERE id=$1`, [s.pA])
  const before = await claimJson(s.sheet)

  const { row, error } = await begin(s.sheet, s.claimToken, s.fenceToken)
  if (error) fail('G4b snapshot_stale: the call raised instead of refusing: ' + JSON.stringify(error))
  else if (row.outcome === 'snapshot_stale') ok('G4b snapshot_stale: a split_percentage edited after prepare is refused (snapshot_stale)')
  else fail('G4b snapshot_stale: expected snapshot_stale, got: ' + JSON.stringify(row))

  sameClaimRow('G4b snapshot_stale', before, await claimJson(s.sheet))
  assertNoTransition('G4b snapshot_stale', await claimJson(s.sheet))
  await assertNoEnvelope('G4b snapshot_stale', s.sheet)

  await c.query(`UPDATE public.split_sheet_parties SET split_percentage=100 WHERE id=$1`, [s.pA])
  const allowed = await begin(s.sheet, s.claimToken, s.fenceToken)
  if (allowed.row?.outcome === 'ok') ok('G4b (must-succeed): restoring the split lets the same claim transition')
  else fail('G4b (must-succeed): expected ok after restoring the split, got: ' + JSON.stringify(allowed))
}

// ── G5 — signer_mismatch: the stored required signer set disagrees ─────
// WHY THIS CASE IS CONSTRUCTED, stated plainly rather than dressed up as
// an organic one. The digest this function recomputes one guard earlier
// already covers every party id (p.id::text is the first field in the
// per-party string_agg), so ANY real change to the party set is caught as
// snapshot_stale before this guard is reached -- G5b below proves exactly
// that, and is the realistic path. This guard is defence in depth over the
// stored column itself, and the only way to isolate it from the harness is
// to make esign_mint_claims.required_party_ids disagree with the locked
// party rows while the digest still matches. That is what the tamper
// below does, and it is the honest description of this probe: it covers
// the guard, not a path a route can take today.
{
  const s = await preparedSheet()
  const stranger = randomUUID()
  const { rowCount } = await c.query(
    `UPDATE public.esign_mint_claims
        SET required_party_ids = required_party_ids || $2::uuid
      WHERE instrument_kind='split_sheet' AND subject_id=$1`,
    [s.sheet, stranger]
  )
  if (rowCount !== 1) fail('G5 setup: expected the tamper to touch exactly one claim row, touched ' + rowCount)

  const before = await claimJson(s.sheet)
  const partiesBefore = await partyIds(s.sheet)

  const { row, error } = await begin(s.sheet, s.claimToken, s.fenceToken)
  if (error) fail('G5 signer_mismatch: the call raised instead of refusing: ' + JSON.stringify(error))
  else if (row.outcome === 'signer_mismatch') ok('G5 signer_mismatch: a stored required signer set that no longer equals the locked party set is refused (signer_mismatch)')
  else fail('G5 signer_mismatch: expected signer_mismatch, got: ' + JSON.stringify(row))

  const after = await claimJson(s.sheet)
  sameClaimRow('G5 signer_mismatch', before, after)
  assertNoTransition('G5 signer_mismatch', after)
  if (JSON.stringify(after.required_party_ids) === JSON.stringify(before.required_party_ids)) {
    ok('G5 signer_mismatch: the stored required_party_ids was not quietly rewritten to match')
  } else {
    fail('G5 signer_mismatch: required_party_ids was rewritten: ' + JSON.stringify(after.required_party_ids))
  }
  const partiesAfter = await partyIds(s.sheet)
  if (JSON.stringify(partiesAfter) === JSON.stringify(partiesBefore)) ok('G5 signer_mismatch: the sheet’s own party rows are untouched')
  else fail('G5 signer_mismatch: the party rows changed: ' + JSON.stringify(partiesAfter))
  await assertNoEnvelope('G5 signer_mismatch', s.sheet)

  // Must-succeed partner: restore the stored set on the SAME claim.
  const restored = await c.query(
    `UPDATE public.esign_mint_claims SET required_party_ids = ARRAY[$2::uuid]
      WHERE instrument_kind='split_sheet' AND subject_id=$1`,
    [s.sheet, s.pA]
  )
  if (restored.rowCount !== 1) fail('G5 (must-succeed) setup: expected to restore exactly one claim row, touched ' + restored.rowCount)
  const allowed = await begin(s.sheet, s.claimToken, s.fenceToken)
  if (allowed.row?.outcome === 'ok') ok('G5 (must-succeed): restoring the required signer set lets the same claim transition')
  else fail('G5 (must-succeed): expected ok after restoring required_party_ids, got: ' + JSON.stringify(allowed))
}
// G5b — guard ORDER, and the realistic party-set change: a party added
// after prepare is caught by the digest, one guard EARLIER. Documented as
// a probe so a later edit that reorders these two guards is noticed.
{
  const s = await preparedSheet()
  const extra = await newParty(s.sheet, COLLAB_B, 1)
  const before = await claimJson(s.sheet)

  const { row, error } = await begin(s.sheet, s.claimToken, s.fenceToken)
  if (error) fail('G5b: the call raised instead of refusing: ' + JSON.stringify(error))
  else if (row.outcome === 'snapshot_stale') ok('G5b: a party ADDED after prepare is refused by the digest first (snapshot_stale, not signer_mismatch) -- the documented guard order')
  else fail('G5b: expected snapshot_stale, got: ' + JSON.stringify(row))

  sameClaimRow('G5b', before, await claimJson(s.sheet))
  assertNoTransition('G5b', await claimJson(s.sheet))
  await assertNoEnvelope('G5b', s.sheet)

  await c.query('DELETE FROM public.split_sheet_parties WHERE id=$1', [extra])
  const allowed = await begin(s.sheet, s.claimToken, s.fenceToken)
  if (allowed.row?.outcome === 'ok') ok('G5b (must-succeed): removing the added party lets the same claim transition')
  else fail('G5b (must-succeed): expected ok after removing the extra party, got: ' + JSON.stringify(allowed))
}

// ── G0 — the required-parameter RAISE, with its SQLSTATE ───────────────
// Not one of the five escaped guards, but it is the arm every one of them
// sits behind, it costs one block, and it is asserted by SQLSTATE rather
// than by message text. Disarmed, a NULL fence token reaches the fence
// guard and returns fence_lost instead of raising.
{
  const s = await preparedSheet()
  const before = await claimJson(s.sheet)

  const { row, error } = await begin(s.sheet, s.claimToken, null)
  if (error && error.code === '22023') ok('G0: a NULL fence token raises invalid_parameter_value (SQLSTATE 22023), it does not fall through to a refusal')
  else fail('G0: expected SQLSTATE 22023, got: ' + JSON.stringify(error ?? row))

  sameClaimRow('G0', before, await claimJson(s.sheet))
  assertNoTransition('G0', await claimJson(s.sheet))

  const allowed = await begin(s.sheet, s.claimToken, s.fenceToken)
  if (allowed.row?.outcome === 'ok') ok('G0 (must-succeed): the same call with a real fence token transitions')
  else fail('G0 (must-succeed): expected ok, got: ' + JSON.stringify(allowed))
}

// ── Final sweep over everything this file created ──────────────────────
// Nothing in this file ever finalizes a mint, so a charge-shaped artifact
// anywhere among its sheets is a failure no single block above would see.
{
  const { rows } = await c.query(
    'SELECT count(*)::int AS n FROM public.esign_envelopes WHERE split_sheet_id = ANY($1::uuid[])',
    [createdSheets]
  )
  if (rows[0].n === 0) ok(`final sweep: no envelope exists for any of the ${createdSheets.length} sheets this probe created`)
  else fail(`final sweep: ${rows[0].n} envelope row(s) exist across this probe’s sheets`)
}

await c.end()

if (failures > 0) {
  console.log(`\n${failures} failure(s).`)
  process.exit(1)
}
console.log('\nAll begin_provider_mint guard probes passed.')
