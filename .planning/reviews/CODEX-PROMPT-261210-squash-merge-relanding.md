# Codex prompt — landing PR #251 onto a main that holds the squash of its own ancestor

**Sent 2026-12-10.** Owner deferred this decision to Codex.
Archived per the standing rule: prompt verbatim, including any claims of mine that
turn out to be wrong. Response to be archived alongside as `CODEX-RESPONSE-261210-*`.

---

## The prompt as sent

I need a ruling on how to land a branch, and I will follow it.

**Answer in ONE fenced code block** so I can copy it straight back.

### The situation, all verified against the repo today

`PeteyFranchise/funun` is a **public** repo. `main` is protected by a ruleset: a PR
cannot merge until the `validate` job passes, and a **high CodeQL alert blocks the
merge with no bypass actors**, so a green `validate` is necessary but not sufficient.
`main` is also the production deploy target and GitHub Pages serves the marketing site
from it.

Branch `phase-42-execution`, PR **#251**, open against `main`:

- **224 commits ahead**, 301 files changed, +53,735 / -1,642.
- Carries Phase 42 waves 4 through 9, then Phase 42.1 end to end (7 waves plus an
  eighth gap-closure plan).
- Full validate gate passes locally, re-run independently rather than quoted:
  `verify:token-contract` 55/55 named checks, Jest 760 suites / 9,850 tests,
  `typecheck:strict` clean, `lint` 0 warnings, `security:migrations:verify` PASS,
  `audit:gate` clean, production build exit 0.

GitHub reports the PR as **CONFLICTING**.

### Why it conflicts

**The only commit on `main` since the merge base is `2995cd54` — the squash-merge of
PR #250, which came from this same branch.** So `main` holds a flattened copy of
commits that still exist individually here.

I enumerated the divergence mechanically rather than by eye:

- `main` changed 212 files vs the merge base; the branch changed 301.
- **211 paths overlap.** Of those, **199 are byte-identical** between `origin/main` and
  `HEAD` (the squash reproduced them exactly), so they auto-resolve.
- **12 paths genuinely differ.** For each I tested whether `main`'s exact blob appears
  anywhere in this branch's history for that path:

| path | verdict |
|---|---|
| `.planning/ROADMAP.md` | main's blob = branch commit `cc6a246e` |
| `.planning/STATE.md` | main's blob = branch commit `a325edec` |
| `.planning/phases/42-.../42-OPEN-ITEMS.md` | main's blob = branch commit `e3e645d7` |
| `app/globals.css` | main's blob = branch commit `860a4454` |
| `components/catalogue/LyricCommentsPanel.tsx` | main's blob = branch commit `4afbec31` |
| `components/catalogue/RoomComposer.tsx` | main's blob = branch commit `74ac9282` |
| `components/catalogue/RoomStream.tsx` | main's blob = branch commit `9627fde3` |
| `components/catalogue/TimedTrackPlayer.tsx` | main's blob = branch commit `6e8417c1` |
| `components/catalogue/VersionComparisonPanel.tsx` | main's blob = branch commit `c7f97112` |
| `tailwind.config.ts` | main's blob = branch commit `5362a012` |
| `components/catalogue/ComposerCard.tsx` | **deleted on both sides** |
| `components/catalogue/ComposerCard.test.tsx` | **deleted on both sides** |

So `main` holds **no content that is not an earlier state of this branch**. Nothing on
`main` would be lost by taking the branch's side everywhere.

**A correction I am including because it changed my own read of the problem.** I first
reported the two `ComposerCard` files as "content on main that never existed on this
branch", and called that the material finding. It was wrong, and it was my bug, not a
repo fact: the files exist on neither side, my blob lookup returned an empty hash from
each side, and my search then failed to match that empty hash against history and
printed UNIQUE. They are a plain delete/delete.

One more thing I initially mis-flagged as a conflict: Phase 42.1 **moved**
`lib/playbook/markdown-components.tsx` to `components/playbook/` so the Tailwind content
glob would see it (its 63 authored utilities had never compiled). I expected a
rename-versus-modify. `main` never touched the `lib/` copy, so it is not a conflict.

### The migrations, which is the part I am least sure about

The diff adds **eight migrations, 256 through 263**, and they are **already applied to
production**. They were owner-applied by hand with per-probe verification; the phase
ledger records the production ceiling at **263**. Merging reconciles the repo with the
live database rather than proposing schema changes.

Two notes. `262` drops IP-derived coarse location from a share-link access log and had
to DROP and CREATE its reader because `CREATE OR REPLACE` cannot change a return type.
Its probe set deliberately includes a **must-succeed** call, because the three refusal
probes would all pass if the function had been dropped and never recreated.

This repo also has a documented history of **structurally-green controls that enforced
nothing** — four shipped to production — which is why I distrust a clean merge result
that I have not independently probed.

### The question

**How should #251 land, and why?**

Consider at least:

1. **Merge `origin/main` into the branch, rebase onto it, or reset the branch to `main`
   and re-apply as one squashed commit?** Given `main` holds the squash of this
   branch's own ancestor, is a merge commit here honest history or noise?
2. If a **squash** is right, is there a real cost to collapsing 224 commits that carry
   per-wave summaries, mutation proofs and deviation records? The planning artifacts are
   committed in-tree, so the prose survives either way; what is lost is per-commit
   attribution of which proof belonged to which wave.
3. **Is "take the branch's side on all 12" actually safe**, given the table above, or is
   there a failure mode that a blob-identity check like mine would miss? Name it if so.
4. Does the **already-applied migration set** change the answer? Specifically: is there
   any risk in re-landing SQL files whose effects are already live, and should the PR
   carry anything extra so a future reader does not re-apply them?
5. Whatever you rule, name the **specific thing to verify after** the resolution and
   before merge — given that `validate` passing is necessary but not sufficient here,
   and given this repo's record of green checks that proved nothing.

I will do the work. I need the ruling on the strategy.
