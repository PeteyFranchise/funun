# CODEX PROMPT — 2026-11-29 — is a split sheet per-song, and is project-level attachment legacy?

The owner has made a product claim that, if it holds, dissolves the last blocking decision in
C2a. Archived per the standing rule. NOT COMMITTED.

---

## HOW TO FORMAT YOUR ANSWER, READ THIS FIRST

Return your ENTIRE answer inside ONE single fenced code block so it can be copied in one action.

Previous answers arrived split into pieces because they contained triple-backtick fences, which
terminate the outer fence early. So, inside your single outer fence:

- Do NOT use triple backticks anywhere.
- Show SQL, code and file paths using FOUR-SPACE INDENTATION instead.
- Plain hyphens and simple text tables only. No nested fences.

One block. Nothing before it, nothing after it.

---

You are advising on **Funūn**, a music rights and sync-licensing product (Next.js 15, TypeScript,
Supabase/Postgres 17.6) at /Users/peterzora/Desktop/funun. The repository is PUBLIC.

## THE OWNER'S CLAIM, which I want you to verify or break

Quoted as stated:

    "Split sheets are for individual songs, so they shouldn't be assigned to projects with
    multiple songs. Other agreements may be assigned to these projects, but not song split
    sheets."

Note the claim has two halves. **Split sheets are per-song.** **Other agreements may legitimately
be project-scoped.** Test both.

## Why this matters right now

Slice C2a builds a clearance invalidation ledger: every clearance-relevant evidence mutation
atomically writes a durable per-song invalidation, reassessment is queued, and a song whose
invalidation is uncovered reads "Clearance required" with execution, payment and delivery refused.

The last blocking decision is whether project-level evidence invalidates EVERY captured song in
the project. If it does, one unrelated split-sheet edit on a twelve-track album blocks all twelve
commercially until the drain catches up. That collides with the product's own canon
(.claude/CLAUDE.md:451):

    "A project may never lend one song's admission, metadata, documents, clearance, terms, or
    readiness to a sibling song merely because they share the same project."

**If the owner's claim holds, the question largely dissolves for split sheets** — a project-level
split-sheet attachment would be a legacy shape rather than a supported one, and fanning out from
it would mean fanning out from something the product considers wrong.

## Evidence FOR the claim, read from source today

Migration 067's own header states the doctrine outright:

    supabase/migrations/067_song_level_split_sheet_attachment.sql:9-12
      "A split sheet governs one composition, and a five-track EP nearly always has five
      different split configurations — the sheet itself has had no way to say which song it
      governs until now, and 17-05's attach route could only ever target a project, never a
      track."

So 067 exists BECAUSE project-only attachment was judged wrong.

## Evidence that the project-level shape persists anyway

    supabase/migrations/067:109-112
      CREATE UNIQUE INDEX idx_split_sheet_attachments_unique_project_only
        ON split_sheet_attachments (split_sheet_id, vault_project_id)
        WHERE track_id IS NULL;

    067 header also says it performed "a backfill of every existing project association"

    supabase/migrations/067:85-92, the join table
      split_sheet_id    UUID REFERENCES split_sheets ON DELETE CASCADE NOT NULL
      vault_project_id  UUID REFERENCES vault_projects ON DELETE CASCADE NOT NULL
      track_id          UUID REFERENCES tracks ON DELETE SET NULL

    track_id is NULLABLE and ON DELETE SET NULL, so a track delete silently converts a
    track-level attachment into a project-level one.

    supabase/migrations/018:36-41
      "vault_project_id is nullable — a split sheet can exist without a linked project."
      vault_project_id UUID REFERENCES vault_projects ON DELETE SET NULL  -- nullable (D-18)

    lib/split-sheets/attachment.ts:101
      export type AttachmentLite = { sheetId: string; trackId: string | null }

    lib/split-sheets/attachment.ts:109
      if (!a.trackId) continue

    That last line means track-level conflict detection SKIPS project-level attachments
    entirely — they participate in no conflict check.

## What I want from you

1. **Does the owner's claim hold as product doctrine?** Quote the strongest supporting and
   strongest contradicting evidence you find. 067's header supports it; does anything else
   contradict it?

2. **Is project-level attachment LEGACY RESIDUE or a LIVE SUPPORTED PATH?** This is the decisive
   question. Enumerate every write path that can create a `split_sheet_attachments` row with
   `track_id IS NULL` today — attach routes, backfills, the `ON DELETE SET NULL` conversion, any
   RPC or trigger. State your search space. If the only remaining producers are the 067 backfill
   and the cascade, the shape is residue and should be named as such.

3. **The `ON DELETE SET NULL` path deserves its own answer.** Deleting a track silently demotes a
   track-level attachment to project-level. Is that intended? Under the owner's claim it converts
   a correct record into an incorrect one, automatically, with no audit trail.

4. **Does the second half of the claim hold — that OTHER agreements may legitimately be
   project-scoped?** Which document types in `vault_documents` are genuinely project-scoped and
   which are per-song? `hire_right` and `sample_clearance` are the two that matter for clearance.
   Does `stage3.ts` treat them per-track or per-project?

5. **If the claim holds, what should C2a actually do?** My reading: a split-sheet mutation
   invalidates only the songs its attachments name by `track_id`, and a project-level attachment
   records an observable zero-match rather than fanning out to siblings. Is that right, or does
   it drop a real case?

6. **Should the project-level path be CLOSED?** If it is residue, is the correct move to forbid
   new `track_id IS NULL` attachments going forward, migrate the existing ones, and let C2a assume
   track-level only? Or is that a bigger change than C2a should carry, and C2a should simply
   handle both shapes?

7. **Is there a counterexample?** A legitimate case where one split sheet genuinely governs
   several songs — a catalogue-wide writer agreement, a co-writing arrangement covering an entire
   EP written in one session. If such a case exists the claim needs qualifying, and I would rather
   hear it now than after 254 is applied.

Be concrete and cite `file:line`. If the owner's claim is wrong, say so plainly.

---

Remember: ONE fenced block, four-space indentation, no triple backticks inside.
