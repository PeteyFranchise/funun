// Behavioural probes added for CODEX-RESPONSE-261130-rpc-code-review.md's
// NO-GO findings on the first revision of this migration (commit
// d3daa0e7). Each block below is cited back to the finding it closes.
//
//   C-1a  a mint whose sheet changed between prepare and finalize is
//         REFUSED (snapshot_stale); an unchanged one succeeds.
//   C-1c  an edit to artist_name, album_project_title or record_label --
//         the three descriptive split_sheets columns the signed PDF
//         prints -- is ALSO refused (snapshot_stale), one probe per
//         column; and a sheet leaving all three NULL still finalizes,
//         which proves the coalesce rather than a NULL digest that
//         would compare equal on both sides.
//   C-1b  a p_signers set missing a party, carrying a duplicate, or
//         naming a party from another sheet is each refused
//         (signer_mismatch); the correct set still succeeds.
//   M-2   finalize_void derives has-counter FRESH, under its own lock --
//         a counter that appears AFTER the caller's own (necessarily
//         unlocked, pre-call) read is still detected and reflected in the
//         sheet's reset status.
//   M-3   a second finalize_mint call with the SAME provider request id,
//         made AFTER the first one already committed successfully,
//         returns the original envelope as 'ok' -- not claim_mismatch.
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
    `INSERT INTO public.split_sheet_parties (split_sheet_id, collaborator_id, name, email, split_percentage, approval_status)
     VALUES ($1, $2, 'Party', 'p@example.com', $3, $4) RETURNING id`,
    [sheetId, collaboratorId, pct, approvalStatus]
  )
  return rows[0].id
}

async function prepare(sheetId, partyIds, claimToken) {
  const snapshot = JSON.stringify(partyIds.map(id => ({ partyId: id, identity: {} })))
  return (await c.query(
    'SELECT * FROM public.split_sheet_prepare_mint($1,$2,$3,$4,$5)',
    [sheetId, INITIATOR, claimToken, snapshot, 900]
  )).rows[0]
}

/** Mirrors the route's call to migration 216's record_esign_mint_provider()
 * between prepare_mint and finalize_mint -- finalize_mint's claim match
 * requires a provider_request_id to already be attached. */
async function recordProvider(sheetId, claimToken, requestId, templateId = 'tmpl') {
  await c.query('SELECT public.record_esign_mint_provider($1,$2,$3,$4,$5)', [
    'split_sheet', sheetId, claimToken, requestId, templateId,
  ])
}

/** Mirrors the route's call to split_sheet_begin_provider_mint immediately
 * before its DocuSeal call -- required 2026-12-03 so finalize_mint's
 * claim_state='provider_in_flight' requirement (closing the Low finding)
 * does not refuse every call site in this file that expects to reach the
 * digest/signer/objection checks past the claim_mismatch gate. */
async function beginProviderMint(sheetId, claimToken, fenceToken) {
  const row = (await c.query(
    'SELECT * FROM public.split_sheet_begin_provider_mint($1,$2,$3,$4)',
    [sheetId, INITIATOR, claimToken, fenceToken]
  )).rows[0]
  if (row.outcome !== 'ok') fail('beginProviderMint setup did not return ok: ' + JSON.stringify(row))
  return row
}

// ── C-1a: an edit landing between prepare and finalize is refused ──────
{
  const sheet = await newSheet()
  const pA = await newParty(sheet, COLLAB_A, 100)
  const claimToken = '11110000-0000-0000-0000-000000000001'

  const prepared = await prepare(sheet, [pA], claimToken)
  if (prepared.outcome !== 'ok') fail('C-1a setup: prepare_mint did not return ok: ' + JSON.stringify(prepared))
  await beginProviderMint(sheet, claimToken, prepared.fence_token)
  await recordProvider(sheet, claimToken, 'req-c1a-stale')

  // The sheet is edited AFTER prepare locked in its digest -- exactly the
  // window the review traced by hand (read at mint-envelope:128, render
  // at :356, claim at :365, nothing holding the sheet across any of it).
  await c.query(`UPDATE public.split_sheet_parties SET split_percentage = 50 WHERE id = $1`, [pA])
  await c.query(`INSERT INTO public.split_sheet_parties (split_sheet_id, collaborator_id, name, email, split_percentage, approval_status) VALUES ($1,$2,'Party2','p2@example.com',50,'approved')`, [sheet, COLLAB_B])

  const signers = JSON.stringify([{ party_id: pA, docuseal_submitter_id: 'sub-a', signer_slug: 'slug-a' }])
  const refused = (await c.query(
    'SELECT * FROM public.split_sheet_finalize_mint($1,$2,$3,$4,$5,$6,$7)',
    [sheet, claimToken, 'req-c1a-stale', 'tmpl', signers, false, expIso()]
  )).rows[0]
  if (refused.outcome === 'snapshot_stale') ok('C-1a: finalize_mint refuses when the sheet changed since prepare_mint (snapshot_stale)')
  else fail('C-1a: expected snapshot_stale, got: ' + JSON.stringify(refused))

  const envelopeCount = (await c.query('SELECT count(*)::int AS n FROM public.esign_envelopes WHERE split_sheet_id=$1', [sheet])).rows[0].n
  if (envelopeCount === 0) ok('C-1a: no envelope was written on a stale-snapshot refusal')
  else fail('C-1a: an envelope was written despite the stale-snapshot refusal')
}

// ── C-1a (paired success): an UNCHANGED sheet finalizes normally ───────
{
  const sheet = await newSheet()
  const pA = await newParty(sheet, COLLAB_A, 100)
  const claimToken = '11110000-0000-0000-0000-000000000002'
  const prepared = await prepare(sheet, [pA], claimToken)
  if (prepared.outcome !== 'ok') fail('C-1a success setup: prepare_mint did not return ok: ' + JSON.stringify(prepared))
  await beginProviderMint(sheet, claimToken, prepared.fence_token)
  await recordProvider(sheet, claimToken, 'req-c1a-ok')

  const signers = JSON.stringify([{ party_id: pA, docuseal_submitter_id: 'sub-a', signer_slug: 'slug-a' }])
  const succeeded = (await c.query(
    'SELECT * FROM public.split_sheet_finalize_mint($1,$2,$3,$4,$5,$6,$7)',
    [sheet, claimToken, 'req-c1a-ok', 'tmpl', signers, false, expIso()]
  )).rows[0]
  if (succeeded.outcome === 'ok' && succeeded.envelope_id) ok('C-1a: finalize_mint succeeds when nothing changed since prepare_mint')
  else fail('C-1a: an unchanged sheet was unexpectedly refused: ' + JSON.stringify(succeeded))
}

// ── C-1c: the THREE descriptive columns the PDF prints are covered too ──
//
// Added 2026-12-01. The digest covered song_name and the party rows but NOT
// artist_name, album_project_title or record_label -- all three of which
// renderSplitSheet prints into the signed PDF (mint-envelope builds them into
// agreementInput). Editing one in the prepare -> render -> finalize window
// therefore produced a BILLED, recorded envelope whose signed document named a
// different artist, album or label than the sheet held, and finalize_mint
// still returned 'ok'. No money moved -- splits and party identity were
// already covered -- but the signed document is the artifact C-1 exists to
// protect.
//
// One probe PER COLUMN on purpose: a partial fix covering only one of the
// three would pass a single combined probe.
for (const column of ['artist_name', 'album_project_title', 'record_label']) {
  const sheet = await newSheet()
  const pA = await newParty(sheet, COLLAB_A, 100)
  const claimToken = '11110000-0000-0000-0000-00000000000c'
  const reqId = 'req-c1c-' + column

  const prepared = await prepare(sheet, [pA], claimToken)
  if (prepared.outcome !== 'ok') fail(`C-1c ${column} setup: prepare_mint did not return ok: ` + JSON.stringify(prepared))
  await beginProviderMint(sheet, claimToken, prepared.fence_token)
  await recordProvider(sheet, claimToken, reqId)

  // Edit ONLY this column. The splits and every party row are untouched, so
  // the pre-fix digest cannot see this at all.
  await c.query(`UPDATE public.split_sheets SET ${column} = 'changed after prepare' WHERE id = $1`, [sheet])

  const signers = JSON.stringify([{ party_id: pA, docuseal_submitter_id: 'sub-a', signer_slug: 'slug-a' }])
  const refused = (await c.query(
    'SELECT * FROM public.split_sheet_finalize_mint($1,$2,$3,$4,$5,$6,$7)',
    [sheet, claimToken, reqId, 'tmpl', signers, false, expIso()]
  )).rows[0]
  if (refused.outcome === 'snapshot_stale') ok(`C-1c: finalize_mint refuses when ${column} changed since prepare_mint`)
  else fail(`C-1c: expected snapshot_stale after editing ${column}, got: ` + JSON.stringify(refused))

  const envelopeCount = (await c.query('SELECT count(*)::int AS n FROM public.esign_envelopes WHERE split_sheet_id=$1', [sheet])).rows[0].n
  if (envelopeCount === 0) ok(`C-1c: no envelope was written after a ${column} edit`)
  else fail(`C-1c: an envelope was BILLED and written despite the ${column} edit`)
}

// ── C-1c (paired success): a NULL descriptive column is not a false stale ──
//
// All three columns are nullable TEXT (063:50-52). A NULL anywhere in a ||
// chain makes the WHOLE digest NULL, and NULL = NULL compares equal on both
// sides, which would silently disarm the check rather than fail it. This
// asserts the coalesce actually works: a sheet that leaves all three NULL and
// is then NOT edited must still finalize.
{
  const sheet = await newSheet()
  const pA = await newParty(sheet, COLLAB_A, 100)
  const claimToken = '11110000-0000-0000-0000-00000000000d'
  const prepared = await prepare(sheet, [pA], claimToken)
  if (prepared.outcome !== 'ok') fail('C-1c null setup: prepare_mint did not return ok: ' + JSON.stringify(prepared))
  if (!prepared.agreement_digest) fail('C-1c: the digest is NULL with nullable columns unset -- the coalesce is missing, and a NULL digest compares equal on both sides so the whole check is disarmed')
  else ok('C-1c: the digest is non-NULL when all three descriptive columns are NULL (coalesce works)')
  await beginProviderMint(sheet, claimToken, prepared.fence_token)
  await recordProvider(sheet, claimToken, 'req-c1c-null')

  const signers = JSON.stringify([{ party_id: pA, docuseal_submitter_id: 'sub-a', signer_slug: 'slug-a' }])
  const succeeded = (await c.query(
    'SELECT * FROM public.split_sheet_finalize_mint($1,$2,$3,$4,$5,$6,$7)',
    [sheet, claimToken, 'req-c1c-null', 'tmpl', signers, false, expIso()]
  )).rows[0]
  if (succeeded.outcome === 'ok' && succeeded.envelope_id) ok('C-1c: an unedited sheet with three NULL descriptive columns still finalizes')
  else fail('C-1c: a NULL descriptive column produced a false refusal: ' + JSON.stringify(succeeded))
}

// ── C-1b: p_signers missing a required party is refused ────────────────
{
  const sheet = await newSheet()
  const pA = await newParty(sheet, COLLAB_A, 60)
  const pB = await newParty(sheet, COLLAB_B, 40)
  const claimToken = '11110000-0000-0000-0000-000000000003'
  const prepared = await prepare(sheet, [pA, pB], claimToken)
  if (prepared.outcome !== 'ok') fail('C-1b missing setup: prepare_mint did not return ok: ' + JSON.stringify(prepared))
  await beginProviderMint(sheet, claimToken, prepared.fence_token)
  await recordProvider(sheet, claimToken, 'req-c1b-missing')

  const signers = JSON.stringify([{ party_id: pA, docuseal_submitter_id: 'sub-a', signer_slug: 'slug-a' }]) // pB missing
  const refused = (await c.query(
    'SELECT * FROM public.split_sheet_finalize_mint($1,$2,$3,$4,$5,$6,$7)',
    [sheet, claimToken, 'req-c1b-missing', 'tmpl', signers, false, expIso()]
  )).rows[0]
  if (refused.outcome === 'signer_mismatch') ok('C-1b: finalize_mint refuses a p_signers set missing a required party')
  else fail('C-1b: expected signer_mismatch for a missing party, got: ' + JSON.stringify(refused))
}

// ── C-1b: p_signers with a duplicate party id is refused ────────────────
{
  const sheet = await newSheet()
  const pA = await newParty(sheet, COLLAB_A, 100)
  const claimToken = '11110000-0000-0000-0000-000000000004'
  const prepared = await prepare(sheet, [pA], claimToken)
  if (prepared.outcome !== 'ok') fail('C-1b duplicate setup: prepare_mint did not return ok: ' + JSON.stringify(prepared))
  await beginProviderMint(sheet, claimToken, prepared.fence_token)
  await recordProvider(sheet, claimToken, 'req-c1b-dup')

  const signers = JSON.stringify([
    { party_id: pA, docuseal_submitter_id: 'sub-a1', signer_slug: 'slug-a1' },
    { party_id: pA, docuseal_submitter_id: 'sub-a2', signer_slug: 'slug-a2' },
  ])
  const refused = (await c.query(
    'SELECT * FROM public.split_sheet_finalize_mint($1,$2,$3,$4,$5,$6,$7)',
    [sheet, claimToken, 'req-c1b-dup', 'tmpl', signers, false, expIso()]
  )).rows[0]
  if (refused.outcome === 'signer_mismatch') ok('C-1b: finalize_mint refuses a p_signers set with a duplicate party id')
  else fail('C-1b: expected signer_mismatch for a duplicate party, got: ' + JSON.stringify(refused))
}

// ── C-1b: p_signers naming a party from ANOTHER sheet is refused ───────
{
  const sheetA = await newSheet()
  const pA = await newParty(sheetA, COLLAB_A, 100)
  const claimToken = '11110000-0000-0000-0000-000000000005'
  const prepared = await prepare(sheetA, [pA], claimToken)
  if (prepared.outcome !== 'ok') fail('C-1b foreign setup: prepare_mint did not return ok: ' + JSON.stringify(prepared))
  await beginProviderMint(sheetA, claimToken, prepared.fence_token)
  await recordProvider(sheetA, claimToken, 'req-c1b-foreign')

  const sheetB = await newSheet()
  const pForeign = await newParty(sheetB, COLLAB_B, 100)

  const signers = JSON.stringify([{ party_id: pForeign, docuseal_submitter_id: 'sub-foreign', signer_slug: 'slug-foreign' }])
  const refused = (await c.query(
    'SELECT * FROM public.split_sheet_finalize_mint($1,$2,$3,$4,$5,$6,$7)',
    [sheetA, claimToken, 'req-c1b-foreign', 'tmpl', signers, false, expIso()]
  )).rows[0]
  if (refused.outcome === 'signer_mismatch') ok('C-1b: finalize_mint refuses a p_signers entry naming a party from a different sheet')
  else fail('C-1b: expected signer_mismatch for a foreign party id, got: ' + JSON.stringify(refused))
}

// ── C-1b (paired success): the exact correct signer set succeeds ──────
{
  const sheet = await newSheet()
  const pA = await newParty(sheet, COLLAB_A, 60)
  const pB = await newParty(sheet, COLLAB_B, 40)
  const claimToken = '11110000-0000-0000-0000-000000000006'
  const prepared = await prepare(sheet, [pA, pB], claimToken)
  if (prepared.outcome !== 'ok') fail('C-1b success setup: prepare_mint did not return ok: ' + JSON.stringify(prepared))
  await beginProviderMint(sheet, claimToken, prepared.fence_token)
  await recordProvider(sheet, claimToken, 'req-c1b-ok')

  const signers = JSON.stringify([
    { party_id: pA, docuseal_submitter_id: 'sub-a', signer_slug: 'slug-a' },
    { party_id: pB, docuseal_submitter_id: 'sub-b', signer_slug: 'slug-b' },
  ])
  const succeeded = (await c.query(
    'SELECT * FROM public.split_sheet_finalize_mint($1,$2,$3,$4,$5,$6,$7)',
    [sheet, claimToken, 'req-c1b-ok', 'tmpl', signers, false, expIso()]
  )).rows[0]
  if (succeeded.outcome === 'ok' && succeeded.envelope_id) ok('C-1b: the exact correct signer set succeeds')
  else fail('C-1b: the correct signer set was unexpectedly refused: ' + JSON.stringify(succeeded))
}

// ── M-2: finalize_void derives has-counter FRESH, not from a stale read ─
{
  const sheet = await newSheet('esign_pending')
  const pA = await newParty(sheet, COLLAB_A, 60, 'approved')
  await newParty(sheet, COLLAB_B, 40, 'approved')
  const env = (await c.query(`INSERT INTO public.esign_envelopes (split_sheet_id, status) VALUES ($1,'pending') RETURNING id`, [sheet])).rows[0].id

  // Simulates the caller's OWN read happening before this call -- in the
  // real route that read is unlocked and taken before the (also unlocked)
  // provider archive HTTP call. A collaborator counters IN BETWEEN -- i.e.
  // strictly after whatever the caller could have observed, but before
  // finalize_void takes its own lock.
  await c.query(`UPDATE public.split_sheet_parties SET approval_status='countered', counter_proposal=70 WHERE id=$1`, [pA])

  const result = (await c.query('SELECT * FROM public.split_sheet_finalize_void($1,$2,$3,$4)', [sheet, INITIATOR, env, 'pending'])).rows[0]
  if (result.outcome === 'ok' && result.sheet_status === 'countered') {
    ok('M-2: finalize_void resets to countered based on a FRESH read, reflecting a counter that landed after any pre-call read')
  } else {
    fail('M-2: expected outcome ok / sheet_status countered, got: ' + JSON.stringify(result))
  }
}

// ── M-3: a second finalize_mint with the same provider request id,
// issued AFTER the first already committed, is idempotent (returns the
// original envelope as 'ok'), not claim_mismatch ─────────────────────
{
  const sheet = await newSheet()
  const pA = await newParty(sheet, COLLAB_A, 100)
  const claimToken = '11110000-0000-0000-0000-000000000007'
  const prepared = await prepare(sheet, [pA], claimToken)
  if (prepared.outcome !== 'ok') fail('M-3 setup: prepare_mint did not return ok: ' + JSON.stringify(prepared))
  await beginProviderMint(sheet, claimToken, prepared.fence_token)
  await recordProvider(sheet, claimToken, 'req-m3-retry')

  const signers = JSON.stringify([{ party_id: pA, docuseal_submitter_id: 'sub-a', signer_slug: 'slug-a' }])
  const first = (await c.query(
    'SELECT * FROM public.split_sheet_finalize_mint($1,$2,$3,$4,$5,$6,$7)',
    [sheet, claimToken, 'req-m3-retry', 'tmpl', signers, false, expIso()]
  )).rows[0]
  if (first.outcome !== 'ok') fail('M-3 setup: first finalize_mint did not return ok: ' + JSON.stringify(first))

  // The claim row is now gone (completed and deleted). A naive retry with
  // the SAME claim_token/provider_request_id used to see no claim row and
  // report claim_mismatch -- indistinguishable from a forged request, and
  // wrong for a legitimate retry (a lost response, a reconciliation worker
  // re-running the same call).
  const retry = (await c.query(
    'SELECT * FROM public.split_sheet_finalize_mint($1,$2,$3,$4,$5,$6,$7)',
    [sheet, claimToken, 'req-m3-retry', 'tmpl', signers, false, expIso()]
  )).rows[0]
  if (retry.outcome === 'ok' && retry.envelope_id === first.envelope_id) {
    ok('M-3: a retry with the same provider request id after a successful commit returns the original envelope as ok, not claim_mismatch')
  } else {
    fail('M-3: expected ok with the SAME envelope id, got: ' + JSON.stringify(retry) + ' (first was ' + JSON.stringify(first) + ')')
  }

  const envelopeCount = (await c.query('SELECT count(*)::int AS n FROM public.esign_envelopes WHERE split_sheet_id=$1', [sheet])).rows[0].n
  if (envelopeCount === 1) ok('M-3: the retry did not create a second envelope row')
  else fail('M-3: expected exactly one envelope row after the retry, got ' + envelopeCount)
}

await c.end()

if (failures > 0) {
  console.log(`\n${failures} failure(s).`)
  process.exit(1)
}
console.log('\nAll C-1/M-2/M-3 probes passed.')
