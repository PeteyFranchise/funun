# Codex response — revision 3 review + capture deliberation

**Received:** 2026-10-12 · **Verdict: DO NOT EXECUTE** (third consecutive)
**Prompt:** `CODEX-PROMPT-261012-phase-50.5-rev3-review-and-capture.md`
**Plan reviewed:** `a92abf2c`

**Status: owner-adopted corrections plus one owner decision recommended, not yet taken.**
Codex recommends **Copy** for audio custody, conditional on counsel. Two owner decisions remain open.

## The seventh conflation, and it is mine again

**I wrote D-16 into the plan and then keyed every commercial record to the live `track_id`.** Task 5
put `track_id` on `license_requests` and `buyer_shortlists` and keyed `track_license_terms` to
`tracks` — all foreign keys into the *mutable Sound Vault row* that D-16 exists to stop pointing at.
Task 9 then called that "the captured song" while matching through `track_license_terms.track_id`.

The required shape: **`crate_songs.id` is the commercial identifier.** `source_track_id` and
`source_project_id` are nullable provenance only, never the commercial identity and never the
cascade owner. Shortlists, terms, requests, deals, contracts, Selects, playback and metrics all
reference `crate_song_id`.

Three revisions, three times the conflation survived inside its own fix. Revision 1: shortlists.
Revision 2: the request. Revision 3: the identity itself.

Codex also caught that **project artwork must be captured too.** The canonical definition permits a
project to supply artwork; D-16 means the Crate must snapshot it, not dereference it live. I had the
permission right and missed the interaction.

## Which corrections I independently verified in source, 2026-10-12

| # | correction | verified | evidence |
|---|---|---|---|
| 8 | **the live audio cap is 50 MiB, not 250 MB** | **CONFIRMED** | `TRACK_AUDIO_MAX_BYTES = 50 * 1024 * 1024` (`lib/vault/track-audio.ts:2`). The 250MB constant belongs to the dead `release-audio` helper. **I had this correction in memory already** ([[feedback_verify_claims_before_planning]] records the same 250→50 fix from 2026-09-24) and used the wrong number anyway. |
| 9 | **seven audio types, not WAV/FLAC** | **CONFIRMED** | `track-audio.ts:6-25` — mp3, wav, m4a, aac, flac, ogg, webm |
| 7 | **`license_requests.vault_project_id` does NOT cascade** | **CONFIRMED** | `081:77` is `REFERENCES public.vault_projects NOT NULL` with no `ON DELETE` clause, so it defaults to NO ACTION. **My D-16 write-up was wrong**: a project delete with a live request is *refused*, not silently cascaded. The child `license_request_tracks.track_id` does cascade (`081:128`). |
| 10 | **exposure gates on the SHARE file, not the master** | **CONFIRMED** | the role system is `'master' \| 'share'` (`track-audio.ts:4`); the master is stored in `tracks.metadata.master` (`audio/route.ts:20`, `:97`); `trackExposure` consumes `audioFileUrl` from `tracks.audio_file_url` and its own doc comment calls it *"a real playable master"* (`track-exposure.ts:41-47`). It may be the share file. |
| 11 | the old `uploadTrackAudio` has no production caller | **CONFIRMED** — Codex agreed with my finding |
| 12-14 | Rights ready unreachable; buyer contract binary; seven `project_license_terms` readers | **CONFIRMED** — Codex agreed |

**Finding 10 is bigger than the naming defect I already knew about.** I had `hasPlayableMaster` on
the fix list as a label problem. It is not only a label: admission and exposure may be gating on,
and buyers may be hearing, the share file while the actual master sits elsewhere. That makes "which
file does capture capture" a product question, not an implementation detail.

## My false claims in revision 3 — six

1. `:256-270` "Everything is additive. The deployed writers keep working" — **false**, 243 adds a required `license_requests.track_id` neither writer supplies (`buyer/requests/route.ts:123-151`, `admin/deals/route.ts:225-256`).
2. `:261-278`, `:393-419` commercial records referencing `tracks` "name the captured song" — **false**, they name the live Vault row.
3. `:288` a must-fail probe for a second request against the same song — **wrong requirement.** Different buyers and different uses must both be able to request one song. What must fail is more than one song inside one request.
4. `:208-209`, `:237` Task 4 is "pure logic" — **false**, it includes a database query and API pagination, and depends on the captured-song schema.
5. `:292` "song identity is enforced everywhere" — **unsupported**; Selects and the execution consumers are not concretely migrated.
6. `:510-517` Tasks 6-10 "revert cleanly" — **misleading**; captured artifacts, assessment versions and request snapshots are durable data, and reverting to live-track reads would violate D-16.

Running total for Phase 50: **fifteen**.

## The capture deliberation — Codex recommends COPY

| | Retain | **Copy** |
|---|---|---|
| storage, 10,000 songs @ 50 MiB | ~524 GB, about $9/mo | ~1,049 GB, about $20/mo |
| lifecycle separation | weak | **strong** |
| future deletion risk | **high** unless every path is centralised | low |
| failure visibility | often delayed, possibly permanent | **immediate and retryable** |
| later migration | copy later *only while the bytes survive* | can retain or export from the controlled copy |

**The decisive argument is not cost.** A forgotten retention check on a future delete path is silent
and unrecoverable; a failed copy at admission is visible and retryable. Codex's words: *"Copy makes
a failed admission visible and retryable. Retain makes a forgotten deletion potentially silent and
permanent."*

**The one fact that would change it:** if counsel finds the artist agreement permits retaining the
admitted upload but not creating a separate Crate copy, use Retain with centralised reference
controls, or amend the agreement first.

Either way the captured evidence needs the SHA-256, byte count, media type, both storage locators,
admission timestamp and actor, the captured facts and artwork, the assessment version at admission,
and append-only correction/withdrawal history. Neither option is true write-once; a service-role
admin can still alter objects. Copy plus hashes plus restricted bucket access is the strongest
practical answer in this architecture.

## TWO OWNER DECISIONS, both blocking migration 243

1. **Copy or Retain.** Codex recommends Copy, conditional on counsel.
2. **WHICH FILE is captured** — the delivery master, the exact playable file staff reviewed, or both
   with one named canonical and the other its playback derivative. Codex recommends both. This is
   now a real question because admission validates `audio_file_url`, which is the share path.

## Structural requirements for revision 4

- `crate_song_id` as the commercial identity; `source_track_id` / `source_project_id` nullable provenance.
- 243 backward compatible: new commercial references **nullable** until backfill and dual-write complete; then shadow reads prove agreement; then switch readers; then 245.
- Admission as an **idempotent storage-and-database saga** — storage and Postgres cannot share a transaction. Prefer an orphaned private copy over an admitted song with no artifact.
- Immutable assessment **versions** with `previous_assessment_id`, a single `current_assessment_id` pointer advanced by compare-and-set, no mutation of history.
- Requests snapshot `crate_song_id`, `clearance_assessment_id_at_submission`, the buyer state shown, and the applicable terms.
- Regression behaviour fully specified: next read shows Clearance required; history preserved; active requests enter an explicit **clearance hold**; an executed licence is never silently rewritten.
- Captured-song corrections, supersession and withdrawal history.
- Name every old reader and writer to migrate, with an automated **zero-reader/zero-writer check** immediately before 245's human gate. Guarding a reader is not removing it.
- Split the big deploy group into **16 smaller dark launches**.

## Useful implementation facts Codex supplied

- `@supabase/storage-js` supports cross-bucket copy via `destinationBucket` (`StorageFileApi.ts:601-624`).
- The repo already has a download-and-SHA-256 pattern at `app/api/works/[workId]/passport/artifacts/route.ts:72-79`, `:110-126`.
- The `track-audio` bucket allows 250MB because **stems ZIPs** need it (`041_track_audio_stems_config.sql:1-24`), which is why the 50 MiB application limit and the bucket limit differ.

---

**Codex's reply, verbatim, below.**

---

# FUNŪN PHASE 50.5 — REVISION 3 REVIEW + CAPTURE DELIBERATION

## VERDICT — DO NOT EXECUTE

Revision 3 is substantially better, but its central schema still points commercial activity at mutable Sound Vault tracks instead of the captured Crate song. That repeats the identity defect at a new boundary.

Required corrections before execution:

1. Create a distinct `crate_song_id`. Shortlists, terms, requests, deals, contracts, Selects, playback and metrics must reference it.
2. Keep `source_track_id` and `source_project_id` only as nullable internal provenance. They must not be the commercial identity or cascade owner.
3. Make migration 243 backward compatible. New commercial references must remain nullable until backfill and dual writing are complete.
4. Specify admission capture as an idempotent storage and database saga.
5. Fully specify immutable assessment versions, regression handling and request snapshots.
6. Add explicit captured-song corrections, supersession and withdrawal history.
7. Name every old reader and writer that must be migrated before migration 245.
8. Split the large combined deployment into smaller dark launches behind withholding.

Migration pushes remain owner run. Never run `supabase db push`. The ten Codex write-freeze files remain Codex owned until handback. Full CI is required after implementation. This review was read only; `git show --check a92abf2c` passed, but no implementation CI was run.

## A1 — SEVENTH CONFLATION

**BLOCKER: Yes, but the new conflation is the live source track versus the captured Crate song.**

Task 4 says the buyer row identifier is the live track ID:

`50.5-01-PLAN.md:211`
`50.5-01-PLAN.md:225`

Task 5 then proposes:

1. `license_requests.track_id` referencing `tracks`
2. `buyer_shortlists.track_id` referencing `tracks`
3. `track_license_terms` keyed by `tracks`

Evidence:

`50.5-01-PLAN.md:261-278`

Task 9 calls this the captured song while matching through `track_license_terms.track_id`:

`50.5-01-PLAN.md:393-419`

That is not D-16. The captured record is what clients browse, what Selects contains and what the licence names:

`.planning/deliberations/2026-10-11-the-crate-is-per-song-not-per-project.md:263-267`
`.planning/deliberations/2026-10-11-the-crate-is-per-song-not-per-project.md:298-301`

Required identity:

`crate_songs.id` is the commercial identifier.

`crate_songs.source_track_id` is nullable provenance only.

`crate_songs.source_project_id` is nullable ownership and navigation provenance only.

Every buyer and deal record references `crate_song_id`.

The project may supply artwork, but the artwork displayed in The Crate must also be captured. Reading the live project artwork after admission would violate D-16 even though using project artwork is allowed.

Task 6's applicability rule is directionally correct. Task 7's single-authority rendering is directionally correct. The recurrence is concentrated in Tasks 4, 5 and 9.

## A2 — OTHER GAPS

**BLOCKER: The nine-bullet walk still exposes several gaps beyond requests and playback.**

1. The captured record is not propagated as the commercial identity.
2. Admission does not atomically connect the copied or retained artifact, captured facts, assessment, admission audit and listing state.
3. Captured-song corrections and supersession are missing even though D-16 says corrections remain possible and attributable.
4. Terms have no distinction between the artist's current editable offer and the immutable terms snapshot attached to a submitted request.
5. Requests do not record the assessment version and clearance state presented at submission.
6. The contract and execution paths are not inventoried or migrated. Task 9 names contracts but does not own the execution routes.
7. The seven `project_license_terms` production readers are not assigned to a migration task before migration 245.
8. Project artwork is allowed as input, but the plan does not say it must be snapshotted rather than live dereferenced.
9. Admission and playback still do not agree on which audio artifact is authoritative. Current admission calls `tracks.audio_file_url` a master even though the actual master is stored separately in `tracks.metadata.master`.
10. The plan has no durable response to a captured artifact failing integrity checks after admission.

## A3 — EXPAND AND CONTRACT

**BLOCKER: The split is conceptually correct but migration 243 is not additive as written.**

The breaking change is:

`license_requests.track_id NOT NULL`

`50.5-01-PLAN.md:270-272`

Both deployed writers currently create the parent request without a track column, then insert child rows:

`app/api/buyer/requests/route.ts:123-155`
`app/api/admin/deals/route.ts:225-261`

Adding a required column in 243 breaks those writers whenever the write freeze is lifted. Existing request rows also require a deterministic backfill.

Correct sequence:

1. Migration 243 creates `crate_songs`, captured artifacts, assessment versions and nullable `crate_song_id` columns.
2. Existing readers and writers continue to function.
3. Admission begins producing captured songs.
4. Writers dual write the legacy identity and `crate_song_id`.
5. Existing data is backfilled.
6. Shadow reads prove the new and old identities agree.
7. All readers switch to captured identity.
8. Migration 245 makes `crate_song_id` required and removes legacy structures.

The protective cascade changes may require replacing foreign key constraints. That is not literally additive, although it can remain backward compatible. The plan should promise backward compatibility, not "everything is additive."

Migration 245 is also premature because no task explicitly eliminates all seven production readers of `project_license_terms`:

`app/(artist)/vault/[projectId]/rights/page.tsx`
`app/api/admin/deals/route.ts`
`app/api/buyer/requests/route.ts`
`app/api/vault/[projectId]/licensing/route.ts`
`lib/deals/catalog-query.ts`
`lib/deals/catalog.ts`
`lib/deals/schema.ts`

Guarding or withholding a reader does not remove it. Migration 245 needs an automated zero-reader and zero-writer check immediately before the human gate.

The downstream plan also still claims migration 243 and retains the old request model:

`.planning/phases/50-crate-submissions-door-valve-rights-enforcement/50-07-PLAN.md:11-22`
`.planning/phases/50-crate-submissions-door-valve-rights-enforcement/50-07-PLAN.md:42-48`

Task 1 must land before any migration file is written.

## A4 — DEPLOYMENT GROUP

**HIGH: Tasks 4, 6, 7, 8, 9 and 10 are too large for one mandatory deployment.**

A safer sequence is:

1. Planning correction and migration-number reconciliation.
2. Read withholding and the existing write freeze.
3. Stale `part` cleanup.
4. Backward-compatible 243 with nullable captured identity.
5. Admission capture, artifact verification and captured facts, shipped dark.
6. Backfill and identity-equivalence verification.
7. Assessment versioning and regression authority, shipped dark.
8. Catalogue query and one-row-per-captured-song API, shipped dark.
9. Buyer catalogue row and captured playback enabled together.
10. Staff rendering enabled independently.
11. Shortlists enabled independently.
12. Terms authoring and matching enabled independently.
13. Requests, deals, contracts and execution enabled only after their snapshots and execution bar are proven.
14. Metrics enabled after event identity is verified.
15. Migration 245 after old-reader and old-writer counts reach zero.
16. Re-enable each withheld feature separately.

The atomic units are smaller:

1. Admission, artifact capture and admission audit must succeed as one logical operation.
2. Request creation, terms snapshot and assessment snapshot must commit together.
3. Buyer row identity and playback must refer to the same captured artifact.
4. Contract execution and its immutable evidence snapshot must commit together.

## A5 — ASSESSMENT REGRESSION

**BLOCKER: Task 6 remains too abstract to implement safely.**

The schema and transition model should require:

1. Immutable assessment versions keyed to `crate_song_id`.
2. A monotonic version number or `previous_assessment_id`.
3. Creator, timestamp, reason and evidence fingerprint.
4. Per-requirement items recording applicability, state, responsible person and evidence reference.
5. A single authoritative `current_assessment_id` on the captured song.
6. Transactional or compare-and-set advancement of that pointer.
7. No mutation of historical assessment versions.
8. Each request storing:
   1. `crate_song_id`
   2. `clearance_assessment_id_at_submission`
   3. the buyer-facing state shown at submission
   4. the applicable terms snapshot
9. Every execution, delivery, payment and contract gate rechecking the current assessment in the same transaction as the commercial action.

When a previously Rights ready song regresses:

1. The next buyer read shows Clearance required.
2. The historical Rights ready assessment remains preserved.
3. Active requests remain in existence but enter an explicit clearance hold.
4. Staff see the revoked or disputed requirement, its evidence and who must resolve it.
5. The request cannot advance through contract execution or delivery until reauthorized.
6. The buyer may be notified without making promises about timing or outcome.
7. An already executed licence is never silently rewritten. It becomes a legal and operational review event, with the assessment history preserved.

A cached Rights ready result must not survive a regression. Assessment advancement should invalidate or revalidate catalogue and request reads.

## A6 — FACTUAL ACCURACY

**BLOCKER and HIGH findings:**

1. "Everything is additive. The deployed writers keep working" is false because 243 adds a required request column that neither writer supplies.

   `50.5-01-PLAN.md:256`
   `50.5-01-PLAN.md:270`
   `app/api/buyer/requests/route.ts:123-151`
   `app/api/admin/deals/route.ts:225-256`

2. "Song identity is enforced everywhere" is not supported. The proposed foreign keys enforce live Vault track identity, not captured Crate identity.

   `50.5-01-PLAN.md:249-278`
   `50.5-01-PLAN.md:292`

3. A must-fail probe for a second request against the same captured song is wrong. Different buyers and different uses must be able to request the same song. The forbidden condition is more than one captured song inside one request.

   `50.5-01-PLAN.md:288`
   `supabase/migrations/081_license_requests_deals.sql:125-130`

4. Task 4 is not "pure logic." Its file list includes a database query and API pagination route, and its correct implementation depends on the captured-song schema.

   `50.5-01-PLAN.md:208-209`
   `50.5-01-PLAN.md:237`

5. "Tasks 6 through 10 revert cleanly" needs qualification. Code can be reverted before 245, but captured artifacts, assessment versions and request snapshots remain durable data. Reverting to live-track reads would violate D-16 even if it compiled.

   `50.5-01-PLAN.md:510-517`

6. The current planning corpus still has a migration-number collision until Task 1 is completed.

   `.planning/phases/50-crate-submissions-door-valve-rights-enforcement/50-07-PLAN.md:11`
   `.planning/ROADMAP.md:3917-3925`

Correct claims include the binary buyer clearance contract, the seven project-terms readers, the lack of jsdom and Rights ready being unreachable while AI provenance is unresolved.

## NINE BULLETS

| # | Required per-song capability | Status | Finding |
|---|---|---|---|
| 1 | Catalogue rows and filters | PARTIAL | One row per song is specified, but the row uses the live track identifier and does not require captured facts or captured artwork. |
| 2 | Playback | PARTIAL | A playback task exists, but the authoritative audio role, capture operation, integrity evidence and failure recovery are unsettled. |
| 3 | Clearance badges | PARTIAL | One authority and two buyer states are correct, but assessment versioning, current-pointer concurrency and regression effects are underspecified. |
| 4 | Shortlist saves | PARTIAL | A track column is proposed, but it references the mutable Vault track rather than `crate_song_id`. The existing project uniqueness rule also requires explicit replacement. |
| 5 | Licence terms and matching | PARTIAL | Song matching is specified, but terms are keyed to the live track and there is no immutable request-time terms snapshot. |
| 6 | Licence requests | PARTIAL | Requests are finally included, but the proposed required live-track column breaks deployed writers and still does not name the captured record. |
| 7 | Deals and contracts | PARTIAL | Task 9 says they name the song, but the contract, payment, execution and delivery consumers are not comprehensively owned or migrated. |
| 8 | Staff worklists and admission | PARTIAL | Song-level worklists are specified, but admission capture is not atomic and S5b ownership remains unresolved. |
| 9 | Metrics | PARTIAL | Metrics are named and tested, but no captured identity source, event schema or historical treatment is specified. |

Revision 3 mentions all nine. It fully closes none of them while the captured identity is wrong.

## PART B

### B1 — STORAGE COST

The effective live audio limit is **50 MiB**, not 250 MB:

`lib/vault/track-audio.ts:1-2`
`app/api/vault/[projectId]/tracks/[trackId]/audio/route.ts:35-53`
`app/api/vault/[projectId]/tracks/[trackId]/audio/complete/route.ts:49-63`

The bucket permits 250 MB because stems ZIP files may reach that size:

`supabase/migrations/041_track_audio_stems_config.sql:1-24`

The calculation below assumes one 50 MiB audio object per admitted song, a Pro or Team 100 GB quota with no other usage and the current $0.0213 per GB monthly overage. Storage is actually billed in GB hours. Source: [Supabase Storage pricing](https://supabase.com/docs/guides/storage/pricing).

| Admitted songs | One retained set | Retain cost | Source plus Crate copy | Copy cost |
|---|---:|---:|---:|---:|
| 1,000 | 52.43 GB | $0.00 per month | 104.86 GB | about $0.10 per month |
| 10,000 | 524.29 GB | about $9.04 per month | 1,048.58 GB | about $20.20 per month |

If the 100 GB quota is already consumed, every additional 50 MiB set costs approximately:

1. $1.12 per month for 1,000 songs.
2. $11.17 per month for 10,000 songs.

Option 2 begins with two identical copies while the artist's admitted source remains. It does not necessarily double storage forever. If the artist later deletes the source, only the Crate copy remains. If the artist replaces it, both Option 1 and Option 2 retain the admitted version plus the new Vault version. Option 2's extra duplicate exists while the original admitted source also remains.

These figures exclude artwork, facts, assessment evidence, playback egress and any decision to capture both a delivery master and a playback derivative.

### B2 — DISPUTE EVIDENCE

A storage path alone is not enough under either option.

The captured evidence should include:

1. Exact audio bytes.
2. SHA-256 digest.
3. Byte count and media type.
4. Source and captured storage identifiers.
5. Source track and listing provenance.
6. Admission timestamp and actor.
7. Captured title, descriptors and artwork.
8. Assessment version at admission.
9. Append-only correction, withdrawal and supersession events.

Option 1 can prove which original uploaded object was retained. With a recorded hash, it can identify the exact bytes.

Option 2 can prove that the controlled Crate copy matched the source at capture and remained under a separate lifecycle. It has the cleaner chain of custody because later Vault operations cannot target its bucket.

Option 1 does not prove anything uniquely valuable if Option 2 records the source path and verifies matching hashes. Option 2 provides stronger operational separation, but the copy must be hash verified or it only proves that some object was copied.

Neither option is true write-once storage. A service-role administrator can alter or delete ordinary Supabase objects. Stronger future proof would require immutable database history plus object-lock or external archival evidence. For the current architecture, Copy plus hashes, audit history and restricted bucket access is the strongest practical answer.

### B3 — FAILURE MODES

Option 1's likely failure is a future deletion path that forgets the retention check. That failure is latent, easy to miss and potentially unrecoverable. An integrity job may discover it later, but discovery does not restore the recording.

Option 2's likely failure is during admission. That failure is immediate, observable and retryable.

The safe Copy sequence is:

1. Copy to a new Crate-controlled path using an idempotency key.
2. Read and verify destination size, type and SHA-256.
3. Commit the captured song, artifact, initial assessment, admission audit and listing transition through one database RPC.
4. Expose the song only after the transaction succeeds.
5. If storage succeeds and the database fails, queue or synchronously attempt orphan cleanup.
6. Run an orphan reaper and regular integrity audit.

Storage and PostgreSQL cannot share one transaction, so this must be an explicit saga. The system should prefer an orphaned private copy over an admitted song with no artifact.

The installed Supabase Storage client supports cross-bucket copy through `destinationBucket`:

`package-lock.json:5087-5089`
`node_modules/@supabase/storage-js/src/lib/types.ts:183-185`
`node_modules/@supabase/storage-js/src/packages/StorageFileApi.ts:601-624`

The repository also already has a source download and SHA-256 pattern:

`app/api/works/[workId]/passport/artifacts/route.ts:72-79`
`app/api/works/[workId]/passport/artifacts/route.ts:110-126`

### B4 — BUILD COST AND REVERSIBILITY

#### Option 1: Retain

Required work:

1. Migration 243 creates captured-song, artifact, assessment and reference-ledger tables.
2. Admission records the retained bucket, path, hash and immutable facts.
3. Both audio replacement paths consult the artifact ledger before cleanup.
4. Audio deletion consults the ledger.
5. Project deletion and every storage cleanup path use the same central retention authority.
6. A signed captured-playback route is added.
7. Integrity and orphan checks are added.
8. Future storage deletion must go through one central service.

Relevant current deletion paths:

`app/api/vault/[projectId]/tracks/[trackId]/audio/route.ts:122-123`
`app/api/vault/[projectId]/tracks/[trackId]/audio/route.ts:172-184`
`app/api/vault/[projectId]/tracks/[trackId]/audio/complete/route.ts:88-95`

The largest cost is not code volume. It is maintaining the invariant across every future deletion path.

#### Option 2: Copy

Required work:

1. The same captured-song, artifact and assessment schema.
2. A private `crate-audio` bucket with service-only writes and controlled signed reads.
3. A capture helper for cross-bucket copy, hashing and verification.
4. An idempotent admission RPC and storage saga.
5. A captured-playback accessor.
6. Orphan cleanup and integrity auditing.
7. No Crate-specific changes to future artist Vault deletion paths.

Migration 243 changes only modestly between the options if the artifact schema is generic:

`storage_bucket`
`storage_path`
`sha256`
`byte_size`
`mime_type`
`captured_at`
`source_bucket`
`source_path`

Changing later still requires a data migration or backfill. A second schema migration is avoidable only if 243 deliberately supports both locator models and installs the required bucket and policies. It would still require an operational migration of existing artifacts.

Retain to Copy is possible only while the retained source still exists. Once a forgotten deletion loses it, conversion is impossible.

Copy to Retain is technically possible but provides little benefit and deliberately reintroduces lifecycle coupling.

**Copy is the more reversible choice because it secures the bytes immediately. Retain preserves the option to copy later only as long as nothing has already gone wrong.**

### B5 — ARTIST DELETION RIGHTS

Both designs can preserve the artist's control over the Sound Vault.

Under Retain, removing the Vault pointer does not remove the retained bytes. Calling that operation complete deletion would be misleading. The artist should be told:

1. Replacing or removing a Vault file does not alter the version already admitted to The Crate.
2. Withdrawal from The Crate is a separate recorded action.
3. Withdrawal stops future availability according to Funūn's policy.
4. Existing requests, executed licences and required audit evidence may be retained.
5. Corrections can be requested without silently rewriting historical transactions.

Under Copy, the artist's Vault object can be physically deleted while Funūn retains its separately controlled Crate copy. That is easier to explain and better matches the distinction between the artist's workspace and Funūn's curated catalogue.

Both options require the blanket agreement, privacy language and retention policy to authorize what Funūn keeps after withdrawal or deletion. Withdrawal cannot promise erasure where an active or historical licence requires evidence retention.

### B6 — RECOMMENDATION

Choose **Option 2: Copy**.

At admission, copy the exact approved audio into a private Crate-controlled bucket, verify it cryptographically, and attach every commercial record to the resulting captured song.

One fact would change this recommendation:

**If counsel determines that the controlling artist agreement permits Funūn to retain the admitted upload but does not permit creating a separate Crate copy, use Retain with centralized reference controls or amend the agreement before admission.**

There is one additional owner decision before migration 243 is final. Current admission validates `tracks.audio_file_url`, which is the share file, while the actual master is stored in `tracks.metadata.master`:

`lib/sync-library/track-exposure.ts:41-47`
`app/api/vault/[projectId]/tracks/[trackId]/audio/route.ts:71-104`

The owner must decide whether capture means:

1. The true delivery master.
2. The exact playable file staff reviewed.
3. Both, with one identified as the canonical recording and the other as its playback derivative.

For licensing evidence, the strongest design is to capture the approved delivery master and a linked playback derivative. If Phase 50.5 captures only one file initially, it must explicitly name which file and must not call the share path a master unless that is genuinely the product rule.

### OPTIONS SIDE BY SIDE

| Question | Retain | Copy | Hybrid promotion or reference counting |
|---|---|---|---|
| Initial storage | One object | Two objects while source remains | One physical object |
| Lifecycle separation | Weak | Strong | Medium |
| Future deletion risk | High unless every path is centralized | Low | Medium |
| Admission failure | Simple | Copy and database saga required | Move and pointer transaction required |
| Failure visibility | Often delayed | Immediate | Usually immediate |
| Dispute posture | Exact original path plus hash | Verified copy plus cleaner custody | Depends on ledger quality |
| Artist workspace deletion | Pointer can disappear, bytes remain under artist prefix | Vault object can disappear independently | Workspace points into shared custody |
| Build complexity | Medium code, high permanent discipline | Medium code, clearer boundary | Highest complexity |
| Later migration | Copy later only while bytes survive | Can retain or export from controlled copy | Difficult ownership semantics |
| Recommendation | No | Yes | Not for the initial beta |

A content-addressed Copy variant may later deduplicate identical byte streams, but unique masters will rarely deduplicate enough to justify making that Phase 50.5 scope.

## RECOMMENDATION

Re-plan Revision 3 around a separately identified captured Crate song and choose Copy for its audio custody.

The decisive reason is not storage price. At the live 50 MiB limit, the maximum incremental copy cost is modest compared with the consequences of losing the exact recording attached to a request or licence. Copy makes a failed admission visible and retryable. Retain makes a forgotten deletion potentially silent and permanent.

## FALSE CLAIMS

1. **Revision 3:** Migration 243 is additive and deployed writers keep working. False at `50.5-01-PLAN.md:256-270`.
2. **Revision 3:** Commercial records that reference `tracks` name the captured song. False at `50.5-01-PLAN.md:261-278` and `393-419`.
3. **Revision 3:** A second request for the same captured song should fail. False at `50.5-01-PLAN.md:288`. Multiple buyers and uses must be allowed. One request containing multiple songs is what must fail.
4. **Revision 3:** Task 4 is pure logic. False at `50.5-01-PLAN.md:208-209` and `237`. It includes live database query and API behavior.
5. **Revision 3:** Song identity is enforced everywhere after the enumerated Task 5 changes. Unsupported at `50.5-01-PLAN.md:292`. Selects, captured identity and execution consumers are not concretely migrated.
6. **Revision 3:** Tasks 6 through 10 revert cleanly without qualification. Misleading at `50.5-01-PLAN.md:510-517`. Durable captured artifacts and assessments remain, and returning to live-track reads would violate D-16.
7. **Current D-16 prose:** Deleting a project currently deletes the licence request. Incomplete. `license_request_tracks.track_id` cascades at `supabase/migrations/081_license_requests_deals.sql:125-129`, but the parent request's `vault_project_id` has default `NO ACTION` at `:77`. A project deletion with a request should fail and roll back rather than silently delete the parent request. A future standalone track deletion would still threaten the child association.
8. **Prompt:** The effective live track-audio limit is 250 MB. False. It is 50 MiB at `lib/vault/track-audio.ts:1-2`. The 250 MB helper belongs to the unused `release-audio` path and the bucket increase serves stems.
9. **Prompt:** Live masters are limited to WAV and FLAC. False. The live path accepts MP3, WAV, M4A, AAC, FLAC, OGG and WebM: `lib/vault/track-audio.ts:6-25`
10. **Prompt and existing admission wording:** The audio required by admission is necessarily the stored master. False or at least unresolved. Admission checks `tracks.audio_file_url`, while the separately uploaded master lives in `tracks.metadata.master`: `lib/sync-library/track-exposure.ts:41-47`, `app/api/vault/[projectId]/tracks/[trackId]/audio/route.ts:71-104`
11. **Prompt:** The old `uploadTrackAudio` helper has no production caller. Confirmed true. Only its definition and a test comment remain under `app`, `components` and `lib`.
12. **Revision 3:** Rights ready is unreachable on the current live path while `aiProvenance` is null. Confirmed true.
13. **Revision 3:** The buyer clearance contract is already binary. Confirmed true.
14. **Revision 3:** There are seven production readers of `project_license_terms`. Confirmed true.
