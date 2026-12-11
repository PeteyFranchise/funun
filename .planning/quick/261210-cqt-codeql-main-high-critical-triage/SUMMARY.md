---
slug: 261210-cqt-codeql-main-high-critical-triage
date: 2026-12-10
status: complete
---

# Summary

All 33 open high/critical CodeQL alerts on `refs/heads/main` triaged with evidence; the real ones
fixed, the rest written up for the owner. **Nothing dismissed.**

Full triage: `.planning/security/2026-12-10-codeql-main-high-critical-triage.md`.

## One defect accounted for 17 of the 33

Thirteen client-component `fetch()` calls interpolated a dynamic path segment without encoding it
(14 alert instances). `projectId` arrives from the `[projectId]` route segment, which Next.js
hands over **already percent-decoded**, so the caller chose the whole path:
`projectId = '../../admin/action'` turned `/api/vault/${projectId}/documents` into
`/admin/action/documents`. Three further `js/xss` alerts in `MetadataStudio.tsx` share the same
reported source and reach `<a href>` through the response of the tainted request.

**The barrier was already proven inside this repo.** `MetadataStudio.tsx` was half-converted:
lines 192/249/905 encode and drew no alert; 308/338 did not and drew alerts 17/18. Same file, same
query, same taint source. `ToolsPanel.tsx` splits the same way (295 encoded/unflagged, 273
un-encoded/flagged). That is stronger than the query documentation, and it matches
CODEX-RESPONSE-261129, which established by execution that `startsWith('/')`, origin equality and
`new URL(input, CONSTANT)` are all NOT barriers.

Fixed 14 flagged sites plus 3 un-flagged `<a href>` siblings in the same file carrying the
identical defect — a half-fixed file is exactly what the 261129 review faulted.

## A near-miss worth recording

My first batch of edits used `perl -pi -e "s{...\Q`/api/vault/${projectId}/tracks`\E...}"` in a
**double-quoted** shell string. Bash expanded `${projectId}` to empty, so every pattern missed,
`perl -p` does not fail on no-match, `set -e` passed, and the step printed "9 files done (11
sites)". Only `git diff --stat` showing 2 files instead of 10 caught it. Redone in python with a
per-site occurrence assertion that aborts on any count mismatch.

## The ReDoS was real and measured, not inferred

`extract-pdf-text.ts`'s TJ-array catch-all `[^[\]]` matched `(` and `)` individually while the
sibling `\([^)]*\)` matched the pair as one unit — two parses per `()`, 2^n for n pairs. On
`'[' + '()'.repeat(n)`: 48ms at n=22, 234ms at 24, 1070ms at 26, 2870ms at 28 — clean doubling.
After excluding `(`/`)` from the class: flat microseconds. Reachability stated rather than assumed
from the path — the helper is imported only by two test suites and its own header says test-only,
so there is no untrusted input. Fixed because the regex is genuinely wrong and it was cheap to
prove, not because it was exploitable.

## Both fixes have a guard that was shown failing first

- `__tests__/client-fetch-route-encoding.test.ts` — behavioural (four hostile segments escape the
  route un-encoded, none encoded) plus a source guard over nine named components. Run against the
  pre-fix sources through `FUNUN_FETCH_GUARD_ROOT` so the predicate is identical in both runs:
  **9 failed → 19 passed.** It also asserts every guarded file contains a `fetch` template, so a
  rename cannot make it scan nothing and pass.
- `__tests__/pdf-extract-redos.test.ts` — times `OP_PATTERN_SOURCE`, newly exported so the test
  measures the pattern the module actually uses rather than a copy that would keep passing after a
  regression. Carries a **positive control** asserting the old pattern still exceeds 150ms on the
  same input; without it a green run could not distinguish a working fix from a harness that
  measures nothing. The `RegExp` is still built per call because `/g`'s `lastIndex` would
  otherwise resume mid-stream on a document's second content stream.

## The 15 false positives, by mechanism

| Alerts | Mechanism | Evidence |
|---|---|---|
| 37 | `<img src>` ← Supabase `getPublicUrl` | written only at `assets/route.ts:132`; not in the PATCH field allowlist; `<img src>` has not run `javascript:` in a shipping browser in over a decade |
| 36 | `<a href>` ← `process.env` | source is `process.env` itself; env access already implies code execution |
| 34, 35 | `URL.createObjectURL(file)` → `.src` | the `File` contributes no characters; output is a UA-generated `blob:` URL. `CoverArtUpload.tsx:21` has the identical shape and is unflagged |
| 22–28 | operator-run scripts | not in any build graph; the operator setting `SUPABASE_URL` already holds the service-role key. Same trust model Codex accepted 2026-11-28 and explicitly distinguished from shipped code |
| 42, 43, 44 | `new RegExp` from a capture | the capture group is `([a-z0-9_]+)` — metacharacters are unrepresentable, not merely unlikely |
| 41 | `new RegExp(sqlPatternMatch[1])` | compiling the migration's own pattern IS the assertion; escaping would make it assert a string matches itself |

## Verification

Rebased onto `1879419f` (Phase 42.1) and re-run in full against that commit's lockfile.

| step | result |
|---|---|
| `security:migrations:verify` | PASS |
| `verify:token-contract` | 55/55 named checks |
| `typecheck:strict` | clean |
| `lint` (`--max-warnings=0`) | clean |
| `npm test -- --runInBand` | 762 suites, 9876 tests, all pass |
| `audit:gate` | clean, no active deferrals |

**A correction to this summary's first draft:** it said `npm run verify:token-contract` does not
exist in this repo. That was true of the pre-42.1 base and wrong about `main` — 42.1 added it as a
required step before Jest. It passes 55/55. `main` at 42.1 is 760 suites / 9850 tests, so 762/9876
is that baseline plus this branch's two suites and 26 tests, which doubles as the check that
nothing else moved.

`node_modules` was absent in this worktree at the start. Installed before running anything — the
documented trap that once invented 348 type errors and 38 failing suites by resolving up to the
parent checkout.

## The alert set was never a census of the defect

Ten further cluster-A call sites sit in `components/catalogue/TimedTrackPlayer.tsx` (8) and
`VersionComparisonPanel.tsx` (2). None was in the 33, and none is new: both files exist at the
base `2995cd54`, the counts are 8-vs-8 and 2-vs-2 across the range, the matching lines are
byte-identical by `shasum`, the range's total change to both files is 2 insertions and 2
deletions (the waveform `className`), and the files were first added `a34d7eaf` 2026-09-02 and
`86bf830b` 2026-09-03 — three months ago.

**Why the board omitted them.** All 14 flagged cluster-A alerts report one taint source:
`lib/vault/demo-store.ts:42`, a `JSON.parse(await fs.readFile(...))`. A filesystem read is
modelled; a prop is not. `workId` is declared `workId: string` at `TimedTrackPlayer.tsx:102`, no
catalogue or works page imports `demo-store`, and the only `fs` reads in `components/catalogue/`
are inside `.test.tsx` files. No modelled source, no alert — with a byte-for-byte identical sink.

So the 14 were not the population of this defect; they were the subset downstream of one
`fs.readFile` in demo-mode code that cannot run in production at all (`next.config.mjs` throws if
`NEXT_PUBLIC_VAULT_DEMO=true` under `NODE_ENV=production`). Restructure that one file and the
count for this defect class moves arbitrarily with no change to real exposure. "21 critical
`js/request-forgery`" was never 21 problems — it was 14 sinks with a modelled source plus 7
operator scripts, against at least 24 in shipped client code and 217 interpolated `fetch()` URLs
repo-wide. `open high/critical alerts` does not mean `outstanding defects`, which is this repo's
own label-integrity failure mode wearing a security badge.

Fixed all ten; guard now covers 11 files, **fails 11-for-11** against `origin/main` and passes
21-for-21 here. The justification is not regrowth — nothing regrew — but that the board never
listed them and would not have at any point in three months.

**Correction.** The first version of this section said 42.1 "regrew the defect within the hour"
and "added two client components." Wrong. It came from reading `git diff --name-only` — a list of
**changed** files — and inferring *added*. One `--diff-filter=A`, or the
`git rev-parse <base>:<file>` existence check I had already run against the other ten files in
this very task, would have caught it. The 42.1/42.2 session measured it and pushed back before it
reached a public PR body.

## Open, and deliberately not done here

1. **Cluster B (alerts 38/39/40) is a prediction, not a result.** Cutting the URL taint *should*
   cut them; only a CodeQL run on the branch can confirm it. Not recorded as fixed.
2. **~200 other interpolated `fetch()` URLs** across `app/` and `components/` (217 total, 14
   flagged) are unaudited against a contract `lib/api/request.ts` already states in its header.
   Own task — folding it in would have made this triage unreviewable.
3. **15 alerts await the owner's dismissal decision.** Comments drafted; none dismissed.
