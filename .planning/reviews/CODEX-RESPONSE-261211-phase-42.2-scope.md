# Codex response — Phase 42.2's scope, and the closure gate that replaces "delete legacy"

**Received 2026-12-11.** Paired with `CODEX-PROMPT-261211-phase-42.2-scope.md`.
Owner deferred this decision to Codex; the ruling is being followed.

## Ruling

**Phase 42.2 is "Artist palette scoping and Writer's Room completion."** Not the
49-route artist migration, and **not the vault.**

My suggested pattern-setter was rejected. The Writer's Room is the right one because it
is already substantially warm, mechanically bounded by two committed enumerations,
carries exactly three known unported components **and both** known cross-palette shared
components, is small enough to review completely — and can avoid editing
`MetadataStudio.tsx` while the CodeQL session owns it.

The reasoning I want to keep: **"The first phase should maximize what it proves, not
maximize how many files it recolors."**

## The programme, reframed

My three-phase framing was wrong and is replaced:

- **42.1** token-contract reconciliation and d9 wiring — **complete**
- **42.2** artist palette scoping and Writer's Room content completion
- **42.x** remaining artist dark route clusters, each independently closable
- **final artist-dark closure** — zero artist-reachable legacy consumers
- **then** artist light activation (the old "42.3" was a premature promise)
- **separately owned platform phase** — global legacy-definition retirement

Cluster numbers are **not** to be fixed before the import and shared-component graph
determines their natural boundaries.

## The gate, replaced

**"Legacy deletion as the closure gate" is wrong.** Definitions are repository-wide and
admin still depends on them, so they cannot be deleted per route. Three distinct gates:

- **per-surface:** zero legacy consumers in the complete reachable graph of the claimed
  surface — **this is what 42.2 closes on**
- **artist-program:** zero legacy consumers reachable from any artist surface
- **future platform:** zero repository consumers across artist, admin, buyer, public,
  tests, raw CSS and runtime policies — only then delete the definitions

**Neither of the first two deletes a repository-wide token definition.**

## The one check

```
reachable_modules(surface) ∩ legacy_palette_consumers = ∅
```

The **surface palette-closure gate.** Its output must name the surface, entry point,
scope owner, the reachable module set, the legacy-consumer set, the exact intersection,
the import path from entry to each violation, the token that caused it, any unresolved
import edge, and any shared component crossing a policy boundary. It must fail on a
missing entry point, an **empty reachable set**, an unclassifiable import, a missing or
wrong scope marker, a non-empty intersection, or an unknown candidate.

## The atomicity constraint — the sharpest point in the ruling

**Applying only the outer legacy artist policy would regress the room.** The d9 keys
read canonical triplets (`tailwind.config.ts:91-97`), so overriding those triplets at an
artist boundary changes the already-warm room unless the room re-overrides in the same
change. **No intermediate commit may produce that tree.** Verified against the config
rather than taken on faith.

## Wave order

- **Wave 0** define the mechanism: legacy artist policy values, warm artist policy
  values, one reusable scope boundary, computed-style tests for both. Do not apply.
- **Wave 1** apply **atomically**: legacy/default policy at the shared artist boundary
  and warm policy at the room's content boundary, in one change, preserving the room's
  current computed colours *and* unported callers' current computed colours.
- **Wave 2** complete the room: port the three unclaimed components; convert `LearnWhy`
  and `CollaboratorPicker` to canonical theme consumers, proved under **both** policies,
  with **no palette prop** and **no caller edits**.
- **Wave 3** prove and close: whole reachable-surface gate, computed and visual
  evidence, committed named reachable set and zero-intersection result, mutation proof,
  and a reusable handoff template for later clusters.

## Surface-boundary honesty

**A warm scope inside the room cannot recolour ancestor navigation or header.** So 42.2
must not claim the whole screen is warm. It closes **"Writer's Room content surface
complete"**; the global artist shell stays a separately owned legacy surface for a later
cluster. Every completion report must state whether it covers route content, shared
shell, modal/portal roots, or all three — *"Do not use 'route complete' to mean 'the
page subtree is complete except for the shell' without saying so."*

## Mechanism

Route/surface scope inheritance. **No palette props. No duplicated components.** A
centralized artist policy supplies legacy values for unported content; a warm scope at a
ported surface's boundary overrides the canonical variables; shared components consume
only the canonical `theme-*` bridge and follow the nearest scope; **child components
never apply or remember the wrapper.**

Consistent with D-8, which rejected a **dead** class no owner applied — not scoped
inheritance. *"A scope applied once at an enumerated route/surface boundary is an
ownership mechanism, not a consumer obligation."*

## Mutation proofs required before trusting the gate

1. Legacy key into the **deepest reachable** room leaf → fails, names file, token, and
   the import path from the room entry.
2. Restore → passes.
3. Same token into an **unreachable** catalogue sibling → the room gate must **not**
   claim it reachable, while the repo-wide no-new-legacy gate still fails.
4. Remove or disguise one import edge → a population or cross-enumeration assertion
   fails. **The reachable set must not silently shrink and pass.**
5. Remove the warm scope marker → scope-ownership assertion fails **even with a zero
   token intersection.**

## Two enumerations again

Parser-based transitive graph, cross-checked against 42.1's committed room handoff
enumeration, **symmetric difference committed and every difference classified.** Fail if
a previously reachable file disappears without a recorded import-graph explanation. For
later clusters the second source may differ (build trace, route manifest, render
instrumentation) — its purpose is to make omissions visible.

## Admin

**The 39 admin usages do not expand 42.2.** Admin has its own `.fncon` scope, a dark
default, a shipped light option and real users. *"Do not port admin as collateral work
inside an artist phase."* It may keep the legacy keys temporarily **but not anonymously
or indefinitely** — a separately owned item carries the exact 39-usage named baseline, a
no-new-admin-legacy gate, dark and light regression requirements, and explicit ownership
of global legacy-definition deletion.

The raw root variables (`var(--ink)` 1,161 consumers, `var(--border)` 535) stay until
every buyer and admin dependency is deliberately decoupled. **Do not repoint them
globally during artist route waves.**

## The CodeQL overlap

No edit to `MetadataStudio.tsx` should be needed to preserve its palette — scope
inheritance handles it. After the CodeQL branch lands: merge it before executing any
plan that reads the MetadataStudio import graph, re-run the caller and reachability
enumeration, and confirm it did not change `CollaboratorPicker` ownership or add a
shared edge. **Do not edit that file concurrently.** `MetadataStudio` is explicitly not
the pattern setter; it belongs to the later vault-metadata cluster.
