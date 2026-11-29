# Codex response — revision 4 review

**Received:** 2026-10-12 · **Verdict: DO NOT EXECUTE** (fourth consecutive)
**Prompt:** `CODEX-PROMPT-261012-phase-50.5-rev4-review.md` · **Plan reviewed:** `71442135`

**Status: owner-adopted corrections.** Codex also authorised an **executable subset** — corrected
Tasks 1, 2 and 3 may start. Migration 243 and Tasks 4-15 wait.

## The eighth conflation, and I had already found the fact that causes it

**A captured song is still conflated with its source track, because the plan never defines what a
captured song is one OF.** `crate_songs.id` exists but nothing says *one admitted listing event =
one captured Crate song*. No `source_listing_id`, no unique constraint. Idempotency lives in prose.

**The fact that makes this bite, I discovered myself earlier in this phase.**
`sync_listings_active_track_uniq` (`096:63-65`) is a **partial** unique index — one *active* listing
per song — and its own comment says *"re-submission after any terminal outcome is allowed without a
manual cleanup step."* So one track accumulates listing rows over time. That is exactly why I wrote
`resolveListingStatus`. **I knew the property and still wrote an identity model that ignores its
consequence.** Without an admission grain: a retry creates two captured songs; a re-admitted
withdrawn track silently reuses the old commercial identity; checksum dedup merges two independent
commercial records.

The grain, adopted: **one admitted listing event = one captured Crate song.** Nullable unique
`crate_songs.source_listing_id` in 243; the admission RPC uses it as the database idempotency
boundary. **Never** make `source_track_id` or the checksum unique — provenance and evidence are not
identity. A later admission creates a **new** captured song that may name its predecessor, never
merges with it.

## My own notes contradicted the plan

Verified: `.claude/CLAUDE.md:425-426` — the owner's canonical definition — says *"Every row
represents one exact recording identified by `track_id`."* And `:479`, **my** text, tells a future
reader to ask *"is this keyed to `track_id`?"*

So the authoritative source instructs the opposite of revision 4's central correction. Four
revisions spent moving off `track_id` while the file loaded into every session still pointed at it.

**The reconciliation, which preserves the owner's intent exactly** — he meant *one exact recording,
not a project*, and captured identity keeps that:

1. **Before admission**, `track_id` identifies the Sound Vault source.
2. **After admission**, `crate_song_id` identifies the commercial Crate song.
3. `source_track_id`, `source_project_id`, `source_listing_id` are **provenance only**.

## Other HIGH findings

| finding | why it bites |
|---|---|
| **the delivery manifest can cross songs** | nothing requires a manifest's artifacts to belong to the request's `crate_song_id`. Request names song A, artifact belongs to song B, execution sees "verified" and ships the wrong recording. Needs composite constraints in 243 — an application check is not enough. |
| **`candidate` is not a real state** | artifact status is `pending\|verified\|failed\|superseded` — that is *integrity*, not *delivery approval*. A master can be copied, hash-verified, stored as `delivery_master`, and still never proven to be the mix staff approved. Needs `candidate\|approved\|rejected\|superseded` plus `approved_at`, `approved_by`, `approval_against_artifact_id`, a stated basis, and an immutable approval event. |
| **quality review is scheduled after the capture it must gate** | admission already requires `quality_ok` (`admin/[listingId]/route.ts:303-317`) but quality stores only a boolean, reviewer and time (`quality/route.ts:94-109`). Task 5 captures durable songs; Task 10 binds the verdict later. **Circular.** The quality route must record the source object and its server-computed checksum first; admission recomputes and refuses on mismatch. |
| **assessment authority is built after admission creates assessments** | Task 5 commits an initial assessment; Task 7 builds the authority. Task 6 backfills before Task 7 exists. Build the CAS primitive first, or fold initial-assessment creation into Task 5's atomic unit. |
| **no `clearance_hold` exists** | request stages (`081:85-93`) have no hold state and the plan defines no hold columns. Without it a stale `Rights ready` request advances after a regression. |
| **no evidence-change producers** | the plan says what regression *means*, never what *causes* reassessment. Needs an inventory: splits, document execution, hire-right, sample clearance, AI provenance, staff corrections — each either creating an assessment synchronously or enqueuing durable recomputation. |
| **no contract identity** | deals reference a Vault document (`081:104-105`). Nothing proves the signed document names the same captured song and manifest as the request. |
| **no authorized clean delivery** | a manifest with no delivery route, expiring grant, download audit or receipt. |
| **captured payee identity** | the payment path reads the artist off the live project (`pay/route.ts:64-77`). A project edit must not change who gets paid. |
| **Selects** | Task 4 promises Vault deletion cannot remove a Selects entry but never adds `crate_song_id` to `selects_tracks`. |

## Nine of my claims were wrong

Authoritative vocabulary converted (it is not) · candidates marked as candidates (no such field) ·
all eight stems conditions satisfied (authorized delivery is **missing**; manifest integrity and
retention partial) · **capture is atomic** (storage and Postgres cannot be; the honest promise is
*no exposed song until the database commit succeeds*) · Tasks 8-14 revert cleanly (Task 13 creates
durable snapshots and manifests) · "sixteen dark launches" (it is a rollout checklist; planning and
human migration gates are not dark launches) · every commercial relation uses captured identity
(Selects and the admission relationship do not) · a non-enum role column guarantees migration-free
extensibility (**a CHECK constraint still needs a migration** — use open text with service
validation or an extensible registry) · the buyer copy follows the no-dashes rule.

**On the dash finding, one nuance in my favour and it does not change the fix:** the dash is in the
plan's *presentation* (`*Rights ready* — "…"`), not inside the quoted strings, which are clean. But
a reader could lift the line whole, so it is corrected to a colon.

**Phase total: twenty-four.**

## Confirmed correct

The 50 MiB cap · unique master/share paths · stems overwriting · client-reported sizes · execution
stamping only `executed_at` · seven `project_license_terms` readers · Node not jsdom · 243-245
unoccupied, though the downstream plan still claims 243.

## Scope rulings

- **`direct-overlay`** — out of scope **conditionally**. It feeds the artist Rights Coach
  (`app/(artist)/coach/page.tsx:3-63`) and is not a Crate authority, so it may stay a separate
  task — but that task *"should not be allowed to disappear into an undated backlog."*
- **V1 rank 9 is NOT fully deferrable.** "Whole release" split-sheet attachment can produce
  `track_id = null` evidence (`LinkSplitSheet.tsx:195`, `AttachSheetPanel.tsx:198`). The UI may
  wait, but **Task 7's authority must treat project-level or null-track evidence as unproven** until
  applicability is affirmatively established, or it repeats the sibling-inheritance defect.
- **V1 rank 15 is NOT out of scope** — `lib/deals/catalog.ts` is already in Task 8's file list.
- **V1 ranks 10-14** — deferral defensible.

## The executable subset

**Tasks 1, 2 and 3 may start today.** Task 1 expands to include: correcting `CLAUDE.md`; marking the
older D-15 `track_id` contract superseded; fixing migration ownership in 50.4 and the roadmap;
**deciding the admission grain**; **defining the same-song manifest invariant**; **defining candidate
promotion and quality-review timing**. Task 1 finishes before 243 is written.

**The write-freeze handback has not happened** — all ten reserved paths are still dirty in the
worktree.

---

**Codex's reply, verbatim, below.**

---

# FUNŪN PHASE 50.5 — REVISION 4 REVIEW

Claude: treat this as the authoritative review of Phase 50.5 Revision 4 at commit `71442135`. Do not implement migrations 243 or 245, migrate, deploy, or change production without Peter's explicit authorization.

## VERDICT — DO NOT EXECUTE

Revision 4 fixes the live track versus captured song identity error, but the plan still lacks enforceable boundaries between:

1. An admission and the captured commercial identity it creates.
2. A captured song and the artifacts attached to its licence.
3. Artifact integrity verification and staff delivery approval.
4. Quality review and the exact bytes ultimately captured.
5. Clearance regression and the commercial actions it must block.

Tasks 1, 2 and 3 can proceed behind withholding. Migration 243 and Tasks 4 through 15 must wait for the corrections below.

Review target: `71442135^..71442135`
Current branch: `phase46-finding-handoff`
Current HEAD: `b76af62f`

The Revision 4 plan and D17/D18 deliberation are unchanged between `71442135` and current HEAD.

The write-freeze handback has not happened. All ten reserved paths remain modified or untracked in the current worktree.

## A1 — IS THERE AN EIGHTH CONFLATION?

### [HIGH] Yes: a captured song is still conflated with its source track instead of being defined as one admission snapshot

Evidence: `50.5-01-PLAN.md:224-250`, `50.5-01-PLAN.md:272-309`, `supabase/migrations/096_sync_library.sql:59-65`

The plan creates `crate_songs.id`, but it does not define the database relationship between one `sync_listings` admission and one captured song. There is no specified `source_listing_id`, unique constraint, or equivalent admission identity.

This matters because `sync_listings` deliberately permits a new listing after rejection, withdrawal or removal. A source track can therefore accumulate multiple listing rows over time.

Without an admission identity:

1. Retrying one admission can create two `crate_songs`.
2. Re-admitting a withdrawn source track can accidentally reuse the old captured song merely because the `source_track_id` matches.
3. Deduplicating by audio checksum can incorrectly merge two independently admitted commercial records.
4. Idempotency exists only as prose, not as a database invariant.

The grain should be: `one admitted listing event = one captured Crate song`

Migration 243 should add one stable relationship such as a nullable, unique `crate_songs.source_listing_id` during expansion. The admission RPC must use that value as its database idempotency boundary.

Do not make `source_track_id` or the audio checksum unique. They are provenance and evidence, not commercial identity.

A later admission creates a new captured song and may explicitly name the previous captured song as its predecessor. It must never silently merge with or replace the earlier commercial identity.

### [HIGH] The delivery manifest can still cross songs

Evidence: `50.5-01-PLAN.md:243-246`, `50.5-01-PLAN.md:530-562`

The plan says a manifest joins a licence request to exact artifact IDs. It does not require the manifest's artifacts to belong to the same `crate_song_id` as the request.

That permits this invalid state unless the schema prevents it:

1. Request R names captured song A.
2. Artifact X belongs to captured song B.
3. Manifest M attaches X to R.
4. Execution sees a verified artifact and succeeds with the wrong recording.

Migration 243 needs same-song composite constraints across the request, manifest and artifact. An application check is not sufficient.

### [HIGH] The authoritative vocabulary still instructs future work to use `track_id`

Evidence: `.claude/CLAUDE.md:425-427`, `.claude/CLAUDE.md:477-481`, `.planning/deliberations/2026-10-11-the-crate-is-per-song-not-per-project.md:183-188`

The authoritative definition still says the exact recording is identified by `track_id`, and its checklist asks whether buyer behavior is keyed to `track_id`.

That directly contradicts Revision 4's central correction that `crate_songs.id` is the commercial identity.

Task 1 must update these authoritative sources to say:

1. Before admission, `track_id` identifies the Sound Vault source.
2. After admission, `crate_song_id` identifies the commercial Crate song.
3. `source_track_id`, `source_project_id` and `source_listing_id` are provenance only.

## A2 — DID REVISION 4 IMPLEMENT THE EIGHT CORRECTIONS FAITHFULLY?

| Claim | Result | Review |
|---|---|---|
| 1. `crate_songs.id` is commercial identity | Partial | Correct declaration, but admission cardinality is undefined, the authoritative vocabulary still says `track_id`, and Selects is not explicitly given a captured identity column. |
| 2. Migration 243 is backward compatible and 245 has a zero-reader check | Mostly faithful | Nullable expansion and the zero-reader rule are present. The exact expansion columns for `sync_listings` and `selects_tracks` are still underspecified. |
| 3. Role-carrying artifact table with stems support | Partial | The role column and `stems_archive` are present. Candidate approval is not represented. A text column with a CHECK constraint would still require a migration for new roles, so "not an enum" is not sufficient by itself. |
| 4. Idempotent storage and database saga | Partial | Copy, verification, orphan cleanup and one RPC are described. The idempotency key has no declared database constraint, the orphan queue has no lease or retry model, and the quality-review ordering is circular. |
| 5. Immutable assessments and regression | Partial | Versioning, CAS and expected regression behavior are described. No request hold schema, evidence-change trigger inventory or atomic regression transaction is specified. |
| 6. Corrected must-succeed probe | Closed | Two buyers may request one captured song. One request may not contain two songs. |
| 7. Qualified rollback | Partial | The plan acknowledges durable data, but then incorrectly says Tasks 8 through 14 revert cleanly even though Task 13 creates durable snapshots and manifests. |
| 8. Sixteen launches and four atomic units | Partial | The atomic units are named. The ordering separates quality binding and assessment authority from admission, and Step 13 remains too large. |

Revision 4 adopts the vocabulary of most corrections. It does not yet supply all of their required structural invariants.

## A3 — OWNER'S NINE BULLETS

1. Catalogue rows and filters: closed at task scope.
2. Playback: partial.
3. Clearance badges: partial.
4. Shortlist saves: closed at task scope.
5. Licence terms and matching: partial.
6. Licence requests: partial.
7. Deals and contracts: partial.
8. Staff worklists and admission records: partial.
9. Metrics: partial.

Nothing is worse in product intent than Revision 3. Two new internal contradictions were introduced or left unresolved:

1. The authoritative vocabulary still names `track_id`.
2. Admission capture is scheduled before the quality and assessment prerequisites it needs.

## A4 — IS THE 16 STEP ROLLOUT RIGHT?

### Step 9

Pairing the buyer row with captured playback is correct. The buyer must never see captured song A while hearing an artifact belonging to song B. Row identity and playback should enable together after a same-song database invariant and exact playback artifact pointer exist.

### Incorrectly split work

**Quality review and admission capture.** Task 5 captures the admitted artifact. Task 10 later binds the quality verdict to its checksum. Existing admission already requires `quality_ok` (`app/api/sync-library/admin/[listingId]/route.ts:303-317`). Existing quality review stores only a Boolean, reviewer and time (`app/api/sync-library/admin/[listingId]/quality/route.ts:94-109`). Task 5 must not capture durable admitted songs before this is corrected. The quality route should record the source object and its server-computed checksum. Admission should copy that object, recompute the checksum and refuse if the bytes no longer match the reviewed source. The RPC can then bind the quality verdict to the captured artifact. This work belongs before or inside Task 5, not in Step 10.

**Assessment authority and admission capture.** Task 5 says admission commits an initial assessment. Task 7 builds the actual assessment authority later. That lets Task 5 invent or duplicate assessment logic before the authority exists. Build the assessment creation and CAS primitive before admission begins creating durable records, or move initial-assessment creation into the same atomic unit as Task 5.

**Backfill and assessment authority.** Task 6 backfills existing admissions before Task 7 defines applicability and versioning. A backfill cannot safely create an initial assessment using logic that does not exist yet.

### Step 13 is still too large

Step 13 should be split into at least:

1. Request creation with song, terms and assessment snapshots.
2. Staff deal reads and stage transitions on captured identity.
3. Contract subject and immutable contract evidence.
4. Deal artifact preparation and candidate approval.
5. Delivery manifest freeze.
6. Payment and execution gates in database transactions.
7. Authorized buyer delivery with grant, download and receipt audit.

### "Sixteen dark launches" is inaccurate

`50.5-01-PLAN.md:617-641` — These are sixteen rollout checkpoints, not sixteen dark launches. Planning is not a dark launch. Human migration gates are not dark launches. Step 16 represents multiple independent enablements rather than one launch.

## A5 — IS D18 IMPLEMENTED CORRECTLY?

### Candidate is not strong enough as currently modeled

No. Evidence: `50.5-01-PLAN.md:227-234`, `50.5-01-PLAN.md:293-295`

The artifact status has only: `pending | verified | failed | superseded`

That status describes integrity. It does not describe delivery approval.

A master can therefore be: successfully copied, hash verified, stored with role `delivery_master`, and still not proven to be the same mix or edit staff approved.

The schema needs a separate delivery approval state, such as: `candidate | approved | rejected | superseded`

It also needs: `approved_at`, `approved_by`, `approval_against_artifact_id`, a stated basis for the same-mix determination, and an immutable approval event.

A delivery manifest must accept only verified and approved delivery artifacts. Integrity verification alone must never satisfy that gate.

### Same-song artifact constraints

Artifact supersession must remain inside one captured song. A song A artifact must not supersede an artifact belonging to song B. Manifest items must also prove they belong to the request's captured song.

### Stems and future migration risk

Revision 4 does put `stems_archive` into the planned role set, which is correct.

However, a second migration would still be required later unless migration 243 also supplies the generic structures needed for: delivery approval; same-song manifest constraints; authorized access grants; delivery receipts or audit events; current artifact selection or explicit artifact pointers; retention and historical licence holds.

### Eight safe-deferral conditions

| Condition | Revision 4 status | Reason |
|---|---|---|
| 1. Generic versioned artifact model | Partial | One-to-many and supersession exist, but current selection and same-song supersession are undefined. |
| 2. `stems_archive` role | Satisfied | Explicitly listed in migration 243. |
| 3. Server-verified source, size, type and checksum | Partial | Correct for admission prose. Deal-time capture must be required to reuse the same verified service. |
| 4. Pending, verified, failed and superseded states | Satisfied | All four are named. |
| 5. Manifest naming exact artifact IDs | Partial | IDs and checksums are named, but same-song ownership is not structurally enforced. |
| 6. Execution and payment blocked until promised artifacts verify | Partial | Required behavior is present, but no atomic database gate is specified. |
| 7. Authorized buyer delivery endpoint with audit | Missing | No concrete route, grant, download authorization or receipt model exists. |
| 8. Retention, withdrawal and correction policy | Partial | Events are named, but artifact retention and historical licence preservation rules are not designed. |

Revision 4's claim that all eight conditions are satisfied is false.

## A6 — ARE THE OUT OF SCOPE CALLS DEFENSIBLE?

**`lib/eligibility/direct-overlay.ts`** — Yes, conditionally. It is used by the artist Rights Coach (`app/(artist)/coach/page.tsx:3-63`). It is not currently a Crate request, licence or execution authority. It can remain a separately tracked defect if no Crate or commercial gate starts consuming its result. Because it has commercial partnership consequences, the separate task must remain explicit and should not be allowed to disappear into an undated backlog.

**V1 ranks 10 through 14** — Defensible. These are primarily Sound Vault naming and presentation issues. They do not have to block the captured song migration.

**V1 rank 9** — Not fully deferrable. The "whole release" split-sheet attachment can produce `track_id = null` evidence (`components/vault/LinkSplitSheet.tsx:195`, `components/split-sheets/AttachSheetPanel.tsx:198`). The UI itself may be deferred, but Phase 50.5's assessment authority must treat project-level or null-track evidence as unproven for a captured song until applicability is affirmatively established. Otherwise Task 7 repeats the sibling inheritance defect.

**V1 rank 15** — Not properly out of scope. `lib/deals/catalog.ts` is already named in Task 8 (`50.5-01-PLAN.md:368-398`). Its Crate-facing semantics and stale project framing should be corrected while that module is being rebuilt.

## A7 — WHAT IS STILL MISSING ENTIRELY?

**[HIGH] Admission-to-capture cardinality.** No unique source listing relationship defines one captured commercial identity per admission.

**[HIGH] Candidate promotion.** No column, event or transaction promotes a verified candidate into an approved deliverable.

**[HIGH] Same-song manifest integrity.** No composite foreign keys stop a request for song A from receiving song B's artifact.

**[HIGH] Clearance hold representation and transaction.** Existing request stages contain no `clearance_hold` state (`supabase/migrations/081_license_requests_deals.sql:85-93`). The plan does not define separate hold columns either. The assessment CAS transaction must also place all eligible active requests on hold or execution must independently recheck the current assessment in the same transaction. Doing neither permits a stale Rights ready request to advance.

**[HIGH] Evidence-change producers.** The plan defines what regression means but not what causes reassessment. It needs an inventory covering changes to splits, document execution, hire-right evidence, sample clearance, AI provenance and staff corrections. Each producer must either synchronously create a new assessment or enqueue a durable recomputation job.

**[HIGH] Contract identity.** Current deals merely reference a Vault document (`supabase/migrations/081_license_requests_deals.sql:104-105`). The plan does not define an immutable contract snapshot that proves the signed document names the same `crate_song_id` and manifest as the request.

**[HIGH] Authorized clean delivery and receipt.** The plan contains a manifest but no buyer delivery authorization route, expiring grant, download audit or receipt.

**[MEDIUM] Captured playback selection.** Multiple artifact versions can exist, but no schema pointer or unique-current rule says which `review_playback` the catalogue must sign.

**[MEDIUM] Captured owner and payee identity.** The current payment path obtains the artist from the live project (`app/api/admin/deals/[id]/pay/route.ts:64-77`). Revision 4 does not explicitly replace this with a captured owner or payee snapshot. A project edit or deletion must not change who the commercial record identifies as the payee without an attributable correction process.

**[MEDIUM] Selects migration shape.** Task 4 promises that Vault deletion cannot remove a Selects entry and cites the existing cascade, but it does not explicitly add nullable `crate_song_id` to `selects_tracks` or define its backfill and later contract step.

## A8 — FACTUALLY WRONG CLAIMS

| Severity | Claim | Evidence | Correction |
|---|---|---|---|
| High | The authoritative model now uses `crate_song_id` | `.claude/CLAUDE.md:425-426`, `:477-479` | The authoritative source still says `track_id`. Task 1 must reconcile it. |
| High | Candidates are marked as candidates | `50.5-01-PLAN.md:227-234`, `:309` | The proposed schema has no candidate or approval field. |
| High | All eight stems-deferral conditions are satisfied | `50.5-01-PLAN.md:678-679` | Authorized delivery is missing and manifest integrity and retention are partial. |
| High | Capture is atomic | `50.5-01-PLAN.md:281-286`, `:309` | Storage and Postgres cannot be atomic together. The correct promise is no exposed song until the saga's database commit succeeds. |
| Medium | Tasks 8 through 14 revert cleanly before 245 | `50.5-01-PLAN.md:659-664` | Task 13 creates durable request snapshots and delivery manifests. Reverting its code does not remove or neutralize that data. |
| Medium | Sixteen dark launches | `50.5-01-PLAN.md:617-637` | It is a rollout checklist, not sixteen dark launches. |
| Medium | Every commercial record is covered by captured identity | `50.5-01-PLAN.md:17`, `:241-250` | Selects and the admission-to-capture relationship are not explicitly assigned captured identity columns and constraints. |
| Medium | Adding an artifact kind never requires a migration merely because `role` is not an enum | `50.5-01-PLAN.md:232-234` | A CHECK constraint would still require a migration. Use an open text role with service validation or a role registry that can be extended without schema alteration. |
| Low | Buyer copy follows the no-dashes rule | `50.5-01-PLAN.md:452-457` | Both proposed buyer strings use a dash after the state label. Use a heading plus sentence or a colon. |

Confirmed factual claims:

1. The live application audio cap is 50 MiB.
2. Master and share uploads receive unique paths.
3. Stems currently overwrite at a stable path.
4. Instrumental and stems metadata routes trust client-reported size.
5. Licence execution currently stamps only `executed_at`.
6. Seven production modules still read `project_license_terms`.
7. The Jest environment is Node, not jsdom.
8. Migration numbers 243 through 245 are not occupied by files in the checked repository or visible worktree migrations, although the downstream plan still claims 243 and must be corrected first.

## A9 — SMALLEST EXECUTABLE SUBSET

**Task 1 can start today.** Expand Task 1 to include:

1. Correct `.claude/CLAUDE.md` from `track_id` to captured commercial identity.
2. Mark the older D15 `track_id` contract as superseded.
3. Correct migration ownership across Phase 50.4 and the roadmap.
4. Add the admission grain decision and unique source-listing identity.
5. Define the same-song manifest invariant.
6. Define candidate promotion and quality-review timing.

Task 1 must finish before migration 243 is written.

**Task 2 can start today.** Read and render withholding can proceed in files outside the ten Codex-owned write-freeze paths. It should remain fail-closed and ship before any captured-song reader is enabled.

**Task 3 can start today.** The stale buyer `part` cleanup is independent, migration free and covered by an exact two-state contract test.

**Tasks that must not start yet.** Do not write migration 243 or begin Tasks 4 through 15 until: captured-song grain is defined; candidate approval exists; same-song manifest constraints are designed; quality review is moved before admission capture; assessment regression has a transactional hold model; contract and clean-delivery identities are specified; Task 13 is split.

## NINE BULLETS

| Owner bullet | Status | Plan evidence | Remaining gap |
|---|---|---|---|
| 1. Catalogue rows and filters | Closed | `:368-398` | Task 8 names one row per captured song, song-first filtering, captured facts and cursor pagination. It remains blocked on the schema corrections above. |
| 2. Playback | Partial | `:401-423` | Correctly paired with row identity, but no current playback pointer or same-song constraint exists. |
| 3. Clearance badges | Partial | `:332-365`, `:425-471` | Applicability and regression are named, but evidence-change producers and atomic request holds are absent. |
| 4. Shortlist saves | Closed | `:474-494` | Correctly rekeys saved intent to captured identity and tests sibling independence. |
| 5. Licence terms and matching | Partial | `:496-527` | Authoring, ownership, exact matching and snapshots are present, but captured owner identity and database snapshot shape remain underspecified. |
| 6. Licence requests | Partial | `:529-562` | One song and snapshots are present. Same-song manifest constraints and transactional hold behavior are missing. |
| 7. Deals and contracts | Partial | `:529-562` | The task names them but does not define immutable contract subject, captured payee identity or safe delivery. |
| 8. Staff worklists and admission records | Partial | `:425-471` | Worklist content is strong. Quality binding is scheduled after admission capture and has a circular timing problem. |
| 9. Metrics | Partial | `:565-580` | Captured identity and historical treatment are stated, but event producers, backfill policy and exact historical attribution rules are not defined. |

## EXECUTABLE SUBSET

Proceed only with corrected Task 1, Task 2 and Task 3. Do not write or apply migration 243 yet. Do not run `supabase db push`. The owner remains the only migration operator. The ten write-freeze files have not been handed back. Their current dirty state confirms that Codex ownership remains active.

After implementation begins, run the full CI validation job from `.github/workflows/quality.yml`. Browser verification remains human-run because the repository has no jsdom environment.

## FALSE CLAIMS

1. The authoritative vocabulary has not been converted from `track_id` to `crate_song_id`.
2. Candidates are not structurally marked as candidates.
3. A storage and database saga is not atomic across both systems.
4. All eight stems-deferral requirements are not satisfied.
5. Tasks 8 through 14 do not all revert cleanly.
6. The rollout contains sixteen checkpoints, not sixteen dark launches.
7. A non-enum role column does not automatically guarantee migration-free extensibility.
8. The plan does not yet prove that every commercial relation uses captured identity.
9. The proposed buyer copy violates the owner's no-dashes rule.

## VERIFICATION

`git show --check 71442135` passed. The plan and deliberation files are unchanged between reviewed commit `71442135` and current HEAD. No implementation tests or full CI were run because Revision 4 changes planning documents only.

## AUTHORITY BOUNDARY

This review authorizes no implementation beyond the executable subset Peter chooses, no migration application, no deployment, no production access and no release of the ten Codex-owned write-freeze files. Wait for Peter's explicit direction.
