import { readFileSync, existsSync } from 'fs'
import path from 'path'

// A text lock proves the FILE says something; it never proves the database
// does it. Migration 263's footer carries probes B1 through B9, including
// three must-RETAIN arms, a must-DELETE positive control, and a composition
// check that the two prune functions work together.

const MIGRATION_PATH = 'supabase/migrations/263_share_links_parent_prune.sql'
const abs = path.join(process.cwd(), MIGRATION_PATH)

test('the migration file this suite locks still exists at its expected path', () => {
  expect(existsSync(abs)).toBe(true)
})

const migration = readFileSync(abs, 'utf8')

function stripComments(sql: string): string {
  return sql.replace(/--[^\n]*/g, '')
}
const executable = stripComments(migration)

describe('migration 263 — the parent prune carries a dependency, never a second retention period', () => {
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

  // THE CENTRAL INVARIANT. One executable retention period exists in this
  // database and it lives in prune_work_version_share_link_opens(). A second
  // copy here could drift, and the drift would silently shorten the audit
  // window rather than failing.
  test('the FUNCTION BODY contains NO time interval of its own', () => {
    // Scoped to the body between CREATE and its closing $$, deliberately.
    // The COMMENT ON FUNCTION below DOES name "30 days" and should: it
    // documents the dependency on prune_work_version_share_link_opens().
    // A comment naming the period is documentation; an interval in the
    // logic would be a SECOND executable copy that could drift, and drift
    // here silently shortens the audit window instead of failing.
    const start = executable.indexOf('CREATE OR REPLACE FUNCTION public.prune_work_version_share_links')
    expect(start).toBeGreaterThan(-1)
    const body = executable.slice(start, executable.indexOf('$$;', start))
    expect(body.length).toBeGreaterThan(200)

    expect(body).not.toMatch(/interval\s*'/i)
    expect(body).not.toMatch(/\b30\s*days?\b/i)
    expect(body).not.toMatch(/now\(\)\s*-/)
    // now() itself IS used, for the terminality test — assert it is the
    // comparison form, so this test cannot pass by the function losing it.
    expect(body).toMatch(/expires_at <= now\(\)/)
  })

  test('deletion is conditioned on BOTH terminality and having no opens', () => {
    expect(executable).toMatch(/revoked_at IS NOT NULL OR l\.expires_at <= now\(\)/)
    const notExists = executable.match(/NOT EXISTS/g) ?? []
    // once in the candidate CTE, once rechecked inside the DELETE
    expect(notExists.length).toBeGreaterThanOrEqual(2)
  })

  test('the NOT EXISTS is rechecked inside the DELETE, not only in the CTE', () => {
    const del = executable.slice(executable.indexOf('DELETE FROM public.work_version_share_links'))
    expect(del).toMatch(/NOT EXISTS/)
    expect(del).toMatch(/work_version_share_link_opens/)
  })

  test('it is batched, bounded, deterministically ordered and concurrency-safe', () => {
    expect(executable).toMatch(/p_batch_size IS NULL OR p_batch_size < 1 OR p_batch_size > 50000/)
    expect(executable).toMatch(/ERRCODE = '22023'/)
    expect(executable).toMatch(/ORDER BY l\.expires_at, l\.id/)
    expect(executable).toMatch(/FOR UPDATE SKIP LOCKED/)
    expect(executable).toMatch(/LIMIT p_batch_size/)
    expect(executable).toMatch(/GET DIAGNOSTICS v_deleted = ROW_COUNT/)
  })

  test('it is service-only, definer-scoped, and schema-qualified', () => {
    expect(executable).toMatch(/SECURITY DEFINER/)
    expect(executable).toMatch(/SET search_path = ''/)
    expect(executable).toMatch(/REVOKE ALL ON FUNCTION public\.prune_work_version_share_links\(INT\)[\s\S]{0,80}FROM PUBLIC, anon, authenticated, service_role/)
    expect(executable).toMatch(/GRANT EXECUTE ON FUNCTION public\.prune_work_version_share_links\(INT\)[\s\S]{0,40}TO service_role/)
    expect(executable).not.toMatch(/\bFROM\s+work_version_share_link/) // never unqualified
  })

  test('the comment records the resolver dependency this SQL cannot show', () => {
    const comment = migration.slice(migration.indexOf('COMMENT ON FUNCTION public.prune_work_version_share_links'))
    const body = comment.slice(0, comment.indexOf("';"))
    expect(body).toMatch(/CARRIES NO RETENTION INTERVAL BY DESIGN/)
    expect(body).toMatch(/resolve_work_version_share_link\(\) refuses/)
    expect(body).toMatch(/distinct_payloads = 1/)
    expect(body).toMatch(/opens FIRST and parents SECOND/)
    expect(body).toMatch(/insert its open BEFORE returning a signed URL/)
  })

  test('the footer checks retention arms AND a deletion arm', () => {
    expect(migration).toMatch(/B1\s+MUST RETAIN/)
    expect(migration).toMatch(/B2\s+MUST RETAIN/)
    expect(migration).toMatch(/B3\s+MUST RETAIN/)
    expect(migration).toMatch(/B4\s+MUST DELETE/)
    expect(migration).toMatch(/B5\s+MUST BECOME ELIGIBLE/)
    // the positive control must be named as such
    expect(migration).toMatch(/The positive\s*--\s*control|positive\n--\s*control|The positive/)
  })

  test('the privilege probe uses LEFT JOIN so a PUBLIC grant cannot hide', () => {
    expect(migration).toMatch(/LEFT JOIN pg_roles/)
    expect(migration).toMatch(/COALESCE\(r\.rolname,'PUBLIC'\)/)
  })
})
