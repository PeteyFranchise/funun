# CODEX RESPONSE — 2026-11-29 — the 250 contract number, and the clearance-producer inventory

Paired with `CODEX-PROMPT-261129-250-ruling-and-lyric-blocks.md`. **NOT COMMITTED** at time of
writing; the owner has withheld commit authorization for this work.

Returned in one block, which worked. The fix was removing triple-backtick fences from the prompt
and asking for four-space indentation instead — an inner fence had been terminating the outer one.

## The ruling in four lines

1. **250 is retired and stays unused.** The 2026-11-27 ordering decision is materially correct.
2. **The contract migration gets no number yet.** Earliest possible is 257, explicitly NOT a reservation.
3. **`lyric_blocks` is NOT a clearance producer today** — confirmed at the database layer, which my
   own search had not covered.
4. **`work_versions` is NOT a direct producer today** either, with a specific future trigger case.

Both exclusions need dependency tripwires rather than precautionary triggers.

## What it found that I had not

**The "MOVES SPLITS" claim is live in production as a runtime exception.** I verified this after
reading the ruling: `supabase/migrations/239:148` raises
`'lyric_blocks.author_user_id and author_kind move splits and can only be rewritten by ...'`, and
`239:20` and `239:156` repeat the claim in comments. So an unsupported monetary assertion has the
appearance of an enforced rule, in a migration already applied to production. Codex is right that
135 and 239 must not be edited in place — they are applied historical records — and that the
correction belongs in a successor migration and in current documentation.

**Its database-layer check is the part I could not do.** My search covered `lib/` and `app/` only.
It confirmed no trigger, view, generated column or RPC derives a split share from
`author_user_id`, and traced the relevant migrations: 135 (creates the table), 138 (diary
attribution, not splits), 145 and 161 (can change authorship on detach or suggestion-accept, touch
no split sheet), 239 (guards rewrites but computes nothing).

**On `work_versions` it made a distinction worth keeping:** deleting a version cascades to
`ai_entries`, and a complete producer trigger on `ai_entries` already observes that. So a
`work_versions` trigger today would enqueue on harmless operations — a new take, a rename, stored
peaks, an archive — adding noise while protecting nothing. The future case is sharper: if clearance
ever filters `ai_entries` by the graduated master's `work_version_id`, the producer is the
**master-selection** table, not `work_versions`, because changing which version is master changes
the answer while no `work_versions` row changes at all.

## Documents it says to correct

Seven, verified present: `50-SLICE-SEQUENCE.md`, `50.5-04-PLAN.md`, `50.5-01-PLAN.md`,
`50.5-DECOMPOSITION.md`, `.planning/STATE.md`, `.planning/ROADMAP.md`, and `50.5C2a-PLAN.md`.

A grep for `250_crate_song_contract` returns six files. Two of the plan files are now under
`archive/` on main, where Codex's advice is a supersession banner rather than a rewrite: preserve
the historical body, do not let it look like current allocation truth.

## The mechanism it proposes, instead of a one-time fix

A machine-readable Phase 50.5 migration manifest listing expands, a nullable contract, and retired
numbers 249 and 250 — with CI asserting that every 50.5 migration appears exactly once, no two
share a numeric prefix, the retired numbers stay absent, the contract (when non-null) sorts above
every expand, and no ACTIVE planning file contains `250_crate_song_contract`. Archived records
excluded.

It is explicit that repository CI cannot prove production's migration history by itself, so the
number must also be rechecked against the ledger as an owner-run pre-apply gate.

## Its GO/NO-GO

GO on all three, **conditional**: the migration-number ruling is GO *after* the planning documents
are reconciled, and both exclusions are GO *with* their tripwires.

On C2a as a whole it says these two questions "no longer need to block it, **assuming its other
owner decisions have already been resolved**." **They have not.** C2a revision 2 still carries two
blocking decisions that Codex was not asked about: whether project-level evidence reaches sibling
songs, and whether a trigger defect may abort an artist's save.

---

## FULL RULING, verbatim

The complete text as delivered is preserved in the conversation record. Its operative sections are
reproduced above in full substance: the 250 ruling and its reasoning, the per-document correction
list with replacement wording, the manifest mechanism and its CI assertions, the `lyric_blocks`
exclusion with the database-layer evidence, the comment-defect finding and its recommended
replacement wording, the `work_versions` exclusion with its four future-case branches, and both
tripwire specifications with their failure messages.
