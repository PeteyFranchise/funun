# 261222-rdg — audit:gate unblocked: the domutils chain removed, not deferred

**Date:** 2026-12-22, amended 2026-12-26
**Branch:** `deps/ci-unblock-261222`
**Base:** `origin/main` @ `1f3e4746`
**Commits:** `46130c0f` (overrides patch), `e14e971d` (the deferral work),
`3d9bf40b` (the first record), `550c2d1e` (the Resend 6 upgrade),
`d7cc531e` (the deferral retirement)
**Rulings:** `.planning/reviews/CODEX-PROMPT-261222-audit-gate-resend-chain.md`,
superseded by
`.planning/reviews/CODEX-PROMPT-261226-resend-upgrade-supersedes-deferral.md`
**Follow-up:** none — the 2027-01-19 todo was deleted, see Part 2

> **OUTCOME, read this first.** The two `domutils` deferrals described in Part 1
> below were built, verified, and then **deleted before merge** without ever
> suppressing anything on `main`. Dependabot PR #257 upgraded `resend` 4.8.0 ->
> 6.51.2, which removes the vulnerable dependency chain from the tree entirely.
> The advisory is **absent, not suppressed**. Part 1 is retained as the record of
> what was built and why; Part 2 records what replaced it. Nothing in Part 1
> describes the final state of the branch.

---

# Part 1 — 2026-12-22: the deferral (SUPERSEDED, never merged)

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


---

# Part 2 — 2026-12-26: the upgrade superseded the deferral

**Ruling:** `.planning/reviews/CODEX-PROMPT-261226-resend-upgrade-supersedes-deferral.md`
**Decision:** fold, do not sequence.

## What changed

Dependabot opened **PR #257** (`resend` 4.8.0 -> 6.51.2, *"Removes domutils. It's no
longer used after updating ancestor dependency resend"*) and **PR #256** (`es-toolkit`
-> 1.54.0). Both were folded into this branch rather than merged independently; the
owner handles closing them.

There is no reason to merge a real high-severity suppression when the upgrade that
removes the advisory is available, source-compatible and green. Merging the deferral
first would have created temporary security state on `main`, a second cleanup PR, and
a deliberately red guard collision (the old premise 4 pinned `resend@4.8.0` and failed
on any change), while buying no safety.

## The decisive fact, verified independently rather than taken from the brief

`resend@6.51.2` depends on only `postal-mime@2.7.6` and `standardwebhooks@1.1.1`, and
declares `@react-email/render` as an **optional peer**
(`peerDependenciesMeta: { "@react-email/render": { optional: true } }`) — declared but
never installed. So the whole chain the deferral was written about leaves the tree.

Proven against the regenerated lockfile and a clean `npm ci`, not inferred:

| Check | Result |
|---|---|
| lockfile entries matching `domutils`, `html-to-text`, `htmlparser2`, `dom-serializer`, `domhandler`, `@react-email` | **0** |
| the same six, on disk after `npm ci` | **all ABSENT** |
| `domutils` present in `npm audit --json` vulnerabilities | **false** |
| `es-toolkit` present in `npm audit --json` vulnerabilities | **false** |
| `npm audit` high / critical | **0 / 0** (32 moderate, 2 low — below the owner-approved threshold, unrelated, triage separately) |

Final versions: **resend 6.51.2 · es-toolkit 1.54.0 · fast-uri 3.1.9**.

One trap worth recording: immediately after `npm install`, `node_modules/@react-email/`
still existed as an **empty leftover scope directory**. The package was gone and the
lockfile had no entry, but a naive `[ -e node_modules/@react-email ]` check reads as
PRESENT. A clean `npm ci` is what settles it.

## Dependency decisions

- **`es-toolkit` override REMOVED.** `mermaid@11.17.2` depends on `es-toolkit@^1.45.1`,
  which permits 1.54.0 through normal resolution — verified against the registry, so
  the override was never load-bearing. Keeping it would have turned a temporary
  security floor into a permanent pin blocking future Dependabot lock-only bumps.
  `es-toolkit` is **not** a direct dependency; 1.54.0 is a lockfile result, reached
  with `npm update es-toolkit`. (Note: removing the override alone left it at 1.53.1 —
  `npm install` does not upgrade an already-satisfying lockfile entry.)
- **`fast-uri@3.1.9` override RETAINED.** The repository intentionally controls that one.
- Lockfile **regenerated through npm**, not hand-merged from the two PR diffs.

## What happened to the guard

**Refactored, not re-pointed:** `scripts/resend-reachability-guard.ts` ->
`scripts/email-provider-boundary-guard.ts`.

Four of its five premises lost their subject when the chain left the tree. Simply
updating `REVIEWED_RESEND_VERSION` to 6.51.2 would have preserved a control whose
central claim is obsolete — the exact failure class `label-integrity-funun` catalogues
and this repository has already shipped four times.

**Kept, because it was never about the advisory:** every production import of the
Resend SDK must live in `lib/email/index.ts`. That wrapper owns the
`public.email_suppressions` check, the not-configured no-op, array-recipient
filtering, `Idempotency-Key` forwarding and error normalisation. A `new Resend(...)`
added in a new route would silently mail an address that recorded a permanent bounce
or a spam complaint — a deliverability and consent harm, not a style preference. That
is worth one check, and this repo has had email fail silently in exactly that layer
before.

**Deleted outright:** the `@react-email` import prohibition (Resend 6 deliberately
supports React rendering through the optional peer, so prohibiting it is no longer
justifiable), the raw-HTML/no-`react` payload prohibition, the exact-version pin and
its lockfile reader, and every reference to `domutils`, deferrals and "five premises"
outside one HISTORY comment explaining why they were deleted rather than updated.

**Retained:** the wrapper-import check, its positive control (the wrapper must still
import the SDK — an absent import is a failure, not a pass), and the non-empty
search-space assertion.

**Moved out of `audit:gate`.** The audit gate is an advisory authority, not an
email-architecture authority; bolting the two together is how the guard's stated
purpose drifted from what it did the first time. Enforcement is now a repo-level Jest
assertion in `scripts/email-provider-boundary-guard.test.ts`, so it runs under
`npm test` and therefore in the required `validate` job. No new CI step — which also
means the Verification Gate drift guard stays accurate without editing `CLAUDE.md`.
A test asserts `audit-gate.ts` does not reference the guard, so it cannot be quietly
re-wired. npm script renamed `guard:resend` -> `guard:email-boundary`.

**Must-fail partner, run against the real tree:** a `import { Resend } from 'resend'`
probe under `lib/` moved the enumerated search space **1263 -> 1264** (proving the
probe was actually inspected, not merely absent from a stale list), named
`lib/__mutation_probe.ts:1`, and exited 1. Removed, clean again, working tree
verified.

## The deferral machinery, removed

`AUDIT_DEFERRALS` is now `[]` and `audit:gate` prints `clean -- no active deferrals`.
Removed: both entries, `DOMUTILS_DEFERRAL_REASON`, the seven-point renewal-condition
block, `.planning/todos/pending/2027-01-19-resend-6-upgrade.md`, and the tests
asserting the todo and guard cross-referenced each other in both directions.

One history line was added alongside the existing zod history, worded so it cannot be
misread as accepted risk:

> A proposed 2026-12-22 deferral for the two domutils advisories was superseded before
> merge by the Resend 6.51.2 upgrade, which removed the vulnerable dependency chain.
> No suppression was carried forward.

"Superseded before merge" is load-bearing: the deferral existed on this integration
branch but **never became accepted risk on `main`**. A test asserts that exact wording
and rejects "expired" / "renewed" phrasings, and another asserts no residue survives
(no GHSA ids, no `DOMUTILS_DEFERRAL_REASON`, no `RENEWAL CONDITIONS`, no `2027-01-19`,
and the todo file genuinely gone).

**All seven hardening items survive untouched** — strict calendar validation,
duplicate-id rejection, package/advisory matching, runtime validation of `reason` and
`approvedBy`, grouped output, and the opening comment — with their implementations
verified present in `scripts/audit-gate.ts`. They are general improvements,
independent of any deferral.

## Gate: baseline @ `3d9bf40b` -> final

| Step | Baseline | Final | Delta |
|---|---|---|---|
| `security:migrations:verify` | PASS | PASS | — |
| `verify:token-contract` | 96/96 | 96/96 | — |
| `typecheck:strict` | clean | clean | — |
| `lint` (`--max-warnings=0`) | clean | clean | — |
| `npm test -- --runInBand` | 771 suites / 10,158 tests | **771 / 10,146** | **-12 tests**, suites unchanged |
| `audit:gate` | clean, **2 active deferrals** | **clean, 0 deferrals** | the deferral is gone, not expired |
| `npm audit` high / critical | 0 / 0 | **0 / 0** | — |

Every delta named: the guard suite went **24 -> 13 tests** (-11; the `@react-email`,
raw-HTML, version-pin and premise-5 blocks were deleted with the premises they tested)
and `scripts/audit-gate.test.ts` went **52 -> 51** (-1; the six deferral/todo
cross-reference tests were replaced by five empty-list tests). -11 + -1 = -12. Suite
count is unchanged because the guard suite was renamed, not removed. No pre-existing
test changed behaviour. Jest wall time 339s — not a suspended-machine run.

The full gate was re-run after a clean `npm ci`, so it exercised the regenerated
lockfile rather than an incrementally-mutated `node_modules`.

## Two things recorded for the owner, not acted on

### 1. Node floor — a real missed precondition

`resend@6.51.2` declares `engines: { "node": ">=20" }`. **Resend 4 supported Node 18.**

- CI runs Node 22 (`.github/workflows/quality.yml:38`) — above the floor. Fine.
- Local runtime is Node 24. Fine.
- **This repository declares no root `engines.node` at all** (verified: `undefined`),
  so nothing in tracked configuration asserts the floor the SDK now requires.
- **The Vercel production runtime is not recorded in tracked configuration and could
  not be verified from here. OWNER CHECK: confirm Vercel production Node is >= 20
  before deploying.**

No `engines` field was added. That is a separate decision with its own blast radius
(it changes install behaviour for every contributor and every CI job), and it should
be made deliberately rather than smuggled into a CI-unblock change.

### 2. The owner declined a pre-merge delivery test

The owner decided to merge the Resend upgrade **without** a provider-backed delivery
smoke test, accepting it on the strength of the test suite. The 2026-12-26 ruling
accepted that decision and did not re-litigate it.

**What that leaves uncovered, stated plainly:** `lib/email/index.test.ts` **mocks the
Resend SDK**. Its passing proves Funūn constructs the expected arguments. It does not
execute Resend 6's serialisation or HTTP path, and it proves nothing about production
credentials, sender-domain configuration, provider acceptance, or inbox delivery. The
prior silent-invite incident was rooted in exactly that layer — configuration, not
code.

**Recommended promptly after deploy, not eventually:**

1. Trigger one ordinary transactional email to an owner-controlled inbox.
2. Confirm the app reports success.
3. Confirm Resend records the message accepted **and** delivered.
4. Confirm it actually arrives.
5. Inspect sender, reply-to, subject, HTML rendering and text alternative.
6. Watch Sentry and Resend failures through the first normal invitation/approval
   traffic.

A live webhook round-trip is not required for this SDK bump.

## `postal-mime`, the one new dependency

New to the tree and it parses MIME, so it was checked rather than waved through: the
SDK imports it eagerly, but parsing happens only in the **inbound** forwarding path
(`emails.receiving.forward(..., { passthrough: true })`). Funūn calls
`resend.emails.send`. It therefore does not parse Funūn's outbound HTML, does not
generate outbound text fallbacks, and does not reintroduce
`html-to-text`/`htmlparser2`/`domutils`. It becomes a trust boundary only if Funūn
adopts Resend inbound-email forwarding.

## Not done, deliberately

- **No push, no PR opened or closed.** PRs #256 and #257 are the owner's to close as
  incorporated/superseded.
- No root `engines.node` added (see above).
- The 32 moderate / 2 low advisories were left alone — below the owner-approved high
  threshold, unrelated to this change, and triaging them here would smuggle unrelated
  risk decisions into a CI unblock.
- The owner's four permanently-modified files and `.claude/launch.json.bak` were never
  staged, stashed, reset or restored. `.env.local` untouched.
