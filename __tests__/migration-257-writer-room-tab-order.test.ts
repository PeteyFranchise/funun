// A text lock proves the migration FILE says something; it never proves the
// DATABASE does it. These assertions check the SQL text on disk only. The
// behavioural claims -- that no authenticated/anon grant exists and that the
// service-role path can still read and write the column -- are established
// by the owner-run probes inside the migration itself and get exercised for
// real only when the file is applied, which is 42-08-PLAN.md's job, not
// this test's.

import { readFileSync } from 'fs'
import path from 'path'

const migration = readFileSync(
  path.join(
    process.cwd(),
    'supabase/migrations/257_user_profiles_writer_room_tab_order.sql'
  ),
  'utf8'
)

describe('migration 257 — user_profiles.writer_room_tab_order', () => {
  it('adds exactly one nullable JSONB column to user_profiles', () => {
    const addColumnStatements = migration.match(/ADD COLUMN[^;]*;/g) ?? []
    expect(addColumnStatements).toHaveLength(1)
    expect(migration).toContain('ALTER TABLE public.user_profiles')
    expect(migration).toContain(
      'ADD COLUMN IF NOT EXISTS writer_room_tab_order JSONB'
    )
    // Nullable: no NOT NULL on this column's ADD COLUMN statement.
    expect(addColumnStatements[0]).not.toMatch(/NOT NULL/)
  })

  it('carries no GRANT naming the new column — private by omission, not by REVOKE', () => {
    const grantLines = migration
      .split('\n')
      .filter(line => /\bGRANT\b/i.test(line))
    const grantsNamingColumn = grantLines.filter(line =>
      line.includes('writer_room_tab_order')
    )
    expect(grantsNamingColumn).toHaveLength(0)
  })

  it('cites migrations 040 and 076 together for the private-by-omission posture', () => {
    expect(migration).toMatch(/\b040\b/)
    expect(migration).toMatch(/\b076\b/)
  })

  it('states the not-backfilled decision against the 157 precedent', () => {
    expect(migration).toMatch(/not backfilled/i)
    expect(migration).toMatch(/157/)
    // The owner-run probe footer legitimately contains an illustrative
    // UPDATE statement (the must-succeed service-role control) -- only the
    // migration's own executable body, above that footer, must contain no
    // backfill UPDATE against the table.
    const body = migration.split('OWNER-RUN BEHAVIORAL VERIFICATION')[0]
    expect(body).not.toMatch(/UPDATE\s+public\.user_profiles/i)
  })

  it('explains why work_room_layouts is the wrong home for this preference', () => {
    expect(migration).toMatch(/work_room_layouts/)
    expect(migration).toMatch(/\(work_id, user_id\)/)
  })

  it('carries no diary trigger and never names work_diary_events', () => {
    expect(migration).not.toMatch(/CREATE\s+TRIGGER/i)
    expect(migration).not.toContain('work_diary_events')
  })

  it('ends its executable SQL with the PostgREST reload notify', () => {
    const executableLines = migration
      .split('\n')
      .filter(line => line.trim().length > 0 && !line.trim().startsWith('--'))
    const lastExecutable = executableLines[executableLines.length - 1]
    expect(lastExecutable.trim()).toBe("NOTIFY pgrst, 'reload schema';")
  })

  it('carries a probe footer with both a must-fail and a must-succeed control', () => {
    expect(migration).toMatch(/OWNER-RUN BEHAVIORAL VERIFICATION/i)
    expect(migration).toMatch(/MUST FAIL/)
    expect(migration).toMatch(/MUST SUCCEED/)
  })
})
