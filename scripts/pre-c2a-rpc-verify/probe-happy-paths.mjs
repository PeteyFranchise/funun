// Behavioural probe: each of the four RPCs' happy path, AND a refusal half
// for each -- a refusal-only probe proves nothing (the plan's own words),
// so every RPC gets at least one 'ok' outcome and one non-'ok' outcome
// exercised here.
import { Client } from 'pg'

const c = new Client({
  host: process.env.PGHOST ?? '/private/tmp/pgtest',
  port: Number(process.env.PGPORT ?? 54329),
  user: 'postgres',
  database: process.env.PGDATABASE ?? 'preC2aTest',
})
await c.connect()

const INITIATOR = '11111111-1111-1111-1111-111111111111'
const PROJECT = 'aaaaaaaa-0000-0000-0000-000000000001'
const WORK = 'aaaaaaaa-0000-0000-0000-000000000002'
const COLLAB_A = 'aaaaaaaa-0000-0000-0000-000000000003'
const COLLAB_B = 'aaaaaaaa-0000-0000-0000-000000000004'
const expIso = () => new Date(Date.now() + 30 * 86400000).toISOString()

let failures = 0
function ok(msg) { console.log('OK    ' + msg) }
function fail(msg) { console.log('FAIL  ' + msg); failures++ }

async function newSheet(status = 'draft') {
  const { rows } = await c.query(
    `INSERT INTO public.split_sheets (initiator_user_id, vault_project_id, work_id, song_name, status)
     VALUES ($1, $2, $3, 'Song', $4) RETURNING id`,
    [INITIATOR, PROJECT, WORK, status]
  )
  return rows[0].id
}

async function newParty(sheetId, collaboratorId, pct, approvalStatus = 'pending') {
  const { rows } = await c.query(
    `INSERT INTO public.split_sheet_parties (split_sheet_id, collaborator_id, name, email, split_percentage, approval_status)
     VALUES ($1, $2, 'Party', 'p@example.com', $3, $4) RETURNING id`,
    [sheetId, collaboratorId, pct, approvalStatus]
  )
  return rows[0].id
}

// ── split_sheet_send_for_approval: happy path ───────────────────────────
{
  const sheet = await newSheet('draft')
  const pA = await newParty(sheet, COLLAB_A, 60)
  const pB = await newParty(sheet, COLLAB_B, 40)
  const { rows } = await c.query(
    'SELECT * FROM public.split_sheet_send_for_approval($1,$2,$3,$4)',
    [sheet, INITIATOR, expIso(), 'draft']
  )
  if (rows.length === 2 && rows.every(r => r.outcome === 'ok' && r.approval_token?.length === 64)) {
    ok('send_for_approval happy path: two 64-char tokens, outcome ok')
  } else {
    fail('send_for_approval happy path did not return two ok rows with tokens: ' + JSON.stringify(rows))
  }
  const sheetRow = (await c.query('SELECT status FROM public.split_sheets WHERE id=$1', [sheet])).rows[0]
  if (sheetRow.status === 'pending_approval') ok('send_for_approval flips sheet to pending_approval')
  else fail('send_for_approval left sheet at ' + sheetRow.status)
}

// ── split_sheet_send_for_approval: refusal half (empty sheet) ───────────
{
  const sheet = await newSheet('draft')
  const { rows } = await c.query(
    'SELECT * FROM public.split_sheet_send_for_approval($1,$2,$3,$4)',
    [sheet, INITIATOR, expIso(), 'draft']
  )
  if (rows.length === 1 && rows[0].outcome === 'empty') ok('send_for_approval refuses a sheet with no parties')
  else fail('send_for_approval did not refuse an empty sheet: ' + JSON.stringify(rows))
}

// ── split_sheet_approve_or_counter: happy path (approve both -> approved) ─
{
  const sheet = await newSheet('draft')
  const pA = await newParty(sheet, COLLAB_A, 60)
  const pB = await newParty(sheet, COLLAB_B, 40)
  const sent = await c.query('SELECT * FROM public.split_sheet_send_for_approval($1,$2,$3,$4)', [sheet, INITIATOR, expIso(), 'draft'])
  const tokenA = sent.rows.find(r => r.party_id === pA).approval_token
  const tokenB = sent.rows.find(r => r.party_id === pB).approval_token

  const a = (await c.query('SELECT * FROM public.split_sheet_approve_or_counter($1,$2,NULL)', [tokenA, 'approve'])).rows[0]
  if (a.outcome === 'ok' && a.party_transitioned === true && a.sheet_status === 'pending_approval') {
    ok('approve_or_counter: first approval transitions, sheet stays pending_approval')
  } else {
    fail('first approval unexpected: ' + JSON.stringify(a))
  }

  const b = (await c.query('SELECT * FROM public.split_sheet_approve_or_counter($1,$2,NULL)', [tokenB, 'approve'])).rows[0]
  if (b.outcome === 'ok' && b.party_transitioned === true && b.sheet_status === 'approved') {
    ok('approve_or_counter: second approval flips sheet to approved')
  } else {
    fail('second approval unexpected: ' + JSON.stringify(b))
  }

  // Retry exemption: re-approving A (already approved) must not re-stamp
  // approved_at and must report party_transitioned = false.
  const before = (await c.query('SELECT approved_at FROM public.split_sheet_parties WHERE id=$1', [pA])).rows[0].approved_at
  const retry = (await c.query('SELECT * FROM public.split_sheet_approve_or_counter($1,$2,NULL)', [tokenA, 'approve'])).rows[0]
  const afterAt = (await c.query('SELECT approved_at FROM public.split_sheet_parties WHERE id=$1', [pA])).rows[0].approved_at
  if (retry.outcome === 'ok' && retry.party_transitioned === false && String(before) === String(afterAt)) {
    ok('approve_or_counter: retry exemption does not transition or re-stamp approved_at')
  } else {
    fail('retry exemption behaved unexpectedly: ' + JSON.stringify(retry))
  }
}

// ── split_sheet_approve_or_counter: refusal half (already_used for counter) ─
{
  const sheet = await newSheet('draft')
  const pA = await newParty(sheet, COLLAB_A, 100)
  const sent = await c.query('SELECT * FROM public.split_sheet_send_for_approval($1,$2,$3,$4)', [sheet, INITIATOR, expIso(), 'draft'])
  const token = sent.rows[0].approval_token
  await c.query('SELECT * FROM public.split_sheet_approve_or_counter($1,$2,$3)', [token, 'counter', 30])
  const second = (await c.query('SELECT * FROM public.split_sheet_approve_or_counter($1,$2,$3)', [token, 'counter', 50])).rows[0]
  if (second.outcome === 'already_used') ok('approve_or_counter refuses a second counter on an already-countered party')
  else fail('expected already_used on a second counter, got: ' + JSON.stringify(second))
}

// ── split_sheet_prepare_mint + split_sheet_finalize_mint + finalize_void:
// happy path ─────────────────────────────────────────────────────────
let mintedSheet, mintedEnvelope
{
  const sheet = await newSheet('approved')
  const pA = await newParty(sheet, COLLAB_A, 100, 'approved')
  const claimToken = '55555555-0000-0000-0000-000000000001'

  const prepared = (await c.query(
    'SELECT * FROM public.split_sheet_prepare_mint($1,$2,$3,$4,$5)',
    [sheet, INITIATOR, claimToken, JSON.stringify([{ partyId: pA, identity: {} }]), 900]
  )).rows[0]
  if (prepared.outcome === 'ok' && prepared.required_party_ids?.length === 1 && prepared.agreement_digest) {
    ok('prepare_mint happy path: claim created, required party set and digest returned')
  } else {
    fail('prepare_mint happy path unexpected: ' + JSON.stringify(prepared))
  }

  // Between prepare and the provider call, the real route calls
  // split_sheet_begin_provider_mint immediately before DocuSeal --
  // required 2026-12-03 so finalize_mint's claim_state='provider_in_flight'
  // check (closing the Low finding) does not refuse this happy path.
  const began = (await c.query(
    'SELECT * FROM public.split_sheet_begin_provider_mint($1,$2,$3,$4)',
    [sheet, INITIATOR, claimToken, prepared.fence_token]
  )).rows[0]
  if (began.outcome !== 'ok') fail('finalize_mint happy path setup: begin_provider_mint did not return ok: ' + JSON.stringify(began))

  // Then the real route calls DocuSeal and record_esign_mint_provider()
  // (migration 216) to attach the provider request id to the claim --
  // finalize_mint's claim match requires it.
  await c.query('SELECT public.record_esign_mint_provider($1,$2,$3,$4,$5)', [
    'split_sheet', sheet, claimToken, 'req-happy', 'tmpl-happy',
  ])

  const signers = JSON.stringify([{ party_id: pA, docuseal_submitter_id: 'sub-1', signer_slug: 'slug-1' }])
  const { rows } = await c.query(
    'SELECT * FROM public.split_sheet_finalize_mint($1,$2,$3,$4,$5,$6,$7)',
    [sheet, claimToken, 'req-happy', 'tmpl-happy', signers, false, expIso()]
  )
  const mint = rows[0]
  mintedSheet = sheet
  if (mint.outcome === 'ok' && mint.sheet_status === 'esign_pending' && mint.envelope_id) {
    ok('finalize_mint happy path: envelope created, sheet esign_pending')
  } else {
    fail('finalize_mint happy path unexpected: ' + JSON.stringify(mint))
  }
  mintedEnvelope = mint.envelope_id

  const claimGone = (await c.query('SELECT 1 FROM public.esign_mint_claims WHERE subject_id=$1', [sheet])).rows
  if (claimGone.length === 0) ok('finalize_mint completes (deletes) the mint claim')
  else fail('mint claim row still present after finalize_mint')

  const signerRow = (await c.query('SELECT docuseal_submitter_id FROM public.esign_envelope_signers WHERE envelope_id=$1', [mintedEnvelope])).rows[0]
  if (signerRow?.docuseal_submitter_id === 'sub-1') ok('finalize_mint persists the signer row')
  else fail('finalize_mint did not persist the expected signer row: ' + JSON.stringify(signerRow))
}

// ── split_sheet_finalize_mint: refusal half (claim mismatch) ────────────
{
  const sheet = await newSheet('approved')
  await newParty(sheet, COLLAB_A, 100, 'approved')
  const { rows } = await c.query(
    'SELECT * FROM public.split_sheet_finalize_mint($1,$2,$3,$4,$5,$6,$7)',
    [sheet, '66666666-0000-0000-0000-000000000099', 'req-ghost', null, JSON.stringify([]), false, expIso()]
  )
  if (rows[0].outcome === 'claim_mismatch') ok('finalize_mint refuses a claim token with no matching claim row')
  else fail('expected claim_mismatch, got: ' + JSON.stringify(rows[0]))
}

// ── split_sheet_finalize_void: happy path + refusal half (completed) ───
// Updated 2026-12-03 to close a Codex Medium finding, per the owner's
// ruling: mintedSheet's only party (pA) was created directly with
// approval_status='approved' and was never countered, so finalize_void's
// new three-branch reducer now returns it to 'approved' (the parties still
// approved; only the signature request is withdrawn), not 'pending_approval'
// as the previous revision asserted. all_approved_at is asserted too: this
// sheet never went through the approve_or_counter RPC (pA was inserted
// already-approved), so all_approved_at was still NULL going in -- this is
// the first write that recognises consensus, so it is SET here, not merely
// preserved.
{
  const voidRes = (await c.query('SELECT * FROM public.split_sheet_finalize_void($1,$2,$3,$4)', [mintedSheet, INITIATOR, mintedEnvelope, 'pending'])).rows[0]
  if (voidRes.outcome === 'ok' && voidRes.envelope_status === 'voided' && voidRes.sheet_status === 'approved') {
    ok('finalize_void happy path: envelope voided, sheet returns to approved (all parties still approved)')
  } else {
    fail('finalize_void happy path unexpected: ' + JSON.stringify(voidRes))
  }

  const mintedSheetRow = (await c.query('SELECT all_approved_at FROM public.split_sheets WHERE id=$1', [mintedSheet])).rows[0]
  if (mintedSheetRow.all_approved_at !== null) {
    ok('finalize_void happy path: all_approved_at is set (first recognised consensus, since this sheet never ran through approve_or_counter)')
  } else {
    fail('finalize_void happy path: expected all_approved_at to be set, got NULL')
  }

  const sheet2 = await newSheet('esign_pending')
  const env2 = (await c.query(`INSERT INTO public.esign_envelopes (split_sheet_id, status) VALUES ($1,'completed') RETURNING id`, [sheet2])).rows[0].id
  const refused = (await c.query('SELECT * FROM public.split_sheet_finalize_void($1,$2,$3,$4)', [sheet2, INITIATOR, env2, 'completed'])).rows[0]
  if (refused.outcome === 'frozen') ok('finalize_void refuses to void a completed envelope')
  else fail('expected frozen refusal on a completed envelope, got: ' + JSON.stringify(refused))

  const sheet3 = await newSheet('esign_pending')
  const env3 = (await c.query(`INSERT INTO public.esign_envelopes (split_sheet_id, status) VALUES ($1,'pending') RETURNING id`, [sheet3])).rows[0].id
  const stranger = '99999999-0000-0000-0000-000000000099'
  const forbidden = (await c.query('SELECT * FROM public.split_sheet_finalize_void($1,$2,$3,$4)', [sheet3, stranger, env3, 'pending'])).rows[0]
  if (forbidden.outcome === 'forbidden') ok('finalize_void refuses an actor who is neither initiator nor a named party (L-1)')
  else fail('expected forbidden for a stranger actor, got: ' + JSON.stringify(forbidden))
}

await c.end()

if (failures > 0) {
  console.log(`\n${failures} failure(s).`)
  process.exit(1)
}
console.log('\nAll happy-path probes passed.')
