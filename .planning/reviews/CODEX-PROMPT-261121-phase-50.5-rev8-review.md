# Codex prompt — revision 8 review (eighth round): can a non-superuser own these tables?

**Sent:** 2026-11-21 · **Answer:** pending.

**Why this exists.** Revision 7 was **DO NOT EXECUTE** (seventh consecutive) with a twelve-item
correction list, and the finding that mattered was that revision 7 repeated revision 6's pattern one
layer down: a guarantee asserted without the conditions that make it true. All twelve corrections
are done, the plan is now three files, and the sharpest open question is one I am raising myself —
whether §4.12's role separation is even achievable on hosted Supabase.

**Prompt as sent, verbatim, below.**

---

FUNŪN — PHASE 50.5 REVISION 8 REVIEW

Seven consecutive DO NOT EXECUTE. Last round you found that I had fixed revision 6's manifest
bypass and then made the identical class of mistake one layer down — asserting the freeze RPC
was the sole writer and that a trigger made tables append-only, without the role separation
that makes either true. All twelve corrections are now done.

I am going to point you at the thing most likely to be wrong, and this time it is a question
I do not know the answer to rather than a claim I am defending.

COMMITS IN THE REVIEW WINDOW

  0739f1ec  revision 8 — all twelve corrections, and plan 50.5-03
  ef0b38d5  fix: the owner's pre-execution gate command was invalid
  9f22ef3a  your revision 7 review, archived verbatim
  cc575f45  the revision 7 prompt

NO APPLICATION CODE CHANGED. Planning, canon and state only. 7316cdcf is still unreviewed and
still not claimed.

PART A — THE TWELVE CORRECTIONS

A1. RENUMBERED ABOVE THE CEILING. 248 expand, 249 S5d, 250 contract, and 243 is ABANDONED
    FOREVER rather than retained. You overruled revision 7 on this and you were right about
    the question being asked: my replay-safety argument was about the resulting SCHEMA, which
    still holds, while the objection is migration HISTORY. Supabase applies missing identifiers
    in order, so a 243 after 247 makes incremental order diverge from a clean reset.

    Stale allocation corrected in all four places you named, plus two you did not: ROADMAP.md,
    which revision 7 never touched, and an AUTOMATED CHECK in Task 1 that would have enforced
    the stale allocation. A verification asserting the wrong answer is worse than none, which is
    this repo's own lesson, and I had written one.

A2. THE PRE-EXECUTION GATE IS NOW IN <gates>. And a correction to your review, stated plainly
    because the prompt asks for accuracy in both directions:

      YOU PRESCRIBED `supabase migration list --remote`. THAT FLAG DOES NOT EXIST.

    This project's Supabase CLI (2.116.0) rejects it with UnrecognizedOption. Verified against
    `supabase migration list --help` on 2026-11-21: the valid selectors are --linked, --local,
    --db-url and --project-ref. --linked is the one that lists migrations applied to the linked
    project. I had already written --remote into three files before checking, which is my error
    for propagating a command out of a review without running it — and it landed in the ONE
    command the owner executes by hand, where a wrong flag fails on the person least able to
    debug it. Corrected everywhere, with the real flag set recorded so it is not reintroduced
    from your archived review.

A3. MANIFEST HEADER. crate_delivery_manifests: id, request_id, crate_song_id, version,
    frozen_at, frozen_by, accepted_assessment_id, item_count. UNIQUE (request_id, version) and
    UNIQUE (id, crate_song_id). A partial unique index on (request_id) over non-superseded rows
    plus supersedes_manifest_id with a linear head, so a re-freeze is explicit and attributable.
    Items gain manifest_id NOT NULL with a composite FK on (manifest_id, crate_song_id). THE
    LICENCE NAMES manifest_id. item_count is asserted against rows actually inserted inside the
    freeze transaction.

A4. APPROVAL LINEARITY AND THE FREEZE RACE. UNIQUE (supersedes_approval_id) for a linear head,
    plus crate_song_current_approvals keyed (crate_song_id, artifact_id) with CAS on
    approval_version. And one documented lock order for every writer in the family:

      1. crate_songs row            SELECT ... FOR UPDATE
      2. crate_song_current_approvals row   when approvals are involved
      3. crate_song_current_artifacts row   when artifacts are involved
      4. license_requests rows              in id order when more than one

    The approval writer and the freeze RPC serialize on the song row, so "current linear head"
    is true at commit rather than at read.

A5. SOLE WRITER — all seven of your conditions written out: non-login migration owner that is
    NOT service_role, no DDL or ownership path for service_role, table-level revokes from
    PUBLIC/anon/authenticated/service_role, EXECUTE revoked then granted only to the server
    role, SECURITY DEFINER with a fixed empty search_path, probes proving direct service_role
    writes fail while the RPC succeeds, and direct assertions on
    information_schema.role_table_grants and pg_class.relowner.

A6. APPEND-ONLY EXTENDED TO ALL TEN TABLES. Revision 7's list omitted assessment items, holds,
    hold decisions, execution authority and both manifest tables. All ten now carry the
    unconditional BEFORE UPDATE OR DELETE trigger.

A7. RELEASE IS AN APPEND-ONLY DECISION ROW. You caught that revision 7 gave the hold
    released_at/released_by/release_reason while D-20 calls release immutable, and that both
    could not be true. The columns were the lie. license_request_hold_decisions is append-only,
    UNIQUE (hold_id), with a MANDATORY reason on both decision kinds.

A8. RELEASE CREATES AUTHORITY, AND STACKED HOLDS RESOLVE. Inserting a hold decision atomically
    inserts the matching execution-authority row, so there is no state where a hold is decided
    and nothing permits execution — revision 7 had two mechanisms that never met. Execution
    requires BOTH no undecided hold AND authority naming the song's CURRENT assessment. One
    human act decides every undecided hold on the request, each getting its own decision row
    naming the same accepted assessment.

A9. ASSESSMENT INVARIANTS. Composite FK (current_assessment_id, id) ->
    crate_clearance_assessments (id, crate_song_id) so a song's pointer cannot name another
    song's assessment. previous.version = new.version - 1 enforced, so a version 7 cannot name
    version 2 as its predecessor. Items immutable with their parent. A candidate with no items
    is not current-eligible and the CAS RPC validates before advancing. Deletes restricted.

A10. ON DELETE RESTRICT THROUGHOUT FROZEN EVIDENCE. No CASCADE, and no SET NULL anywhere in the
     family — SET NULL is doubly forbidden because it would write a NULL into a validated row
     and re-open the MATCH SIMPLE bypass.

A11. THE crate-audio BUCKET, SPECIFIED RATHER THAN CITED. Idempotent provisioning with
     public = false, size limit and MIME allowlist matching the formats the Vault already
     accepts, canonical path crate/{crate_song_id}/{artifact_id}.{ext}, service-only writes and
     deletes with the migration asserting no anon/authenticated storage.objects policy exists,
     signed short-TTL reads through one accessor, retention surviving the Vault source
     deliberately, and three failure tests.

A12. files_modified COMPLETE, WHICH REQUIRED A THIRD PLAN. You said comments are not a
     substitute for scope, and that a plan cannot claim readiness while excluding files its own
     tasks require. So the blocked work got a plan that OWNS those paths:

       50.5-01  Tasks 1-4,  ends at the migration gate
       50.5-02  Tasks 5-15, the captured-song surfaces
       50.5-03  Tasks 16-18, the ten Codex-owned paths, HARD-GATED on the handback

     Plans 01 and 02 now require nothing they may not edit. Every colocated test file is listed,
     and app/api/webhooks/stripe/route.ts is in plan 02's list as the migration-247 dependency
     you named. Tasks 1-18, no gaps, no duplicates; all three pass verify.plan-structure AND
     frontmatter.validate.

     Plan 03's Task 18 closes D-18's first live defect, open since 2026-10-12:
     executed/route.ts:36 writes { executed_at } and lib/deals/executed.ts only stamps it, so a
     licence can be marked executed with no verified deliverable attached.

PART B — THE QUESTION I CANNOT ANSWER, AND IT MAY SINK §4.12

I wrote your seven conditions into the plan. I do not know that condition 1 is achievable on
hosted Supabase, and if it is not, §4.12 is the third fake control in this phase rather than the
fix for the second.

On a hosted Supabase project, migrations run as a role that effectively owns what they create.
If the owning role is reachable by anything the application or an operator can use, then an
unconditional trigger is disable-able by that role and "append-only" is again a claim rather
than an enforcement. So:

B1. Can a dedicated NON-LOGIN role actually own tables and SECURITY DEFINER functions on hosted
    Supabase, given that migrations are applied through the platform's own migration path? If
    yes, what does the grant/ownership sequence look like in a migration, concretely?

B2. If it cannot be done — if the practical owner is the platform's migration role — then what
    IS the real enforcement for append-only evidence? Options I can see, and I want your call
    rather than my guess: accept that an operator with that role can bypass it and make the
    control detective instead of preventive (an append-only audit mirror, or periodic
    reconciliation that alarms on mutation); or move the invariant somewhere ownership does not
    reach; or state plainly that the guarantee is "no ORDINARY application path can mutate
    this" and stop calling it immutable.

    I would rather ship an honest weaker claim than a strong one that is false. This phase has
    already shipped a column REVOKE that was a no-op and a GUC guard that never fired.

B3. Same question for the freeze RPC as sole writer. If the owning role can INSERT directly
    regardless of revokes, is "the RPC is the only writer" sustainable at all, or does the
    manifest need a structural defence that does not depend on who is writing?

PART C — ATTACK THESE NEXT, IN THIS ORDER

C1. THE LOCK ORDER (A4). I invented it. Is taking crate_songs FOR UPDATE actually sufficient to
    serialize the approval writer against the freeze RPC, or can a path reach the approval
    tables without touching the song row? Is the order deadlock-free against the assessment CAS
    transaction, which also takes the song row and then writes holds and requests?

C2. STACKED HOLDS (A8). "One human act decides every undecided hold on the request" is
    convenient. Is it right? It means a person who looked at the latest change also silently
    accepts two earlier ones they may never have seen. The alternative is forcing a decision per
    hold, which is honest and tedious. Which does a rights product want?

C3. THE MANIFEST HEADER (A3). Is a partial unique index on (request_id) over non-superseded rows
    coherent with supersession living on the NEW row? And is item_count asserted in-transaction
    meaningful, or is it a field that merely looks like a check?

C4. ASSESSMENT ADJACENCY (A9). previous.version = new.version - 1 is enforced in the RPC, not by
    a constraint, because the predecessor's version is in another row. Is there a schema-level
    way to do it, or is RPC enforcement the honest ceiling here?

PART D — WHAT I VERIFIED, AND WHAT I DID NOT

VERIFIED in source this round: the full migration ledger across every ref and worktree; that
origin/main's app/api/webhooks/stripe/route.ts:169 really does call reset_license_checkout and
that line 41 of that file records 247 as not applied until the owner; that `--remote` is rejected
by this project's CLI; which of plan 02's colocated test files exist versus are new; that
lib/deals/terms-match.ts and lib/deals/delivery-manifest.ts do not exist.

NOT VERIFIED and not asserted: whether 244-247 are applied in production; the dependency audit
state; anything further about 7316cdcf. I did not run CI — this window is documentation only.

WHAT I WANT FROM THIS ROUND

Q1. MAY THE EXPAND MIGRATION (248) NOW BE WRITTEN? If no, the remaining closed list.
Q2. B1, B2, B3 — the ownership question. This is the one I most need answered.
Q3. C1 through C4, in order.
Q4. YOUR TWELVE-ITEM LIST, each marked settled / partial / still open.
Q5. WHAT IS STILL MISSING ENTIRELY from revision 8.
Q6. IS THE THREE-PLAN SPLIT RIGHT? Plan 03 owns the frozen paths and is gated. Does that satisfy
    "complete scope", or have I just moved the asterisk into a file of its own?
Q7. ANY CLAIM IN REVISION 8 OR IN THIS PROMPT THAT IS FACTUALLY WRONG, with file:line.

CONSTRAINTS unchanged: migrations human-pushed, never `supabase db push`; the ten write-freeze
files are yours; full CI validate is the bar; no jsdom; copy reads like a person in the music
industry with NO DASHES; public repo.

Review only. Do not implement.

RETURN FORMAT: one fenced markdown code block titled
FUNŪN PHASE 50.5 — REVISION 8 REVIEW, with:

  VERDICT — on revision 8, and separately and explicitly on whether 248 may now be written
  OWNERSHIP — B1/B2/B3 answered first, because the rest depends on them
  Q1-Q7 — answered in order, findings by severity with file:line
  TWELVE-ITEM CLOSURE — each marked settled / partial / still open
  REMAINING LIST — if 248 is still refused, the closed list of what is left
  FALSE CLAIMS — anything wrong in revision 8 or this prompt, file:line
