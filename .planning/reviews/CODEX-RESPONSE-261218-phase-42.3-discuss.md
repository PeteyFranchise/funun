# Codex response — 42.3 stays one phase; #252 lands first; six markers for five routes

**Received 2026-12-18.** Paired with `CODEX-PROMPT-261218-phase-42.3-discuss.md`.
Decisions recorded as **C-1 … C-5** in `42.3-CONTEXT.md`.

## Q1 — PR #252 lands first, in a fixed order

1. Rebase #252 onto current `main` · 2. **fix its two CodeQL findings inside #252** ·
3. run its gates · 4. merge · 5. rebase 42.3 onto that merge · 6. **recompute the
five-route import union, caller sets, legacy census and closure floors** · 7. execute
against the measured result.

**Do not exclude `MetadataStudio`** — it is a required caller in the retirement proof.
**Do not absorb #252 into 42.3** — *"security remediation and palette migration need
separate ownership, evidence and review boundaries."* If #252 is abandoned its commits move
to a dedicated replacement security PR, **never into 42.3**.

**A correction to me on the remedy.** I offered 42.2's `execFileSync` conversion as the
precedent for #252's two alerts. The **principle** transfers — remove the injection source —
but *"`execFileSync` itself is not the remedy for these filesystem findings."* The fix is to
**remove the environment-controlled filesystem root from the committed test**: use
`process.cwd()` for the real source scan, and exercise the unsafe before-case by feeding an
**inline or fixture source string** to the guard predicate. The historical before-run
belongs in the security evidence, **not in a permanent env-controlled file reader**.
Dismissal is still refused.

**42.3 research and planning may continue now.** Only execution touching `MetadataStudio`
and the final graph baseline must wait.

## Q2 — one phase, five waves, one closure claim

Keep all five routes, 14 files and 116 usages together. *"Splitting the routes would
preserve the exact compatibility seam this cluster was chosen to delete"* — leaving a first
half with no independently valuable closure claim.

Wave 0 land #252, rebase, rerun the graph, refresh the named census · Wave 1 markers plus
the collaborators and split-sheets side · Wave 2 metadata and identifiers **against the
landed #252 version of `MetadataStudio`** · Wave 3 replace all six compat usages with direct
canonical roles and **delete the mechanism** · Wave 4 closure, mutation, compiled CSS,
caller graph and authenticated visual proof.

Commits may split by route for reviewability, but **the branch is not mergeable until the
complete five-route union closes**, and any shared-component conversion is evaluated
against **all** its callers, not whichever route was committed first.

**On the outstanding 42.2 review:** *"Do not allow the outstanding 42.2 authenticated review
to become permanent visual debt."* It blocks neither research nor #252, but must be complete
before 42.3's visual wave is accepted. 42.3 then gets its own separate review.

## Q3 — per rendered boundary, at the lowest complete existing root — and that means SIX sites

> Place the canonical marker on the lowest existing DOM ancestor that contains the route's
> entire claimed content, including its owned overlays, while excluding `Topbar`, the artist
> shell and unrelated descendant routes.

Prefer an existing root; introduce **one** neutral route boundary only where none exists.
**D-8 prohibits wrappers scattered around individual consumers; it does not prohibit one
real, applied route boundary.**

| # | route | mark |
|---|---|---|
| 1 | `collaborators` | the existing `px-9 py-8` content div, `Topbar` outside |
| 2 | `split-sheets/new` | the existing `max-w-3xl` page root |
| 3 | `split-sheets/[id]` **initiator branch** | the existing `max-w-3xl` page root |
| 4 | `split-sheets/[id]` **read-only party branch** | `ReadOnlyPartySummary`'s own `max-w-3xl` root |
| 5 | `vault/[projectId]/metadata` | the existing `max-w-5xl` page root |
| 6 | `vault/[projectId]/metadata/identifiers` | the existing `max-w-4xl` page root |

**Five route policies, SIX applied marker sites**, because `split-sheets/[id]` has two
mutually exclusive rendered branches. *"Do not force the implementation to report five
literal class occurrences merely because there are five routes."* Redirect and `notFound`
paths need no marker. **Each rendered branch gets its own structural assertion** — a gate
that finds one marker string somewhere in the route file is insufficient.

**Verified:** `split-sheets/[id]/page.tsx:115` early-returns `<ReadOnlyPartySummary>`,
`:234` returns the main branch, and `ReadOnlyPartySummary` has its own root at `:276`.

## Q4 — the two metadata pages need SEPARATE markers

*"In the Next.js App Router, a page is not a layout. URL nesting does not establish render
nesting."* There is no `metadata/layout.tsx`, so the two pages need independent markers.

**Do not create one to share the marker** — it would also wrap `cwr`, `onesheet` and
`registrations`, *"silently extending the canonical policy to routes outside this cluster."*
**Verified:** `metadata/` contains `page.tsx` plus exactly those four child route
directories, three of them outside the cluster.

**General rule for later clusters:** *"A shared layout couples every descendant route it
actually wraps. A parent URL or parent page does not. Cluster derivation must follow the
real layout and import graph, not path spelling."*

## Q5 — retirement needs a positive certificate, not a false predicate

`compatSeamStillNeeded` returning `false` is **necessary but not sufficient**. The
must-succeed partner proves, together: the six former sites still exist as **six named
semantic sites** · each uses its exact direct replacement preserving utility kind and
opacity · every live caller of the three components is reachable **only** through a
canonical marked surface · the caller proof derives from the **real import graph and exact
module specifiers**, failing if an unported route imports any of the three · the direct
utilities compile and resolve to the expected tuples under the **real nesting** · no
production source, Tailwind config or policy CSS retains either key or either channel · the
compiled stylesheet has the canonical selectors and **no** compatibility selectors · and the
adapter artifacts are **deleted** — both keys, both channels, the comments and fallback
logic, the runtime inventory, and `compatSeamStillNeeded` itself once no gate depends on it.

The retirement test keeps the six named former sites and their expected replacements as
**historical proof data, not a surviving adapter**, matched by semantic occurrence and exact
component path rather than unstable line numbers.

**Five mutation partners:** an unported caller added to a former compat component must fail
**naming component and caller** · a direct role reverted to its compat role must fail the
deletion gate · a removed route marker must fail the caller-policy or computed proof · a
reintroduced key or channel must fail the deletion gate · **a former site removed from the
positive manifest must fail the exact-six closure assertion rather than accepting a smaller
population.**

> A predicate returning false is only one intermediate observation and must not be the
> phase's proof of completion.
