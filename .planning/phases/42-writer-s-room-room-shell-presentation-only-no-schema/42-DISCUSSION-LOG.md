# Phase 42: Writer's Room — room shell - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-12-05
**Phase:** 42-writer-s-room-room-shell
**Areas discussed:** Where "Add a take" lives, Share-a-take access model, Take browser shape, Presence and mobile, The direction (bench × d9), Palette, Tasks, Tab order, H3 audit, Light mode, 43/44 re-derivation

> **This discussion changed shape partway through.** It began against the roadmap's
> nine items, then the owner named `private/bench/index.html` and then
> `funun-r3 #d9` as the destination. Several early decisions were superseded by
> later ones. Both are recorded, with the supersede noted, because the reasoning
> behind a superseded choice still explains the final one.

---

## Where "Add a take" lives

| Option | Description | Selected |
|---|---|---|
| Takes tab grows its own add row | The destination owns its entry point | ✓ (later superseded) |
| Upload joins the hum in the pad header | One home for audio in | |
| Both | Neither surface a dead end | |

**User's choice:** Takes tab grows its own add row.
**Notes:** Driven by the verified gate finding — `triggerAddAudio` has two call
sites, both the composer card. **Superseded by D-06/D-07** once the d9 composer
became the add affordance on every tab.

Follow-ups: add row **stays full size** at any take count; first-visit tiles
**open in place and light the destination tab**; Takes empty state reads
**"Nothing to listen back to yet."**

---

## Share-a-take access model

| Option | Description | Selected |
|---|---|---|
| Anyone with the link, no sign-in | Anonymous playback | ✓ |
| Sign-in required | Follows `idea_share_links` claim-to-join | |
| Anonymous, identity optional | Both paths | |

**User's choice:** anonymous playback; **stream only, file never**; **7 days
default** with 1/7/30; live links in a **section inside Takes**, not a fourth tab.
**Notes:** H3 permits download when separated from streaming, so the bench's
Download button was never in conflict — dropping it was a choice, not a rule.

---

## Take browser shape

| Option | Description | Selected |
|---|---|---|
| Rows that expand to a player | One player at a time | ✓ |
| Full players, paginated | Smallest change | |
| Rows always, player docked below | Ties to the dock | |

**User's choice:** expanding rows; a star means **keeper**; **all four** control
groups ship (Recent + Starred, source chips, search, day groups); working take
**stays pinned**.
**Notes:** Claude added the requirement that the pinned take renders *above* the
sorted list rather than as its first row, so "Recent" stays truthful.

---

## The direction

| Option | Description | Selected |
|---|---|---|
| The shell only, seven tabs | Build the bench's strip | |
| Re-scope 42 against the bench properly | Re-derive the boundary first | ✓ |
| Keep 42 as scoped, bench guides styling | Nine items unchanged | |

**User's choice:** re-scope. Then, after seeing d9: **the room is a feed with a tab
index, in d9's skin.**
**Notes:** The owner's framing — *"almost like a Slack feed where input, dialog,
and task for the song will go"* — added tasks as a third kind and brought the
parked ToDos todo into scope.

---

## Palette

| Option | Description | Selected |
|---|---|---|
| Writer's Room only | Cheaper, two visual worlds | |
| The entire app | Supersedes Gate 0 | ✓ |

**User's choice:** app-wide, **but the re-skin becomes its own phase (42.1)** while
the skin decision and its first application stay in 42.
**Notes:** Claude recommended the re-skin run *first*; the owner inverted it.
Accepted consequence recorded: between 42 and 42.1 the room and the app look
different, which is what Gate 0 refused — accepted as a transition.

---

## Tasks, tab order, H3 audit

| Area | Options | Selected |
|---|---|---|
| Tasks | Room and personal separate / Room only / Personal only | Room and personal, visibly separate ✓ |
| Tab order | Follows the person / Per device / Per person per room | Follows the person ✓ |
| H3 audit | Mint+revoke+count / Mint+revoke only / **Full access log** | Full access log ✓ |

**Notes:** Claude recommended the narrower usage-count option for H3 and the owner
chose the full log. Four obligations were recorded as requirements of that choice
rather than objections to it. A **personal task never posts to the stream**, and
the ToDos badge **counts everything**.

---

## Light mode, and 43/44

| Area | Selected |
|---|---|
| Light mode | **In 42, room only** — d9 ships light as its default |
| 43 and 44 | **Re-derive now**, in the same pass |

**Notes:** Light mode in 42 means a third visual state during the transition, on
top of the two the 42/42.1 split creates. Recorded as accepted, not overlooked.

---

## Claude's Discretion

- The tab strip and dock have no d9 equivalent; built in its language.
- Splits is invented — the bench stubs it.
- Whether a personal task is visible anywhere but ToDos (owner later ruled: no).

## Corrections made during the discussion

Recorded because the method failures are more reusable than the decisions:

1. **Described the bench from grepping element IDs** rather than viewing it, and
   under-described a seven-tab strip with a Song builder as a three-tab shell.
2. **Missed `42-writers-room-room-shell-READINESS.md` entirely** — written hours
   earlier for this session, on an unmerged branch.
3. **Proposed fuchsia for playback** without checking that it already means span
   and record-over in the shipped player.
4. **Built the first mockup at 720px** when d9's thread is ~521px, which made the
   avatars read small — the owner caught it.
5. **Hid the composer outside the Room tab**, recreating the dead end the model
   removes. Caught by building every tab.
6. **Reused `.role`**, which was already the `A&R` badge in the stream.

## Deferred Ideas

- The Song builder — designed in full, parked for Phase 44.
- Download on a share link, and `navigator.share({files})`.
- Watermarked previews for shared takes.
- Where song-level tempo, metre and key live (Phase 43).
- Splits as a rights surface, not a layout.
- Non-members in a writing room — the `A&R` badge. Account model.
