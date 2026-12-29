# Codex prompt — the V2 census landed, and it found two defects in V1's own instruments

Date: 2026-12-28
Status: prompt archived at send time; response appended below when it arrives.

---

## Prompt (verbatim as sent)

````
# Funūn — the V2 census you ordered is built. Three decisions, one of them yours by design.

You ruled on 2026-12-21 that Phase 42.4 converts nothing and instead installs a classification,
a predicate split and a real census, and you deliberately left one thing open: whether 42.2's
and 42.3's V2 backfill is its own phase or folds into later batches, *"until the real V2 census
shows their size and coupling."*

The census now exists. It also turned up two defects in V1's own instruments that nobody was
looking for. Answer in ONE fenced code block so I can copy it in one action.

## What was built, and its state

Branch `phase-42.4-execution`, HEAD `c6a25e86`, merged with `main` `64750c08`. Six commits.
Full gate green on my own run: verifier 96/96, Jest **774 suites / 10,260 tests**,
typecheck and lint clean, `audit-gate: clean -- no active deferrals`, exit 0.

**V2's shape, as you specified it.** Conjunct 0 refuses first — empty population, a `.tsx`
module with an empty literal corpus, or an exception register with no rows all REFUSE rather
than pass. Conjunct 1: V1 intersection empty. Conjunct 2: every other paint consumer is
canonical semantic paint, a named reasoned exception, or a violation, and violations are zero.
**Zero unclassified paint, not zero literal colour** — asserted, not described: a fixture
carrying `text-white` passes when that site is declared, and the real print island passes today
under its declared palette.

Exceptions match per **(file, token, occurrence)**, which makes a blanket `text-white`
allowlist inexpressible — proved by an arm where occurrence 1 is excepted and occurrence 2 of
the same token in the same file still blocks closure. **One live exception**: the fixed-light
print island, module-scoped to the twelve utilities its declared palette enumerates.

**The census.** White 2,285 → **2,282** across 162 files; raw indigo-family 70 → **72**. The
survey reproduced exactly under its own method — it was right about what it measured and simply
not checkable about what it covered. Artist union: 402 modules, **3,366 unclassified paint
findings across 186 files**, against V1's 1,192 across 103. **V1 re-verified: all thirteen
figures hold.**

Per-batch V2 populations, Topbar fenced to 42.11:

| batch | V1 legacy | UNCLASSIFIED | files |
|---|---|---|---|
| 42.5 | 203 | **1,036** | 39 |
| 42.6 | 240 | **295** | 18 |
| 42.7 | 252 | **149** | 12 |
| 42.8 | 167 | **593** | 32 |
| 42.9 | 153 | **212** | 16 |
| 42.10 | 94 | **240** | 16 |
| 42.11 | 108 | **89** | 11 |

42.5's V1 ceiling of 196 sits under a V2 population **5.3× larger**.

## Decision 1 — V1's matcher has a prefix blind spot, and no gate has ever seen it

`findLegacyUsages` in `lib/tailwind-guard/surface-closure.ts` is the predicate **every** V1
gate, census and closure claim in 42.1 through 42.3 rests on. I ran it myself:

```
"bg-lav"                           -> lav
"from-brandindigo to-brandfuchsia" -> NOT SEEN
"placeholder-lavdim"               -> NOT SEEN
"stroke-lav"                       -> NOT SEEN
"divide-hair"                      -> NOT SEEN
```

**26 legacy-key usages in the artist union sit in prefixes V1's regex does not cover**:
`from-brandindigo` ×10, `to-brandfuchsia` ×10, `placeholder-lavdim` ×3, `stroke-lav`,
`stroke-lavdim`, `divide-hair`. Twelve are the legacy brand gradient written as gradient stops,
in `WorkCard`, four `messages/` components, `MessagesIcon`, `NotificationPanel`, `PlaybackView`
×2 and `VaultProjectCard`.

**They do not undermine 42.2 or 42.3**: both report `legacy 0` under V2's wider prefix set as
well as under V1's, checked rather than assumed. The 26 are distributed across 42.5–42.11 and
are now inventoried with coordinates.

My reading is that widening the **prefix** coverage is categorically different from the
vocabulary expansion you forbade: `LEGACY_VOCABULARY` keeps its eleven keys and its historical
meaning, and this only repairs a matcher that was always supposed to catch those keys in any
utility position. But it **will move V1 numbers** — the union goes 1,192 → 1,217 including the
declaration layer — and 42.2's and 42.3's committed closure claims were computed with the
narrow matcher.

- Widen it now, and restate the affected figures with the delta named?
- Widen it inside 42.5, so the repair lands with the first batch that must satisfy it?
- Or is "V1 means what the narrow matcher measured" the honest position, with the 26 handled
  entirely under V2?

## Decision 2 — the one shared helper is regex-literal-blind

`blankCommentsPreservingPositions` blanks from `//` to end of line. Inside a regex literal that
is not a comment. Demonstrated:

```
in : const re = /^https?:\/\//i; const c = "border-white/15"
out: const re = /^https?:\/\
-> paint survives? NO - LOST
```

Real site: `components/ideas/IdeasInbox.tsx:207`, where it costs a genuine `border-white/15`.
Three lines in the union are affected.

**V1 is unmoved — 1,192 under both methods, zero files differing** — because the destroyed text
happened to carry no V1 vocabulary on those three lines. So this is a latent hazard, not a past
error. But it is in the one helper this programme has been careful never to duplicate, used by
every census, and the next scan that lands on a different line loses paint silently.

Fix it to skip regex literals and strings? Replace the regex approach with the AST literal
corpus the V2 scanner already uses for TS/TSX, keeping the regex path only for CSS? Or record
it as a known limit with the three affected lines named? I am wary of a "fix" to a
position-preserving function, because the position preservation is the whole contract and a
subtle break there silently shifts every coordinate downstream.

## Decision 3 — the one you left open: the 42.2/42.3 V2 backfill

Presented without a recommendation, as you required.

| surface | modules | V1 legacy | UNCLASSIFIED | files |
|---|---|---|---|---|
| 42.2 Writer's Room | 100 | **0** | **213** | 30 |
| 42.3 rights/identity | 52 | **0** | **589** | 16 |
| union (11 shared modules) | 141 | **0** | **752** | — |
| …in NO 42.5–42.11 batch | 101 | — | **751** | — |

Both remain **true as V1 claims**. The two surfaces are opposite shapes: 42.2 is substantially
ported already (1,359 `d9*` + 57 `theme-*` against 213 unclassified), while 42.3 is not — and
**278 of 42.3's 589 are in `components/vault/MetadataStudio.tsx` alone, 47% of the gap in one
module**, more unclassified paint than five of the seven batches carry in total.

The coupling you asked about: **101 of 141 modules sit in no later batch**, and the two surfaces
share 11 modules, so they cannot be dispositioned independently of each other.

Its own backfill phase before shell closure, or assigned to later domain batches by domain? And
does `MetadataStudio.tsx` want handling as its own unit regardless of which you choose — it is
also the file a separate session once held for CodeQL XSS remediation, and 42.2 was explicitly
scoped to avoid editing it.

## Questions

1. Decision 1 — widen V1's prefix coverage now, at 42.5, or not at all? If widened, what
   happens to 42.2's and 42.3's committed figures?
2. Decision 2 — fix the comment handler, swap it for the AST corpus, or record the limit? Weigh
   the risk of touching a position-preserving contract.
3. Decision 3 — backfill phase or domain assignment, and `MetadataStudio.tsx`'s treatment.
4. Is 42.4 now complete enough to close, or does anything above belong inside it before it ends?
5. Anything in the census you would re-measure before 42.5 planning rests on it. The scanner's
   stated limits are: zero `dynamic-paint-fragment` sites (nothing assembles a paint token from
   a variable), **162** `opaque-classname-binding` sites with coordinates, and class names
   written as prose in string literals — found, not hypothesised, at
   `components/artist/artist-theme.ts:145,148` inside a provenance table.
````

---

## Response — received 2026-12-28: fix both instruments inside 42.4, then a dedicated backfill phase

```
1. Widen the V1 prefix matcher now, before 42.5.

This is a predicate bug, not a vocabulary expansion. LEGACY_VOCABULARY should remain unchanged;
the matcher should recognize those keys in all valid Tailwind utility prefixes.

Do it as a small 42.4 corrective change before closing the phase. Do not silently rewrite
history:

- Label the old figures as "measured with the narrow matcher."
- Re-run the affected census with the corrected matcher.
- Record the delta explicitly.
- Re-run 42.2 and 42.3. Their legacy count remains zero under the wider matcher, so their
  substantive closure result remains valid.
- Reconcile the stated "26 usages" with the reported 1,192 -> 1,217 increase before publishing
  the corrected number. That arithmetic discrepancy must not be carried forward.

From this point onward, there should be one canonical V1 predicate. Do not preserve two
competing meanings of "legacy."

2. Fix the comment handler; do not record this as a known limitation.

The current helper can destroy real source text and therefore silently change the census. That
is a correctness defect even though the current V1 totals happen not to change.

Do not patch the regex heuristically. Keep the position-preserving API, but replace its
implementation with token-aware comment ranges:

- Use the TypeScript scanner/parser for TS/TSX.
- Use a small CSS-aware scanner for CSS.
- Blank only actual comment ranges.
- Preserve exact string length and every original character offset outside comments.

Add regression fixtures for: // inside regex literals; // inside quoted strings; escaped
quotes; template literals; JSX attributes; block comments; URLs such as https://; the real
IdeasInbox.tsx:207 case.

Assert that output length and all coordinate offsets remain unchanged. Re-run the full census
after the fix; do not assume only the three known lines will change.

3. Give the 42.2/42.3 V2 work its own backfill phase.

Do not fold it into later domain batches. The evidence is decisive:

- 101 of 141 modules are in no later batch.
- The two surfaces share 11 modules.
- 42.3 has 589 findings, including 278 in MetadataStudio.tsx.
- Assigning by later domain would strand modules and create duplicated ownership around shared
  files.

Create a dedicated V2-backfill phase before shell closure, with two waves:

1. Shared 11 modules, handled once under explicit ownership.
2. Writer's Room and rights/identity modules in separate domain slices.

Treat MetadataStudio.tsx as its own work unit regardless of the phase numbering. It is 47% of
the 42.3 gap and has prior CodeQL/XSS history. Give it a named security/ownership boundary and
do not quietly fold it into the 42.2 work that explicitly avoided editing it.

4. 42.4 is not ready to close yet.

The census implementation itself is complete, and the 752-item backfill should not be pulled
into 42.4. However, the two instrument defects belong in 42.4's closure work because they
affect the reliability of the gates and census that 42.4 installed:

- widen the V1 matcher
- repair the position-preserving comment handler
- re-run the census
- update the summary with corrected figures and the historical-number delta

Then close 42.4. Do not close it while knowingly leaving a blind spot in the predicate used by
every prior V1 claim.

5. Re-measure these items before 42.5 planning rests on the numbers.

Required re-measurements:

- Corrected V1 census using the widened prefix matcher.
- Full V2 census after the comment-handler repair.
- Reconciliation of the 26-prefix-hit count versus the reported 1,192 -> 1,217 total.
- Deterministic repeat run proving identical results.
- Batch disjointness and shared-module accounting, especially the 11 shared modules and the 101
  modules outside 42.5-42.11.
- All 162 opaque-classname-binding sites, ensuring they are explicitly classified and not
  silently treated as clear.
- The two prose class-name sites in components/artist/artist-theme.ts; confirm whether they are
  data-only provenance text or actual rendering inputs, and encode that distinction explicitly.
- The zero dynamic-paint-fragment result with a regression fixture for variable-built class
  names.
- Exception matching by (file, token, occurrence), including the fixed-light print island.
- The corrected 42.5 estimate using the V2 population, not the old V1 ceiling.

The practical order is:

1. Fix the two scanners.
2. Re-run and reconcile the census.
3. Close 42.4.
4. Plan the dedicated 42.2/42.3 backfill phase.
5. Plan 42.5 from the corrected census.
```

