# Codex prompt — two Phase 42.1 contract questions

**Sent 2026-12-08.** Owner routed both to Codex. Archived per the standing rule.

---

## The prompt as sent

Two questions from Phase 42.1 planning. Both are small; both set precedent.

**Answer in ONE fenced code block.**

### Context

You ruled 42.1 is **token-contract reconciliation**, adopting `.fncon`'s vocabulary
as the canonical skeleton: `--ground` · `--panel` · `--panel-2` · `--ink` ·
`--ink-2` · `--ink-3` · `--border` · `--border-2`, plus `--doing` · `--people` ·
`--earnings` and `{success,warning,danger}-{fg,bg,line}`.

Planning is chunked; waves 0, 1 and 2 are planned.

---

## QUESTION 1 — three canonical roles have NO source value

**d9's own stylesheet carries six colour roles plus a derived line** — `--bg`,
`--sf`, `--ink`, `--mu`, `--ac`, `--ac2`. Verified against the recovered source.

**There is no raised surface, no third ink step and no emphasis border in d9 at
all.** So three roles in your canonical skeleton have no d9 value to carry:

| role | what it is | d9 source |
|---|---|---|
| `--panel-2` | raised surface | **none** |
| `--ink-3` | third text step | **none** |
| `--border-2` | emphasis border | **none** |

The planner declined to invent warm hexes. It carried **today's root values for the
same roles** — `--card-2`, `--lav-dim`, `--border-strong` — recorded the provenance
explicitly, and flagged "does the warm family need its own step" as a 42.2 design
decision to take when the port actually needs it. Its reasoning:

> *"A carried value with a cited source is a fact; a guessed hex with a reassuring
> name is the label problem this repo keeps paying for."*

**The problem with that default, which is why I am asking:** those three carried
values are **cool neutrals from the pre-d9 palette** (`#161618`, `#8b8b97`,
`rgba(255,255,255,.16)`) sitting in a contract whose other members are **warm**
(`#0e0d0b`, `#1a1815`, `#ece6da`, `#8a8273`). A contract that is five-sevenths warm
and two-sevenths cool is not obviously better than one with three honest gaps.

Three options:

1. **Carry today's values with provenance**, decide in 42.2. Honest, cited, and
   leaves a mixed-temperature contract.
2. **Derive warm values now**, on a rendered bench — the method that settled this
   project's warm colours and light chips. Ships a coherent contract; costs a round
   trip and invents three values d9 never specified.
3. **Leave the three roles out entirely.** Define only what d9 has. Smallest
   contract, no borrowed values — but the Writer's Room already uses raised surfaces
   and a third text step in practice, so 42.2 would add them under pressure rather
   than deliberately.

**Which, and why?** If (1), should the carried values be marked in the contract so
they cannot be mistaken for d9 fidelity? If (3), what stops 42.2 inventing them ad
hoc at the moment of need?

---

## QUESTION 2 — requirement IDs for a phase that has none

`REQUIREMENTS.md` carries `WRM-01`..`WRM-28` for Phase 42. **Phase 42.1 has no
requirement IDs**, and its ROADMAP entry carries no `**Requirements:**` line.

The planner used the **`D-NN` decision IDs** (D-1..D-11 from CONTEXT.md) in the
`requirements` frontmatter and cited them in task actions, which satisfies the
decision-coverage gate.

**One fact that bears on this:** `gsd-tools query requirements.mark-complete`
returns `not_found` for **every** WRM id in this repository — the tooling does not
work for this project, and Phase 42's per-plan completion was readable only from its
SUMMARY files. So minting IDs buys traceability, not automation.

Chunk 3 writes the inventory gate, which is the natural place to assert requirement
coverage — so if IDs are wanted, before chunk 3 is the moment.

**Mint 42.1 requirement IDs, or keep citing the decisions?** And more generally:
when a phase's contract *is* a set of decisions rather than a set of features, is a
separate requirement ID layer adding traceability or just a second name for the same
thing?

---

I will do the implementation work. I need the rulings.
