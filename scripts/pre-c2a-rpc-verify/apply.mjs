import { Client } from 'pg'
import { readFileSync } from 'node:fs'

// Resolved from this module's own location and never from the environment:
// the result is concatenated into a readFileSync path and the file's contents
// are then executed as SQL, so an env-sourced directory is both
// js/path-injection and a route to running arbitrary SQL. Do not make this
// configurable.
const M = new URL('../../supabase/migrations/', import.meta.url).pathname
const files = [
  '066_split_sheet_identity_foundation.sql',
  '079_project_membership_auto.sql',
  '216_atomic_esign_mint_claims.sql',
  '237_split_sheets_executed_immutability.sql',
  '255_pre_c2a_split_sheet_transactional_rpcs.sql',
]
const c = new Client({
  host: process.env.PGHOST ?? '/private/tmp/pgtest',
  port: Number(process.env.PGPORT ?? 54329),
  user: 'postgres',
  database: process.env.PGDATABASE ?? 'preC2aTest',
})
await c.connect()

for (const f of files) {
  const sql = readFileSync(M + f, 'utf8')
  try {
    await c.query(sql)
    console.log('APPLIED  ' + f)
  } catch (e) {
    console.log('FAILED   ' + f)
    console.log('   ' + e.message)
    if (e.position) {
      const upto = sql.slice(0, Number(e.position))
      console.log('   at line ' + upto.split('\n').length + ': ' + sql.split('\n')[upto.split('\n').length - 1].trim().slice(0, 140))
    }
    await c.end()
    process.exit(1)
  }
}
await c.end()
