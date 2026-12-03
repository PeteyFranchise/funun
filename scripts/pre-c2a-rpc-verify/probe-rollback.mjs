// Behavioural probe: a forced failure inside the enclosing transaction (the
// one PostgREST wraps around every RPC call in production -- migration
// 198's own header states the same fact: "The RPC itself is one database
// transaction") rolls back EVERY participant the RPC wrote to, not only
// the ones its own SQL names.
//
// split_sheet_finalize_mint with is_fast_lane=true is chosen deliberately:
// it is the one call among the five that can touch every reachable
// participant in a single invocation --
//   split_sheet_parties  (fast-lane backfill: approval_status -> approved)
//   split_sheets          (freeze to esign_pending)
//   collaborators         (066's trigger, fired by the backfill UPDATE)
//   project_members       (079's trigger, fired by the backfill UPDATE AND
//                          the sheet-status UPDATE)
//   esign_envelopes        (the new envelope row)
//   esign_envelope_signers (the new signer row)
//
// work_diary_events is the sixth table the plan's gate names and is
// asserted here too, as an always-zero-delta table: VERIFIED NOT
// REACHABLE by any of the five RPCs in this migration, because its only
// writer (138's trg_capture_split_sheet_party) fires on INSERT ON
// split_sheet_parties, and none of the five RPCs ever inserts a party row.
// The plan's "where reached" qualifier is honoured by checking it stays
// unreached rather than by omitting it.
//
// This is NOT a refusal-only probe: every write below is confirmed to have
// actually landed, inside the same still-open transaction, BEFORE the
// forced failure and the rollback -- proving there is something real to
// roll back, not an RPC that silently wrote nothing.
import { Client } from 'pg'

const c = new Client({
  host: process.env.PGHOST ?? '/private/tmp/pgtest',
  port: Number(process.env.PGPORT ?? 54329),
  user: 'postgres',
  database: process.env.PGDATABASE ?? 'preC2aTest',
})
await c.connect()

const INITIATOR = '11111111-1111-1111-1111-111111111111'
const PROJECT = 'aaaaaaaa-0000-0000-0000-000000000001'
const WORK = 'aaaaaaaa-0000-0000-0000-000000000002'
const expIso = () => new Date(Date.now() + 30 * 86400000).toISOString()

let failures = 0
function ok(msg) { console.log('OK    ' + msg) }
function fail(msg) { console.log('FAIL  ' + msg); failures++ }

// A FRESH claimed user + collaborator for THIS probe specifically, never
// reused by probe-happy-paths.mjs or probe-lifecycle-gate.mjs: 079's
// fan-out is `ON CONFLICT (project_id, user_id) DO NOTHING`, so reusing a
// user_id another probe already added to project_members in the SAME
// database would show no row-count delta here -- not because the RPC
// failed to write one, but because one already existed, which would make
// this assertion pass vacuously for the wrong reason.
const { rows: userRows } = await c.query(`INSERT INTO auth.users DEFAULT VALUES RETURNING id`)
const FRESH_USER = userRows[0].id

const { rows: collabRows } = await c.query(
  `INSERT INTO public.collaborators (user_id, name, status, claimed_by) VALUES ($1, 'Party A', 'pending', $2) RETURNING id`,
  [INITIATOR, FRESH_USER]
)
const COLLAB_A = collabRows[0].id

// A second fresh collaborator, deliberately NOT claimed (claimed_by NULL),
// so it never feeds project_members -- keeping the collaborators.status
// assertion independent of the project_members one, same as before.
const { rows: collabRows2 } = await c.query(
  `INSERT INTO public.collaborators (user_id, name, status) VALUES ($1, 'Party C', 'pending') RETURNING id`,
  [INITIATOR]
)
const COLLAB_C = collabRows2[0].id

// status='draft' -- matching the REAL fast-lane precondition
// (mint-envelope's own MINTABLE_STATUSES: isFastLane = status === 'draft').
// This also matters mechanically for this probe: 079's party-insert
// trigger (`sync_project_membership_for_sheet`, no column filter, fires on
// every split_sheet_parties INSERT) checks `ss.status <> 'draft'` at the
// moment EACH party row below is inserted. Starting the sheet at
// 'pending'/'approved' would fan out to project_members immediately at
// INSERT time, before finalize_mint ever runs -- which would make the
// "mid-transaction: project_members landed" assertion below pass
// vacuously (the row would already exist from an earlier write, not from
// this call). Starting at 'draft' means the ONLY project_members write
// this probe can observe is the one finalize_mint's own sheet-status
// UPDATE causes (079's sheet-side trigger, firing when status leaves
// 'draft').
const { rows: sheetRows } = await c.query(
  `INSERT INTO public.split_sheets (initiator_user_id, vault_project_id, work_id, song_name, status)
   VALUES ($1, $2, $3, 'RollbackSong', 'draft') RETURNING id`,
  [INITIATOR, PROJECT, WORK]
)
const SHEET = sheetRows[0].id

const { rows: partyRows } = await c.query(
  `INSERT INTO public.split_sheet_parties (split_sheet_id, collaborator_id, name, email, split_percentage, approval_status)
   VALUES ($1, $2, 'Party A', 'a@example.com', 50, 'pending'),
          ($1, $3, 'Party C', 'c@example.com', 50, 'pending')
   RETURNING id, collaborator_id`,
  [SHEET, COLLAB_A, COLLAB_C]
)
const partyA = partyRows.find(p => p.collaborator_id === COLLAB_A).id
const partyC = partyRows.find(p => p.collaborator_id === COLLAB_C).id

// prepare_mint (outside the BEGIN below -- its own committed transaction,
// matching the real flow, where prepare happens before the route ever
// opens the window this probe forces a failure inside of) creates the
// claim with the real agreement_digest/required_party_ids finalize_mint
// now checks under lock, rather than a hand-rolled INSERT that would skip
// those checks entirely.
const CLAIM_TOKEN = '77777777-0000-0000-0000-000000000001'
const snapshotJson = JSON.stringify([
  { partyId: partyA, identity: {} },
  { partyId: partyC, identity: {} },
])
const prepared = await c.query(
  'SELECT * FROM public.split_sheet_prepare_mint($1,$2,$3,$4,$5)',
  [SHEET, INITIATOR, CLAIM_TOKEN, snapshotJson, 900]
)
if (prepared.rows[0].outcome !== 'ok') {
  fail('prepare_mint inside the rollback probe did not return ok: ' + JSON.stringify(prepared.rows[0]))
}

// split_sheet_begin_provider_mint, required 2026-12-03 so finalize_mint's
// claim_state='provider_in_flight' requirement (closing the Low finding)
// does not refuse this probe before it ever reaches the transaction under
// test. Mirrors the real route, which calls this immediately before its
// DocuSeal call.
const began = await c.query(
  'SELECT * FROM public.split_sheet_begin_provider_mint($1,$2,$3,$4)',
  [SHEET, INITIATOR, CLAIM_TOKEN, prepared.rows[0].fence_token]
)
if (began.rows[0].outcome !== 'ok') {
  fail('begin_provider_mint inside the rollback probe did not return ok: ' + JSON.stringify(began.rows[0]))
}
await c.query(
  `UPDATE public.esign_mint_claims
      SET provider_request_id = 'req-rollback', provider_template_id = 'tmpl-rollback', provider_recorded_at = now()
    WHERE instrument_kind = 'split_sheet' AND subject_id = $1`,
  [SHEET]
)

async function snapshot() {
  const parties = (await c.query('SELECT approval_status FROM public.split_sheet_parties WHERE split_sheet_id=$1 ORDER BY id', [SHEET])).rows.map(r => r.approval_status)
  const sheet = (await c.query('SELECT status FROM public.split_sheets WHERE id=$1', [SHEET])).rows[0].status
  const projectMembers = (await c.query('SELECT count(*)::int AS n FROM public.project_members WHERE project_id=$1', [PROJECT])).rows[0].n
  const workDiary = (await c.query('SELECT count(*)::int AS n FROM public.work_diary_events')).rows[0].n
  const collabStatus = (await c.query('SELECT status FROM public.collaborators WHERE id=$1', [COLLAB_C])).rows[0].status
  const envelopes = (await c.query('SELECT count(*)::int AS n FROM public.esign_envelopes WHERE split_sheet_id=$1', [SHEET])).rows[0].n
  const claimPresent = (await c.query('SELECT 1 FROM public.esign_mint_claims WHERE subject_id=$1', [SHEET])).rows.length > 0
  return { parties, sheet, projectMembers, workDiary, collabStatus, envelopes, claimPresent }
}

const before = await snapshot()
console.log('BEFORE ' + JSON.stringify(before))

await c.query('BEGIN')

const signers = JSON.stringify([
  { party_id: partyA, docuseal_submitter_id: 'sub-rollback-a', signer_slug: 'slug-rollback-a' },
  { party_id: partyC, docuseal_submitter_id: 'sub-rollback-c', signer_slug: 'slug-rollback-c' },
])
const mintResult = await c.query(
  'SELECT * FROM public.split_sheet_finalize_mint($1,$2,$3,$4,$5,$6,$7)',
  [SHEET, CLAIM_TOKEN, 'req-rollback', 'tmpl-rollback', signers, true, expIso()]
)
if (mintResult.rows[0].outcome !== 'ok') {
  fail('finalize_mint inside the rollback probe did not return ok: ' + JSON.stringify(mintResult.rows[0]))
}

const mid = await snapshot()
console.log('MID-TRANSACTION (pre-rollback) ' + JSON.stringify(mid))

// Assert the writes genuinely landed BEFORE forcing the failure -- the
// "not a refusal-only probe" requirement.
if (mid.parties.every(s => s === 'approved')) ok('mid-transaction: both parties flipped to approved (fast-lane backfill landed)')
else fail('mid-transaction: parties did not flip: ' + JSON.stringify(mid.parties))

if (mid.sheet === 'esign_pending') ok('mid-transaction: sheet froze to esign_pending')
else fail('mid-transaction: sheet did not freeze: ' + mid.sheet)

if (mid.projectMembers > before.projectMembers) ok('mid-transaction: project_members fan-out landed (079)')
else fail('mid-transaction: no new project_members row landed')

if (mid.collabStatus === 'confirmed') ok('mid-transaction: collaborators.status flipped to confirmed (066)')
else fail('mid-transaction: collaborator status did not flip: ' + mid.collabStatus)

if (mid.envelopes === 1) ok('mid-transaction: the esign_envelopes row landed')
else fail('mid-transaction: expected exactly one envelope row, got ' + mid.envelopes)

if (!mid.claimPresent) ok('mid-transaction: the mint claim was completed (deleted)')
else fail('mid-transaction: the mint claim row is still present')

if (mid.workDiary === before.workDiary) ok('mid-transaction: work_diary_events stayed at its pre-call count (never reached)')
else fail('mid-transaction: work_diary_events changed unexpectedly: ' + before.workDiary + ' -> ' + mid.workDiary)

// Force a failure INSIDE the still-open transaction, after every one of
// the RPC's own writes has landed -- this is what PostgREST's wrapping
// transaction aborting mid-flight (a crash, a later statement failing)
// looks like from the database's point of view, and it is the scenario
// the plan's rollback gate exists to prove safe.
let raised = null
try {
  await c.query(
    `INSERT INTO public.split_sheet_parties (id, split_sheet_id, name, split_percentage) VALUES (gen_random_uuid(), $1, 'Overflow', 500)`,
    [SHEET] // violates split_percentage <= 100
  )
} catch (e) {
  raised = e.code
}
if (raised === '23514') ok('forced failure raised the expected CHECK violation (23514)')
else fail('forced failure did not raise as expected: ' + raised)

await c.query('ROLLBACK')

const after = await snapshot()
console.log('AFTER (post-rollback) ' + JSON.stringify(after))

if (JSON.stringify(after) === JSON.stringify(before)) {
  ok('ALL SIX participants reverted exactly to their pre-call state after rollback')
} else {
  fail('state after rollback does not match the pre-call snapshot:\n  before=' + JSON.stringify(before) + '\n  after =' + JSON.stringify(after))
}

await c.end()

if (failures > 0) {
  console.log(`\n${failures} failure(s).`)
  process.exit(1)
}
console.log('\nAll rollback probes passed.')
