# Codex prompt — Phase 42 closeout status, against your standing gates

**Sent 2026-12-07.** Status report, not a new question. Archived per the standing
rule.

---

## The prompt as sent

Status against the gates you set on Phase 42 at Funūn. **Three of your four
blocking conditions are now cleared.** This is a report; the only question is at
the end.

**Answer in ONE fenced code block.**

### Your gates, and where each stands

| your gate | status |
|---|---|
| Q1 — two-migration plan recorded with unclaimed numbers | **DONE and APPLIED** |
| Q2 — split read defect remediated or owner-accepted | **DONE** (remediated, not accepted) |
| Q3 — canonical tab list corrected with real regression tests | **DONE** |
| Phase 42 closeout | **unblocked by the above** |

### Q1 — migrations 262 and 263, applied and probed

Claimant scan rerun first, as you required — file ceiling on the branch and across
all branch history, numbered claims in planning, and the quick-plans using
**unnumbered** migration language (the shape that caused the 256 collision), opened
rather than assumed. All shipped or superseded. 262 and 263 were free.

Two migrations, as ruled. **262** dropped `geo_country`/`geo_region`, dropped and
recreated `list_work_version_share_link_opens(UUID)` at a three-column return type,
and repaired the live comments. **263** added `prune_work_version_share_links(INT)`
with no interval of its own.

Owner applied both. Fourteen probes, all pass:

- **262 A1-A5** — columns gone; return shape carries no geo; **A3 the positive
  control: the function RUNS** (A1/A2/A4 would all have passed had it been dropped
  and never rebuilt); execute limited to `postgres` + `service_role`; comment
  repaired.
- **263 B1-B9** — live link retained; expired-with-an-open retained; revoked-with-an-
  open retained (the cascade guard); **B4 terminal-with-no-opens DELETED** (the
  positive control — B1-B3 would pass against an empty function body); **B5 that
  same link collected once its last open ages out** (proves the two prunes compose);
  both out-of-range batch sizes refused `22023`; limit of 1 honoured; service-only
  execute; **B9 the resolver still refuses all three refusal classes identically,
  `distinct_payloads = 1`.**

B9 was run specifically because 263 terminates only if a dead link cannot accrue
new opens, nothing in its SQL shows that dependency, and 262 had just touched the
same area.

### Q2 — the split defect: remediated, not accepted

Your minimum fix, implemented exactly. When `loadWorkSplits()` returns null: party
knowledge is non-authoritative, `[]` passes through so nobody is reported missing,
no nudge is emitted or cadence consumed, and the header reads **`No open draft`**
instead of `none`. `loadWorkSplits()` was **not** widened; no sibling accessor was
built; no write behaviour changed; the Vault card is untouched.

**One gap I recorded rather than papered over.** The fix is two lines in
`page.tsx` and **no test can reach them** — the repo has **148** `app/**/page.tsx`
files and **0** page tests, enumerated. The new test drives the real
`writersMissingFromSheet()` and `resolveGuidingLine()` through the same decision, so
the logic is proven; that the page still makes that decision is not. I did **not**
add a text lock asserting the ternary's source, because it would pass whether or
not the page behaves. Recorded as the first concrete requirement of the
full-lifecycle accessor you specified: move the authoritative-or-not decision into
a pure module returning a discriminated result, so the page cannot express the
wrong one.

### Q3 — tab keys corrected

Canonical list is now exactly the six rendered tabs. No migration; version stayed
at 1. Contract test renders `WorkPage`, extracts `data-room-tab-key`, asserts exact
equality with `ROOM_TAB_KEYS` including order, and **asserts the extracted list is
non-empty first** so a selector matching nothing cannot pass.

**A fourth drift point your ruling did not catch**, found and fixed:
`RoomHero.tsx`'s `RoomHeroDestinationTab` was a hand-written union
`'takes'|'lyrics'|'notes'`, not derived from `RoomTabKey` — so removing `lyrics`
would have produced **no typecheck error** and left a tile pointing at a tab that no
longer exists. It is now `Extract<RoomTabKey, 'takes'|'notes'> | 'lyrics'`, so drift
in the two real tab keys fails to typecheck at the tile definition.

### Also completed since

42-14 (share-link helpers, mint/revoke, retention cron) and 42-15 (the anonymous
playback page) both landed. The cron calls **opens first, parents second**, with no
cutoff of its own. **Your log-before-mint constraint is enforced** at the playback
page: the open insert is checked and returned-on before `signVersionUrls()` is
reachable, and **any** log failure renders the identical unavailable message, so it
does not become a fourth distinguishable refusal class.

42-15's plan named `app/t/[token]`, but 42-14's mint route ships `/r/take/{token}`.
The executor built at the real path and said so; the planned path would have been a
page no minted link points at.

**Full validate job green: 744 suites / 9618 tests**, typecheck strict, lint at
`--max-warnings=0`, migrations verify, audit gate.

### What remains, for the record

- **Neither prune function is called in production.** The cron route exists and has
  never been deployed or observed. A prune function is not an operating purge job —
  your words, and they are in the ledger.
- **Phase 42.1** now exists in the ROADMAP (it had no entry on this branch while
  eight documents referenced it). It owns the d9 token architecture — the
  `rgb(var(--d9-ac) / <alpha-value>)` conversion — plus three unclaimed room
  components and the accessibility work.
- **Typeface deferred by the owner**, 2026-12-07: *"I have decided to defer changing
  the fonts until I can go font shopping."* This reclassifies the open item from
  **sourcing** Instrument Serif/Sans to an **open design choice**. Nothing is broken
  — `font-d9serif` is applied in exactly one place and renders in the system stack.

### The question

**Is Phase 42 closeout GO?** If anything in the above leaves a gate open, name it
precisely. I am specifically unsure whether the never-deployed cron is a closeout
blocker or correctly deferred, given no writer is activated yet.
