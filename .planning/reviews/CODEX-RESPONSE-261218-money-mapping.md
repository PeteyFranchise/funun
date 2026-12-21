# Codex response — `money-status-split`: three per-usage classifications, two status families

**Received 2026-12-18.** Paired with `CODEX-PROMPT-261218-money-mapping.md`.
Recorded as **C-6** in `42.3-CONTEXT.md`.

## The ruling: a NEW decision ID, not one of the options offered

**`money-status-split`.** The existing `money-warning` option is rejected *"because the
three usages do not have one semantic role."*

| site | from | to |
|---|---|---|
| `StagedFlagPanel.tsx:55` boundary | `border-money/30` | **`border-theme-warning-line`** (exact 0.3) |
| `:55` wash | `bg-money/5` | **`bg-theme-warning-bg`** (intentional 0.05 → 0.11) |
| `:72` action | `bg-money text-[#1a1400]` | **`border border-theme-danger-line bg-theme-danger-bg text-theme-danger-fg`** |

**Verified:** all five classes exist (`tailwind.config.ts:149-153`), and
`--danger-fg-rgb: 249 168 192` is a **lightened rose explicitly for legible text**
(`app/globals.css:107`), so the fg-over-bg pairing is a designed one.

## Q1 — split across two families, because condition and consequence differ

The panel is **warning**; the button is **danger**, because *"it voids an active signature
request. That is a destructive action even though the condition which exposed the action is
only a warning."*

> warning describes the condition · danger describes the consequence of the action

**No `theme-earnings` anywhere** — not figures, and the contract excludes chips and panels.

## Q2 — accept 5% → 11%, and do NOT reach through the fg role

*"The fixed warning background exists to stop each consumer inventing its own status alpha.
Reaching through the foreground role solely to preserve 5 percent would defeat that
contract and create another label mismatch."*

Recorded as an **intentional visual change** (`#F59E0B` at 5% → `#fbbf24` at 11%) with its
own authenticated review item, judging whether the panel stays subordinate to page content
and its copy comfortably readable. The border conversion is exact in alpha.

## Q3 — neither bend the role nor grow the contract, and NOT ink inversion either

*"There is no canonical solid status action background, and this one button is not enough
evidence to add one."* Do not use an fg token as a background.

**And ink inversion is also refused**, which I had offered as the safe third option:
*"Ink inversion is the established primary action treatment. 'Withdraw signature request'
is a destructive secondary action and should not look like the page's ordinary primary
action."*

The answer is a **soft destructive control** from the existing triplet — line, wash and
foreground — keeping radius, spacing, font weight, disabled state and behaviour.
`hover:brightness-110` is acceptable *"because it does not invent another colour role."*

**The general rule this establishes:**

> Status triplets may style actions as foreground, wash and line. They do **not** authorize
> using an fg token as a solid background. Primary, non-destructive actions use ink
> inversion. Destructive secondary actions use the danger triplet. **Do not add a solid
> action token until repeated rendered evidence shows a real shared pattern.**

## Q4 — the amber lock bounds the condition, not the controls inside it

The flagged field **is** a condition the product found, so the panel correctly takes the
solid warning treatment rather than a dashed mode treatment. But the lock *"governs how a
condition is represented. It does not require every control inside the condition panel to
be amber."*

> This is not an exception to the lock. It is a boundary around what the lock describes.

## Q5 — delete the literal, do not replace it with another literal
`text-[#1a1400]` goes; `text-theme-danger-fg` takes its place.

## Required proof
The inventory names all three former sites and their exact replacements · `StagedFlagPanel`
retains no `money`, `money2` or `text-[#1a1400]` consumer · all four classes compile and
resolve under the **real `.fnart-legacy > .fnart-canon` nesting** · the authenticated
checklist separately verifies the 11% wash, the warning border, the soft danger button, and
**hover, busy and disabled states** · the button still invokes **only** `voidEnvelope`, with
no behaviour, copy or authorization change folded into a palette decision · and **the
ROADMAP is corrected** to say `money`/`money2` were retired **from the Writer's Room
surface**, not repository-wide, *"until a repository census proves zero consumers."*

**Record three per-usage classifications. Do not record a global equation** such as "money
equals warning" or "money equals danger."
