// A text lock proves the migration FILE says something; it never proves the
// DATABASE does it. These assertions check the SQL text on disk only. The
// behavioural claims -- that is_keeper is actually writable by a member and
// that the eight provenance columns are actually guarded -- are established
// by the owner-run probes inside the migration itself and get exercised for
// real only when the file is applied, which is 42-08-PLAN.md's job, not
// this test's.

import { readFileSync } from 'fs'
import path from 'path'

const migration = readFileSync(
  path.join(process.cwd(), 'supabase/migrations/256_work_versions_keeper.sql'),
  'utf8'
)

const migration239 = readFileSync(
  path.join(process.cwd(), 'supabase/migrations/239_rights_ledger_write_lockdown.sql'),
  'utf8'
)

describe('migration 256 — work_versions.is_keeper and the 239 guard-text repair', () => {
  it('adds a shared keeper flag, never the favorite name', () => {
    expect(migration).toContain('ALTER TABLE public.work_versions')
    expect(migration).toContain(
      'ADD COLUMN IF NOT EXISTS is_keeper BOOLEAN NOT NULL DEFAULT false'
    )
    // D-32's whole point: a reflexive copy of the collaborators.is_favorite
    // precedent would use the wrong name for a shared row. The migration's
    // comment is allowed to NAME is_favorite in prose, as the precedent it
    // deliberately avoided (D-32's reasoning depends on saying so) -- but
    // the structural statements that establish the new column's own
    // identity (ADD COLUMN, CREATE INDEX) must never name it is_favorite.
    const addColumnStatements = migration.match(/ADD COLUMN[^;]*;/g) ?? []
    const indexStatements = migration.match(/CREATE INDEX[^;]*;/g) ?? []
    for (const statement of [...addColumnStatements, ...indexStatements]) {
      expect(statement).not.toMatch(/is_favorite/i)
    }
    expect(addColumnStatements.some(s => s.includes('is_keeper'))).toBe(true)
  })

  it('serves the Starred view with a partial index over keepers that are not archived', () => {
    expect(migration).toContain('CREATE INDEX IF NOT EXISTS idx_work_versions_keeper')
    expect(migration).toContain('ON public.work_versions (work_id, created_at DESC)')
    expect(migration).toContain('WHERE is_keeper AND archived_at IS NULL')
  })

  it('restates the provenance guard with all eight guarded columns present', () => {
    expect(migration).toContain(
      'CREATE OR REPLACE FUNCTION public.work_versions_guard_provenance()'
    )
    expect(migration).toContain('SECURITY INVOKER')
    expect(migration).toContain("SET search_path = ''")
    const guardedColumns = [
      'user_id',
      'source',
      'audio_path',
      'audio_ext',
      'audio_size',
      'duration_seconds',
      'performers',
      'work_id',
    ]
    for (const column of guardedColumns) {
      expect(migration).toMatch(new RegExp(`NEW\\.${column}\\s+IS DISTINCT FROM OLD\\.${column}`))
    }
    expect(migration).toContain("USING ERRCODE = '42501'")
  })

  it('references migration 239 as the origin of the guard it amends', () => {
    expect(migration).toMatch(/migration 239/i)
    expect(migration).toContain("COMMENT ON FUNCTION public.work_versions_guard_provenance()")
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

  it('carries an owner-run probe footer with at least one must-succeed control', () => {
    expect(migration).toMatch(/OWNER-RUN BEHAVIORAL VERIFICATION/i)
    expect(migration).toMatch(/MUST SUCCEED/)
    expect(migration).toMatch(/MUST FAIL/)
  })

  // The label-integrity lock: a claim that outlived the fact it described.
  // 239 closes both its exception message and its function comment with the
  // same clause naming a three-item writable inventory. That clause stops
  // being true the instant is_keeper exists. The needle is derived from 239
  // itself (not hardcoded) so this assertion keeps working if 239 is ever
  // re-read with different wording.
  it('does not carry forward 239\'s superseded three-column writable-inventory clause', () => {
    const exceptionLine = migration239
      .split('\n')
      .find(line => line.includes('RAISE EXCEPTION'))
    expect(exceptionLine).toBeDefined()

    const supersededClauseMatch = migration239.match(
      /label, peaks and the archive toggle remain writable/
    )
    expect(supersededClauseMatch).not.toBeNull()
    const supersededClause = supersededClauseMatch![0]

    const supersededCommentMatch = migration239.match(
      /the only three things the application actually updates/
    )
    expect(supersededCommentMatch).not.toBeNull()
    const supersededComment = supersededCommentMatch![0]

    expect(migration).not.toContain(supersededClause)
    expect(migration).not.toContain(supersededComment)
  })
})
