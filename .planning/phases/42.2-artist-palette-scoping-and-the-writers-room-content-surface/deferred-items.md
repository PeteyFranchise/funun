# Deferred items — out of scope for this wave

## `__tests__/artist-palette-policy.test.ts`'s "decide-now" hunk-diff check is pre-existing-broken, not caused by 42.2-02

**Found during:** 42.2-02 Task 1, running `npx jest __tests__/artist-palette-policy.test.ts`.

**What's broken:** The test `decide-now: every git-diff hunk against app/globals.css
starts after line 26...` runs `git diff --unified=0 -- app/globals.css` (working tree
vs. the index/HEAD) and asserts `hunkHeaders.length > 0`. That diff is empty whenever
`app/globals.css` has no *uncommitted* changes relative to HEAD — which has been true
since Plan 01's own Task 3 commit (`de87d2c8`) landed D-7's values. The assertion was
only ever true transiently, during Plan 01's own session, before its own commit. It is
unrelated to 42.2-02's edits (`app/(artist)/layout.tsx`,
`app/(artist)/vault/works/[workId]/page.tsx`) — confirmed by reproducing the failure
with `git diff --unified=0 -- app/globals.css` on a clean working tree, independent of
any Wave 1 edit.

**Why not fixed here:** Scope boundary — "only auto-fix issues DIRECTLY caused by the
current task's changes." This test's design flaw (asserting on a transient
uncommitted-diff state rather than on a committed comparison, e.g. `git diff
HEAD~1..de87d2c8` or `git show de87d2c8 -- app/globals.css`) predates this wave and
touches a file (`app/globals.css`) this wave never edits.

**Who should fix it:** Whoever next touches `__tests__/artist-palette-policy.test.ts`
or re-litigates Plan 01's D-7 coverage. The fix is straightforward: pin the comparison
to the specific commit range D-7 landed in, not to the live working tree.
