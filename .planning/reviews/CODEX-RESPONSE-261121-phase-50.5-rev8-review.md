# Codex response — revision 8 review (eighth round)

**Received:** 2026-11-21 · **Prompt:** `CODEX-PROMPT-261121-phase-50.5-rev8-review.md` (`a9b68e03`)

**Verdict:** revision 8 **DO NOT EXECUTE** (eighth consecutive). **248 may not be written.**

**Read the opening with care.** The review declares itself a **duplicate** of an identical earlier
Revision 8 submission and says *"No new remediation exists to review."* That framing is wrong: this
was the first revision 8 review. The cause is almost certainly that the prompt was pasted into Codex
twice during a clipboard mix-up, so from inside that session the second paste really was a repeat.
**The findings underneath are genuine** — five were verified in source before archiving, each
reproducible.

**The one that is a structural error, not an omission:** the split introduced a dependency cycle.
Task 15 (CONTRACT 250) sits in plan 02, Task 17 (dual-write) sits in plan 03, and plan 03
`depends_on` plan 02 — so the migration that drops the old columns runs **before** the writers that
populate the new ones. Verified. The fix is a fourth plan with CONTRACT last.

**Four completeness misses, all verified:**

1. `50.5-02-PLAN.md:7` still says `revision: 7`.
2. Plan 03 omits three of the frozen paths it claims to own —
   `app/api/admin/selects/[id]/send/route.ts`, that file's `route.test.ts`, and
   `app/api/admin/deals/[id]/executed/route.test.ts` — against
   `.planning/quick/261012-buyer-song-unit-write-freeze/PLAN.md`.
3. `__tests__/buyer-song-unit-manifest-gate.test.ts` is in plan 03's `artifacts` and absent from its
   `files_modified`, in the revision whose point was list completeness.
4. `lib/sync-library/track-exposure.ts` is required by plan 02's Task 10 and absent from its
   `files_modified` — my derivation read `<files>` tags only and missed modules named in task bodies.

**B1 answered, and the answer is yes.** A dedicated `NOLOGIN` owner **is** achievable on hosted
Supabase: a migration creates the role, temporarily grants the migration role membership and
`CREATE`, transfers ownership of tables, RPCs and trigger functions, then revokes. What revision 8
lacks is the concrete transfer SQL and a proof through the real migration identity.

**B2 is the answer I wanted and did not want.** The database owner or platform administrator can
always alter ownership, disable triggers or regrant privileges. So the honest guarantee is
**"no ordinary application path can mutate immutable evidence directly"** — not "immutable". Operator
tamper resistance needs an externally anchored hash chain; a mirror inside the same
administrator-controlled database is detective against application defects only. Revision 9 states
the weaker true claim rather than the stronger false one.

**Two of my own designs refuted on logic, not completeness:** the manifest partial unique index
cannot maintain one live head, because supersession lives on the **new** row and a partial-index
predicate cannot know whether a later row supersedes this one; and `item_count` asserted
in-transaction does not establish atomicity — it is a field that looks like a check.

**Closure:** 3 settled in principle, 8 partial, 2 still open. Fifteen-item remaining list.

**Encoding note:** the title arrived with UTF-8 mojibake (`FUN≈™N`), normalized to `FUNŪN`. No other
content altered.

**Response as received, verbatim, below.**

---

# FUNŪN PHASE 50.5 — REVISION 8 REVIEW

Claude: this attachment is byte-for-byte identical to the previously reviewed Revision 8 request. The repository is also unchanged at `a9b68e03`. Do not implement, write migration 248, apply migrations, deploy, commit, push, or edit write-freeze files. No new remediation exists to review.

## VERDICT

**Revision 8: DO NOT EXECUTE.**

**May migration 248 be written? NO.**

This is not an eighth revised submission. It is a duplicate of the prior Revision 8 attachment, with the same plans, same HEAD, and same unresolved findings.

## OWNERSHIP

### B1. Dedicated non-login ownership

**Feasible on hosted Supabase, subject to a real linked-project proof.**

A migration can create a `NOLOGIN` role, temporarily grant the migration role membership and schema creation rights, transfer ownership of tables, RPCs, and trigger functions, and then revoke that membership and `CREATE`.

Required final state:

- Evidence objects are owned by an unreachable `NOLOGIN` role.
- `service_role` is neither owner nor member.
- No application-accessible role can `SET ROLE` to the owner.
- Direct application-role DML is revoked.
- Only narrowly granted RPC execution remains.
- Ownership, membership, and direct-write failure are tested using the actual human migration path.

### B2. Honest boundary

The database owner or platform administrator can always alter ownership, disable triggers, change constraints, or regrant privileges.

The honest guarantee is:

> No ordinary application path can mutate immutable evidence directly.

If operator tamper resistance is required, use an externally anchored hash chain or write-once audit system. A mirror inside the same administrator-controlled database is only detective against application defects, not against the owner.

### B3. Freeze RPC

The freeze RPC can be the **sole authorized application writer**. It cannot be the only theoretically possible database writer.

Structural constraints must still enforce every expressible invariant. Cross-row current-state predicates require the serialized RPC.

## Q1. MAY 248 NOW BE WRITTEN?

**No.**

Blocking conditions remain:

1. The owner has not recorded the required `supabase migration list --linked` result.
2. Manifest current-head enforcement is not implementable as written.
3. Manifest header/item constraints remain incomplete.
4. Plan 02 reaches CONTRACT 250 before Plan 03 installs required dual writers.
5. The global lock protocol is incomplete.
6. Evidence attribution fields remain nullable or unspecified.
7. `files_modified` is still incomplete.
8. Active planning and state files retain stale migration numbers.

## Q2. B1/B2/B3

Answered under **OWNERSHIP**. The ownership approach is viable, but Revision 8 does not yet contain the concrete transfer SQL or proof through the real migration identity.

## Q3. C1 THROUGH C4

### C1. Lock order

Locking `crate_songs` first serializes approval insertion against manifest freeze only if every relevant RPC:

- Locks the same song before reading current approval state.
- Re-reads the current pointer after locking.
- Prevents direct table writes.
- Uses the same order for downstream request rows.

Global deadlock freedom is not established. Plan 03 does not impose the order on execution/payment transactions, and migration 247 updates `license_requests`.

Potential cycle:

- Assessment transaction locks song, then reaches request.
- Execution/payment transaction locks request, then reaches song.

Execution, payment, hold decision, assessment advance, manifest freeze, approval advance, and checkout reset must have one documented database-level ordering and two-session concurrency tests.

### C2. Stacked holds

A human may accept the latest cumulative assessment and resolve all earlier holds, but the audit must not represent one act as several independent human decisions.

Use:

- One immutable decision header naming actor, reason, request, and accepted current assessment.
- One coverage row per hold resolved.
- UI explicitly showing which outstanding holds the cumulative acceptance covers.
- Authority insertion in the same transaction.

### C3. Manifest header

The partial unique index at `50.5-01-PLAN.md:914-917` is incoherent with append-only child-directed supersession.

A partial-index predicate cannot determine that no later row supersedes the current row. Updating an old row to mark it superseded would violate append-only doctrine.

Use an RPC-controlled current-manifest projection:

- `crate_delivery_manifests` remains append-only.
- New row carries `supersedes_manifest_id`.
- `UNIQUE (supersedes_manifest_id)` prevents forks.
- A same-request/same-song FK constrains supersession.
- `crate_request_current_manifests` stores the current manifest and advances by CAS.

`item_count` does not establish transaction atomicity. Either derive the count or enforce it as an actual deferred invariant.

### C4. Assessment adjacency

RPC enforcement is not the ceiling.

Add:

- `previous_version`.
- Check that it equals `version - 1`.
- `UNIQUE (id, crate_song_id, version)`.
- Composite FK:
  `(previous_assessment_id, crate_song_id, previous_version)`
  → `(id, crate_song_id, version)`.
- Checks requiring both predecessor fields null for version 1 and both present afterward.

Keep the RPC validation for errors and concurrency, but make malformed ancestry structurally impossible.

## Q4. TWELVE-ITEM CLOSURE

1. **Migration allocation: SETTLED in principle.** 248/249/250 is correct; stale text remains.
2. **Pre-execution CLI command: SETTLED but not executed.** `--linked` is correct.
3. **Manifest header: STILL OPEN.** Current-head and exact binding constraints are incomplete.
4. **Approval linearity/freeze race: PARTIAL.** Approval pointer is sound; global locking is not.
5. **Sole-writer ownership: PARTIAL.** Feasible, but concrete SQL and linked-path proof are absent.
6. **Append-only coverage: PARTIAL.** Ten tables are named; enforcement depends on unresolved ownership.
7. **Immutable hold decision: SETTLED in direction.**
8. **Authority and stacked holds: PARTIAL.** Needs a shared decision header and explicit cumulative scope.
9. **Assessment invariants: PARTIAL.** Same-song pointer is stated; adjacency should be structural.
10. **Restrictive deletion: PARTIAL.** Doctrine is right; exact manifest/supersession FKs are incomplete.
11. **`crate-audio`: PARTIAL.** Numeric limits, literal MIME list, TTL, and exact read endpoint are missing.
12. **Complete scope: STILL OPEN.** Plan dependencies and file lists remain incomplete.

## Q5. STILL MISSING ENTIRELY

### High

1. **Executable contract ordering**
   - `50.5-02-PLAN.md:483-511`
   - `50.5-03-PLAN.md:9,109-127`
   - Plan 03's dual writers must precede CONTRACT 250, but Plan 03 depends on completed Plan 02.

2. **Implementable manifest current-head model**
   - `50.5-01-PLAN.md:914-917`

3. **Complete manifest constraints**
   - `50.5-01-PLAN.md:857-924`
   - Missing header same-song request FK, accepted-assessment FK, supersession FK, item PK, duplicate prevention, and exact licence-to-manifest FK.

4. **Mandatory evidence attribution**
   - Approvals: `50.5-01-PLAN.md:605-607`
   - Execution authority: `50.5-01-PLAN.md:813-816`
   - Quality reviews: `50.5-01-PLAN.md:536-538`

5. **Global transaction and lock specification**
   - `50.5-01-PLAN.md:631-653`
   - `50.5-03-PLAN.md:131-158`

### Medium

6. **Complete frozen-file ownership**
   - Plan 03 omits:
     - `app/api/admin/selects/[id]/send/route.ts`
     - `app/api/admin/selects/[id]/send/route.test.ts`
     - `app/api/admin/deals/[id]/executed/route.test.ts`
   - Compare `50.5-03-PLAN.md:13-28` with `.planning/quick/261012-buyer-song-unit-write-freeze/PLAN.md:19-33`.

7. **Declared manifest-gate test**
   - `__tests__/buyer-song-unit-manifest-gate.test.ts` is an artifact at `50.5-03-PLAN.md:37-38` but absent from frontmatter.

8. **Plan 02 file scope**
   - `lib/sync-library/track-exposure.ts` is required at `50.5-02-PLAN.md:340-343` but absent from frontmatter.
   - Terms accessors and artist GET/PATCH paths remain unnamed at `50.5-02-PLAN.md:395-425`.

9. **Exact storage contract**
   - `50.5-01-PLAN.md:1028-1050`
   - Missing literal size, MIME list, TTL, and signed-read route.

10. **Exact immutable contract snapshot**
    - `50.5-01-PLAN.md:974-978`

## Q6. THREE-PLAN SPLIT

**The principle is correct; the dependency graph is not.**

Moving handback-gated work into a separate plan is better than hiding blocked files in comments. But Plan 03 cannot depend on all of Plan 02 while Plan 02 contains CONTRACT 250.

Safe sequence:

1. **50.5-01:** withholding and EXPAND 248.
2. **50.5-02:** captured-song domain and dark/read surfaces, excluding CONTRACT.
3. **50.5-03:** handback-gated routes, dual writers, execution/payment gates, frozen tests.
4. **50.5-04:** backfill completion, shadow equivalence, zero-reader/zero-writer proof, CONTRACT 250, staged re-enable.

## Q7. FALSE CLAIMS

1. **"All twelve corrections are done."**
   - False. Nine remain partial or open.

2. **"Stale allocation corrected everywhere."**
   - False:
     - `50.5-01-PLAN.md:90`
     - `50.5-01-PLAN.md:512`
     - `50.5-01-PLAN.md:971-973`
     - `50.5-01-PLAN.md:1063`
     - `50.5-01-PLAN.md:1145-1151`
     - `50.5-01-PLAN.md:1166`
     - `50.5-02-PLAN.md:70`
     - `50.5-02-PLAN.md:113`
     - `50.5-02-PLAN.md:125`
     - `.planning/STATE.md:5-8`

3. **"The manifest partial index maintains one live head."**
   - False: `50.5-01-PLAN.md:914-917`.

4. **"item_count proves atomicity."**
   - False: `50.5-01-PLAN.md:923-924`.

5. **"Plan 03 owns the frozen paths."**
   - False: compare `50.5-03-PLAN.md:13-28` with the freeze plan at lines 19-33.

6. **"files_modified is complete."**
   - False. Manifest-gate test, track-exposure module, terms accessors, and exact authoring path are missing.

7. **"Plans 01 and 02 require no frozen files."**
   - False operationally. Plan 02 claims behavior and CONTRACT completion that depend on Plan 03.

8. **"Tasks 1-18 have no execution gap."**
   - False. Task 15 contracts before Task 17 dual-writes.

9. **"All three plans are Revision 8."**
   - False: `50.5-02-PLAN.md:7` says Revision 7.

10. **"crate-audio is fully specified."**
    - Overstated: `50.5-01-PLAN.md:1035-1050`.

11. **"One act does not implicitly decide older holds."**
    - Contradicted by `50.5-01-PLAN.md:808-811`.

12. **"No application code changed in Revision 8."**
    - True for the committed Revision 8 delta.

13. **"`--remote` is invalid in CLI 2.116.0."**
    - True.

14. **This attachment contains new remediation.**
    - False. It is byte-for-byte identical to the preceding Revision 8 attachment.

## REMAINING LIST

1. Record the owner-run production migration ceiling.
2. Add concrete custom-owner transfer and revocation SQL.
3. State the ordinary-application threat boundary accurately.
4. Replace the manifest partial index with a CAS current pointer.
5. Complete manifest header/item constraints.
6. Make all evidence attribution mandatory.
7. Enforce assessment adjacency structurally.
8. Model cumulative hold acceptance with one decision header and coverage rows.
9. Apply one lock order to every database transaction.
10. Move CONTRACT 250 after handback integrations and dual-write proof.
11. Complete every `files_modified` declaration.
12. Specify exact storage limits, MIME types, TTL, and read route.
13. Define the immutable contract snapshot.
14. Correct stale migration and revision text.
15. Submit a genuinely new revision and re-run the validators.

## VERIFICATION EVIDENCE

| Check | Result |
| --- | --- |
| New attachment versus prior attachment | Identical |
| Repository HEAD | Unchanged at `a9b68e03` |
| New committed remediation | None |
| Plan 01 structure | PASS, 4 tasks |
| Plan 01 frontmatter | PASS |
| Plan 02 structure | PASS, 11 tasks |
| Plan 02 frontmatter | PASS |
| Plan 03 structure | PASS, 3 tasks |
| Plan 03 frontmatter | PASS |
| Full CI | Not run; documentation-only duplicate review |
| Production migration state | Not verified |
| Write-freeze handback | Not recorded |
| `7316cdcf` | Not reviewed |

## RELEASE GATES

| Gate | Decision | Reason |
| --- | --- | --- |
| Planning merge | NO-GO | Unsafe schema and dependency instructions remain |
| Write migration 248 | NO-GO | Owner gate and schema contract remain incomplete |
| Apply migrations | NO-GO | No reviewed migration exists |
| Application implementation | NO-GO | Plans remain non-executable and freeze remains |
| Production deploy | NO-GO | No implementation or deployment evidence |
| Phase closeout | NO-GO | High findings remain |

## AUTHORITY BOUNDARY

This duplicate review does not authorize planning edits, implementation, migration creation, migration application, production access, deployment, commits, pushes, or write-freeze changes. Wait for Peter's explicit instruction and a genuinely revised plan.
