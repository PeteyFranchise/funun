// Behavioural probe for migration 254's `split_sheet_attachments_names_its_song`
// CHECK constraint. __tests__/migration-254-split-sheet-attachments-name-their-
// songs.test.ts greps the SQL source — it proves the CHECK text exists, never
// that the database actually refuses anything. This proves the runtime
// behaviour, against a real PostgreSQL 17 instance with the real migrations
// 067 and 254 applied.
//
// Both halves are required (the task that commissioned this probe says so
// explicitly): a refusal-only probe would pass over a constraint that refuses
// EVERYTHING, including a legitimate attachment.
import { Client } from 'pg'

const c = new Client({
  host: process.env.PGHOST ?? '/private/tmp/pgtest',
  port: Number(process.env.PGPORT ?? 54329),
  user: 'postgres',
  database: process.env.PGDATABASE ?? 'd21test',
})
await c.connect()

const SHEET = '44444444-4444-4444-4444-444444444444'
const PROJECT = '22222222-2222-2222-2222-222222222222'
const TRACK = '33333333-3333-3333-3333-333333333333'
const USER = '11111111-1111-1111-1111-111111111111'

// Migration 067's own backfill (its final INSERT) already wrote one
// project-only (track_id IS NULL) attachment row for the seeded split sheet
// the moment it applied — the seed data has vault_project_id set, which is
// exactly what that backfill selects. Clear it before probing so this
// probe's own NULL insert hits ONLY the thing it is testing, not a leftover
// unique-index collision from an unrelated migration-time artifact.
await c.query('DELETE FROM public.split_sheet_attachments WHERE split_sheet_id = $1', [SHEET])

let failures = 0

function fail(msg) {
  console.log('FAIL  ' + msg)
  failures++
}
function ok(msg) {
  console.log('OK    ' + msg)
}

// ── Half 1: a NULL track_id is REFUSED ──────────────────────────────────
try {
  await c.query(
    'INSERT INTO public.split_sheet_attachments (split_sheet_id, vault_project_id, track_id, attached_by) VALUES ($1, $2, NULL, $3)',
    [SHEET, PROJECT, USER]
  )
  fail('a NULL track_id was ACCEPTED — the CHECK constraint did not fire')
} catch (e) {
  if (e.code === '23514' && /split_sheet_attachments_names_its_song/.test(e.message ?? e.constraint ?? '')) {
    ok('a NULL track_id is refused by split_sheet_attachments_names_its_song (23514)')
  } else {
    fail('a NULL track_id was refused, but NOT by the expected constraint: ' + e.code + ' ' + e.message)
  }
}

// ── Half 2: a real track_id SUCCEEDS ─────────────────────────────────────
try {
  const res = await c.query(
    'INSERT INTO public.split_sheet_attachments (split_sheet_id, vault_project_id, track_id, attached_by) VALUES ($1, $2, $3, $4) RETURNING id',
    [SHEET, PROJECT, TRACK, USER]
  )
  if (res.rows.length === 1) {
    ok('a real track_id is accepted — one row written')
  } else {
    fail('insert with a real track_id returned no row')
  }
} catch (e) {
  fail('a real track_id was REFUSED — the constraint refuses everything: ' + e.code + ' ' + e.message)
}

await c.end()

if (failures > 0) {
  console.log(`\n${failures} failure(s).`)
  process.exit(1)
}
console.log('\nAll probes passed.')
