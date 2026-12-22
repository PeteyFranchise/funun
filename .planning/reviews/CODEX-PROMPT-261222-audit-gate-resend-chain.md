# Codex prompt — three high advisories blocking every PR; the resend chain looks unreachable

Date: 2026-12-22
Status: prompt archived at send time; response appended below when it arrives.

---

## Prompt (verbatim as sent)

````
# Funūn — audit:gate is red repo-wide. Upgrade, defer, or something else?

`npm run audit:gate` is failing, which blocks EVERY PR in the repository, not just the branch
I am on. It is unrelated to any work in flight: Phase 42.3 merged cleanly at `1f3e4746`, and
the same gate was green on that tree two days ago.

Answer in ONE fenced code block so I can copy it in one action.

## The gate, and the policy behind it

`audit:gate` runs `npm audit` with **no `--omit=dev`** at threshold **high**, plus dated
deferrals that expire on purpose. The owner deliberately set this on 2026-11-21, loosening
from "moderate or higher fails" to "high or higher fails with dated deferrals." The repo's own
doctrine, verbatim: *"A dated entry stops suppressing its advisory on its `expires` date and
the build goes red again — that is the mechanism working, not a bug. The correct response to a
lapsed entry is to re-evaluate the advisory, not to reflexively push the date further out."*
It is also the single audit authority: if the bar moves, the gate's threshold changes, never a
second `npm audit` step.

**The deferral list is currently EMPTY.** The last entry (zod, GHSA-MRHX-C7XC-M3W5) was removed
on 2026-11-28 when the real fix landed.

## What is failing — 11 FAIL lines across 3 advisories

```
FAIL: @react-email/render -- GHSA-42H4-GPJH-8XHF (high)
FAIL: @react-email/render -- GHSA-67QX-9G9R-35QR (high)
FAIL: domutils           -- GHSA-42H4-GPJH-8XHF (high)
FAIL: domutils           -- GHSA-67QX-9G9R-35QR (high)
FAIL: es-toolkit         -- GHSA-MC5P-3GJ7-H877 (high)
FAIL: html-to-text       -- GHSA-42H4-GPJH-8XHF (high)
FAIL: html-to-text       -- GHSA-67QX-9G9R-35QR (high)
FAIL: htmlparser2        -- GHSA-42H4-GPJH-8XHF (high)
FAIL: htmlparser2        -- GHSA-67QX-9G9R-35QR (high)
FAIL: resend             -- GHSA-42H4-GPJH-8XHF (high)
FAIL: resend             -- GHSA-67QX-9G9R-35QR (high)
```

Eleven lines, **two** root advisories plus one unrelated package. `fast-uri` also has four
moderate advisories; they sit below the threshold and do not block.

## Problem 1 — `es-toolkit`, and I think this one is trivial

- `es-toolkit@1.52.0`, **transitive via `mermaid@11.17.2`** only. `npm ls` confirms a single
  path: `funun@2.0.0 -> mermaid@11.17.2 -> es-toolkit@1.52.0`.
- **Nothing in the repository imports it.** `git grep "es-toolkit"` over tracked source
  excluding `package-lock.json` returns zero.
- GHSA-MC5P-3GJ7-H877 is injection in `compat.template` — three sites that compile
  attacker-controlled options into executable source. We never call it.
- Fixable with a plain `npm audit fix`, **no breaking change**.

## Problem 2 — the `resend` chain, and here is the finding that changes it

The chain: `resend` (DIRECT dependency, `"resend": "^4.0.0"`, installed `4.8.0`) →
`@react-email/render` → `html-to-text` → `htmlparser2` → `domutils <= 4.0.2`.

`npm audit` says: *"fix available via `npm audit fix --force`. Will install resend@6.51.0,
which is a breaking change."* That is **two major versions** on the live email path, and this
repository has had an email-delivery incident before (invites silently failing; root cause was
an API key pasted into `RESEND_FROM_EMAIL` in Vercel).

The underlying advisories are **denial of service, not RCE**:

- GHSA-42H4-GPJH-8XHF — `removeSubsets()` burns CPU on deeply nested or wide documents
- GHSA-67QX-9G9R-35QR — `getFeed()` multiplies media objects on nested feed items

### The reachability finding

I started to justify a deferral with "the templates are ours, so the input is not
attacker-controlled." **I checked, and that reasoning is weak — several emails DO interpolate
user content** (`app/api/tools/pitchplug/send/route.ts:63` passes `bodyToHtml(b.body)` where
the body is user- or AI-authored; split-sheet approval emails interpolate names and titles).

So I looked at whether the parser is reached at all, and I do not think it is:

- **Nothing in the repository imports `@react-email` at all.** Zero hits across tracked source.
- Every send passes a raw `html:` string. `lib/email/index.ts:136-137` forwards
  `html: args.html, text: args.text` and nothing else.
- In the installed SDK, `node_modules/resend/dist/index.js:188`, the render path is:

```js
for (const email of payload) {
  if (email.react) {
    if (!this.renderAsync) {
      try {
        const { renderAsync } = yield import("@react-email/render");
        this.renderAsync = renderAsync;
      } catch (error) { throw new Error("Failed to render React component. ..."); }
    }
    email.html = yield this.renderAsync(email.react);
    email.react = void 0;
```

The `@react-email/render` import is a **dynamic import guarded behind `email.react` being
truthy**. `@react-email/render`'s own `dependencies` are
`{"html-to-text": "^9.0.5", "prettier": "^3.5.3", "react-promise-suspense": "^0.3.4"}` — so
`html-to-text` → `htmlparser2` → `domutils` hangs entirely off that one guarded import.

- **No call site in Funūn passes `react:`.** `git grep "react:"` across `app` and `lib`
  filtered to the email paths returns zero.

**So the vulnerable code is not merely low-risk, it is never loaded.** It exists in the
lockfile; it is not reachable from any Funūn code path.

Two caveats I can see in my own reasoning, and I would rather you shot at them than that I
talked myself into them:

1. This is true of the implementation in `resend@4.8.0`. A patch bump could change the guard.
2. It is true **today**. The day someone writes `sendEmail({ react: <Invite/> })`, the chain
   becomes live and nothing currently notices.

## My proposal, so you can reject it

1. Fix `es-toolkit` now with a plain `npm audit fix` — non-breaking, transitive, never called.
2. Add a **dated deferral** for GHSA-42H4-GPJH-8XHF and GHSA-67QX-9G9R-35QR with the real
   reason recorded as unreachability, not as "low severity."
3. **Pair the deferral with a guard that makes its premise checkable**: a test asserting no
   call site passes a `react` prop to the email layer, so the deferral's own justification
   fails loudly the moment it stops being true. A deferral whose premise nothing checks is
   exactly the shape of the four structurally-green controls this repository has shipped.
4. Plan the `resend` 4 → 6 upgrade as its own piece of work with a real delivery test against
   the provider, not as a `--force` taken while CI is red.

## Questions

1. Is the unreachability analysis sound, or have I missed a path by which `html-to-text` is
   loaded — a `text` fallback generated from `html`, a batch/broadcast endpoint with different
   behaviour, an ESM build that imports eagerly, a bundler that pulls the dynamic import in
   anyway under Next's server build?
2. If it is sound: defer with a guard, or upgrade now regardless? Name the expiry date you
   would set and what should have to be true to let it lapse rather than be renewed.
3. Exact wording for the deferral's `reason` field. This repository has been bitten by reasons
   that assert more than they check.
4. Is `npm audit fix` for `es-toolkit` safe to take unilaterally while CI is red, or should
   both move together in one reviewed change?
5. `fast-uri`'s four moderate advisories sit below the threshold and do not block. Leave them,
   or is a moderate that is this numerous a signal the threshold is wrong?
6. Anything about the gate's own construction worth changing. It runs without `--omit=dev`, so
   a dev-only advisory in a diagramming library blocks production deploys — which is what
   `es-toolkit` via `mermaid` is today.
````

---

## Response — received 2026-12-22: patch, defer briefly with ENFORCED premises, then upgrade deliberately

```
# Decision: patch, defer briefly with enforced premises, then upgrade deliberately

**Recommendation:** Do not `--force` the Resend upgrade merely to clear CI.

Ship one reviewed CI-unblock change containing:

1. `es-toolkit` -> `1.53.1`.
2. `fast-uri` override -> `3.1.9`.
3. Dated deferrals for the two `domutils` advisories, expiring **2027-01-19**.
4. A CI guard enforcing the exact reachability assumptions.
5. A separately tracked Resend 4 -> 6 upgrade with a real provider delivery smoke test.

## 1. Reachability conclusion

The Resend-chain analysis is sound, with one wording correction: say the vulnerable parser paths are **not executed/reachable**, not categorically "never present in the bundle."

Verified on the current lockfile:

- Funun's only production import of `resend` is `lib/email/index.ts`.
- `sendEmail()` accepts `html` and optional `text`; it has no `react` field.
- The provider payload is reconstructed from an allowlist and forwards only `from`, `to`, `subject`, `html`, `text`, and optional `replyTo`.
- No production source imports `@react-email/*`.
- No production source calls `resend.emails`, `resend.batch`, or `resend.broadcasts` outside the wrapper.
- Resend 4.8.0's CJS and ESM builds handle single sends, batches, and broadcasts the same way: `@react-email/render` is dynamically imported only when `payload.react` is truthy.
- Raw `html` is passed through unchanged. Resend does not derive a text fallback from it.
- The ESM build does not import the renderer eagerly.
- Next may package a dynamically referenced dependency into an output chunk, but packaging is not execution; no Funun request data reaches the parser through the current wrapper.

There is additional defense-in-depth: Resend calls React Email's renderer without `plainText`, while `html-to-text` invokes its parser for plain-text conversion. Do not use that as the primary deferral premise - the wrapper boundary is simpler and stronger.

The two caveats are real and should be enforced:

- Any Resend version change must invalidate the version-specific analysis.
- Any new direct Resend/React Email import or forwarding of `react` must fail CI.

## 2. Defer or upgrade now?

**Defer with guards until 2027-01-19.**

A two-major-version upgrade on the live transactional-email path deserves an isolated compatibility review and provider-backed delivery test. The current DoS advisories are not reachable through Funun's enforced raw-HTML path, so taking `--force` during an unrelated CI incident creates more operational risk than it removes.

The deferral must not be renewed automatically. By the end of **2027-01-19**, all of the following should be true:

- Resend has been upgraded to a non-vulnerable version - currently npm recommends `6.51.0`.
- The vulnerable chain no longer appears in `npm audit`.
- Both deferrals have been removed.
- `npm run audit:gate` passes with no deferral for either advisory.
- Wrapper unit tests pass for HTML, optional text, `replyTo`, sender override, suppression behavior, and idempotency-key forwarding.
- A real Resend test-domain delivery succeeds and the delivered message's HTML/text/from/reply-to behavior is inspected.
- At least one webhook delivery or webhook regression test confirms the SDK upgrade did not disturb existing event handling.

If that work is incomplete at expiry, the gate should go red. Renewal should require a fresh reachability review and an explicit owner decision - not a date-only edit.

## 3. Exact deferral reason

Use the same reason for both advisories:

> Funun sends email only through `lib/email/index.ts`, which constructs a raw `html`/optional `text` Resend payload from an allowlist and never forwards `react`. Production source has no other Resend or `@react-email` import. In the locked `resend@4.8.0` CJS and ESM implementations, `@react-email/render` is dynamically imported only for a truthy `react` payload, so current Funun email requests do not execute the affected `domutils` parser paths. CI enforces the wrapper-only/no-React boundary and the reviewed Resend version. Temporary pending a provider-tested Resend 6 upgrade; do not renew without re-verifying those premises.

Use:

- `package: "domutils"`
- `expires: "2027-01-19"`
- one entry for `GHSA-42H4-GPJH-8XHF`
- one entry for `GHSA-67QX-9G9R-35QR`

The guard should enforce all of these:

1. `lib/email/index.ts` remains the only production import of `resend`.
2. Production source contains no `@react-email` imports.
3. The wrapper's provider payload contains no `react`.
4. The deferral-specific reviewed version remains exactly `resend@4.8.0`; changing it forces re-review.
5. The guard runs in the same required CI job as `audit:gate`.

A grep for call sites alone is insufficient because a future direct SDK import could bypass `sendEmail()`.

## 4. `es-toolkit`

The fix is low-risk:

- Installed: `1.52.0`
- Vulnerable range: `>=1.26.0 <1.53.1`
- Patched target: `1.53.1`
- Sole path: `mermaid@11.17.2 -> es-toolkit`
- Mermaid permits the update through `^1.45.1`.
- Funun does not call the affected `compat.template` functionality.

Do not take a blind `npm audit fix` and merge whatever it produces. Prefer a targeted lockfile update, inspect the diff, and verify that only expected packages moved.

Operationally, put the `es-toolkit` patch and Resend deferrals in the **same reviewed CI-unblock PR**. A standalone `es-toolkit` PR would remain red and could not merge under the current gate.

Also correct one premise: Mermaid is not dev-only in this repository. It is a production dependency and is dynamically imported by `components/playbook/PlaybookDiagram.tsx`. This particular failure is therefore not evidence that including dev dependencies is wrong.

## 5. `fast-uri`

Update it now from `3.1.8` to `3.1.9` in the same maintenance PR.

The current audit data contains **two moderate and two low advisories**, with the package's aggregate severity reported as moderate - not four underlying moderate advisories. All are fixed by `3.1.9`, and npm reports a fix as available.

Because `package.json` explicitly overrides `fast-uri` to `3.1.8`, a normal audit fix may not repair it automatically; update the override and regenerate the lockfile deliberately.

The number of advisories is not evidence that the threshold is wrong. Severity, reachability, fix availability, and operational cost matter more than count. Keep the high threshold, but take this easy patch rather than knowingly carrying fixed moderate findings.

## 6. Gate construction

Keep the single gate and keep auditing dev dependencies. Build/test dependencies execute in CI and can present supply-chain or developer-machine risk. If the owner changes the risk bar, change this gate's threshold rather than adding another audit authority.

Harden the deferral implementation:

- Reject duplicate advisory IDs.
- Require the deferral's `package` to match the advisory object's `dependency`; currently suppression is keyed only by GHSA and the `package` field is documentary.
- Validate `approvedOn` strictly and require `approvedOn <= expires`.
- Validate actual calendar dates, not only the `YYYY-MM-DD` shape; JavaScript can normalize impossible dates.
- Enforce non-empty `reason` and `approvedBy` inside the evaluator, not only through the committed-array Jest test.
- Optionally group output by root advisory so two root findings do not look like eleven independent vulnerabilities.
- Update the gate's opening comment: it still describes the old `braces` incident and says all flagged packages were dev-only, which is no longer the current situation.

Do not add `--omit=dev`.

## Verified scope

- Current branch: `phase-42.4-execution` at `14277c5c`
- Current and `origin/main` package-lock SHA-256 values are identical, confirming the dependency failure is repo-wide rather than branch-specific.
- `npm run audit:gate`: reproduced all 11 failure lines.
- Dependency graph: reproduced the single Mermaid path and Resend parser chain.
- Targeted tests: 2 suites passed, 36 tests passed.
- Existing user changes were preserved; no repository files were modified.
```

### Verification of the ruling's three corrections to me, run 2026-12-22

All three hold.

- **Mermaid is a PRODUCTION dependency**, `"mermaid": "^11.17.2"` under `dependencies`, dynamically
  imported at `components/playbook/PlaybookDiagram.tsx:28`. My prompt called this "a dev-only
  advisory in a diagramming library blocking production deploys" — wrong on both halves, and the
  correction removes my only argument for `--omit=dev`.
- **`fast-uri` is explicitly pinned** to `3.1.8` in `package.json`'s `overrides`, so a normal
  `npm audit fix` would not have repaired it.
- **`fast-uri` is two moderate and two low**, aggregate moderate — `npm audit --json` reports
  `severity: moderate` with `via` severities `moderate, low, moderate, low`. My prompt said
  "four moderate advisories."

