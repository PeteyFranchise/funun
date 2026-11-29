# Codex prompt — remediation check on migration 248 (the SECOND and FINAL round)

**Sent:** 2026-11-27 · **Branch:** `feat/50.5B-crate-song-expand` · **Commit:** `b6a083b1`
**Previous review:** `CODEX-RESPONSE-261125-migration-248-adversarial-review.md` — NO-GO, eight MEDIUM
**Local worktree:** `/private/tmp/funun-505b`

---

Remediation check on an UNAPPLIED PostgreSQL migration. Review only: no apply, no push, no
deployment, no `supabase db push`, no external state change.

## This is round two, and round two is the last one

Phase 50.5 is now governed by an eight-point termination rule, adopted because the previous
plan-revise-review loop produced **nine revisions and six consecutive NO-GO verdicts without
shipping**. Criterion 7 reads:

> One adversarial review, one remediation check. The first review finds blockers, the second
> verifies those blockers. **If a third round discovers another structural blocker, the mandatory
> response is to cut the slice smaller or request an owner decision, not produce another full-plan
> revision.**

So: verify the eight fixes. **If you find something new and structural, do not write it up as "M9
for the next revision."** Say explicitly whether it means (a) cut 50.5B smaller, (b) the owner must
decide something, or (c) it can be a test and a fix inside this slice during execution. That
classification is the deliverable, not another findings list.

## What changed since `21631235`

| finding | what I did |
|---|---|
| **M1** write boundary | Implemented §4.12. `funun_crate_evidence` role, `NOLOGIN NOINHERIT`, created idempotently; **all 19 tables transferred to it**; `service_role` keeps `SELECT` and loses `INSERT, UPDATE, DELETE, TRUNCATE`; **12 statement-level `BEFORE TRUNCATE` guards** behind the revoke. The narrow `SECURITY DEFINER` writers are deliberately NOT here — each arrives with the slice that needs it, so until then nothing can write, which is correct for dark slices. |
| **M2** | composite FK `(clearance_assessment_id_at_submission, crate_song_id)` → the assessment pair |
| **M3** | contract snapshot binds its manifest **twice**: same-song and same-request |
| **M4** | coverage row carries `request_id` and binds both decision and hold to it; `basis` mandatory and non-blank; `UNIQUE (request_id, accepted_assessment_id)` |
| **M5** | `(manifest_id, request_id)` → `crate_delivery_manifests (id, request_id)` |
| **M6** | supersession FK replaced with `(supersedes_artifact_id, crate_song_id)` |
| **M7** | approval self-reference CHECK added; **both** chains gain `supersedes_version` with predecessor-version adjacency and a three-column FK, so a cycle is unrepresentable rather than rejected |
| **M8** | `crate_songs.assessment_version INT NOT NULL DEFAULT 0` |

## One deliberate departure — challenge it if I am wrong

M4 asked for `license_request_execution_authority.decision_id` **NOT NULL**. **I kept it nullable**,
with a same-request composite FK when present. Reasoning: a request that never had a hold still
needs authority to execute, and there is no hold decision to name in that case, so NOT NULL would
make the first execution of an unheld request unrepresentable. If authority is only ever meant to
arise from a hold decision, then my reasoning is wrong and the column should be NOT NULL — but that
is a contract question, so say which it is rather than assuming.

## Verify specifically

1. **Does M1 actually close it?** Ownership transfer plus `REVOKE` plus `BEFORE TRUNCATE` — is
   `service_role` genuinely unable to write or truncate, or have I produced another privilege claim
   that reads well and enforces nothing? Note `service_role` carries `BYPASSRLS`, so RLS is not the
   control here; the grants are. **Is there any remaining path** — a default privilege, a
   `SECURITY DEFINER` function elsewhere in the schema, a role membership, `CASCADE` from a table I
   did not cover, or ownership of a sequence or index — that still reaches these tables?
2. **Do the new monotonic chains hold?** Approvals now carry `chain_version` and manifests reuse
   `version`. Construct a cycle, a fork, or an orphaned head if one is still possible, and check the
   origin-shape CHECKs do not forbid a legitimate first row.
3. **Did any fix break something that worked?** Especially: the coverage table now carries
   `request_id`, the approvals table has two new columns, and `crate_songs` has a new NOT NULL
   column with a default. Does anything still insert cleanly that should not, or fail that should not?
4. **Order of operations.** Nineteen `ALTER TABLE ... OWNER TO` statements run inside the same
   transaction as the `CREATE TABLE`s, and the role is created in a `DO` block above them. Is that
   ordering sound, and does the idempotent role creation behave if the role already exists from a
   previous partial run?
5. **The twelve versus nineteen question.** Twelve tables carry append-only triggers and TRUNCATE
   guards; nineteen exist. The other seven are projections and pointers that must be mutable. Is
   that split right, or is a table mutable that should not be?

## Still unverified, by anyone

**No psql, PostgreSQL, Docker or Podman on this machine or, per your last review, on yours. This SQL
has never executed.** Everything either of us has said about it is static analysis. If you have any
way to run it against a scratch database, that outranks every other check in this prompt.

## How to answer

One fenced code block, plain text. Lead with the verdict: **GO TO APPLY** or **NO-GO**. Then, for
each of M1 through M8, one line: CLOSED, or still open with the constructible scenario. Then anything
new, classified per criterion 7 as cut-the-slice / owner-decision / fix-during-execution. Concrete
over hedged.
