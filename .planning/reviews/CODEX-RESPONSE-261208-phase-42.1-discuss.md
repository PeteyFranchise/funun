# Codex response — Phase 42.1: split it four ways, and two corrections

**Received 2026-12-08.** Pair to `CODEX-PROMPT-261208-phase-42.1-discuss.md`.

**Outcome: the phase as roadmapped is the wrong boundary.** Codex rejected the
197-file atomic port and the aliasing shortcut, and split 42.1 into four phases.

**It also corrected two of my factual claims, and chasing those turned up a third
thing neither of us knew.** Those corrections matter more than the ruling, because
the ruling was made partly on my bad inputs.

---

## The ruling, in short

| phase | what |
|---|---|
| **42.1** | semantic token foundation + Writer's Room proof |
| **42.2** | scheduled dark-palette port, **by complete rendered surface** |
| **42.3** | legacy-token deletion and an app-wide consistency gate |
| **42.4** | production light-mode activation and accessibility closeout |

> *"It fixes the structural defect first without disguising a 197-file visual
> redesign as token plumbing."*

**Decision 1 — do not port atomically.** Port by **complete rendered surface**, never
by file and never opportunistically. *"A route must not contain a new ground, old
cards, and ambiguous shared components merely because different files were assigned
to different waves."* Two palettes during a **controlled** migration are fine — Phase
42 already works that way. The unacceptable state is an unbounded transition with no
inventory, deadline, or route-level completion rule.

**Decision 2 — do NOT alias the old names.** Seven failure modes, the sharpest being:
*"Existing code continues compiling, so missed migrations become invisible"* and
*"it becomes impossible to use zero references as the deletion gate."* Instead:
freeze old values, allow coexistence during scheduled waves, add a CI rule rejecting
**new** old-token references, keep a baseline count that can only decrease, delete
each token when its reachable count hits zero, and let the build expose missed static
consumers. A short-lived `d9bg` → canonical-ground mapping is acceptable **inside**
42.1 because the roles are identical; preserving the ambiguous old vocabulary is not.

**Decision 3 — tokens on `:root`**, with `html[data-theme=...]` for a future global
mode. **Delete `.d9-room`** — *"dead ownership that creates a silent requirement that
every consumer remember a wrapper."* Critically: **do not repoint the existing global
`--bg` / `--lav` variables during the foundation phase**, or *"architecture work would
silently become the app-wide visual cutover."*

**Decision 4 — prove light, do not ship it.** 42.1 must include a **must-succeed**
browser proof that light values change real computed styles, asserted against
**generated CSS**, not source text — because *"dormant light code could become dead
code again,"* which is precisely how this phase was born.

**Do not encode a hue or a design-version name such as `d9` into the permanent
contract.** Proposed roles: ground, surface, surface-raised, content, content-muted,
action/doing, people, warning, earnings, border, border-strong.

---

## CORRECTION 1 — I told Codex the app has no light/dark mechanism. FALSE.

I asserted *"none — no `darkMode` config, no `prefers-color-scheme` anywhere"* after
grepping **two files** (`tailwind.config.ts`, `app/globals.css`). That is an absence
claim from a two-file search, which is the exact failure this repository's own rule
names: *"claims about absence cost the most and cannot be established from the top of
a file."*

**The app ships TWO working, variable-backed theme systems with real light modes:**

| system | file | default | override |
|---|---|---|---|
| **Buyer portal** `.fnbl` | `components/buyer/fnbl-theme.ts` | **LIGHT** | `[data-theme="dark"]` |
| **Admin console** `.fncon` | `components/admin/console-theme.ts` | dark | `[data-theme="light"]` |

Plus `data-theme` in three layouts, an `AdminThemeToggle`, and
`components/selects-player/theme.ts`.

**The buyer portal already ships light mode in production.** The product has light
mode today; the artist surfaces do not.

## CORRECTION 2 — the counts drifted, and acceptance criteria must not use mine

Codex's scan found ~**1,541** d9 references across **50** files and **196** old-token
files, against my 1,431/47 and 197. Its instruction stands: **commit a reproducible
inventory script and treat its output as the baseline.** Do not copy either set of
numbers into acceptance criteria. The two scans classify definitions, tests, dynamic
classes and real consumers differently, which is itself a reason the inventory must
be a script rather than a remembered figure.

## CORRECTION 3 — found chasing the first two, and neither of us had it

**A `:root` variable system already exists AND IS CONSUMED.**

| | |
|---|---|
| `var(--border)` | **506 usages** |
| `var(--lav)` | 25 |
| `var(--lav-dim)` | 7 |
| `var(--bg)` | 6 |
| `var(--card)` / `--card-2` | 2 each |
| **`var(--d9-*)`** | **0** |

`app/globals.css:10-25` declares `--bg`, `--card`, `--card-2`, `--lav`, `--lav-dim`,
`--border`, `--border-strong` and more, and `.fnbl`'s dark override consumes them
directly.

**This reframes the phase.** It is not *"build a variable architecture from nothing."*
It is: **the app already had a working variable-backed system, and the d9 tokens were
added beside it as literal hex instead of joining it.** The architecture is proven in
production three times over — `--border`'s 506 consumers, `.fnbl`, `.fncon`.

That makes 42.1 smaller and better-grounded than either the roadmap or this ruling
assumed. It also means the canonical contract has an obvious ancestor to reconcile
with rather than invent against, and that `--bg`/`--lav` carry real consumers — which
is exactly why Codex's "do not repoint them during the foundation phase" is right.

---

## Status

**Not adopted yet.** The ruling was made partly on my incorrect inputs, and
Correction 3 was unknown to both sides. The owner decides whether to adopt the
four-phase split as written or re-ask with the corrected picture.
