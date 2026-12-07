# Codex response — three Phase 42 closeout rulings

**Received 2026-12-07.** Pair to `CODEX-PROMPT-261207-three-closeout-questions.md`.
Archived per the standing rule. **Read-only ruling — nothing implemented.**

**Headline: Phase 42 closeout is NO-GO on Questions 2 AND 3.** Both have small,
truthful fixes. Question 1's ruling arrived complete this time.

---

## Q1 — share-link parent pruning: the full ruling

**Four-option decision confirmed**, plus the parts that were truncated before:

4. The parent function **must not contain its own 30-day cutoff.** The child-prune
   function owns that period.
5. The cron must prune **opens first, parents second.** If a bounded child run
   leaves old opens behind, `NOT EXISTS` keeps their parents.
6. **Never delete a parent merely because it expired or was revoked** — that
   cascade-deletes retained open history.

**Required function shape:** bounded positive batch size · deterministic candidate
order · `FOR UPDATE SKIP LOCKED` · limit every call · **recheck `NOT EXISTS` inside
the `DELETE`** · return the count · `SECURITY DEFINER` · `SET search_path = ''` ·
schema-qualify every relation · revoke from `PUBLIC`/`anon`/`authenticated`/
`service_role` then grant only to the cron role · document the resolver dependency
in the comment.

### A concurrency race the production probe does NOT rule out

The probe proved absent, revoked and expired tokens resolve identically. It does
**not** eliminate this interleaving:

1. Request A resolves the link while live → 2. transaction ends, row lock released
→ 3. link expires or is revoked → 4. prune deletes the parent → 5. Request A
inserts its open and hits a foreign-key failure.

**Therefore the future mint route must insert the open BEFORE minting or returning
a signed URL**, treat an FK failure as `share_link_unavailable`, and never return
playback after logging fails. A route that mints first and logs afterward violates
this ruling. Combining resolution and logging in one transaction is also acceptable.

**The comment and tests must state that loosening the resolver to accept expired or
revoked rows invalidates parent pruning.** The SQL gives no hint of the dependency.

### Migration composition: TWO migrations, not one

- **Migration A — geo removal (D-36):** drop `list_work_version_share_link_opens(UUID)`,
  drop `geo_country`/`geo_region`, recreate the function with its smaller return
  type, repair the live comments.
- **Migration B — parent pruning:** add `prune_work_version_share_links(INT)`, its
  grants and comment.

Reasoning: independent policy changes; **if B fails, A remains a complete privacy
correction.** Touching the same tables twice is not harmful — B does not repeat the
column alteration.

**Neither is "262."** Rerun the full claimant scan immediately before creation and
take the next two genuinely free numbers.

---

## Q2 — the split read defect BLOCKS closeout

> *"Its age does not change the decision. Phase gates exist to stop a newly exposed
> surface from presenting an inherited defect as a trustworthy answer."*

**But the fix is small.** Do not hide a lifecycle-architecture project inside a
presentation phase. When `loadWorkSplits()` returns null:

1. Treat party knowledge as **non-authoritative**.
2. Pass `[]` as `writersMissingFromSheet` instead of comparing contributors against
   an invented empty party set.
3. **Do not emit or consume a split nudge.**
4. Change the header from `Splits: none` to **`Splits: No open draft`**, or omit it.

`No open draft` is true for no sheet, `pending_approval`, `approved`,
`esign_pending` and `executed` alike. **"Executed" and "No open draft" are not
contradictory**, so the Vault card may keep saying Executed.

**Priority if only one lands: suppress the false nudge first.** It makes a false
person-level rights claim, offers an action that cannot succeed, and consumes
once-per-contributor state. The header is passive but its fix is small enough to do
anyway.

**Owner acceptance is possible but NOT recommended**, and a bare "accepted" is not
enough — it must state the affected lifecycle states, that the room may falsely
claim every contributor is missing, that the action cannot succeed, that it can
consume one-time cadence, that Vault and room may disagree, why the risk is
accepted, who owns remediation, a target, and the condition that reopens the gate.

---

## Q3 — the canonical tab list is wrong, and it blocks closeout

**Correct list: exactly the six `WriterRoomTabs` renders —**
`stream, takes, diary, notes, todos, song`. Add `notes`; remove `lyrics` **and**
`splits`.

- **`lyrics` is a persistent writing canvas below the tab strip**, a valid
  destination but not a reorderable tab. **Verified:** `<LyricsPad>` renders at
  `WorkPage.tsx:1987`, after `<WriterRoomTabs>` at `:1929`, outside the panel.
- **`splits` was deferred** and must not remain a phantom preference key.
- **The rendered set itself is right.** A room with no Lyrics tab is correct.
  Optionally change `Lands in Lyrics` to `Opens the lyric canvas` so copy does not
  imply a tab — but do **not** create a duplicate Lyrics tab to satisfy a stale list.

**No migration or backfill.** Keep `ROOM_TAB_ORDER_VERSION = 1` — bumping it would
make existing valid preferences fail parsing and reset wholesale. Reconciliation
preserves surviving order, drops the stale keys, appends `notes` once.

**Keep production reconciliation tolerant** — unknown keys are expected during
rolling deploys; presentation state should degrade, not blank. **But do not rely on
silence as the development guard.** Add a real contract test: type the tab key as
`RoomTabKey` not `string`, add `data-room-tab-key` to the rendered button, render
`WorkPage`, and assert exact equality with `ROOM_TAB_KEYS` **including order**.
Plus a compatibility test for an old saved order containing `lyrics`/`splits`.

---

## What I verified, and one thing the ruling did not catch

Checked before recording:

| claim | result |
|---|---|
| `lyrics` is a canvas below the tabs, not a tab | **confirmed** — `WorkPage.tsx:1987` vs `:1929` |
| the rendered six | **confirmed** — `WorkPage.tsx:1692-1784` |
| reconciliation drops `notes`, appends `lyrics`/`splits` | **confirmed** — `room-tab-order.ts:101-118` |

**Not in the ruling:** `RoomHero.tsx:89` carries a live tile with
`tabKey: 'lyrics'`, labelled *"Lands in Lyrics"* — and its type
`RoomHeroDestinationTab` (`:46`) is a **hand-written union**
`'takes' | 'lyrics' | 'notes'`, **not derived from `RoomTabKey`.**

So removing `lyrics` from the canonical list produces **no typecheck error**; the
hero tile keeps pointing at a tab that no longer exists, silently. That is a
**fourth** independent place where a key list and reality can drift uncaught, and
it is the strongest argument for Codex's own recommendation to type tab keys as
`RoomTabKey` rather than `string` — the same discipline must reach
`RoomHeroDestinationTab`.
