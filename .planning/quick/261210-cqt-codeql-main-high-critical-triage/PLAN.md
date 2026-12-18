---
slug: 261210-cqt-codeql-main-high-critical-triage
date: 2026-12-10
status: in-progress
---

# Triage the 33 open high/critical CodeQL alerts on `refs/heads/main`

Found 2026-12-10 while verifying PR #251 introduced no new alerts. All 33 are on
`refs/heads/main`, zero on `phase-42-execution` — pre-existing, correctly out of scope
for that PR, and untracked by anything until now.

CodeQL here is **default setup** (`analysis_key: dynamic/github-code-scanning/codeql:analyze`),
so there is no workflow file to edit and a committed config YAML does not activate without the
`github-codeql-config-file` repository property. That was already established in
`.planning/reviews/CODEX-RESPONSE-261128-50.5B-codeql-scratch-harness.md`.

## Classification (all 33, by root cause not by rule)

| # | Alerts | Root cause | Class |
|---|---|---|---|
| A | 14 `js/request-forgery` | Un-encoded dynamic path segment interpolated into a `fetch()` route literal in a shipped client component | **REAL — fix** |
| B | 3 `js/xss` (MetadataStudio 614/618/623) | `<a href={delivery.*}>`, tainted only because cluster A's `fetch` URL was tainted and CodeQL carries taint from a tainted request into its response | **REAL, downstream of A — expected to clear with A** |
| C | 1 `js/xss` (CoverArtUpload 77) | `<img src={coverUrl}>` where `coverUrl` is a server-generated Supabase `getPublicUrl` | **False positive** |
| D | 1 `js/xss` (app/join 158) | `<a href>` built from `process.env.NEXT_PUBLIC_APP_URL` | **False positive** |
| E | 2 `js/xss-through-dom` | `URL.createObjectURL(file)` assigned to `.src` | **False positive** |
| F | 7 `js/request-forgery` (scripts/) | Operator-run verification/provisioning scripts; URL from `process.env` | **False positive / used-in-tests** |
| G | 3 `js/regex-injection` (migration-198) | `new RegExp` built from a value captured by `([a-z0-9_]+)` | **False positive, provable** |
| H | 1 `js/regex-injection` (migration-134) | `new RegExp(sqlPatternMatch[1])` — compiling the migration's own pattern IS the assertion | **False positive, unfixable without destroying intent** |
| I | 1 `js/redos` | Ambiguous alternation in the test-only PDF text extractor | **REAL regex defect, non-security reachability — fix anyway** |

## Scope of this task

Fix A (14) and I (1). B (3) should fall out of A; that is a prediction to be
*verified by a CodeQL run*, not asserted. Write C/D/E/F/G/H up with evidence for the
owner's security-review decision. **Dismiss nothing** — dismissal is the owner's call and
is the failure mode this repo guards against.

## Constraints

- No ruleset weakening, no query suppression, no `paths-ignore`, no dismissal.
- Every fix must show the vulnerable input failing before and passing after. A control that
  prints green without exercising what it claims is worse than none — this repo has shipped
  four of those.
- `encodeURIComponent` on a path segment is the one barrier `js/request-forgery` recognises;
  established by execution in `.planning/reviews/CODEX-RESPONSE-261129-request-forgery-helper.md`
  (`startsWith('/')`, origin equality and `new URL(input, CONSTANT)` are all NOT barriers).
