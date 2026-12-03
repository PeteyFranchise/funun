// Closes the THREE ESCAPED refusal sites in
// public.split_sheet_send_for_approval -- the function that RESETS THE
// WHOLE APPROVAL CYCLE. A 2026-12-03 mutation sweep over all 48 refusal
// sites in migration 255 disarmed each of these three (replacing its
// `RETURN QUERY SELECT '<outcome>' ...;` and the bare `RETURN;` after it
// with `NULL; -- MUTANT`, so the condition still evaluates but the
// function falls through instead of refusing) and the whole harness still
// exited 0. Every guard is present and correct; this was a COVERAGE gap,
// and a guard no probe notices is one a later edit can delete silently.
//
// RE-MEASURED ON THIS COMMIT (a59e952d) before this file existed. Each of
// the three was mutated one at a time, the migration re-applied, and the
// full harness re-run: exit 0, 588 OK, 0 FAIL in all three cases. The
// `invalid_total` site is the one the original route survey missed
// entirely -- no probe anywhere in this harness called this function with
// a split total other than 100.
//
//   S1  not_found      a phantom sheet id. Disarmed, v_sheet is an
//                      all-NULL record, so the NEXT guard fires instead
//                      (NULL initiator IS DISTINCT FROM the actor =>
//                      'forbidden'); the outcome assertion is what
//                      catches it, which is why S1 asserts the outcome
//                      STRING and not merely "not ok".
//   S2  forbidden      a stranger on someone else's sheet, with the
//                      sheet's real status passed as the CAS token so
//                      every later gate would pass. Disarmed, the
//                      function runs its full MUTATE block for a
//                      non-owner: it regenerates every party's
//                      approval_token, re-stamps token_expires_at, resets
//                      approval_status to 'pending', clears approved_at
//                      and all_approved_at, and flips the sheet to
//                      pending_approval. The approval_token is a BEARER
//                      CREDENTIAL -- whoever holds it can approve or
//                      counter the sheet (split_sheet_approve_or_counter
//                      resolves the party BY TOKEN, never by caller id) --
//                      and the disarmed function RETURNS every fresh
//                      token to the stranger who asked. So this block
//                      asserts both halves: nothing in the database moved,
//                      and the refusal row leaked no token.
//   S3  invalid_total  splits that do not sum to 100. Three shapes: a
//                      plainly wrong total (90), the near miss
//                      (33.333 x 3 = 99.999) and over by a thousandth
//                      (100.001). The near miss is the load-bearing one:
//                      it proves the guard is the exact three-decimal
//                      comparison that mirrors validateApprovalTotal()
//                      (lib/split-sheets/approval.ts) and not a coarse
//                      "roughly 100" test. Disarmed, a sheet whose splits
//                      do not add up is sent out for approval anyway, and
//                      every party is asked to approve a document that
//                      cannot be right.
//
// WHAT EVERY REFUSAL ASSERTS, beyond the outcome string. An outcome-string
// assertion alone passes over an RPC that refuses everything, which is the
// failure mode this repo keeps hitting. Every refusal below runs
// assertNoCycleReset(), which checks all seven of:
//
//   * exactly ONE row came back. A disarmed guard falls through to the
//     success path, which returns one row PER PARTY carrying tokens, so
//     the row count is itself a tell independent of the outcome string.
//   * the split_sheets row, byte-identical -- status not flipped to
//     pending_approval, all_approved_at not cleared, nothing re-stamped.
//   * every split_sheet_parties row, byte-identical (full to_jsonb
//     compare: approval_token, token_expires_at, approval_status,
//     approved_at, counter_proposal, split_percentage, every column).
//   * NO PARTY TOKEN WAS WRITTEN, asserted directly and not only as a
//     byte-identity side effect: the multiset of approval_token values
//     over the sheet is unchanged, and no new non-NULL token appeared.
//     S3's sheets deliberately start with NULL tokens so the assertion
//     is the literal "no token exists" rather than "the old one survived".
//   * the four table counts (split_sheets, split_sheet_parties,
//     esign_envelopes, esign_mint_claims), so a row written under some
//     OTHER id -- which no per-sheet compare would see -- is caught.
//   * the sheet's esign_envelopes rows, byte-identical. This function
//     never mints one; an envelope appearing here would be a charge-shaped
//     artifact.
//   * the sheet's esign_mint_claims row, byte-identical -- claim_token,
//     fence_token, claim_state and the provider identifiers
//     (provider_request_id, provider_template_id, provider_recorded_at)
//     included, so a refusal cannot be the thing that detaches a pointer
//     to an already-billed DocuSeal object.
//
// MUST-SUCCEED PARTNERS. Every must-fail case has one differing in
// exactly the fact its guard tests, so a refusal cannot be green for a
// trivial reason (wrong argument order, a dead sheet, a function that
// refuses everything). S2's partner does extra work on purpose: it calls
// the SAME sheet as the real initiator and then asserts the cycle DID
// reset -- every column S2 asserted as unmoved is shown to be a column
// this function genuinely writes, so S2's byte-identity assertions cannot
// be vacuously green over columns nothing ever touches.
//
// TIMESTAMPS. Nothing here compares a wall clock read moments earlier: an
// earlier probe on this harness did that and passed vacuously, because two
// RPC calls can land in the same now() tick. Pre-existing stamps are
// backdated to 2020/2021 and the p_token_expires_at handed to every call
// is in 2099, so a re-stamp moves a value by eight decades. No now(), and
// no caller-supplied expiry, can coincidentally equal either.
//
// NULL SAFETY of the guard under test, since this repo shipped an inert
// guard to production that way: invalid_total reads
// `round(v_total * 1000) / 1000 <> 100` where v_total came from
// `coalesce(sum(p.split_percentage), 0)`, and split_percentage is NOT
// NULL, so the condition cannot evaluate to NULL and be skipped. The
// zero-party case that would make sum() NULL is caught one guard earlier
// by `empty` (covered in probe-happy-paths.mjs), which is why
// invalid_total is unreachable with no parties and every block here has
// at least one.
import { Client } from 'pg'
import { randomUUID } from 'node:crypto'

const PGHOST = process.env.PGHOST ?? '/private/tmp/pgtest'
const PGPORT = Number(process.env.PGPORT ?? 54329)
const PGDATABASE = process.env.PGDATABASE ?? 'preC2aTest'

const c = new Client({ host: PGHOST, port: PGPORT, user: 'postgres', database: PGDATABASE })
await c.connect()

const INITIATOR = '11111111-1111-1111-1111-111111111111'
// A REAL auth.users row (baseline.sql seeds three) that initiates nothing
// this file creates -- the S2 stranger.
const OTHER_USER = '22222222-2222-2222-2222-222222222222'
const COLLAB_A = 'aaaaaaaa-0000-0000-0000-000000000003'
const COLLAB_B = 'aaaaaaaa-0000-0000-0000-000000000004'

// See TIMESTAMPS in the header. Odd millisecond values, so even a
// same-tick now() could not collide by rounding.
const OLD_CONSENSUS = '2020-03-04T05:06:07.008+00:00'
const OLD_APPROVED   = '2020-03-04T05:06:07.009+00:00'
const OLD_TOKEN_EXP  = '2021-07-08T09:10:11.012+00:00'
// What every call below hands in as p_token_expires_at. If a refusal
// leaks into the MUTATE block, token_expires_at moves 2021 -> 2099.
const NEW_TOKEN_EXP  = '2099-05-06T07:08:09.010+00:00'

let failures = 0
function ok(msg) { console.log('OK    ' + msg) }
function fail(msg) { console.log('FAIL  ' + msg); failures++ }

/** node-postgres renders timestamptz in the SESSION's local offset, not as
 * the ISO-8601 string that was inserted, so a literal === against the
 * constants above compares formatting rather than time -- it reported three
 * false FAILs on the first run of this file. Compare INSTANTS. A NULL is
 * only equal to a NULL, deliberately: "all_approved_at was cleared" and
 * "all_approved_at still reads 2020" are different assertions and must not
 * collapse into one. */
function sameInstant(actual, expectedIso) {
  if (actual === null || actual === undefined || expectedIso === null) return actual === expectedIso
  const a = Date.parse(actual), b = Date.parse(expectedIso)
  return Number.isFinite(a) && Number.isFinite(b) && a === b
}

const createdSheets = []

async function newSheet(status = 'draft', allApprovedAt = null) {
  const { rows } = await c.query(
    `INSERT INTO public.split_sheets (initiator_user_id, song_name, status, all_approved_at)
     VALUES ($1,'Song',$2,$3::timestamptz) RETURNING id`,
    [INITIATOR, status, allApprovedAt]
  )
  createdSheets.push(rows[0].id)
  return rows[0].id
}

let tokenSeq = 0
const nextApprovalToken = () => `send-guard-token-${process.pid}-${Date.now()}-${tokenSeq++}`

async function newParty(sheetId, collaboratorId, pct, opts = {}) {
  const {
    approvalStatus = 'approved',
    approvalToken = null,
    tokenExpiresAt = null,
    approvedAt = null,
    counterProposal = null,
    email = 'p@example.com',
  } = opts
  const { rows } = await c.query(
    `INSERT INTO public.split_sheet_parties
       (split_sheet_id, collaborator_id, name, email, split_percentage,
        approval_status, approval_token, token_expires_at, approved_at, counter_proposal)
     VALUES ($1,$2,'Party',$3,$4,$5,$6,$7::timestamptz,$8::timestamptz,$9) RETURNING id`,
    [sheetId, collaboratorId, email, pct, approvalStatus, approvalToken,
     tokenExpiresAt, approvedAt, counterProposal]
  )
  return rows[0].id
}

/** The function under test. Returns { rows } or { error } -- the
 * required-parameter arms RAISE, and a disarmed guard can make a later
 * statement raise too, and an uncaught throw here would report as a crash
 * rather than as THIS file's named probe failing. */
async function sendRaw(sheetId, { actor = INITIATOR, expiresAt = NEW_TOKEN_EXP, expectedStatus = 'draft' } = {}) {
  try {
    const { rows } = await c.query(
      'SELECT * FROM public.split_sheet_send_for_approval($1,$2,$3::timestamptz,$4)',
      [sheetId, actor, expiresAt, expectedStatus]
    )
    return { rows }
  } catch (e) {
    return { error: { code: e.code, message: e.message } }
  }
}

/** Every row this sheet owns that a refusal could move, plus the four
 * table counts so a write under some other id is caught too. */
async function captureState(sheetId) {
  const sheet = (await c.query('SELECT to_jsonb(t) AS row FROM public.split_sheets t WHERE t.id=$1', [sheetId])).rows[0]?.row ?? null
  const parties = (await c.query(
    `SELECT coalesce(jsonb_agg(to_jsonb(t) ORDER BY t.id), '[]'::jsonb) AS rows
       FROM public.split_sheet_parties t WHERE t.split_sheet_id=$1`, [sheetId])).rows[0].rows
  const envelopes = (await c.query(
    `SELECT coalesce(jsonb_agg(to_jsonb(t) ORDER BY t.id), '[]'::jsonb) AS rows
       FROM public.esign_envelopes t WHERE t.split_sheet_id=$1`, [sheetId])).rows[0].rows
  const claim = (await c.query(
    `SELECT to_jsonb(t) AS row FROM public.esign_mint_claims t
      WHERE t.instrument_kind='split_sheet' AND t.subject_id=$1`, [sheetId])).rows[0]?.row ?? null
  const counts = (await c.query(`SELECT
      (SELECT count(*)::int FROM public.split_sheets)         AS sheets,
      (SELECT count(*)::int FROM public.split_sheet_parties)  AS parties,
      (SELECT count(*)::int FROM public.esign_envelopes)      AS envelopes,
      (SELECT count(*)::int FROM public.esign_mint_claims)    AS claims`)).rows[0]
  // Sorted so an order change in jsonb_agg can never read as a mutation,
  // and NULLs kept as NULLs -- "no token" is a value this file asserts.
  const tokens = (await c.query(
    `SELECT coalesce(jsonb_agg(t.approval_token ORDER BY t.id), '[]'::jsonb) AS toks
       FROM public.split_sheet_parties t WHERE t.split_sheet_id=$1`, [sheetId])).rows[0].toks
  return { sheetId, sheet, parties, envelopes, claim, counts, tokens }
}

function sameRow(label, what, before, after) {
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

/** The whole point of this file: a refusal from send_for_approval must
 * leave the approval cycle exactly where it stood. Seven assertions, all
 * named. `rows` is the refusal's own result set. */
function assertNoCycleReset(label, before, after, rows) {
  // (1) one row, not one per party. The success path returns a row per
  // party WITH its token, so this catches a fall-through on its own.
  if (Array.isArray(rows)) {
    if (rows.length === 1) ok(`${label}: the refusal returned exactly one row (the success path returns one per party, with tokens)`)
    else fail(`${label}: expected exactly one refusal row, got ${rows.length}: ${JSON.stringify(rows)}`)
  }
  // (2) no flip to pending_approval, no all_approved_at clearing.
  sameRow(label, 'split_sheets row', before.sheet, after.sheet)
  // (3) no cycle reset on any party.
  if (JSON.stringify(before.parties) === JSON.stringify(after.parties)) {
    ok(`${label}: all ${after.parties.length} party row(s) are byte-identical across the refusal -- no token, token_expires_at, approval_status, approved_at or counter_proposal movement`)
  } else {
    fail(`${label}: a refusal reset the approval cycle -- before=${JSON.stringify(before.parties)} after=${JSON.stringify(after.parties)}`)
  }
  // (4) NO PARTY TOKEN WAS WRITTEN, asserted directly.
  if (JSON.stringify(before.tokens) === JSON.stringify(after.tokens)) {
    const minted = after.tokens.filter(t => t !== null).length
    ok(`${label}: no party token was written -- the token set is unchanged (${minted} non-NULL of ${after.tokens.length})`)
  } else {
    fail(`${label}: a refusal wrote party token(s) -- before=${JSON.stringify(before.tokens)} after=${JSON.stringify(after.tokens)}`)
  }
  // (5) nothing written under any other id.
  const movedCounts = Object.keys(after.counts).filter(k => after.counts[k] !== before.counts[k])
  if (movedCounts.length === 0) ok(`${label}: all four table counts are unchanged (${JSON.stringify(after.counts)})`)
  else fail(`${label}: a refusal changed row counts -- ${movedCounts.map(k => `${k}: ${before.counts[k]} -> ${after.counts[k]}`).join('; ')}`)
  // (6) no envelope -- this function never mints one.
  if (JSON.stringify(before.envelopes) === JSON.stringify(after.envelopes)) {
    ok(`${label}: the sheet's envelope rows are unchanged (${after.envelopes.length} row(s))`)
  } else {
    fail(`${label}: a refusal changed the envelope rows -- before=${JSON.stringify(before.envelopes)} after=${JSON.stringify(after.envelopes)}`)
  }
  // (7) the claim row and its provider identifiers.
  sameRow(label, 'mint claim row (provider identifiers included)', before.claim, after.claim)
}

/** A refusal must not hand a bearer credential back to the caller. */
function assertNoTokenLeak(label, row) {
  if (!row) return
  if (row.party_id === null && row.party_name === null && row.party_email === null
      && row.split_percentage === null && row.approval_token === null) {
    ok(`${label}: the refusal row carries no party payload -- party_id, party_name, party_email, split_percentage and approval_token are all NULL`)
  } else {
    fail(`${label}: the refusal leaked party data to the caller: ${JSON.stringify(row)}`)
  }
}

// ── S1 — not_found: a phantom sheet id ─────────────────────────────────
// Everything else about the call is valid: the real initiator, a real
// expiry, and 'draft' as the CAS token (the status a real draft sheet
// would carry). The sheet id is the only thing wrong with it.
//
// Disarmed, v_sheet is an all-NULL record and the NEXT guard answers
// instead -- NULL IS DISTINCT FROM the actor, so the outcome becomes
// 'forbidden'. That is why this block asserts the outcome STRING: "not
// ok" would be satisfied by the mutant. (Disarm BOTH and it becomes
// 'stale', by the same NULL-propagation route; the string assertion
// catches that too.)
{
  const sheet = await newSheet('draft')
  await newParty(sheet, COLLAB_A, 100)
  const phantom = randomUUID()

  const beforePhantom = await captureState(phantom)
  const beforeReal = await captureState(sheet)

  const { rows, error } = await sendRaw(phantom)
  if (error) fail('S1 not_found: the call raised instead of refusing: ' + JSON.stringify(error))
  else if (rows[0].outcome === 'not_found') ok('S1 not_found: a phantom sheet id is refused (not_found)')
  else fail('S1 not_found: expected not_found, got: ' + JSON.stringify(rows))

  const row = rows?.[0]
  if (row) {
    if (row.sheet_id === null && row.sheet_status === null) {
      ok('S1 not_found: the refusal discloses no sheet identity (sheet_id and sheet_status NULL)')
    } else {
      fail('S1 not_found: expected a NULL sheet_id/sheet_status on a missing sheet, got: ' + JSON.stringify(row))
    }
    assertNoTokenLeak('S1 not_found', row)
  }

  assertNoCycleReset('S1 not_found (the phantom subject)', beforePhantom, await captureState(phantom), rows)
  // The real sheet that supplied the shape of the call must be untouched
  // too -- a fall-through acting on "some sheet" would show up here.
  assertNoCycleReset('S1 not_found (the real sheet the call was modelled on)', beforeReal, await captureState(sheet), null)

  // S1 must-succeed partner: the IDENTICAL call against the real sheet id
  // returns ok and writes a fresh 64-hex token -- so not_found was about
  // the sheet id, not a bad expiry, a wrong argument order or a dead RPC.
  const okCall = await sendRaw(sheet)
  if (okCall.error) fail('S1 (must-succeed): the same call against the real sheet id raised: ' + JSON.stringify(okCall.error))
  else if (okCall.rows.length === 1 && okCall.rows[0].outcome === 'ok'
           && /^[0-9a-f]{64}$/.test(okCall.rows[0].approval_token ?? '')) {
    ok('S1 (must-succeed): the same call against the real sheet id returns ok with a fresh 64-hex token')
  } else {
    fail('S1 (must-succeed): expected ok with a 64-hex token, got: ' + JSON.stringify(okCall.rows))
  }
}

// ── S2 — forbidden: a stranger resetting someone else's cycle ──────────
// The sheet is a fully-approved draft owned by INITIATOR, and the call
// passes its real status as the CAS token, so every gate AFTER the
// ownership check would pass. Disarmed, the function runs its whole
// MUTATE block for a non-owner and returns every regenerated
// approval_token -- a bearer credential for approving or countering this
// sheet -- to the stranger who asked.
{
  const sheet = await newSheet('draft', OLD_CONSENSUS)
  const tokA = nextApprovalToken()
  const tokB = nextApprovalToken()
  await newParty(sheet, COLLAB_A, 60, {
    approvalStatus: 'approved', approvalToken: tokA,
    tokenExpiresAt: OLD_TOKEN_EXP, approvedAt: OLD_APPROVED,
  })
  await newParty(sheet, COLLAB_B, 40, {
    approvalStatus: 'approved', approvalToken: tokB,
    tokenExpiresAt: OLD_TOKEN_EXP, approvedAt: OLD_APPROVED,
  })

  const before = await captureState(sheet)
  const { rows, error } = await sendRaw(sheet, { actor: OTHER_USER, expectedStatus: 'draft' })
  if (error) fail('S2 forbidden: the call raised instead of refusing: ' + JSON.stringify(error))
  else if (rows[0].outcome === 'forbidden') ok('S2 forbidden: a non-initiator is refused (forbidden)')
  else fail('S2 forbidden: expected forbidden, got: ' + JSON.stringify(rows))

  const row = rows?.[0]
  if (row) {
    // The guard deliberately DOES echo sheet_id/status here (the route
    // reports it), so the leak assertion is scoped to the party payload.
    if (row.sheet_id === sheet && row.sheet_status === 'draft') {
      ok('S2 forbidden: the refusal echoes the sheet it refused, still at draft')
    } else {
      fail('S2 forbidden: expected the sheet id and status draft in the refusal row, got: ' + JSON.stringify(row))
    }
    assertNoTokenLeak('S2 forbidden', row)
  }

  const after = await captureState(sheet)
  assertNoCycleReset('S2 forbidden', before, after, rows)

  // Named explicitly, because these four are the cycle reset itself and a
  // generic row compare does not say which column mattered.
  const a = after.parties
  if (a.every(r => r.approval_status === 'approved' && sameInstant(r.approved_at, OLD_APPROVED) && sameInstant(r.token_expires_at, OLD_TOKEN_EXP))) {
    ok('S2 forbidden: every party is still approved, with its 2020 approved_at and 2021 token_expires_at -- no cycle reset, and no re-stamp to the 2099 expiry the call offered')
  } else {
    fail('S2 forbidden: the party cycle state moved: ' + JSON.stringify(a.map(r => [r.approval_status, r.approved_at, r.token_expires_at])))
  }
  if (after.sheet.status === 'draft' && sameInstant(after.sheet.all_approved_at, OLD_CONSENSUS)) {
    ok('S2 forbidden: the sheet is still draft and all_approved_at still reads its backdated 2020 value -- not flipped to pending_approval, not cleared')
  } else {
    fail(`S2 forbidden: the sheet moved -- status=${after.sheet.status} all_approved_at=${after.sheet.all_approved_at}`)
  }
  if (JSON.stringify(after.tokens.slice().sort()) === JSON.stringify([tokA, tokB].sort())) {
    ok('S2 forbidden: both pre-existing approval tokens are the original strings -- not regenerated, and the stranger received neither')
  } else {
    fail('S2 forbidden: the approval tokens changed: ' + JSON.stringify(after.tokens))
  }

  // S2 must-succeed partner, and it does double duty. The SAME sheet,
  // the SAME arguments, only the actor corrected to the real initiator:
  // it returns ok, AND the cycle demonstrably resets. That second half is
  // what keeps the byte-identity assertions above from being vacuous --
  // every column S2 asserted as unmoved is shown here to be a column this
  // function really does write.
  const okCall = await sendRaw(sheet, { actor: INITIATOR, expectedStatus: 'draft' })
  if (okCall.error) {
    fail('S2 (must-succeed): the same call as the real initiator raised: ' + JSON.stringify(okCall.error))
  } else if (okCall.rows.length === 2 && okCall.rows.every(r => r.outcome === 'ok' && /^[0-9a-f]{64}$/.test(r.approval_token ?? ''))) {
    ok('S2 (must-succeed): the same call as the real initiator returns ok, one row per party, each with a fresh 64-hex token')
  } else {
    fail('S2 (must-succeed): expected two ok rows with tokens, got: ' + JSON.stringify(okCall.rows))
  }
  const reset = await captureState(sheet)
  const movedCycle = reset.parties.every(r =>
    r.approval_status === 'pending' && r.approved_at === null && r.counter_proposal === null
    && sameInstant(r.token_expires_at, NEW_TOKEN_EXP) && r.approval_token !== tokA && r.approval_token !== tokB)
  if (movedCycle && reset.sheet.status === 'pending_approval' && reset.sheet.all_approved_at === null) {
    ok('S2 (must-succeed): the cycle DID reset for the owner -- tokens regenerated, token_expires_at now the 2099 value, approval_status pending, approved_at and all_approved_at cleared, sheet pending_approval. So every column S2 asserted as unmoved is one this function genuinely writes.')
  } else {
    fail('S2 (must-succeed): the owner call did not reset the cycle, so S2\'s byte-identity assertions prove nothing -- sheet=' + JSON.stringify(reset.sheet) + ' parties=' + JSON.stringify(reset.parties))
  }
}

// ── S3 — invalid_total: splits that do not sum to 100 ──────────────────
// The site the original route survey missed entirely: no probe anywhere in
// this harness called this function with a total other than 100.
//
// Every sheet here starts with NULL approval tokens, so "no party token
// was written" is the literal assertion rather than "the old one
// survived". One party is 'countered' with a backdated counter_proposal,
// which a fall-through would erase -- and because that party is not
// approved, all_approved_at stays NULL on these sheets, which is what
// probe-invariant-sweep.mjs requires of them.
async function invalidTotalBlock(label, splits, expectedTotalText) {
  const sheet = await newSheet('draft')
  await newParty(sheet, COLLAB_A, splits[0], {
    approvalStatus: 'countered', counterProposal: 12.345,
  })
  for (let i = 1; i < splits.length; i++) {
    await newParty(sheet, i % 2 ? COLLAB_B : COLLAB_A, splits[i], { approvalStatus: 'pending' })
  }

  const before = await captureState(sheet)
  const { rows, error } = await sendRaw(sheet, { expectedStatus: 'draft' })
  if (error) fail(`${label}: the call raised instead of refusing: ` + JSON.stringify(error))
  else if (rows[0].outcome === 'invalid_total') ok(`${label}: a total of ${expectedTotalText} is refused (invalid_total)`)
  else fail(`${label}: expected invalid_total for a total of ${expectedTotalText}, got: ` + JSON.stringify(rows))

  const row = rows?.[0]
  if (row) assertNoTokenLeak(label, row)

  const after = await captureState(sheet)
  assertNoCycleReset(label, before, after, rows)

  if (after.sheet.status === 'draft') ok(`${label}: the sheet never left draft -- the approval cycle was not started`)
  else fail(`${label}: the sheet status moved to ${after.sheet.status} despite the refusal`)
  if (after.tokens.every(t => t === null)) ok(`${label}: not one of the ${after.tokens.length} parties has an approval_token -- no party was invited`)
  else fail(`${label}: a party token was minted on a refusal: ` + JSON.stringify(after.tokens))
  const countered = after.parties.find(r => r.approval_status === 'countered')
  if (countered && String(countered.counter_proposal) === '12.345') {
    ok(`${label}: the countered party's 12.345 counter_proposal survived -- the refusal did not clear the objection`)
  } else {
    fail(`${label}: the counter_proposal was lost or changed: ` + JSON.stringify(after.parties.map(r => [r.approval_status, r.counter_proposal])))
  }
  return sheet
}

// S3a — plainly short: 60 + 30 = 90.
await invalidTotalBlock('S3a invalid_total (90)', [60, 30], '90')
// S3b — THE NEAR MISS: 33.333 x 3 = 99.999. One thousandth short. This is
// the block that proves the guard is the exact three-decimal comparison
// mirroring validateApprovalTotal(), not a coarse "roughly 100" test.
await invalidTotalBlock('S3b invalid_total (99.999, the near miss)', [33.333, 33.333, 33.333], '99.999')
// S3c — over by a thousandth: 50.000 + 50.001 = 100.001. The other side
// of the same boundary, so the guard cannot be a one-sided `< 100`.
await invalidTotalBlock('S3c invalid_total (100.001, over by a thousandth)', [50, 50.001], '100.001')

// S3 must-succeed partners, both one thousandth away from the refusals
// above, which is what makes them partners rather than unrelated happy
// paths.
{
  // 33.333 + 33.333 + 33.334 = 100.000 exactly. Identical in shape to S3b
  // and differing only in the final thousandth: the function reads the
  // real sum, and lands exactly on 100.
  const sheet = await newSheet('draft')
  await newParty(sheet, COLLAB_A, 33.333, { approvalStatus: 'pending' })
  await newParty(sheet, COLLAB_B, 33.333, { approvalStatus: 'pending' })
  await newParty(sheet, COLLAB_A, 33.334, { approvalStatus: 'pending' })
  const { rows, error } = await sendRaw(sheet, { expectedStatus: 'draft' })
  if (error) fail('S3 (must-succeed, 33.333+33.333+33.334): the call raised: ' + JSON.stringify(error))
  else if (rows.length === 3 && rows.every(r => r.outcome === 'ok' && /^[0-9a-f]{64}$/.test(r.approval_token ?? ''))) {
    ok('S3 (must-succeed): 33.333 + 33.333 + 33.334 = 100.000 passes -- one thousandth away from S3b, so the guard reads the actual sum at three decimals')
  } else {
    fail('S3 (must-succeed, three thirds): expected three ok rows with tokens, got: ' + JSON.stringify(rows))
  }
  const after = await captureState(sheet)
  if (after.sheet.status === 'pending_approval' && after.tokens.every(t => /^[0-9a-f]{64}$/.test(t ?? ''))) {
    ok('S3 (must-succeed): the sheet flipped to pending_approval and all three parties hold a token -- the write path S3a/b/c asserted as unreached is real')
  } else {
    fail('S3 (must-succeed): the accepted total did not start a cycle -- ' + JSON.stringify(after.sheet) + ' ' + JSON.stringify(after.tokens))
  }
}
{
  // 50.000 + 50.000 = 100: the S3c pair, minus the stray thousandth.
  const sheet = await newSheet('draft')
  await newParty(sheet, COLLAB_A, 50, { approvalStatus: 'pending' })
  await newParty(sheet, COLLAB_B, 50, { approvalStatus: 'pending' })
  const { rows, error } = await sendRaw(sheet, { expectedStatus: 'draft' })
  if (error) fail('S3 (must-succeed, 50+50): the call raised: ' + JSON.stringify(error))
  else if (rows.length === 2 && rows.every(r => r.outcome === 'ok')) {
    ok('S3 (must-succeed): 50.000 + 50.000 = 100 passes -- one thousandth away from S3c')
  } else {
    fail('S3 (must-succeed, 50+50): expected two ok rows, got: ' + JSON.stringify(rows))
  }
}

// ── Final sweep over everything this file created ──────────────────────
{
  const { rows: env } = await c.query(
    `SELECT count(*)::int AS n FROM public.esign_envelopes WHERE split_sheet_id = ANY($1::uuid[])`,
    [createdSheets]
  )
  if (env[0].n === 0) ok(`final sweep: no envelope exists for any of the ${createdSheets.length} sheets this probe created -- send_for_approval never mints one, refused or not`)
  else fail(`final sweep: ${env[0].n} envelope row(s) exist across this probe's sheets`)

  const { rows: claims } = await c.query(
    `SELECT count(*)::int AS n FROM public.esign_mint_claims
      WHERE instrument_kind='split_sheet' AND subject_id = ANY($1::uuid[])`,
    [createdSheets]
  )
  if (claims[0].n === 0) ok('final sweep: no mint claim exists for any sheet this probe created')
  else fail(`final sweep: ${claims[0].n} mint claim(s) exist across this probe's sheets`)

  // The three invalid_total sheets must still be draft with no tokens.
  // Named as a count so a silent write by any block above is caught even
  // if its own assertions were somehow skipped.
  const { rows: untouched } = await c.query(
    `SELECT count(*)::int AS n FROM public.split_sheets s
      WHERE s.id = ANY($1::uuid[]) AND s.status = 'draft'
        AND NOT EXISTS (SELECT 1 FROM public.split_sheet_parties p
                         WHERE p.split_sheet_id = s.id AND p.approval_token IS NOT NULL)`,
    [createdSheets]
  )
  if (untouched[0].n === 3) ok('final sweep: exactly the three invalid_total sheets remain at draft with no party token -- every other sheet here was deliberately sent')
  else fail(`final sweep: expected 3 draft sheets with no party token (S3a, S3b, S3c), found ${untouched[0].n}`)
}

await c.end()

if (failures > 0) {
  console.log(`\n${failures} failure(s).`)
  process.exit(1)
}
console.log('\nAll send_for_approval guard probes passed.')
