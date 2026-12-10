# Codex response — landing PR #251 onto a main that holds the squash of its own ancestor

**Received 2026-12-10.** Paired with `CODEX-PROMPT-261210-squash-merge-relanding.md`.
Owner deferred this decision to Codex; the ruling is being followed.

## Ruling in one line

**Merge `origin/main` into `phase-42-execution`** (preserving branch history), resolve
to an **exact copy of the pre-merge branch tree**, pass every gate on the reconciled
head, then **squash-merge PR #251 into `main`**. Do not rebase. Do not reset and
recreate. Do not final-merge with a normal merge commit.

## The evidence that beat my own analysis

My prompt offered a path-by-path blob-identity table over 12 differing files. Codex
produced a stronger check: **whole-tree equivalence.**

`origin/main`'s complete tree hash is `5150689c1615f4284c9932fae25d31c678191fe0`, and
that exact tree exists at branch commit `91af2782648fb493a443d5a534fc0bf94748ab93` —
67 commits back. So `origin/main` is a complete tree-equivalent replacement for that
historical branch point, which proves at once that every path, **file mode**, name,
case and deletion matches, with no main-only content to preserve. A blob table cannot
establish file-mode or case-only changes, nor auto-merged changes in files that were
never reported as conflicting.

## Why not rebase, in this repo specifically

A bounded 67-commit suffix rebase is technically possible and is still wrong here,
because **the phase artifacts cite commit hashes in committed prose.** Codex named the
families at risk, including `88e002eb`, `9f9aadc3`, `9dc4288b`, `9858791c`, `52a1987a`,
`f49d1b1b`. Rebasing turns a committed verification statement like *"FOUND: 88e002eb"*
into a false statement, and repairing those records after the fact means rewriting
execution evidence after execution. One honest reconciliation merge is cheaper and
truer. A rebase would also force-push an open reviewed PR and void its check results.

## The correction that matters most to me

**Migrations 256 through 263 are ALREADY on `origin/main`, every blob byte-identical
to the branch copy.** They show as additions only because GitHub compares through the
stale merge base, and they should vanish from the net diff once the reconciliation
merge lands. PR #250 already landed them in Git.

That makes the claim in my PR body — that #251 carries eight migrations needing to be
reconciled with production — **wrong, and it needs correcting on a public PR.** The
production ceiling at 263 remains operationally true; it is simply not a reason to
re-land or reapply anything.

Explicitly forbidden: rerunning 256-263, adding `IF NOT EXISTS` or exception
swallowing to make repetition look safe, rewriting SQL that is already the repository
and production record, and treating refusal-only probes as proof that 262's reader
exists.

## The resolution proof

Because the correct result contains nothing from `main` the branch does not already
supersede, **the staged merge tree must equal the pre-merge branch tree exactly** —
compare tree hashes before committing, and compare `HEAD^{tree}` after. That verifies
the whole resolved tree rather than the 12 visibly conflicting files. If the hashes
differ, inspect rather than explain it away.

Conditional safety of "take the branch side on all 12": yes, given a fresh fetch
confirming `origin/main`'s tree is unchanged **and** the completed merge tree matching.
The blob table alone could miss file-mode changes, case-only path changes,
rename/delete interactions, auto-merged non-conflicting changes, an accidentally staged
unrelated file, manual conflict-marker damage, or a `main` update arriving after the
enumeration.

## Working-tree precondition

**Do not operate in the current dirty checkout.** It holds the owner's private and
unrelated modifications plus an untracked review prompt. Preserve them outside the
landing operation or use a clean worktree, and **do not clear them with a destructive
reset.**

## Expected net delta after reconciliation

Approximately **101 files changed, 22,584 insertions, 216 deletions** — recompute
rather than hard-code if any legitimate fix lands first. Migrations 256-263 absent from
that net diff; both `ComposerCard` files still absent; the Playbook move represented as
intended.

## The landing gate, in order

- **A. Tree integrity** — reconciled tree equals recorded pre-merge tree; no conflict
  markers; no private file in the commit; net diff is only the post-#250 continuation.
- **B. Local execution gate on the exact merge commit** — all 55 named checks, full
  Jest, `typecheck:strict`, `lint` at zero warnings, `security:migrations:verify`,
  `audit:gate`, production build. **Do not reuse pre-merge results even though the tree
  is expected to be identical** — the commit and CI context changed.
- **C. Migration/runtime** — ledger through 263, nothing pending, 262's **must-succeed**
  probe plus its refusal probes, no reapplication.
- **D. GitHub on the exact pushed head** — `validate` green, CodeQL complete, **zero
  merge-blocking high alerts**, PR no longer CONFLICTING, displayed diff matching the
  locally approved delta, no unexpected workflow or deployment file.
- **E. Squash-merge**, then confirm `main`'s tree equals the validated head's, the
  production deploy uses that commit, and Pages stays healthy.

**The high CodeQL alert is a hard stop.** Green `validate` is not sufficient: open the
alert and decide whether it is real, a stale duplicate awaiting re-analysis, or a
defensible false positive for the repository's own security-review process. Do not
weaken the ruleset, broadly suppress the query, or use an unrelated ref to evade it.

## The cost of the squash, accepted deliberately

`main` loses per-task granularity, per-commit authorship in ordinary `git log`, per-wave
bisect points, direct hash navigation from a fresh clone, and granular reverts. The
plans, summaries, baselines, verification report and mutation evidence survive as tree
content. **Because those artifacts cite old hashes, preserve the execution history
through one durable reference** — keep `phase-42-execution` as an archived branch, or
push an annotated evidence tag naming PR #251, Phases 42 and 42.1, the validated head
and the final squash commit. Do not rely on GitHub keeping unreachable PR objects.

If policy forbade archival branches or tags, a normal merge would become preferable to
making committed hash references unverifiable. No such policy exists here.
