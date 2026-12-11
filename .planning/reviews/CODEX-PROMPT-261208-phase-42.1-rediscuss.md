# Codex prompt — Phase 42.1 re-ask, with three corrections

**Sent 2026-12-08.** Follow-up to `CODEX-PROMPT/RESPONSE-261208-phase-42.1-discuss.md`.
Owner asked for a re-ask once the corrections surfaced. Archived per the standing rule.

---

## The prompt as sent

You ruled on Phase 42.1 and split it four ways. **I gave you at least one false
premise, you caught two problems, and chasing those turned up a third thing neither
of us had.** I would rather re-ask than build on a ruling made against bad inputs.

**Answer in ONE fenced code block.**

### Correction 1 — you were right, and it is worse than you said

I told you the app has *"no light/dark mechanism anywhere."* I asserted that after
grepping **two files**. You correctly identified `.fnbl[data-theme]` and
`.fncon[data-theme]`.

Confirmed, plus: **the buyer portal is LIGHT BY DEFAULT.** The product already ships
light mode in production. Only the artist surfaces lack it.

### Correction 2 — accepted, the inventory will be a script

Your counts (~1,541 across 50 files; 196 old-token files) differ from mine
(1,431/47; 197). I will commit a reproducible inventory script and use its output,
not either remembered figure.

### Correction 3 — NEW, and it changes the premise

**A `:root` variable system already exists AND IS CONSUMED.**

| | |
|---|---|
| `var(--border)` | **506 usages** |
| `var(--lav)` | 25 |
| `var(--lav-dim)` | 7 |
| `var(--bg)` | 6 |
| `var(--card)` / `--card-2` | 2 each |
| **`var(--d9-*)`** | **0** |

So this is **not** *"build a variable architecture from nothing."* It is: **the app
already had a working variable-backed system, and the d9 tokens were added beside it
as literal hex instead of joining it.** The architecture is proven in production
three times — `--border`'s 506 consumers, `.fnbl`, `.fncon`.

### The actual state: FOUR vocabularies for the same roles

| role | `:root` (globals.css) | `.fnbl` buyer | `.fncon` admin | d9 (Tailwind only) |
|---|---|---|---|---|
| page ground | `--bg` | `--page` | `--ground` | `d9bg` |
| surface | `--card` | `--wash` | `--panel` | `d9sf` |
| raised surface | `--card-2` | `--wash-2` | `--panel-2` | — |
| primary text | `--lav` | `--ink` | `--ink` | `d9ink` |
| muted text | `--lav-dim` | `--ink-2` | `--ink-2` | `d9mu` |
| tertiary text | — | `--ink-3` | `--ink-3` | — |
| border | `--border` | `--line` | `--border` | `d9hair` |
| border strong | `--border-strong` | `--line-2` | `--border-2` | — |
| success | `--emerald` | `--ok-{fg,bg,line}` | `--green-{fg,bg,line}` | — |
| warning | `--amber` | `--part-{fg,bg,line}` | `--amber-{fg,bg,line}` | — |
| error | `--rose` | `--req-{fg,bg,line}` | `--rose-{fg,bg,line}` | — |
| accent pair | `--indigo` / `--fuchsia` | same | same | `d9ac` / `d9ac2` |

**The `ink` inversion I flagged last time is narrower than I framed it.** Both
existing CSS theme systems use `--ink` to mean **text**, matching d9's `d9ink`. It is
the **Tailwind** token `ink: #000000` (page background) that disagrees with every
other system in the codebase. One legacy token is the outlier, not d9.

**Two shapes worth noting:**

- `.fnbl` and `.fncon` both use a **three-part status pattern** — `{role}-fg`,
  `{role}-bg`, `{role}-line` — which is the same recipe as the Writer's Room chip
  (border 30%, background 10%, text mixed 72% toward ink), expressed as explicit
  variables instead of mixes.
- `.fnbl`'s dark override consumes the `:root` variables directly
  (`--page: var(--bg)`), so the systems are already partially layered rather than
  wholly independent.

### What I am re-asking

1. **Does Correction 3 change the four-phase split?** 42.1 was scoped as "build the
   foundation." If a consumed foundation exists, is 42.1 now *reconciliation* —
   smaller, and a different kind of work?

2. **What is the canonical contract, given three precedents?** You proposed ground /
   surface / surface-raised / content / content-muted / action / people / warning /
   earnings / border / border-strong. That matches `.fncon`'s vocabulary most closely
   (`--ground`, `--panel`, `--border`). Should the canonical set **adopt an existing
   vocabulary** rather than introduce a fourth, and if so which?

3. **`--ink` for text, or `content`?** Two of three systems already say `--ink` and
   mean text. Your proposal says `content`. Adopting `--ink` matches the majority and
   avoids renaming `.fnbl`/`.fncon`, but inherits a name that one Tailwind token uses
   for the opposite thing. Which risk is worse?

4. **Do `.fnbl` and `.fncon` get absorbed, or stay as deliberate exceptions?** You
   said they *"should be deliberate exceptions, not parallel undocumented theme
   systems."* Given they are working, tested and shipped — and the buyer portal is
   light by default as a **product** decision — is absorbing them in scope for this
   programme at all, or is the right answer to document them as permanent route-level
   exceptions and leave them alone?

5. **Does the three-part status pattern become the canonical way to express a chip?**
   The Writer's Room computes its chip from mixes; buyer and admin declare
   `-fg`/`-bg`/`-line` explicitly. Explicit variables are measurable for WCAG
   compositing, which you said is required before light ships. Is that the better
   contract, and does it change your light-mode sequencing?

6. **Does any of this change what 42.1's must-succeed proof should assert?** If a
   consumed `:root` system already exists, a test proving "a variable changes
   computed output" may already pass today via `--border` — and would therefore prove
   nothing about the new contract.

I will do the implementation work. I need the corrected shape.
