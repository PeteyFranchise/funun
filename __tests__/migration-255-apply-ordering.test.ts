// Migration 255 is COMMITTED and NOT APPLIED. Code that ships to production
// before the owner applies it must therefore never call a function that only
// migration 255 declares, unless it handles that function being absent.
//
// This exists because that rule was broken on 2026-12-03 and shipped. The
// legacy (flag-off) mint route was changed to call
// release_esign_mint_claim_unsent, which lives only in 255. supabase-js
// returns { data, error } instead of throwing, and the result was discarded,
// so in production the call failed silently as an unknown function and the
// mint claim was never released -- a regression against the behaviour that
// branch had before the change.
//
// Nothing caught it. The flag-off branch is covered by a body-hash guard,
// which proves it did not change UNINTENTIONALLY and says nothing about
// whether an intentional change is safe against an unapplied migration. CI
// does not run the SQL harness either. So the gap was structural, and this
// test closes it structurally: it derives the 255-only set from the
// migrations themselves rather than from a hand-maintained list, so a
// seventh function added to 255 tomorrow is covered without anyone
// remembering to come back here.

import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'

const REPO_ROOT = join(__dirname, '..')
const MIGRATIONS = join(REPO_ROOT, 'supabase', 'migrations')
const TARGET = '255_pre_c2a_split_sheet_transactional_rpcs.sql'

/** Call sites allowed to reach a 255-only function with the flag off. Each
 *  MUST handle the function being absent. Adding an entry here is a claim
 *  that you wrote that fallback, and the test below checks it. */
const PRE_APPLY_FALLBACK_ALLOWLIST: Record<string, { file: string; fallbackTo: string }> = {
  release_esign_mint_claim_unsent: {
    file: 'app/api/split-sheets/[id]/mint-envelope/route.ts',
    fallbackTo: 'release_esign_mint_claim',
  },
}

function declaredFunctions(sql: string): string[] {
  const names = new Set<string>()
  for (const m of sql.matchAll(/CREATE OR REPLACE FUNCTION public\.([a-z0-9_]+)\s*\(/g)) {
    names.add(m[1])
  }
  return [...names].sort()
}

/** Functions 255 declares that NO earlier migration declares. A function 255
 *  merely re-declares (claim_esign_mint, release_esign_mint_claim) already
 *  exists in the database, so calling it pre-apply is safe. */
function migration255OnlyFunctions(): string[] {
  const target = readFileSync(join(MIGRATIONS, TARGET), 'utf8')
  const others = readdirSync(MIGRATIONS)
    .filter(f => f.endsWith('.sql') && f !== TARGET)
    .map(f => readFileSync(join(MIGRATIONS, f), 'utf8'))
    .join('\n')
  return declaredFunctions(target).filter(
    fn => !new RegExp(`FUNCTION public\\.${fn}\\s*\\(`).test(others)
  )
}

/** Non-test call sites of an RPC name, as "path:line". */
function callSites(fn: string): { file: string; line: number }[] {
  let out = ''
  try {
    out = execFileSync(
      'git',
      ['grep', '-n', '--fixed-strings', `'${fn}'`, '--', 'app', 'lib'],
      { cwd: REPO_ROOT, encoding: 'utf8' }
    )
  } catch {
    return [] // git grep exits 1 on no match
  }
  return out
    .split('\n')
    .filter(Boolean)
    .map(l => {
      const [file, lineNo] = l.split(':')
      return { file, line: Number(lineNo) }
    })
    .filter(s => !/\.test\.tsx?$/.test(s.file) && !/__tests__/.test(s.file))
}

/** Name of the nearest function declaration at or above `line`. */
function enclosingFunction(file: string, line: number): string {
  const lines = readFileSync(join(REPO_ROOT, file), 'utf8').split('\n')
  for (let i = Math.min(line, lines.length) - 1; i >= 0; i--) {
    const m = lines[i].match(/^(?:export\s+)?(?:async\s+)?function\s+([A-Za-z0-9_]+)/)
    if (m) return m[1]
  }
  return '(top level)'
}

describe('migration 255 apply ordering — nothing unapplied is called from a live path', () => {
  it('derives a non-empty 255-only function set from the migrations', () => {
    const only = migration255OnlyFunctions()
    // Guards the derivation itself: if the regex or filenames drift this
    // returns [] and every assertion below would pass vacuously.
    expect(only.length).toBeGreaterThan(0)
    expect(only).toContain('split_sheet_prepare_mint')
    expect(only).toContain('release_esign_mint_claim_unsent')
  })

  it('does not treat a function 255 merely RE-declares as 255-only', () => {
    const only = migration255OnlyFunctions()
    // Both pre-date 255 (migration 216) and are safe to call pre-apply.
    expect(only).not.toContain('claim_esign_mint')
    expect(only).not.toContain('release_esign_mint_claim')
  })

  it('reaches every 255-only function only from a *ViaRpc handler, or with a documented fallback', () => {
    const violations: string[] = []

    for (const fn of migration255OnlyFunctions()) {
      for (const site of callSites(fn)) {
        const enclosing = enclosingFunction(site.file, site.line)
        if (enclosing.endsWith('ViaRpc')) continue // flag-gated, unreachable today
        const allowed = PRE_APPLY_FALLBACK_ALLOWLIST[fn]
        if (allowed && allowed.file === site.file) continue
        violations.push(
          `${fn} is called from ${enclosing}() at ${site.file}:${site.line}, which is not ` +
            `flag-gated. Migration 255 is unapplied, so this call fails as an unknown ` +
            `function in production. Either move it behind the flag or give it a ` +
            `pre-apply fallback and add it to PRE_APPLY_FALLBACK_ALLOWLIST.`
        )
      }
    }

    expect(violations).toEqual([])
  })

  it('every allowlisted call site really has its fallback wired', () => {
    // Without this the allowlist is a free pass, which is how the original
    // defect would have been "fixed" by silencing the test.
    for (const [fn, { file, fallbackTo }] of Object.entries(PRE_APPLY_FALLBACK_ALLOWLIST)) {
      const src = readFileSync(join(REPO_ROOT, file), 'utf8')
      expect(src).toContain(`'${fn}'`)
      // The error from the 255-only call must be captured, not discarded...
      expect(src).toMatch(new RegExp(`const \\{[^}]*error[^}]*\\}\\s*=\\s*await service\\.rpc\\(\\s*'${fn}'`))
      // ...and the pre-existing function must be called as the fallback.
      expect(src).toContain(`'${fallbackTo}'`)
    }
  })

  it('MUTATION CHECK (meta): the violation scan actually discriminates', () => {
    // Prove the scan can fail. An empty allowlist must flag the known site,
    // otherwise a green run above would mean nothing.
    const only = migration255OnlyFunctions()
    const sites = only.flatMap(fn =>
      callSites(fn)
        .filter(s => !enclosingFunction(s.file, s.line).endsWith('ViaRpc'))
        .map(s => `${fn}@${s.file}:${s.line}`)
    )
    expect(sites.length).toBeGreaterThan(0)
    expect(sites.some(s => s.startsWith('release_esign_mint_claim_unsent@'))).toBe(true)
  })
})
