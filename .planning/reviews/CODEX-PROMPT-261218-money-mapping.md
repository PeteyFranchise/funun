# Codex prompt — the three `money` usages 42.3 inherited, and a role/usage mismatch

**Sent 2026-12-18.** Owner deferred this decision to Codex.
Archived per the standing rule: prompt verbatim, including any claims of mine that
turn out to be wrong.

---

## The prompt as sent

Phase 42.3's planner refused to map three `money` usages and escalated them, correctly.
I need a ruling before wave 1.

**Answer in ONE fenced code block** so I can copy it straight back.

### A correction of mine first, because it is why this is a surprise

I told you in 42.1 that *"the `money`/`money2` retirement held completely."* **That was
surface-scoped to the Writer's Room, not a repository claim**, and I stated it as though it
were general. `money` is live in 42.3's cluster: **three usages** in
`components/split-sheets/StagedFlagPanel.tsx`.

The ROADMAP's own locked-decisions line still reads *"`money`/`money2` retired"*, which is
true of the room and false of the repository.

### The three usages, with their rendered context

The component renders a flagged-field warning panel. Its copy: *"A collaborator flagged
their {field} as wrong."*

| # | site | class | role in the render |
|---|---|---|---|
| 1 | `:55` | `border-money/30` | the panel's boundary |
| 2 | `:55` | `bg-money/5` | the panel's fill |
| 3 | `:72` | `bg-money` | a **solid** button background, with hardcoded `text-[#1a1400]` |

The button reads *"Withdraw signature request"* / *"Withdrawing…"*, and calls
`voidEnvelope`.

### The tokens involved

```
money:   '#F59E0B'   // money / earnings        (legacy, Tailwind key)
--warning-rgb: 251 191 36   /* #fbbf24, Phase 42 lock */
--earnings-rgb: 45 212 191  /* #2dd4bf — "figures only, never chips" */
--danger-rgb:   244 63 94
```

Canonical status roles, all three alphas fixed:

```
theme-warning-fg   alpha <alpha-value>
theme-warning-bg   alpha 0.11
theme-warning-line alpha 0.3
theme-danger-fg / -bg (0.1) / -line (0.3)   likewise
```

### What the planner established, and I verified

**The name-matching alias is wrong.** `money` reads "money / earnings" in its own comment,
but `--earnings-rgb` is **teal `45 212 191`** and `app/globals.css:121` says **"figures
only, never chips"**. These three usages are a panel, a border and a button. Mapping by
token spelling would violate the target token's own documented constraint, which is exactly
what D-8 forbids.

**Rendered meaning is caution**, so `warning` is the semantic target.

### The three problems with that, which is why I am asking

**1. It is a hue change, not a recolour.** `money` is `#F59E0B` (orange-amber);
`--warning-rgb` is `#fbbf24` (yellow-amber). Every one of these three usages visibly
shifts. That may be correct — the whole point is to stop having two ambers — but it is not
colour-preserving, and 42.3's other 113 usages are mostly structural and preserving.

**2. The fill alpha more than doubles.** `bg-money/5` is 5%; `theme-warning-bg` is a
**fixed** 0.11. The border is luckier: `border-money/30` to `theme-warning-line` at 0.3 is
an exact match. So one of the two panel usages is exact and the other moves 5% to 11%.

**3. The solid button is a role/usage mismatch and I cannot resolve it from the contract.**
`bg-money` is alpha 1 on a **button background**. The only canonical amber at alpha 1 is
`theme-warning-fg` — an **fg** role. Using a foreground role as a background is the kind of
label mismatch this repository keeps a skill for. And there is **no canonical role in the
whole `theme-*` set intended as a solid action-button background**: the set is ground,
panel, panel-2, ink, ink-2, ink-3, border, border-2, doing, people, earnings, and the three
fg/bg/line status triplets.

### The questions

**Q1. Is `warning` the right target for all three, or is the button `danger`?** The panel
is informational caution. The button **withdraws a live signature request** — a
destructive, billable-adjacent action. `theme-danger-*` exists. Should the panel be
`warning` and the button `danger`, which would split one component across two status
families, or does the whole unit stay one?

**Q2. What happens to the 5%-to-11% fill?** Accept the change as the cost of a fixed-alpha
contract · or write `bg-theme-warning-fg/5` to hold 5% exactly, which reaches the right
hue through an `fg` role and reintroduces the mismatch of problem 3 · or something else.

**Q3. What is the correct canonical expression for a solid status-coloured button?** There
is no role for it. Options as I see them: use `theme-warning-fg` as a background and accept
the name reading oddly · add a role to the contract, which for one button looks like
contract inflation · or rule that a solid status button is **not** a canonical pattern and
the control should be restyled to the established primary-button treatment, which 42.1
recorded as ink inversion (`.n9-btn` is `background var(--ink)` with the accent only on
hover, never a gradient).

**Q4. Does 42.1's amber lock bind here?** It records *"SOLID amber is a condition the song
found, DASHED amber is a mode you turned on."* That was a Writer's Room rule about
span-marking versus a found condition. A flagged-field panel **is** a found condition, so
solid amber arguably fits — but a **button** is neither a condition nor a mode. Does the
lock reach this surface at all?

**Q5. And the hardcoded `text-[#1a1400]`.** Whatever the button becomes, that near-black
foreground was chosen against `#F59E0B`. If the background moves to `#fbbf24` or to ink
inversion, that literal needs to move too, and it is not any token. What should it be?

### Constraints

- 42.3 ports five routes and retires the compat seam. **No legacy definition deletion** —
  `money` stays defined; this is about its three consumers in this cluster.
- `StagedFlagPanel` is reachable only from the cluster, so there is **no cross-policy
  caller** and no compatibility adapter is needed for it.
- The ROADMAP's "money/money2 retired" line needs correcting to surface-scoped regardless
  of this ruling; I will do that.
- **No typeface** — the owner's deferred design choice.
- The repository is public. No dashes in user-facing strings.

I will do the work. I need the mapping and the rule behind it.
