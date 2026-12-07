import { readFileSync, existsSync } from 'fs'
import path from 'path'

// A text lock proves the FILE says something; it never proves the database
// does it. Runtime establishment is the owner's step — migration 262's own
// footer carries probes A1 through A5, including a must-SUCCEED positive
// control (A3) so a refusals-only result cannot read as a pass.

const MIGRATION_PATH = 'supabase/migrations/262_share_link_opens_drop_geo.sql'
const abs = path.join(process.cwd(), MIGRATION_PATH)

// A text lock reads its migration BY PATH. A rename without a test update is
// a silent zero-assertion pass that prints green — the exact hazard the 256
// renumbering work called out. Fail loudly instead.
test('the migration file this suite locks still exists at its expected path', () => {
  expect(existsSync(abs)).toBe(true)
})

const migration = readFileSync(abs, 'utf8')

// The explanatory comments discuss geo_country/geo_region at length, in
// English. Structural checks run against EXECUTABLE SQL only, so prose can
// neither fake a pass nor cause a false failure.
function stripComments(sql: string): string {
  return sql.replace(/--[^\n]*/g, '')
}
const executable = stripComments(migration)

describe('migration 262 — coarse location is removed, not merely unused', () => {
  test('the file is non-trivial, so an empty read cannot satisfy anything below', () => {
    expect(executable.length).toBeGreaterThan(500)
  })

  test('it is HUMAN-GATED in its header', () => {
    expect(migration).toContain('HUMAN-GATED. Do not apply from an agent.')
  })

  test('it is transactional', () => {
    expect(executable).toMatch(/\bBEGIN\b/)
    expect(executable).toMatch(/\bCOMMIT\b/)
  })

  test('both geo columns are DROPPED in executable SQL', () => {
    expect(executable).toMatch(/DROP COLUMN IF EXISTS geo_country/)
    expect(executable).toMatch(/DROP COLUMN IF EXISTS geo_region/)
  })

  test('the dependent function is DROPPED before the columns, not replaced', () => {
    // CREATE OR REPLACE cannot change a return type, so a replace here
    // would fail at apply time. Order matters too: the function names the
    // columns, so it must go first.
    const dropFn = executable.indexOf('DROP FUNCTION IF EXISTS public.list_work_version_share_link_opens')
    const dropCol = executable.indexOf('DROP COLUMN IF EXISTS geo_country')
    expect(dropFn).toBeGreaterThan(-1)
    expect(dropCol).toBeGreaterThan(-1)
    expect(dropFn).toBeLessThan(dropCol)
    expect(executable).not.toMatch(/CREATE OR REPLACE FUNCTION public\.list_work_version_share_link_opens/)
  })

  test('the recreated function returns three columns and names no geo field', () => {
    const fn = executable.slice(executable.indexOf('CREATE FUNCTION public.list_work_version_share_link_opens'))
    const returns = fn.slice(0, fn.indexOf('$$'))
    expect(returns).toMatch(/\bid\s+UUID/)
    expect(returns).toMatch(/share_link_id\s+UUID/)
    expect(returns).toMatch(/opened_at\s+TIMESTAMPTZ/)
    expect(returns).not.toMatch(/geo_country/)
    expect(returns).not.toMatch(/geo_region/)
  })

  test('the recreated function keeps every security property of the original', () => {
    const fn = executable.slice(executable.indexOf('CREATE FUNCTION public.list_work_version_share_link_opens'))
    expect(fn).toMatch(/SECURITY DEFINER/)
    expect(fn).toMatch(/SET search_path = ''/)
    expect(fn).toMatch(/REVOKE ALL ON FUNCTION public\.list_work_version_share_link_opens\(UUID\)[\s\S]{0,80}FROM PUBLIC, anon, authenticated, service_role/)
    expect(fn).toMatch(/GRANT EXECUTE ON FUNCTION public\.list_work_version_share_link_opens\(UUID\)[\s\S]{0,40}TO service_role/)
  })

  test('no SELECT policy is added for a browser role — that would undo zero-policy RLS', () => {
    expect(executable).not.toMatch(/CREATE POLICY/i)
    expect(executable).not.toMatch(/GRANT[^;]*\bTO\s+(anon|authenticated)\b/i)
  })

  test('the live table comment no longer asserts a lawful basis or an unratified retention', () => {
    const comment = migration.slice(migration.indexOf('COMMENT ON TABLE public.work_version_share_link_opens'))
    const body = comment.slice(0, comment.indexOf("';"))
    expect(body).not.toMatch(/owner to confirm/i)
    expect(body).not.toMatch(/legitimate interest/i)
    // and it states the narrower, true claims instead
    expect(body).toMatch(/APPEND-ONLY IS A STATEMENT ABOUT THE APPLICATION/)
    expect(body).toMatch(/OWNER-CONFIRMED 2026-12-06/)
    expect(body).toMatch(/MUST NEVER be joined to member identity/)
  })

  test('the footer carries a must-SUCCEED probe, not only refusals', () => {
    expect(migration).toMatch(/MUST SUCCEED \(the positive control\)/)
    expect(migration).toMatch(/A refusals-only pass would not prove the recreate worked/)
  })

  test('the privilege probe uses LEFT JOIN so a PUBLIC grant cannot hide', () => {
    // aclexplode gives a PUBLIC grant grantee OID 0, which has no pg_roles
    // row. An inner join would make a wide-open grant invisible.
    expect(migration).toMatch(/LEFT JOIN pg_roles/)
    expect(migration).toMatch(/COALESCE\(r\.rolname, ?'PUBLIC'\)/)
  })
})
