// Behavioural probe: the lifecycle gate split_sheet_send_for_approval adds
// (the plan's survey finding -- today's route has NO status check at all)
// and the freeze boundary split_sheet_approve_or_counter re-reads under
// its lock. Both halves: a frozen sheet is refused, a draft (or otherwise
// unfrozen) sheet is permitted.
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

async function newSheet(status) {
  const { rows } = await c.query(
    `INSERT INTO public.split_sheets (initiator_user_id, song_name, status) VALUES ($1, 'Song', $2) RETURNING id`,
    [INITIATOR, status]
  )
  return rows[0].id
}

// ── send_for_approval: REFUSES esign_pending and executed ───────────────
for (const frozenStatus of ['esign_pending', 'executed']) {
  const sheet = await newSheet(frozenStatus)
  await c.query(`INSERT INTO public.split_sheet_parties (split_sheet_id, name, email, split_percentage) VALUES ($1,'P','p@example.com',100)`, [sheet])
  const { rows } = await c.query('SELECT * FROM public.split_sheet_send_for_approval($1,$2,$3,$4)', [sheet, INITIATOR, expIso(), frozenStatus])
  if (rows[0].outcome === 'frozen') ok(`send_for_approval refuses a ${frozenStatus} sheet`)
  else fail(`send_for_approval did not refuse a ${frozenStatus} sheet: ${JSON.stringify(rows[0])}`)

  const row = (await c.query('SELECT status FROM public.split_sheets WHERE id=$1', [sheet])).rows[0]
  if (row.status === frozenStatus) ok(`send_for_approval left the ${frozenStatus} sheet untouched`)
  else fail(`send_for_approval mutated a refused sheet: now ${row.status}`)
}

// ── send_for_approval: PERMITS draft, pending_approval, approved, countered ─
for (const livingStatus of ['draft', 'pending_approval', 'approved', 'countered']) {
  const sheet = await newSheet(livingStatus)
  await c.query(`INSERT INTO public.split_sheet_parties (split_sheet_id, name, email, split_percentage) VALUES ($1,'P','p@example.com',100)`, [sheet])
  const { rows } = await c.query('SELECT * FROM public.split_sheet_send_for_approval($1,$2,$3,$4)', [sheet, INITIATOR, expIso(), livingStatus])
  if (rows[0].outcome === 'ok') ok(`send_for_approval permits a ${livingStatus} sheet`)
  else fail(`send_for_approval refused a ${livingStatus} sheet: ${JSON.stringify(rows[0])}`)
}

// ── approve_or_counter: REFUSES (frozen) on esign_pending/executed ─────
for (const frozenStatus of ['esign_pending', 'executed']) {
  const sheet = await newSheet(frozenStatus)
  const { rows: partyRows } = await c.query(
    `INSERT INTO public.split_sheet_parties (split_sheet_id, name, email, split_percentage, approval_token, token_expires_at)
     VALUES ($1,'P','p@example.com',100, encode(extensions.gen_random_bytes(32),'hex'), $2) RETURNING approval_token`,
    [sheet, expIso()]
  )
  const token = partyRows[0].approval_token
  const { rows } = await c.query('SELECT * FROM public.split_sheet_approve_or_counter($1,$2,NULL)', [token, 'approve'])
  if (rows[0].outcome === 'frozen') ok(`approve_or_counter refuses a ${frozenStatus} sheet`)
  else fail(`approve_or_counter did not refuse a ${frozenStatus} sheet: ${JSON.stringify(rows[0])}`)
}

// ── approve_or_counter: PERMITS draft (consensus can still form) ───────
{
  const sheet = await newSheet('draft')
  const { rows: partyRows } = await c.query(
    `INSERT INTO public.split_sheet_parties (split_sheet_id, name, email, split_percentage, approval_token, token_expires_at)
     VALUES ($1,'P','p@example.com',100, encode(extensions.gen_random_bytes(32),'hex'), $2) RETURNING approval_token`,
    [sheet, expIso()]
  )
  const token = partyRows[0].approval_token
  const { rows } = await c.query('SELECT * FROM public.split_sheet_approve_or_counter($1,$2,NULL)', [token, 'approve'])
  if (rows[0].outcome === 'ok') ok('approve_or_counter permits a draft sheet')
  else fail('approve_or_counter refused a draft sheet: ' + JSON.stringify(rows[0]))
}

await c.end()

if (failures > 0) {
  console.log(`\n${failures} failure(s).`)
  process.exit(1)
}
console.log('\nAll lifecycle-gate probes passed.')
