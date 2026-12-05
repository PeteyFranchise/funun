# Phase 42 (Writer's Room — room shell) — readiness note

Written 2026-12-05, immediately before `/gsd-discuss-phase 42`, from a
four-agent research pass plus a synthesis that re-verified the disputes. Every
line number here is against **`origin/main`**, not a working tree: the
researchers initially cited four different line numbers for the same ROADMAP
sections because some read a locally modified copy.

**This note is evidence, not a plan.** It exists so the discuss-phase does not
start by re-deriving facts, and so it does not start from two stale documents.

---

## The headline: nothing in the plan blocks this

The old hard blocker is gone. Phase 42's declared dependencies are Gate 0
(ground colour) and Gate 0.1 (gradient budget), `ROADMAP.md:2981`.

| prerequisite | status | citation |
| --- | --- | --- |
| **Gate 0 — ground colour** | **DONE.** Owner picked `#121214` on 2026-10-05. The roadmap's own words: *"Phase 42 is unblocked."* | `ROADMAP.md:2915` |
| **Gate 0.1 — gradient budget** | **NOT STARTED.** The only unmet declared dependency, and it blocks finishing cleanly rather than starting. | `ROADMAP.md:2929` |
| **Replacement tabs** | **SHIPPED** — see the stale-paperwork note below. | `ROADMAP.md:2951-2956` |
| **Claim Verification Gate** | **NOT RUN for 42.** Mandatory, not advisory. | `ROADMAP.md:2834`, `:2987` |
| **A plan** | **ZERO.** No `42-*` directory exists under `.planning/phases/`. | `ROADMAP.md:2985-2987` |

So the practical blocker is simply that **Phase 42 was designed in a bench
session on 2026-09-24 and never taken through planning.** Its own status line
says so: *"Designed and prototyped 2026-09-24. Not discussed, not planned."*

---

## TWO STALE DOCUMENTS. Read this before trusting either.

The canvas-vs-tabs work **shipped** as four PRs on 2026-10-04 — `9fd32764`
(#141), `5489f2cf` (#142), `a44ef3ef` (#143), `83bfc80c` (#144). Verified
independently of any paperwork: `components/catalogue/WriterRoomTabs.tsx`
exists, is imported at `WorkPage.tsx:11`, and is rendered at
`WorkPage.tsx:1725`.

But the paperwork never closed, and both documents still read as though the
decision is pending:

- `.planning/quick/261004-wr2-writers-room-canvas-vs-tabs/261004-wr2-PLAN.md`
  carried `status: "staged — not executed"` and `files_modified: []`, with no
  SUMMARY ever filed.
- `.planning/deliberations/writers-room-canvas-vs-tabs.md` carried
  *"The canvas-vs-tabs sort and the mobile case remain proposals awaiting
  ratification."*

**Both are corrected in the same commit as this note.** They are recorded here
because one of the four researchers was misled by exactly this and reported the
work unexecuted — which is the same failure that had the pre-C2a plan reading
`Task 2 — NOT STARTED` through seven merges. Stale planning records are not a
tidiness problem in this repo; they produce wrong conclusions in the next
session, and they have now done so twice in one week.

---

## What the discuss-phase should settle

**The Claim Verification Gate first.** `ROADMAP.md:2846-2860` makes it
mandatory for this wave specifically because a 2026-09-24 Codex pass found
three of its claims wrong, and *"every one came from reading part of a file and
inferring the rest"* — one of which *"would have attributed a writing credit
that moves money to whoever adds an instrumental break."* The named unverified
claims are **the take browser and the share links**.

**The item-2 wiring question, which is real but is scope, not a gate.** The
roadmap already schedules it inside the phase: *"re-verify this at discuss-phase
rather than assume the wiring is complete just because the tabs exist"*
(`:2962-2966`). The underlying fact is verified: `triggerAddAudio` is declared
at `WorkPage.tsx:881` and its only two call sites are `:1649` and `:1656`, both
composer-card variants. The Takes tab's `VersionsList` is handed no upload
prop. **So dropping the four-verb composer card today removes the only
Add-audio entry point.** That is a wiring task inside Phase 42, not a
prerequisite in front of it.

**One net-new migration.** `is_favorite` on `work_versions` does not exist:
`git grep is_favorite origin/main -- supabase/migrations/` returns five lines
across `026`, `148` and `233`, all on `collaborators`. The number is claimed at
planning time, and C2a holds 256.

**Risk-register item H3** — take share-links leaking unreleased material — is
the only register item touching Phase 42 (H1/H4/P3-P5 are 44, M2/P1/P2 are 43,
M1/M3 are 45). Its remedy is specified and has shipped precedent to copy:
`app/api/ideas/[ideaId]/share-links/route.ts` plus migration `169`. The
register's verdict is unretracted: *"this wave is not safe to plan against
unchanged"* (`ROADMAP.md:3229-3231`).

**Whether the owner still wants Phase 42 as scoped.** UNVERIFIED: no Phase 42
conversation is recorded anywhere in `.planning/` since 2026-10-05, and
`git log --since=2026-10-10 origin/main -- components/catalogue/ lib/catalogue/`
returns nothing. The room's code has not been touched in two months.

---

## Money-bug risk: none, for this phase

Phase 42 is presentation plus one boolean column. It touches no authorship, no
splits, no rights evidence.

**Phase 44 (Song Builder) is where that risk lives**, and it should not be
inherited into 42 by proximity. `lyric_blocks.author_user_id` is, verbatim,
*"the fact that MOVES SPLITS"* (`supabase/migrations/135_works_core.sql:202`)
and *"the one field on this table with money attached"*
(`app/api/works/[workId]/blocks/route.ts:161-163`).

---

## What is NOT in the way, so the question can be killed

None of the following touches `app/api/works/*` or the catalogue surface:

- the buyer write freeze and the Codex path handback
- migration 255, `SPLIT_SHEET_RPC_WRITES`, and the whole pre-C2a RPC slice
- e-sign, DocuSeal, the reconciliation ledger
- Pass 6 item H-2

**Phase 37.2 (live collaboration)** and its owner hum-device test
(`ROADMAP.md:1715`, `:1755-1758`) are real and owner-only, open since
2026-08-30 — but they gate **37.2**, not 42.

---

## Downstream, for sequencing only

43 depends on 42; 44 depends on 43. 45 has no technical dependency but is
blocked on a business decision (the first artist-facing paid tier).

## The cheapest next action

`/gsd-discuss-phase 42`, with the Claim Verification Gate folded in as its
first step. That clears the planning blocker, the gate, and the item-2 wiring
question in one sitting, and the roadmap prescribes exactly this at `:2987`.
Gate 0.1 is a parallel `/gsd-quick` and does not need to wait.
