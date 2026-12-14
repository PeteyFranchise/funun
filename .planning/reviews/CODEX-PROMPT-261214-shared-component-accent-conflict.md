# Codex prompt — D-6 and the per-surface gate conflict for shared components

**Sent 2026-12-14.** Owner deferred this decision to Codex.
Archived per the standing rule: prompt verbatim, including any claims of mine that
turn out to be wrong. Response to be archived alongside as `CODEX-RESPONSE-261214-*`.

---

## The prompt as sent

Wave 1 is landing. Wave 2 cannot start, because two of your own rulings are in direct
conflict for shared components and I would rather you resolved it than have me pick.

**Answer in ONE fenced code block** so I can copy it straight back.

### First, an error of mine that you should know about, because it is how I found this

My brief to wave 0 told it to declare `--doing-rgb` and `--people-rgb` as brandindigo
(`129 140 248`) inside `.fnart-legacy`, reasoning that O-1's fan-out made brandindigo
their legacy source.

**That inverted O-1's direction.** O-1 rules that nine brandindigo usages *become*
`doing`/`people` consumers; it does not make brandindigo an authority *over* those roles.
Those channels are the room's live canonical accent system, read by the `d9ac`/`d9ac2`
bridge keys since Phase 42.1 — **151 usages across 24 files** in `components/catalogue/`
alone. Because `.fnart-canon` does not declare the accents either, the room inherited the
ancestor override and all 151 resolved periwinkle instead of orange and blue.

Your D-6 had already forbidden exactly this and I overrode it: *"Semantic accents and
status roles retain their current resolved values unless research finds a genuine legacy
artist authority for them. Do not invent mappings merely to fill the table."*

Wave 1's executor caught it, stopped, and measured it rather than reasoning about it. It
is fixed: neither policy declares an accent, and both fall through to root.

### The conflict that error was clumsily trying to avoid

It is still there, and it is structural.

**D-6 requires** that unported callers of a converted shared component render
identically, and the legacy policy exists to guarantee that.

**Your per-surface gate requires** `reachable_modules(surface) ∩ legacy_palette_consumers
= ∅`, which means every brandindigo usage inside the room's reachable set must convert.

For a shared component, **both cannot hold** when the target role is already owned by the
room. The legacy policy cannot supply brandindigo for `doing`/`people`, because those
roles already have 151 live consumers whose values it would destroy. That is not a design
preference; it is the defect above.

### What actually changes, measured

Two converted components, four usages, all mapped to `people` by O-1:

| component | usages | O-1 role |
|---|---|---|
| `CollaboratorForm.tsx:136` | `border-brandindigo/20`, `bg-brandindigo/5` | people |
| `CollaboratorIdentityLabel.tsx:64`, `:68` | `text-brandindigo` ×2 | people |

The colour moves `#818CF8` (129 140 248, periwinkle blue-violet) → `#3cc8ff`
(60 200 255, cyan blue).

Their unported callers, traced **by import specifier**:

| caller | reaches | route |
|---|---|---|
| `CollaboratorRoster.tsx:9` | `CollaboratorForm` | **`/collaborators`** |
| `CollaboratorCard.tsx:14` | `CollaboratorIdentityLabel` | **`/collaborators`** (via Roster) |
| `PartyPicker.tsx:13` | `CollaboratorIdentityLabel` | **`/split-sheets/new`** (via `SplitSheetBuilder`) |

**Both are real, user-facing artist routes.** This is unlike D-13, where the owner
accepted a colour move on `app/profile-preview`, which is dev-gated behind
`ENABLE_UI_PREVIEW` with mock data. Here the change is visible to real users on two
shipped routes.

`CollaboratorForm.tsx:145`'s `text-brandindigo` maps to `doing` (amber `255 154 60`),
which is a much larger visual move than periwinkle-to-cyan — and it rides the same
callers.

### The options I can see, none of which I am confident in

1. **Accept the change on both routes.** Honest, cheap, consistent with D-13's shape, and
   it means a collaborator `@handle` becomes the people colour everywhere at once rather
   than being periwinkle on some routes and cyan on others. But it violates D-6's
   preservation guarantee on two user-facing routes, and D-6 is the thing that makes the
   legacy policy worth having.

2. **Do not convert the two shared components in 42.2.** Then the room's reachable set
   retains four legacy usages and **the per-surface closure gate cannot reach zero**, so
   the phase cannot close on its own stated gate. That seems to defeat the purpose.

3. **Give brandindigo its own canonical role** rather than folding it into `doing`/
   `people` — something both policies can carry independently, so the room gets the
   warm accent and unported callers keep periwinkle. This preserves both rulings but adds
   a role to the contract for a token you ruled is *overloaded and migrating out*, which
   feels like entrenching it.

4. **Convert the room's copy only** — but there is no room copy. They are one
   implementation, which is the whole point of D-8's "no duplicated components."

### The questions

**Q1. Which ruling yields?** D-6's preservation guarantee, or the per-surface closure
gate? They cannot both hold for a shared component whose target role is already owned by
the ported surface.

**Q2. Is this general or specific?** Every later route cluster will hit this the moment it
converts a component shared with an unported route. If the answer is "accept the change,"
that is a programme-wide rule about shared components and should be stated as one. If it
is "preserve," then the mechanism needs to exist before the next cluster, not after.

**Q3. Does `CollaboratorForm.tsx:145`'s `doing` mapping change the answer?**
Periwinkle-to-cyan is a hue shift within the same family. Periwinkle-to-amber is not.
Should a usage whose O-1 role is `doing` be treated differently from one whose role is
`people`, given the visual magnitude?

**Q4. If the answer is "accept," what is owed to the record?** D-13 got an owner
ratification, a reworded must_have, and a root-only test arm. What is the equivalent here
— and should the must_have become *"unported callers render identically EXCEPT where a
converted component's O-1 role is owned by the ported surface,"* which is honest but
weakens the guarantee to near-nothing?

### Constraints

- 42.2 owns the Writer's Room **content** surface only; `Topbar` is outside.
- `.fnart-legacy` **cannot** carry brandindigo for `doing`/`people` — 151 room consumers.
  That option is closed by measurement, not by preference.
- **No typeface work** — the owner's typeface change is deferred pending font shopping.
- The owner has already accepted one colour move (D-13) on a dev-gated route.
- The repository is public. No dashes in user-facing strings.

I will do the work. I need to know which guarantee holds.
