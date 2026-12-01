// Text check, not a database probe. Added 2026-12-01 per
// CODEX-RESPONSE-261201-counter-during-mint.md, ruling (D) -- Task 1 of
// this plan added a THIRD agreement_digest computation site inside
// split_sheet_begin_provider_mint, alongside the two that already existed
// inside split_sheet_prepare_mint and split_sheet_finalize_mint. Any
// divergence between these three expressions makes EVERY mint return
// snapshot_stale, because prepare_mint's digest would never again equal
// what begin_provider_mint or finalize_mint recomputes. A runtime probe
// could prove this only indirectly (by exercising a mint end to end); this
// check asserts byte-identity directly from the migration file text, which
// is the more direct and more sensitive proof.
//
// Verified before this file was written: the two pre-existing blocks
// (255:726-751 and 255:965-990 in the pre-Task-1 file) were already
// byte-identical, so this check starts from a true baseline rather than
// retrofitting a check onto a divergence nobody noticed.
//
// Resolved from this module's own location, never from the environment --
// matching apply.mjs and run-all.mjs. An env-sourced path here would be the
// same js/path-injection flow those two files' own comments warn against:
// the resolved path is concatenated and then read as a file and (if this
// were a database probe) could end up executed as SQL. This script never
// executes the file as SQL -- it only reads and diffs text -- but the path
// resolution discipline is kept identical regardless, so a future copy-paste
// into a script that does execute SQL does not reintroduce the flaw.
import { readFileSync } from 'node:fs'

const MIGRATION_PATH = new URL(
  '../../supabase/migrations/255_pre_c2a_split_sheet_transactional_rpcs.sql',
  import.meta.url
).pathname

const sql = readFileSync(MIGRATION_PATH, 'utf8')

// Anchor on the pg_catalog.encode( / extensions.digest( opening through the
// 'hex' close -- the full expression each site passes to pg_catalog.encode,
// including its SQL-comment lines (those are part of what must stay
// byte-identical: a comment edited in only one of the three sites would
// still be a real divergence in the migration's authored text, even though
// it does not change runtime behaviour -- and drift here is exactly the
// kind of thing that is easy to miss by eye, which is why this check exists
// rather than relying on a read).
const OPEN = 'pg_catalog.encode(\n    extensions.digest('
const CLOSE = "'hex'\n  )"

function extractAll(text) {
  const blocks = []
  let searchFrom = 0
  for (;;) {
    const openIdx = text.indexOf(OPEN, searchFrom)
    if (openIdx === -1) break
    const closeIdx = text.indexOf(CLOSE, openIdx)
    if (closeIdx === -1) {
      console.log(`FAIL  found an opening "pg_catalog.encode(...extensions.digest(" at offset ${openIdx} with no matching 'hex' ) close`)
      process.exit(1)
    }
    const block = text.slice(openIdx, closeIdx + CLOSE.length)
    const line = text.slice(0, openIdx).split('\n').length
    blocks.push({ line, block })
    searchFrom = closeIdx + CLOSE.length
  }
  return blocks
}

const sites = extractAll(sql)

console.log(`Found ${sites.length} agreement_digest computation site(s), at line(s): ${sites.map(s => s.line).join(', ')}`)

if (sites.length < 3) {
  console.log(`FAIL  expected at least 3 digest sites (prepare_mint, begin_provider_mint, finalize_mint) after Task 1 of CODEX-RESPONSE-261201-counter-during-mint.md -- found ${sites.length}`)
  process.exit(1)
}

const first = sites[0]
let failures = 0

for (const site of sites.slice(1)) {
  if (site.block !== first.block) {
    failures++
    console.log(`FAIL  digest site at line ${site.line} diverges from the site at line ${first.line}`)
    // Print a line-by-line diff so the offending divergence is visible
    // directly in the session and in the README record, per the task's
    // verification requirement ("print the actual diff").
    const a = first.block.split('\n')
    const b = site.block.split('\n')
    const max = Math.max(a.length, b.length)
    for (let i = 0; i < max; i++) {
      if (a[i] !== b[i]) {
        console.log(`  line ${first.line}+${i}: - ${a[i] ?? '<missing>'}`)
        console.log(`  line ${site.line}+${i}:  + ${b[i] ?? '<missing>'}`)
      }
    }
  } else {
    console.log(`OK    digest site at line ${site.line} is byte-identical to the site at line ${first.line}`)
  }
}

if (failures > 0) {
  console.log(`\n${failures} divergent digest site(s). A divergence here makes every mint return snapshot_stale.`)
  process.exit(1)
}

console.log(`\nAll ${sites.length} digest computation sites are byte-identical.`)
