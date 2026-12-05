# Codex prompt — 2026-12-05 — who may declare a provider request dead, and is the billing model carried correctly

Archived per the standing rule: verbatim, including the claims of mine it may need to correct.

Poses the open High from `CODEX-RESPONSE-261203b-completed-slice.md` (no auditable reconciliation
operation for an ambiguous provider claim), plus two things found while assembling it: a THIRD dead
end nobody has reported, and the fact that the billing question I had been treating as open was
already answered and live-verified in `.planning/FINANCIALS.md` back in July.

Paste the block below.

---

````
Please rule on one design question and audit one consistency claim for a music-rights product, and
answer in ONE fenced code block so I can copy it back whole. You reviewed this slice twice already
and found the Critical and the High that this question comes out of; the Critical is now fixed and
merged, and this is the High.

I am bringing you verified facts with file:line, gathered for this prompt rather than recalled. Where
I could not establish something I say so. Treat my enumerations of ABSENCE as the claims most likely
to be wrong: that is the error I make most in this codebase.

## THE DOMAIN, briefly

A "split sheet" records what share of a song each collaborator owns. Once the parties agree, the
initiator MINTS an e-signature envelope: a PDF goes to DocuSeal, which creates a signable submission.

`esign_mint_claims` is the single-row-per-subject mutex guarding that mint. Migration 255 (committed,
NOT APPLIED) adds a `claim_state` column admitting `'prepared'`, `'provider_in_flight'`,
`'legacy_provider_pending'` and NULL. `SPLIT_SHEET_RPC_WRITES` is false, so the legacy path runs in
production and the six new RPCs are dark.

## WHAT YOU ALREADY RULED, AND WHAT IT LEFT OPEN

Your Critical: `release_esign_mint_claim` deleted a claim whose DocuSeal outcome was unknown, so a
retry opened a second submission. Fixed, mutation-verified, merged. The fix deliberately makes
uncertain claims UNRESOLVABLE BY ANY AUTOMATIC PATH, which is what you asked for.

Your High, which I did not fix because it is not mine to decide: there is no auditable operation to
resolve such a claim. So the fix routes those cases to a human, and nobody has said which human, or
what they are allowed to assert, or what gets recorded.

## QUESTION 1, the one I actually need: who may declare a provider request dead, and in what shape?

### The states with no resolver

Verified by enumerating every `(claim_state, provider_request_id)` combination against every function
that can delete or transition a claim:

- `('provider_in_flight', NULL)` — reachable: `begin_provider_mint` committed, then `createRequest`
  threw ambiguously or the process died before `record_esign_mint_provider`. **No resolver exists.**
  `release_esign_mint_claim` refuses it, `complete_esign_mint_claim` (migration 216, NOT re-declared
  in 255) matches on `provider_request_id = p_provider_request_id` which is plain equality and so
  matches nothing against NULL for ANY argument, `prepare_mint` returns `reconcile` and writes
  nothing, and `finalize_void` never touches `esign_mint_claims`.
- `('provider_in_flight', non-NULL)` and `('legacy_provider_pending', non-NULL)` — resolvable only by
  `complete_esign_mint_claim` with that exact id, which DELETES the claim and records nothing.
- A THIRD dead end, which no review has reported and which I verified for this prompt:
  `esign_mint_claims.subject_id` is a bare `UUID NOT NULL` with **no foreign key** (216:12; only
  `actor_user_id` cascades). A `draft` split sheet is deletable
  (`app/api/split-sheets/[id]/route.ts` refuses only when `status !== 'draft'`), the fast lane mints
  from `draft`, and the sheet is not frozen until `finalize_mint`. So deleting a draft sheet inside
  the prepare→finalize window orphans its claim, and the orphan is unreachable by EVERY RPC:
  `prepare_mint` returns `not_found` and `claim_esign_mint` returns `not_eligible`, both BEFORE the
  claim row is ever read. Please sanity-check that one; if it holds it may deserve a FK or a
  cleanup path independently of the authority question.

### The role machinery that actually exists

I had believed staff access came from the `funun_staff` table. It does not, and the repo says so
explicitly: `089:55-56` states `funun_staff.staff_role` is a **DISPLAY COPY** of the authoritative
`auth.users.app_metadata.staff_role`, and the gate reads `app_metadata` only. `funun_staff` is a
directory mirror that must be dual-written.

- The gate is `requireStaff(allowed: StaffRole[])` in `lib/admin/gate.ts:40-55`. No DB read;
  `getStaffRoles` is pure over `app_metadata` (`lib/admin/staff-role.ts:117-135`), precedence
  `staff_roles[]` → legacy `staff_role` → `is_admin === true ⇒ 'leadership'`.
- Nine roles: `leadership, ae, bd, anr, it, legal, tms, accounting, marketing`
  (`lib/admin/staff-role.ts:50-71`). A bare `requireStaff()` defaults to `OPERATIONAL_STAFF_ROLES`,
  which is all nine EXCEPT `it`.
- Role granularity is real and server-enforced for `leadership`, `ae`, `bd`, `anr`, `tms`, `it`.
- **`legal`, `accounting` and `marketing` appear in NO allow-list anywhere** — defined as labels,
  enforced nowhere. That matters here: "who may write off a possibly-billed object" sounds like an
  accounting or legal decision, and both of those roles are decorative today. Granting the authority
  to one of them means making it load-bearing for the first time.
- `hasStaffRole(user, allowed)` is the correct capability predicate; `getStaffRole` returns the
  PRIMARY role and silently diverges for anyone holding two.

### The audit machinery that actually exists, and the choice it forces

There are two precedents in this repo and they are not equivalent. This is the part I most want your
ruling on, because picking the wrong one makes the audit trail decorative.

**`staff_audit_log`** (`089:59-67`: `actor_id`, `action`, `target_type`, `target_id`,
`changes JSONB`, `created_at`). It IS the repo's stated convention — `lib/staff/audit.ts:8-10` calls
itself *"the ONE write-through call every staff write invokes"* and 43 non-test files use it. But:
- **Nothing reads it.** Four total references in all TS: the one INSERT plus three prose comments. No
  SELECT, no page, no script.
- **It never blocks.** `lib/staff/audit.ts:38` returns `{ ok: !error }` and all 43 call sites discard
  it, per a stated decision to *"never fail the primary write on a log error"*. So the audit can
  silently not happen.
- **It is not append-only against the role that writes it.** `089:84` and `091:32` revoke from
  `authenticated`/`anon` and `PUBLIC`; neither touches `service_role`, and there is no guard trigger.
  The repo documents this exact trap elsewhere (`197:785-791`: a `REVOKE ... FROM PUBLIC` never
  touches a direct grant, proven in production where `service_role` still held UPDATE/DELETE).

**`workspace_audit_log`** (`182:207-224`) is the stronger one: genuinely append-only to every
application role via `197:824` plus guard triggers at `197:854-866` that raise unconditionally with
no superuser exemption, ten of its writes happen IN-TRANSACTION inside the RPCs themselves
(`198_workspace_transactional_rpcs.sql`), and it has a redacted read path built in the database.
`197:869` states its own bound honestly: *"APPEND-ONLY TO EVERY APPLICATION ROLE, not immutability."*

So: the convention is the weak one, and the strong one exists in the same repo.

### What I want from question 1

1. **Who.** Expressed as a `requireStaff([...])` allow-list over the nine real roles. If the right
   answer is a role that is currently decorative (`accounting`, `legal`), say so and say what else
   has to become true for that to be safe.
2. **What they may assert.** You previously suggested the decisions "provider confirmed absent",
   "provider confirmed archived/voided", "provider object adopted and recorded". Is that the right
   set? Is "adopted" safe to offer at all, given it means importing an external object Funūn never
   recorded the creation of?
3. **The shape.** A new `SECURITY INVOKER` RPC with CAS on `(claim_token, claim_state, provider id
   present/absent)`, matching the existing six? Or something else. Should it transition to a new
   terminal `claim_state` rather than deleting, so the decision survives?
4. **Which audit precedent**, and specifically: should the audit write be IN the same transaction as
   the resolution (the `workspace_audit_log` pattern) rather than a discarded best-effort call after
   it (the `staff_audit_log` pattern)? My instinct is that a write-off of a possibly-billed object
   must not be able to happen unrecorded, which argues for in-transaction and against the stated
   convention. Tell me if that is over-engineering.
5. **Evidence.** Should the operation REQUIRE the operator to supply what they checked (a DocuSeal
   submission id, or an explicit "no submission exists for this sheet" assertion), and should that be
   stored? Or is actor plus timestamp plus decision enough?
6. Whether any of this should block applying migration 255, or can follow it.

## QUESTION 2, which I had wrong and want audited rather than answered

I have been telling the owner the DocuSeal billing point was an open question for him. **It is not,
and it has not been since July.** `.planning/FINANCIALS.md:15` records the terms as
**$20/user/month plus $0.20 per COMPLETED document**, marked verified with the account upgraded to
Pro on 2026-07-20, and states that voided or archived-before-completion envelopes do NOT bill and
that a multi-party sheet is ONE completion regardless of signer count (a 5-writer sheet costs $0.20,
not $1.00). Two live test submissions back it, recorded at
`.planning/phases/17-split-sheet-esign/17-PROVIDER-VERIFICATION.md`: `9477115` (3-signer, the
one-completion claim) and `9477116` (the void test, the never-bills claim).

My error had a specific mechanism worth naming: I asserted "DocuSeal bills on send" in the prompt for
your previous review, you reasonably echoed it back as the governing domain statement, and I then
treated your echo as independent corroboration of my own claim. It was not. The repo had the verified
answer the whole time and I did not look.

So question 2 is an audit, not a decision:

1. Is the code consistent with bills-on-completion everywhere? The one `*** BILLS HERE ***` marker on
   the `createRequest` call is now corrected, and `VOIDED_ENVELOPES_COUNT_TOWARD_CAP = false`,
   `DOCUSEAL_PER_DOCUMENT_RATE_USD = 0.2` and the admin usage page's `completed_at` filter all encode
   the right model. Is there anything LEFT that still assumes bills-on-send, in code, SQL, tests or
   planning docs?
2. **Does the remedy I added actually hold?** My P9 fix, when `record_esign_mint_provider` fails
   after `createRequest` succeeded, retries once and then calls `archiveSubmission` on the orphan. The
   claim is that archiving makes it cost nothing because an archived submission stays `pending` and
   never reaches `completed`. That rests on the 9477116 observation from July. Is a one-time live
   observation from five months ago adequate ongoing evidence for a remedy that now runs
   automatically in an error path? What would make it durable — a probe, a webhook assertion,
   something else?
3. Is there a case where archiving is the WRONG remedy? For instance if a collaborator has somehow
   already received a signing link, or if the submission is the only record of something.
4. The vendor research (`.planning/research/esign-vendor-scale-comparison-2026-07-21.md`) says the
   $0.20 list price is un-negotiated and recommends an enterprise quote before scaling. That is a
   business action, not a code one — but is there anything the code should do NOW so that a later
   rate change is a one-line edit rather than a sweep? `DOCUSEAL_PER_DOCUMENT_RATE_USD` suggests
   somebody already thought about this; is it actually the single source?

## CONSTRAINTS ON YOUR ANSWER

Migration 255 is unapplied, so SQL changes are still free. The flag is false, so route changes are
dark except on the legacy path, which IS live. The repo is PUBLIC. Apply, activation and deploy are
owner-gated and nothing here authorises them.

Severity-tag each finding, and please say plainly when you are reasoning rather than reading, so I
know which of your claims to go measure.
````
