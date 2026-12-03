// Behavioural probe closing Codex's Medium finding: split_sheets.
// all_approved_at was never cleared by any write path before this
// revision, so it could assert consensus that no longer existed. The
// invariant this file proves, at every write site:
//
//   all_approved_at IS NOT NULL  if and only if  every party on the sheet
//   currently reads approval_status = 'approved'.
//
// And when it stays non-NULL across a write, the ORIGINAL value survives
// -- it is never re-stamped (coalesce(all_approved_at, v_now), never a
// bare v_now).
//
//   Test 1  the exact pre-fix defect scenario: a stale all_approved_at
//           timestamp exists on a sheet where a party is no longer
//           approved (the live RPCs could never reach this state through
//           their OWN write paths before this fix -- simulated here via
//           direct SQL, the same technique probe-c1-findings.mjs's M-2
//           test and probe-mint-counter-fence.mjs's expireLease() already
//           use to reach a state the RPC surface itself cannot produce).
//           A counter on the now-reachable pending party must clear it.
//   Test 2  a fully approved sheet, sent for a new approval cycle:
//           all_approved_at cleared.
//   Test 3  the exact case Codex named -- a sibling approves while
//           another party is countered. Status stays countered AND
//           all_approved_at stays NULL.
//   Test 4  all parties approve: all_approved_at is SET, and a later
//           approve-retry does not re-stamp it (the value, not merely its
//           non-NULL-ness, is asserted unchanged).
//   Test 5  finalize_mint: the fast lane SETS all_approved_at; a
//           non-fast-lane mint on an otherwise-unapproved sheet does not
//           invent one.
//   Test 6  finalize_void on a fully-approved sheet with no counters
//           returns the sheet to 'approved' with all_approved_at intact
//           (the exact same value, not merely still non-NULL).
//   Test 7  finalize_void with a counter present (simulated via direct
//           SQL, mirroring probe-c1-findings.mjs's M-2 -- approve_or_
//           counter itself refuses a counter on an esign_pending sheet,
//           per probe-lifecycle-gate.mjs's freeze boundary, so this state
//           is reachable only the same way M-2's race window is) returns
//           'countered' with all_approved_at cleared.
//   Test 8  the backfill UPDATE repairs a pre-seeded stale row and leaves
//           a legitimately-consensual row alone. Run as a standalone
//           statement here (identical to the migration's own copy)
//           because the migration's backfill already ran once, before
//           this test's rows existed, at apply.mjs time.
//
// A final cross-file invariant sweep (no split_sheets row anywhere may
// have all_approved_at set while any party isn't approved) runs as its own
// step in run-all.mjs, registered LAST, so it also covers every row any
// OTHER probe file in this suite left behind.
import { Client } from 'pg'

const c = new Client({
  host: process.env.PGHOST ?? '/private/tmp/pgtest',
  port: Number(process.env.PGPORT ?? 54329),
  user: 'postgres',
  database: process.env.PGDATABASE ?? 'preC2aTest',
})
await c.connect()

const INITIATOR = '11111111-1111-1111-1111-111111111111'
const COLLAB_A = 'aaaaaaaa-0000-0000-0000-000000000003'
const COLLAB_B = 'aaaaaaaa-0000-0000-0000-000000000004'
const expIso = () => new Date(Date.now() + 30 * 86400000).toISOString()
let tokenSeq = 0
const nextApprovalToken = () => `invariant-token-${process.pid}-${Date.now()}-${tokenSeq++}`

let failures = 0
function ok(msg) { console.log('OK    ' + msg) }
function fail(msg) { console.log('FAIL  ' + msg); failures++ }

async function newSheet(status = 'draft') {
  const { rows } = await c.query(
    `INSERT INTO public.split_sheets (initiator_user_id, song_name, status) VALUES ($1,'Song',$2) RETURNING id`,
    [INITIATOR, status]
  )
  return rows[0].id
}

async function newParty(sheetId, collaboratorId, pct, approvalStatus = 'pending') {
  const { rows } = await c.query(
    `INSERT INTO public.split_sheet_parties (split_sheet_id, collaborator_id, name, email, split_percentage, approval_status, approval_token, token_expires_at)
     VALUES ($1, $2, 'Party', 'p@example.com', $3, $4, $5, $6) RETURNING id, approval_token`,
    [sheetId, collaboratorId, pct, approvalStatus, nextApprovalToken(), expIso()]
  )
  return rows[0]
}

async function approveByToken(token) {
  return (await c.query(
    `SELECT * FROM public.split_sheet_approve_or_counter($1,'approve',NULL)`,
    [token]
  )).rows[0]
}

async function counterByToken(token, split) {
  return (await c.query(
    `SELECT * FROM public.split_sheet_approve_or_counter($1,'counter',$2)`,
    [token, split]
  )).rows[0]
}

async function sendForApproval(sheetId, expectedStatus) {
  return (await c.query(
    'SELECT * FROM public.split_sheet_send_for_approval($1,$2,$3,$4)',
    [sheetId, INITIATOR, expIso(), expectedStatus]
  )).rows
}

async function sheetRow(sheetId) {
  return (await c.query('SELECT status, all_approved_at FROM public.split_sheets WHERE id=$1', [sheetId])).rows[0]
}

async function prepare(sheetId, partyIds, claimToken, leaseSeconds = 900) {
  const snapshot = JSON.stringify(partyIds.map(id => ({ partyId: id, identity: {} })))
  return (await c.query(
    'SELECT * FROM public.split_sheet_prepare_mint($1,$2,$3,$4,$5)',
    [sheetId, INITIATOR, claimToken, snapshot, leaseSeconds]
  )).rows[0]
}

async function beginProviderMint(sheetId, claimToken, fenceToken) {
  return (await c.query(
    'SELECT * FROM public.split_sheet_begin_provider_mint($1,$2,$3,$4)',
    [sheetId, INITIATOR, claimToken, fenceToken]
  )).rows[0]
}

async function recordProvider(sheetId, claimToken, requestId, templateId = 'tmpl') {
  await c.query('SELECT public.record_esign_mint_provider($1,$2,$3,$4,$5)', [
    'split_sheet', sheetId, claimToken, requestId, templateId,
  ])
}

async function finalizeMint(sheetId, claimToken, requestId, signers, isFastLane) {
  return (await c.query(
    'SELECT * FROM public.split_sheet_finalize_mint($1,$2,$3,$4,$5,$6,$7)',
    [sheetId, claimToken, requestId, 'tmpl', JSON.stringify(signers), isFastLane, expIso()]
  )).rows[0]
}

async function finalizeVoid(sheetId, envelopeId, expectedEnvelopeStatus) {
  return (await c.query(
    'SELECT * FROM public.split_sheet_finalize_void($1,$2,$3,$4)',
    [sheetId, INITIATOR, envelopeId, expectedEnvelopeStatus]
  )).rows[0]
}

// ── Test 1 — the pre-fix defect scenario: a stale timestamp survives on
// a sheet with a non-approved party, and a counter must repair it ──────
{
  const sheet = await newSheet('draft')
  const pA = await newParty(sheet, COLLAB_A, 60, 'pending')
  const pB = await newParty(sheet, COLLAB_B, 40, 'pending')

  const a1 = await approveByToken(pA.approval_token)
  const a2 = await approveByToken(pB.approval_token)
  if (a1.outcome === 'ok' && a2.outcome === 'ok' && a2.sheet_status === 'approved') {
    ok('Test 1 setup: both parties approve, sheet reaches approved')
  } else {
    fail('Test 1 setup: full approval did not land as expected: ' + JSON.stringify([a1, a2]))
  }
  const afterApproval = await sheetRow(sheet)
  if (afterApproval.all_approved_at !== null) ok('Test 1 setup: all_approved_at is set after full approval')
  else fail('Test 1 setup: all_approved_at was not set after full approval')

  // Simulate the exact pre-fix defect directly: reset party A back to
  // pending WITHOUT going through any RPC (the RPC surface itself cannot
  // reach this -- approve_or_counter has no "un-approve" action -- so this
  // mirrors the technique the harness already uses elsewhere to reach a
  // state only a direct write, not the public RPC surface, can produce).
  // all_approved_at is left exactly as the full approval set it: stale,
  // non-NULL, now untrue.
  await c.query(`UPDATE public.split_sheet_parties SET approval_status='pending', approved_at=NULL WHERE id=$1`, [pA.id])
  const stale = await sheetRow(sheet)
  if (stale.all_approved_at !== null) ok('Test 1: the stale timestamp is confirmed present before the counter')
  else fail('Test 1: setup lost the stale timestamp before the counter could be tested')

  const refreshedToken = (await c.query('SELECT approval_token FROM public.split_sheet_parties WHERE id=$1', [pA.id])).rows[0].approval_token
  const countered = await counterByToken(refreshedToken, 55)
  if (countered.outcome === 'ok' && countered.sheet_status === 'countered') {
    ok('Test 1: the counter lands and flips the sheet to countered')
  } else {
    fail('Test 1: expected outcome ok / sheet_status countered, got: ' + JSON.stringify(countered))
  }
  const after = await sheetRow(sheet)
  if (after.all_approved_at === null) ok('Test 1: all_approved_at is cleared by the counter -- the stale timestamp does not survive')
  else fail('Test 1: all_approved_at survived the counter: ' + JSON.stringify(after.all_approved_at))
}

// ── Test 1 (must-succeed partner) — an ordinary counter on a sheet that
// was never fully approved still lands exactly as before ───────────────
{
  const sheet = await newSheet('draft')
  const pA = await newParty(sheet, COLLAB_A, 100, 'pending')
  const countered = await counterByToken(pA.approval_token, 70)
  const after = await sheetRow(sheet)
  if (countered.outcome === 'ok' && after.status === 'countered' && after.all_approved_at === null) {
    ok('Test 1 (must-succeed): an ordinary counter on a never-approved sheet lands normally, all_approved_at stays NULL')
  } else {
    fail('Test 1 (must-succeed): unexpected: ' + JSON.stringify([countered, after]))
  }
}

// ── Test 2 — fully approved, then send_for_approval starts a new cycle ─
{
  const sheet = await newSheet('draft')
  const pA = await newParty(sheet, COLLAB_A, 100, 'pending')
  const approved = await approveByToken(pA.approval_token)
  if (approved.outcome !== 'ok' || approved.sheet_status !== 'approved') {
    fail('Test 2 setup: approval did not land: ' + JSON.stringify(approved))
  }
  const beforeResend = await sheetRow(sheet)
  if (beforeResend.all_approved_at !== null) ok('Test 2 setup: all_approved_at is set before the resend')
  else fail('Test 2 setup: all_approved_at was not set before the resend')

  const resent = await sendForApproval(sheet, 'approved')
  if (resent.length === 1 && resent[0].outcome === 'ok') ok('Test 2: send_for_approval starts a new cycle on the fully approved sheet')
  else fail('Test 2: send_for_approval did not return ok: ' + JSON.stringify(resent))

  const after = await sheetRow(sheet)
  if (after.status === 'pending_approval' && after.all_approved_at === null) {
    ok('Test 2: the new cycle clears all_approved_at')
  } else {
    fail('Test 2: expected pending_approval / all_approved_at NULL, got: ' + JSON.stringify(after))
  }
}

// ── Test 2 (must-succeed partner) — send_for_approval on an unrelated,
// never-approved sheet still works and all_approved_at stays NULL ──────
{
  const sheet = await newSheet('draft')
  await newParty(sheet, COLLAB_A, 100, 'pending')
  const sent = await sendForApproval(sheet, 'draft')
  const after = await sheetRow(sheet)
  if (sent.length === 1 && sent[0].outcome === 'ok' && after.status === 'pending_approval' && after.all_approved_at === null) {
    ok('Test 2 (must-succeed): send_for_approval on a never-approved sheet is unaffected')
  } else {
    fail('Test 2 (must-succeed): unexpected: ' + JSON.stringify([sent, after]))
  }
}

// ── Test 3 — the exact case Codex named: a sibling approves while
// another party is countered ────────────────────────────────────────────
{
  const sheet = await newSheet('draft')
  const pA = await newParty(sheet, COLLAB_A, 60, 'pending')
  const pB = await newParty(sheet, COLLAB_B, 40, 'pending')

  const countered = await counterByToken(pA.approval_token, 45)
  if (countered.outcome === 'ok' && countered.sheet_status === 'countered') ok('Test 3 setup: party A counters, sheet is countered')
  else fail('Test 3 setup: counter did not land: ' + JSON.stringify(countered))

  const approvedB = await approveByToken(pB.approval_token)
  if (approvedB.outcome === 'ok' && approvedB.sheet_status === 'countered') {
    ok('Test 3: a sibling approval cannot erase the countered status at the sheet level')
  } else {
    fail('Test 3: expected sheet_status countered after the sibling approval, got: ' + JSON.stringify(approvedB))
  }

  const after = await sheetRow(sheet)
  if (after.status === 'countered' && after.all_approved_at === null) {
    ok('Test 3: status stays countered AND all_approved_at stays NULL -- the exact case Codex named')
  } else {
    fail('Test 3: expected countered / NULL, got: ' + JSON.stringify(after))
  }
}

// ── Test 4 — all parties approve: SET, and a retry does not re-stamp ──
{
  const sheet = await newSheet('draft')
  const pA = await newParty(sheet, COLLAB_A, 60, 'pending')
  const pB = await newParty(sheet, COLLAB_B, 40, 'pending')

  await approveByToken(pA.approval_token)
  const second = await approveByToken(pB.approval_token)
  if (second.outcome !== 'ok' || second.sheet_status !== 'approved') {
    fail('Test 4 setup: full approval did not land: ' + JSON.stringify(second))
  }
  const first = await sheetRow(sheet)
  if (first.all_approved_at !== null) ok('Test 4: all_approved_at is SET once every party has approved')
  else fail('Test 4: all_approved_at was not set after full approval')

  // Retry exemption: re-approving A (already approved) must not re-stamp
  // the sheet-level timestamp, not merely leave it non-NULL.
  const retry = await approveByToken(pA.approval_token)
  if (retry.outcome !== 'ok' || retry.party_transitioned !== false) {
    fail('Test 4: the retry did not behave as the exemption expects: ' + JSON.stringify(retry))
  }
  const afterRetry = await sheetRow(sheet)
  if (String(afterRetry.all_approved_at) === String(first.all_approved_at)) {
    ok('Test 4: a later approve-retry does not re-stamp all_approved_at -- the VALUE is unchanged, not merely non-NULL')
  } else {
    fail('Test 4: all_approved_at changed on retry: before ' + first.all_approved_at + ', after ' + afterRetry.all_approved_at)
  }

  // A clock-resolution-proof version of the same check: two approve calls
  // issued back-to-back can land within the same now() tick even under the
  // bug this test exists to catch (confirmed directly against a mutated
  // function during verification -- two real calls 1.1s apart DID show a
  // re-stamp, but two calls issued as fast as this test issues them did
  // not, because both landed in the same timestamp tick). Backdating
  // all_approved_at to a value far outside any now() tick removes that
  // flakiness: coalesce(all_approved_at, v_now) must preserve this exact
  // backdated value; an unconditional v_now would overwrite it with
  // something close to the current time, which is trivially distinguishable
  // from 2020.
  const backdated = '2020-01-01T00:00:00.000Z'
  await c.query('UPDATE public.split_sheets SET all_approved_at=$2 WHERE id=$1', [sheet, backdated])
  const retry2 = await approveByToken(pA.approval_token)
  if (retry2.outcome !== 'ok') fail('Test 4 (backdated retry): unexpected outcome: ' + JSON.stringify(retry2))
  const afterBackdatedRetry = (await sheetRow(sheet)).all_approved_at
  if (new Date(afterBackdatedRetry).getTime() === new Date(backdated).getTime()) {
    ok('Test 4 (clock-proof): a retry preserves a deliberately backdated all_approved_at exactly -- coalesce, not an unconditional v_now')
  } else {
    fail('Test 4 (clock-proof): the backdated timestamp was overwritten: expected ' + backdated + ', got ' + afterBackdatedRetry)
  }
}

// ── Test 5 — finalize_mint: fast lane sets it, non-fast-lane invents
// nothing ────────────────────────────────────────────────────────────
{
  const sheet = await newSheet('draft')
  const pA = await newParty(sheet, COLLAB_A, 100, 'pending')
  const claimToken = '77777777-0000-0000-0000-000000000001'
  const prepared = await prepare(sheet, [pA.id], claimToken)
  if (prepared.outcome !== 'ok') fail('Test 5 fast-lane setup: prepare_mint did not return ok: ' + JSON.stringify(prepared))
  const began = await beginProviderMint(sheet, claimToken, prepared.fence_token)
  if (began.outcome !== 'ok') fail('Test 5 fast-lane setup: begin_provider_mint did not return ok: ' + JSON.stringify(began))
  await recordProvider(sheet, claimToken, 'req-invariant-fast')

  const before = await sheetRow(sheet)
  if (before.all_approved_at === null) ok('Test 5 fast-lane setup: all_approved_at is NULL before the mint (party is still pending)')
  else fail('Test 5 fast-lane setup: all_approved_at was unexpectedly already set')

  const minted = await finalizeMint(sheet, claimToken, 'req-invariant-fast', [
    { party_id: pA.id, docuseal_submitter_id: 'sub-fast', signer_slug: 'slug-fast' },
  ], true)
  if (minted.outcome !== 'ok') fail('Test 5 fast-lane: finalize_mint did not return ok: ' + JSON.stringify(minted))

  const after = await sheetRow(sheet)
  if (after.all_approved_at !== null) ok('Test 5: the fast lane SETS all_approved_at -- signature counts as approval')
  else fail('Test 5: the fast lane did not set all_approved_at')
}
{
  const sheet = await newSheet('draft')
  const pA = await newParty(sheet, COLLAB_A, 100, 'pending')
  const claimToken = '77777777-0000-0000-0000-000000000002'
  const prepared = await prepare(sheet, [pA.id], claimToken)
  const began = await beginProviderMint(sheet, claimToken, prepared.fence_token)
  if (began.outcome !== 'ok') fail('Test 5 non-fast-lane setup: begin_provider_mint did not return ok: ' + JSON.stringify(began))
  await recordProvider(sheet, claimToken, 'req-invariant-nonfast')

  const minted = await finalizeMint(sheet, claimToken, 'req-invariant-nonfast', [
    { party_id: pA.id, docuseal_submitter_id: 'sub-nonfast', signer_slug: 'slug-nonfast' },
  ], false)
  if (minted.outcome !== 'ok') fail('Test 5 non-fast-lane: finalize_mint did not return ok: ' + JSON.stringify(minted))

  const after = await sheetRow(sheet)
  if (after.all_approved_at === null) ok('Test 5 (must-succeed): a non-fast-lane mint on a party that never approved does not invent an all_approved_at')
  else fail('Test 5 (must-succeed): non-fast-lane mint unexpectedly set all_approved_at: ' + JSON.stringify(after.all_approved_at))
}
// A third sub-case the two above cannot distinguish: when all_approved_at
// is ALREADY non-NULL going into a fast-lane mint (a real earlier
// consensus, not merely absent), the fast lane must preserve that exact
// value rather than re-stamping it to a fresh v_now -- otherwise it is
// indistinguishable from the bug this fix closes, it would just always
// happen to coincide with "now" in the common case where nobody approved
// first. Deliberately backdated (see Test 4's note on clock resolution)
// so "preserved" and "re-stamped to approximately now" cannot coincide by
// chance.
{
  const sheet = await newSheet('draft')
  const pA = await newParty(sheet, COLLAB_A, 100, 'pending')
  const claimToken = '77777777-0000-0000-0000-000000000004'
  const prepared = await prepare(sheet, [pA.id], claimToken)
  const began = await beginProviderMint(sheet, claimToken, prepared.fence_token)
  if (began.outcome !== 'ok') fail('Test 5 (coalesce check) setup: begin_provider_mint did not return ok: ' + JSON.stringify(began))
  await recordProvider(sheet, claimToken, 'req-invariant-fast-coalesce')

  const backdated = '2018-03-04T00:00:00.000Z'
  await c.query('UPDATE public.split_sheets SET all_approved_at=$2 WHERE id=$1', [sheet, backdated])

  const minted = await finalizeMint(sheet, claimToken, 'req-invariant-fast-coalesce', [
    { party_id: pA.id, docuseal_submitter_id: 'sub-fast-coalesce', signer_slug: 'slug-fast-coalesce' },
  ], true)
  if (minted.outcome !== 'ok') fail('Test 5 (coalesce check): finalize_mint did not return ok: ' + JSON.stringify(minted))

  const after = (await sheetRow(sheet)).all_approved_at
  if (new Date(after).getTime() === new Date(backdated).getTime()) {
    ok('Test 5 (coalesce check): the fast lane preserves an ALREADY-set all_approved_at exactly -- coalesce, not an unconditional v_now')
  } else {
    fail('Test 5 (coalesce check): the fast lane overwrote an existing all_approved_at: expected ' + backdated + ', got ' + after)
  }
}

// ── Test 6 — finalize_void on a fully-approved sheet with no counters
// returns 'approved' with all_approved_at INTACT (the same value) ──────
{
  const sheet = await newSheet('draft')
  const pA = await newParty(sheet, COLLAB_A, 60, 'pending')
  const pB = await newParty(sheet, COLLAB_B, 40, 'pending')
  await approveByToken(pA.approval_token)
  const fullyApproved = await approveByToken(pB.approval_token)
  if (fullyApproved.outcome !== 'ok' || fullyApproved.sheet_status !== 'approved') {
    fail('Test 6 setup: full approval did not land: ' + JSON.stringify(fullyApproved))
  }
  const ts1 = (await sheetRow(sheet)).all_approved_at
  if (ts1 !== null) ok('Test 6 setup: all_approved_at is set after full approval')
  else fail('Test 6 setup: all_approved_at was not set')

  const claimToken = '77777777-0000-0000-0000-000000000003'
  const prepared = await prepare(sheet, [pA.id, pB.id], claimToken)
  const began = await beginProviderMint(sheet, claimToken, prepared.fence_token)
  if (began.outcome !== 'ok') fail('Test 6 setup: begin_provider_mint did not return ok: ' + JSON.stringify(began))
  await recordProvider(sheet, claimToken, 'req-invariant-void-approved')
  const minted = await finalizeMint(sheet, claimToken, 'req-invariant-void-approved', [
    { party_id: pA.id, docuseal_submitter_id: 'sub-a', signer_slug: 'slug-a' },
    { party_id: pB.id, docuseal_submitter_id: 'sub-b', signer_slug: 'slug-b' },
  ], false)
  if (minted.outcome !== 'ok') fail('Test 6 setup: finalize_mint did not return ok: ' + JSON.stringify(minted))

  // Clock-resolution-proof setup (see Test 4's identical note): backdate
  // all_approved_at to a value no now() call in this test run could ever
  // produce, so "preserved" and "re-stamped to approximately now" are
  // trivially distinguishable regardless of how fast this test executes.
  const backdated = '2019-06-15T00:00:00.000Z'
  await c.query('UPDATE public.split_sheets SET all_approved_at=$2 WHERE id=$1', [sheet, backdated])

  const voided = await finalizeVoid(sheet, minted.envelope_id, 'pending')
  if (voided.outcome === 'ok' && voided.sheet_status === 'approved') {
    ok('Test 6: finalize_void on a fully-approved sheet with no counters returns it to approved')
  } else {
    fail('Test 6: expected outcome ok / sheet_status approved, got: ' + JSON.stringify(voided))
  }
  const ts2 = (await sheetRow(sheet)).all_approved_at
  if (new Date(ts2).getTime() === new Date(backdated).getTime()) {
    ok('Test 6: all_approved_at preserves the deliberately backdated value exactly across the void -- coalesce, not an unconditional v_now (clock-resolution-proof; see Test 4 for why ts1 itself is not used for this comparison)')
  } else {
    fail('Test 6: the backdated timestamp was overwritten across the void: expected ' + backdated + ', got ' + ts2)
  }
}

// ── Test 7 — finalize_void with a counter present returns 'countered'
// with all_approved_at cleared ──────────────────────────────────────────
// approve_or_counter itself refuses a counter on an esign_pending sheet
// (probe-lifecycle-gate.mjs's freeze boundary), so a countered party on an
// esign_pending sheet is reachable only the same way probe-c1-findings.mjs's
// M-2 test reaches it: a direct write simulating a race the RPC surface
// cannot produce on its own, not a defect in the counter RPC itself.
{
  const sheet = await newSheet('esign_pending')
  const pA = await newParty(sheet, COLLAB_A, 60, 'approved')
  const pB = await newParty(sheet, COLLAB_B, 40, 'approved')
  const seedTs = new Date().toISOString()
  await c.query('UPDATE public.split_sheets SET all_approved_at=$2 WHERE id=$1', [sheet, seedTs])
  const envelope = (await c.query(
    `INSERT INTO public.esign_envelopes (split_sheet_id, status) VALUES ($1,'pending') RETURNING id`,
    [sheet]
  )).rows[0].id

  await c.query(`UPDATE public.split_sheet_parties SET approval_status='countered', counter_proposal=25 WHERE id=$1`, [pA.id])

  const voided = await finalizeVoid(sheet, envelope, 'pending')
  if (voided.outcome === 'ok' && voided.sheet_status === 'countered') {
    ok('Test 7: finalize_void with a counter present returns countered')
  } else {
    fail('Test 7: expected outcome ok / sheet_status countered, got: ' + JSON.stringify(voided))
  }
  const after = await sheetRow(sheet)
  if (after.all_approved_at === null) ok('Test 7: all_approved_at is cleared')
  else fail('Test 7: all_approved_at survived: ' + JSON.stringify(after.all_approved_at))
}

// ── Test 8 — the backfill repairs a stale row and leaves a consensual
// row alone. Re-run as a standalone statement (identical to the migration
// file's own copy): the migration's own backfill ran once, at apply.mjs
// time, before these rows existed. ─────────────────────────────────────
const BACKFILL_SQL = `
  UPDATE public.split_sheets s
     SET all_approved_at = NULL
   WHERE s.all_approved_at IS NOT NULL
     AND (
       NOT EXISTS (
         SELECT 1 FROM public.split_sheet_parties p
          WHERE p.split_sheet_id = s.id
       )
       OR EXISTS (
         SELECT 1 FROM public.split_sheet_parties p
          WHERE p.split_sheet_id = s.id
            AND p.approval_status <> 'approved'
       )
     )
`
{
  // Stale row: all_approved_at set, but one party is not approved --
  // seeded directly, bypassing every RPC, to reproduce exactly the shape
  // a pre-fix production row would have had.
  const staleSheet = await newSheet('approved')
  await newParty(staleSheet, COLLAB_A, 60, 'approved')
  await newParty(staleSheet, COLLAB_B, 40, 'pending')
  const staleTs = new Date().toISOString()
  await c.query('UPDATE public.split_sheets SET all_approved_at=$2 WHERE id=$1', [staleSheet, staleTs])

  // Legitimately consensual row: every party approved, timestamp seeded
  // the same way -- must survive the backfill untouched.
  const goodSheet = await newSheet('approved')
  await newParty(goodSheet, COLLAB_A, 100, 'approved')
  const goodTs = new Date().toISOString()
  await c.query('UPDATE public.split_sheets SET all_approved_at=$2 WHERE id=$1', [goodSheet, goodTs])

  await c.query(BACKFILL_SQL)

  const staleAfter = (await sheetRow(staleSheet)).all_approved_at
  if (staleAfter === null) ok('Test 8: the backfill repairs the pre-seeded stale row')
  else fail('Test 8: the stale row survived the backfill: ' + JSON.stringify(staleAfter))

  const goodAfter = (await sheetRow(goodSheet)).all_approved_at
  // pg returns timestamptz as a Date; compare by epoch millis rather than
  // string representation, which differs between the ISO string sent and
  // the Date's own toString() timezone rendering even when the instant is
  // identical.
  if (goodAfter !== null && new Date(goodAfter).getTime() === new Date(goodTs).getTime()) {
    ok('Test 8: the backfill leaves a legitimately-consensual row untouched')
  } else {
    fail('Test 8: the backfill altered a legitimately-consensual row: before ' + goodTs + ', after ' + goodAfter)
  }

  // Idempotent: running it again finds nothing left to touch.
  const before = (await c.query(
    `SELECT count(*) FROM public.split_sheets s WHERE s.all_approved_at IS NOT NULL AND (
       NOT EXISTS (SELECT 1 FROM public.split_sheet_parties p WHERE p.split_sheet_id = s.id)
       OR EXISTS (SELECT 1 FROM public.split_sheet_parties p WHERE p.split_sheet_id = s.id AND p.approval_status <> 'approved')
     )`
  )).rows[0].count
  if (Number(before) === 0) ok('Test 8: the backfill is idempotent -- no rows left to repair on a second pass')
  else fail('Test 8: ' + before + ' row(s) still need repair after the backfill already ran')
}

await c.end()

if (failures > 0) {
  console.log(`\n${failures} failure(s).`)
  process.exit(1)
}
console.log('\nAll all_approved_at invariant probes passed.')
