// Closes the TWO ESCAPED refusal sites in public.split_sheet_finalize_mint
// -- the function that writes the envelope AFTER the money is already
// spent. A 2026-12-03 mutation sweep over all 48 refusal sites in
// migration 255 disarmed each of these two (replacing its
// `RETURN QUERY SELECT '<outcome>' ...;` and the bare `RETURN;` after it
// with `NULL; -- MUTANT`, so the condition still evaluates but the
// function falls through instead of refusing) and the whole harness still
// exited 0. Both guards are present and correct: this was a COVERAGE gap,
// and a guard no probe notices is one a later edit can delete silently.
// Both were re-measured as escaping on THIS commit before this file
// existed -- exit 0, 662 OK, 0 FAIL with each disarmed in turn.
//
//   F1  not_found  the sheet lock found nothing (255:1634). Reached with a
//                  phantom sheet id, while every OTHER argument in the
//                  call is live and valid: a real claim token, a real
//                  provider request id already recorded against a real
//                  prepared + provider_in_flight claim, and that sheet's
//                  real signer set. The sheet id is the only thing wrong
//                  with the call, and its must-succeed partner is the
//                  byte-identical call with the real id, which mints.
//
//   F2  frozen     the executed-sheet refusal (255:1791). This is the
//                  important one. It sits PAST the claim check, the
//                  objection gate, the digest re-check and the signer-set
//                  check, so reaching it takes a fully live mint: prepare
//                  -> begin_provider_mint -> record_esign_mint_provider,
//                  and only then the sheet set to 'executed'. Disarmed,
//                  the function falls straight into its MUTATE block and
//                  does all six of the things the guard exists to
//                  prevent, on a sheet that is already signed evidence:
//                  inserts an esign_envelopes row, inserts its signer
//                  row, back-fills approval onto every party, DEMOTES an
//                  executed sheet to esign_pending, mints a fresh bearer
//                  approval_token for every tokenless party, and -- the
//                  money fact -- calls complete_esign_mint_claim, which
//                  DELETES the claim row (216:162), taking
//                  provider_request_id and provider_template_id with it.
//
// WHY THE CLAIM ROW IS THE LOAD-BEARING ASSERTION IN F2. finalize_mint
// runs AFTER the DocuSeal createRequest call, so DocuSeal has already
// billed by the time this function is entered. A refusal here cannot undo
// that charge; what it can do is leave the charge RECONCILABLE. The claim
// row is the only durable pointer from this sheet to the billed provider
// object (the migration says so in finalize_mint's own objection-gate
// comment, and the void route is the consumer). So F2 asserts not merely
// "no envelope was written" but that the claim row survives
// BYTE-IDENTICAL with provider_request_id and provider_template_id
// intact. A disarmed guard destroys that pointer, which turns a billed
// object into an orphan nobody can withdraw.
//
// WHAT EVERY REFUSAL ASSERTS, beyond the outcome string. An outcome-string
// assertion alone passes over an RPC that refuses everything, which is the
// failure mode this repo keeps hitting. Every refusal below runs
// assertNoMint(), which checks all eight of:
//
//   * the sheet's esign_envelopes rows, byte-identical -- nothing minted,
//     nothing touched (including the `billed` money column);
//   * the GLOBAL esign_envelopes count, so an envelope written under some
//     other sheet id is caught too;
//   * the sheet's esign_envelope_signers rows, byte-identical, and the
//     global signer count;
//   * the split_sheets row, byte-identical -- NOT frozen to
//     esign_pending, all_approved_at neither set nor re-stamped;
//   * split_sheets.status asserted by name against the status the sheet
//     actually held going in, so "no freeze" is stated and not merely
//     implied by a column diff;
//   * every split_sheet_parties row, byte-identical -- no fast-lane
//     approval back-fill, no approved_at, and no approval_token, which is
//     asserted DIRECTLY against a token that starts NULL rather than
//     inferred from the row compare;
//   * the mint claim row, byte-identical, with provider_request_id and
//     provider_template_id named individually (see above);
//   * the esign_mint_claims table count, so neither a deletion nor an
//     invention under another subject id can hide.
//
// Each must-fail case has a must-succeed partner differing in exactly the
// one fact the guard tests -- F1's is the same call with the real sheet
// id, F2's is the same call with the sheet's status put back -- and each
// partner asserts the mint DID happen, all six writes named. That is what
// keeps the byte-identity assertions above from being vacuously green over
// columns nothing in this code path ever writes.
//
// TIMESTAMPS. Every pre-existing stamp a fall-through could rewrite is
// backdated to 2020-01-01 (claim stamps) rather than compared against a
// wall clock read moments earlier, and the lease and the token expiry
// handed to every call are 2099-01-01. The harness's own standing lesson:
// an earlier probe here compared before/after now() and passed vacuously,
// because two RPC calls can land inside one now() tick. No now(), and no
// now() + at most 1800 seconds, can coincidentally equal either constant,
// so a re-stamp moves a value by eight decades instead of hiding.
//
// ONE HONEST LIMITATION, stated rather than buried. F1 is BEHAVIOURALLY
// MASKED on its side effects: disarm it and the failed `SELECT * INTO
// v_sheet` leaves v_sheet an all-NULL rowtype, so the idempotency lookup
// (`WHERE split_sheet_id = v_sheet.id`) and the claim lookup (`WHERE
// subject_id = v_sheet.id`) can never match, and the function refuses
// claim_mismatch instead -- writing nothing either way. So the assertion
// that actually fails under the mutant is the outcome NAME, not a side
// effect. That name is route-visible and not cosmetic:
// mint-envelope/route.ts:1235 maps not_found to a 500 ("could not be
// recorded. Contact support") precisely because, as its own comment says,
// "there is no envelope row this could ever reconcile against", while
// :1242 maps claim_mismatch to a 503 "requires reconciliation" -- which
// would send an operator looking for a billed object belonging to a sheet
// that does not exist. The side-effect assertions still run on F1, over
// both the phantom id and the real sheet whose live claim the call
// carried; they are defence in depth, not the thing that closes it.
import { Client } from 'pg'
import { randomUUID } from 'node:crypto'

const PGHOST = process.env.PGHOST ?? '/private/tmp/pgtest'
const PGPORT = Number(process.env.PGPORT ?? 54329)
const PGDATABASE = process.env.PGDATABASE ?? 'preC2aTest'

const c = new Client({ host: PGHOST, port: PGPORT, user: 'postgres', database: PGDATABASE })
await c.connect()

const INITIATOR = '11111111-1111-1111-1111-111111111111'
const COLLAB_A = 'aaaaaaaa-0000-0000-0000-000000000003'

// See TIMESTAMPS in the header.
const ANCIENT = '2020-01-01T00:00:00+00:00'
const FAR_FUTURE = '2099-01-01T00:00:00+00:00'

let failures = 0
function ok(msg) { console.log('OK    ' + msg) }
function fail(msg) { console.log('FAIL  ' + msg); failures++ }

const createdSheets = []

async function newSheet(status = 'approved') {
  const { rows } = await c.query(
    `INSERT INTO public.split_sheets (initiator_user_id, song_name, status) VALUES ($1,'Song',$2) RETURNING id`,
    [INITIATOR, status]
  )
  createdSheets.push(rows[0].id)
  return rows[0].id
}

/** A party deliberately left with approval_token NULL, approved_at NULL
 * and approval_status 'pending': those three are exactly what the MUTATE
 * block writes, so starting them empty makes "nothing was written" a
 * direct assertion rather than an inference. 'pending' is mintable --
 * prepare_mint's objection gate (255:1106) tests for 'countered' only. */
async function newParty(sheetId, pct = 100) {
  const { rows } = await c.query(
    `INSERT INTO public.split_sheet_parties
       (split_sheet_id, collaborator_id, name, email, split_percentage, approval_status)
     VALUES ($1,$2,'Party','p@example.com',$3,'pending') RETURNING id`,
    [sheetId, COLLAB_A, pct]
  )
  return rows[0].id
}

const snapshotFor = (partyIds) => JSON.stringify(partyIds.map(id => ({ partyId: id, identity: {} })))
const signersFor = (partyIds) => JSON.stringify(partyIds.map((id, i) => ({
  party_id: id, docuseal_submitter_id: `sub-${i}`, signer_slug: `slug-${i}`,
})))

/** The three calls the real route makes before finalize_mint:
 * split_sheet_prepare_mint, split_sheet_begin_provider_mint (which is what
 * puts the claim into the claim_state='provider_in_flight' finalize_mint
 * now requires), and migration 216's record_esign_mint_provider. Any
 * non-ok here is reported as a named setup failure rather than left to
 * surface as a confusing refusal downstream. */
async function liveMint(sheetId, partyIds, claimToken, requestId, templateId = 'tmpl') {
  const prepared = (await c.query(
    'SELECT * FROM public.split_sheet_prepare_mint($1,$2,$3,$4,$5)',
    [sheetId, INITIATOR, claimToken, snapshotFor(partyIds), 900]
  )).rows[0]
  if (prepared.outcome !== 'ok') fail('setup: prepare_mint did not return ok: ' + JSON.stringify(prepared))

  const begun = (await c.query(
    'SELECT * FROM public.split_sheet_begin_provider_mint($1,$2,$3,$4)',
    [sheetId, INITIATOR, claimToken, prepared.fence_token]
  )).rows[0]
  if (begun.outcome !== 'ok' || begun.claim_state !== 'provider_in_flight') {
    fail('setup: begin_provider_mint did not reach provider_in_flight: ' + JSON.stringify(begun))
  }

  await c.query('SELECT public.record_esign_mint_provider($1,$2,$3,$4,$5)', [
    'split_sheet', sheetId, claimToken, requestId, templateId,
  ])

  // Backdate every claim stamp a fall-through could rewrite, and hand the
  // claim a lease no now() could reach. See TIMESTAMPS in the header.
  await c.query(
    `UPDATE public.esign_mint_claims
        SET claimed_at=$2::timestamptz, prepared_at=$2::timestamptz,
            provider_recorded_at=$2::timestamptz, provider_in_flight_at=$2::timestamptz,
            lease_expires_at=$3::timestamptz
      WHERE instrument_kind='split_sheet' AND subject_id=$1`,
    [sheetId, ANCIENT, FAR_FUTURE]
  )
  return prepared
}

/** The function under test. Returns { row } or { error }: the
 * required-parameter arm RAISEs, and a disarmed guard can make a later
 * statement raise too, and an uncaught throw here would report as a crash
 * rather than as THIS file's named probe failing. */
async function finalizeRaw(sheetId, claimToken, requestId, signersJson, { templateId = 'tmpl', fastLane = true } = {}) {
  try {
    const { rows } = await c.query(
      'SELECT * FROM public.split_sheet_finalize_mint($1,$2,$3,$4,$5,$6,$7)',
      [sheetId, claimToken, requestId, templateId, signersJson, fastLane, FAR_FUTURE]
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

/** Every row this sheet owns that a fall-through into the MUTATE block
 * could create or move, plus the two GLOBAL counts that catch a write
 * landing under a different sheet id. Captured before and after each
 * refusing call. */
async function captureState(sheetId) {
  const sheet = (await c.query('SELECT to_jsonb(t) AS row FROM public.split_sheets t WHERE t.id=$1', [sheetId])).rows[0]?.row ?? null
  const parties = (await c.query(
    `SELECT coalesce(jsonb_agg(to_jsonb(t) ORDER BY t.id), '[]'::jsonb) AS rows
       FROM public.split_sheet_parties t WHERE t.split_sheet_id=$1`, [sheetId])).rows[0].rows
  const envelopes = (await c.query(
    `SELECT coalesce(jsonb_agg(to_jsonb(t) ORDER BY t.id), '[]'::jsonb) AS rows
       FROM public.esign_envelopes t WHERE t.split_sheet_id=$1`, [sheetId])).rows[0].rows
  const signers = (await c.query(
    `SELECT coalesce(jsonb_agg(to_jsonb(s) ORDER BY s.id), '[]'::jsonb) AS rows
       FROM public.esign_envelope_signers s
       JOIN public.esign_envelopes e ON e.id = s.envelope_id
      WHERE e.split_sheet_id=$1`, [sheetId])).rows[0].rows
  const claim = await claimJson(sheetId)
  const claimCount = (await c.query('SELECT count(*)::int AS n FROM public.esign_mint_claims')).rows[0].n
  const envelopeCountAll = (await c.query('SELECT count(*)::int AS n FROM public.esign_envelopes')).rows[0].n
  const signerCountAll = (await c.query('SELECT count(*)::int AS n FROM public.esign_envelope_signers')).rows[0].n
  return { sheetId, sheet, parties, envelopes, signers, claim, claimCount, envelopeCountAll, signerCountAll }
}

/** Names every differing key so a failure says what moved, rather than
 * just that something did. */
function sameRow(label, what, before, after) {
  // Both NULL is a legitimate, asserted outcome: F1 calls this on a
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

/** The whole point of this file: a refusal from finalize_mint must leave
 * the local half of the mint UNWRITTEN and the billed provider object
 * RECONCILABLE. Eight assertions, all named. `expectStatus` is the status
 * the sheet actually held going in, asserted by name so "it was not
 * frozen to esign_pending" is stated rather than merely implied by the
 * column diff above it. */
function assertNoMint(label, before, after, expectStatus = null) {
  // (1) nothing minted, nothing touched -- `billed` included.
  if (JSON.stringify(before.envelopes) === JSON.stringify(after.envelopes)) {
    ok(`${label}: the sheet's envelope rows are unchanged (${after.envelopes.length} row(s)) -- no envelope was inserted`)
  } else {
    fail(`${label}: a refusal changed the envelope rows -- before=${JSON.stringify(before.envelopes)} after=${JSON.stringify(after.envelopes)}`)
  }
  // (2) an envelope written under some OTHER sheet id would miss (1).
  if (after.envelopeCountAll === before.envelopeCountAll) ok(`${label}: the esign_envelopes table count is unchanged (${after.envelopeCountAll}) -- no envelope anywhere`)
  else fail(`${label}: the esign_envelopes table moved from ${before.envelopeCountAll} to ${after.envelopeCountAll} across a refusal`)
  // (3) the signer rows, per sheet and globally.
  if (JSON.stringify(before.signers) === JSON.stringify(after.signers)) {
    ok(`${label}: the sheet's envelope signer rows are unchanged (${after.signers.length} row(s))`)
  } else {
    fail(`${label}: a refusal changed the signer rows -- before=${JSON.stringify(before.signers)} after=${JSON.stringify(after.signers)}`)
  }
  if (after.signerCountAll === before.signerCountAll) ok(`${label}: the esign_envelope_signers table count is unchanged (${after.signerCountAll})`)
  else fail(`${label}: the esign_envelope_signers table moved from ${before.signerCountAll} to ${after.signerCountAll} across a refusal`)
  // (4) no freeze, no all_approved_at movement.
  sameRow(label, 'split_sheets row', before.sheet, after.sheet)
  // (5) the freeze, named rather than implied.
  if (expectStatus !== null) {
    if (after.sheet && after.sheet.status === expectStatus) ok(`${label}: the sheet still reads '${expectStatus}' -- it was NOT frozen to esign_pending`)
    else fail(`${label}: the sheet reads '${after.sheet?.status}', expected '${expectStatus}' -- a refusal moved its status`)
  }
  // (6) no fast-lane back-fill, no approved_at, no bearer token.
  if (JSON.stringify(before.parties) === JSON.stringify(after.parties)) {
    ok(`${label}: all ${after.parties.length} party row(s) are byte-identical across the refusal`)
  } else {
    fail(`${label}: a refusal mutated the party rows -- before=${JSON.stringify(before.parties)} after=${JSON.stringify(after.parties)}`)
  }
  const tokened = after.parties.filter(p => p.approval_token !== null)
  if (tokened.length === 0) ok(`${label}: no party holds an approval_token -- the refusal minted no bearer credential (asserted directly, the set starts NULL)`)
  else fail(`${label}: a refusal minted an approval_token for ${tokened.length} party row(s)`)
  // (7) THE MONEY ASSERTION: the claim row is the only pointer from this
  // sheet to the already-billed DocuSeal object, and complete_esign_mint_claim
  // deletes it. See the header.
  if (before.claim === null && after.claim === null) {
    ok(`${label}: no mint claim exists for this sheet, before or after`)
  } else if (before.claim === null) {
    fail(`${label}: a refusal CREATED a mint claim -- ${JSON.stringify(after.claim)}`)
  } else if (after.claim === null) {
    fail(`${label}: a refusal DELETED the mint claim, destroying the only pointer to the billed provider object -- ${JSON.stringify(before.claim)}`)
  } else {
    sameRow(label, 'mint claim row', before.claim, after.claim)
    if (after.claim.provider_request_id === before.claim.provider_request_id
        && after.claim.provider_template_id === before.claim.provider_template_id
        && after.claim.provider_request_id !== null) {
      ok(`${label}: the claim's provider identifiers are PRESERVED for reconciliation (request_id=${after.claim.provider_request_id}, template_id=${after.claim.provider_template_id})`)
    } else {
      fail(`${label}: the claim's provider identifiers moved or are absent -- before=(${before.claim.provider_request_id}, ${before.claim.provider_template_id}) after=(${after.claim.provider_request_id}, ${after.claim.provider_template_id})`)
    }
  }
  // (8) a claim deleted, or invented under another subject id, would miss (7).
  if (after.claimCount === before.claimCount) ok(`${label}: the esign_mint_claims table count is unchanged (${after.claimCount})`)
  else fail(`${label}: the claim table moved from ${before.claimCount} to ${after.claimCount} across a refusal`)
}

/** The must-succeed side, asserting the mint DID happen -- all six writes
 * the MUTATE block performs, named individually. Without this, every
 * byte-identity assertion above could be green over columns nothing in
 * this code path ever writes. */
async function assertMinted(label, sheetId, row, requestId) {
  if (row && row.outcome === 'ok' && row.envelope_id && row.sheet_status === 'esign_pending') {
    ok(`${label}: the identical call succeeds (ok, esign_pending, envelope ${row.envelope_id})`)
  } else {
    fail(`${label}: expected ok/esign_pending with an envelope id, got: ${JSON.stringify(row)}`)
    return
  }
  const st = await captureState(sheetId)
  if (st.envelopes.length === 1 && st.envelopes[0].docuseal_submission_id === requestId) ok(`${label}: (1/6) exactly one esign_envelopes row exists, naming provider request ${requestId}`)
  else fail(`${label}: (1/6) expected one envelope naming ${requestId}, got ${JSON.stringify(st.envelopes)}`)

  if (st.signers.length === st.parties.length) ok(`${label}: (2/6) one esign_envelope_signers row per party (${st.signers.length})`)
  else fail(`${label}: (2/6) expected ${st.parties.length} signer row(s), got ${st.signers.length}`)

  if (st.parties.every(p => p.approval_status === 'approved' && p.approved_at !== null)) ok(`${label}: (3/6) the fast-lane back-fill approved every party`)
  else fail(`${label}: (3/6) the fast-lane back-fill did not land -- ${JSON.stringify(st.parties.map(p => [p.approval_status, p.approved_at]))}`)

  if (st.sheet.status === 'esign_pending' && st.sheet.all_approved_at !== null) ok(`${label}: (4/6) the sheet is frozen to esign_pending and all_approved_at is stamped`)
  else fail(`${label}: (4/6) expected esign_pending with all_approved_at set, got status=${st.sheet.status} all_approved_at=${st.sheet.all_approved_at}`)

  // The expiry is asserted against the 2099 constant handed to the call,
  // not against a wall clock, for the reason in the header.
  const far = new Date(FAR_FUTURE).getTime()
  if (st.parties.every(p => p.approval_token !== null && new Date(p.token_expires_at).getTime() === far)) {
    ok(`${label}: (5/6) a fresh approval_token was minted for every tokenless party, expiring at the 2099 value the call passed`)
  } else {
    fail(`${label}: (5/6) a party is still tokenless or carries the wrong expiry -- ${JSON.stringify(st.parties.map(p => [p.approval_token, p.token_expires_at]))}`)
  }

  if (st.claim === null) ok(`${label}: (6/6) complete_esign_mint_claim removed the claim row -- the mint is closed out`)
  else fail(`${label}: (6/6) the claim row survived a successful mint -- ${JSON.stringify(st.claim)}`)
}

// ── F1 — not_found: a phantom sheet id, every other argument live ───────
// The call carries a real claim token, a real provider request id already
// recorded against a real provider_in_flight claim, and that sheet's real
// signer set, so the sheet id is the only thing wrong with it. See the
// ONE HONEST LIMITATION note in the header for what the mutant actually
// changes here (the outcome NAME, route-visible at
// mint-envelope/route.ts:1235 vs :1242) and what it does not.
{
  const label = 'F1 not_found'
  const sheet = await newSheet('approved')
  const p = await newParty(sheet)
  const claimToken = randomUUID()
  const requestId = 'req-finalize-guard-f1'
  await liveMint(sheet, [p], claimToken, requestId)

  const phantom = randomUUID()
  const beforePhantom = await captureState(phantom)
  const beforeReal = await captureState(sheet)

  const { row, error } = await finalizeRaw(phantom, claimToken, requestId, signersFor([p]))
  if (error) fail(`${label}: the call raised instead of refusing: ${JSON.stringify(error)}`)
  else if (row.outcome === 'not_found') ok(`${label}: a phantom sheet id is refused (not_found) -- not claim_mismatch, which is the outcome a disarmed guard produces and which the route maps to a different status and message`)
  else fail(`${label}: expected not_found, got: ${JSON.stringify(row)}`)

  if (row && row.sheet_id === null && row.sheet_status === null && row.envelope_id === null) {
    ok(`${label}: the refusal discloses nothing (all three payload columns NULL)`)
  } else if (row) {
    fail(`${label}: expected an all-NULL payload beside the outcome, got: ${JSON.stringify(row)}`)
  }

  assertNoMint(`${label} (phantom subject)`, beforePhantom, await captureState(phantom))
  // The real sheet whose LIVE claim and signer set the refused call
  // carried. If a disarmed guard ever did reach the MUTATE block, this is
  // the sheet it would write against.
  assertNoMint(`${label} (the real sheet whose live claim was used)`, beforeReal, await captureState(sheet), 'approved')

  // Must-succeed partner: the BYTE-IDENTICAL call with the real sheet id.
  // Proves the refusal was about the sheet id and not about the claim
  // token, the provider request id, the signer set, the argument order or
  // a dead RPC -- and that the refused call was one keystroke away from
  // minting.
  const { row: minted, error: mintErr } = await finalizeRaw(sheet, claimToken, requestId, signersFor([p]))
  if (mintErr) fail(`${label} (must-succeed): the call raised: ${JSON.stringify(mintErr)}`)
  else await assertMinted(`${label} (must-succeed, real sheet id)`, sheet, minted, requestId)
}

// ── F2 — frozen: an EXECUTED sheet, reached through a fully live mint ───
// This guard sits past the claim check, the objection gate, the digest
// re-check and the signer-set check, so the setup is a real in-flight
// mint with the sheet then set to 'executed' (status is not part of the
// agreement digest, so the digest still matches -- which is exactly why
// this guard has to exist as its own check). Disarmed, the function
// performs all six MUTATE writes on signed evidence and deletes the claim
// that points at the already-billed DocuSeal object.
{
  const label = 'F2 frozen'
  const sheet = await newSheet('approved')
  const p = await newParty(sheet)
  const claimToken = randomUUID()
  const requestId = 'req-finalize-guard-f2'
  await liveMint(sheet, [p], claimToken, requestId)

  // The one fact under test. Migration 237's client guard bypasses for a
  // privileged session (auth.role() NULL in this harness, mirroring
  // service_role), which is why a direct UPDATE is the right setup here
  // and not a hole.
  await c.query(`UPDATE public.split_sheets SET status='executed' WHERE id=$1`, [sheet])
  const beforeSt = await captureState(sheet)
  if (beforeSt.sheet.status === 'executed' && beforeSt.sheet.all_approved_at === null
      && beforeSt.parties.every(x => x.approval_token === null && x.approved_at === null && x.approval_status === 'pending')
      && beforeSt.envelopes.length === 0 && beforeSt.claim && beforeSt.claim.claim_state === 'provider_in_flight'
      && beforeSt.claim.provider_request_id === requestId) {
    ok(`${label}: setup is the state the guard is supposed to see -- executed sheet, live provider_in_flight claim naming ${requestId}, no envelope, no token, no approval`)
  } else {
    fail(`${label}: setup is not what this block assumes: ${JSON.stringify(beforeSt)}`)
  }

  const { row, error } = await finalizeRaw(sheet, claimToken, requestId, signersFor([p]))
  if (error) fail(`${label}: the call raised instead of refusing: ${JSON.stringify(error)}`)
  else if (row.outcome === 'frozen') ok(`${label}: an executed sheet is refused (frozen) -- a mint never writes over signed evidence`)
  else fail(`${label}: expected frozen, got: ${JSON.stringify(row)}`)

  if (row && row.envelope_id === null) ok(`${label}: the refusal returns no envelope id`)
  else if (row) fail(`${label}: the refusal returned an envelope id: ${JSON.stringify(row)}`)
  if (row && row.sheet_status === 'executed') ok(`${label}: the refusal reports the sheet's real status back (executed)`)
  else if (row) fail(`${label}: expected sheet_status executed in the refusal row, got: ${JSON.stringify(row)}`)

  assertNoMint(label, beforeSt, await captureState(sheet), 'executed')

  // Must-succeed partner: the BYTE-IDENTICAL call with the sheet's status
  // put back to 'approved' -- one column, one value, nothing else touched.
  // Proves the refusal was about 'executed' and not about the claim, the
  // digest, the signer set or a dead RPC, and proves the MUTATE block is
  // reachable from this exact setup, which is what stops every
  // byte-identity assertion above from being vacuous.
  await c.query(`UPDATE public.split_sheets SET status='approved' WHERE id=$1`, [sheet])
  const { row: minted, error: mintErr } = await finalizeRaw(sheet, claimToken, requestId, signersFor([p]))
  if (mintErr) fail(`${label} (must-succeed): the call raised: ${JSON.stringify(mintErr)}`)
  else await assertMinted(`${label} (must-succeed, status put back to approved)`, sheet, minted, requestId)
}

// ── Final sweep over everything this file created ──────────────────────
// Each block mints EXACTLY ONCE, in its must-succeed partner. Two sheets,
// two envelopes, two signer rows, two sheets frozen to esign_pending, no
// claim left behind, and -- the assertion that matters for F2 -- no sheet
// left reading 'executed', because the only one that ever did was put
// back deliberately rather than demoted by a refusal.
{
  const envelopes = (await c.query(
    `SELECT count(*)::int AS n FROM public.esign_envelopes WHERE split_sheet_id = ANY($1::uuid[])`,
    [createdSheets])).rows[0].n
  if (envelopes === 2) ok(`final sweep: exactly 2 envelopes across the ${createdSheets.length} sheets this probe created -- one per must-succeed partner, none from a refusal`)
  else fail(`final sweep: expected exactly 2 envelope rows across this probe's sheets, found ${envelopes}`)

  const signers = (await c.query(
    `SELECT count(*)::int AS n FROM public.esign_envelope_signers s
       JOIN public.esign_envelopes e ON e.id = s.envelope_id
      WHERE e.split_sheet_id = ANY($1::uuid[])`, [createdSheets])).rows[0].n
  if (signers === 2) ok('final sweep: exactly 2 envelope signer rows exist -- one per minted envelope')
  else fail(`final sweep: expected exactly 2 signer rows across this probe's sheets, found ${signers}`)

  const { rows: statuses } = await c.query(
    `SELECT status, count(*)::int AS n FROM public.split_sheets
      WHERE id = ANY($1::uuid[]) GROUP BY status`, [createdSheets])
  const byStatus = Object.fromEntries(statuses.map(r => [r.status, r.n]))
  if (byStatus.esign_pending === 2 && Object.keys(byStatus).length === 1) {
    ok('final sweep: both sheets read esign_pending -- each frozen by its own successful mint, and none left reading executed')
  } else {
    fail(`final sweep: expected both sheets at esign_pending, got ${JSON.stringify(byStatus)}`)
  }

  const claims = (await c.query(
    `SELECT count(*)::int AS n FROM public.esign_mint_claims
      WHERE instrument_kind='split_sheet' AND subject_id = ANY($1::uuid[])`, [createdSheets])).rows[0].n
  if (claims === 0) ok('final sweep: no mint claim is left open for any sheet this probe created')
  else fail(`final sweep: ${claims} mint claim(s) left open across this probe's sheets`)
}

await c.end()

if (failures > 0) {
  console.log(`\n${failures} failure(s).`)
  process.exit(1)
}
console.log('\nAll finalize_mint guard probes passed.')
