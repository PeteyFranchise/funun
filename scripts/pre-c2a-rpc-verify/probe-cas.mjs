// Behavioural probe: "a stale CAS loses rather than overwriting" -- for
// every RPC that accepts a caller-side expected-value token
// (split_sheet_send_for_approval's p_expected_status,
// split_sheet_finalize_void's p_expected_envelope_status). Both halves:
// a wrong expected value is refused AND leaves the row untouched; the
// correct expected value succeeds.
//
// split_sheet_approve_or_counter's CAS (on the sheet's status, observed
// under its own lock) is NOT externally suppliable by design -- the lock
// it takes makes an externally-triggerable stale read unreachable within
// one call, which is the point of taking the lock before deciding
// anything. That CAS is proved correct by construction (see the rollback
// probe and the lifecycle-gate probe, which both depend on the lock/
// re-read discipline this CAS sits inside), not by a race test here.
import { Client } from 'pg'

const c = new Client({
  host: process.env.PGHOST ?? '/private/tmp/pgtest',
  port: Number(process.env.PGPORT ?? 54329),
  user: 'postgres',
  database: process.env.PGDATABASE ?? 'preC2aTest',
})
await c.connect()

const INITIATOR = '11111111-1111-1111-1111-111111111111'
const expIso = () => new Date(Date.now() + 30 * 86400000).toISOString()

let failures = 0
function ok(msg) { console.log('OK    ' + msg) }
function fail(msg) { console.log('FAIL  ' + msg); failures++ }

// ── split_sheet_send_for_approval: stale p_expected_status loses ───────
{
  const { rows: sheetRows } = await c.query(
    `INSERT INTO public.split_sheets (initiator_user_id, song_name, status) VALUES ($1,'Song','draft') RETURNING id`,
    [INITIATOR]
  )
  const sheet = sheetRows[0].id
  await c.query(`INSERT INTO public.split_sheet_parties (split_sheet_id, name, email, split_percentage) VALUES ($1,'P','p@example.com',100)`, [sheet])

  const stale = (await c.query(
    'SELECT * FROM public.split_sheet_send_for_approval($1,$2,$3,$4)',
    [sheet, INITIATOR, expIso(), 'approved'] // sheet is actually 'draft', not 'approved'
  )).rows[0]
  if (stale.outcome === 'stale') ok('send_for_approval: a stale p_expected_status is refused')
  else fail('send_for_approval did not refuse a stale expected status: ' + JSON.stringify(stale))

  const unchanged = (await c.query('SELECT status FROM public.split_sheets WHERE id=$1', [sheet])).rows[0]
  if (unchanged.status === 'draft') ok('send_for_approval: the sheet is untouched after a stale CAS loss')
  else fail('send_for_approval mutated the sheet despite a stale CAS: now ' + unchanged.status)

  const correct = (await c.query(
    'SELECT * FROM public.split_sheet_send_for_approval($1,$2,$3,$4)',
    [sheet, INITIATOR, expIso(), 'draft']
  )).rows[0]
  if (correct.outcome === 'ok') ok('send_for_approval: the correct expected status succeeds')
  else fail('send_for_approval refused the correct expected status: ' + JSON.stringify(correct))
}

// ── split_sheet_finalize_void: stale p_expected_envelope_status loses ──
{
  const { rows: sheetRows } = await c.query(
    `INSERT INTO public.split_sheets (initiator_user_id, song_name, status) VALUES ($1,'Song','esign_pending') RETURNING id`,
    [INITIATOR]
  )
  const sheet = sheetRows[0].id
  const { rows: envRows } = await c.query(
    `INSERT INTO public.esign_envelopes (split_sheet_id, status) VALUES ($1,'pending') RETURNING id`,
    [sheet]
  )
  const envelope = envRows[0].id

  const stale = (await c.query(
    'SELECT * FROM public.split_sheet_finalize_void($1,$2,$3,$4)',
    [sheet, INITIATOR, envelope, 'completing'] // envelope is actually 'pending'
  )).rows[0]
  if (stale.outcome === 'stale') ok('finalize_void: a stale p_expected_envelope_status is refused')
  else fail('finalize_void did not refuse a stale expected envelope status: ' + JSON.stringify(stale))

  const unchanged = (await c.query('SELECT status FROM public.esign_envelopes WHERE id=$1', [envelope])).rows[0]
  if (unchanged.status === 'pending') ok('finalize_void: the envelope is untouched after a stale CAS loss')
  else fail('finalize_void mutated the envelope despite a stale CAS: now ' + unchanged.status)

  const sheetUnchanged = (await c.query('SELECT status FROM public.split_sheets WHERE id=$1', [sheet])).rows[0]
  if (sheetUnchanged.status === 'esign_pending') ok('finalize_void: the sheet is untouched after a stale CAS loss on its envelope')
  else fail('finalize_void mutated the sheet despite the envelope CAS losing: now ' + sheetUnchanged.status)

  const correct = (await c.query(
    'SELECT * FROM public.split_sheet_finalize_void($1,$2,$3,$4)',
    [sheet, INITIATOR, envelope, 'pending']
  )).rows[0]
  if (correct.outcome === 'ok') ok('finalize_void: the correct expected envelope status succeeds')
  else fail('finalize_void refused the correct expected envelope status: ' + JSON.stringify(correct))
}

await c.end()

if (failures > 0) {
  console.log(`\n${failures} failure(s).`)
  process.exit(1)
}
console.log('\nAll CAS probes passed.')
