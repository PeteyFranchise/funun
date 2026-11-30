# CODEX PROMPT — 2026-11-29 — the 250 contract number, and whether lyric_blocks is a clearance producer

Two questions blocking C2a revision 2. Archived per the standing rule. NOT COMMITTED — the owner
has withheld commit authorization for this work.

---

## HOW TO FORMAT YOUR ANSWER, READ THIS FIRST

Return your ENTIRE answer inside ONE single fenced code block so it can be copied in one action.

**The reason previous answers came back broken into pieces:** they contained triple-backtick
fences inside the answer, which terminate the outer fence early and split it.

So, inside your single outer fence:

- Do NOT use triple backticks anywhere.
- Show SQL, code, file paths and tables using FOUR-SPACE INDENTATION instead.
- Use plain hyphens and simple text tables. No nested fences of any kind.

One block. Nothing before it, nothing after it.

---

You are advising on **Funūn**, a music rights and sync-licensing product (Next.js 15, TypeScript,
Supabase/Postgres 17.6). The repository is at /Users/peterzora/Desktop/funun and is PUBLIC.

Both questions block slice C2a, which creates a clearance invalidation ledger. You have reviewed
this work before and your reassessment architecture was adopted: every clearance-relevant
evidence mutation atomically writes a durable per-song invalidation in the evidence mutation's own
transaction, reassessment is queued, and an assessment is usable only when every committed
invalidation is explicitly covered.

---

# QUESTION 1 — which number does the Phase 50.5 CONTRACT migration get?

## The conflict, verified in source today

Two tracked planning documents disagree.

    .planning/phases/50-crate-submissions-door-valve-rights-enforcement/50-SLICE-SEQUENCE.md:569
      | **250** | **Phase 50.5 CONTRACT** (`250_crate_song_contract`) |

    50-SLICE-SEQUENCE.md:526
      "Phase 50.5 owns **248** expand and **250** contract; **243 is abandoned**"

    .planning/phases/50.5-buyer-song-unit/50.5-04-PLAN.md:15
      still names supabase/migrations/250_crate_song_contract.sql as a file it creates

Against that:

    .planning/phases/50.5-buyer-song-unit/50.5-DECOMPOSITION.md
      records an OWNER DECISION dated 2026-11-27 retiring the "exactly two migrations" rule, with
      this reasoning, quoted verbatim:

      "The hazard is ordering, not file count, and it is why 250 cannot stay the contract number.
      A clean database replay runs 248, 249, 250, 251 in order. If 250 contracted the transitional
      schema while 251 was a later expand, the replay would contract before its own consumers
      existed, and a freshly reset database would behave differently from production's incremental
      history. So: do not reserve a low contract number across parallel slices. Allocate migration
      numbers at merge time against the current production ceiling, not by reserving future
      numbers on a branch."

## Verified state of the migration directory on origin/main

    applied in production: ... 247, 248, 251, 252, 253
    ceiling: 253
    absent: 243 (abandoned), 249 (claimed by 50-07-PLAN.md for slice S5d), 250, 232 (documented gap)
    next free: 254

C2a would create 254. C2b would create 255. C2c would create 256.

Also relevant, a live tripwire:

    __tests__/migration-248-review-fixes.test.ts:355
      asserts that supabase/migrations/254_crate_review_captured_artifact.sql must NOT exist
      (that was a promotion migration cut from slice 50.5B). A differently-named 254_* is fine.

## What I want from you

1. Is the 2026-11-27 reasoning correct? Specifically: does a contract migration numbered BELOW a
   later expand actually produce a divergence between a clean replay and production's incremental
   history, or is that overstated?
2. If it is correct, what should the contract number become, given numbers are to be allocated at
   merge time rather than reserved? Is "allocate at merge time" itself workable when two planning
   documents need to name the file before it exists?
3. Exactly which documents need correcting, and what should they say instead so this does not
   resurface? Name them.
4. Is there any argument for KEEPING 250, for example that the contract will in fact be the last
   thing Phase 50.5 ships and therefore nothing will be numbered above it?
5. Is there a mechanism that would prevent this class of drift, rather than fixing this instance?
   The repository already has text-lock tests over migrations.

---

# QUESTION 2 — is `lyric_blocks` a clearance producer?

## Why it was raised

    supabase/migrations/135_*.sql:200-207, verbatim from the comment:

      "PERFORMER RULE. The two people-columns mean different things and must not be merged.
      `author_user_id` is the writer badge; it is set automatically from whoever wrote the block
      and it is the fact that MOVES SPLITS. `performers` is the declared singer cluster; it moves
      CREDITS and never splits."

Splits decide who owns what share, which decides who gets paid. Splits are one of the three
blocking clearance facts. If adding a verse can add a writer, that looks like it should force a
clearance reassessment. `lyric_blocks` is currently in NO producer list.

## What I found when I checked the code, with the search space stated

Search space: every file in lib/ and app/ mentioning `lyric_blocks`. Ten files. Three of those
also mention splits. Of those three, the only API route is:

    app/api/works/[workId]/passport/discovery/route.ts:123
      service.from('lyric_blocks').select('id, position, block_type, custom_label, text, updated_at')

    note: author_user_id is NOT selected.

    app/api/works/[workId]/passport/discovery/route.ts:125
      service.from('split_sheets').select('id, status, updated_at,
        split_sheet_parties(collaborator_id, user_id, name, role, split_percentage)')

So the shares come from `split_sheet_parties.split_percentage`, not from lyric blocks. And:

    lib/split-sheets/agreement.ts:68
      "Ownership shares in this split sheet are fixed as of the date signed."

The project's own CLAUDE.md cites the 135 comment as a CAUTIONARY tale: a design wave once
proposed building arrangement sections out of `lyric_blocks`, and the objection was that it
"would have attributed a writing credit that moves money to whoever added an instrumental break."

## My tentative conclusion, which I want you to attack

`lyric_blocks` is NOT a clearance producer today, because no clearance fact derives from
`author_user_id` in code. The split sheet is the real producer and is already in the list. The 135
comment states the column's intended SEMANTIC weight as a warning against repurposing it, not a
description of current behaviour.

But I would add a tripwire: if anyone later wires `author_user_id` into split computation, it must
become a producer in the same change.

## What I want from you

1. Is my conclusion right? Attack it. Is there a path from `lyric_blocks.author_user_id` to a
   clearance fact that my search space missed? Consider database triggers, views, generated
   columns, RPCs and anything in supabase/migrations rather than only application code, since I
   searched lib/ and app/ only.
2. If a human uses the writer badge to decide what goes on a split sheet, does that make
   lyric_blocks an UPSTREAM producer worth enqueueing, or is the split sheet edit the correct and
   sufficient trigger point?
3. Is a comment that asserts "this MOVES SPLITS" while no code moves a split a defect in its own
   right? This project has a standing rule about names and labels that assert more than the data
   carries. Should the comment be corrected, or is it correctly describing intent?
4. What is the cheapest durable tripwire so that wiring author_user_id into splits later cannot
   silently skip the producer list?
5. Same question for `work_versions`, which is the other table I am unsure about:
   lib/catalogue/track-work-link.ts suggests a caller may scope version-level `ai_entries` to a
   graduated master's `work_version_id`, which would make it an AI-provenance input.

---

Remember: ONE fenced block, four-space indentation for all code, no triple backticks inside.
