import { NextResponse } from 'next/server'
import { createApiClient, createServiceClient } from '@/lib/supabase/server'
import { buildVoidReset } from '@/lib/split-sheets/envelopes'
import { docusealProvider } from '@/lib/esign/docuseal'

// ─── POST /api/split-sheets/[id]/void ─────────────────────────────────
// ANY party's objection voids a minted envelope before all signatures
// land (P17-02, ESIGN-05) — not just the initiator's. A collaborator who
// reads the document and disagrees must be able to stop it; requiring
// them to ask the sender to withdraw it would put the objecting party at
// the mercy of the person they are objecting to.
//
// The DocuSeal submission is ARCHIVED (DELETE /submissions/{id}), which
// leaves it at status `pending` and never `completed` — so it never bills
// (provider gate, submission 9477116). Funūn's own envelope row is marked
// 'voided' with voided_at and is NEVER deleted: the attempt is audit
// history (T-17-18). Re-consensus mints a brand-new row.

type PartyRow = {
  id: string
  user_id: string | null
  approval_status: string | null
}

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  // ── 1. Auth gate ───────────────────────────────────────────────────
  const apiClient = await createApiClient()
  const {
    data: { user },
  } = await apiClient.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { id } = await params

  // ── 2. Load via the SESSION client ─────────────────────────────────
  // RLS (migration 018) already scopes this to the initiator and named
  // parties, but authorization is re-checked explicitly below rather than
  // inferred from "the read succeeded".
  const { data: sheet, error: sheetError } = await apiClient
    .from('split_sheets')
    .select('id, status, initiator_user_id, split_sheet_parties(id, user_id, approval_status)')
    .eq('id', id)
    .maybeSingle()

  if (sheetError || !sheet) {
    return NextResponse.json({ error: 'Not found or not authorized' }, { status: 404 })
  }

  const parties = (sheet.split_sheet_parties ?? []) as PartyRow[]
  const isInitiator = sheet.initiator_user_id === user.id
  const isParty = parties.some(p => p.user_id === user.id)

  if (!isInitiator && !isParty) {
    return NextResponse.json({ error: 'Not found or not authorized' }, { status: 404 })
  }

  // A fully executed document is immutable (lib/split-sheets/lifecycle.ts)
  // and is never withdrawn through this route.
  if (sheet.status === 'executed') {
    return NextResponse.json(
      { error: 'This split sheet is fully executed and can no longer be withdrawn.' },
      { status: 409 }
    )
  }

  // THE ENVELOPE IS THE AUTHORITY, NOT THE SHEET'S STATUS. This used to
  // refuse anything but 'esign_pending', which assumed the two always
  // agree. They do not: mint-envelope's own sheet-status write was
  // unchecked, so a sheet can hold a LIVE, billed envelope while still
  // reading 'approved' or 'draft' — and this gate then locked those sheets
  // out of the only route that can withdraw it, with signing emails already
  // out. The lookup below decides whether there is anything to void.

  const service = createServiceClient()

  // The sheet returns to 'countered' when any party has an outstanding
  // counter-proposal to resolve, otherwise to 'pending_approval'.
  const hasCounter = parties.some(p => p.approval_status === 'countered')

  // ── 3. The live envelope — most recent pending attempt ─────────────
  const { data: envelope, error: envelopeError } = await service
    .from('esign_envelopes')
    .select('id, docuseal_submission_id, status')
    .eq('split_sheet_id', id)
    .eq('status', 'pending')
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (envelopeError) {
    return NextResponse.json({ error: 'Request could not be completed.' }, { status: 500 })
  }

  // ── 3b. Finish an interrupted void (recovery) ──────────────────────
  // No pending envelope, yet the sheet is still frozen: the envelope was
  // voided and the sheet reset that follows it never landed. That write
  // used to be unchecked AND its unpersisted result was reported back as
  // `sheetStatus`, which stranded the sheet completely — frozen read-only
  // by assertEditable(), refused by the lookup above on every retry, so
  // neither editable nor signable with no way out. Re-applying the reset is
  // idempotent, and it is the whole recovery.
  if (!envelope) {
    if (sheet.status !== 'esign_pending') {
      return NextResponse.json({ error: 'No pending envelope to void' }, { status: 404 })
    }

    // NOTHING MAY BE LIVE. 'completing' is a real status (migration 124's
    // completion claim) and 'completed' means the document is executed. The
    // pending lookup above does not see either, so without this check a
    // sheet whose envelope was mid-completion would take the resume path
    // and walk a real signature back to an editable draft. Reached when an
    // earlier attempt was voided and the re-mint is now completing.
    const { data: liveEnvelope, error: liveLookupError } = await service
      .from('esign_envelopes')
      .select('id, status')
      .eq('split_sheet_id', id)
      .in('status', ['completing', 'completed'])
      .limit(1)
      .maybeSingle()

    if (liveLookupError) {
      return NextResponse.json({ error: 'Request could not be completed.' }, { status: 500 })
    }
    if (liveEnvelope) {
      return NextResponse.json(
        { error: 'This signature request is being completed. Refresh in a moment.' },
        { status: 409 }
      )
    }

    const { data: voidedEnvelope, error: voidedLookupError } = await service
      .from('esign_envelopes')
      .select('id')
      .eq('split_sheet_id', id)
      .eq('status', 'voided')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()

    if (voidedLookupError) {
      return NextResponse.json({ error: 'Request could not be completed.' }, { status: 500 })
    }
    if (!voidedEnvelope) {
      return NextResponse.json({ error: 'No pending envelope to void' }, { status: 404 })
    }

    const resumeReset = buildVoidReset(new Date().toISOString(), hasCounter)
    const { error: resumeError } = await service
      .from('split_sheets')
      .update(resumeReset.sheetUpdate)
      .eq('id', id)

    if (resumeError) {
      return NextResponse.json({ error: 'Request could not be completed.' }, { status: 500 })
    }

    return NextResponse.json({
      ok: true,
      envelopeId: voidedEnvelope.id,
      envelopeStatus: 'voided',
      sheetStatus: resumeReset.sheetUpdate.status,
      voidedBy: isInitiator ? 'initiator' : 'party',
      // This call finished a void that an earlier attempt had left halfway.
      resumed: true,
    })
  }

  // ── 4. Archive at the provider ─────────────────────────────────────
  // Attempted before the local writes so a provider failure leaves the
  // sheet untouched rather than showing a party a voided sheet whose
  // signing form is still live and signable.
  if (envelope.docuseal_submission_id) {
    try {
      await docusealProvider.archiveSubmission(String(envelope.docuseal_submission_id))
    } catch (e) {
      return NextResponse.json(
        {
          error: 'Could not withdraw the signature request.',
        },
        { status: 502 }
      )
    }
  }

  // ── 5. Apply the void reset (P17-02) ───────────────────────────────
  const reset = buildVoidReset(new Date().toISOString(), hasCounter)

  const { error: voidError } = await service
    .from('esign_envelopes')
    // Marked voided, never deleted — the attempt is audit history.
    .update({ ...reset.envelopeUpdate, billed: false })
    .eq('id', envelope.id)

  if (voidError) {
    return NextResponse.json(
      { error: "Request could not be completed." },
      { status: 500 }
    )
  }

  // CHECKED. The response below reports `sheetStatus` from reset.sheetUpdate
  // — the value this write was supposed to persist — so an unchecked failure
  // here told the caller the sheet had been reset when it had not.
  const { error: sheetResetError } = await service
    .from('split_sheets')
    .update(reset.sheetUpdate)
    .eq('id', id)

  if (sheetResetError) {
    // The envelope is withdrawn at the provider and marked voided; only the
    // sheet's own reset did not land. Reported as a failure rather than as a
    // status that was never written, and a retry takes the resume path at
    // step 3b and finishes it.
    return NextResponse.json({ error: 'Request could not be completed.' }, { status: 500 })
  }

  return NextResponse.json({
    ok: true,
    envelopeId: envelope.id,
    envelopeStatus: reset.envelopeUpdate.status,
    sheetStatus: reset.sheetUpdate.status,
    voidedBy: isInitiator ? 'initiator' : 'party',
  })
}
