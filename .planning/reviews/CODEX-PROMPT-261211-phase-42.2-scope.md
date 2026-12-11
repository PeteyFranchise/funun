# Codex prompt — how to scope Phase 42.2, whose stated closure gate may be unachievable

**Sent 2026-12-11.** Owner deferred this decision to Codex.
Archived per the standing rule: prompt verbatim, including any claims of mine that
turn out to be wrong. Response to be archived alongside as `CODEX-RESPONSE-261211-*`.

---

## The prompt as sent

I need a ruling on how to scope a phase, and I will follow it.

**Answer in ONE fenced code block** so I can copy it straight back.

### Background, in one paragraph

Phase 42.1 just landed on `main` (squash `1879419f`). It made the d9 warm palette the
app's real token architecture: seven d9 Tailwind colour keys now resolve through
canonical channel triplets instead of compiled hex, eleven zero-consumer custom
properties and a never-applied `.d9-room` wrapper are deleted, and a standalone
verifier (`npm run verify:token-contract`, 55 named checks, runs before Jest because
jsdom cannot load under Jest's CJS loader) guards it. Jest is at 760 suites / 9,850
tests.

The programme was framed as three phases:

- **42.1** token-contract reconciliation and d9 wiring — **done**
- **42.2** artist dark port **by route-level wave, with legacy token deletion as its
  closure gate**
- **42.3** artist light activation

42.2 has **no ROADMAP entry and no phase directory.** It exists only as references
inside 42.1's entry. I am about to write that entry and I think its stated closure gate
is wrong.

### Two decisions 42.2 inherits, already recorded

**D-7: port by complete rendered surface, never by file.** 42.1 deliberately left three
components unported (`CopyLyricMenu.tsx`, `MicroReactionBar.tsx`,
`TakeMarkerExport.tsx`) rather than port them individually, and bounded the gap by two
independent mechanical enumerations with the symmetric difference committed
(`42.1-ROOM-SURFACE-HANDOFF.md`).

**D-8's consequence: the artist surface has no palette-scope mechanism at all.**
Deleting `.d9-room` removed the only one, dead though it was —
`app/(artist)/layout.tsx:138` applies no wrapper. Three candidates were recorded with
costs and routed here, not decided:

| mechanism | cost |
|---|---|
| route-level palette wrapper applied by the layout; shared components read namespaced `theme-*` bridge keys | one copy of each component; palette follows the mount point |
| a palette prop on each shared component | explicit at every call site, but the component carries two colour sets and every new caller must remember to pass one |
| a copy per palette | rejected on sight — two sources of truth for one control |

Recommended: the first. This was argued **not** to be a reversal of D-8, whose objection
was that `.d9-room` was *never applied* — *"creates a silent requirement that every
consumer remember a wrapper."* A wrapper a layout applies once carries no such
requirement. The distinction is application, not wrappers.

### The measurements, taken today, not quoted from the roadmap

The roadmap's own counts are explicitly marked superseded, so these are fresh:

| measure | value |
|---|---|
| artist routes (`page.tsx` under `app/(artist)`) | **49** |
| component files still using legacy `ink`/`card`/`hair`/`lav` keys | **133** |
| component files already on d9 keys | **47** |
| d9 utility usages | **1,428** |
| legacy Tailwind key usages | **763** (`hair` 269, `lav` 237, `card` 202, `ink` 55) |

Raw-CSS consumers of the legacy **root variables**:

| variable | consumers |
|---|---|
| `var(--ink)` | **1,161** |
| `var(--border)` | **535** |
| `var(--lav)` | 32 |
| `var(--card)` | 4 |
| `var(--hair)` | 1 |

### Why I think the stated gate is unachievable as framed

**First, the root variables are not artist-only and cannot be deleted by this programme
at all.** Buyer `.fnbl` (light by default, in production) and admin `.fncon` both read
the root variables, so a root-token edit is a three-surface change and two of those
surfaces ship light mode to real users.

**Second — and this is the fact I think decides it — the legacy Tailwind keys are not
artist-only either.** Usage by directory:

| directory | legacy key usages |
|---|---|
| `components/admin` | **39** across 12 files |
| `components/buyer` | **0** |
| `app/(artist)` | 61 |
| `components/vault` | 71 |
| `components/catalogue` | 61 |

So "delete the legacy tokens" would **break the admin surface**, which is nowhere in an
artist-dark-port phase's scope. The gate cannot fire from inside 42.2 without either
porting admin as well, or redefining what "legacy deletion" means.

I may be wrong about what the gate was intended to mean. It is possible it meant only
the legacy keys *within ported artist routes*, which would be achievable per route. The
framing does not say.

### The question

**How should 42.2 be scoped, and what should its closure gate be?**

The options I see, and I am not confident between them:

1. **One pattern-setter route end to end, then close.** Port a single complete route
   (I would pick the vault, adjacent to the Writer's Room work and carrying the shared
   components), establish the route-level completion rule and the wrapper mechanism,
   and move legacy deletion to a later phase once every route is ported. Keeps a phase
   reviewable and leaves D-7 intact.
2. **Keep the gate, split into 42.2a/b/c by route cluster.** Honours the original
   framing, costs more planning overhead, and nothing closes until the last sub-phase
   lands.
3. **High-traffic core first** (dashboard, vault, launchpad), then reassess — but
   picking routes by traffic rather than by shared-component boundaries probably
   straddles more shared files at once, which is what D-7 exists to avoid.

Consider at least:

- **Is "legacy deletion as the closure gate" salvageable** by redefining it per-route,
  or should it move to its own phase? If per-route, what exactly must be true of a
  route for it to count as ported, given shared components that straddle ported and
  unported routes?
- **Which route is the right pattern-setter**, if that is the answer? I suggested the
  vault on adjacency grounds, but it also holds 71 legacy usages and
  `MetadataStudio.tsx`, which may be the hardest file rather than the most instructive.
- **Should the mechanism decision land before or inside the first ported route?** It
  is a prerequisite for any shared component, and the first route will contain some.
- **Does the admin surface's 39 usages change the programme shape** — does there need
  to be a fourth phase for admin, or does admin keep the legacy keys indefinitely while
  artist moves off them?
- **What is the one check** that would catch a route reported as ported while a
  component it renders still reads legacy tokens? 42.1's equivalent mistakes were
  caught by whole-tree and whole-census comparisons rather than per-file ones, and I
  would rather design that check in than add it after.

One live constraint: a parallel session is fixing seven CodeQL XSS alerts in
`components/vault/MetadataStudio.tsx` and `components/vault/TrackList.tsx` right now.
`MetadataStudio.tsx` is the single file that overlaps with 42.2's shared-component
todo.

I will do the work. I need the ruling on the scope and the gate.
