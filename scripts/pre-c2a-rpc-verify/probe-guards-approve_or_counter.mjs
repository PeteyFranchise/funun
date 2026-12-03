// The ESCAPED refusal sites in public.split_sheet_approve_or_counter --
// the party-response RPC that stands between a collaborator's objection
// and an irreversible DocuSeal charge. Added 2026-12-03 after a mutation
// sweep over all 48 refusal sites in migration 255 found that disarming
// any of this function's three not_found sites, its expired site, or the
// SECOND arm of its counter fence (provider_request_id IS NOT NULL) left
// the whole harness exiting 0.
//
// Every behavioural block below asserts the PROTECTED STATE, never just
// the outcome string: no counter landed on the party row, no
// counter_proposal written, no approved_at stamped, the sheet's own status
// unmoved, the claim row and its provider identifiers byte-identical, no
// duplicate claim, and no envelope. A probe that only checked
// `outcome === 'not_found'` would pass over an RPC that returned
// not_found for every input, which is the exact failure mode this repo
// keeps hitting. Every must-fail block is paired with a must-succeed
// partner proving the probe is not green for a trivial reason.
//
//   G-1  not_found, cause 1 -- NO PARTY MATCHES THE TOKEN (the unlocked
//        resolve, `IF v_sheet_id IS NULL`). Behavioural: outcome plus an
//        all-NULL payload plus a proof that nothing anywhere moved.
//   G-2  not_found, cause 2 -- THE SHEET ROW IS GONE AFTER THE TOKEN
//        RESOLVED (the `IF NOT FOUND` on the sheet lock). Reached with a
//        real two-session race: a second session holds the sheet lock,
//        the RPC resolves its party, blocks, and the lock holder deletes
//        the sheet before committing.
//   G-3  not_found, cause 3 -- THE TOKEN NO LONGER MATCHES A PARTY OF
//        THIS SHEET UNDER THE LOCK (the `IF NOT FOUND` on the re-resolve,
//        e.g. a concurrent send-for-approval regenerated it). Same race
//        choreography, with a token rotation instead of a delete. This is
//        the one not_found site whose payload is DISTINGUISHABLE -- it
//        returns the real sheet id, song_name and status where the other
//        two return NULLs -- and the one whose disarm actually mutates
//        state: the fall-through flips the sheet to 'countered' while no
//        party ever countered.
//   G-4  expired -- a deliberately backdated token_expires_at (the year
//        2020, not a near-now value: an earlier probe on this harness
//        passed vacuously because two RPC calls landed in the same now()
//        tick). Covered on BOTH actions, because this guard sits above
//        the approve branch as well as the counter branch.
//   G-5  mint_in_progress, COUNTER-FENCE ARM 2 -- `provider_request_id IS
//        NOT NULL`. Set up so arm 1 CANNOT fire (claim_state='prepared',
//        which is neither 'provider_in_flight' nor
//        'legacy_provider_pending') and arm 3 CANNOT fire (the lease is
//        backdated into 2020), and those two preconditions are asserted
//        before the refusal is, so this test can never silently decay
//        into a re-test of an arm its siblings already cover. Paired with
//        the owner-ratified rule that an APPROVE in the same state still
//        succeeds, because approvals are additive assent and do not change
//        what the PDF says.
//   G-6  STRUCTURAL, and labelled as such: the three not_found guards'
//        source text, read back out of the live catalog with
//        pg_get_functiondef. This exists because two of the three are
//        BEHAVIOURALLY MASKED -- see the long note above the G-6 block for
//        the proof. It asserts the guard is still written, which is the
//        silent-deletion risk the sweep named, and it asserts nothing
//        else; it carries a negative control so a matcher that matched
//        everything would fail.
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

// A timestamp no now() could ever coincidentally equal, in either
// direction. The harness's own standing lesson: a near-now value makes a
// "was this re-stamped?" assertion pass vacuously when two calls land in
// the same now() tick.
const LONG_DEAD = '2020-01-01T00:00:00.000Z'
const FAR_FUTURE = '2099-01-01T00:00:00.000Z'

let tokenSeq = 0
const nextToken = () => `aoc-guard-${process.pid}-${Date.now()}-${tokenSeq++}`
const sleep = ms => new Promise(r => setTimeout(r, ms))

let failures = 0
function ok(msg) { console.log('OK    ' + msg) }
function fail(msg) { console.log('FAIL  ' + msg); failures++ }

// ─── Helpers ───────────────────────────────────────────────────────────

async function newSheet(status = 'pending_approval') {
  const { rows } = await c.query(
    `INSERT INTO public.split_sheets (initiator_user_id, song_name, status) VALUES ($1,'Song',$2) RETURNING id`,
    [INITIATOR, status]
  )
  return rows[0].id
}

async function newParty(sheetId, collaboratorId, pct, approvalStatus = 'pending', tokenExpiresAt = FAR_FUTURE) {
  const { rows } = await c.query(
    `INSERT INTO public.split_sheet_parties
       (split_sheet_id, collaborator_id, name, email, split_percentage, approval_status, approval_token, token_expires_at)
     VALUES ($1,$2,'Party','p@example.com',$3,$4,$5,$6)
     RETURNING id, approval_token`,
    [sheetId, collaboratorId, pct, approvalStatus, nextToken(), tokenExpiresAt]
  )
  return rows[0]
}

async function counterByToken(token, split, client = c) {
  return (await client.query(
    `SELECT * FROM public.split_sheet_approve_or_counter($1,'counter',$2)`,
    [token, split]
  )).rows[0]
}

async function approveByToken(token, client = c) {
  return (await client.query(
    `SELECT * FROM public.split_sheet_approve_or_counter($1,'approve',NULL)`,
    [token]
  )).rows[0]
}

/** The whole party row, so an assertion can compare EVERY field rather
 * than the one the test happens to be thinking about. */
async function partyRow(partyId) {
  const { rows } = await c.query(
    `SELECT id, approval_status, counter_proposal, approval_token, token_expires_at, approved_at
       FROM public.split_sheet_parties WHERE id = $1`,
    [partyId]
  )
  return rows[0] ?? null
}

async function sheetRow(sheetId) {
  const { rows } = await c.query(
    `SELECT id, status, all_approved_at FROM public.split_sheets WHERE id = $1`,
    [sheetId]
  )
  return rows[0] ?? null
}

async function claimRows(sheetId) {
  const { rows } = await c.query(
    `SELECT instrument_kind, subject_id, actor_user_id, claim_token, claim_state, fence_token,
            lease_expires_at, provider_request_id, provider_template_id, provider_recorded_at,
            provider_in_flight_at
       FROM public.esign_mint_claims
      WHERE instrument_kind = 'split_sheet' AND subject_id = $1`,
    [sheetId]
  )
  return rows
}

async function envelopeCount(sheetId) {
  return (await c.query(
    'SELECT count(*)::int AS n FROM public.esign_envelopes WHERE split_sheet_id = $1',
    [sheetId]
  )).rows[0].n
}

async function prepare(sheetId, partyIds, claimToken, leaseSeconds = 900) {
  const snapshot = JSON.stringify(partyIds.map(id => ({ partyId: id, identity: {} })))
  return (await c.query(
    'SELECT * FROM public.split_sheet_prepare_mint($1,$2,$3,$4,$5)',
    [sheetId, INITIATOR, claimToken, snapshot, leaseSeconds]
  )).rows[0]
}

async function recordProvider(sheetId, claimToken, requestId, templateId = 'tmpl') {
  return (await c.query('SELECT public.record_esign_mint_provider($1,$2,$3,$4,$5) AS recorded', [
    'split_sheet', sheetId, claimToken, requestId, templateId,
  ])).rows[0].recorded
}

/** Every payload column of the RETURNS TABLE except `outcome`. Named once
 * so an all-NULL assertion cannot quietly check three of them. */
const PAYLOAD_COLUMNS = [
  'sheet_id', 'party_id', 'party_name', 'sheet_song_name',
  'sheet_status', 'initiator_user_id', 'party_transitioned', 'counter_split',
]

function assertAllNullPayload(label, row) {
  const nonNull = PAYLOAD_COLUMNS.filter(k => row[k] !== null && row[k] !== undefined)
  if (nonNull.length === 0) ok(`${label}: every payload column came back NULL (${PAYLOAD_COLUMNS.length} checked)`)
  else fail(`${label}: expected an all-NULL payload, but these came back set: ${JSON.stringify(Object.fromEntries(nonNull.map(k => [k, row[k]])))}`)
}

function sameRow(a, b) { return JSON.stringify(a) === JSON.stringify(b) }

/** Opens a second session, takes the SAME sheet row lock the RPC takes
 * (FOR NO KEY UPDATE, which self-conflicts), runs `duringLock` while the
 * RPC is parked on it, then commits. Returns the RPC's row.
 *
 * The RPC's own `SET LOCAL lock_timeout = '3s'` is the reason the pause is
 * 400ms and not longer: the lock holder has to commit well inside that
 * window or the call under test loses on 55P03 instead of reaching the
 * guard. The caller session also carries a statement_timeout safety net so
 * a regression that removed the lock wait entirely fails fast instead of
 * hanging CI as unexplained flakiness. */
async function raceUnderSheetLock(sheetId, token, duringLock) {
  const holder = new Client({ host: PGHOST, port: PGPORT, user: 'postgres', database: PGDATABASE })
  const caller = new Client({ host: PGHOST, port: PGPORT, user: 'postgres', database: PGDATABASE })
  await holder.connect()
  await caller.connect()
  try {
    await holder.query('BEGIN')
    await holder.query('SELECT id FROM public.split_sheets WHERE id = $1 FOR NO KEY UPDATE', [sheetId])
    await caller.query("SET statement_timeout = '10s'")

    // Dispatched, deliberately NOT awaited: the RPC resolves its party by
    // token (an unlocked read, which succeeds) and then parks on the sheet
    // lock this test is holding.
    const pending = caller.query(
      `SELECT * FROM public.split_sheet_approve_or_counter($1,'counter',$2)`,
      [token, 60]
    )
    await sleep(400)
    await duringLock(holder)
    await holder.query('COMMIT')
    return (await pending).rows[0]
  } finally {
    await holder.end()
    await caller.end()
  }
}

// ─── G-1  not_found, cause 1: no party matches the token ────────────────
// The unlocked resolve found nothing, so there is no sheet to lock and no
// party to respond for. The protected state is the whole database: a token
// nobody issued must move nothing at all.
{
  // A real, untouched sheet standing alongside the refusal, so "nothing
  // moved" is checked against a row that COULD have moved rather than
  // against an empty database.
  const control = await newSheet('pending_approval')
  const controlParty = await newParty(control, COLLAB_A, 100, 'pending')

  const beforeParty = await partyRow(controlParty.id)
  const beforeSheet = await sheetRow(control)
  const beforeCounts = (await c.query(`
    SELECT (SELECT count(*)::int FROM public.split_sheets)            AS sheets,
           (SELECT count(*)::int FROM public.split_sheet_parties)     AS parties,
           (SELECT count(*)::int FROM public.esign_mint_claims)       AS claims,
           (SELECT count(*)::int FROM public.esign_envelopes)         AS envelopes,
           (SELECT count(*)::int FROM public.split_sheet_parties
             WHERE approval_status <> 'pending')                      AS responded
  `)).rows[0]

  const refused = await counterByToken('no-such-token-' + randomUUID(), 55)

  if (refused.outcome === 'not_found') ok('G-1: a counter whose token matches no party at all is refused (not_found)')
  else fail('G-1: expected not_found, got: ' + JSON.stringify(refused))

  assertAllNullPayload('G-1', refused)

  const afterCounts = (await c.query(`
    SELECT (SELECT count(*)::int FROM public.split_sheets)            AS sheets,
           (SELECT count(*)::int FROM public.split_sheet_parties)     AS parties,
           (SELECT count(*)::int FROM public.esign_mint_claims)       AS claims,
           (SELECT count(*)::int FROM public.esign_envelopes)         AS envelopes,
           (SELECT count(*)::int FROM public.split_sheet_parties
             WHERE approval_status <> 'pending')                      AS responded
  `)).rows[0]

  if (sameRow(beforeCounts, afterCounts)) ok('G-1: no row was created, deleted or responded anywhere (sheets/parties/claims/envelopes/responded all unchanged)')
  else fail(`G-1: the database moved on an unknown-token refusal: before ${JSON.stringify(beforeCounts)} after ${JSON.stringify(afterCounts)}`)

  if (sameRow(beforeParty, await partyRow(controlParty.id))) ok('G-1: the control party row is byte-identical (approval_status, counter_proposal, token, expiry, approved_at)')
  else fail('G-1: the control party row changed on an unknown-token refusal')

  if (sameRow(beforeSheet, await sheetRow(control))) ok('G-1: the control sheet row is byte-identical (status, all_approved_at)')
  else fail('G-1: the control sheet row changed on an unknown-token refusal')

  // ── G-1 must-succeed partner: the SAME control sheet's real token
  // counters normally, so the refusal above cannot be the RPC refusing
  // everything it is handed.
  const landed = await counterByToken(controlParty.approval_token, 55)
  const afterParty = await partyRow(controlParty.id)
  const afterSheet = await sheetRow(control)
  if (
    landed.outcome === 'ok' &&
    landed.party_transitioned === true &&
    Number(landed.counter_split) === 55 &&
    afterParty.approval_status === 'countered' &&
    Number(afterParty.counter_proposal) === 55 &&
    afterSheet.status === 'countered'
  ) ok('G-1 partner: the control sheet\'s REAL token counters normally (party countered at 55, sheet countered)')
  else fail('G-1 partner: a valid counter did not land: ' + JSON.stringify({ landed, afterParty, afterSheet }))
}

// ─── G-2  not_found, cause 2: the sheet row is gone after the token
// resolved ──────────────────────────────────────────────────────────────
// Not reachable without concurrency: split_sheet_parties.split_sheet_id is
// NOT NULL and cascades on delete, so a party can never outlive its sheet
// at rest. It CAN outlive it for the width of this function, between the
// unlocked resolve and the lock acquisition, which is exactly the window
// this guard exists for.
{
  const sheet = await newSheet('pending_approval')
  const pA = await newParty(sheet, COLLAB_A, 100, 'pending')

  const refused = await raceUnderSheetLock(sheet, pA.approval_token, async holder => {
    await holder.query('DELETE FROM public.split_sheets WHERE id = $1', [sheet])
  })

  if (refused.outcome === 'not_found') ok('G-2: a counter whose sheet was deleted while the call waited on the sheet lock is refused (not_found)')
  else fail('G-2: expected not_found, got: ' + JSON.stringify(refused))

  assertAllNullPayload('G-2', refused)

  // The race really did land -- otherwise this would be a test of G-1's
  // cause wearing G-2's name.
  if (await sheetRow(sheet) === null) ok('G-2: the racing delete really did commit (the sheet row is gone)')
  else fail('G-2: the sheet still exists, so the race never happened and this test proves nothing')

  const orphan = (await c.query('SELECT count(*)::int AS n FROM public.split_sheet_parties WHERE id = $1', [pA.id])).rows[0].n
  if (orphan === 0) ok('G-2: the party row went with it and no response was recorded against a deleted sheet')
  else fail('G-2: a party row survived its deleted sheet')

  if ((await claimRows(sheet)).length === 0) ok('G-2: no claim row was created for the vanished sheet')
  else fail('G-2: a claim row exists for the vanished sheet')
}
// ── G-2 must-succeed partner: the IDENTICAL choreography, with the lock
// holder committing without deleting anything. The counter must then land.
// This is what proves the refusal above came from the delete and not from
// the blocking, the dispatch, or the 400ms pause.
{
  const sheet = await newSheet('pending_approval')
  const pA = await newParty(sheet, COLLAB_A, 100, 'pending')

  const landed = await raceUnderSheetLock(sheet, pA.approval_token, async () => { /* nothing happens */ })

  const afterParty = await partyRow(pA.id)
  const afterSheet = await sheetRow(sheet)
  if (
    landed.outcome === 'ok' &&
    landed.sheet_id === sheet &&
    landed.party_id === pA.id &&
    landed.party_transitioned === true &&
    afterParty.approval_status === 'countered' &&
    Number(afterParty.counter_proposal) === 60 &&
    afterSheet.status === 'countered'
  ) ok('G-2 partner: the same race, with nothing deleted, lets the counter land after the lock is released')
  else fail('G-2 partner: the counter did not land through an otherwise identical race: ' + JSON.stringify({ landed, afterParty, afterSheet }))
}

// ─── G-3  not_found, cause 3: the token no longer matches a party of this
// sheet under the lock ──────────────────────────────────────────────────
// The sheet survives; the TOKEN does not. A concurrent
// send_for_approval regenerating approval_token is the real-world source,
// and the migration's own comment names it. This is the one not_found site
// with a distinguishable payload (the real sheet id, song_name and status)
// and the one whose disarm MUTATES money-adjacent state: with the refusal
// removed, v_party is an all-NULL rowtype, the party UPDATE matches zero
// rows, and the sheet UPDATE still fires -- flipping the sheet to
// 'countered' when no party ever countered.
{
  const sheet = await newSheet('pending_approval')
  const pA = await newParty(sheet, COLLAB_A, 100, 'pending')
  const rotatedTo = nextToken()

  const beforeSheet = await sheetRow(sheet)

  const refused = await raceUnderSheetLock(sheet, pA.approval_token, async holder => {
    await holder.query('UPDATE public.split_sheet_parties SET approval_token = $2 WHERE id = $1', [pA.id, rotatedTo])
  })

  if (refused.outcome === 'not_found') ok('G-3: a counter whose token was rotated while the call waited on the sheet lock is refused (not_found)')
  else fail('G-3: expected not_found, got: ' + JSON.stringify(refused))

  // The discriminator. Sites 1 and 2 return NULL here; only site 3 can
  // return the sheet it just locked. Without this assertion the test could
  // not tell which of the three guards refused.
  if (refused.sheet_id === sheet && refused.sheet_song_name === 'Song' && refused.sheet_status === 'pending_approval' && refused.initiator_user_id === INITIATOR)
    ok('G-3: the refusal carries the LOCKED sheet (id, song_name, status, initiator) -- so it came from the post-lock re-resolve, not from either earlier not_found site')
  else fail('G-3: the refusal payload does not identify the locked sheet, so the wrong guard refused: ' + JSON.stringify(refused))

  if (refused.party_id === null && refused.party_transitioned === null && refused.counter_split === null)
    ok('G-3: no party is named and no transition is claimed')
  else fail('G-3: the refusal named a party or claimed a transition: ' + JSON.stringify(refused))

  const afterParty = await partyRow(pA.id)
  if (afterParty.approval_status === 'pending' && afterParty.counter_proposal === null && afterParty.approved_at === null)
    ok('G-3: the counter did NOT land on the party row (still pending, no counter_proposal, no approved_at)')
  else fail('G-3: the party row was mutated by a refused call: ' + JSON.stringify(afterParty))

  if (afterParty.approval_token === rotatedTo) ok('G-3: the rotated token is intact -- the refused call did not clobber it')
  else fail('G-3: the rotated token was altered: ' + JSON.stringify(afterParty))

  const afterSheet = await sheetRow(sheet)
  if (sameRow(beforeSheet, afterSheet)) ok('G-3: the sheet row is byte-identical -- it was NOT flipped to countered by the fall-through')
  else fail(`G-3: the sheet moved on a refused call: before ${JSON.stringify(beforeSheet)} after ${JSON.stringify(afterSheet)}`)

  if (await envelopeCount(sheet) === 0 && (await claimRows(sheet)).length === 0)
    ok('G-3: no envelope and no claim row were created')
  else fail('G-3: an envelope or claim row appeared on a refused call')

  // ── G-3 must-succeed partner: the token that REPLACED it works. This
  // proves the sheet is still perfectly counterable and that the refusal
  // was about the dead token and nothing else.
  const landed = await counterByToken(rotatedTo, 42)
  const landedParty = await partyRow(pA.id)
  if (
    landed.outcome === 'ok' &&
    landed.sheet_id === sheet &&
    landed.party_id === pA.id &&
    Number(landed.counter_split) === 42 &&
    landedParty.approval_status === 'countered' &&
    Number(landedParty.counter_proposal) === 42 &&
    (await sheetRow(sheet)).status === 'countered'
  ) ok('G-3 partner: the ROTATED token counters normally on the same sheet and party')
  else fail('G-3 partner: the rotated token did not work: ' + JSON.stringify({ landed, landedParty }))
}

// ─── G-4  expired ──────────────────────────────────────────────────────
// token_expires_at is set to 2020-01-01, decades out, on purpose: a
// near-now expiry can be satisfied by the same now() tick that the call
// itself reads, which is how an earlier probe on this harness passed
// vacuously. The same distance also makes the "was it re-stamped?"
// assertion below meaningful.
{
  const sheet = await newSheet('pending_approval')
  const pCounter = await newParty(sheet, COLLAB_A, 50, 'pending', LONG_DEAD)
  const pApprove = await newParty(sheet, COLLAB_B, 50, 'pending', LONG_DEAD)

  const beforeSheet = await sheetRow(sheet)
  const beforeCounterParty = await partyRow(pCounter.id)
  const beforeApproveParty = await partyRow(pApprove.id)

  const refusedCounter = await counterByToken(pCounter.approval_token, 70)
  if (refusedCounter.outcome === 'expired') ok('G-4: a counter on an expired token is refused (expired)')
  else fail('G-4: expected expired on counter, got: ' + JSON.stringify(refusedCounter))

  // The expired payload is the identified-but-refused shape: sheet and
  // party named, party_transitioned explicitly FALSE (not NULL), no
  // counter echoed back.
  if (
    refusedCounter.sheet_id === sheet &&
    refusedCounter.party_id === pCounter.id &&
    refusedCounter.party_transitioned === false &&
    refusedCounter.counter_split === null
  ) ok('G-4: the expired refusal names the sheet and party, reports party_transitioned=false, and echoes no counter')
  else fail('G-4: unexpected expired payload: ' + JSON.stringify(refusedCounter))

  const afterCounterParty = await partyRow(pCounter.id)
  if (sameRow(beforeCounterParty, afterCounterParty))
    ok('G-4: the party row is byte-identical after the expired counter (still pending, no counter_proposal)')
  else fail('G-4: the party row was mutated by an expired counter: ' + JSON.stringify({ beforeCounterParty, afterCounterParty }))

  if (new Date(afterCounterParty.token_expires_at).toISOString() === LONG_DEAD)
    ok('G-4: token_expires_at was not re-stamped -- it still reads ' + LONG_DEAD)
  else fail('G-4: token_expires_at moved: ' + afterCounterParty.token_expires_at)

  // The guard sits ABOVE the approve branch too, so an expired APPROVE
  // must also be refused -- and must not stamp approved_at or flip
  // consensus. Covered separately because the approve branch is the one
  // with the retry exemption and the consensus recompute, and a
  // counter-only test would not exercise it.
  const refusedApprove = await approveByToken(pApprove.approval_token)
  if (refusedApprove.outcome === 'expired') ok('G-4: an APPROVE on an expired token is refused too (expired) -- the guard is above the approve branch')
  else fail('G-4: expected expired on approve, got: ' + JSON.stringify(refusedApprove))

  const afterApproveParty = await partyRow(pApprove.id)
  if (sameRow(beforeApproveParty, afterApproveParty) && afterApproveParty.approved_at === null)
    ok('G-4: the expired approve stamped no approved_at and changed nothing on the party row')
  else fail('G-4: the party row was mutated by an expired approve: ' + JSON.stringify({ beforeApproveParty, afterApproveParty }))

  const afterSheet = await sheetRow(sheet)
  if (sameRow(beforeSheet, afterSheet)) ok('G-4: the sheet row is byte-identical after both expired calls (status and all_approved_at unmoved)')
  else fail(`G-4: the sheet moved on an expired call: before ${JSON.stringify(beforeSheet)} after ${JSON.stringify(afterSheet)}`)

  if (await envelopeCount(sheet) === 0) ok('G-4: no envelope was written on an expired refusal')
  else fail('G-4: an envelope was written on an expired refusal')
}
// ── G-4 must-succeed partner 1: an expiry in the far future lets the
// counter land, so the refusal above is about the DATE and not about the
// column being populated at all.
{
  const sheet = await newSheet('pending_approval')
  const pA = await newParty(sheet, COLLAB_A, 100, 'pending', FAR_FUTURE)
  const landed = await counterByToken(pA.approval_token, 33)
  const afterParty = await partyRow(pA.id)
  if (landed.outcome === 'ok' && afterParty.approval_status === 'countered' && Number(afterParty.counter_proposal) === 33)
    ok('G-4 partner: a far-future token_expires_at counters normally')
  else fail('G-4 partner: a live token was refused: ' + JSON.stringify({ landed, afterParty }))
}
// ── G-4 must-succeed partner 2: the guard's `IS NOT NULL` conjunct. A
// NULL expiry must be treated as never-expiring, not as expired -- a
// NULL in a PL/pgSQL comparison makes the condition NULL and PL/pgSQL
// skips the THEN branch on NULL, which this repo has shipped as an inert
// guard before. Here the NULL-skips behaviour is the INTENDED one, and
// this asserts it rather than assuming it.
{
  const sheet = await newSheet('pending_approval')
  const pA = await newParty(sheet, COLLAB_A, 100, 'pending', null)
  const before = await partyRow(pA.id)
  if (before.token_expires_at === null) ok('G-4 partner: setup really did leave token_expires_at NULL')
  else fail('G-4 partner: setup failed to leave token_expires_at NULL: ' + before.token_expires_at)

  const landed = await counterByToken(pA.approval_token, 21)
  const afterParty = await partyRow(pA.id)
  if (landed.outcome === 'ok' && afterParty.approval_status === 'countered' && Number(afterParty.counter_proposal) === 21)
    ok('G-4 partner: a NULL token_expires_at never expires (the IS NOT NULL conjunct), and the counter lands')
  else fail('G-4 partner: a NULL expiry was treated as expired: ' + JSON.stringify({ landed, afterParty }))
}

// ─── G-5  mint_in_progress -- COUNTER-FENCE ARM 2 only ─────────────────
// Arm 2 is `provider_request_id IS NOT NULL`: a provider object already
// exists for this sheet and must be reconciled or voided before a counter
// may land. Its two siblings are covered elsewhere in this harness, so the
// state below is built to make them UNABLE to fire:
//
//   arm 1 (claim_state IN ('provider_in_flight','legacy_provider_pending'))
//     -- the claim is left at 'prepared', which is neither. prepare_mint
//        writes exactly that and begin_provider_mint is deliberately never
//        called.
//   arm 3 (lease_expires_at > now())
//     -- the lease is backdated to 2020, decades dead.
//
// Both preconditions are ASSERTED before the refusal is, so this block can
// never silently decay into a second test of an arm its siblings already
// own. The state is also a real one: a mint that recorded its provider
// request and then let its preparation lease lapse.
{
  const sheet = await newSheet('approved')
  const pCounter = await newParty(sheet, COLLAB_A, 50, 'pending')
  const pApprove = await newParty(sheet, COLLAB_B, 50, 'pending')
  const claimToken = randomUUID()
  const requestId = 'req-aoc-arm2-' + claimToken

  const prepared = await prepare(sheet, [pCounter.id, pApprove.id], claimToken)
  if (prepared.outcome !== 'ok') fail('G-5 setup: prepare_mint did not return ok: ' + JSON.stringify(prepared))
  if (await recordProvider(sheet, claimToken, requestId) !== true) fail('G-5 setup: record_esign_mint_provider did not record')

  // Backdate the lease so arm 3 is dead. Mirrors the direct-row technique
  // probe-mint-counter-fence.mjs and probe-legacy-cutover-fence.mjs
  // already use for windows the RPCs cannot reach from outside.
  const leaseUpdate = await c.query(
    `UPDATE public.esign_mint_claims SET lease_expires_at = $3
      WHERE instrument_kind = 'split_sheet' AND subject_id = $1 AND claim_token = $2`,
    [sheet, claimToken, LONG_DEAD]
  )
  if (leaseUpdate.rowCount === 1) ok('G-5 setup: the lease backdate matched exactly one claim row')
  else fail('G-5 setup: the lease backdate matched ' + leaseUpdate.rowCount + ' rows, not 1')

  const claimsBefore = await claimRows(sheet)
  if (claimsBefore.length !== 1) fail('G-5 setup: expected exactly one claim row, found ' + claimsBefore.length)
  const claim = claimsBefore[0]

  // ── The arm-isolation preconditions, asserted and not assumed.
  if (claim.claim_state === 'prepared')
    ok("G-5 precondition: claim_state is 'prepared', so counter-fence ARM 1 cannot fire")
  else fail('G-5 precondition: claim_state is ' + JSON.stringify(claim.claim_state) + ' -- arm 1 could fire and this would not be an arm-2 test')

  if (claim.lease_expires_at !== null && new Date(claim.lease_expires_at) < new Date())
    ok('G-5 precondition: lease_expires_at is ' + new Date(claim.lease_expires_at).toISOString() + ', long dead, so counter-fence ARM 3 cannot fire')
  else fail('G-5 precondition: lease_expires_at is ' + JSON.stringify(claim.lease_expires_at) + ' -- arm 3 could fire and this would not be an arm-2 test')

  if (claim.provider_request_id === requestId)
    ok('G-5 precondition: provider_request_id is set, which is the ONLY arm left that can fire')
  else fail('G-5 precondition: provider_request_id is ' + JSON.stringify(claim.provider_request_id))

  if (claim.provider_in_flight_at === null)
    ok('G-5 precondition: provider_in_flight_at is NULL (begin_provider_mint was never called), so nothing else tags this claim as in flight')
  else fail('G-5 precondition: provider_in_flight_at is set: ' + claim.provider_in_flight_at)

  const beforeSheet = await sheetRow(sheet)
  const beforeCounterParty = await partyRow(pCounter.id)

  const refused = await counterByToken(pCounter.approval_token, 80)
  if (refused.outcome === 'mint_in_progress')
    ok('G-5: a counter is refused while a provider request id is attached to this sheet\'s claim (mint_in_progress) -- arm 2, with arms 1 and 3 provably dead')
  else fail('G-5: expected mint_in_progress, got: ' + JSON.stringify(refused))

  if (
    refused.sheet_id === sheet &&
    refused.party_id === pCounter.id &&
    refused.party_transitioned === false &&
    refused.counter_split === null
  ) ok('G-5: the refusal names the sheet and party, reports party_transitioned=false, and echoes no counter')
  else fail('G-5: unexpected mint_in_progress payload: ' + JSON.stringify(refused))

  const afterCounterParty = await partyRow(pCounter.id)
  if (sameRow(beforeCounterParty, afterCounterParty))
    ok('G-5: the counter did NOT land -- the party row is byte-identical (approval_status pending, counter_proposal NULL)')
  else fail('G-5: the party row was mutated despite the refusal: ' + JSON.stringify({ beforeCounterParty, afterCounterParty }))

  if (sameRow(beforeSheet, await sheetRow(sheet)))
    ok('G-5: the sheet row is byte-identical -- it was not flipped to countered behind the live provider object')
  else fail('G-5: the sheet status moved despite the refusal: ' + JSON.stringify({ beforeSheet, after: await sheetRow(sheet) }))

  const claimsAfterRefusal = await claimRows(sheet)
  if (claimsAfterRefusal.length === 1 && sameRow(claimsBefore, claimsAfterRefusal))
    ok('G-5: the claim row is byte-identical and still singular -- provider_request_id, provider_template_id, provider_recorded_at, claim_token, claim_state and fence_token all preserved, no duplicate claim')
  else fail('G-5: the claim row changed or multiplied: ' + JSON.stringify({ claimsBefore, claimsAfterRefusal }))

  if (await envelopeCount(sheet) === 0) ok('G-5: no envelope was written')
  else fail('G-5: an envelope was written on a refused counter')

  // ── G-5 must-succeed partner 1, the owner-ratified rule: an APPROVE in
  // this exact state still succeeds. Approvals are additive assent and do
  // not change what the PDF says, so the counter fence must not catch
  // them. This is also the strongest proof the refusal above came from the
  // fence and not from the sheet being unusable.
  const approved = await approveByToken(pApprove.approval_token)
  const approvedParty = await partyRow(pApprove.id)
  if (
    approved.outcome === 'ok' &&
    approved.party_transitioned === true &&
    approvedParty.approval_status === 'approved' &&
    approvedParty.approved_at !== null
  ) ok('G-5 partner: an APPROVE in the same state still lands (owner-ratified: approvals are additive assent, never fenced by a mint)')
  else fail('G-5 partner: an approve was fenced out: ' + JSON.stringify({ approved, approvedParty }))

  const claimsAfterApproval = await claimRows(sheet)
  if (sameRow(claimsBefore, claimsAfterApproval))
    ok('G-5 partner: the approval left the claim row byte-identical -- no second charge-capable claim, no provider identifier disturbed')
  else fail('G-5 partner: the approval mutated the claim row: ' + JSON.stringify({ claimsBefore, claimsAfterApproval }))

  if (await envelopeCount(sheet) === 0) ok('G-5 partner: the approval wrote no envelope either')
  else fail('G-5 partner: the approval wrote an envelope')

  // ── G-5 must-succeed partner 2, causation: remove the claim row and the
  // SAME token's counter lands. Nothing else about the sheet, the party or
  // the token changed, so the claim row is provably what refused it.
  // Deleted directly rather than through release_esign_mint_claim(), which
  // by design refuses to release a claim with a provider_request_id
  // attached -- the very state under test.
  const del = await c.query(
    `DELETE FROM public.esign_mint_claims WHERE instrument_kind='split_sheet' AND subject_id=$1`,
    [sheet]
  )
  if (del.rowCount === 1) ok('G-5 partner: the claim row was removed (exactly one row)')
  else fail('G-5 partner: claim removal matched ' + del.rowCount + ' rows, not 1')

  const landed = await counterByToken(pCounter.approval_token, 80)
  const landedParty = await partyRow(pCounter.id)
  if (
    landed.outcome === 'ok' &&
    landed.party_transitioned === true &&
    Number(landed.counter_split) === 80 &&
    landedParty.approval_status === 'countered' &&
    Number(landedParty.counter_proposal) === 80 &&
    (await sheetRow(sheet)).status === 'countered'
  ) ok('G-5 partner: with the claim row gone, the SAME token counters normally -- the claim row was the cause')
  else fail('G-5 partner: the counter still did not land after the claim was removed: ' + JSON.stringify({ landed, landedParty }))
}

// ─── G-6  STRUCTURAL: the three not_found guards are still written ─────
//
// WHY THIS BLOCK EXISTS, stated plainly rather than hidden behind a green
// line. Two of the three not_found sites are BEHAVIOURALLY MASKED and
// cannot be closed by any assertion on this function's output or side
// effects:
//
//   * Disarm site 1 (`IF v_sheet_id IS NULL`) and v_sheet_id stays NULL,
//     so the sheet lock `WHERE id = NULL` finds nothing and SITE 2 refuses
//     instead -- returning the identical row ('not_found' plus eight
//     NULLs) and mutating nothing.
//   * Disarm site 2 and the failed SELECT INTO leaves v_sheet as an
//     all-NULL rowtype, so the re-resolve `AND split_sheet_id = v_sheet.id`
//     can never match and SITE 3 refuses instead -- again the identical
//     row, because v_sheet.id is NULL.
//
// So each disarm falls into the next guard with a byte-identical result.
// Site 3 is the terminus and IS behaviourally covered, by G-3 above, which
// is what stops the chain. Sites 1 and 2 are genuine defence in depth
// rather than a protection gap -- nothing escapes when one is removed --
// but the sweep's actual concern is that a guard no probe notices gets
// deleted silently in a later edit, and THAT is what this block answers.
//
// It is a text assertion read back out of the live catalog, and it proves
// exactly one thing: the guard is still written where it belongs, bound to
// the condition that distinguishes it. It proves nothing about behaviour,
// which is why it sits alongside G-1, G-2 and G-3 rather than instead of
// them.
{
  const { rows } = await c.query(`
    SELECT pg_catalog.pg_get_functiondef(p.oid) AS def
      FROM pg_catalog.pg_proc p
      JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'public'
       AND p.proname = 'split_sheet_approve_or_counter'
  `)
  if (rows.length === 1) ok('G-6: exactly one public.split_sheet_approve_or_counter is installed')
  else fail('G-6: expected exactly one split_sheet_approve_or_counter, found ' + rows.length)

  // Whitespace-normalised so indentation changes are not failures; the
  // needles below deliberately avoid every comment, so a comment rewrite
  // is not a failure either.
  const body = (rows[0]?.def ?? '').replace(/\s+/g, ' ')
  const NULL_ROW = "NULL::UUID, NULL::UUID, NULL::TEXT, NULL::TEXT, NULL::TEXT, NULL::UUID, NULL::BOOLEAN, NULL::NUMERIC"

  const sites = [
    {
      label: 'site 1 (no party matches the token)',
      needle: `IF v_sheet_id IS NULL THEN RETURN QUERY SELECT 'not_found'::TEXT, ${NULL_ROW}; RETURN; END IF;`,
    },
    {
      label: 'site 2 (the sheet row is gone after the token resolved)',
      needle: `FROM public.split_sheets WHERE id = v_sheet_id FOR NO KEY UPDATE; IF NOT FOUND THEN RETURN QUERY SELECT 'not_found'::TEXT, ${NULL_ROW}; RETURN; END IF;`,
    },
    {
      label: 'site 3 (the token no longer matches a party of this sheet under the lock)',
      needle: `AND split_sheet_id = v_sheet.id FOR NO KEY UPDATE; IF NOT FOUND THEN RETURN QUERY SELECT 'not_found'::TEXT, v_sheet.id,`,
    },
  ]

  for (const s of sites) {
    const n = body.split(s.needle).length - 1
    if (n === 1) ok(`G-6: not_found ${s.label} is present exactly once, still bound to its own condition`)
    else fail(`G-6: not_found ${s.label} appears ${n} time(s), expected exactly 1 -- the guard has been removed, duplicated or rewritten`)
  }

  // Negative control. A matcher that matched anything would have reported
  // three green lines above; this one proves it discriminates.
  const bogus = `IF v_sheet_id IS NOT NULL THEN RETURN QUERY SELECT 'not_found'::TEXT, ${NULL_ROW}; RETURN; END IF;`
  if (!body.includes(bogus)) ok('G-6 negative control: a deliberately inverted guard text is NOT found, so the matcher discriminates')
  else fail('G-6 negative control: the inverted guard text matched, so these assertions prove nothing')

  // Positive control on the extraction itself: if pg_get_functiondef came
  // back empty or truncated, every needle above would have failed loudly
  // -- but a future refactor could make the opposite mistake, so pin the
  // thing we know must be in there.
  if (body.includes("'mint_in_progress'::TEXT") && body.includes("'expired'::TEXT"))
    ok('G-6 positive control: the extracted definition really is this function\'s body (its mint_in_progress and expired sites are both in it)')
  else fail('G-6 positive control: the extracted definition does not look like this function\'s body')
}

await c.end()

if (failures === 0) {
  console.log('\nAll approve_or_counter guard checks passed.')
} else {
  console.log('\n' + failures + ' failure(s).')
  process.exit(1)
}
