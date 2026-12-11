# Codex response — carry the three values, keep the decision IDs

**Received 2026-12-08.** Pair to `CODEX-PROMPT-261208-contract-gaps-and-ids.md`.

**Both rulings uphold the planner's defaults** — and add specific machinery neither
the planner nor I had specified.

---

## RULING 1 — carry the three values, with explicit provisional provenance

| canonical role | carried from | value | provenance |
|---|---|---|---|
| `--panel-2` | `--card-2` | `#161618` | legacy carry; **not defined by d9** |
| `--ink-3` | `--lav-dim` | `#8b8b97` | legacy carry; **not defined by d9** |
| `--border-2` | `--border-strong` | `rgba(255,255,255,.16)` | legacy carry; **not defined by d9** |

**The principle that settles it:**

> *"A canonical role does not require a canonical final value on the day the role is
> introduced. Phase 42.1 is reconciling the SHAPE of the contract. It is not
> completing the visual design of every future artist surface."*

**Why not derive warm values now:** it *"risks designing three attractive swatches
without knowing their actual use contexts."* The questions a bench would need to
answer — is `--panel-2` distinct from both ground and panel; does `--ink-3` stay
readable as metadata, disabled text and inactive controls; does `--border-2`
emphasise without becoming a second accent; do all three survive dense panels,
menus, forms, tables and overlays; do the light equivalents preserve the hierarchy —
**belong to the surface port, not to an architecture phase.**

**Why not omit them:** it would create *predictable local invention* — one component
using panel plus opacity, another a literal warm hex, another reusing the primary
border, a fourth keeping an old cool token. **That recreates the fragmentation 42.1
exists to stop.**

**On the mixed-temperature objection I raised:** it *"becomes dishonest only if the
documentation calls those values 'd9' or presents the full contract as a faithful d9
palette."*

### How to mark them — four marks, and one prohibition

`legacy-carry` · `provisional-value` · `not-from-d9` · `design-owner: 42.2` ·
`visual-change-in-42.1: none`

**Do NOT encode the lifecycle into the public variable names.** No
`--panel-2-provisional`. *"Lifecycle metadata should not leak into consumer code."*

**Two durable records, not one:**
1. a source-adjacent comment or token manifest explaining each value's source
2. **a machine-checked provenance table used by the inventory/contract test**, which
   *"should prevent a future document from labeling these values as d9-derived"*

**Alias to the existing authority rather than duplicating the value** where
representation permits. If the channel-triplet requirement forces a literal copy,
**add a test asserting the carried value still equals its cited legacy source.**

### 42.2 gets a named gate

**"Warm extension gate."** Before the first migration wave may introduce a new
consumer of any of these roles: inventory the real use sites · render the relevant
surfaces · decide whether each carried value remains, gets a warm replacement, or is
unnecessary · **record any replacement as a Funūn extension to d9** · measure
contrast where the role affects readability or boundaries.

*"This gate prevents ad hoc invention under implementation pressure."* And if 42.2
finds a role has no legitimate consumers, it may **remove** it — the contract follows
demonstrated needs, but 42.1 must not pre-emptively omit roles the application
already uses.

---

## RULING 2 — keep the decision IDs; do not mint mirrors

**Do not create 42.1 requirement IDs merely to duplicate D-2..D-11.**

> *"That adds identifiers without adding meaning. It also creates another place for
> label drift: a decision changes but its requirement copy does not. One ID is marked
> complete while the other is not. A plan cites one layer but the coverage check
> inspects the other. Future readers cannot tell which statement is authoritative."*

> *"Traceability comes from a stable obligation, an implementation mapping, and
> evidence — not from assigning two numbers to the same sentence."*

**The contract to record:** D-1 is roadmap framing, non-executable. **D-2..D-11 are
the executable obligations.** Each must appear in at least one plan's `requirements`
frontmatter, map to at least one executable task, and map to verification evidence or
an explicitly recorded non-testable boundary. No plan may claim completion while an
executable decision lacks evidence.

ROADMAP wording: *"Decision contract: D-2 through D-11; D-1 is framing only."* **No
misleading `Requirements:` line populated with invented IDs.**

### What Wave 4's gate must assert

the expected set is **exactly** D-2..D-11 · every one appears in plan frontmatter ·
every one has a task citation · every one has an evidence destination · **no unknown
or stale D-ID appears** · **D-1 is explicitly excluded as non-executable** · and
**removing one D-ID from a fixture makes the gate FAIL.**

### The general rule, worth keeping beyond this phase

**Mint a requirement ID when the requirement has an identity independent of the
decision that implements it** — an externally observable outcome, persisting across
phases, satisfied by several decisions, needing acceptance criteria independent of
implementation.

**Use decision IDs directly when** the phase is architectural or reconciliatory, the
binding contract *is* the set of decisions, each already states an enforceable
invariant, and requirement IDs would map one-to-one.

The worked contrast: 42.3's *"an artist can select light mode, retain the preference
across sessions, and receive a correct first paint"* **deserves an ID** — a
user-visible capability independent of whichever token or cookie design implements
it. 42.1's outcomes are architectural invariants: which vocabulary is canonical,
which systems retain route authority, how d9 connects, which aliases are forbidden,
what proof is required, what is deliberately deferred. **Those decisions ARE the
requirements.**
