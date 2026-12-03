// The FIVE ESCAPED refusal sites in public.split_sheet_finalize_void.
//
// Added 2026-12-03 after a mutation sweep over all 48 refusal sites in
// migration 255 replaced each `RETURN QUERY SELECT '<outcome>' ...; RETURN;`
// pair with `NULL; -- MUTANT` and found that for these five, the whole
// harness still exited 0. Every guard was present and correct; what was
// missing was a probe that would notice its removal. Void is how an artist
// WITHDRAWS a signature request DocuSeal has already billed for, so these
// refusals protect the exit itself -- a void that silently does nothing, or
// one that voids the wrong sheet's envelope, costs money and costs the
// artist their way out.
//
//   V-1  not_found, cause 1 -- the SHEET row does not exist (the first
//        guard in the function, after the sheet lock).
//   V-2  frozen -- an EXECUTED sheet is never withdrawn through this path.
//        The only one of the five whose disarm does real damage: the mutant
//        voids a signed envelope, flips its `billed` money column to FALSE,
//        and demotes an executed (immutable) sheet.
//   V-3  not_found, cause 2a -- the ENVELOPE id does not exist.
//   V-4  not_found, cause 2b -- the envelope EXISTS but belongs to a
//        DIFFERENT sheet. Same guard, different cause, and the one that
//        carries protected state worth naming: another sheet's billed
//        envelope must not be voidable by naming it from this sheet.
//   V-5  stale, site 1 -- the pre-write CAS check on the envelope's
//        observed status.
//   V-6  stale, site 2 -- the affected-row check AFTER the envelope UPDATE.
//
// WHY V-5 AND V-6 NEEDED INSTRUMENTATION, stated plainly rather than hidden
// behind two green lines. The two stale sites MASK EACH OTHER, and no
// assertion on this function's return row or on the rows it writes can tell
// them apart:
//
//   * Disarm site 1 (`IF v_envelope.status IS DISTINCT FROM
//     p_expected_envelope_status`) and the function falls through to the
//     UPDATE, whose own `AND status = p_expected_envelope_status` cannot
//     match -- that is the very mismatch site 1 just skipped -- so ROW_COUNT
//     is 0 and SITE 2 refuses instead, returning a byte-identical row and
//     mutating nothing.
//   * Disarm site 2 and, because site 1 already proved status = expected and
//     the row is held under FOR NO KEY UPDATE, the UPDATE always matches
//     exactly one row, so the check is unreachable in the ordinary case and
//     nothing observable changes.
//
// What DOES separate them is whether the UPDATE statement is ATTEMPTED. Site
// 1's whole job is to refuse BEFORE touching esign_envelopes; site 2's is to
// catch a write that was attempted and matched nothing. So:
//
//   * V-5 counts UPDATE statements against esign_envelopes with a temporary
//     statement-level AFTER UPDATE trigger (a statement-level trigger fires
//     once per statement even when zero rows match -- asserted here as the
//     instrument's own positive control, not assumed). Armed, a stale
//     expected-status call records ZERO attempts; the mutant records one.
//   * V-6 makes the UPDATE match one row and write nothing, with a temporary
//     BEFORE UPDATE ... FOR EACH ROW trigger returning NULL, scoped by a
//     WHEN clause to one envelope id. That is a real mechanism for
//     ROW_COUNT 0 under a held lock, not a contrivance -- a row-level
//     BEFORE trigger and an RLS UPDATE policy both produce it, which is why
//     the affected-row check exists. Armed, the call refuses with stale and
//     nothing moves; the mutant returns `ok` and `envelope_status 'voided'`
//     over an envelope that is still pending, and resets the sheet on the
//     strength of a write that never happened.
//
// Both temporary objects are created and dropped inside their own block,
// under try/finally, so a failure mid-block cannot leave a trigger on
// esign_envelopes for the probes that run after this file.
//
// V-1, V-3 and V-4 are, by contrast, distinguishable only by the IDENTITY of
// the outcome they return, because the guard that follows each of them also
// refuses (V-1 falls into `forbidden`, since an all-NULL sheet rowtype makes
// `initiator_user_id IS DISTINCT FROM p_actor_user_id` true; V-3 and V-4
// fall into `stale`, since an all-NULL envelope rowtype makes `v_envelope
// .status IS DISTINCT FROM p_expected_envelope_status` true -- and note the
// completed-envelope `frozen` guard between them is SKIPPED on that path,
// because `NULL = 'completed'` is NULL and PL/pgSQL does not take a NULL
// THEN branch). That makes them defence in depth rather than open holes, but
// the sweep's concern is a guard no probe notices being deleted silently,
// and these blocks answer it. Each one still asserts the full protected
// state alongside the outcome, and each is paired with a MUST-SUCCEED call
// on the same rows -- so a function that answered `not_found` to everything
// would fail here rather than pass.
import { Client } from 'pg'
import { randomUUID } from 'node:crypto'

const PGHOST = process.env.PGHOST ?? '/private/tmp/pgtest'
const PGPORT = Number(process.env.PGPORT ?? 54329)
const PGDATABASE = process.env.PGDATABASE ?? 'preC2aTest'

const c = new Client({ host: PGHOST, port: PGPORT, user: 'postgres', database: PGDATABASE })
await c.connect()

const INITIATOR = '11111111-1111-1111-1111-111111111111'
const COLLAB_A = 'aaaaaaaa-0000-0000-0000-000000000003'
const COLLAB_B = 'aaaaaaaa-0000-0000-0000-000000000004'

// Deliberately backdated by years, never a near-now value: the harness's
// standing lesson is that a before/after wall-clock comparison passes
// vacuously when two calls land inside the same now() tick. Nothing now()
// returns can coincide with these, in either direction, so "all_approved_at
// was not re-stamped" and "voided_at was not written" are real assertions.
const LONG_DEAD = '2020-01-01T00:00:00.000Z'

let failures = 0
function ok(msg) { console.log('OK    ' + msg) }
function fail(msg) { console.log('FAIL  ' + msg); failures++ }

// ─── Helpers ───────────────────────────────────────────────────────────

const createdSheets = []

async function newSheet(status = 'esign_pending', allApprovedAt = LONG_DEAD) {
  const { rows } = await c.query(
    `INSERT INTO public.split_sheets (initiator_user_id, song_name, status, all_approved_at)
     VALUES ($1,'Song',$2,$3) RETURNING id`,
    [INITIATOR, status, allApprovedAt]
  )
  createdSheets.push(rows[0].id)
  return rows[0].id
}

/** Every sheet this file creates gets at least one party, and every party it
 * creates is approved -- both so the three-branch reset has a defined answer
 * and so probe-invariant-sweep.mjs (which runs last, over the rows every
 * file leaves behind) never sees a sheet asserting consensus it does not
 * have. */
async function newApprovedParty(sheetId, collaboratorId, pct = 100) {
  const { rows } = await c.query(
    `INSERT INTO public.split_sheet_parties
       (split_sheet_id, collaborator_id, name, email, split_percentage, approval_status, approved_at)
     VALUES ($1,$2,'Party','p@example.com',$3,'approved',$4) RETURNING id`,
    [sheetId, collaboratorId, pct, LONG_DEAD]
  )
  return rows[0].id
}

/** billed = TRUE deliberately. It is the money column the admin e-sign
 * usage page counts, and this function's successful path writes it to
 * FALSE -- so a mutant that voids an envelope it should have refused shows
 * up here, not only in `status`. */
async function newEnvelope(sheetId, status = 'pending') {
  const { rows } = await c.query(
    `INSERT INTO public.esign_envelopes (split_sheet_id, status, billed, docuseal_submission_id)
     VALUES ($1,$2,TRUE,$3) RETURNING id`,
    [sheetId, status, 'sub-' + randomUUID().slice(0, 8)]
  )
  return rows[0].id
}

const voidCall = (sheetId, envelopeId, expected, actor = INITIATOR) =>
  c.query('SELECT * FROM public.split_sheet_finalize_void($1,$2,$3,$4)', [sheetId, actor, envelopeId, expected])
    .then(r => r.rows[0])

/** Every column of every row a refusal could move, for one sheet: the sheet
 * row, its party rows, its envelope rows, plus the global envelope count so
 * a refusal that INSERTED an envelope somewhere is caught too. */
async function captureState(sheetId) {
  const sheet = (await c.query('SELECT to_jsonb(t) AS row FROM public.split_sheets t WHERE t.id=$1', [sheetId])).rows[0]?.row ?? null
  const parties = (await c.query(
    `SELECT coalesce(jsonb_agg(to_jsonb(t) ORDER BY t.id), '[]'::jsonb) AS rows
       FROM public.split_sheet_parties t WHERE t.split_sheet_id=$1`, [sheetId])).rows[0].rows
  const envelopes = (await c.query(
    `SELECT coalesce(jsonb_agg(to_jsonb(t) ORDER BY t.id), '[]'::jsonb) AS rows
       FROM public.esign_envelopes t WHERE t.split_sheet_id=$1`, [sheetId])).rows[0].rows
  const envelopeCount = (await c.query('SELECT count(*)::int AS n FROM public.esign_envelopes')).rows[0].n
  const signerCount = (await c.query('SELECT count(*)::int AS n FROM public.esign_envelope_signers')).rows[0].n
  return { sheet, parties, envelopes, envelopeCount, signerCount }
}

async function envelopeJson(envelopeId) {
  const { rows } = await c.query('SELECT to_jsonb(t) AS row FROM public.esign_envelopes t WHERE t.id=$1', [envelopeId])
  return rows[0]?.row ?? null
}

/** Names every differing key, so a failure says WHAT moved rather than that
 * something did. */
function sameRow(label, what, before, after) {
  if (before === null && after === null) {
    ok(`${label}: the ${what} did not exist before the refusal and still does not`)
    return
  }
  if (before === null || after === null) {
    fail(`${label}: the ${what} vanished or appeared (before=${JSON.stringify(before)}, after=${JSON.stringify(after)})`)
    return
  }
  const keys = [...new Set([...Object.keys(before), ...Object.keys(after)])].sort()
  const moved = keys.filter(k => JSON.stringify(before[k]) !== JSON.stringify(after[k]))
  if (moved.length === 0) ok(`${label}: the ${what} is byte-identical across the refusal (all ${keys.length} columns)`)
  else fail(`${label}: the ${what} was mutated by a refusal -- ${moved.map(k => `${k}: ${JSON.stringify(before[k])} -> ${JSON.stringify(after[k])}`).join('; ')}`)
}

/** The whole captured state for one sheet, compared field by field. */
function sameState(label, before, after) {
  sameRow(label, 'sheet row', before.sheet, after.sheet)
  if (JSON.stringify(before.parties) === JSON.stringify(after.parties)) ok(`${label}: every party row is byte-identical across the refusal (${before.parties.length} row(s))`)
  else fail(`${label}: a party row was mutated by a refusal -- ${JSON.stringify(before.parties)} -> ${JSON.stringify(after.parties)}`)
  if (JSON.stringify(before.envelopes) === JSON.stringify(after.envelopes)) ok(`${label}: every envelope row of this sheet is byte-identical across the refusal (${before.envelopes.length} row(s))`)
  else fail(`${label}: an envelope row was mutated by a refusal -- ${JSON.stringify(before.envelopes)} -> ${JSON.stringify(after.envelopes)}`)
  if (before.envelopeCount === after.envelopeCount) ok(`${label}: the esign_envelopes table count is unchanged (${before.envelopeCount}) -- no envelope was minted by a refusal`)
  else fail(`${label}: the esign_envelopes count moved ${before.envelopeCount} -> ${after.envelopeCount}`)
  if (before.signerCount === after.signerCount) ok(`${label}: the esign_envelope_signers count is unchanged (${before.signerCount})`)
  else fail(`${label}: the esign_envelope_signers count moved ${before.signerCount} -> ${after.signerCount}`)
}

/** The refusal contract for the two guards that run BEFORE the envelope is
 * resolved: outcome exactly as named, and no envelope identity returned. */
function refusalRow(label, row, expectedOutcome, expectedSheetId, expectedSheetStatus) {
  if (row.outcome === expectedOutcome) ok(`${label}: outcome is exactly '${expectedOutcome}'`)
  else fail(`${label}: expected outcome '${expectedOutcome}', got ${JSON.stringify(row)}`)
  if (row.sheet_id === expectedSheetId) ok(`${label}: the returned sheet_id is ${expectedSheetId === null ? 'NULL' : 'the sheet under test'}`)
  else fail(`${label}: returned sheet_id ${row.sheet_id}, expected ${expectedSheetId}`)
  if (row.sheet_status === expectedSheetStatus) ok(`${label}: the returned sheet_status is ${expectedSheetStatus === null ? 'NULL' : `'${expectedSheetStatus}'`}`)
  else fail(`${label}: returned sheet_status ${row.sheet_status}, expected ${expectedSheetStatus}`)
  if (row.envelope_id === null && row.envelope_status === null) ok(`${label}: no envelope identity or status is returned -- the refusal happened before the envelope was resolved`)
  else fail(`${label}: the refusal returned an envelope (${row.envelope_id}, ${row.envelope_status}) it should not have resolved`)
}

// ─── V-1  not_found, cause 1: the sheet row does not exist ─────────────
//
// The phantom sheet id is paired with a REAL, pending, billed envelope
// belonging to a real sheet, so "nothing moved" is a claim about rows that
// exist and could have moved, not a vacuous one about an empty database.
{
  const label = 'V-1 (not_found: no such sheet)'
  const realSheet = await newSheet('esign_pending')
  await newApprovedParty(realSheet, COLLAB_A)
  const realEnvelope = await newEnvelope(realSheet)
  const phantomSheet = randomUUID()

  const before = await captureState(realSheet)
  const row = await voidCall(phantomSheet, realEnvelope, 'pending')
  const after = await captureState(realSheet)

  refusalRow(label, row, 'not_found', null, null)
  sameState(label, before, after)

  // MUST-SUCCEED PARTNER, on the same rows: the only thing wrong with the
  // refused call was the sheet id. Without this, every assertion above
  // would also hold for a function that refused everything.
  const succeeded = await voidCall(realSheet, realEnvelope, 'pending')
  if (succeeded.outcome === 'ok') ok(`${label} partner: the SAME envelope and actor, with the real sheet id, is accepted (outcome ok)`)
  else fail(`${label} partner: expected ok with the real sheet id, got ${JSON.stringify(succeeded)}`)
  const voided = await envelopeJson(realEnvelope)
  if (voided?.status === 'voided' && voided?.voided_at !== null && voided?.billed === false) ok(`${label} partner: the accepted call really voided the envelope (status voided, voided_at written, billed cleared) -- so the refusal above withheld a write that was otherwise available`)
  else fail(`${label} partner: the accepted call did not void the envelope: ${JSON.stringify(voided)}`)
}

// ─── V-2  frozen: an executed sheet is never withdrawn through this path ─
//
// The one disarm of the five that does real damage, so this block asserts
// the damage is absent rather than only that the outcome reads frozen: the
// mutant voids a signed envelope, writes its `billed` money column to
// FALSE, and demotes an immutable executed sheet to approved.
{
  const label = 'V-2 (frozen: executed sheet)'
  const sheet = await newSheet('executed')
  await newApprovedParty(sheet, COLLAB_A)
  const envelope = await newEnvelope(sheet, 'pending')

  const before = await captureState(sheet)
  const row = await voidCall(sheet, envelope, 'pending')
  const after = await captureState(sheet)

  refusalRow(label, row, 'frozen', sheet, 'executed')
  sameState(label, before, after)

  const env = await envelopeJson(envelope)
  if (env.status === 'pending') ok(`${label}: the envelope is still pending -- it was not voided`)
  else fail(`${label}: the envelope was voided despite the frozen refusal: status ${env.status}`)
  if (env.billed === true) ok(`${label}: the envelope's billed column still reads TRUE -- the refusal did not silently decrement the spend estimate`)
  else fail(`${label}: the envelope's billed column was written to ${JSON.stringify(env.billed)}`)
  if (env.voided_at === null) ok(`${label}: voided_at was never written`)
  else fail(`${label}: voided_at was written to ${env.voided_at}`)

  const sh = (await c.query('SELECT status, all_approved_at FROM public.split_sheets WHERE id=$1', [sheet])).rows[0]
  if (sh.status === 'executed') ok(`${label}: the sheet still reads executed -- an executed sheet was not demoted`)
  else fail(`${label}: the executed sheet was reset to '${sh.status}'`)
  if (new Date(sh.all_approved_at).toISOString() === LONG_DEAD) ok(`${label}: all_approved_at still holds its deliberately backdated value (${LONG_DEAD}) -- not cleared, and not re-stamped to now()`)
  else fail(`${label}: all_approved_at moved to ${JSON.stringify(sh.all_approved_at)}`)

  // MUST-SUCCEED PARTNER: the identical shape at esign_pending instead of
  // executed is accepted, which proves the refusal was about the sheet's
  // executed status and not about anything else in this setup.
  const live = await newSheet('esign_pending')
  await newApprovedParty(live, COLLAB_A)
  const liveEnvelope = await newEnvelope(live, 'pending')
  const accepted = await voidCall(live, liveEnvelope, 'pending')
  if (accepted.outcome === 'ok' && accepted.sheet_status === 'approved') ok(`${label} partner: the same setup on an esign_pending sheet is accepted and returns the sheet to approved`)
  else fail(`${label} partner: expected ok/approved on a non-executed sheet, got ${JSON.stringify(accepted)}`)
}

// ─── V-3  not_found, cause 2a: the envelope id does not exist ──────────
{
  const label = 'V-3 (not_found: no such envelope)'
  const sheet = await newSheet('esign_pending')
  await newApprovedParty(sheet, COLLAB_A)
  const phantomEnvelope = randomUUID()

  const before = await captureState(sheet)
  const row = await voidCall(sheet, phantomEnvelope, 'pending')
  const after = await captureState(sheet)

  // This guard runs AFTER the sheet is resolved, so unlike V-1 it returns
  // the sheet's identity and status -- and must still return no envelope.
  refusalRow(label, row, 'not_found', sheet, 'esign_pending')
  sameState(label, before, after)

  if ((await envelopeJson(phantomEnvelope)) === null) ok(`${label}: no envelope row was conjured at the named id`)
  else fail(`${label}: an envelope row now exists at the phantom id ${phantomEnvelope}`)

  // MUST-SUCCEED PARTNER: the same sheet and actor, with a real envelope.
  const realEnvelope = await newEnvelope(sheet, 'pending')
  const accepted = await voidCall(sheet, realEnvelope, 'pending')
  if (accepted.outcome === 'ok') ok(`${label} partner: the same sheet and actor, naming a real envelope, is accepted`)
  else fail(`${label} partner: expected ok with a real envelope, got ${JSON.stringify(accepted)}`)
}

// ─── V-4  not_found, cause 2b: the envelope belongs to ANOTHER sheet ───
//
// The cause with protected state worth naming: the envelope lookup is
// filtered `AND split_sheet_id = v_sheet.id`, so naming another sheet's
// billed envelope from this sheet must refuse and must leave that other
// sheet's envelope alone.
{
  const label = 'V-4 (not_found: envelope belongs to another sheet)'
  const sheetA = await newSheet('esign_pending')
  await newApprovedParty(sheetA, COLLAB_A)
  const envelopeA = await newEnvelope(sheetA, 'pending')

  const sheetB = await newSheet('esign_pending')
  await newApprovedParty(sheetB, COLLAB_B)
  const envelopeB = await newEnvelope(sheetB, 'pending')

  const beforeA = await captureState(sheetA)
  const beforeB = await captureState(sheetB)
  const row = await voidCall(sheetA, envelopeB, 'pending')
  const afterA = await captureState(sheetA)
  const afterB = await captureState(sheetB)

  refusalRow(label, row, 'not_found', sheetA, 'esign_pending')
  sameState(label + ' [sheet A, the one named]', beforeA, afterA)
  sameState(label + ' [sheet B, the envelope owner]', beforeB, afterB)

  const envB = await envelopeJson(envelopeB)
  if (envB.status === 'pending' && envB.voided_at === null && envB.billed === true) ok(`${label}: sheet B's billed envelope was not voided by a call naming sheet A`)
  else fail(`${label}: sheet B's envelope was mutated by a call naming sheet A: ${JSON.stringify(envB)}`)
  const envA = await envelopeJson(envelopeA)
  if (envA.status === 'pending' && envA.voided_at === null) ok(`${label}: sheet A's own envelope was not voided either -- the function did not substitute the sheet's envelope for the one named`)
  else fail(`${label}: sheet A's envelope was voided in place of the named one: ${JSON.stringify(envA)}`)

  // MUST-SUCCEED PARTNER: envelope B was voidable all along -- from sheet B.
  const accepted = await voidCall(sheetB, envelopeB, 'pending')
  if (accepted.outcome === 'ok' && accepted.envelope_id === envelopeB) ok(`${label} partner: the same envelope, named from the sheet that owns it, is accepted -- so the refusal was specifically the cross-sheet mismatch`)
  else fail(`${label} partner: expected ok naming envelope B from sheet B, got ${JSON.stringify(accepted)}`)
}

// ─── V-5  stale, site 1: the pre-write CAS refuses BEFORE any write ────
//
// See the long note at the top of this file. The distinguishing observable
// is that NO UPDATE statement is issued against esign_envelopes at all,
// counted by a temporary statement-level trigger. The instrument's own
// positive control (a zero-match UPDATE still records an attempt) is
// asserted here rather than assumed, because the whole block is worthless
// if the counter can read zero for the wrong reason.
{
  const label = 'V-5 (stale: pre-write CAS, no write attempted)'
  const sheet = await newSheet('esign_pending')
  await newApprovedParty(sheet, COLLAB_A)
  const envelope = await newEnvelope(sheet, 'pending')

  try {
    await c.query(`CREATE TABLE public._fv_update_attempts (id serial PRIMARY KEY, at timestamptz DEFAULT now())`)
    await c.query(`
      CREATE FUNCTION public._fv_record_update_attempt() RETURNS TRIGGER
      LANGUAGE plpgsql AS $f$
      BEGIN
        INSERT INTO public._fv_update_attempts DEFAULT VALUES;
        RETURN NULL;
      END $f$`)
    await c.query(`
      CREATE TRIGGER _fv_count_update_statements
        AFTER UPDATE ON public.esign_envelopes
        FOR EACH STATEMENT EXECUTE FUNCTION public._fv_record_update_attempt()`)

    const attempts = async () => (await c.query('SELECT count(*)::int AS n FROM public._fv_update_attempts')).rows[0].n
    const reset = () => c.query('DELETE FROM public._fv_update_attempts')

    // INSTRUMENT POSITIVE CONTROL: a statement-level AFTER UPDATE trigger
    // must fire even when the statement matches zero rows, or "zero
    // attempts" below would mean nothing.
    await reset()
    const probeUpdate = await c.query(`UPDATE public.esign_envelopes SET status='voided' WHERE id=$1`, [randomUUID()])
    const controlAttempts = await attempts()
    if (probeUpdate.rowCount === 0 && controlAttempts === 1) ok(`${label}: instrument control -- a zero-match UPDATE on esign_envelopes still records exactly one attempt, so a count of zero means no statement was issued`)
    else fail(`${label}: instrument control failed (rowCount ${probeUpdate.rowCount}, attempts ${controlAttempts}) -- the attempt counter cannot be trusted`)

    const before = await captureState(sheet)
    await reset()
    const row = await voidCall(sheet, envelope, 'completing') // the envelope is actually 'pending'
    const staleAttempts = await attempts()
    const after = await captureState(sheet)

    if (row.outcome === 'stale') ok(`${label}: outcome is exactly 'stale'`)
    else fail(`${label}: expected stale, got ${JSON.stringify(row)}`)
    if (row.envelope_id === envelope && row.envelope_status === 'pending') ok(`${label}: the refusal reports the envelope's TRUE current status ('pending'), not the status the caller claimed`)
    else fail(`${label}: the refusal misreported the envelope: ${JSON.stringify(row)}`)
    if (staleAttempts === 0) ok(`${label}: ZERO UPDATE statements were issued against esign_envelopes -- the guard refused before attempting the write`)
    else fail(`${label}: ${staleAttempts} UPDATE statement(s) were issued against esign_envelopes despite the stale pre-check; the pre-write guard did not refuse`)
    sameState(label, before, after)

    // MUST-SUCCEED PARTNER: the correct expected status is accepted, and
    // issues exactly ONE update statement. This is what proves the counter
    // is not stuck at zero.
    await reset()
    const accepted = await voidCall(sheet, envelope, 'pending')
    const okAttempts = await attempts()
    if (accepted.outcome === 'ok') ok(`${label} partner: the correct expected envelope status is accepted`)
    else fail(`${label} partner: expected ok, got ${JSON.stringify(accepted)}`)
    if (okAttempts === 1) ok(`${label} partner: exactly one UPDATE statement was issued on the accepted path -- the counter is live, not stuck at zero`)
    else fail(`${label} partner: expected exactly 1 UPDATE statement on the accepted path, counted ${okAttempts}`)
    const env = await envelopeJson(envelope)
    if (env.status === 'voided' && env.billed === false) ok(`${label} partner: the accepted call really voided the envelope -- so the refusal above withheld an available write`)
    else fail(`${label} partner: the accepted call did not void the envelope: ${JSON.stringify(env)}`)
  } finally {
    // Dropped in finally so a failure above cannot leave a trigger on
    // esign_envelopes for the probe files that run after this one.
    await c.query(`DROP TRIGGER IF EXISTS _fv_count_update_statements ON public.esign_envelopes`)
    await c.query(`DROP FUNCTION IF EXISTS public._fv_record_update_attempt()`)
    await c.query(`DROP TABLE IF EXISTS public._fv_update_attempts`)
  }
  const leftover = (await c.query(`SELECT count(*)::int AS n FROM pg_catalog.pg_trigger WHERE tgname = '_fv_count_update_statements' AND NOT tgisinternal`)).rows[0].n
  if (leftover === 0) ok(`${label}: the temporary statement-level trigger is gone -- nothing is left on esign_envelopes for later probes`)
  else fail(`${label}: the temporary statement-level trigger is still installed on esign_envelopes`)
}

// ─── V-6  stale, site 2: the affected-row check after the UPDATE ───────
//
// A row-level BEFORE UPDATE trigger returning NULL makes the UPDATE match
// the row and write nothing, which is exactly the ROW_COUNT 0 the
// affected-row check exists to catch (an RLS UPDATE policy produces the
// same shape). Scoped by a WHEN clause to this one envelope id, so even a
// mid-block failure could not affect another probe's rows -- and dropped in
// finally regardless.
{
  const label = 'V-6 (stale: UPDATE matched nothing)'
  const sheet = await newSheet('esign_pending')
  await newApprovedParty(sheet, COLLAB_A)
  const envelope = await newEnvelope(sheet, 'pending')

  try {
    await c.query(`
      CREATE FUNCTION public._fv_suppress_envelope_update() RETURNS TRIGGER
      LANGUAGE plpgsql AS $f$
      BEGIN
        RETURN NULL;  -- skip the row: the UPDATE matches it and writes nothing
      END $f$`)
    // A trigger's WHEN clause has no parameter form, so the id is
    // interpolated -- and re-validated as a UUID first even though it came
    // straight back from gen_random_uuid(), because "it cannot be anything
    // else" is the assumption this repo has been burned by. Nothing
    // environment- or caller-sourced reaches this string.
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(envelope)) {
      throw new Error('V-6: refusing to interpolate a non-UUID envelope id: ' + envelope)
    }
    await c.query(
      `CREATE TRIGGER _fv_suppress_one_envelope
         BEFORE UPDATE ON public.esign_envelopes
         FOR EACH ROW WHEN (OLD.id = '` + envelope + `'::uuid)
         EXECUTE FUNCTION public._fv_suppress_envelope_update()`
    )

    const before = await captureState(sheet)
    const row = await voidCall(sheet, envelope, 'pending') // the expected status is CORRECT here
    const after = await captureState(sheet)

    if (row.outcome === 'stale') ok(`${label}: outcome is exactly 'stale' when the envelope UPDATE matched zero rows`)
    else fail(`${label}: expected stale when the UPDATE wrote nothing, got ${JSON.stringify(row)} -- a void that wrote nothing was reported as success`)
    if (row.envelope_status === 'pending') ok(`${label}: the refusal reports the envelope as still 'pending', not as 'voided'`)
    else fail(`${label}: the refusal claimed envelope_status '${row.envelope_status}' over a row that was never written`)

    // The two halves of "NOTHING moved" the assignment asks for explicitly.
    const env = await envelopeJson(envelope)
    if (env.status === 'pending' && env.voided_at === null && env.billed === true) ok(`${label}: the envelope status is UNCHANGED -- still pending, voided_at unwritten, billed still TRUE`)
    else fail(`${label}: the envelope moved despite the CAS loss: ${JSON.stringify(env)}`)
    const sh = (await c.query('SELECT status, all_approved_at FROM public.split_sheets WHERE id=$1', [sheet])).rows[0]
    if (sh.status === 'esign_pending') ok(`${label}: the sheet status is UNCHANGED -- still esign_pending, not reset on the strength of a write that never happened`)
    else fail(`${label}: the sheet was reset to '${sh.status}' after an envelope UPDATE that wrote nothing`)
    if (new Date(sh.all_approved_at).toISOString() === LONG_DEAD) ok(`${label}: all_approved_at still holds its backdated value -- neither cleared nor re-stamped`)
    else fail(`${label}: all_approved_at moved to ${JSON.stringify(sh.all_approved_at)}`)
    sameState(label, before, after)
  } finally {
    await c.query(`DROP TRIGGER IF EXISTS _fv_suppress_one_envelope ON public.esign_envelopes`)
    await c.query(`DROP FUNCTION IF EXISTS public._fv_suppress_envelope_update()`)
  }

  const leftover = (await c.query(`SELECT count(*)::int AS n FROM pg_catalog.pg_trigger WHERE tgname = '_fv_suppress_one_envelope' AND NOT tgisinternal`)).rows[0].n
  if (leftover === 0) ok(`${label}: the temporary row-level suppression trigger is gone`)
  else fail(`${label}: the temporary row-level suppression trigger is still installed on esign_envelopes`)

  // MUST-SUCCEED PARTNER, after the suppression is gone: the identical call
  // now succeeds. Without this the block could not tell "the guard caught a
  // suppressed write" from "this call was refused for some other reason".
  const accepted = await voidCall(sheet, envelope, 'pending')
  if (accepted.outcome === 'ok' && accepted.sheet_status === 'approved' && accepted.envelope_status === 'voided') ok(`${label} partner: with the suppression trigger dropped, the identical call is accepted (sheet returns to approved, envelope voided)`)
  else fail(`${label} partner: expected ok once the suppression was dropped, got ${JSON.stringify(accepted)}`)
  const env = await envelopeJson(envelope)
  if (env.status === 'voided' && env.voided_at !== null && env.billed === false) ok(`${label} partner: the accepted call wrote the void for real -- so the refusal above was the suppressed write and nothing else`)
  else fail(`${label} partner: the accepted call did not void the envelope: ${JSON.stringify(env)}`)
}

// ─── Final sweep over everything this file created ─────────────────────
//
// Cheap, and it catches a cross-block mistake no single block above would:
// exactly one of the sheets this file created may still read 'executed'
// (V-2's), and none may read 'countered' (no block here counters anything,
// so a countered sheet would mean a refusal rewrote a party row).
{
  const { rows } = await c.query(
    `SELECT status, count(*)::int AS n FROM public.split_sheets
      WHERE id = ANY($1::uuid[]) GROUP BY status ORDER BY status`,
    [createdSheets]
  )
  const byStatus = Object.fromEntries(rows.map(r => [r.status, r.n]))
  if (byStatus.executed === 1) ok(`final sweep: exactly one sheet still reads executed -- V-2's, which no refusal demoted`)
  else fail(`final sweep: ${byStatus.executed ?? 0} sheets read executed, expected exactly 1 (V-2's)`)
  if (!byStatus.countered) ok('final sweep: no sheet this file created reads countered -- no refusal rewrote a party row')
  else fail(`final sweep: ${byStatus.countered} sheet(s) read countered; nothing in this file counters anything`)
  const orphanApproved = (await c.query(
    `SELECT count(*)::int AS n FROM public.split_sheets s
      WHERE s.id = ANY($1::uuid[]) AND s.all_approved_at IS NOT NULL
        AND EXISTS (SELECT 1 FROM public.split_sheet_parties p WHERE p.split_sheet_id = s.id AND p.approval_status <> 'approved')`,
    [createdSheets]
  )).rows[0].n
  if (orphanApproved === 0) ok('final sweep: no sheet this file created asserts consensus it does not have')
  else fail(`final sweep: ${orphanApproved} sheet(s) violate the all_approved_at invariant`)
}

await c.end()

if (failures > 0) {
  console.log(`\n${failures} failure(s).`)
  process.exit(1)
}
console.log('\nAll finalize_void guard probes passed.')
