# Codex response — neither guarantee yields: a bounded compatibility seam

**Received 2026-12-14.** Paired with `CODEX-PROMPT-261214-shared-component-accent-conflict.md`.
Recorded as **D-14** in `42.2-CONTEXT.md`.

## The ruling

**Do not accept the colour changes. Do not leave legacy classes in the room. Do not add
brandindigo to the canonical contract.** All four of my options were rejected. The missing
piece is a **temporary, policy-aware compatibility alias**:

```
.fnart-legacy { --artist-compat-doing-rgb: 129 140 248; --artist-compat-people-rgb: 129 140 248; }
.fnart-canon  { --artist-compat-doing-rgb: var(--doing-rgb); --artist-compat-people-rgb: var(--people-rgb); }
```

Exposed as `artist-compat-doing` / `artist-compat-people`. The names **must** carry
"compat" or another unmistakable migration marker; they must **not** be called canonical
roles and neither may be named brandindigo. They are **target-role adapters**, not new
product semantics.

**Why this does not repeat my accent-inversion defect:** the 151 existing `d9ac`/`d9ac2`
consumers keep reading `--doing-rgb`/`--people-rgb`, which **neither policy overrides**.
Only the converted shared components read the compat channels.

## Both rulings hold, and the gate grows a second conjunct

```
reachable_modules(surface) ∩ legacy_palette_consumers = ∅
  AND
every reachable compatibility consumer resolves to its declared canonical target
  under the surface policy
```

The second conjunct exists because without it **a compatibility alias becomes a renamed
legacy token that makes the lexical gate green while leaving the room periwinkle.** That
is the failure mode this mechanism would otherwise introduce.

## MY INVENTORY WAS WRONG — `CollaboratorPicker` was omitted

I sent a four-usage, two-component conflict. **It is six usages across three components.**
`CollaboratorPicker.tsx:258`'s `text-brandindigo` is shared with **`MetadataStudio.tsx:7`**,
so it is cross-policy too. Verified by import specifier: `CollaboratorPicker` ←
`WorkRoster.tsx:4` (room) and `MetadataStudio.tsx:7` (unported).

I had `MetadataStudio` in Plan 01's own caller table and did not carry it into the
conflict prompt — I built the inventory from the two components I had been thinking about
rather than from the full cross-policy set.

| component | compat usages | cross-policy caller |
|---|---|---|
| `CollaboratorPicker` | 1 × compat-doing | `MetadataStudio.tsx:7` |
| `CollaboratorForm` | 1 × compat-doing, 2 × compat-people | `CollaboratorRoster.tsx:9` |
| `CollaboratorIdentityLabel` | 2 × compat-people | `CollaboratorCard.tsx:14`, `PartyPicker.tsx:13` |

**Room-only, convert directly, no adapter:** `MicroReactionBar` selected state → direct
`theme-people` (2) · route `:1008` "View original" → direct `theme-doing` (1).

**6 compat + 3 direct = 9**, which closes exactly against O-1's nine. *"Do not start Wave 2
using the five-usage inventory."*

## The programme-wide shared-component rule

1. Used only by the ported surface → convert **directly**.
2. Shared only among already-ported surfaces → convert **directly**.
3. **Straddling ported and unported policies → bounded `artist-compat` role**, when exact
   preservation and canonical rendering differ.
4. Every compatibility use names its canonical target, its historical legacy tuple, its
   ported and unported callers, and its **retirement condition**.
5. **No compatibility key without a proven cross-policy caller.**
6. At final artist-dark closure, replace every compat utility with its direct canonical
   utility and **delete the channels**.

*"This is a migration adapter, not a permanent third palette."*

## Q3 — the `doing` usage uses the same mechanism

The larger periwinkle-to-amber move **strengthens** the case for compatibility and does
not change the semantic mapping. *"Do not weaken O-1 because its correct semantic target
produces a larger visual change. The policy boundary exists precisely to separate semantic
migration from collateral recolouring."*

## Q4 — D-6 is rewritten, not weakened

My proposed exception wording was rejected. The replacement:

> Unported callers of converted shared components preserve their exact computed palette.
> When a shared component's canonical target differs from its historical unported value,
> a policy-aware compatibility alias supplies the historical value under `.fnart-legacy`
> and the canonical role under `.fnart-canon`. Direct surface-only consumers use canonical
> roles without an adapter.

Recorded as a **corrective mechanism decision, not an owner acceptance of colour drift**.
**D-13 is explicitly not precedent** — *"a dev-gated mock route and two shipped artist
routes do not carry the same risk."*

## A Wave 1 mechanism amendment lands BEFORE wave 2 edits any component

Containing both channels in both policies, both Tailwind keys, the six-usage
three-component inventory, an explicit retirement condition, and **no component conversion
yet**.

Ten required computed proofs: compat-doing legacy = `rgb(129,140,248)` · compat-doing
nested canon = `rgb(255,154,60)` · compat-people legacy = `rgb(129,140,248)` ·
compat-people nested canon = `rgb(60,200,255)` · existing `d9ac`/`d9ac2` tuples unchanged
under **both real DOM arrangements** · the callout's alpha variants resolve to exact
tuples · removing the canonical override makes the room periwinkle and **fails by name** ·
removing the legacy declaration makes the unported arm fall through and **fails by name** ·
declaring `--doing-rgb`/`--people-rgb` in either policy stays **forbidden** · a
compatibility consumer outside the named inventory **fails the inventory gate**.

## Retirement condition

The layer may exist **only while at least one named shared component has both
canonical-policy and legacy-policy callers.** When every reachable artist caller is
canonical: swap compat for direct canonical utilities, delete both channels and both
Tailwind keys, and require the compatibility inventory count to reach **zero**.
