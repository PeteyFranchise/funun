import { readFileSync } from 'fs'
import path from 'path'

// A text lock proves the FILE says something, never that the database does
// it. Runtime establishment (RLS actually refusing, the validator trigger
// actually firing, the probes actually passing) is 42-08-PLAN.md's job, not
// this test's. This test exists so a later edit cannot silently drop the
// shape this plan specified without a test going red.
const migration = readFileSync(
  path.join(process.cwd(), 'supabase/migrations/258_work_room_messages.sql'),
  'utf8'
)

describe('migration 258 — Writer’s Room chat (work_room_messages)', () => {
  it('creates the table with cascading work FK and a departed-author-safe author FK', () => {
    expect(migration).toContain('CREATE TABLE public.work_room_messages')
    expect(migration).toContain('REFERENCES public.works(id) ON DELETE CASCADE')
    expect(migration).toContain('REFERENCES auth.users(id) ON DELETE SET NULL')
  })

  it('bounds both client-authored fields with a CHECK, independent of the route schema', () => {
    expect(migration).toMatch(/CHECK\s*\(body = btrim\(body\) AND char_length\(body\) BETWEEN \d+ AND \d+\)/)
    expect(migration).toMatch(/CHECK\s*\(cardinality\(mentioned_user_ids\) <= \d+\)/)
  })

  it('indexes the stream keyset', () => {
    expect(migration).toContain(
      'CREATE INDEX idx_work_room_messages_work_created\n  ON public.work_room_messages (work_id, created_at DESC);'
    )
  })

  it('enables RLS with exactly one policy, and that policy is SELECT', () => {
    expect(migration).toContain('ALTER TABLE public.work_room_messages ENABLE ROW LEVEL SECURITY')
    const policyCount = (migration.match(/CREATE POLICY/g) ?? []).length
    expect(policyCount).toBe(1)
    expect(migration).toMatch(/CREATE POLICY work_room_messages_select[\s\S]*?FOR SELECT TO authenticated/)
  })

  it('revokes before it grants, and grants a column-scoped SELECT rather than a bare one', () => {
    const revokeIndex = migration.indexOf('REVOKE ALL ON TABLE public.work_room_messages')
    const grantIndex = migration.indexOf('GRANT SELECT (')
    expect(revokeIndex).toBeGreaterThan(-1)
    expect(grantIndex).toBeGreaterThan(-1)
    expect(revokeIndex).toBeLessThan(grantIndex)
    expect(migration).toContain('REVOKE ALL ON TABLE public.work_room_messages FROM PUBLIC, anon, authenticated')
    expect(migration).not.toMatch(/GRANT SELECT ON public\.work_room_messages/)
  })

  it('validates every participant referenced in the row on BEFORE INSERT', () => {
    expect(migration).toMatch(/CREATE TRIGGER trg_validate_work_room_message\s+BEFORE INSERT/)
    expect(migration).toContain('FOR EACH ROW EXECUTE FUNCTION public.validate_work_room_message()')
  })

  it('never references the diary table and carries no write policy for authenticated', () => {
    expect(migration).not.toContain('work_diary_events')
    expect(migration).not.toMatch(/FOR\s+(INSERT|UPDATE|DELETE)\s+TO\s+authenticated/i)
  })
})
