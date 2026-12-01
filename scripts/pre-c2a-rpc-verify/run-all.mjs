// Orchestrator: recreate the scratch database, apply the baseline + the
// real migration files (066, 079, 216, 237, then 255 under test), then run
// every probe in order, stopping at the first failure. Mirrors
// scripts/d21-migration-254-verify/run-all.mjs and
// scripts/crate-scratch-verify/run-all.mjs.
import { execSync } from 'node:child_process'
import { Client } from 'pg'
import { readFileSync } from 'node:fs'

const PGHOST = process.env.PGHOST ?? '/private/tmp/pgtest'
const PGPORT = Number(process.env.PGPORT ?? 54329)
const PGDATABASE = process.env.PGDATABASE ?? 'preC2aTest'

const admin = new Client({ host: PGHOST, port: PGPORT, user: 'postgres', database: 'postgres' })
await admin.connect()
await admin.query(`DROP DATABASE IF EXISTS "${PGDATABASE}"`)
await admin.query(`CREATE DATABASE "${PGDATABASE}"`)
await admin.end()

const db = new Client({ host: PGHOST, port: PGPORT, user: 'postgres', database: PGDATABASE })
await db.connect()
await db.query(readFileSync(new URL('./baseline.sql', import.meta.url), 'utf8'))
await db.end()

const steps = [
  'apply.mjs',
  'probe-happy-paths.mjs',
  'probe-lifecycle-gate.mjs',
  'probe-cas.mjs',
  'probe-rollback.mjs',
  'probe-c1-findings.mjs',
]
for (const s of steps) {
  console.log('── ' + s + ' ──')
  execSync('node ' + new URL(s, import.meta.url).pathname, {
    stdio: 'inherit',
    env: { ...process.env, PGHOST, PGPORT: String(PGPORT), PGDATABASE },
  })
}
console.log('\nAll steps passed.')
