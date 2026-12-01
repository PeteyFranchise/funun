// Behavioural + declarative probe for H-1
// (REVIEW-261201-fence-adversarial.md): every prior probe in this harness
// connects as `postgres`, a superuser, so the six RPCs below -- the ONLY
// objects migration 255 grants EXECUTE to service_role on, after
// REVOKEing it from PUBLIC/anon/authenticated -- have never actually been
// called as the role that will call them in production. Every
// least-privilege claim about them rested on reading the GRANT/REVOKE
// lines in the migration, never on running them.
//
// Two layers, BOTH required:
//
//   Declarative -- reads the live catalog (has_function_privilege,
//   prosecdef, proconfig) for each function. Cheap, exact, and catches an
//   outright missing/extra grant. But a declarative check can pass while
//   enforcing nothing -- a REVOKE can be a no-op over a broader grant
//   that is still in effect (this repo has shipped that exact defect to
//   production before: scripts/pre-c2a-rpc-verify mirrors the lesson in
//   reference_column_revoke_noop), and prosecdef/proconfig alone don't
//   prove the GRANT is the thing actually gating the call.
//
//   Behavioural -- the part that actually closes H-1. SET ROLE to
//   service_role and CALL each of the six; none may raise 42501
//   (insufficient_privilege). Then SET ROLE to authenticated, then anon,
//   and call each again; EVERY one of those twelve calls MUST raise
//   42501. Any other outcome (a NULL-argument error, a 'not_found', a
//   real result row) is fine for the service_role calls -- this probe
//   does not care what the function DOES, only whether it was ALLOWED to
//   run at all. It is the only thing in this harness that actually
//   exercises the grant as the grant, rather than reading about it.
//
// RESET ROLE after each block so a later probe in run-all.mjs never
// inherits a non-superuser role from this one.
import { Client } from 'pg'

const c = new Client({
  host: process.env.PGHOST ?? '/private/tmp/pgtest',
  port: Number(process.env.PGPORT ?? 54329),
  user: 'postgres',
  database: process.env.PGDATABASE ?? 'preC2aTest',
})
await c.connect()

let failures = 0
function ok(msg) { console.log('OK    ' + msg) }
function fail(msg) { console.log('FAIL  ' + msg); failures++ }

// Exact signatures, taken verbatim from migration 255's own
// REVOKE/GRANT lines (the committed proof that these are the identifiers
// PostgreSQL resolves the grant against).
const FUNCTIONS = [
  {
    name: 'split_sheet_approve_or_counter',
    signature: 'public.split_sheet_approve_or_counter(text,text,numeric)',
    call: `SELECT * FROM public.split_sheet_approve_or_counter(NULL::text, NULL::text, NULL::numeric)`,
  },
  {
    name: 'split_sheet_send_for_approval',
    signature: 'public.split_sheet_send_for_approval(uuid,uuid,timestamptz,text)',
    call: `SELECT * FROM public.split_sheet_send_for_approval(NULL::uuid, NULL::uuid, NULL::timestamptz, NULL::text)`,
  },
  {
    name: 'split_sheet_prepare_mint',
    signature: 'public.split_sheet_prepare_mint(uuid,uuid,uuid,jsonb,int4)',
    call: `SELECT * FROM public.split_sheet_prepare_mint(NULL::uuid, NULL::uuid, NULL::uuid, NULL::jsonb, NULL::int4)`,
  },
  {
    name: 'split_sheet_begin_provider_mint',
    signature: 'public.split_sheet_begin_provider_mint(uuid,uuid,uuid,int8)',
    call: `SELECT * FROM public.split_sheet_begin_provider_mint(NULL::uuid, NULL::uuid, NULL::uuid, NULL::int8)`,
  },
  {
    name: 'split_sheet_finalize_mint',
    signature: 'public.split_sheet_finalize_mint(uuid,uuid,text,text,jsonb,bool,timestamptz)',
    call: `SELECT * FROM public.split_sheet_finalize_mint(NULL::uuid, NULL::uuid, NULL::text, NULL::text, NULL::jsonb, NULL::bool, NULL::timestamptz)`,
  },
  {
    name: 'split_sheet_finalize_void',
    signature: 'public.split_sheet_finalize_void(uuid,uuid,uuid,text)',
    call: `SELECT * FROM public.split_sheet_finalize_void(NULL::uuid, NULL::uuid, NULL::uuid, NULL::text)`,
  },
]

// ── Declarative half ────────────────────────────────────────────────────
for (const fn of FUNCTIONS) {
  const { rows } = await c.query(
    `SELECT
       has_function_privilege('service_role', $1, 'EXECUTE')     AS service_role,
       has_function_privilege('authenticated', $1, 'EXECUTE')    AS authenticated,
       has_function_privilege('anon', $1, 'EXECUTE')             AS anon,
       has_function_privilege('public', $1, 'EXECUTE')           AS public_role,
       p.prosecdef                                               AS prosecdef,
       p.proconfig                                               AS proconfig
     FROM pg_proc p
     JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'public' AND p.proname = $2`,
    [fn.signature, fn.name]
  )
  if (rows.length !== 1) {
    fail(`${fn.name}: expected exactly one matching pg_proc row for signature ${fn.signature}, got ${rows.length}`)
    continue
  }
  const row = rows[0]

  if (row.service_role === true) ok(`${fn.name}: service_role has EXECUTE (declarative)`)
  else fail(`${fn.name}: service_role does NOT have EXECUTE (declarative) -- expected true, got ${row.service_role}`)

  for (const role of ['authenticated', 'anon', 'public_role']) {
    const label = role === 'public_role' ? 'PUBLIC' : role
    if (row[role] === false) ok(`${fn.name}: ${label} does NOT have EXECUTE (declarative)`)
    else fail(`${fn.name}: ${label} has EXECUTE (declarative) -- expected false, got ${row[role]}`)
  }

  if (row.prosecdef === false) ok(`${fn.name}: prosecdef is false (SECURITY INVOKER)`)
  else fail(`${fn.name}: prosecdef is true -- expected SECURITY INVOKER (false)`)

  const proconfig = row.proconfig ?? []
  if (proconfig.includes('search_path=""')) ok(`${fn.name}: proconfig pins search_path=""`)
  else fail(`${fn.name}: proconfig does not pin search_path="" -- got ${JSON.stringify(proconfig)}`)
}

// ── Behavioural half ─────────────────────────────────────────────────────
// service_role: none of the six may raise 42501. Anything else -- a result
// row, or a different error entirely (NULL violates a NOT NULL check
// inside the function body, a cast failure, etc.) -- is a PASS for this
// probe, because this probe only asserts the call was ALLOWED to run.
await c.query('SET ROLE service_role')
for (const fn of FUNCTIONS) {
  try {
    await c.query(fn.call)
    ok(`${fn.name}: service_role call executed without a privilege error (behavioural)`)
  } catch (e) {
    if (e.code === '42501') {
      fail(`${fn.name}: service_role was refused with 42501 (insufficient_privilege) -- the GRANT is not actually in effect for this role`)
    } else {
      ok(`${fn.name}: service_role call raised a non-privilege error (${e.code}: ${e.message}) -- the call was allowed to run, which is all this probe asserts`)
    }
  }
}
await c.query('RESET ROLE')

// authenticated and anon: EVERY one of the six MUST raise 42501.
for (const role of ['authenticated', 'anon']) {
  await c.query(`SET ROLE ${role}`)
  for (const fn of FUNCTIONS) {
    try {
      await c.query(fn.call)
      fail(`${fn.name}: ${role} executed the call without a privilege error (behavioural) -- expected 42501`)
    } catch (e) {
      // SQLSTATE 42501 alone is not enough: Postgres raises the same code
      // for "permission denied for function X" (the EXECUTE grant this
      // probe exists to verify) and for "permission denied for table Y"
      // (a missing TABLE grant, unrelated to migration 255's own
      // REVOKE/GRANT). A role with EXECUTE wrongly restored could still
      // be stopped by the latter and this probe would read it as the
      // former -- the same failure shape as a column REVOKE that is a
      // no-op over a broader grant. Requiring the message text to name
      // the FUNCTION closes that gap.
      if (e.code === '42501' && /permission denied for function/i.test(e.message)) {
        ok(`${fn.name}: ${role} was refused with 42501 at the function level (behavioural)`)
      } else if (e.code === '42501') {
        fail(`${fn.name}: ${role} got 42501, but NOT from the function-level EXECUTE check (message: "${e.message}") -- this does not confirm migration 255's own REVOKE is what is stopping ${role}`)
      } else {
        fail(`${fn.name}: ${role} was refused, but with ${e.code} (${e.message}) instead of 42501 -- the refusal is not actually the privilege check`)
      }
    }
  }
  await c.query('RESET ROLE')
}

await c.end()

if (failures > 0) {
  console.log(`\n${failures} failure(s).`)
  process.exit(1)
}
console.log('\nAll privilege probes passed.')
