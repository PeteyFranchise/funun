# Codex prompt — adversarial review of the Buyer Song Unit plan (Phase 50.5)

**Sent:** 2026-10-12 · **Answer received** — verdict DO NOT EXECUTE, see `CODEX-RESPONSE-261012-phase-50.5-plan-review.md`. (Header corrected 2026-10-12; it had been left stale.)
**Follows:** the per-song correction and buyer-unit answers. This is the first *written plan* built on
them, and the owner asked for it to be reviewed before execution.

**Prompt as sent, verbatim, below.**

---

You recommended a dedicated, blocking **Buyer Song Unit** phase and gave a 16-step sequence. I have
written that phase as an executable plan: **`.planning/phases/50.5-buyer-song-unit/50.5-01-PLAN.md`**
(8 tasks, migration 243). Read it in the repo.

**Review it adversarially. Do not refine it — try to break it.** My record on project-versus-song in
this phase is four wrong calls: the original visibility defect, leaving clearance on the project
aggregate in S5b revision 1, proposing a scope table that would have enshrined the conflation, and
claiming a three-fact clearance set. The owner caught one, you caught three. A reply that broadly
approves is worth little from me; a reply that finds the fifth is worth a lot.

Review/design only — do not implement, commit or revert.

## What changed since your last answer

- **The preflight is CLEAR** (owner-run, 2026-10-11T23:15Z). All nine buyer-domain tables at zero
  rows: `sync_listings`, `buyer_shortlists`, `project_license_terms`, `license_requests`,
  `license_request_tracks`, `selects`, `selects_tracks`, `selects_reactions`,
  `selects_track_engagement`. You were right to refuse D-4 twice; checking cost one command. Result
  recorded at `.planning/phases/50-crate-submissions-door-valve-rights-enforcement/50-PREFLIGHT-RESULT-261011.md`.
- **Migration ordering resolved:** 50.5 takes **243**, S5d moves to **244**, because 50.5's schema is
  S5d's prerequisite and migrations apply in numeric order. `50-07-PLAN.md` still says 243; that move
  is 50.5 Task 8 and is logged as a blocking conflict so neither file is written first.
- **D-15 locked** the NO-GO and this phase. **D-13** (per-song) and **D-14** (copyright encouraged,
  not required) are locked. The counsel set went out, including a question built from your correction:
  *when may a broader agreement count as authority for one song that merely shares a project with it?*
- **Ceiling re-verified** after the owner's `supabase db push`: 238 files, highest 242, 243 free
  across `main` and every `.claude/worktrees/*/`. The push re-applied the existing set.

## Coverage of your eight Q6 findings — I checked, and two are absent

| # | finding | where it landed |
|---|---|---|
| 1 | Crate card project-shaped | 50.5 Tasks 1-2 |
| 2 | `project_license_terms` inherited by siblings | 50.5 Tasks 3-4 |
| 3 | `buyer_shortlists` cannot name a song | 50.5 Tasks 3-4 |
| 4 | Selects sibling attribution | **deferred** — H-2 fenced, stays S5b Task 8, and now also waits on 50.5 |
| 5 | Funūn authority absent from `trackClearance` | **deferred** — I treated it as a clearance fact for S5b/S5d, not a buyer-unit fact |
| 6 | staff worklist + admit audit report project-shaped clearance | **NOT IN THIS PLAN** |
| 7 | Stage 3 project sums shown beside one representative song | **NOT IN THIS PLAN** |
| 8 | metrics dedupe by project | 50.5 Task 6 |

**Q-A. Are findings 6 and 7 misallocated?** I left them to S5b on the theory that they are *clearance*
defects rather than *buyer-unit* defects. But both are **staff-visible wrong answers about a song**,
and your own ranking put them above metrics, which I did include. Should they be in 50.5? If they
belong to S5b, say so explicitly so the allocation is a decision and not an omission.

**Q-B. Is deferring finding 5 right?** Funūn's own authority to license is arguably the most
load-bearing fact of all, and it is absent from the clearance evaluator entirely. I put it in S5b's
corrected six-fact model. Is that the right home, or does the buyer unit need it earlier?

## The specific things I want attacked

**Q1 — Does the plan actually make the mismatch impossible, or does it mask it again?** This is the
question my last three attempts failed. Read Tasks 1-5 and tell me whether any of them leaves a path
where a project-shaped fact reaches a buyer or staff member as a song's answer.

**Q2 — Task 1's pagination.** Today `.range(from, to)` pages PROJECTS, so per-song rows make page size
unpredictable. I forced a stated decision rather than choosing, because a silently variable page size
reads as a broken catalogue. **Which approach is correct** — page the exposed songs directly (a
different query shape, possibly a view or a join), or keep project paging and accept variable page
size? What breaks in each? Note the catalogue is a service-role server-side query with a filter set
applied in TypeScript after the fetch, which may constrain the options.

**Q3 — Task 3's migration design.** Three changes in one file: `buyer_shortlists.track_id NOT NULL`
unique by `(org_id, track_id)`; a `track_license_terms` model; and enforcement that
`sync_listings.track_id` belongs to its `vault_project_id`.
- For the pair constraint I offered a trigger or a composite FK via a generated column and asked the
  executor to justify the choice. **Which is right here**, and is there a third option?
- I left **retain-or-retire `project_license_terms`** as an owner decision. Your position was that
  project terms may survive "only as defaults that a song explicitly adopts or that the system can
  prove apply." Is keeping it as an adoptable default actually safe, or is a table that *can* be
  inherited a standing invitation to inherit it?
- Is one migration right, or should the pair constraint be separate from the re-keying?

**Q4 — Task 5's withholding list.** I withhold usage-cleared filtering, `matched_precleared`, and
Selects publishing/rights claims. **Is that list complete?** Name any other feature currently
answering from a project-shaped fact that must be switched off rather than approximated. The test
forces each flag ON and requires the suite to fail, so it observes behaviour rather than
configuration — is that sufficient, or is there a masking path a flag cannot close?

**Q5 — Task order safety.** Tasks 1-2 (catalogue and UI, no migration) ship before Task 3's schema.
**Does that intermediate state create a user-visible wrong answer?** My reasoning: one row per song
is strictly more honest than one card per project even while shortlists cannot save a song, provided
Task 5's withholding is in place first. If that is wrong, give me the correct order.

**Q6 — Task 7, the exposure rename.** `hasPlayableMaster` is `url.trim() !== ''` and I rename it to
what it checks. **Is renaming sufficient?** You said exposure "does not independently verify that the
file is the correct, finished, licensable master." If a real playability or finality check is needed,
whose job is it — admission's staff quality judgment, a new exposure input, or something else? I do
not want to ship a rename that makes the name honest while leaving the *gap* the name was papering
over.

**Q7 — What is missing entirely?** The plan has 8 tasks against your 16-step sequence. I folded,
reordered and deferred. Name anything from your sequence that has no home in 50.5, S5b, S5c, S5d or
the counsel set — i.e. work that would simply not happen.

**Q8 — Is the blocking relationship expressed correctly?** 50.5's number sorts after 50.4 but it runs
before 50.2's and 50.4's consumer work. I put the inversion in the phase title and a `blocks:` field.
Is there a Phase 50 task that can still proceed which I have blocked unnecessarily, or one I have left
unblocked that should not be?

## Constraints

D-11, D-12, D-13, D-14, D-15 are LOCKED and not reopened. Nothing is deployed; the work sits unmerged
on `phase46-finding-handoff`. H-2 fences `lib/selects/` and `app/selects/`. Migrations are
human-pushed; the executor never runs `supabase db push`. The preflight verdict is point-in-time and
must be re-run before any push. No jsdom in this repo, so no component test can observe interaction
state — interaction claims are owner-run in a browser.

## RETURN FORMAT

One single fenced markdown code block, titled `FUNŪN PHASE 50.5 PLAN REVIEW`. Sections:

1. `VERDICT` — `EXECUTE`, `EXECUTE WITH FIXES`, or `DO NOT EXECUTE`, plus one sentence.
2. `THE FIFTH INSTANCE` — any remaining path by which a project-shaped fact reaches a buyer or staff
   member as a song's answer, with `file:line`. Say `none found` only if you genuinely found none.
3. `FINDINGS` — numbered, each with severity (`BLOCKER`/`HIGH`/`MEDIUM`/`LOW`), the task or file, what
   is wrong, and the concrete fix.
4. `ANSWERS` — Q-A, Q-B, Q1 through Q8, one short paragraph each.
5. `MISSING WORK` — anything from your 16-step sequence with no home anywhere.
6. `FALSE CLAIMS` — anything in this prompt or in the plan you found to be wrong, quoted, with the
   truth. Do not skip this section; say `none found` if none.
