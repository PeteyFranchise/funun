# Codex prompt — three Phase 42 closeout questions

**Sent 2026-12-07.** Owner routed all three to Codex. Archived per the standing
rule; response archived alongside.

---

## The prompt as sent

Three open questions blocking Phase 42 closeout at Funūn, a music-rights platform.
They are independent. **Answer in ONE fenced code block**, with a section per
question, so I can copy it straight back.

---

# QUESTION 1 — your previous ruling arrived truncated, and I need the rest

On 2026-12-07 you ruled on how a share-link retention cron should prune its parent
`work_version_share_links` rows. **The paste I received ended mid-SQL**, inside an
unclosed fence, right after the `WHERE` clause. I have the decision but not what
followed it.

What I received, in full:

> **Decision — use a fourth option:**
> 1. Keep `prune_work_version_share_link_opens()` as the only executable authority
>    for the 30-day open retention.
> 2. Add a separate batched parent-prune function.
> 3. Delete a parent link only when it is expired or revoked **and** has no
>    remaining rows in `work_version_share_link_opens`.
>
> ```sql
> WHERE (l.revoked_at IS NOT NULL OR l.expires_at <= now())
>   AND NOT EXISTS (
>     SELECT 1 FROM public.work_version_share_link_opens o
>     WHERE o.share_link_id = l.id
>   )
> ```

Your prior rulings in this phase carried findings, forward-migration constraints
and release gates after the decision. **None of that reached me.**

**Please restate the ruling in full.** I understand and accept the decision itself;
I need the parts that did not arrive.

Two things I verified since, which may bear on it:

- **The design's hidden premise holds.** The `NOT EXISTS` condition can only settle
  if a dead link cannot accrue new opens. It cannot: `resolve_work_version_share_link()`
  returns `[P0001] share_link_unavailable` for revoked, expired and never-issued
  tokens alike, verified behaviourally against production on 2026-12-06 with
  `distinct_payloads = 1`. Worth stating in the ruling, because anyone later
  loosening the resolver's expiry handling would silently break parent pruning and
  the SQL gives no hint of the dependency.
- The table currently has **zero rows**; no mint route exists yet.

**And the authorization question.** Two forward migrations are now pending against
the same two tables:

1. **Geo removal** (your D-36 ruling): drop `geo_country` and `geo_region`, and
   drop/recreate `list_work_version_share_link_opens(UUID)` because `CREATE OR
   REPLACE` cannot change a function's return type.
2. **The parent-prune function** from the ruling above.

Should these be **one migration or two**? One touches the same two tables twice if
split; two gives each a clean rollback story. Your geo ruling said to bundle the
live-comment repair *"with the geo decision"* — does the parent-prune belong in
that same bundle?

Also: you previously said to call it *"the next free forward migration,"* not 262,
until a full claimant scan is rerun immediately before creating it. That scan has
not been rerun. I will rerun it.

---

# QUESTION 2 — the split read defect: fix in Phase 42, or route it out?

Your Splits-gate ruling said Phase 42 closeout is **NO-GO** until the Writer's Room
split read model is *"resolved or explicitly owner-accepted,"* and that it should be
a separate focused remediation plan rather than hidden inside a presentation plan.

**I have not written anything.** The defect, verified:

`loadWorkSplits()` admits only `['draft','countered']`. A sheet at
`pending_approval`, `approved`, `esign_pending` or `executed` returns null; the page
coerces that to `?? []`; `writersMissingFromSheet()` filters on
`!parties.some(...)`, which against an empty array is **unconditionally true**. So on
a song whose split sheet is **signed**, every contributing writer is reported missing
from it, GuidingLine offers an action to add them, the promotion route refuses
because no living draft exists, and the false prompt **burns the once-per-contributor
nudge cadence**.

Separately, the Sound Vault list card reads the full lifecycle independently and
correctly says `Executed` for the same song whose own page header says
`Splits: none`.

**What I need ruled:**

1. **Does this block Phase 42 closeout, or can the phase close with it recorded and
   owner-accepted?** The phase shipped 22 plans; two gates returned DEFER; nothing in
   Phase 42 *introduced* this defect — it is pre-existing and was found by the gate.
2. If it blocks: **what is the minimum that unblocks closeout?** The full sibling-
   accessor architecture you specified is substantial. Is there a smaller correct
   step — for example suppressing the nudge when party knowledge is not authoritative
   — that resolves the money-facing half without the full read model?
3. **Which half is actually urgent?** The false nudge makes a false ownership claim
   and consumes a cadence. The contradictory status words are wrong but passive. If
   only one can land before closeout, which?
4. Does **"owner-accepted"** need anything written beyond a dated decision record?

---

# QUESTION 3 — the room's tab keys do not match the tabs it renders

Found while preparing this prompt. **Three-way mismatch**, all verified:

| source | keys |
|---|---|
| `ROOM_TAB_KEYS` (`lib/catalogue/room-tab-order.ts:38-47`) | stream, takes, **lyrics**, diary, **splits**, todos, song |
| what `WorkPage.tsx` renders (`:1692-1784`) | stream, takes, diary, **notes**, todos, song |

So: `lyrics` and `splits` are canonical but **never rendered**; `notes` is rendered
but **not canonical**.

**This is not cosmetic.** `reconcileRoomTabOrder()` (`:101-118`) drops any saved key
not in `ROOM_TAB_KEYS`, then appends any canonical key not seen. Therefore:

- a user's saved order containing `notes` **silently loses it** on every read, so
  Notes can never hold a reordered position;
- `lyrics` and `splits` are **appended to every reconciled order**, as phantom
  entries nothing renders.

How it got here: `splits` was canonical, then the Splits tab was deferred by your own
D-31 ruling. `notes` was kept by the assembly plan because removing it would break
the composer's "Leave a note" verb and a notification deep link — a correct call,
but it was never added to the key list. `lyrics` I cannot account for; it may predate
the phase.

**What I need ruled:**

1. **What is the correct canonical list?** Add `notes`, remove `splits`, and decide
   `lyrics` — or something else?
2. **Does removing `splits` from `ROOM_TAB_KEYS` need a stored-preference migration?**
   The order persists in `user_profiles.writer_room_tab_order`. Existing saved rows
   may contain `splits`. Reconciliation already drops unknown keys silently, so a
   migration may be unnecessary — but silently dropping a key is exactly the
   behaviour that hid this bug.
3. **Should `reconcileRoomTabOrder()` keep failing silently?** It drops unknown keys
   with no signal. Would a loud failure in development, or a contract test asserting
   the rendered set equals the canonical set, be the right guard? This repository has
   now shipped four structurally-green checks that enforced nothing, so I am wary of
   adding a fifth.
4. Is the rendered set itself right — is a room with no Lyrics tab correct, given
   lyric editing lives in a panel the stream opens?

I will do the implementation work. I need the rulings.
