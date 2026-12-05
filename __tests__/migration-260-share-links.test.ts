import { readFileSync } from 'fs'
import path from 'path'

// A text lock proves the FILE says something; it never proves the database
// does it. Runtime establishment — applying this migration and exercising
// the probes in its footer — is the owner's step, carried in 42-08-PLAN.md.

const migration = readFileSync(
  path.join(process.cwd(), 'supabase/migrations/260_work_version_share_links.sql'),
  'utf8'
)

// Prose in this file's own explanatory comments necessarily names the
// columns it is explaining the absence of (e.g. "no claimed_by column").
// Structural negatives below check the EXECUTABLE SQL only, stripped of
// `-- ...` line comments, so that explanatory prose can't produce a false
// pass or a false fail.
function stripComments(sql: string): string {
  return sql.replace(/--[^\n]*/g, '')
}
const executable = stripComments(migration)

describe('migration 260 — work_version_share_links', () => {
  it('creates the table with a 64-character unique token hash', () => {
    expect(migration).toContain('CREATE TABLE public.work_version_share_links')
    expect(migration).toMatch(/token_hash\s+TEXT NOT NULL UNIQUE CHECK \(char_length\(token_hash\) = 64\)/)
  })

  it('scopes every link to one version of one work with a composite FK', () => {
    expect(migration).toContain('CONSTRAINT work_version_share_links_version_in_work')
    expect(migration).toMatch(/FOREIGN KEY \(version_id, work_id\)/)
    expect(migration).toContain('REFERENCES public.work_versions (id, work_id) ON DELETE CASCADE')
  })

  it('has both the owner-list and the live-links indexes', () => {
    expect(migration).toContain('CREATE INDEX idx_work_version_share_links_owner')
    expect(migration).toContain('ON public.work_version_share_links (created_by, created_at DESC)')
    expect(migration).toContain('CREATE INDEX idx_work_version_share_links_live')
    expect(migration).toContain('ON public.work_version_share_links (work_id, expires_at)')
    expect(migration).toContain('WHERE revoked_at IS NULL')
  })

  it('enables RLS with exactly one sharer-only SELECT policy', () => {
    expect(migration).toContain('ALTER TABLE public.work_version_share_links ENABLE ROW LEVEL SECURITY')
    const policyMatches = [...migration.matchAll(/CREATE POLICY \S+\s+ON public\.work_version_share_links/g)]
    expect(policyMatches).toHaveLength(1)
    expect(migration).toContain('USING (created_by = auth.uid())')
  })

  it('revokes before granting, table-level', () => {
    const revokeIdx = migration.indexOf('REVOKE ALL ON public.work_version_share_links FROM PUBLIC, anon, authenticated;')
    const grantIdx = migration.indexOf('GRANT SELECT ON public.work_version_share_links TO authenticated;')
    expect(revokeIdx).toBeGreaterThan(-1)
    expect(grantIdx).toBeGreaterThan(revokeIdx)
  })

  it('defines the resolver as SECURITY DEFINER with an empty search_path', () => {
    expect(migration).toContain('CREATE OR REPLACE FUNCTION public.resolve_work_version_share_link(p_token_hash TEXT)')
    expect(migration).toContain('SECURITY DEFINER')
    expect(migration).toContain("SET search_path = ''")
  })

  it('revokes EXECUTE on the resolver from every browser role before granting it to service_role only', () => {
    const revokeIdx = migration.indexOf(
      'REVOKE ALL ON FUNCTION public.resolve_work_version_share_link(TEXT)\n  FROM PUBLIC, anon, authenticated;'
    )
    const grantIdx = migration.indexOf(
      'GRANT EXECUTE ON FUNCTION public.resolve_work_version_share_link(TEXT)\n  TO service_role;'
    )
    expect(revokeIdx).toBeGreaterThan(-1)
    expect(grantIdx).toBeGreaterThan(revokeIdx)
  })

  it('raises exactly one distinct exception message for all refusal classes (D-17/H3 indistinguishability)', () => {
    const functionStart = migration.indexOf('CREATE OR REPLACE FUNCTION public.resolve_work_version_share_link')
    const functionEnd = migration.indexOf('\n$$;', functionStart)
    const body = migration.slice(functionStart, functionEnd)
    const raises = [...body.matchAll(/RAISE EXCEPTION '([^']+)'/g)].map(m => m[1])
    const distinct = new Set(raises)
    expect(raises.length).toBeGreaterThan(0)
    expect(distinct.size).toBe(1)
  })

  it('grants nothing and claims nothing: no claim column, no permission column, no membership insert', () => {
    expect(executable).not.toContain('claimed_by')
    expect(executable).not.toContain('claimed_at')
    expect(executable).not.toMatch(/\bpermission\s+TEXT/)
    expect(executable).not.toMatch(/INSERT INTO public\.(work_members|idea_members)/)
    expect(executable).not.toContain('work_diary_events')
    // work_diary_events is also never named even in prose — a later reader
    // skimming the file should not find a hint that this table feeds the Diary.
    expect(migration).not.toContain('work_diary_events')
  })
})
