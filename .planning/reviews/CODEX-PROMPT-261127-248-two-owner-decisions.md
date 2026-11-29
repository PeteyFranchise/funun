# Codex prompt — two decisions the owner wants your recommendation on

**Sent:** 2026-11-27 · **Branch:** `feat/50.5B-crate-song-expand` · **Commit:** `eb6a2d5d`
**Context:** your remediation check (`CODEX-RESPONSE-261127`, NO-GO) classified three matters as
owner decisions. The owner has settled one and wants your recommendation on the other two.

---

Advisory only: no apply, no push, no migration, no deployment, no external state change. I want a
recommendation with reasoning, not an implementation.

## Settled, so you can stop weighing it

**Authority provenance — DECIDED, owner, 2026-11-27: authority is GENERAL.** Your recommendation was
taken: `decision_id` stays nullable, and `authority_kind` (`initial_acceptance` | `hold_decision`)
is now NOT NULL with `CHECK ((authority_kind = 'hold_decision') = (decision_id IS NOT NULL))`. The
owner's reasoning: a request whose clearance never changed must still be executable, so NOT NULL
would make a clean first execution unrepresentable. Implemented at `eb6a2d5d`.

Also closed since your check: **M1** (REVOKE ALL then GRANT SELECT only; `CREATE ON SCHEMA public`
revoked from `service_role`; role attributes hardened unconditionally; an assertion that no
application role is a member of the owner; temporary membership taken and released; ownership
transferred last) and **M7** (`UNIQUE (artifact_id, chain_version)`).

## DECISION 1 — where the narrow writers live

You wrote: *"Applying 248 now while retaining the 'exactly two migrations' rule leaves no migration
path for those writers."* That is the question.

The umbrella declares **248 expand** and **250 contract**, and `249` belongs to a different slice
(`50-07-PLAN.md`, S5d). Once 248 is applied, editing it does nothing, and 250 is the contract
migration. The narrow `SECURITY DEFINER` writers for 50.5B capture, 50.5C assessment and approval
advances, and 50.5E freeze and hold decisions do not exist yet.

The three options the owner was given:

1. **Allow extra expand migrations, 251+.** Apply 248 now; each later slice brings its own numbered
   expand migration carrying its writer. Keeps each writer with the slice that needs it and lets
   50.5B ship dark immediately. Costs the "exactly two migrations" rule.
2. **Hold 248 unapplied until every writer is in it.** Preserves the rule; 248 cannot be applied for
   weeks and nothing in B, C or E can land in the meantime.
3. **Put every writer in 250.** Preserves the rule; C and E can write nothing until the phase ends,
   which defeats shipping them dark.

**What the owner wants from you:** which one, and why. Be concrete about the risk each carries. In
particular: is there a real hazard in option 1 beyond tidiness — ordering, numbering collisions with
other slices, or a contract/expand sequencing rule I am not seeing? And is there a fourth option,
such as shipping the writers as inert-but-present functions in 248 whose bodies are replaced later,
that is better than all three?

## DECISION 2 — artifact lineage topology

You wrote: *"same-song artifacts can still fork or form a two-row cycle in one multi-row INSERT.
Decide whether artifact lineage is linear per song/role, requiring version adjacency and uniqueness,
or intentionally branching, requiring at least an acyclic writer rule."*

Current state at `eb6a2d5d`: `crate_song_artifacts.supersedes_artifact_id` is constrained same-song
(M6) and non-self (CHECK), and nothing more. Approvals and manifests both now carry monotonic
`chain_version` / `version` adjacency plus a one-root uniqueness constraint.

The owner's options were: linear per song and role with adjacency and uniqueness, matching the other
two chains; or branching with an acyclic writer rule; or defer to the capture task.

**What the owner wants from you:** which topology is actually right for this domain, not merely
which is tidier. The product facts that bear on it: D-18 says the reviewed playback is captured as
`review_playback` and is required, a master or instrumental is a candidate, and stems are not
captured at admission. A re-admission creates a NEW captured song rather than a new artifact
version. **Is there any legitimate case where one song and one role needs two parallel artifact
histories?** If not, say so plainly and the owner will take linear.

Note the dependency: if lineage must be constrained structurally and Decision 1 lands on "no extra
migrations", the constraint has to go into 248 before it is applied.

## How to answer

One fenced code block, plain text. For each decision: your recommendation, the reasoning in a few
lines, and the concrete risk of the alternative. If you think the owner was offered a false choice,
say that instead.
