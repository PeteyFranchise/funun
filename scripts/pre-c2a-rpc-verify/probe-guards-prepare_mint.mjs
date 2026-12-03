// Closes the NINE ESCAPED refusal sites in public.split_sheet_prepare_mint
// -- the gate that decides whether a mint may BEGIN at all. A 2026-12-03
// mutation sweep over all 48 refusal sites in migration 255 disarmed each
// of these nine (replacing its `RETURN QUERY SELECT '<outcome>' ...;` and
// the bare `RETURN;` after it with `NULL; -- MUTANT`, so the condition
// still evaluates but the function falls through instead of refusing) and
// the whole harness still exited 0. Every guard was present and correct:
// this was a COVERAGE gap, and a guard no probe notices is one a later
// edit can delete silently. Re-measured on this commit before this file
// existed -- all nine escaped, and the two sites NOT listed here
// (objection_detected, and the SECOND reconcile arm, the
// claim_state IN ('provider_in_flight','legacy_provider_pending') one)
// were already caught by probe-legacy-cutover-fence.mjs, so they are
// deliberately not re-covered here.
//
//   P1  not_found          a phantom sheet id, carrying a REAL sheet's
//                          party snapshot so the sheet id is the only
//                          thing wrong with the call.
//   P2  forbidden          a non-initiator. Disarmed, every later check
//                          passes and the function MINTS A CLAIM IN THE
//                          STRANGER'S NAME on someone else's sheet --
//                          the step immediately before a DocuSeal bill.
//   P3  frozen             a sheet outside the mintable set
//                          ('approved','draft'): esign_pending (already
//                          out for signature) and pending_approval.
//                          Neither carries an envelope or a countered
//                          party, so nothing downstream can mask the
//                          disarmed guard.
//   P4  not_eligible       a sheet with ZERO parties. Disarmed, this is
//                          the NULL-disarms-a-check hazard in person:
//                          array_agg over no rows is NULL, so the
//                          snapshot comparison becomes NULL IS DISTINCT
//                          FROM NULL (false, passes), string_agg over no
//                          rows is NULL so the digest is NULL too, and
//                          the fall-through writes a claim with a NULL
//                          digest and a NULL required-signer set.
//   P5  missing_email      a party with a NULL email, and separately one
//                          whose email is whitespace only (the subtler
//                          btrim(email) = '' arm). Disarmed, a claim is
//                          minted for a document DocuSeal cannot deliver.
//   P6  snapshot_mismatch  three shapes: a snapshot naming a party from a
//                          DIFFERENT sheet (the task's named case), one
//                          missing a party, one carrying an extra. The
//                          foreign-party case is the damaging one:
//                          party_identity_snapshot is what
//                          split_sheet_finalize_mint builds the envelope
//                          and its signer rows from, so disarmed, the
//                          envelope names a stranger from another song.
//   P7  existing           a sheet that already has a live ('pending')
//                          envelope, and separately a 'completed' one.
//                          Disarmed, a SECOND envelope mint begins for a
//                          sheet already out for -- or back from --
//                          signature: a duplicate charge.
//   P8  reconcile          the FIRST reconcile arm,
//                          provider_request_id IS NOT NULL. Reached with
//                          the lease deliberately EXPIRED so the
//                          fall-through is the real damage rather than a
//                          harmless 'busy': the stale-reclaim UPDATE sets
//                          provider_request_id, provider_template_id and
//                          provider_recorded_at back to NULL, erasing the
//                          only pointer to a DocuSeal object that has
//                          already been created and billed, and re-mints.
//   P9  busy               a live lease held by another in-flight minter.
//                          Disarmed, the reclaim overwrites claim_token
//                          and actor_user_id and bumps fence_token, so
//                          the incumbent -- which may be mid-PDF-render,
//                          one step from its own DocuSeal call -- is
//                          silently fenced out and a second mint starts
//                          alongside it.
//
// WHAT EVERY REFUSAL ASSERTS, beyond the outcome string. An outcome-string
// assertion alone passes over an RPC that refuses everything, which is the
// failure mode this repo keeps hitting. Every refusal below runs
// assertNoSpend(), which checks all five of:
//
//   * the mint claim: absent stays absent (no claim invented), present
//     stays byte-identical (full to_jsonb compare -- claim_token,
//     actor_user_id, fence_token, claim_state, agreement_digest,
//     required_party_ids, party_identity_snapshot, the lease, every
//     timestamp, and the provider identifiers);
//   * the esign_mint_claims table count, so a claim invented under some
//     OTHER subject id is caught too;
//   * the split_sheets row, byte-identical -- no freeze to esign_pending,
//     no all_approved_at movement;
//   * every split_sheet_parties row, byte-identical -- no counter
//     mutation, no approval_status or counter_proposal or approved_at
//     movement;
//   * the esign_envelopes rows for the sheet, byte-identical -- nothing
//     created, nothing touched.
//
// prepare_mint is the gate BEFORE any spend, which is why "no claim row
// created or modified" is the load-bearing assertion in every block: the
// claim is the artifact the route carries into its charge-capable DocuSeal
// call, so a claim that does not exist is a charge that cannot happen.
//
// Every must-fail case has a must-succeed partner differing in exactly the
// one fact the guard tests, so a refusal cannot be green for a trivial
// reason (wrong argument order, a dead sheet, a function that refuses
// everything, a snapshot the function never actually reads).
//
// TIMESTAMPS. Claim stamps are deliberately backdated to 2020-01-01, and
// P9's live lease is set to 2099-01-01, rather than compared against a
// wall clock read moments earlier: an earlier probe on this harness
// compared before/after now() and passed vacuously because two RPC calls
// can land in the same now() tick. No now(), and no now() + at most 1800
// seconds, can coincidentally equal either constant.
import { Client } from 'pg'
import { randomUUID } from 'node:crypto'

const PGHOST = process.env.PGHOST ?? '/private/tmp/pgtest'
const PGPORT = Number(process.env.PGPORT ?? 54329)
const PGDATABASE = process.env.PGDATABASE ?? 'preC2aTest'

const c = new Client({ host: PGHOST, port: PGPORT, user: 'postgres', database: PGDATABASE })
await c.connect()

const INITIATOR = '11111111-1111-1111-1111-111111111111'
// A REAL auth.users row (baseline.sql seeds three) that initiates nothing
// this file creates -- the P2 stranger. A real row matters: the claim
// table's actor_user_id has an FK to auth.users, so a disarmed forbidden
// guard must be able to actually write the row it should not write.
const OTHER_USER = '22222222-2222-2222-2222-222222222222'
const COLLAB_A = 'aaaaaaaa-0000-0000-0000-000000000003'
const COLLAB_B = 'aaaaaaaa-0000-0000-0000-000000000004'

// See TIMESTAMPS in the header.
const ANCIENT = '2020-01-01T00:00:00+00:00'
const ANCIENT_LEASE = '2019-06-01T00:00:00+00:00'
const FAR_FUTURE_LEASE = '2099-01-01T00:00:00+00:00'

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
const nextApprovalToken = () => `prepare-mint-guard-token-${process.pid}-${Date.now()}-${tokenSeq++}`

async function newParty(sheetId, collaboratorId, pct, approvalStatus = 'approved', email = 'p@example.com') {
  const { rows } = await c.query(
    `INSERT INTO public.split_sheet_parties (split_sheet_id, collaborator_id, name, email, split_percentage, approval_status, approval_token)
     VALUES ($1,$2,'Party',$3,$4,$5,$6) RETURNING id`,
    [sheetId, collaboratorId, email, pct, approvalStatus, nextApprovalToken()]
  )
  return rows[0].id
}

const snapshotFor = (partyIds) => JSON.stringify(partyIds.map(id => ({ partyId: id, identity: {} })))

/** The gate under test. Returns { row } or { error } -- the
 * required-parameter arms RAISE, and a disarmed guard can make a later
 * statement raise too (P4's NULL digest reaching a NOT NULL column, say),
 * and an uncaught throw here would report as a crash rather than as THIS
 * file's named probe failing. */
async function prepareRaw(sheetId, snapshotJson, claimToken, actor = INITIATOR, leaseSeconds = 900) {
  try {
    const { rows } = await c.query(
      'SELECT * FROM public.split_sheet_prepare_mint($1,$2,$3,$4,$5)',
      [sheetId, actor, claimToken, snapshotJson, leaseSeconds]
    )
    return { row: rows[0] }
  } catch (e) {
    return { error: { code: e.code, message: e.message } }
  }
}
const prepare = (sheetId, partyIds, claimToken, actor = INITIATOR, leaseSeconds = 900) =>
  prepareRaw(sheetId, snapshotFor(partyIds), claimToken, actor, leaseSeconds)

async function partyIds(sheetId) {
  const { rows } = await c.query('SELECT id FROM public.split_sheet_parties WHERE split_sheet_id=$1 ORDER BY id', [sheetId])
  return rows.map(r => r.id)
}

async function claimJson(sheetId) {
  const { rows } = await c.query(
    `SELECT to_jsonb(t) AS row FROM public.esign_mint_claims t
      WHERE t.instrument_kind='split_sheet' AND t.subject_id=$1`,
    [sheetId]
  )
  return rows[0]?.row ?? null
}

/** Every column of every row this sheet owns that a refusal could move.
 * Captured before and after each refusing call. */
async function captureState(sheetId) {
  const sheet = (await c.query('SELECT to_jsonb(t) AS row FROM public.split_sheets t WHERE t.id=$1', [sheetId])).rows[0]?.row ?? null
  const parties = (await c.query(
    `SELECT coalesce(jsonb_agg(to_jsonb(t) ORDER BY t.id), '[]'::jsonb) AS rows
       FROM public.split_sheet_parties t WHERE t.split_sheet_id=$1`, [sheetId])).rows[0].rows
  const envelopes = (await c.query(
    `SELECT coalesce(jsonb_agg(to_jsonb(t) ORDER BY t.id), '[]'::jsonb) AS rows
       FROM public.esign_envelopes t WHERE t.split_sheet_id=$1`, [sheetId])).rows[0].rows
  const claim = await claimJson(sheetId)
  const claimCount = (await c.query('SELECT count(*)::int AS n FROM public.esign_mint_claims')).rows[0].n
  return { sheetId, sheet, parties, envelopes, claim, claimCount }
}

/** Names every differing key so a failure says what moved, rather than
 * just that something did. */
function sameRow(label, what, before, after) {
  // Both NULL is a legitimate, asserted outcome: P1 calls this on a
  // PHANTOM sheet id, where "the row did not exist and still does not" is
  // exactly the thing being proved.
  if (before === null && after === null) {
    ok(`${label}: the ${what} did not exist before the refusal and still does not`)
    return
  }
  if (before === null || after === null) {
    fail(`${label}: the ${what} vanished or appeared (before=${JSON.stringify(before)}, after=${JSON.stringify(after)})`)
    return
  }
  const keys = [...new Set([...Object.keys(before), ...Object.keys(after)])].sort()
  const moved = keys.filter(k => JSON.stringify(before[k]) !== JSON.stringify(after[k]))
  if (moved.length === 0) ok(`${label}: the ${what} is byte-identical across the refusal (all ${keys.length} columns)`)
  else fail(`${label}: the ${what} was mutated by a refusal -- ${moved.map(k => `${k}: ${JSON.stringify(before[k])} -> ${JSON.stringify(after[k])}`).join('; ')}`)
}

/** The whole point of this file: a refusal from prepare_mint must leave
 * the mint UNSTARTED. Five assertions, all named. */
function assertNoSpend(label, before, after) {
  // (1) the mint claim -- the artifact the route carries into its
  // charge-capable DocuSeal call.
  if (before.claim === null && after.claim === null) {
    ok(`${label}: no mint claim was created for this sheet`)
  } else if (before.claim === null) {
    fail(`${label}: a refusal CREATED a mint claim -- ${JSON.stringify(after.claim)}`)
  } else if (after.claim === null) {
    fail(`${label}: a refusal DELETED the existing mint claim -- ${JSON.stringify(before.claim)}`)
  } else {
    sameRow(label, 'mint claim row', before.claim, after.claim)
  }
  // (2) a claim invented under some OTHER subject id would miss (1).
  if (after.claimCount === before.claimCount) ok(`${label}: the esign_mint_claims table count is unchanged (${after.claimCount})`)
  else fail(`${label}: the claim table moved from ${before.claimCount} to ${after.claimCount} across a refusal`)
  // (3) no sheet freeze, no all_approved_at movement.
  sameRow(label, 'split_sheets row', before.sheet, after.sheet)
  // (4) no counter mutation, no approval movement.
  if (JSON.stringify(before.parties) === JSON.stringify(after.parties)) {
    ok(`${label}: all ${after.parties.length} party row(s) are byte-identical across the refusal`)
  } else {
    fail(`${label}: a refusal mutated the party rows -- before=${JSON.stringify(before.parties)} after=${JSON.stringify(after.parties)}`)
  }
  // (5) no envelope created or touched.
  if (JSON.stringify(before.envelopes) === JSON.stringify(after.envelopes)) {
    ok(`${label}: the sheet's envelope rows are unchanged (${after.envelopes.length} row(s))`)
  } else {
    fail(`${label}: a refusal changed the envelope rows -- before=${JSON.stringify(before.envelopes)} after=${JSON.stringify(after.envelopes)}`)
  }
}

/** An approved sheet with one approved, e-mailable party. The shape every
 * must-succeed partner uses, so the only difference from its must-fail
 * twin is the one fact under test. */
async function cleanSheet(status = 'approved') {
  const sheet = await newSheet(status)
  const p = await newParty(sheet, COLLAB_A, 100)
  return { sheet, p }
}

/** Backdates every claim stamp a fall-through could re-write, so a
 * re-stamp cannot hide inside the same now() tick. */
async function backdateClaimStamps(sheetId) {
  await c.query(
    `UPDATE public.esign_mint_claims
        SET claimed_at=$2::timestamptz, prepared_at=$2::timestamptz, provider_recorded_at=$2::timestamptz
      WHERE instrument_kind='split_sheet' AND subject_id=$1`,
    [sheetId, ANCIENT]
  )
}

/** The RPCs cannot reach the lease window from outside, so it is set
 * directly -- exactly as probe-mint-counter-fence.mjs does. */
async function setLease(sheetId, when) {
  await c.query(
    `UPDATE public.esign_mint_claims SET lease_expires_at=$2::timestamptz
      WHERE instrument_kind='split_sheet' AND subject_id=$1`,
    [sheetId, when]
  )
}

// ── P1 — not_found: a phantom sheet id ─────────────────────────────────
// The must-fail call carries a REAL sheet's party snapshot, so the sheet
// id is the only thing wrong with it. Disarmed, the function falls through
// to the forbidden arm with a NULL sheet row (NULL IS DISTINCT FROM the
// actor), which the outcome assertion catches.
{
  const { sheet, p } = await cleanSheet()
  const phantom = randomUUID()
  const before = await captureState(phantom)
  const beforeReal = await captureState(sheet)

  const { row, error } = await prepareRaw(phantom, snapshotFor([p]), randomUUID())
  if (error) fail('P1 not_found: the call raised instead of refusing: ' + JSON.stringify(error))
  else if (row.outcome === 'not_found') ok('P1 not_found: a phantom sheet id is refused (not_found)')
  else fail('P1 not_found: expected not_found, got: ' + JSON.stringify(row))

  if (row && row.sheet_id === null && row.sheet_status === null && row.required_party_ids === null
      && row.agreement_digest === null && row.lease_expires_at === null && row.fence_token === null && row.claim_state === null) {
    ok('P1 not_found: the refusal discloses nothing (all seven payload columns NULL)')
  } else if (row) {
    fail('P1 not_found: expected an all-NULL payload beside the outcome, got: ' + JSON.stringify(row))
  }

  assertNoSpend('P1 not_found (phantom subject)', before, await captureState(phantom))
  assertNoSpend('P1 not_found (the real sheet whose snapshot was used)', beforeReal, await captureState(sheet))
}
// P1 must-succeed partner: the same snapshot and token against the REAL
// sheet id prepares normally -- so not_found was about the sheet id, not a
// bad snapshot, a wrong argument order or a dead RPC.
{
  const { sheet, p } = await cleanSheet()
  const token = randomUUID()
  const { row, error } = await prepareRaw(sheet, snapshotFor([p]), token)
  if (error) fail('P1 (must-succeed): the call raised: ' + JSON.stringify(error))
  else if (row.outcome === 'ok' && row.claim_state === 'prepared') ok('P1 (must-succeed): the same snapshot against the real sheet id returns ok (claim_state prepared)')
  else fail('P1 (must-succeed): expected ok, got: ' + JSON.stringify(row))

  const claim = await claimJson(sheet)
  if (claim && claim.claim_token === token && claim.actor_user_id === INITIATOR && fence(claim.fence_token) === '1') {
    ok('P1 (must-succeed): a real claim row was written (this caller’s token, this actor, fence_token 1)')
  } else {
    fail('P1 (must-succeed): the claim row is not what prepare_mint should have written: ' + JSON.stringify(claim))
  }
}

// ── P2 — forbidden: a non-initiator ────────────────────────────────────
// The worst of the nine when disarmed: the stranger's sheet is approved,
// its party has an e-mail, the snapshot matches, no envelope exists and no
// claim exists -- so EVERY later check passes and the fall-through INSERTs
// a mint claim naming the stranger as actor_user_id. That claim is what
// the route carries into its DocuSeal call, so the assertion that matters
// is "no claim row", not the outcome string.
{
  const { sheet, p } = await cleanSheet()
  const before = await captureState(sheet)

  const { row, error } = await prepareRaw(sheet, snapshotFor([p]), randomUUID(), OTHER_USER)
  if (error) fail('P2 forbidden: the call raised instead of refusing: ' + JSON.stringify(error))
  else if (row.outcome === 'forbidden') ok('P2 forbidden: a non-initiator is refused (forbidden)')
  else fail('P2 forbidden: expected forbidden, got: ' + JSON.stringify(row))

  if (row && row.required_party_ids === null && row.agreement_digest === null
      && row.lease_expires_at === null && row.fence_token === null && row.claim_state === null) {
    ok('P2 forbidden: the refusal leaks no sheet content to the stranger (party ids, digest, lease, fence and claim_state all NULL)')
  } else if (row) {
    fail('P2 forbidden: sheet content was disclosed to a non-initiator: ' + JSON.stringify(row))
  }

  assertNoSpend('P2 forbidden', before, await captureState(sheet))
}
// P2 must-succeed partner: the real initiator, same sheet, same snapshot,
// immediately after the stranger was refused.
{
  const { sheet, p } = await cleanSheet()
  const snap = snapshotFor([p])
  const refused = await prepareRaw(sheet, snap, randomUUID(), OTHER_USER)
  if (refused.row?.outcome !== 'forbidden') fail('P2 (must-succeed) setup: expected the stranger to be refused first, got: ' + JSON.stringify(refused))

  const token = randomUUID()
  const { row, error } = await prepareRaw(sheet, snap, token, INITIATOR)
  if (error) fail('P2 (must-succeed): the call raised: ' + JSON.stringify(error))
  else if (row.outcome === 'ok') ok('P2 (must-succeed): the initiator still prepares the very sheet the stranger could not')
  else fail('P2 (must-succeed): expected ok, got: ' + JSON.stringify(row))

  const claim = await claimJson(sheet)
  if (claim && claim.actor_user_id === INITIATOR && claim.claim_token === token) {
    ok('P2 (must-succeed): the one claim that exists names the INITIATOR, never the stranger')
  } else {
    fail('P2 (must-succeed): unexpected claim row: ' + JSON.stringify(claim))
  }
}

// ── P3 — frozen: a sheet outside the mintable set ──────────────────────
// Mintable is ('approved','draft') only. Both cases below deliberately
// carry NO envelope and NO countered party row, so neither the `existing`
// guard nor the already-covered objection_detected guard can mask the
// disarmed one: the fall-through really does mint a claim for a sheet that
// is already out for signature.
for (const status of ['esign_pending', 'pending_approval']) {
  const { sheet, p } = await cleanSheet(status)
  const before = await captureState(sheet)

  const { row, error } = await prepareRaw(sheet, snapshotFor([p]), randomUUID())
  if (error) fail(`P3 frozen (${status}): the call raised instead of refusing: ` + JSON.stringify(error))
  else if (row.outcome === 'frozen') ok(`P3 frozen (${status}): a sheet at status ${status} is refused (frozen)`)
  else fail(`P3 frozen (${status}): expected frozen, got: ` + JSON.stringify(row))

  if (row && row.sheet_status === status) ok(`P3 frozen (${status}): the refusal reports the blocking status back to the caller`)
  else if (row) fail(`P3 frozen (${status}): expected sheet_status=${status}, got: ` + JSON.stringify(row))

  assertNoSpend(`P3 frozen (${status})`, before, await captureState(sheet))
}
// P3 must-succeed partner: BOTH members of the mintable set prepare
// normally, so frozen was about the status and nothing else.
for (const status of ['approved', 'draft']) {
  const { sheet, p } = await cleanSheet(status)
  const { row, error } = await prepareRaw(sheet, snapshotFor([p]), randomUUID())
  if (error) fail(`P3 (must-succeed, ${status}): the call raised: ` + JSON.stringify(error))
  else if (row.outcome === 'ok') ok(`P3 (must-succeed, ${status}): a sheet at status ${status} is mintable`)
  else fail(`P3 (must-succeed, ${status}): expected ok, got: ` + JSON.stringify(row))
}

// ── P4 — not_eligible: a sheet with ZERO parties ───────────────────────
// Disarmed, this is the NULL-disarms-a-check hazard in person, and it is
// worth spelling out because it is why a plain outcome assertion would be
// too weak here. array_agg over no rows is NULL, so v_required_party_ids
// is NULL; array_agg over an empty snapshot is NULL too, so the snapshot
// comparison becomes NULL IS DISTINCT FROM NULL -- false, it PASSES; and
// string_agg over no rows is NULL, so the whole || digest chain collapses
// to NULL. The fall-through therefore writes a real claim whose
// agreement_digest and required_party_ids are both NULL -- a claim that
// every later digest comparison would also pass by the same NULL
// mechanism. Hence the assertion that matters: no claim row at all.
{
  const sheet = await newSheet('approved')
  const before = await captureState(sheet)

  const { row, error } = await prepareRaw(sheet, '[]', randomUUID())
  if (error) fail('P4 not_eligible: the call raised instead of refusing: ' + JSON.stringify(error))
  else if (row.outcome === 'not_eligible') ok('P4 not_eligible: a sheet with no party rows is refused (not_eligible)')
  else fail('P4 not_eligible: expected not_eligible, got: ' + JSON.stringify(row))

  if (row && row.required_party_ids === null && row.agreement_digest === null) {
    ok('P4 not_eligible: the refusal returns no signer set and no digest')
  } else if (row) {
    fail('P4 not_eligible: expected a NULL signer set and digest, got: ' + JSON.stringify(row))
  }

  assertNoSpend('P4 not_eligible', before, await captureState(sheet))
}
// P4 must-succeed partner: the SAME sheet, one party added, nothing else
// changed -- so not_eligible was about the party set being empty.
{
  const sheet = await newSheet('approved')
  const refused = await prepareRaw(sheet, '[]', randomUUID())
  if (refused.row?.outcome !== 'not_eligible') fail('P4 (must-succeed) setup: expected not_eligible first, got: ' + JSON.stringify(refused))

  const p = await newParty(sheet, COLLAB_A, 100)
  const { row, error } = await prepareRaw(sheet, snapshotFor([p]), randomUUID())
  if (error) fail('P4 (must-succeed): the call raised: ' + JSON.stringify(error))
  else if (row.outcome === 'ok') ok('P4 (must-succeed): the same sheet prepares once it has a party')
  else fail('P4 (must-succeed): expected ok, got: ' + JSON.stringify(row))

  const claim = await claimJson(sheet)
  if (claim && claim.agreement_digest !== null && Array.isArray(claim.required_party_ids) && claim.required_party_ids.length === 1) {
    ok('P4 (must-succeed): the claim carries a NON-NULL digest and a one-party signer set -- the two values the disarmed guard would have written as NULL')
  } else {
    fail('P4 (must-succeed): the claim is missing the digest or the signer set: ' + JSON.stringify(claim))
  }
}

// ── P5 — missing_email: a party DocuSeal cannot reach ──────────────────
// Two arms, because the guard has two: email IS NULL, and
// btrim(email) = '' (whitespace only, which no NOT NULL constraint and no
// naive `email <> ''` check would catch).
for (const [label, email] of [['NULL', null], ['whitespace-only', '   ']]) {
  const sheet = await newSheet('approved')
  const pGood = await newParty(sheet, COLLAB_A, 60)
  const pBad = await newParty(sheet, COLLAB_B, 40, 'approved', email)
  const before = await captureState(sheet)

  const { row, error } = await prepareRaw(sheet, snapshotFor([pGood, pBad].sort()), randomUUID())
  if (error) fail(`P5 missing_email (${label}): the call raised instead of refusing: ` + JSON.stringify(error))
  else if (row.outcome === 'missing_email') ok(`P5 missing_email (${label}): a party whose email is ${label} is refused (missing_email)`)
  else fail(`P5 missing_email (${label}): expected missing_email, got: ` + JSON.stringify(row))

  assertNoSpend(`P5 missing_email (${label})`, before, await captureState(sheet))
}
// P5 must-succeed partner: the SAME sheet with the one bad email filled
// in -- so missing_email was about that one column.
{
  const sheet = await newSheet('approved')
  await newParty(sheet, COLLAB_A, 60)
  const pBad = await newParty(sheet, COLLAB_B, 40, 'approved', null)
  const ids = (await partyIds(sheet))
  const refused = await prepareRaw(sheet, snapshotFor(ids), randomUUID())
  if (refused.row?.outcome !== 'missing_email') fail('P5 (must-succeed) setup: expected missing_email first, got: ' + JSON.stringify(refused))

  await c.query('UPDATE public.split_sheet_parties SET email=$2 WHERE id=$1', [pBad, 'filled@example.com'])
  const { row, error } = await prepareRaw(sheet, snapshotFor(ids), randomUUID())
  if (error) fail('P5 (must-succeed): the call raised: ' + JSON.stringify(error))
  else if (row.outcome === 'ok') ok('P5 (must-succeed): the same sheet prepares once the missing email is filled in')
  else fail('P5 (must-succeed): expected ok, got: ' + JSON.stringify(row))
}

// ── P6 — snapshot_mismatch: the snapshot must name the LOCKED set ──────
// Three shapes. The foreign-party one is the task's named case and the
// damaging one: party_identity_snapshot is the column
// split_sheet_finalize_mint builds the esign_envelopes row and its signer
// rows from (it no longer accepts a snapshot as a parameter), so a claim
// persisted with a party id from a different song would name that stranger
// on the signed document. Hence, again, "no claim row".
{
  const a = await cleanSheet()
  const b = await cleanSheet()
  await newParty(a.sheet, COLLAB_B, 0)
  const aIds = await partyIds(a.sheet)

  const cases = [
    ['a party from a DIFFERENT sheet', snapshotFor([b.p])],
    ['a missing party', snapshotFor([a.p])],
    ['an extra party id that belongs to no row on this sheet', snapshotFor([...aIds, randomUUID()])],
  ]
  for (const [label, snap] of cases) {
    const before = await captureState(a.sheet)
    const beforeB = await captureState(b.sheet)

    const { row, error } = await prepareRaw(a.sheet, snap, randomUUID())
    if (error) fail(`P6 snapshot_mismatch (${label}): the call raised instead of refusing: ` + JSON.stringify(error))
    else if (row.outcome === 'snapshot_mismatch') ok(`P6 snapshot_mismatch (${label}): refused (snapshot_mismatch)`)
    else fail(`P6 snapshot_mismatch (${label}): expected snapshot_mismatch, got: ` + JSON.stringify(row))

    // The contract: the refusal hands back the REAL locked set so the
    // caller can re-resolve. This also proves the function read the sheet's
    // own party rows rather than echoing the caller's snapshot.
    if (row && JSON.stringify(row.required_party_ids) === JSON.stringify(aIds)) {
      ok(`P6 snapshot_mismatch (${label}): the refusal returns the sheet's REAL locked party set, not the caller's snapshot`)
    } else if (row) {
      fail(`P6 snapshot_mismatch (${label}): expected required_party_ids=${JSON.stringify(aIds)}, got: ` + JSON.stringify(row.required_party_ids))
    }
    if (row && row.agreement_digest === null) ok(`P6 snapshot_mismatch (${label}): no digest is issued for a snapshot that does not match`)
    else if (row) fail(`P6 snapshot_mismatch (${label}): a digest was issued anyway: ` + JSON.stringify(row.agreement_digest))

    assertNoSpend(`P6 snapshot_mismatch (${label})`, before, await captureState(a.sheet))
    assertNoSpend(`P6 snapshot_mismatch (${label}, the other sheet)`, beforeB, await captureState(b.sheet))
  }
}
// P6 must-succeed partner: the correct snapshot on the same sheet, and the
// persisted snapshot really is the caller's -- so the guard is about
// membership, and the column downstream reads is the one that was checked.
{
  const a = await cleanSheet()
  await newParty(a.sheet, COLLAB_B, 0)
  const aIds = await partyIds(a.sheet)
  const snap = snapshotFor(aIds)

  const refused = await prepareRaw(a.sheet, snapshotFor([aIds[0]]), randomUUID())
  if (refused.row?.outcome !== 'snapshot_mismatch') fail('P6 (must-succeed) setup: expected snapshot_mismatch first, got: ' + JSON.stringify(refused))

  const { row, error } = await prepareRaw(a.sheet, snap, randomUUID())
  if (error) fail('P6 (must-succeed): the call raised: ' + JSON.stringify(error))
  else if (row.outcome === 'ok' && JSON.stringify(row.required_party_ids) === JSON.stringify(aIds)) ok('P6 (must-succeed): the complete, correct snapshot prepares and locks the full party set')
  else fail('P6 (must-succeed): expected ok with the full party set, got: ' + JSON.stringify(row))

  const claim = await claimJson(a.sheet)
  if (claim && JSON.stringify(claim.party_identity_snapshot) === JSON.stringify(JSON.parse(snap))) {
    ok('P6 (must-succeed): the persisted party_identity_snapshot is verbatim the one that was validated')
  } else {
    fail('P6 (must-succeed): the persisted snapshot is not the validated one: ' + JSON.stringify(claim?.party_identity_snapshot))
  }
}

// ── P7 — existing: a sheet that already has an envelope ────────────────
// Disarmed, a SECOND envelope mint begins for a sheet already out for, or
// back from, signature -- a duplicate DocuSeal bill on one song. No claim
// row exists in either setup, so "a claim appeared" is unambiguous.
for (const status of ['pending', 'completed']) {
  const { sheet, p } = await cleanSheet()
  await c.query('INSERT INTO public.esign_envelopes (split_sheet_id, status) VALUES ($1,$2)', [sheet, status])
  const before = await captureState(sheet)

  const { row, error } = await prepareRaw(sheet, snapshotFor([p]), randomUUID())
  if (error) fail(`P7 existing (${status}): the call raised instead of refusing: ` + JSON.stringify(error))
  else if (row.outcome === 'existing') ok(`P7 existing (${status}): a sheet that already has a ${status} envelope is refused (existing)`)
  else fail(`P7 existing (${status}): expected existing, got: ` + JSON.stringify(row))

  // This guard sits AFTER the digest, so unlike the earlier refusals it
  // does return one. Asserted because a NULL here would mean the digest
  // expression silently collapsed.
  if (row && typeof row.agreement_digest === 'string' && row.agreement_digest.length === 64) {
    ok(`P7 existing (${status}): the refusal still reports the sheet's 64-hex digest (the digest expression did not collapse to NULL)`)
  } else if (row) {
    fail(`P7 existing (${status}): expected a 64-character hex digest, got: ` + JSON.stringify(row.agreement_digest))
  }
  if (row && row.lease_expires_at === null && row.fence_token === null && row.claim_state === null) {
    ok(`P7 existing (${status}): no lease, fence or claim_state is issued -- nothing was claimed`)
  } else if (row) {
    fail(`P7 existing (${status}): the refusal issued claim state anyway: ` + JSON.stringify(row))
  }

  assertNoSpend(`P7 existing (${status})`, before, await captureState(sheet))
}
// P7 must-succeed partner: the SAME sheet whose envelope is voided
// prepares normally -- so existing was about the envelope's status, not
// about the presence of an envelope row or about the sheet.
{
  const { sheet, p } = await cleanSheet()
  const env = (await c.query(
    `INSERT INTO public.esign_envelopes (split_sheet_id, status) VALUES ($1,'pending') RETURNING id`, [sheet])).rows[0].id
  const refused = await prepareRaw(sheet, snapshotFor([p]), randomUUID())
  if (refused.row?.outcome !== 'existing') fail('P7 (must-succeed) setup: expected existing first, got: ' + JSON.stringify(refused))

  await c.query(`UPDATE public.esign_envelopes SET status='voided', voided_at=now() WHERE id=$1`, [env])
  const { row, error } = await prepareRaw(sheet, snapshotFor([p]), randomUUID())
  if (error) fail('P7 (must-succeed): the call raised: ' + JSON.stringify(error))
  else if (row.outcome === 'ok') ok('P7 (must-succeed): the same sheet prepares once its envelope is voided')
  else fail('P7 (must-succeed): expected ok, got: ' + JSON.stringify(row))
}

// ── P8 — reconcile, arm 1: provider_request_id IS NOT NULL ─────────────
// The FIRST of the two reconcile arms. The second one
// (claim_state IN ('provider_in_flight','legacy_provider_pending')) is
// already covered by probe-legacy-cutover-fence.mjs test 1 -- verified by
// disarming it on this commit, which that file catches -- so only this arm
// is covered here.
//
// WHY THE LEASE IS DELIBERATELY EXPIRED. With a LIVE lease, disarming this
// arm merely lands on the `busy` arm below: the outcome string changes but
// nothing is destroyed, and the probe would be measuring far less than it
// appears to. Expired, the fall-through reaches the stale-reclaim UPDATE,
// which sets provider_request_id, provider_template_id and
// provider_recorded_at back to NULL -- erasing the only pointer this system
// has to a DocuSeal object that has already been created and billed -- and
// re-prepares the sheet for a second mint. That is the damage worth
// measuring, so the assertion below names those three columns explicitly
// on top of the whole-row compare.
{
  const { sheet, p } = await cleanSheet()
  const token = randomUUID()
  const prepared = await prepare(sheet, [p], token)
  if (prepared.row?.outcome !== 'ok') fail('P8 setup: prepare_mint did not return ok: ' + JSON.stringify(prepared))

  // The route's own path for attaching a provider id, not a direct write.
  const recorded = (await c.query(
    `SELECT public.record_esign_mint_provider('split_sheet',$1,$2,'ds-req-P8','ds-tpl-P8') AS done`,
    [sheet, token])).rows[0].done
  if (recorded === true) ok('P8 setup: record_esign_mint_provider attached a provider request id to the claim')
  else fail('P8 setup: record_esign_mint_provider did not attach the provider id')

  await backdateClaimStamps(sheet)
  await setLease(sheet, ANCIENT_LEASE)

  const before = await captureState(sheet)
  if (before.claim.claim_state === 'prepared' && before.claim.provider_request_id === 'ds-req-P8') {
    ok("P8 setup: the claim reads claim_state='prepared' with a provider id attached, so the SECOND reconcile arm cannot fire and this arm is the one under test")
  } else {
    fail('P8 setup: the claim is not in the shape this probe isolates: ' + JSON.stringify(before.claim))
  }

  const { row, error } = await prepareRaw(sheet, snapshotFor([p]), randomUUID())
  if (error) fail('P8 reconcile: the call raised instead of refusing: ' + JSON.stringify(error))
  else if (row.outcome === 'reconcile') ok('P8 reconcile: an expired claim that already points at a provider object is refused (reconcile), never auto-reclaimed')
  else fail('P8 reconcile: expected reconcile, got: ' + JSON.stringify(row))

  // The refusal must hand the operator the INCUMBENT claim's state, which
  // is what makes reconciliation possible at all.
  if (row && fence(row.fence_token) === fence(before.claim.fence_token)
      && row.claim_state === before.claim.claim_state
      && Date.parse(row.lease_expires_at) === Date.parse(ANCIENT_LEASE)) {
    ok("P8 reconcile: the refusal reports the stuck claim's own fence_token, claim_state and (backdated) lease so an operator can reconcile it")
  } else if (row) {
    fail('P8 reconcile: the refusal did not report the incumbent claim state: ' + JSON.stringify(row))
  }

  const after = await captureState(sheet)
  const prov = after.claim ?? {}
  if (prov.provider_request_id === 'ds-req-P8' && prov.provider_template_id === 'ds-tpl-P8'
      && Date.parse(prov.provider_recorded_at) === Date.parse(ANCIENT)) {
    ok('P8 reconcile: all three provider identifiers survived the refusal (request id, template id, and the backdated recorded_at)')
  } else {
    fail('P8 reconcile: a refusal erased or re-stamped the provider identifiers -- ' + JSON.stringify({
      provider_request_id: prov.provider_request_id,
      provider_template_id: prov.provider_template_id,
      provider_recorded_at: prov.provider_recorded_at,
    }))
  }
  if (prov.claim_token === token && fence(prov.fence_token) === fence(before.claim.fence_token)) {
    ok('P8 reconcile: the claim was NOT reclaimed (claim_token unchanged, fence_token not incremented)')
  } else {
    fail('P8 reconcile: the claim was reclaimed despite the provider object -- ' + JSON.stringify({ claim_token: prov.claim_token, fence_token: prov.fence_token }))
  }

  assertNoSpend('P8 reconcile', before, after)
}
// P8 must-succeed partner: the identical shape -- same expired lease, same
// backdated stamps, same claim_state='prepared' -- differing ONLY in that
// no provider object was ever recorded. That reclaim is legitimate, so it
// must return ok and increment the fence.
{
  const { sheet, p } = await cleanSheet()
  const first = randomUUID()
  const prepared = await prepare(sheet, [p], first)
  if (prepared.row?.outcome !== 'ok') fail('P8 (must-succeed) setup: prepare did not return ok: ' + JSON.stringify(prepared))
  await backdateClaimStamps(sheet)
  await setLease(sheet, ANCIENT_LEASE)

  const beforeClaim = await claimJson(sheet)
  if (beforeClaim.provider_request_id === null) ok('P8 (must-succeed) setup: the claim differs from P8 in exactly one fact -- no provider object was ever recorded')
  else fail('P8 (must-succeed) setup: the claim unexpectedly has a provider id: ' + JSON.stringify(beforeClaim))

  const second = randomUUID()
  const { row, error } = await prepareRaw(sheet, snapshotFor([p]), second)
  if (error) fail('P8 (must-succeed): the call raised: ' + JSON.stringify(error))
  else if (row.outcome === 'ok') ok('P8 (must-succeed): the same expired claim with NO provider object IS reclaimable (ok)')
  else fail('P8 (must-succeed): expected ok, got: ' + JSON.stringify(row))

  const afterClaim = await claimJson(sheet)
  if (afterClaim.claim_token === second && fence(afterClaim.fence_token) === '2'
      && Date.parse(afterClaim.prepared_at) !== Date.parse(ANCIENT)) {
    ok('P8 (must-succeed): the reclaim really happened (new claim_token, fence_token 1 -> 2, prepared_at moved off its backdated value)')
  } else {
    fail('P8 (must-succeed): the claim was not reclaimed as expected: ' + JSON.stringify(afterClaim))
  }
}

// ── P9 — busy: a live lease held by another in-flight minter ───────────
// Disarmed, the fall-through reclaim overwrites claim_token and
// actor_user_id and bumps fence_token, so an incumbent minter that may be
// mid-PDF-render -- one step from its own charge-capable DocuSeal call --
// is silently fenced out while a second mint starts alongside it. The
// lease is set to 2099 rather than to a short real interval: p_lease_seconds
// is capped at 1800, so no now() + lease the function itself could write
// can coincidentally equal it, which is what makes "the lease was not
// reset" a real assertion rather than a same-tick coincidence.
{
  const { sheet, p } = await cleanSheet()
  const incumbent = randomUUID()
  const prepared = await prepare(sheet, [p], incumbent)
  if (prepared.row?.outcome !== 'ok') fail('P9 setup: prepare_mint did not return ok: ' + JSON.stringify(prepared))
  await backdateClaimStamps(sheet)
  await setLease(sheet, FAR_FUTURE_LEASE)

  const before = await captureState(sheet)
  if (before.claim.claim_state === 'prepared' && before.claim.provider_request_id === null) {
    ok("P9 setup: the incumbent claim reads claim_state='prepared' with no provider object, so neither reconcile arm can fire and the lease arm is the one under test")
  } else {
    fail('P9 setup: the claim is not in the shape this probe isolates: ' + JSON.stringify(before.claim))
  }

  const challenger = randomUUID()
  const { row, error } = await prepareRaw(sheet, snapshotFor([p]), challenger)
  if (error) fail('P9 busy: the call raised instead of refusing: ' + JSON.stringify(error))
  else if (row.outcome === 'busy') ok('P9 busy: a second minter arriving while the lease is live is refused (busy)')
  else fail('P9 busy: expected busy, got: ' + JSON.stringify(row))

  // busy must report the INCUMBENT's lease, so the caller knows how long
  // to wait -- not the lease the caller would have been given.
  if (row && Date.parse(row.lease_expires_at) === Date.parse(FAR_FUTURE_LEASE)) {
    ok("P9 busy: the refusal reports the INCUMBENT's lease (the deliberately absurd 2099 value), not a lease freshly computed for this caller")
  } else if (row) {
    fail('P9 busy: expected the incumbent lease, got: ' + JSON.stringify(row.lease_expires_at))
  }

  const after = await captureState(sheet)
  const a = after.claim ?? {}
  if (a.claim_token === incumbent && a.claim_token !== challenger) {
    ok("P9 busy: the incumbent's claim_token survived -- the challenger did not steal the claim")
  } else {
    fail('P9 busy: the claim_token was overwritten by the challenger: ' + JSON.stringify(a.claim_token))
  }
  if (fence(a.fence_token) === fence(before.claim.fence_token)
      && Date.parse(a.lease_expires_at) === Date.parse(FAR_FUTURE_LEASE)
      && Date.parse(a.prepared_at) === Date.parse(ANCIENT)
      && Date.parse(a.claimed_at) === Date.parse(ANCIENT)) {
    ok('P9 busy: fence_token was not incremented and the lease and both backdated stamps were not re-written')
  } else {
    fail('P9 busy: the refusal mutated the lease or the stamps -- ' + JSON.stringify({
      fence_token: a.fence_token, lease_expires_at: a.lease_expires_at, prepared_at: a.prepared_at, claimed_at: a.claimed_at,
    }))
  }

  assertNoSpend('P9 busy', before, after)
}
// P9 must-succeed partner: the identical claim with the lease EXPIRED --
// differing in exactly the one fact the guard tests -- is reclaimable.
{
  const { sheet, p } = await cleanSheet()
  const incumbent = randomUUID()
  const prepared = await prepare(sheet, [p], incumbent)
  if (prepared.row?.outcome !== 'ok') fail('P9 (must-succeed) setup: prepare did not return ok: ' + JSON.stringify(prepared))
  await backdateClaimStamps(sheet)
  await setLease(sheet, FAR_FUTURE_LEASE)

  const challenger = randomUUID()
  const refused = await prepareRaw(sheet, snapshotFor([p]), challenger)
  if (refused.row?.outcome !== 'busy') fail('P9 (must-succeed) setup: expected busy while the lease was live, got: ' + JSON.stringify(refused))

  await setLease(sheet, ANCIENT_LEASE)
  const { row, error } = await prepareRaw(sheet, snapshotFor([p]), challenger)
  if (error) fail('P9 (must-succeed): the call raised: ' + JSON.stringify(error))
  else if (row.outcome === 'ok') ok('P9 (must-succeed): the very same challenger succeeds once the lease has expired, so busy was about the lease alone')
  else fail('P9 (must-succeed): expected ok, got: ' + JSON.stringify(row))

  const after = await claimJson(sheet)
  if (after.claim_token === challenger && fence(after.fence_token) === '2') {
    ok('P9 (must-succeed): the reclaim really happened (claim_token is now the challenger’s, fence_token 1 -> 2)')
  } else {
    fail('P9 (must-succeed): the claim was not reclaimed as expected: ' + JSON.stringify(after))
  }
}

// ── P0 — the required-parameter RAISEs, asserted by SQLSTATE ───────────
// Not among the nine escaped guards, but it is the arm all nine sit
// behind, it costs one block, and it is asserted by SQLSTATE rather than
// by message text. Disarmed, a NULL sheet id reaches the sheet lookup and
// returns not_found instead of raising -- an argument bug that would read
// as a missing sheet.
{
  const { sheet, p } = await cleanSheet()
  const snap = snapshotFor([p])
  const cases = [
    ['p_sheet_id', [null, snap, randomUUID(), INITIATOR]],
    ['p_actor_user_id', [sheet, snap, randomUUID(), null]],
    ['p_claim_token', [sheet, snap, null, INITIATOR]],
    ['p_party_identity_snapshot', [sheet, null, randomUUID(), INITIATOR]],
  ]
  for (const [name, [sid, sn, tok, actor]] of cases) {
    const before = await captureState(sheet)
    const { row, error } = await prepareRaw(sid, sn, tok, actor)
    if (error && error.code === '22023') ok(`P0: a NULL ${name} raises invalid_parameter_value (SQLSTATE 22023), it does not fall through to a refusal`)
    else fail(`P0: expected SQLSTATE 22023 for a NULL ${name}, got: ` + JSON.stringify(error ?? row))
    assertNoSpend(`P0 (NULL ${name})`, before, await captureState(sheet))
  }
  for (const lease of [59, 1801]) {
    const before = await captureState(sheet)
    const { row, error } = await prepareRaw(sheet, snap, randomUUID(), INITIATOR, lease)
    if (error && error.code === '22023') ok(`P0: a ${lease}-second lease is outside the 60..1800 range and raises SQLSTATE 22023`)
    else fail(`P0: expected SQLSTATE 22023 for a ${lease}-second lease, got: ` + JSON.stringify(error ?? row))
    assertNoSpend(`P0 (lease ${lease}s)`, before, await captureState(sheet))
  }
  const allowed = await prepareRaw(sheet, snap, randomUUID(), INITIATOR, 60)
  if (allowed.row?.outcome === 'ok') ok('P0 (must-succeed): the same call with every parameter present and a 60-second lease (the low bound) prepares')
  else fail('P0 (must-succeed): expected ok, got: ' + JSON.stringify(allowed))
}

// ── Final sweep over everything this file created ──────────────────────
// Nothing in this file ever finalizes a mint, so an envelope this probe
// did not itself insert is a charge-shaped artifact no single block above
// would see. The three inserted by P7 are named exactly.
{
  const { rows } = await c.query(
    `SELECT count(*)::int AS n FROM public.esign_envelopes WHERE split_sheet_id = ANY($1::uuid[])`,
    [createdSheets]
  )
  if (rows[0].n === 3) ok(`final sweep: exactly the 3 envelopes P7 inserted exist across the ${createdSheets.length} sheets this probe created -- no mint ever produced one`)
  else fail(`final sweep: expected exactly 3 envelope rows (P7's own) across this probe's sheets, found ${rows[0].n}`)

  const { rows: signers } = await c.query(
    `SELECT count(*)::int AS n FROM public.esign_envelope_signers s
       JOIN public.esign_envelopes e ON e.id = s.envelope_id
      WHERE e.split_sheet_id = ANY($1::uuid[])`,
    [createdSheets]
  )
  if (signers[0].n === 0) ok('final sweep: no envelope signer row exists for any sheet this probe created')
  else fail(`final sweep: ${signers[0].n} envelope signer row(s) exist across this probe’s sheets`)

  // P3 deliberately CREATES one sheet at esign_pending (to be refused
  // frozen), so exactly one is expected -- any second one would mean
  // something here froze a sheet, which prepare_mint must never do.
  const { rows: frozen } = await c.query(
    `SELECT count(*)::int AS n FROM public.split_sheets
      WHERE id = ANY($1::uuid[]) AND status = 'esign_pending'`,
    [createdSheets]
  )
  if (frozen[0].n === 1) ok("final sweep: exactly one sheet reads esign_pending -- the one P3 created that way; nothing here froze a sheet")
  else fail(`final sweep: ${frozen[0].n} sheets read esign_pending, expected exactly 1 (P3's)`)
}

await c.end()

if (failures > 0) {
  console.log(`\n${failures} failure(s).`)
  process.exit(1)
}
console.log('\nAll prepare_mint guard probes passed.')
