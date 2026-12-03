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
// The scratch database name is a LITERAL and must stay one. It is
// interpolated into DROP DATABASE / CREATE DATABASE below, and PostgreSQL has
// no parameter form for an identifier, so an environment-sourced name is a
// genuine SQL-injection flow rather than a theoretical one (CodeQL
// js/sql-injection, and main's ruleset blocks a merge at high_or_higher).
// Do not make this configurable. PGHOST and PGPORT stay overridable because
// they only ever reach a connection config, never a query string.
const PGDATABASE = 'preC2aTest'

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
  // A cheap text check, registered first so it fails before a database is
  // built -- added 2026-12-01 per
  // CODEX-RESPONSE-261201-counter-during-mint.md, ruling (D).
  'check-digest-identity.mjs',
  'probe-happy-paths.mjs',
  'probe-lifecycle-gate.mjs',
  'probe-cas.mjs',
  'probe-rollback.mjs',
  'probe-c1-findings.mjs',
  // Declarative + behavioural EXECUTE-privilege check (H-1,
  // REVIEW-261201-fence-adversarial.md). Runs as both service_role and
  // authenticated/anon via SET ROLE, so this is the only step that
  // exercises the migration's GRANT/REVOKE as the grant, rather than
  // every other probe above calling these RPCs as the postgres
  // superuser. Placed after probe-c1-findings.mjs and before the
  // concurrency suite so a privilege regression fails fast, before the
  // slower session-pair tests below run.
  'probe-privileges.mjs',
  // The eight required concurrency tests at the mint/counter billing
  // boundary. Added 2026-12-01, same ruling as above.
  'probe-mint-counter-fence.mjs',
  // The nine required mixed-protocol/cutover tests. Added 2026-12-03 per
  // CODEX-RESPONSE-261203-fence-and-route-wiring.md's Critical finding and
  // the owner's ruling.
  'probe-legacy-cutover-fence.mjs',
  // The eight required all_approved_at invariant tests, closing a Codex
  // Medium finding (the column was never cleared by any reset path).
  // Added 2026-12-03.
  'probe-all-approved-at-invariant.mjs',
  // The cross-file invariant sweep, registered absolutely last so it also
  // covers rows every OTHER probe file above left behind, not just this
  // one's own.
  'probe-invariant-sweep.mjs',
]
for (const s of steps) {
  console.log('── ' + s + ' ──')
  execSync('node ' + new URL(s, import.meta.url).pathname, {
    stdio: 'inherit',
    env: { ...process.env, PGHOST, PGPORT: String(PGPORT), PGDATABASE },
  })
}
console.log('\nAll steps passed.')
