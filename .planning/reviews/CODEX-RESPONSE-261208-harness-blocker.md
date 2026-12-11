# Codex response — standalone Node verification, required by CI

**Received 2026-12-08.** Pair to `CODEX-PROMPT-261208-harness-blocker.md`.

**Ruling: option A.** A standalone Node verification **program**, executed directly
by CI. Not a script — *"prefer Node's built-in test runner or `node:assert/strict`
so it remains a real executable test with named assertions and nonzero failure
status, not an informational script."*

**Explicitly forbidden:** modifying Jest's ESM transforms · enabling
`--experimental-vm-modules` globally · **replacing the proven engine with happy-dom
merely to remain inside Jest.**

---

## Why A

The capability works. The failed integration is specifically
`jsdom 31 → Jest 30's CJS/transformation boundary → jsdom's ESM dependency graph` —
**a boundary unrelated to D-9's actual claim.** A standalone Node process performs
the proof directly, and *"the repository already treats directly executed
verification programs as first-class CI gates."*

**B is rejected on the executor's own evidence:** the Jest config *"is already
carrying a carefully bounded exception for the React PDF dependency tree. Adding a
second, expanding ESM closure would couple unrelated verification systems."*

**C is a fallback, not a preference**, and the reason is sharp: happy-dom's quirk is
empty-string reads for some custom properties, and *"the phase exists because
missing or empty values have repeatedly been mistaken for success. Any normalizer
that turns an engine quirk into an acceptable value risks creating the next
structurally-green control."*

**D stays an escalation path.** Not justified merely because five more assertions
use the same mechanism.

## Shape

`scripts/verify-token-contract.mjs` or a `node --test` file. Properties that matter:
fresh Node process · jsdom through Node's normal loader · compiles the **real**
Tailwind config and **real** global stylesheet · `node:assert/strict` or
`node:test` · **every failed assertion exits nonzero** · every capability
prerequisite **fails closed** · **named** assertion results, not one generic
"verification failed" · CI invokes it directly.

Script: **`verify:token-contract`**. CI step placed **before the main Jest run,
after dependency installation and the first security verification step.**

**Report the counts SEPARATELY** — Jest's 746/9,641 and the verifier's N named
checks, both required. *"Do not inflate the Jest total by pretending the standalone
checks are Jest tests."*

## Does being outside Jest weaken it? No.

> *"The runner does not determine evidentiary strength. The executed assertion and
> its enforcement path do."*

A direct CI gate is **stronger** than a Jest test if it exercises the correct
loader, uses the real compiled artifact, has positive and negative controls, exits
nonzero, **cannot be skipped by a passing Jest result**, and is required by branch
CI.

**Compensation for being outside `npm test`:** a required package script · a
required direct CI step · a documented local full-gate command · named output and
counts · fail-closed startup checks · **mutation or negative-control evidence
proving the verifier can fail.**

**And explicitly:** *"Do not add a test that merely reads `package.json` and
confirms that the script name exists."* A Jest test spawning the verifier would
execute the real guard but is unnecessary duplication — **direct invocation stays
authoritative.**

## Non-vacuity controls the verifier must carry

capability (a minimal `rgb(var(--sentinel) / 1)` fixture computes to the sentinel) ·
**current red arm** (against the pre-reconciliation stylesheet the d9 probe computes
`rgb(26, 24, 21)`, and that observed failure is preserved as evidence) · future
green arm · **old-value exclusion** · **bad-name control** (overriding an undeclared
plausible name does not move the probe) · **bad-format control** (a hex where a
triplet is required does not satisfy the positive assertion) · slash-opacity ·
artifact controls (empty CSS, failed compile, missing selectors, zero probes,
unreadable stylesheet **all fail the process**) · engine control.

**The engine control is the subtle one:** *"The verifier confirms the installed
jsdom CAPABILITY, not merely its version number… A future version could satisfy the
version comparison while changing computed-style behavior."* If jsdom fails to load,
**the verifier fails — it must not downgrade to source inspection.**

## Wave 3 stays on the same mechanism

Five named Node assertions, **one fresh document per policy to prevent variable
leakage between arms.** Retain the ten cross-policy inequality comparisons, the root
sentinel moving only the artist probe, theme strings **imported from production
authorities rather than retyped**, empty or unresolved computed values failing, and
the nested-buyer-wrapper defect **labelled a defect, not frozen as correct policy**.

**Playwright escalation triggers**, per-arm not wholesale: jsdom returns an
unresolved CSS expression for a production construct · jsdom and a supported browser
disagree materially · the assertion depends on layout, paint, focus, native
controls, media queries or persistence · `color-mix()` cannot resolve reliably
without substituting hand-calculated values · isolation needs real Next.js document
boundaries.

> *"Do not add 'defensive' parsing that converts unresolved jsdom output into a
> passing value. Unsupported output is either a hard failure or a reason to escalate
> that arm."*

## Keep DOM proof and pure calculation separate

**jsdom proves:** the stylesheet compiled · selectors exist · the cascade applied ·
variables inherited or stayed isolated · computed colours reached expected values.

**Pure Node functions prove:** alpha compositing · sRGB linearisation · relative
luminance · contrast ratios · threshold comparisons.

> *"Do not ask jsdom to establish mathematical correctness, and do not ask
> hand-typed mathematics to substitute for cascade evidence."*

## The plan correction, verbatim

**Incorrect:** *"jsdom 31 works, therefore it can be imported in an ordinary Jest
node-environment test."*

**Correct:** *"jsdom 31 provides the required capability in a plain Node process.
Jest 30's module loader cannot load its required ESM graph without destabilizing
unrelated suites. The D-9 proof therefore runs as a standalone required Node
verification program."*

---

## THE GENERAL RESEARCH RULE — the durable part

> *"Research must report an EXECUTION ENVELOPE, not merely 'works.'"*

Every mechanism finding must state: exact command · host runtime and version · test
runner if any · module mode (CJS or ESM) · loader/transformation config · relevant
environment flags · dependency **and transitive-dependency** versions · repository
config involved · **whether the real artifact or a handwritten fixture was used** ·
positive control · negative control · **whether it ran in the same process shape CI
will use** · whether the rest of the suite was run under the changed configuration.

**Three separate verdicts, never collapsed into one:**

1. **library capability** verified
2. **harness integration** verified
3. **repository coexistence** verified

> *"Plain Node established only verdict 1 for jsdom. Wave 0 attempted verdicts 2 and
> 3 under Jest and correctly found them false."*

**A plan may inherit "verified" only when the research command matches the planned
execution envelope.** If the runner, loader, flags or module mode differ, the
integration is **UNVERIFIED** and must be settled in Wave 0 before downstream plans
depend on it.
