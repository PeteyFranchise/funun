# Codex prompt — the migration 256 collision between Phase 42 and Phase 50.5

**Sent 2026-12-06.** Owner deferred this decision to Codex.
Archived per the standing rule: prompt verbatim, including any claims of mine that
turn out to be wrong. Response archived alongside as `CODEX-RESPONSE-261206-*`.

---

## The prompt as sent

Two phases in the Funūn repo have both claimed migration number **256**. Neither
migration has been applied to any database. I need a ruling on which one moves,
and I will follow it.

**Answer in ONE fenced code block** so I can copy it straight back.

### The facts, all verified against the repo today

**Phase 42 (Writer's Room room shell)** — branch `phase-42-execution`, cut from
`origin/main`:

- Has **written and committed six migrations, 256 through 261**, each with a
  text-lock test suite. None applied anywhere.
  - `256_work_versions_keeper.sql` — adds `is_keeper` to `work_versions`, and
    repairs migration 239's now-false guard text forward via `CREATE OR REPLACE`
  - `257_user_profiles_writer_room_tab_order.sql`
  - `258_work_room_messages.sql`
  - `259_work_room_tasks.sql`
  - `260_work_version_share_links.sql`
  - `261_work_version_share_link_opens.sql` — an access log holding personal data
- Its preflight plan (`42-01`) checked for competing claims on 2026-12-05,
  concluded 256 was free, and recorded that in a migration ledger. **That check
  was wrong** — see below.

**Phase 50.5 (Buyer Song Unit), task C2a** — lives on `phase46-finding-handoff`,
which is PR #186, open since October and ~219 commits ahead of main:

- `50.5C2a-PLAN.md` names, in its frontmatter file list:
  - `supabase/migrations/256_crate_clearance_invalidations.sql`
  - `__tests__/migration-256-crate-clearance-invalidations.test.ts`
  - `scripts/verify-256-clearance-invalidation-boundary.mjs`
- Its status line reads: *"NO-GO for migration 256 — an ordered pre-256 gate must
  clear first (see the activation gate section). D-21, 250 and the producer
  inventory are RULED. **RENUMBERED 254 to 256 on 2026-12-01** because 254 went to
  D-21 and 255 went to the pre-C2a RPC slice."*
- **The file does not exist on any branch.** `git log --all --diff-filter=A` for
  `supabase/migrations/256*` returns only Phase 42's commit.

**Shared facts:**

- `origin/main`'s migration ceiling is **255**.
- Nothing from either phase has been applied to production.
- Phase 42 is mid-execution: waves 1 and 2 are merged and green on the full CI
  validate job; wave 3 is where this was caught, by a blocking owner checkpoint
  whose entire purpose is to revalidate these numbers before anything is pushed.

### Why my preflight missed it

`42-01` searched `.planning/phases/` for claimants on numbers ≥256. Phase 50.5 has
**two** relevant migrations: an *unnumbered* "contract" migration that several
documents describe as not yet having a slot, and C2a's `256_crate_clearance_...`
which is numbered explicitly. The preflight found the unnumbered one, recorded
"the only named claimant does not hold 256", and stopped. The numbered claim is in
a file it read.

### What a rename actually costs, either way

The Phase 42 plan that caught this states the hazard in its own text:

> *"the test path is the half that gets forgotten — a text lock reads its migration
> by path, so a rename without a test update is a silent zero-assertion pass that
> prints green."*

So moving Phase 42 means **12 paths** (6 migrations + 6 text-lock suites), plus the
ledger, plus any in-file self-references, plus the probe footers that name their
own migration. Moving 50.5 means its plan frontmatter, test path and verify-script
name — three paths in a plan currently under adversarial review with an open NO-GO.

### The question

**Which phase renumbers, and why?**

Consider at least:

1. Does "first to actually write the file" beat "first to claim it in a plan"?
   Phase 42 has the file; 50.5 has the claim, and an older one.
2. Does 50.5's status matter — it is NO-GO pending an ordered pre-256 gate, and its
   number has already been moved once (254 → 256 on 2026-12-01). Is moving it again
   cheap, or is it churn on a plan under review?
3. Does Phase 42's `256` being load-bearing matter? It carries the forward repair of
   migration 239's guard text, which is referenced by number in its own probe footer
   and in the phase's label-integrity record.
4. Is there a reason to avoid the contiguous-block assumption entirely — i.e.
   should Phase 42 not hold six consecutive numbers at all, given another phase is
   actively landing migrations into the same range?
5. Whatever you rule, name the **specific** failure mode to guard against during the
   rename, given the text-lock-by-path hazard above.

I will do the renaming work. I need the ruling on who moves.
