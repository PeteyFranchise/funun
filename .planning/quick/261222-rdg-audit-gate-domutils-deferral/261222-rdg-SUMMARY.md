# 261222-rdg — audit:gate unblocked: domutils deferred, premises enforced

**Date:** 2026-12-22
**Branch:** `deps/ci-unblock-261222`
**Base:** `origin/main` @ `1f3e4746`
**Commits:** `46130c0f` (pre-existing, the overrides patch), `e14e971d` (this work)
**Ruling:** `.planning/reviews/CODEX-PROMPT-261222-audit-gate-resend-chain.md`
**Follow-up:** `.planning/todos/pending/2027-01-19-resend-6-upgrade.md`

## What was wrong

`npm run audit:gate` was failing with 11 FAIL lines across three advisory groups,
blocking every PR in the repository rather than just the branch in flight. Commit
`46130c0f` had already cleared two groups through `overrides` (`es-toolkit`
1.52.0 -> 1.53.1, `fast-uri` 3.1.8 -> 3.1.9), leaving **10 lines, all the
`domutils` chain under `resend`**:

```
resend@4.8.0 -> @react-email/render -> html-to-text -> htmlparser2 -> domutils <= 4.0.2
```

npm's only offered fix is `resend@6.51.0` — two majors on the live transactional
email path, in a repo that has had an email-delivery incident before.

## What was done

Deferred the two advisories to 2027-01-19 on an **unreachability** premise, and —
the actual point of the exercise — made that premise falsifiable in CI.

### 1. Two dated deferrals

`AUDIT_DEFERRALS` in `scripts/audit-gate.ts`, both `package: "domutils"`, both
`expires: "2027-01-19"`, `approvedOn: "2026-12-22"`, `approvedBy: "Pete Zora (repo
owner)"` (the format the removed zod entry used), sharing one verbatim reason that
asserts only what is checked. The previously-empty list's history — the zod entry
removed on 2026-11-28 when the real fix landed, and why emptiness was the mechanism
working — is preserved in the comment above them, alongside the seven renewal
conditions and the pointer to the tracked follow-up.

### 2. The reachability guard

`scripts/resend-reachability-guard.ts`, invoked from `audit-gate.ts`'s `main()` so
it runs in the same npm script and therefore the same required CI job
(`quality.yml`'s `validate`). Deliberately **unconditional** — gating it on an
active deferral would delete the check at the moment the premise stopped being
enforced. Five premises:

| # | Premise | Enforced by |
|---|---------|-------------|
| 1 | `lib/email/index.ts` is the only production import of `resend` | import-boundary scan (static, dynamic, `require`) over 1263 enumerated production files |
| 2 | no `@react-email` imports in production source | same scan |
| 3 | no `react` field in the wrapper's provider payload | wrapper inspection + positive control on `html: args.html` |
| 4 | locked version is exactly `resend@4.8.0` | read from `package-lock.json`, not `package.json`'s `^4.0.0` range |
| 5 | runs in the same required CI job as `audit:gate` | called from the gate; asserted by a drift test |

The import boundary is enforced rather than call shapes, per the ruling: a future
direct SDK import could bypass `sendEmail()` entirely.

Each premise carries a **positive control** so deleting the thing it reads fails
instead of passing vacuously — the defect in the four structurally-green controls
this repo has already shipped. The guard also fails if it enumerates zero files.

### 3. Seven hardening items

Duplicate advisory ids rejected; `package` required to match the advisory's
`dependency` (it was documentary — a label nothing checked, suppression keyed on
the GHSA alone); `approvedOn` validated and required to precede `expires`; real
calendar dates (`2027-02-31` neither throws nor returns NaN, it normalises to
2027-03-03 and bought two extra days); non-empty `reason`/`approvedBy` enforced in
the evaluator rather than only in a Jest test over the committed array; output
grouped by root advisory; opening comment rewritten.

`--omit=dev` was **not** added. One audit authority; dev dependencies execute in CI.

## Premises verified against the live tree, not taken from the brief

- `resend@4.8.0` locked (`package-lock.json`), and the dynamic-import guard confirmed
  by hand at all **six** call sites — `dist/index.js:191,224,474` and
  `dist/index.mjs:158,191,441`, covering batch send, `broadcasts.create` and
  `emails.create`. Every one is `import("@react-email/render")` nested inside
  `if (payload.react)` / `if (email.react)`; neither build imports the renderer
  eagerly. The ESM build was checked, not assumed.
- Exactly one production import of `resend`: `lib/email/index.ts:2`.
- Zero `@react-email` references in source (only in the review doc).
- `mermaid` is in `dependencies`, dynamically imported at
  `components/playbook/PlaybookDiagram.tsx:28` — the ruling's correction holds, and
  it removes the only argument for `--omit=dev`.
- JS date normalisation confirmed empirically before coding to it.

## Must-fail partners, all run and restored

| Mutation | Result |
|---|---|
| second `resend` import in `app/` | FAIL premise 1, naming `app/api/_mutation_probe/route.ts:1`; file count 1263 -> 1264 proving it was scanned |
| same mutation through `npm run audit:gate` | gate exit 1 — proves premise 5 |
| `@react-email/render` import in `components/` | FAIL premise 2, naming the file:line |
| `react: undefined` in the wrapper payload | FAIL premise 3, naming `lib/email/index.ts:137` |
| locked version -> `6.51.0` | FAIL premise 4, naming both versions |
| deferral `package` -> `lodash` | gate exit 1, suppression **withheld**, the other advisory still correctly suppressed |

All edits were committed (`e14e971d`) **before** any mutation. Restores were done by
copy from a scratchpad backup, never `git checkout --` on a file with uncommitted
work (the 42.3-04b failure), and each was asserted positively: sha256 match,
`git diff --quiet`, and a clean guard run.

## Gate: baseline @ `46130c0f` -> post-change

| Step | Baseline | After | Delta |
|---|---|---|---|
| `security:migrations:verify` | PASS | PASS | — |
| `verify:token-contract` | 96/96 | 96/96 | — |
| `typecheck:strict` | clean | clean | — |
| `lint` (`--max-warnings=0`) | clean | clean | — |
| `npm test -- --runInBand` | 770 suites / 10,103 tests | **771 / 10,158** | +1 suite, +55 tests |
| `audit:gate` | **FAIL, 10 lines** | **clean, 2 active deferrals** | the fix |

Every delta accounted for by name: the new suite is
`scripts/resend-reachability-guard.test.ts` (24 tests); `scripts/audit-gate.test.ts`
went 21 -> 52 (+31). 24 + 31 = 55. No pre-existing test changed behaviour. Jest wall
time 313s — not a suspended-machine run.

`audit:gate` names both suspensions on every clean run rather than counting them, so
a deferral cannot go quiet and then permanent.

## Not done, deliberately

- No push, no PR.
- The Resend 4 -> 6 upgrade itself — tracked separately, and gated on a real
  test-domain delivery rather than an API 200.
- The owner's four permanently-modified files and `.claude/launch.json.bak` were
  never staged, stashed, reset or restored.
