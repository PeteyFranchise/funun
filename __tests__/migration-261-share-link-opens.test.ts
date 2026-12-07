import { readFileSync } from 'fs'
import path from 'path'

// A text lock proves the FILE says something; it never proves the database
// does it. Runtime establishment — applying this migration and exercising
// the probes in its footer — is the owner's step, carried in 42-08-PLAN.md.

const migration = readFileSync(
  path.join(process.cwd(), 'supabase/migrations/261_work_version_share_link_opens.sql'),
  'utf8'
)

// This file's own explanatory comments describe, in English, what the grants
// deliberately omit (e.g. "no UPDATE, no DELETE"). Structural negatives below
// check the EXECUTABLE SQL only, stripped of `-- ...` line comments, so that
// explanatory prose can't produce a false pass or a false fail.
function stripComments(sql: string): string {
  return sql.replace(/--[^\n]*/g, '')
}
const executable = stripComments(migration)

describe('migration 261 — the access log keeps D-17 obligation 5 (no identity in the log)', () => {
  it('creates the table with both bounded, nullable geo CHECKs', () => {
    expect(migration).toContain('CREATE TABLE public.work_version_share_link_opens')
    expect(migration).toMatch(/geo_country\s+TEXT CHECK \(geo_country IS NULL OR geo_country ~ '\^\[A-Z\]\{2\}\$'\)/)
    expect(migration).toMatch(/geo_region\s+TEXT CHECK \(geo_region IS NULL OR char_length\(geo_region\) <= \d+\)/)
  })

  it('never references auth.users anywhere in the table', () => {
    const tableStart = migration.indexOf('CREATE TABLE public.work_version_share_link_opens')
    const tableEnd = migration.indexOf(');', tableStart)
    const tableBody = migration.slice(tableStart, tableEnd)
    expect(tableBody).not.toContain('auth.users')
  })

  it('names no column suggesting an address, an agent, a URL, or a token', () => {
    const tableStart = migration.indexOf('CREATE TABLE public.work_version_share_link_opens')
    const tableEnd = migration.indexOf(');', tableStart)
    const tableBody = migration.slice(tableStart, tableEnd)
    const forbidden = ['ip', 'user_agent', 'useragent', 'url', 'token', 'email']
    for (const term of forbidden) {
      expect(tableBody.toLowerCase()).not.toContain(term)
    }
  })
})

describe('migration 261 — RLS posture is stricter than the share-link table around it (D-17 obligation 4)', () => {
  it('enables RLS and creates ZERO policies on this table', () => {
    expect(migration).toContain('ALTER TABLE public.work_version_share_link_opens ENABLE ROW LEVEL SECURITY')
    const policyMatches = [...migration.matchAll(/CREATE POLICY \S+\s+ON public\.work_version_share_link_opens/g)]
    expect(policyMatches).toHaveLength(0)
  })

  it('revokes at table level from all four roles, including service_role, before granting SELECT and INSERT only', () => {
    const revokeIdx = migration.indexOf(
      'REVOKE ALL ON TABLE public.work_version_share_link_opens\n  FROM PUBLIC, anon, authenticated, service_role;'
    )
    const grantIdx = migration.indexOf(
      'GRANT SELECT, INSERT ON TABLE public.work_version_share_link_opens TO service_role;'
    )
    expect(revokeIdx).toBeGreaterThan(-1)
    expect(grantIdx).toBeGreaterThan(revokeIdx)
  })

  it('never grants UPDATE or DELETE on this table to any role, in the executable SQL', () => {
    expect(executable).not.toMatch(/GRANT[^;]*\bUPDATE\b[^;]*work_version_share_link_opens/i)
    expect(executable).not.toMatch(/GRANT[^;]*\bDELETE\b[^;]*work_version_share_link_opens/i)
  })
})

describe('migration 261 — the prune job ships with this migration (D-17 obligation 3)', () => {
  it('defines a batched, SECURITY DEFINER prune function with an empty search_path', () => {
    expect(migration).toContain('CREATE OR REPLACE FUNCTION public.prune_work_version_share_link_opens(')
    expect(migration).toContain('SECURITY DEFINER')
    expect(migration).toContain("SET search_path = ''")
    expect(migration).toMatch(/WHERE ctid IN \(/)
    expect(migration).toMatch(/ORDER BY opened_at\s+LIMIT p_batch_size/)
  })

  it('revokes prune EXECUTE from all four roles before granting it to service_role only', () => {
    const revokeIdx = migration.indexOf(
      'REVOKE ALL ON FUNCTION public.prune_work_version_share_link_opens(INT)\n  FROM PUBLIC, anon, authenticated, service_role;'
    )
    const grantIdx = migration.indexOf(
      'GRANT EXECUTE ON FUNCTION public.prune_work_version_share_link_opens(INT)\n  TO service_role;'
    )
    expect(revokeIdx).toBeGreaterThan(-1)
    expect(grantIdx).toBeGreaterThan(revokeIdx)
  })

  it('states the same retention interval in the function body and the table comment', () => {
    const functionStart = migration.indexOf('CREATE OR REPLACE FUNCTION public.prune_work_version_share_link_opens')
    const functionEnd = migration.indexOf('\n$$;', functionStart)
    const functionBody = migration.slice(functionStart, functionEnd)
    const functionInterval = functionBody.match(/interval '(\d+) days'/)
    expect(functionInterval).not.toBeNull()

    // The comment body is a single-quoted string that itself contains plain
    // English semicolons, so the end of the SQL statement is the `';`
    // sequence (closing quote then statement terminator), not the first
    // bare `;` encountered.
    const commentStart = migration.indexOf('COMMENT ON TABLE public.work_version_share_link_opens')
    const commentEnd = migration.indexOf("';", commentStart)
    const commentBody = migration.slice(commentStart, commentEnd)
    expect(commentBody).toContain(`RETENTION: ${functionInterval![1]} days`)
  })
})

describe('migration 261 — public-repository and sample-data discipline', () => {
  it('carries the public-repository warning in its header', () => {
    expect(migration).toContain('THE REPOSITORY IS PUBLIC')
  })

  it('contains no sample IP, token, or geo value anywhere in the file', () => {
    expect(migration).not.toMatch(/\b\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}\b/)
    expect(migration).not.toMatch(/geo_country\s*=\s*'[A-Z]{2}'(?!\s*OR)/)
  })
})
