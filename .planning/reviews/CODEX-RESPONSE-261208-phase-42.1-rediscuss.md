# Codex response — Phase 42.1 corrected: reconciliation, not foundation

**Received 2026-12-08.** Pair to `CODEX-PROMPT-261208-phase-42.1-rediscuss.md`.

**Codex RETRACTED its own prior framing.** The four-phase split and the
"build a token foundation from nothing" premise are withdrawn.

> *"Funūn already has a working, production-proven variable architecture. The defect
> is fragmentation... d9 alone bypassed the architecture and became a literal
> Tailwind island."*

---

## The corrected programme — THREE phases, not four

| phase | what |
|---|---|
| **42.1** | token-contract reconciliation and d9 wiring |
| **42.2** | artist dark-palette port, by route-level wave; legacy deletion is its **closure gate**, not a phase |
| **42.3** | artist light-mode activation |

Legacy deletion does not need its own phase.

## "App-wide" means the CONTRACT, not the policy

> *"'App-wide d9 palette' should not mean 'make every route use the artist's theme
> policy.'"*

Three legitimate theme authorities stay independent:

| route family | default | option |
|---|---|---|
| artist | dark | future light |
| **buyer** | **LIGHT** | optional dark |
| admin | dark | optional light |

**Contract absorption with behavioural independence.** Absorb buyer/admin into the
canonical contract; do **not** absorb their behaviour into one global toggle.
Preserve their cookies, wrappers, defaults and no-flash behaviour.

## The canonical contract — adopt `.fncon`'s vocabulary

Not a fourth vocabulary: **promote the most complete existing one.**

`--ground` · `--panel` · `--panel-2` · `--ink` · `--ink-2` · `--ink-3` · `--border` ·
`--border-2`, plus the roles the room needs: `--doing` · `--people` · `--earnings` ·
and `{success,warning,danger}-{fg,bg,line}`.

Mappings: `--bg`→`--ground` · `--card`→`--panel` · `--lav`→`--ink-2` ·
`--lav-dim`→`--ink-3` · `d9bg`→`--ground` · `d9sf`→`--panel` · `d9ink`→`--ink` ·
`d9mu`→`--ink-2` · `d9hair`→`--border` · `d9ac`→`--doing` · `d9ac2`→`--people`.

`--white` must NOT become canonical primary text — it is an absolute colour, for
where literal white is semantically required.

Buyer's `--req-*` may stay a **domain** token if it means "required documentation" —
*"Do not force distinct business meanings into one generic status merely because
their colors are currently similar."*

## `--ink` wins, and the outlier gets quarantined

Buyer, admin and d9 all use `ink` for **text**. Only the legacy Tailwind token uses
it for the page ground. *"The smaller and safer correction is to retire the one
outlier, not rename three consistent systems."*

**But do not redefine the Tailwind `ink` key in place** while old classes remain —
that turns existing `bg-ink` / `text-ink` call sites ambiguous or inverted.

Bridge: canonical CSS variable `--ink`; a **namespaced** Tailwind bridge
(`theme-ink` → `text-theme-ink`) during migration; legacy `ink` **frozen as black**
until its consumers reach zero. **Never two Tailwind definitions named `ink` with
different meanings.**

## The three-part status contract becomes canonical

`{role}-fg` / `{role}-bg` / `{role}-line` as explicit variables. The Writer's Room
mix recipe stays the **design input**; production consumes explicit resolved values.

Why: each layer independently measurable · light does not inherit a dark-mode mixing
assumption · a foreground can be fixed without touching line or background · tests
assert exact computed results · buyer and admin already prove it works.

**Explicit variables do not remove compositing tests** — a translucent
`--warning-bg` must still be composited over its real panel before contrast is
calculated. They make it deterministic.

Visual grammar stays separate from colour values: solid warning line = a condition
found; dashed = a mode enabled; earnings teal for figures only; people/pass needs a
non-colour distinction.

## The corrected must-succeed proof — SENTINEL, not generic

This answers the question that prompted the re-ask. A generic *"changing a variable
changes a border"* assertion **would already pass today** via `--border`'s 506
consumers, proving nothing.

Nine requirements, the core being:

> **Override a canonical variable with a sentinel value present in neither palette,
> render `bg-d9sf`, and assert the computed background IS the sentinel.**
> *"Existing `--border` consumers cannot make it pass accidentally."*

Plus: generated CSS shows variable-backed colours, not old literal d9 hexes ·
slash-opacity proved through **computed** output · dark and provisional light at the
same seam · the proof works **without** `.d9-room` · **no d9 literal fallback can
satisfy it** (assert the old hex is absent, or a literal could win the cascade while
the test merely detects an unused variable) · **route-policy isolation**: artist
dark, buyer light, buyer dark, admin dark, admin light each verified independently ·
status values measured at their real surface with linearised sRGB · inventory
movement asserted with definitions, aliases, tests and rendered consumers classified
separately.

---

## What I verified after the ruling — the regression risk is REAL

Codex warned that changing root values could recolor buyer and admin *"without
touching their files."* Confirmed, and it applies to **both**:

| wrapper | root variables it consumes |
|---|---|
| `.fnbl[data-theme="dark"]` | `--bg`, `--border`, `--border-strong`, `--card-2`, `--lav`, `--lav-dim` |
| `.fncon` | `--bg`, `--card`, `--card-2`, `--ground`, `--ink`, `--lav`, `--lav-dim` |

**The root variables are a shared dependency of all three theme systems.** This is
the single most important constraint in the programme: a "harmless" root edit is a
three-surface change, and two of those surfaces ship light modes to real users.

## Status

**Adopted** as the basis for `42.1-CONTEXT.md`.
