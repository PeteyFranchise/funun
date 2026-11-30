# Scratch verification for migration 254 (D-21: split sheets name their songs)

`__tests__/migration-254-split-sheet-attachments-name-their-songs.test.ts` greps the migration's
SQL source — it proves the `CHECK` text exists, not that PostgreSQL actually refuses anything at
runtime. This harness applies the real migrations (067, then 254) to a real PostgreSQL 17
instance and proves the constraint's actual behaviour, both directions:

1. An INSERT with `track_id IS NULL` is REFUSED (SQLSTATE `23514`, naming
   `split_sheet_attachments_names_its_song`).
2. An INSERT with a real `track_id` SUCCEEDS.

Both are required — a refusal-only probe would pass over a constraint that refuses every insert,
named or not, which would be a correctness regression worse than the null rows this migration
exists to stop producing.

## What this is NOT

**Not the production schema.** `baseline.sql` creates only `vault_projects`, `tracks`,
`split_sheets`, and `split_sheet_parties` — the objects migration 067 (which creates
`split_sheet_attachments`) and migration 254 (which alters it) actually touch or reference in
their RLS policies. It proves these two migrations apply in sequence and that 254's `CHECK`
behaves as documented; it proves nothing about the rest of the schema.

This harness is a sibling of `scripts/crate-scratch-verify/`, reusing the same proven pattern
(embedded PostgreSQL 17, a minimal baseline, apply-then-probe, nonzero exit on failure) rather
than inventing a second one, scoped to the tables migrations 067/254 need instead of the crate
evidence tables 248/251/252/253 need.

## Running it

Reuses the same embedded PostgreSQL 17 instance `scripts/crate-scratch-verify/README.md`
documents starting (same binaries, same running `pg_ctl` process at `/private/tmp/pgdata`,
port 54329). This harness runs against its own database so it never touches the crate-evidence
harness's state:

```bash
cd /private/tmp/pgtest   # wherever that instance's node_modules (pg) live
node -e "const {Client}=require('pg');(async()=>{const c=new Client({host:'/private/tmp/pgtest',port:54329,user:'postgres',database:'postgres'});await c.connect();await c.query('DROP DATABASE IF EXISTS d21test');await c.query('CREATE DATABASE d21test');await c.end()})()"

cp /path/to/repo/scripts/d21-migration-254-verify/*.mjs .
cp /path/to/repo/scripts/d21-migration-254-verify/baseline.sql .
export MIGRATIONS_DIR=/path/to/repo/supabase/migrations/
export PGDATABASE=d21test

node -e "
const { Client } = require('pg');
const fs = require('fs');
(async () => {
  const c = new Client({ host: '/private/tmp/pgtest', port: 54329, user: 'postgres', database: 'd21test' });
  await c.connect();
  await c.query(fs.readFileSync('baseline.sql', 'utf8'));
  await c.end();
})();
"

node run-all.mjs
```

## Results, 2026-11-29, PostgreSQL 17.12

Both migrations (067, then 254) applied in sequence against the minimal baseline. Both halves of
the probe passed:

- `INSERT ... track_id = NULL` refused with SQLSTATE `23514`, naming
  `split_sheet_attachments_names_its_song` specifically (not an unrelated constraint).
- `INSERT ... track_id = <a real track>` succeeded and returned the written row.

Mutation-tested (see the D-21 fix report): commenting out the `ADD CONSTRAINT
split_sheet_attachments_names_its_song CHECK (...)` statement in a scratch copy of 254 made the
first probe fail by name (`a NULL track_id was ACCEPTED`), confirming the probe can actually fail
rather than passing unconditionally.
