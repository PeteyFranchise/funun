# Superseded 50.5 plans

**These are history, not contracts. Nothing here is executable.**

They were moved out of the phase directory on 2026-11-29 because
`/gsd-execute-phase 50.5` discovered all five as live plans. Executing them would have
re-run shipped work, attempted a migration that is already applied in production, and
acted on a contract number the owner retired.

| plan | why it is here |
|---|---|
| `50.5-01-PLAN.md` | Tasks 1-4. Its own frontmatter says `superseded`. It writes migration **248**, which was applied to production on 2026-11-28 |
| `50.5-02-PLAN.md` | Tasks 5-15. Marked `DECOMPOSED 2026-11-23`, "source material, not a live contract" |
| `50.5-03-PLAN.md` | Tasks 17-18, the handback-gated integrations. Same marker. The handback happened at `e15b855d` |
| `50.5-04-PLAN.md` | Backfill proof plus **CONTRACT 250** — a number the owner retired on 2026-11-27 because reserving a low contract number across parallel slices breaks a clean replay |
| `50.5B-PLAN.md` | **Shipped.** Merged at `faebbba5`, migrations 248/251/252/253 live |

Every one of them already said it was superseded in its own front matter. The directory
simply did not reflect what the documents said, and tooling reads directories.

**They are kept, not deleted.** Nine plan revisions and six NO-GO reviews are recorded in
these files and in `.planning/reviews/`. The reasoning is why the decomposition exists.

Live documents stay one level up: `50.5-DECOMPOSITION.md` (the adopted A-E split),
`50.5-CANONICAL-DEFINITION-RECHECK.md`, `50.5C-READINESS.md`, and whichever slice plan is
currently executable.
