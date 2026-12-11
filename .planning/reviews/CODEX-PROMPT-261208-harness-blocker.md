# Codex prompt — the sentinel harness cannot run under Jest

**Sent 2026-12-08.** Wave 0 of Phase 42.1 hit an architectural blocker, reverted
cleanly, and the owner routed the choice to Codex. Archived per the standing rule.

---

## The prompt as sent

Phase 42.1's **wave 0** hit a blocker that invalidates its own premise. The executor
reverted everything and stopped rather than improvising. I need a ruling on the
mechanism.

**Answer in ONE fenced code block.**

### What wave 0 was supposed to do

Build the harness for D-9's sentinel proof — *"override a canonical variable with a
sentinel present in neither palette, render `bg-d9sf`, assert the computed
background IS the sentinel."* Everything downstream depends on it, which is why it
is wave 0.

**It got the red arm it needed**, verbatim, before anything was committed:

```
expect(received).toBe(expected) // Object.is equality
Expected: "rgb(1, 2, 3)"
Received: "rgb(26, 24, 21)"
```

Failed for the right reason — the literal `#1a1815` palette colour, not a compile
error or an empty document. The mechanism works; the problem is where it runs.

### The blocker

The plan's premise, taken from research: *"the working shape is `require('jsdom')`
directly inside an ordinary `testEnvironment: 'node'` test — no `jest.config.js`
change, no risk to the other 745 suites."*

**That premise is false against this toolchain.** Research verified
`require('jsdom')` works — **but tested it in plain Node, outside Jest's module
system.** Under Jest's CJS loader:

1. `require('jsdom')` fails immediately. `jsdom/lib/api.js` unconditionally requires
   `html-encoding-sniffer` → `@exodus/bytes/encoding-lite.js`, which is pure ESM.
2. **Global fix attempted.** `NODE_OPTIONS=--experimental-vm-modules` makes jsdom
   load **but breaks 6 suites / 37 tests** — `@react-pdf/renderer`'s `yoga-layout`
   wasm loader is then evaluated as native ESM instead of through its existing
   babel-jest CJS transform, throwing `ReferenceError: require is not defined`.
   Verified, then reverted.
3. **Per-file `jest.mock()` attempted.** Mocking `@exodus/bytes`'s four subpaths got
   past that layer and surfaced more pure-ESM transitive deps — `bcp-47`,
   `bcp-47-match` (both required unconditionally by jsdom's `:lang()`/`@scope`
   machinery, loaded eagerly on import), then `is-alphanumerical`. It hit a hard wall
   at **`parse5`**, jsdom's actual HTML parser, **which cannot be mocked away because
   it is the thing building the DOM.**
4. **`transformIgnorePatterns` extension attempted**, uncommitted and reverted. The
   idiomatic fix, matching an existing `esmPdfDeps` entry — but **the ESM set kept
   growing the deeper it went and never reached a stable closure**, and the plan
   forbids touching `jest.config.js` anyway.

**The revert is clean and verified:** `git diff` against the pre-session commit is
empty, jsdom is not installed and not in `devDependencies`, and **746/746 suites /
9,641 tests pass**. The owner's four private files were never staged.

### What I verified myself afterwards

**The blocker is Jest's module loader, not jsdom.** In a throwaway directory outside
the repo, plain Node CJS:

```js
const { JSDOM } = require('jsdom')          // jsdom@31
const dom = new JSDOM(`<style>:root{--sentinel:1 2 3}
  .t{background:rgb(var(--sentinel)/1)}</style><div class="t" id="t"></div>`)
getComputedStyle(el).backgroundColor        // → "rgb(1, 2, 3)"
```

**`var()` substituted exactly.** The sentinel came back verbatim.

### The option the executor did not list

**Run the proof as a standalone Node script, not a Jest test.** This repository
already does exactly that for its most important checks:

| npm script | implementation | in CI's validate job |
|---|---|---|
| `security:migrations:verify` | `node scripts/verify-beta-security-migrations.mjs` | **yes, runs FIRST** |
| `audit:gate` | `tsx scripts/audit-gate.ts` | yes |

So a standalone proof script is the **house convention**, not a workaround. It
sidesteps the loader entirely, touches no Jest config, risks none of the 746 suites,
and satisfies your *"CI must execute the real guard"* requirement directly. The cost:
it is not counted in the Jest suite total and needs its own workflow step.

### The four options

| | |
|---|---|
| **A. Standalone Node script** | verified working; house convention; no Jest risk; outside the suite count |
| **B. Extend `transformIgnorePatterns`** | idiomatic Jest, but the ESM closure is unbounded so far, and reverses a plan constraint |
| **C. happy-dom** | legitimacy-cleared as the fallback; research found it resolves `var()` and the ancestor sentinel, but flagged **unverified output quirks** (empty-string reads for some custom properties) needing defensive handling |
| **D. Playwright** | real browser, most robust, would also cover wave 3's five route-policy isolation checks; heaviest — new CI step, browser download, a second runner in a repo with none |

### The questions

1. **Which mechanism?** My read is **A**, because the blocker is specifically Jest's
   loader and the repo already runs its most load-bearing checks this way. Tell me if
   that is wrong.
2. **Does a proof outside the Jest suite weaken it?** Your inventory ruling said *"a
   test that only inspects the script's source or checks that a package script name
   exists is another text lock."* A standalone script invoked by CI executes the real
   guard — but it is not in the 746. Does that matter, and if so what compensates?
3. **Does this change wave 3?** It needs five route-policy isolation checks in the
   same mechanism. If **D**, those come nearly free. If **A**, they are five more
   standalone assertions. Does that shift your answer?
4. **Is there a general rule here?** Research verified a mechanism in plain Node and
   the plan inherited "it works" without noting the runtime differed from where it
   would run. What should research have been required to state?

I will do the implementation work. I need the mechanism.
