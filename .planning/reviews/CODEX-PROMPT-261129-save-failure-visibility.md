# CODEX PROMPT — 2026-11-29 — making save failures visible before C2a's triggers go live

Asked because slice C2a adds database triggers inside the artist's own transaction, and an audit
found the failure path is largely invisible today. Archived per the standing rule.

---

## HOW TO FORMAT YOUR ANSWER, READ THIS FIRST

Return your ENTIRE answer inside ONE single fenced code block so it can be copied in one action.

Previous answers arrived split into pieces because they contained triple-backtick fences, which
terminate the outer fence early. So, inside your single outer fence:

- Do NOT use triple backticks anywhere.
- Show SQL, code and file paths using FOUR-SPACE INDENTATION.
- Plain hyphens and simple text tables only.

One block. Nothing before it, nothing after it.

---

You are advising on **Funūn**, a music rights and sync-licensing product (Next.js 15, TypeScript,
Supabase/Postgres 17.6) at /Users/peterzora/Desktop/funun. The repository is PUBLIC.

## The risk, stated plainly

Phase 50.5 slice **C2a** adds database TRIGGERS to five tables — `tracks`, `split_sheets`,
`vault_documents`, `esign_envelopes`, `ai_entries`. Each calls a narrow `SECURITY DEFINER` enqueue
function **inside the artist's own transaction**, because the adopted architecture requires the
clearance invalidation to commit atomically with the evidence mutation.

**A trigger has no feature flag.** The moment migration 254 applies, it is live on all five
tables. A defect in that function therefore fails real artist writes, in production, with no
switch to turn it off.

That is tolerable only if a failed write is VISIBLE. An audit says it mostly is not.

## What the audit found, hand-verified where marked

### The two shapes of trigger defect

1. **It raises** — unqualified table reference under `SET search_path = ''` (42P01), a missing
   GRANT (42501), a constraint violation, a statement timeout. The artist's write aborts.
2. **It returns zero rows and does not raise** — the evidence role is `NOBYPASSRLS`, so a missing
   policy on a table the function reads returns NO ROWS rather than an error. This already
   happened once: migration 248's own comment at `:1261-1270` says *"every writer would report
   that the listing does not exist, the migration would apply cleanly, and the whole capture path
   would be dead on arrival."* Under C2a this means the artist's save SUCCEEDS and the
   invalidation is silently never written, so the song's clearance goes permanently stale while
   reading Rights ready.

### Client-side: the failure is not shown

VERIFIED BY HAND. `components/vault/MetadataStudio.tsx:232`, `saveTrack`:

    setSavingTrack(t.id)
    try {
      await fetch(`/api/vault/${projectId}/tracks/${t.id}`, { method: 'PATCH', ... })
      router.refresh()
    } finally {
      setSavingTrack(null)
    }

No `res` binding, so `res.ok` is never consulted. No catch. A 500 resolves rather than throwing.
The route returns `{ error: 'Request could not be completed.' }` at
`app/api/vault/[projectId]/tracks/[trackId]/route.ts:144`.

A correction I made and then had corrected: the typed values do NOT revert. `tracks` is client
state seeded once at `:133` with no prop-sync effect (verified: that is the only `useState` or
`useEffect` match in the file). So the artist keeps seeing their edit and believes it saved. The
component declares no error state for this path at all, so there is nowhere to render a failure.

Also `MetadataStudio.tsx:862`, `saveFieldToProfile`, which writes rights identity (IPI, PRO,
publisher, email, phone): it awaits an unchecked fetch then runs `setSavedState(... true)`
unconditionally, printing "Saved" over a write that returned 500. Its comment says "non-blocking
— silently ignore save failure."

### Server-side: four routes return ok over a write that did not happen

These are LIVE defects today, independent of C2a. Two verified by hand.

**`app/api/approve/[token]/route.ts:186` and `:192`** — VERIFIED. The party row flip at `:161-169`
is checked and succeeds. The sheet-status flip is not:

    await service.from('split_sheets')
      .update({ status: 'approved', all_approved_at: now })
      .eq('id', sheet.id)

Route returns `{ ok: true, status: 'approved' }`. `SplitApprovalView.tsx:493-497` checks `res.ok`
correctly and is useless, because it is handed a 200. **Irrecoverable:** the party is already
terminal, so `:154-157` returns 410 "This link has already been used" on any retry. The sheet
never leaves `pending_approval` and can never be minted for signature.

**`app/api/split-sheets/[id]/void/route.ts:119`** — the envelope write above it IS checked; the
sheet reset is not, and the response reports a `sheetStatus` never persisted. Envelope voided,
sheet stuck past the freeze boundary and read-only, retry 404s. Stranded.

**`.../mint-envelope/route.ts:511,514,517`** — five writes above are checked; these three are not,
and they are the ones that freeze the sheet. On failure a billed DocuSeal envelope exists and
signing emails are out while the artist can still edit parties and percentages under a live
signature request on a legal document. The route's comment claims "this ordering has no failure
window."

**`.../send-for-approval/route.ts:79,90`** — per-party token writes in a for-loop, no transaction,
unchecked; emails sent regardless from an in-memory map. A lost write means a real approval email
whose token exists nowhere in the database.

## What I want from you

1. **Is my sequencing right?** My instinct is that these must be fixed BEFORE 254 applies, because
   a trigger with no flag turns every one of them from unlikely into reachable. Argue the other
   side if there is one — is there a way to ship C2a safely over a blind failure path?

2. **What is the minimum credible fix for the CLIENT side?** A per-handler `res.ok` check is
   obvious but 344 `await fetch(` call sites exist across `components/` and `app/`. Is there a
   shared wrapper, a lint rule, or a typed fetch helper that makes the unchecked shape
   unwritable rather than merely fixed once? The repo has no such helper today.

3. **The server side is the worse half. What is the right pattern?** Sequential unchecked
   `await service.from(...).update(...)` calls that must all succeed. The repo has transactional
   RPC precedent at `supabase/migrations/198_workspace_transactional_rpcs.sql`. Should these
   become RPCs, or is a checked-and-rolled-back sequence sufficient? Note two of the four have
   already performed an irreversible external side effect (a billed envelope, sent emails) before
   the unchecked write.

4. **The irrecoverable cases need a recovery path, not just a fix.** Sheets may already be
   stranded in production. What should that look like, and should it be staff-operated or
   self-serve?

5. **Silent shape 2 — zero rows, no raise — is the one I am least able to defend against.** A
   probe that only tests refusals passes happily while it is live. What is the cheapest control
   that would catch "the trigger ran and resolved nothing" in production, continuously, rather
   than once at apply time?

6. **Is there a design that avoids the coupling entirely** while keeping the atomicity guarantee?
   I do not think there is — the invalidation must commit with the evidence or it can be lost —
   but if there is a shape I am missing, now is the time.

Be concrete and cite `file:line`. If you think C2a should proceed regardless, say so plainly.

---

Remember: ONE fenced block, four-space indentation, no triple backticks inside.
