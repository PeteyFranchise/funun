---
created: 2026-12-08T00:00:00-05:00
title: Sweep stale "no jsdom in this repo" comments to the precise, now-true statement
area: test-infrastructure
priority: low-cosmetic-but-recurring
status: ready-whenever-picked-up
depends_on:
  - 42.1-01 (jsdom 31 became loadable via lib/tailwind-guard/computed-style.ts, outside Jest)
files:
  - (75 files — see search command below; not enumerated individually here)
---

## What changed, and what did not

Before Phase 42.1, "this repo has no jsdom" was simply true: `jest.config.js` sets
`testEnvironment: 'node'`, and no version of jsdom could be loaded through Jest's CJS
loader at all. Wave 0 (42.1-01) changed that: jsdom 31 IS now installed and IS
loadable, but only through `scripts/verify-token-contract.ts`, a standalone Node
process — never through an ordinary Jest test file, because Jest's CJS loader still
cannot load it (`lib/tailwind-guard/computed-style.ts` fails to load under Jest with
"Must use import to load ES Module").

So the blanket claim "no jsdom in this repo" is now **imprecise, not false**: the
global Jest test environment is still the node one (no test renders a browser by
default), but a jsdom-backed computed-style check now exists and can be reached
through the harness module. The accurate sentence a sweep should leave behind, per
42.1-06's plan: *"no test here renders a browser by default, but one can, through the
harness module."*

## Why this is routed out rather than done inline

**Measured now** (42.1-06, re-run rather than trusting Wave 0's "roughly twenty"
estimate or this plan's own brief's cited "seventy-two" without re-checking): **75
tracked files** under `app/`, `components/`, `lib/`, `__tests__/` and `scripts/`
contain some phrasing of the absence claim. Exact command used (normalises whitespace
first, so a claim split across a comment line-wrap is still matched as one phrase):

```
node -e "
const { readFileSync, readdirSync, statSync } = require('fs');
const path = require('path');
const ROOT = process.cwd();
const SEARCH_ROOTS = ['app','components','lib','__tests__','scripts'];
const EXCLUDE = new Set(['node_modules','.next','.git']);
function walk(dir, out=[]) {
  let entries; try { entries = readdirSync(dir); } catch { return out; }
  for (const e of entries) {
    if (EXCLUDE.has(e) || e.startsWith('.')) continue;
    const full = path.join(dir, e);
    let st; try { st = statSync(full); } catch { continue; }
    if (st.isDirectory()) walk(full, out);
    else if (/\.(ts|tsx)\$/.test(e)) out.push(full);
  }
  return out;
}
const files = SEARCH_ROOTS.flatMap(r => walk(path.join(ROOT, r)));
const PATTERNS = [/no\s+jsdom/i, /jsdom\s+is\s+not\s+installed/i, /jsdom-less/i, /jsdom-free/i, /without\s+jsdom/i, /neither\s+jsdom/i, /jsdom\s+cannot/i, /cannot\s+render\s+a\s+browser/i, /has\s+no\s+jsdom/i];
let hits = [];
for (const f of files) {
  const normalised = readFileSync(f, 'utf8').replace(/\s+/g, ' ');
  if (PATTERNS.some(p => p.test(normalised))) hits.push(path.relative(ROOT, f));
}
console.log(hits.length);
"
```

**This count is NOT a clean target list.** A noteworthy fraction of the 75 hits are
files Phase 42.1 itself authored or touched, and their jsdom-related comments are
ALREADY accurate under the new split (e.g. `lib/tailwind-guard/d9-census.ts`'s "no
jsdom import, directly or transitively" is a true, current statement about that
specific module's own dependency graph — not a stale repo-wide claim).
**Distinguishing the ~15-20 already-accurate files from the genuinely stale majority
is exactly the per-file judgment call that makes this a real sweep, not a
find-and-replace** — and doing it inside the same wave that makes 42.1-06's one
visible compiled-CSS change would make that change unreviewable, which is a worse
outcome than leaving a stale comment a little longer.

**The one exception**: `components/catalogue/RoomComposer.tsx`'s header comment was
already being rewritten in 42.1-06 Task 1 for an unrelated reason (the 22px/18px label
finding), so that file's jsdom-related line, if any, was corrected in passing as part
of that same edit — not as a start on this sweep.

## What the sweep should do when picked up

1. Re-run the search above (counts drift; re-measure, don't trust this file's number).
2. For each hit, read the actual sentence in context and classify: genuinely stale
   (rewrite to the accurate sentence above) vs. already accurate (leave alone,
   optionally note why in a follow-up comment for the next reader).
3. Do this as its OWN commit/PR, isolated from any change that also touches compiled
   CSS or rendered colour, so the comment sweep's diff is reviewable on its own.
