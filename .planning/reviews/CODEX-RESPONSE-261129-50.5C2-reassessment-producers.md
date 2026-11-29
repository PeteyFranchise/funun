# CODEX RESPONSE — 2026-11-29 — the evidence-change producer inventory (50.5C2)

Paired with `CODEX-PROMPT-261129-50.5C2-reassessment-producers.md`. Verbatim.

**VERDICT: NO-GO on my add/remove rule.** Codex found the counterexample I asked it to look for
and I verified it in the source before conceding: `has_sample` flips false to true at
`app/api/vault/[projectId]/tracks/[trackId]/route.ts:43-45`, and `lib/vault/stage3.ts:284` reads
`if (!t.has_sample) continue`. So disclosing a sample ADDS evidence and makes clearance strictly
WORSE. The rule is dead.

It also confirmed the objection I was most worried about: keying on event vocabulary is a
disguised better/worse judgment, which contradicts `248:605-611`.

---

# 50.5C2 REVIEW — REASSESSMENT PRODUCERS

## Verdict

**NO-GO on the add/remove rule.**

Adding evidence can make clearance worse, and removing evidence can make it better. Event direction therefore does not predict assessment direction.

Replace the proposal with:

> **Every clearance-relevant evidence change synchronously records a durable invalidation and queues reassessment. Reassessment runs asynchronously. Until every invalidation is covered, buyer reads fail closed to "Clearance required," and execution/payment/delivery are refused.**

This preserves migration 248's rule: the system never decides whether a change was "better" or "worse." Every actual assessment advance triggers the same hold behavior.

## Scope checked

- Current checkout: `phase46-finding-handoff` at `1ab5afe5`
- Shipped migration inspected directly from `origin/main` because this divergent planning checkout does not contain migration 248.
- Inspected: migration 248 assessment, hold and write-boundary schema; track metadata/composer/sample mutation route; split-sheet attachment/detachment and DocuSeal execution paths; current hire-right, sample and AI clearance derivations; global commercial lock-order decisions.
- No files changed and no tests run.

## 1. The add/remove asymmetry is broken

Adding evidence can worsen clearance:

1. **New composer added** — a composer without a matching signed split sheet creates a new outstanding requirement. Producer: `app/api/vault/[projectId]/tracks/[trackId]/route.ts:66-86,118-142`.
2. **Sample disclosed** — changing `has_sample` from false to true makes sample clearance applicable and outstanding. Producer: same route at lines 43-45. Derivation: `lib/vault/stage3.ts:282-303`.
3. **AI provenance ruling added** — a ruling can reveal prohibited or unresolved AI involvement. "Added" does not imply "cleared."
4. **Hire-right evidence added** — an agreement or credit can identify a hired party who was previously unaccounted for. Current logic deliberately treats even a pending hire-right document as evidence the requirement applies: `lib/vault/readiness.ts:300-332`.
5. **Conflicting split sheet added** — a new signed document may contradict the current composer list, shares, or another document.

The reverse is also possible: removing an erroneous composer, sample declaration, duplicate document, or misattached agreement can improve clearance.

The proposed rule is therefore making a disguised better/worse judgment based on event vocabulary. That contradicts migration 248's deliberate direction-neutral model at lines 605-611.

## 2. Recommended classification for all six producers

| Producer | Synchronous work | Reassessment |
|---|---|---|
| Splits/metadata edits | Record durable invalidation and enqueue | Queued |
| Document execution, voiding or status changes | Record durable invalidation and enqueue | Queued |
| Hire-right attachment or removal | Record durable invalidation and enqueue | Queued |
| Sample-clearance ruling | Record durable invalidation and enqueue | Queued |
| AI-provenance ruling | Record durable invalidation and enqueue | Queued |
| Staff correction | Record durable invalidation and enqueue | Queued, with an optional immediate worker kick |

A staff action may appear immediate by invoking the worker after commit, but it must still create the durable job first. Correctness must not depend on the HTTP request remaining alive.

## 3. Transaction coupling

### The evidence save should fail when durable invalidation fails

Otherwise: a composer or sample disclosure commits, queue insertion fails, the current assessment remains "Rights ready," and nothing is guaranteed to revisit it. That is the unsafe money error.

Therefore the evidence mutation and invalidation insertion must share a database transaction, preferably through database triggers on every authoritative evidence table. The current application has many independent mutation routes, so relying on every route author to remember a second RPC is unsafe.

### The evidence save should not wait for recomputation

Against inline recomputation: split sheets can affect many songs; assessment computation, holds and current-pointer CAS enlarge artist-facing transactions; a clearance worker failure would block unrelated creative work; existing producers already span multiple database calls; starting from a split-sheet/document row risks violating the commercial lock order.

> Fail the save if durable invalidation cannot be recorded. Do not fail it because asynchronous recomputation later fails.

A failed recomputation leaves the job uncovered, so reads remain safely "Clearance required." For external webhooks, a database failure should return a retryable error and rely on existing provider-event idempotency.

## 4. Fan-out

Synchronous recomputation does not survive project-level fan-out safely.

A project-level attachment with `track_id = null` must: identify the project's captured songs as reassessment candidates; insert their invalidations with one set-based statement; never treat the null-track document as applicable merely because those jobs exist; let C1 independently establish applicability for each exact song; return `not_applicable` until that affirmative relationship exists.

Do not run twelve complete assessment/hold transactions inside the artist's attachment request.

The plan must state a fan-out bound. If the repository has no enforced maximum songs per project, it cannot claim this work is bounded. At minimum, test the largest supported release and use batched worker claims.

## 5. Minimum durable queue

`LISTEN/NOTIFY` is insufficient. Migration 254 needs at least one durable table, e.g. `crate_clearance_reassessment_jobs`, with: `id`, `crate_song_id`, `producer`, `source_key`, `event_kind`, `idempotency_key`, `state` (pending, leased, completed, failed_terminal), `attempts`, `available_at`, `lease_owner`, `lease_expires_at`, `lease_generation`, `last_error`, `covered_by_assessment_id`, `created_at`, `completed_at`.

Required behavior: never delete jobs; deduplicate producer retries with an idempotency key; claim using `FOR UPDATE SKIP LOCKED`; increment a fencing generation on each lease; reject completion from an expired/stale generation; retry with backoff; terminal failure remains visible and keeps clearance stale.

This table belongs behind the migration-248 boundary: owner `funun_crate_evidence`, RLS enabled, zero policies, `service_role` has at most SELECT, writes only through narrow `SECURITY DEFINER` functions, locked `search_path`, EXECUTE revoked from PUBLIC/anon/authenticated.

Because queue state must change, do not attach the unconditional append-only trigger to this mutable projection. Preserve auditability by never deleting rows and tightly constraining permitted state transitions in the writer functions.

## 6. Read-time staleness guard

This dominates the add/remove proposal, but it must not be timestamp-based. Do NOT implement `assessment.created_at >= newest_evidence.updated_at` — timestamps and sequence allocation do not reliably represent transaction commit order.

Use explicit coverage:

> A current assessment is usable only when no committed reassessment job for that song remains without `covered_by_assessment_id`.

A worker must atomically: claim specific invalidation IDs; recompute from current evidence; lock the Crate song first; verify the expected current-assessment pointer/version; insert the new assessment and items, or record a verified no-change result; create holds for every actual assessment advance regardless of direction; mark exactly the claimed invalidations as covered; advance the current pointer with CAS; abort the entire transaction if CAS or lease fencing fails.

Any invalidation committed during that transaction remains uncovered and immediately makes the result stale again.

Buyer behavior while stale: catalogue visibility may remain, per D-11; badge reads **Clearance required**; requests may record interest only if product rules permit; licence execution, payment and delivery are a hard refusal.

## 7. Lock order

An inline recomputation started inside a split-sheet save is unsafe. It begins by locking a document row and would later need the song, current assessment/approval state, artifacts, holds and possibly requests. Commercial operations acquire the song first. That creates an inverted lock graph and a plausible deadlock.

The queue worker can obey: Crate song → current approvals → current artifacts → assessment/current pointer → manifest head → license requests, in stable UUID order.

The producer transaction should only insert invalidation jobs. It must not create assessments, holds, manifests or request mutations.

Migration 254 still needs two-session concurrency tests covering: evidence change versus assessment advance; two assessment workers for one song; assessment advance versus hold decision; assessment advance versus execution/payment; project-level fan-out in a different song order; lease expiry followed by stale-worker completion.

## Recommended migration 254 functions

**`crate_enqueue_clearance_reassessment(...)`** — song ID, producer kind, source key, event kind, deterministic idempotency key, actor/reason. Narrow SECURITY DEFINER; inserts one durable invalidation/job; no assessment computation; no commercial row locks; idempotent retry returns the existing job.

**`crate_claim_clearance_reassessment_jobs(...)`** — worker ID, limit, lease duration. `FOR UPDATE SKIP LOCKED`; stable song ordering; increments attempts and lease generation; returns generation-fenced claims.

**`crate_advance_clearance_assessment(...)`** — song ID, expected current assessment ID/version, claimed job IDs and lease generations, validated C1 assessment items, evidence fingerprint, reason, actor. Song-first lock order; verifies every claimed job belongs to the song and active lease; inserts immutable assessment and item rows; advances the current pointer with CAS; creates holds on every actual advance without classifying direction; covers claimed jobs; raises on any lost CAS or fencing failure so nothing partially commits.

**`crate_complete_clearance_reassessment_no_change(...)`** — used only after the worker recomputes and proves the resulting fingerprint/items equal the current assessment. Covers the claimed invalidations without advancing the assessment or creating holds. Records an auditable no-change resolution. Must not infer no-change merely from event type.

**`crate_clearance_is_current(...)`** — returns true only when a current assessment exists AND no committed invalidation remains uncovered. All future buyer and commercial gates must consume this predicate rather than interpreting timestamps or queue states independently.

## Required tests before migration 254 is cleared

1. Adding a composer regresses a formerly ready song.
2. Adding a sample disclosure regresses a formerly ready song.
3. Adding a negative AI ruling regresses a formerly ready song.
4. Adding hire evidence reveals an unaccounted party.
5. Removing erroneous evidence improves an assessment.
6. Both improvement and regression advances create holds.
7. Null-track evidence remains not applicable.
8. Project fan-out only queues candidate songs.
9. Queue insertion failure rolls back the evidence mutation.
10. Recompute failure does not roll back a committed mutation but keeps reads fail-closed.
11. A new invalidation committed during recomputation is not accidentally covered.
12. Two workers cannot both advance the same assessment version.
13. A stale lease holder cannot complete after reacquisition.
14. A no-change event produces no new assessment or hold.
15. Buyer reads and execution gates reject an uncovered invalidation.
16. Direct queue-table writes by service_role, authenticated and anon fail.

## Final recommendation

The add/remove rule does **not** survive. Adopt instead:

> Every clearance-relevant evidence mutation atomically creates a durable per-song invalidation. All six producers use the same path. Reassessment is queued. A current assessment is usable only when every committed invalidation is explicitly covered. Every actual assessment advance creates the same holds in both directions. No code classifies an advance as better or worse.

This is safer, bounded, compatible with migration 248, and gives migration 254 concrete writer and worker contracts without coupling artist saves to commercial recomputation.
