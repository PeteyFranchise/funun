// Final cross-file invariant sweep for the all_approved_at Codex Medium
// finding. Registered LAST in run-all.mjs, after every other probe file
// has run and left its rows behind: no public.split_sheets row anywhere in
// the scratch database may have all_approved_at set while any of its
// parties is not approved (and a zero-party sheet may not have it set
// either -- see the backfill's own comment in the migration file for why).
// This is worth more than any single probe's assertion, because it catches
// a write site nobody thought to name a dedicated test for.
import { Client } from 'pg'

const c = new Client({
  host: process.env.PGHOST ?? '/private/tmp/pgtest',
  port: Number(process.env.PGPORT ?? 54329),
  user: 'postgres',
  database: process.env.PGDATABASE ?? 'preC2aTest',
})
await c.connect()

const { rows } = await c.query(`
  SELECT s.id, s.status, s.all_approved_at
    FROM public.split_sheets s
   WHERE s.all_approved_at IS NOT NULL
     AND (
       NOT EXISTS (SELECT 1 FROM public.split_sheet_parties p WHERE p.split_sheet_id = s.id)
       OR EXISTS (
         SELECT 1 FROM public.split_sheet_parties p
          WHERE p.split_sheet_id = s.id AND p.approval_status <> 'approved'
       )
     )
`)

await c.end()

if (rows.length === 0) {
  console.log('OK    invariant sweep: no split_sheets row anywhere asserts consensus it does not have (' + 0 + ' violation(s))')
  console.log('\nAll invariant-sweep checks passed.')
} else {
  console.log('FAIL  invariant sweep: ' + rows.length + ' split_sheets row(s) violate the all_approved_at invariant:')
  for (const r of rows) console.log('        ' + JSON.stringify(r))
  console.log('\n' + rows.length + ' failure(s).')
  process.exit(1)
}
