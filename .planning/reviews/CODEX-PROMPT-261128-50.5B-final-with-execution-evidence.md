# Codex prompt — 50.5B final review, WITH execution evidence

**Sent:** 2026-11-28 · **Branch:** `feat/50.5B-crate-song-expand` · **Commit:** `67ab1d5e`
**Previous:** `CODEX-RESPONSE-261128-50.5B-second-round-static.md` — STATIC NO-GO, four blocking
**Worktree:** `/private/tmp/funun-505b`

---

Review only: no apply, no push, no deployment, no `supabase db push`, no external state change.

## The bar you set is now met for these four migrations

Your second round said: *"Until that happens: the SQL has never executed, and static review does not
establish that it is safe to apply."* **It has now executed.**

PostgreSQL **17.12** runs locally through npm-packaged binaries — matching production's 17.6 line,
no Homebrew compile, no admin rights. I installed a 19.0 beta first and replaced it: testing
constraint and privilege behaviour on the wrong major is worse than not testing.

**The harness is committed** at `scripts/crate-scratch-verify/` so you can reproduce rather than
trust me. Its README states what it is not.

## Your four blocking findings

| | disposition |
|---|---|
| **M1** writer role cannot lock or read | **fixed and executed.** Explicit column lists; `GRANT UPDATE (updated_at)` so `FOR UPDATE` is legal — `updated_at` over `id` so a misused grant touches a timestamp, not a primary key. All four migrations now apply. |
| **M2** every passing promotion rolls back | **254 CUT from the slice**, as you recommended. It had no caller, and whether an artifact version is a new stored object or a new evidentiary state over the same one belongs with the approval work. |
| **M3** retries cannot distinguish outcomes | **fixed.** The RPC returns `{outcome: created\|replayed, crate_song_id, artifact_path}`. The caller separates a definitive refusal from an ambiguous transport failure and **only the definitive one triggers cleanup**. A replay reports the stray copy that previously leaked. |
| **M4** check-before-commit window | **fixed and executed.** `crate_enqueue_capture_orphan` now takes the listing lock, so it waits for an open capture instead of racing it. |
| **L1** permissive XOR | `review_playback` needs exactly one basis; every other role needs none. |
| **L2** false comment claims | corrected, including the literally wrong one about foreign keys. |

## Execution results, PostgreSQL 17.12, 2026-11-28

All four migrations applied. Every probe passed.

- **Privileges:** `service_role` refused on INSERT, UPDATE, DELETE, TRUNCATE, CREATE TRIGGER, and
  CREATE in schema `public` — all `42501`. SELECT and the sanctioned writer still work.
- **TRUNCATE guard:** refused **by the trigger**, verified with `CASCADE` so a foreign key could not
  be doing the work instead. The mutable orphan queue still truncates, so the guard is not
  over-broad.
- **Capture:** digest mismatch refuses before commit; a clean capture creates exactly one
  `review_playback` resting on a review; a retry **replays** and returns the authoritative path; a
  later FAILING review blocks capture; wrong bucket, wrong path prefix, and a listing that is not
  `pending_admit` are refused.
- **Orphans:** the queue refuses a path a live artifact references and accepts a genuine stray.
- **Backfill:** the artist as operator is refused; a real operator succeeds, rests on an
  **attestation** and never a review, and the song stays `draft`.
- **Concurrency — your open question:** two simultaneous captures of one listing produced
  **created + replayed, one song, one artifact, no unhandled loser.** Enqueue **blocks** while a
  capture holds the listing lock, then refuses the now-live path.
- **SQLSTATE:** the already-captured conflict raises `23505`, which is what the TypeScript maps to a
  409. Worth knowing how that was established: my first probe appeared to confirm it and had
  actually exercised the digest check. A second probe isolating the real path showed `23505`. The
  branch is live, not dead code — but I had the wrong evidence for it initially.

## What this evidence does NOT cover — attack here first

1. **The baseline is a STUB.** `baseline.sql` creates only the objects these four migrations
   reference. Replaying all 247 priors needs Supabase extensions the harness lacks. **So nothing
   here proves these migrations compose with the real schema** — in particular whether the real
   `sync_listings`, `tracks`, `license_requests` and `user_profiles` have columns, triggers, RLS
   policies or constraints that change the outcome.
2. **The deployment role is `postgres` here, not Supabase's migration runner.** Ownership transfer
   and the membership grant/revoke dance worked — but under a local superuser. Your M1 scenario was
   specifically about a hosted runner without superuser bypass, and **that remains untested**.
3. **`service_role` here is a role I created with `BYPASSRLS`**, approximating Supabase's. If the
   real one differs in any attribute or default grant, my privilege probes are approximations.
4. **No Supabase Storage.** Everything about buckets, uploads, readback and the copy-then-hash
   ordering is still only reasoned about.
5. **Probe coverage is mine**, so it tests what I thought to test. Name anything a probe should
   cover and does not.

## How to answer

One fenced code block. Lead with a verdict: **GO to apply 248, 251, 252, 253 under a human push**,
or **NO-GO** with what remains. Be explicit about whether the stub-baseline and
non-production-role caveats are enough to withhold a GO — if they are, say what specifically must
run against the real schema first, because the owner can apply to production but cannot easily
produce a full-fidelity staging replica.

Criterion 7: this is the remediation check for the second round. Classify anything new as
cut-the-slice, owner-decision, or fix-during-execution.
