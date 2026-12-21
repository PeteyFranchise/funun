# Codex prompt — Phase 42.3's discuss: the first route cluster, and a PR collision

**Sent 2026-12-18.** Owner asked for the discuss prepared as a Codex prompt.
Archived per the standing rule: prompt verbatim, including any claims of mine that
turn out to be wrong. Response to be archived alongside as `CODEX-RESPONSE-261218-*`.

---

## The prompt as sent

Phase 42.2 is merged to `main` (squash `e9053bf2`). This is the discuss for **42.3, the
first artist dark route cluster**, whose boundary I derived from the import graph as you
instructed rather than fixing it ahead of the graph.

**Answer in ONE fenced code block** so I can copy it straight back.

### The graph's decisive finding

**The artist surface is barely coupled.** Of roughly 150 components reachable from the 49
artist routes, **133 serve exactly one route**. Only **nine** are both shared and
legacy-carrying, and eight of those are shared by exactly two routes:

| shared by | components |
|---|---|
| 15 routes | `Topbar` (outside every cluster by D-2) |
| 5 routes | `CollaboratorIdentityLabel` |
| 3 routes | `CollaboratorForm` |
| 2 routes | 14 components, 8 of them legacy-carrying |

So the only real constraint on a cluster boundary is that **a shared component forces its
routes to move together.** Everything else can be drawn freely.

### The cluster, and why the owner chose it

**Five routes:** `collaborators` · `split-sheets/[id]` · `split-sheets/new` ·
`vault/[projectId]/metadata` · `vault/[projectId]/metadata/identifiers`.

**Measured** (union of five transitive import graphs, comments stripped, eleven-key
vocabulary, `git ls-files`): **53 reachable modules · 14 files with legacy keys · 116
usages.** The room's closed surface was 100 / 9 / 54 — so this is **denser, not broader**.

**The owner chose it to retire D-14's compatibility seam**, over the heaviest routes
(`contracts` alone carries 142 usages and shares almost nothing). Their reasoning: an
adapter left in place becomes permanent.

**I verified the retirement premise rather than assuming it.** All three compat components
and all three cross-policy callers are inside the cluster:

| compat component | its artist routes | all in cluster or ported? |
|---|---|---|
| `CollaboratorIdentityLabel` | collaborators, split-sheets/[id], split-sheets/new, vault/metadata, **works/[workId] (ported)** | **yes** |
| `CollaboratorForm` | collaborators, vault/metadata, **works/[workId] (ported)** | **yes** |
| `CollaboratorPicker` | vault/metadata, **works/[workId] (ported)** | **yes** |

Cross-policy callers: `MetadataStudio` (only from vault/metadata) · `CollaboratorRoster`
and `CollaboratorCard` (only from collaborators). **All inside.**

One component I expected to matter does not: `LearnWhy` is reachable from `settings`,
which is outside the cluster — but it is **not a compat consumer**. It was converted
directly in 42.2, and its unported caller is covered by D-13's accepted exception.

### THE COLLISION — and it is the reason I am asking rather than proceeding

**PR #252 has open, uncommitted-to-main edits to `components/vault/MetadataStudio.tsx`.**
That file is a cross-policy caller inside this cluster, and 42.2 was explicitly forbidden
from touching it for this reason.

#252's state: **OPEN, BLOCKED, and now BEHIND.** It is blocked on **two of its own
`js/path-injection` alerts** — test-only, `process.env` source, literal filenames, in the
guard that proves its fix works. And `main` moved under it when 42.2 merged, so it needs a
rebase regardless.

Its content is valuable and unlanded: 15 real CodeQL alerts fixed, plus **10 more call
sites the alert board never listed** — its central finding being that all 14 flagged
`js/request-forgery` alerts shared one taint source in demo-mode code that cannot run in
production, so "21 critical" was never 21 problems.

Relevant precedent: 42.2 faced the same class of blocker — 6 critical
`Uncontrolled command line` alerts in its own test harness — and resolved it **not by
dismissing** but by removing the injection class outright, converting 15 shell-string
`execSync` git calls to `execFileSync('git', [...argv])`. That merged clean.

### The questions

**Q1. What is the sequencing?** Three readings and I do not know which you intend:
  - **#252 lands first.** Its `MetadataStudio` edits are then in `main` and 42.3 ports on
    top. Costs waiting on an owner dismissal or a second fix of the same class 42.2 just
    solved differently.
  - **42.3 proceeds and excludes `MetadataStudio`.** But it is a cross-policy caller whose
    port is *required* for the seam to retire, so excluding it defeats the phase's purpose.
  - **42.3 absorbs #252's fix**, applying the `execFileSync` remedy to its two alerts as
    part of this phase. Unifies the work; mixes a security fix into a palette phase, which
    is the kind of blending that makes a colour change unreviewable.

**Q2. Is 116 usages across 14 files one phase or two?** It is twice the room's volume. The
room took four waves plus a mechanism amendment — but most of that was building the gate,
the policies and the compat seam, all of which 42.3 **inherits**. My instinct is that this
is shorter than 42.2 despite being denser, but I have been wrong about volume before.

**Q3. Where do the five warm markers go?** 42.2's landed on an **existing** content div
that happened to be a sibling of `Topbar`, which is what let D-8's "no wrapper per
consumer" rule hold. **I have not yet checked whether these five routes have comparable
nodes.** If some do not, the options are a new wrapper element (which D-8's reasoning
disfavours but does not forbid, since D-8's objection was to a wrapper *never applied*) or
marking something higher. Is there a rule, or is it per-route?

**Q4. Does one marker serve a route and its child?** `vault/[projectId]/metadata` and
`.../metadata/identifiers` are parent and child. If the parent's layout wraps the child,
one marker might cover both — which would also mean the two routes cannot be split across
clusters. Does that change how later clusters should treat nested routes generally?

**Q5. What does the seam's retirement actually have to prove?** The retirement predicate
added in 42.2's gap-closure asserts a named component has callers on **both** policy
sides. When the last one goes canonical it returns false — but *"it returns false"* is a
refusal-only claim, the shape this repository has shipped four structurally-green controls
on. What is the must-succeed partner that proves the seam is gone rather than that a
predicate flipped?

### Constraints

- The gate, both predicates, the five mutation proofs, the portal inventory, the
  two-enumeration rule and the floor-revision procedure **already exist**. This phase
  supplies a surface, not a mechanism.
- `Topbar` (15 routes) stays outside every cluster until the shell is deliberately ported.
- Admin separately owns the global legacy-definition retirement and gates final closure.
- **Never repoint the root legacy variables.** No legacy definition deletion.
- **No typeface** — the owner's deferred design choice, pending font shopping.
- The authenticated-room visual review from 42.2 is **still pending**; 42.3 will add its
  own, and the owner now has two outstanding.
- The repository is public. No dashes in user-facing strings.

I will do the work. I need the sequencing and the shape.
