# Codex response — revision 7 review (seventh round)

**Received:** 2026-11-21 · **Prompt:** `CODEX-PROMPT-261120-phase-50.5-rev7-review.md` (`cc575f45`)
**Reviewed:** revision 7 + the split, commits `a87ec0d5`, `9b29a201`, `403d87a0`, `2c6db062`

**Verdict:** revision 7 **DO NOT EXECUTE** (seventh consecutive). **243 may not be written** — and
this round the answer changed shape: the number itself is now judged unsafe.

**THE REVERSAL, which changes work rather than just wording.** Last round Codex said *"Keep 243 only
if still free after that check."* It is free, and I kept it on that guidance, arguing replay safety.
This round: **"False as an execution conclusion. It is absent as a file on the inspected refs, but
it is chronologically behind 244-247 and therefore unsafe."** Supabase applies missing migrations in
identifier order and treats divergence as a history problem, so incremental production order would
differ from a clean reset and could need `--include-all` or migration repair. **New allocation: 248
expand, 249 S5d, 250 contract.**

**Four of its stale-reference findings verified in source before archiving, all real:**

1. **`.planning/ROADMAP.md:3919` and `:3981-3982`** still assign S5d to 244 and call 243/244/245
   taken. I corrected the plan and the slice sequence in revision 7 and **never touched ROADMAP**.
2. **`50.5-01-PLAN.md:311` and `:326`** — Task 1's own text still says *"243 and 245 belong to this
   phase alone; S5d takes 244"*, and `:326` is an **automated check that would now enforce the stale
   allocation**. A verification asserting the wrong answer is worse than none.
3. **`50.5-02-PLAN.md:476,488`** — Task 15 prose still says "245". My global replace only caught
   `245_crate_song_contract`, not the bare number.
4. **D-20 says `regressing_assessment_id`; the plan says `triggering_assessment_id`.** Terminology
   drift I introduced between the decision record and the plan in the same session.

**One claim I checked hard because it looked wrong, and it is right.** Codex says migration 247 is
called from `app/api/webhooks/stripe/route.ts`. No caller exists **on this branch** — but
`origin/main`'s copy of that route calls `reset_license_checkout` at line 169, and line 41 of that
same file records *"migration 247, not applied until the owner…"*. So: the caller is real, our
branch's copy predates it, and **main's own code says 247 is not applied yet**, which partially
answers the applied-ceiling question I had flagged as owner-only. It still needs
`supabase migration list --remote` to confirm the rest.

**A4 answered, and my enforcement was half a control.** A `SECURITY DEFINER` function *can* be a
table's sole writer, but only with seven explicit conditions — chiefly that the table and function
are owned by a trusted **non-login migration owner that is not `service_role`**, with no DDL or
ownership path for `service_role`, and negative probes proving direct `service_role` writes fail.
And the unconditional trigger stops `service_role` **only if `service_role` is not the owner or a
superuser**: role separation is part of the enforcement boundary, not an aside. My version asserted
the guarantee and omitted the conditions that make it true — the same shape as revision 6's
"unrepresentable", which is exactly why I asked for A4 to be attacked first.

**Three new freeze defects I had not seen:** no immutable manifest **aggregate identity**, so a
repeated freeze call can append a second "frozen" set; an **approval race** between the freeze
check and a concurrent approval insert; and **forkable approval chains**, since same-artifact
supersession does not stop two rows superseding one predecessor (needs `UNIQUE
(supersedes_approval_id)` plus an atomic current-approval pointer).

**A3: insert identity is closed, deletion is not.** The four-FK row is accepted as closing the
cross-song insert path, subject to validated constraints — but every parent FK needs
`ON DELETE RESTRICT`/`NO ACTION`, or deleting a request, artifact or approval erases frozen
evidence.

**D-20's product decision is accepted; my contract for it was not.** Release is a mutable UPDATE to
the hold row while D-20 calls release an immutable attributable act — a contradiction inside my own
work. Release also does not clearly create execution authority, stacked holds are undefined, and the
lock ordering is unspecified.

**`files_modified` is still judged incomplete**, and the excluded-comment convention is called
disclosure rather than resolution: *"Comments are not a substitute for complete scope."* Missing
items include every colocated test file, `app/api/webhooks/stripe/route.ts`, and the exact
Codex-owned routes Tasks 6 and 13 require. Prescription: complete the lists with collision
sequencing, **or split the blocked integrations into their own dependent plan** and have the current
plans stop before them.

**Twelve-item closure:** 4 closed (canonical identity, lifecycle/orphan fencing, hashing boundary,
write-freeze discipline), 2 partial (manifest insert identity, approval supersession), 6 open.
Fifteen executable blockers listed, and a twelve-item minimal correction list for revision 8.

**Encoding note:** the title arrived with UTF-8 mojibake from the paste (`FUN≈™N`), normalized to
`FUNŪN`. No other content altered.

**Response as received, verbatim, below.**

---

# FUNŪN PHASE 50.5 — REVISION 7 REVIEW

## Verdict: DO NOT EXECUTE

Revision 7 materially improves the design, and both split plans now pass GSD structure and frontmatter validation. The canonical `crate_song_id` ownership decision is settled, the manifest row's four-way identity binding is substantially stronger, and no application code was changed.

Execution is still unsafe. The blockers are migration ordering, incomplete freeze/approval concurrency, an incomplete D-20 release/reauthorization contract, missing assessment identity constraints, and `files_modified` declarations that do not cover the work the plans require.

## Q1. Is the migration ledger clean?

**No.**

Keeping `243_crate_song_expand.sql` after migrations 244–247 exist on `origin/main` is not a clean migration sequence. Supabase compares local migration identifiers with `supabase_migrations.schema_migrations`, applies missing migrations in identifier order, and treats divergence as a history problem. Its team guidance explicitly says migrations are applied in timestamp order. See [Supabase database migrations](https://supabase.com/docs/guides/deployment/database-migrations) and [Supabase migration-list documentation](https://supabase.com/docs/reference/cli/supabase-migration-list).

Even if migration 243's SQL happens to commute with 244–247, incremental production order would differ from a clean reset, and deployment could require exceptional `--include-all` or migration-repair handling.

Use a monotonic allocation after the current ceiling:

- `248_crate_song_expand.sql`
- `249_s5d_...sql`
- `250_crate_song_contract.sql`

Then update every plan, rollback instruction, sequence table, ROADMAP entry, verification command, and prose reference. Before execution, the owner must also run `supabase migration list --remote` and confirm the production history ceiling.

Relevant effects of 244–247:

- **244:** signup-claim/backfill work; no direct Phase 50.5 premise found.
- **245:** private storage-bucket precedent. Phase 50.5 should adopt its explicit provisioning and access pattern.
- **246:** email-suppression work; no direct Phase 50.5 premise found.
- **247:** resets Stripe checkout state on `license_requests` and is called from `app/api/webhooks/stripe/route.ts`. Task 13 must reconcile and test that route/function interaction.

Stale numbering remains in:

- `50.5-01-PLAN.md` Task 1 and its verification.
- `50.5-01-PLAN.md` nullable/contract and rollback prose that still says 245.
- `50.5-02-PLAN.md` Task 15 and definition of done that still say 245.
- `50-SLICE-SEQUENCE.md` following the corrected ledger.
- `.planning/ROADMAP.md`, which still assigns S5d to 244 and describes 243–245 as allocated.

## Q2. Is A4 sufficient to make the freeze RPC the sole writer and append-only enforcement real?

**No. The approach can work, but the contract is incomplete.**

A security-definer function can be the only ordinary application writer if all of the following are explicit:

1. The table and function are owned by a trusted non-login migration owner—not `service_role`.
2. `service_role` has no DDL or ownership path.
3. All direct `INSERT`, `UPDATE`, `DELETE`, and `TRUNCATE` privileges are revoked from `PUBLIC`, `anon`, `authenticated`, and `service_role`.
4. Function execution is revoked from `PUBLIC`, `anon`, and `authenticated`, then granted only to the intended server role.
5. The function uses an empty/fixed `search_path` and fully qualified identifiers.
6. Verification proves direct `service_role` writes fail while the RPC succeeds.
7. Ownership and privilege probes are included in verification.

An unconditional trigger can stop `service_role` mutation if `service_role` is not the owner or a superuser. It cannot protect against the table owner or superuser disabling the trigger; role separation is therefore part of the enforcement boundary.

The freeze design also has three unresolved defects:

- **No manifest aggregate identity.** The plan defines manifest items but no immutable manifest header/version/frozen-at record that the licence can reference. A repeated freeze call can otherwise append another "frozen" set.
- **Approval race.** "No later approval supersedes this approval" can race with a concurrent approval insertion. The approval writer and freeze RPC need the same advisory/row lock or an atomic current-approval pointer/CAS.
- **Forked approvals.** Same-artifact supersession does not prevent two rows from superseding the same predecessor. Add a linear-head invariant, such as `UNIQUE (supersedes_approval_id)` plus an atomically maintained current approval pointer.

The append-only trigger list also omits tables the plan describes as append-only, including assessment items, execution-authority records, and manifest evidence.

## Q3. Does the four-FK manifest row close the cross-song identity hole?

**Yes for insertion identity, subject to exact validated constraints. No for the complete evidence lifecycle.**

These four non-null bindings close the previously demonstrated cross-song insertion path:

- `(request_id, crate_song_id)`
- `(artifact_id, crate_song_id, role)`
- `(approval_id, artifact_id)`
- `(approval_id, crate_song_id)`

No further cross-song insert bypass is evident if:

- Every column is `NOT NULL`.
- Every referenced tuple has a matching `UNIQUE`/primary-key constraint.
- The constraints are installed as validated constraints.
- Direct writes are actually denied.

The next unresolved path is deletion or replacement of evidence. Every parent FK must use `ON DELETE RESTRICT`/`NO ACTION`; `CASCADE` would allow a request, artifact, or approval deletion to erase frozen evidence. Manifest rows must themselves be immutable and non-deletable.

Also require the freeze transaction to verify:

- The approval is the current linear head.
- `approval_against_artifact_id` is present for an approving decision.
- The quality review belongs to the captured song's source listing.
- The artifact checksum still equals the bound checksum.
- The manifest has one immutable aggregate identity referenced by the licence.

## Q4. Is D-20 complete and executable?

**No. Peter's one-mechanism product decision is clear, but the database/execution contract is incomplete.**

The accepted doctrine is now understandable: every assessment advance holds all four live stages, even for an improvement, and a human must either release or accept the new assessment. That decision is valid.

The implementation contract still has these gaps:

1. **Release is mutable.** `released_at`, `released_by`, and `release_reason` are updates to the hold row. D-20 calls release an immutable attributable act. Use an append-only hold-decision/release table, or a tightly guarded one-time RPC and trigger that makes those fields write-once.
2. **Release does not clearly create execution authority.** The plan says staff release allows execution to proceed, while execution checks an authority record tied to the current assessment. Specify that release atomically creates the current-assessment authority, or unify release and reauthorization as typed immutable authority decisions.
3. **Stacked holds are undefined.** Multiple assessment advances can create multiple unresolved holds. Execution must require both:
   - no unresolved hold for the request; and
   - authority for the song's current assessment.

   Reauthorization must explicitly resolve or cover all older active holds.
4. **Concurrency is not specified.** Assessment advance, hold creation, release, authority creation, and execution must share an exact lock/CAS order.
5. D-20 still refers to `regressing_assessment_id`, while Revision 7 renamed it `triggering_assessment_id`.

## Q5. Are the exact assessment shapes sufficient?

**No.**

The immutable assessment/version direction is sound, but these constraints remain necessary:

- Add a same-song composite FK from the song's current pointer:
  `(current_assessment_id, id)` → the assessment's `(id, crate_song_id)` equivalent.
- Ensure `previous_assessment_id` is same-song and represents the immediate predecessor, not merely any historical assessment.
- Make the version transition exact: new version equals expected/current version plus one.
- Require assessment items to be immutable and covered by the append-only privilege/trigger model.
- Specify whether an assessment may exist without items and what makes it complete/current.
- Ensure the CAS RPC validates the candidate assessment before advancing the pointer.
- Define deletion as restricted for assessments referenced by songs, holds, submissions, or authority records.

The current SQL sketch can otherwise assign a song's `current_assessment_id` to an assessment belonging to another song unless the RPC performs an undocumented check.

## Q6. Is the split honest, including `files_modified` and excluded comments?

**No. Both validators pass, but the declarations are not semantically complete.**

The excluded-file comments are useful disclosure, but they do not resolve required changes. A plan cannot claim execution readiness while excluding files its own tasks require.

Examples missing from `50.5-02-PLAN.md` frontmatter include:

- `lib/sync-library/crate-song.test.ts`
- `lib/sync-library/crate-artifact.test.ts`
- clearance-assessment tests
- catalogue query/catalogue tests
- player/accessor tests and the exact playback consumer
- worklist and shortlist tests
- terms-match tests
- delivery-manifest/request-payload tests
- metrics tests
- `app/api/webhooks/stripe/route.ts`, which consumes migration 247's checkout-reset behavior
- The exact Codex-owned request/delivery routes that Tasks 6 and 13 require

"Player path," "accessor," "request readers," "viewmodels," and similar categories are not executable file declarations.

Claude must either:

- include every required file in `files_modified`, with explicit collision sequencing; or
- split blocked/Codex-owned work into a separate dependent plan and make the current plan stop before those integrations.

Comments are not a substitute for complete scope.

## Q7. Have migrations 244–247 been reconciled sufficiently?

**No.**

Migration 245 is only cited as a precedent; its necessary storage details have not been carried into the plan. The `crate-audio` contract still needs:

- Exact private-bucket provisioning SQL/idempotency.
- File-size limit.
- Allowed MIME types.
- Canonical object path.
- Service-only write/delete behavior.
- No unintended `storage.objects` client policies.
- Signed-read accessor and TTL.
- Storage cleanup/retention behavior.
- Tests for unauthorized writes and expired/invalid reads.

Migration 247 directly affects `license_requests`. The Stripe webhook and reset-checkout RPC must be included in the dependency scan, declared files, and verification so reset/retry behavior cannot bypass or corrupt the manifest gate.

## Q8. May Revision 7 execute?

**No.**

It may proceed to Revision 8 planning only. Do not create migrations, edit application code, or run Phase 50.5 execution.

## Q9. What is the minimal remaining correction list?

Claude, make only these planning/canonical corrections:

1. Renumber the new migrations monotonically after 247 and update every stale reference.
2. Record an owner-run remote migration-history check as a pre-execution gate.
3. Add a manifest header/version/frozen-at identity referenced by the licence.
4. Make approval insertion and manifest freeze use the same concurrency lock/CAS; prevent approval-chain forks.
5. Complete the sole-writer privilege, ownership, search-path, and service-role failure tests.
6. Apply append-only enforcement to every claimed immutable evidence table.
7. Replace mutable hold release with an immutable decision, or prove a one-time guarded transition.
8. Define how release/reauthorization creates current-assessment execution authority and resolves stacked holds.
9. Add the current-assessment same-song FK and immediate-predecessor/version invariants.
10. Require `ON DELETE RESTRICT`/`NO ACTION` throughout frozen evidence.
11. Fully specify the private `crate-audio` bucket and read/write paths.
12. Make both plans' `files_modified` lists complete, or split the blocked integrations into an explicit dependent plan.

## Twelve-item closure list

1. **Canonical admitted-song identity (`crate_song_id`): CLOSED.**
2. **Migration ledger/collision fence: OPEN.** The retained 243 allocation is not safe.
3. **Manifest cross-song row identity: PARTIALLY CLOSED.** Insert identity is strong; deletion, aggregate identity, and freeze concurrency remain open.
4. **Freeze RPC as sole writer: OPEN.** Ownership, privileges, locking, and manifest identity are incomplete.
5. **Approval supersession direction: PARTIALLY CLOSED.** Direction and same-artifact binding are corrected; linear-head and concurrency rules remain open.
6. **Immutable assessment shapes/CAS: OPEN.** Current-pointer same-song and immediate-predecessor invariants are missing.
7. **D-20 holds/release/reauthorization: OPEN.** Product decision is settled; executable authority semantics are not.
8. **Lifecycle/orphan fencing: CLOSED at planning level.** Lease generation and terminal-state fencing are stated.
9. **Hashing boundary: CLOSED at planning level.** Raw bytes are the checksum boundary and re-encoding creates a new artifact.
10. **Storage and affected-migration reconciliation: OPEN.** Migrations 245 and 247 are not fully incorporated.
11. **Plan split and `files_modified`: OPEN.** Schema validation passes, but the lists are incomplete.
12. **Write freeze/no premature implementation: CLOSED.** No application code or migrations were changed in the reviewed Revision 7 commits.

## Remaining executable blockers

1. Non-monotonic migration 243.
2. Stale migration numbers across plans, ROADMAP, sequence, rollback, and verification text.
3. No immutable manifest aggregate/header referenced by the licence.
4. Freeze-versus-superseding-approval race.
5. Forkable approval chains.
6. Incomplete role ownership and direct-write denial contract.
7. Missing append-only coverage for all immutable evidence.
8. Mutable hold-release record.
9. Undefined release-to-authority transition.
10. Undefined stacked-hold resolution.
11. Missing same-song current-assessment FK and predecessor adjacency.
12. Missing restrictive delete actions.
13. Incomplete `crate-audio` storage contract.
14. Migration 247/Stripe webhook dependency omitted.
15. Incomplete `files_modified` scope.

## False, stale, or overstated claims

- **"243 is free everywhere and may be retained."** False as an execution conclusion. It is absent as a file on the inspected refs, but it is chronologically behind 244–247 and therefore unsafe.
- **"Every new commercial reference is NULLABLE in 243."** False and internally contradictory. New manifest identity columns are correctly required to be `NOT NULL`; only additive references placed onto deployed legacy rows need nullable expansion.
- **"The split's `files_modified` is derived from every task and resolved."** False. Numerous named tests, routes, accessors, readers, and webhook dependencies are absent.
- **"The excluded-comment convention resolves conflicts."** Overstated. It discloses conflicts but leaves required execution work unowned.
- **"The freeze RPC is the sole writer."** Not yet proven without exact ownership, grants, revokes, execution grants, and negative service-role tests.
- **"Approval supersession is fully settled."** Overstated. Direction is fixed; chain forks and freeze races remain.
- **"D-20 is implemented as written."** False. Release immutability, stacked holds, and release-to-authority behavior remain undefined.
- **"A staff release allows execution to proceed."** Unsupported by the stated execution-authority predicate unless release atomically creates or updates the relevant immutable authority.
- **"All immutable evidence is protected by unconditional triggers."** False. The stated trigger set omits several tables described as append-only.
- **"All C2 findings now have one exact answer."** False for manifest identity/versioning, approval concurrency, release authority, assessment current-pointer identity, storage policy, and complete file scope.
- **"245 is the contract migration."** Stale in Task 15, rollback, and definition-of-done prose; Revision 7 otherwise names 249.
- **D-20's `regressing_assessment_id`.** Stale terminology; Revision 7 uses `triggering_assessment_id`.
- **"No application code changed."** True.
- **"Both plans pass GSD structure/frontmatter validation."** True, but that validates document shape rather than execution completeness.
