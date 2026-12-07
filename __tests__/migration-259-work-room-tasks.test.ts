import { readFileSync } from 'fs'
import path from 'path'

// A text lock proves the FILE says something, never that the database does
// it. Runtime establishment is 42-08-PLAN.md's job, not this test's.
const migration = readFileSync(
  path.join(process.cwd(), 'supabase/migrations/259_work_room_tasks.sql'),
  'utf8'
)

describe('migration 259 — Writer’s Room ToDos (work_room_tasks)', () => {
  it('creates the table', () => {
    expect(migration).toContain('CREATE TABLE public.work_room_tasks')
  })

  it('constrains scope to exactly room and personal', () => {
    expect(migration).toMatch(/scope\s+TEXT NOT NULL CHECK \(scope IN \('room', 'personal'\)\)/)
  })

  it('pairs scope with owner_user_id so a personal task cannot have a null owner', () => {
    expect(migration).toContain('CONSTRAINT work_room_tasks_scope_owner_chk CHECK (')
    expect(migration).toMatch(/\(scope = 'personal' AND owner_user_id IS NOT NULL\)/)
    expect(migration).toMatch(/\(scope = 'room' AND owner_user_id IS NULL\)/)
  })

  it('carries required_tier constrained to the two WorkTier values', () => {
    expect(migration).toMatch(
      /required_tier\s+TEXT NOT NULL DEFAULT 'contribute'\s+CHECK \(required_tier IN \('contribute', 'administer'\)\)/
    )
  })

  it('indexes the stream keyset and the personal-only Yours section', () => {
    expect(migration).toContain(
      'CREATE INDEX idx_work_room_tasks_work_created\n  ON public.work_room_tasks (work_id, created_at DESC);'
    )
    expect(migration).toContain(
      "CREATE INDEX idx_work_room_tasks_owner_created\n  ON public.work_room_tasks (owner_user_id, created_at DESC)\n  WHERE scope = 'personal';"
    )
  })

  it('enables RLS with a two-disjunct SELECT policy naming the owner-equals-caller comparison', () => {
    expect(migration).toContain('ALTER TABLE public.work_room_tasks ENABLE ROW LEVEL SECURITY')
    expect(migration).toMatch(/CREATE POLICY work_room_tasks_select[\s\S]*?FOR SELECT TO authenticated/)
    expect(migration).toContain("scope = 'room'")
    expect(migration).toContain("scope = 'personal'")
    expect(migration).toContain('owner_user_id = auth.uid()')
  })

  it('revokes before it grants, and grants a column-scoped SELECT rather than a bare one', () => {
    const revokeIndex = migration.indexOf('REVOKE ALL ON TABLE public.work_room_tasks')
    const grantIndex = migration.indexOf('GRANT SELECT (')
    expect(revokeIndex).toBeGreaterThan(-1)
    expect(grantIndex).toBeGreaterThan(-1)
    expect(revokeIndex).toBeLessThan(grantIndex)
    expect(migration).toContain('REVOKE ALL ON TABLE public.work_room_tasks FROM PUBLIC, anon, authenticated')
    expect(migration).not.toMatch(/GRANT SELECT ON public\.work_room_tasks/)
  })

  it('never references the diary table, carries no write policy for authenticated, and never adds an update-announce trigger', () => {
    expect(migration).not.toContain('work_diary_events')
    expect(migration).not.toMatch(/FOR\s+(INSERT|UPDATE|DELETE)\s+TO\s+authenticated/i)
    // Named for the NUDGE-CADENCE RULE this absence protects, not for the
    // mechanism: a future AFTER UPDATE announcement trigger on this table
    // would re-nag the splits nudge's once-per-contributor cadence. The
    // regex (not a substring check) means whitespace variation inside the
    // trigger declaration cannot slip an actual trigger past this lock —
    // only its literal prose mention above survives, and that is prose,
    // not a CREATE TRIGGER statement.
    expect(migration).not.toMatch(/CREATE\s+TRIGGER[\s\S]*?AFTER\s+UPDATE/i)
    expect(migration).not.toMatch(/CREATE\s+TRIGGER/i)
  })
})
