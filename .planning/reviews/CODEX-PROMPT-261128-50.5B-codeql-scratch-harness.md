# CODEX PROMPT — 2026-11-28 — two high CodeQL alerts blocking the 50.5B merge

Asked because the owner wants a second opinion before either changing code or dismissing a
security alert. Archived per the standing rule: prompt verbatim, response alongside it.

---

You are reviewing a merge-blocking decision on a PUBLIC repository (`PeteyFranchise/funun`,
Next.js 15 / TypeScript 5.5 / Supabase Postgres). Answer in ONE fenced block.

## The situation

PR #216 ships four Supabase migrations (248, 251, 252, 253) plus dark TypeScript that will
eventually call them. Both feature flags are `false`. The migrations were already applied to
production by hand on 2026-11-28 after six adversarial review rounds; the merge makes the
repository agree with the database.

CI's `validate` job PASSED (2m50s). The merge is nonetheless BLOCKED.

## Why it is blocked

The `main` branch ruleset (id 22994871) carries four rules. Two matter here:

```json
{"type": "required_status_checks",
 "parameters": {"strict_required_status_checks_policy": true,
                "required_status_checks": [{"context": "validate", "integration_id": 15368}]}}
{"type": "code_scanning",
 "parameters": {"code_scanning_tools": [{"tool": "CodeQL",
                "security_alerts_threshold": "high_or_higher",
                "alerts_threshold": "errors"}]}}
```

`validate` is the only required STATUS CHECK and it is green. The block comes from the separate
`code_scanning` rule at `high_or_higher`.

## The two alerts

Both are new in this PR, both high, both in the same file:

- alert 52 — `js/sql-injection`, "Database query built from user-controlled sources",
  `scripts/crate-scratch-verify/apply.mjs:13`
- alert 53 — `js/path-injection`, "Uncontrolled data used in path expression",
  `scripts/crate-scratch-verify/apply.mjs:12`

## The whole file, verbatim

```js
import { Client } from 'pg'
import { readFileSync } from 'node:fs'
const M = process.env.MIGRATIONS_DIR ?? new URL('../../supabase/migrations/', import.meta.url).pathname
const files = ['248_crate_song_expand.sql','251_crate_quality_review_writer.sql',
               '252_crate_capture_writer.sql','253_crate_backfill_writer.sql']
const c = new Client({ host: process.env.PGHOST ?? '/private/tmp/pgtest', port: Number(process.env.PGPORT ?? 54329), user:'postgres', database:'postgres' })
await c.connect()
// Apply AS THE NON-SUPERUSER RUNNER, not as postgres. Applying as a superuser
// is how this harness certified SQL that production rejected twice.
await c.query('SET ROLE migration_runner')
for (const f of files) {
  const sql = readFileSync(M + f, 'utf8')
  try { await c.query(sql); console.log('APPLIED  ' + f) }
  catch (e) {
    console.log('FAILED   ' + f)
    console.log('   ' + e.message)
    if (e.position) {
      const upto = sql.slice(0, Number(e.position))
      console.log('   at line ' + upto.split('\n').length + ': ' + sql.split('\n')[upto.split('\n').length-1].trim().slice(0,110))
    }
    if (e.hint) console.log('   hint: ' + e.hint)
    await c.end(); process.exit(1)
  }
}
await c.end()
```

## What this program is

A scratch verification harness. These four migrations had never executed anywhere until
2026-11-28; four review rounds had been static only because no machine here had psql, Postgres,
Docker or Podman. The harness runs an `embedded-postgres` 17.12 instance in `/private/tmp/pgtest`,
applies the four migrations AS A NON-SUPERUSER `migration_runner` role, and then runs eight
behavioural probes. It exists because the previous harness applied as a superuser and therefore
certified SQL that production rejected twice (`uuid_generate_v4()` unresolvable because uuid-ossp
lives in `extensions`; `ALTER ROLE ... NOSUPERUSER` being superuser-only).

`pg` is deliberately NOT a dependency of this repository — the README says so explicitly — so the
documented workflow is: copy the `.mjs` probes and `baseline.sql` to `/private/tmp/pgtest`,
`export MIGRATIONS_DIR=/path/to/repo/supabase/migrations/`, then `node run-all.mjs`. That is why
the env var exists. The script is never imported by the application, never deployed, and
`package.json` gains two npm scripts and zero packages in this PR.

## The three options on the table

1. **Harden the script.** Resolve `MIGRATIONS_DIR` to a real absolute path, use `path.join`,
   assert the resolved file is still inside the resolved directory, assert the basename is one of
   the four allowlisted names. Keeps the `high_or_higher` rule enforcing everywhere.
2. **Dismiss both alerts** via the API with reason `used_in_tests`.
3. **Delete the env var** and always resolve relative to the script's own location, rewriting the
   README workflow to match.

## What I want from you

1. Are these TRUE POSITIVES in any sense that matters for this program? Be concrete about the
   threat model: who is the attacker, what do they already control, and what do they gain. If
   controlling `MIGRATIONS_DIR` already implies capabilities that make the alert moot, say so.
2. Does option 1 ACTUALLY clear `js/path-injection` and `js/sql-injection`, or is it cargo-culting
   a sanitiser CodeQL will not recognise as a barrier? Be specific about what CodeQL treats as a
   barrier for each query. If a normalise-plus-prefix-check does not clear `js/sql-injection`
   (where the sink is the FILE CONTENTS, not the path), say so plainly — that is the part I am
   least sure of, and I would rather be told the fix does not work than ship a cosmetic one.
3. Is there a fourth option better than all three? Consider `paths-ignore` under CodeQL default
   setup, moving the harness out of the repository, and anything else.
4. Give your recommendation and the exact code or commands.

Do not assume the repository is private. It is public, and these alerts are publicly visible.
