# Codex prompt — Phase 42.4b discuss: what does white-at-alpha become, and is d9 work at all?

Date: 2026-12-30
Status: prompt archived at send time; response appended below when it arrives.

---

## Prompt (verbatim as sent)

````
# Funūn — 42.4b's discuss. Two things make it unplannable as specified.

You ruled on 2026-12-28 that the 42.2/42.3 V2 backfill gets its own phase before shell
closure, two waves, with `MetadataStudio.tsx` as its own named work unit. 42.4 is now closed
and its census is committed, so I went to plan 42.4b against it. **Two findings in the real
data say it cannot be planned as specified**, and a third changes one of your wave shapes.

Answer in ONE fenced code block so I can copy it in one action.

## What the 42.4b union actually contains

141 modules (42.2's 100 ∪ 42.3's 52, sharing 11). Excluding `legacy-v1` (zero in both
surfaces, confirmed) and already-canonical roles, **2,117 findings**:

| class | count | what it is |
|---|---|---|
| `canonical-transitional` | **1,348** | the `d9*` keys |
| `raw-family` | **743** | white, status colours, raw families |
| `keyword` | 17 | |
| `config-gradient` | 9 | |

Top tokens in the union:

```
354 text-d9mu      122 hover:text-d9ink    50 border-white/10
239 border-d9hair  107 bg-d9sf             42 text-white/40
199 text-d9ink      72 text-white          35 text-white/50
                    51 hover:text-white    25 bg-white/5
```

## Finding 1 — the `d9*` keys are ALIASES OF THE CANONICAL ROLES, and they are 64% of the work

`tailwind.config.ts:85` states the mapping in its own comment: **`d9bg → ground, d9sf → panel,
d9ink → ink, d9mu → ink-2`**, and `:99` confirms `d9sf: 'rgb(var(--panel-rgb) / <alpha-value>)'`.

So `bg-d9sf` and `bg-theme-panel` resolve to **the same colour**. The 1,348
`canonical-transitional` findings are a second *name* for the canonical contract, not a
different paint. Converting them is **1,348 edits with zero visual change**.

This is the opposite shape from the 743 `raw-family` findings, where every site is a real
colour decision.

- Is `d9*` → `theme-*` in 42.4b's scope at all, or is it a separate rename phase — or a
  legitimate permanent alias the programme simply keeps?
- Your V2 predicate counts `canonical-transitional` as NOT canonical-role. Was that intended to
  mean "must be converted", or "is canonical in resolution but named in an older vocabulary"?
  The answer changes 42.4b from **743** findings to **2,117**, and it changes every later
  batch's size the same way.
- My own view, offered so you can reject it: a rename with no visual effect is the cheapest
  possible work and the easiest to verify mechanically, but 1,348 edits across two closed
  surfaces is also 1,348 chances to touch a file nobody needed to touch.

## Finding 2 — the canonical vocabulary has no counterpart for white-at-alpha

This is the one I think genuinely blocks planning.

The existing paint expresses hierarchy as **alpha on pure white**. The canonical contract
expresses it as **distinct solid warm values**:

```
--ink-rgb:    236 230 218   (cream, NOT white)
--ink-2-rgb:  138 130 115   (warm grey)
--ink-3-rgb:  137 129 114   (warm tertiary, D-7)
--panel-2-rgb: 39 36 33     (warm raised surface, D-7)
--border-rgb: 255 255 255   with --border-a default 0.08
--border-2-rgb: 236 230 218 at a fixed .16
```

So:

- `text-white` → `theme-ink` is **a real visible change**: pure white becomes cream.
- `text-white/40`, `/50`, `/60`, `/70` have **no mechanical counterpart**. `theme-ink-3` is a
  different colour at full opacity, not white at half. Four distinct alphas collapse onto two
  solid roles, or they need something that does not exist.
- `border-white/10` and `/15` map plausibly onto `theme-border` (.08) and `theme-border-2`
  (.16) — but `theme-border`'s channel is literally `255 255 255`, so that one is white-based
  while `border-2` is cream-based.
- `bg-white/5` and `bg-white/[0.03]` are raised surfaces expressed as a wash. `theme-panel-2`
  is a solid.

**Across the programme that is roughly 1,200 decisions; 743 of them are in this phase.** A
planner cannot invent this mapping — it is a D-7-scale design ruling, and D-6 and the money
mapping were both escalated for less.

- Does the canonical contract **gain alpha-bearing ink roles**, or do the alphas collapse onto
  the existing solids?
- If they collapse: what is the mapping, by rendered meaning rather than by number? Four alphas
  onto `ink`/`ink-2`/`ink-3` cannot be one-to-one.
- `text-white` at full opacity on a warm surface: `theme-ink` (cream), or is pure white
  legitimate as a named exception in some contexts — and if so, which contexts, stated so a
  guard can check it rather than a reviewer eyeballing it?
- Is `hover:text-white` (51 here, 193 programme-wide) the same decision as `text-white`, or a
  separate one? 42.3's closure report already flagged it as outside the predicate.

## Finding 3 — wave 1 is three modules, not eleven

You specified wave 1 as "the 11 shared modules, handled once under explicit ownership". I
measured each. **Eight of the eleven carry zero paint findings**:

```
34  components/collaborators/CollaboratorForm.tsx
14  components/collaborators/CollaboratorPicker.tsx
 1  components/collaborators/CollaboratorIdentityLabel.tsx
 0  lib/collaborators/display-identity.ts      0  lib/split-sheets/change-summary.ts
 0  lib/collaborators/index.ts                 0  lib/split-sheets/lifecycle.ts
 0  lib/metadata/schema.ts                     0  lib/split-sheets/reconciliation.ts
 0  lib/split-sheets/approval.ts               0  lib/supabase/server.ts
```

The overlap is real as an *import-graph* fact, but as *work* it is **3 modules and 49
findings**. Does wave 1 still stand as its own wave, or does it collapse into the 42.3 slice
that owns all three collaborator components anyway? The duplicated-ownership risk you were
guarding against appears to be concentrated in three files.

## What is not in question

`MetadataStudio.tsx` as its own named unit with a security/ownership boundary — 278 of 42.3's
589, prior CodeQL XSS history, and 42.2 explicitly scoped to avoid editing it. I am not
reopening that.

Both surfaces remain **true as V1 claims**: legacy 0 under the widened matcher, verified not
assumed.

## Questions

1. Is `d9*` → `theme-*` in 42.4b, a separate phase, or never? And does
   `canonical-transitional` mean "must convert" in your V2 predicate?
2. The white-alpha mapping: new alpha-bearing roles, or collapse onto solids — and what is the
   mapping by rendered meaning?
3. `text-white` full-opacity, and `hover:text-white` — same decision or separate, and is pure
   white ever a legitimate named exception with a checkable condition?
4. Does wave 1 survive as a wave at 3 modules / 49 findings?
5. Given 1 and 2, what is 42.4b's actual scope — 743, 2,117, or something between?
6. Anything I should measure before this is planned. The census is committed at
   `.planning/baselines/artist-canonical-paint-census.json`, byte-identical across two runs,
   with every finding carrying file, line, token, source, class, family and prefix.
````

---

## Response — received 2026-12-30: aliases out, alpha roles needed, scope is 769

```
1. d9* aliases are not part of the semantic backfill.

d9bg, d9sf, d9ink, and d9mu resolve to the canonical roles already. Replacing them with theme-*
is a mechanical vocabulary-normalization task with no visual change.

Amend the V2 predicate so canonical-transitional is treated as canonical-by-resolution, not as
an unclassified paint violation. Do not mix those 1,348 renames into the semantic backfill.
Track them as a separate, optional alias-normalization phase with its own mechanical
verification.

2. White-alpha values must not collapse onto solid roles.

text-white/40, /50, /60, /70, bg-white/5, bg-white/[0.03], and the white border alphas carry
rendered meaning that the current solid roles cannot preserve.

The canonical contract therefore needs explicit alpha-bearing semantic roles, retaining the
existing white channel and opacity behavior. Do not invent a mapping from four distinct alpha
levels onto ink, ink-2, or ink-3. That would be a visual redesign, not a migration.

The new roles should be named by meaning rather than by raw utility syntax, and their exact
names/values need to be decided before implementation. Until that decision exists, those
findings remain planned-but-blocked design work.

3. Full-opacity white and hover-white are separate decisions.

text-white is not automatically theme-ink. Cream theme-ink is the default on normal Funun
surfaces. Pure white is legitimate only for an explicitly allowlisted inverse/contrast context,
such as text on a deliberately dark or brand-colored surface. The guard must check that
contextual role; "this file uses white" is not sufficient.

hover:text-white is a separate stateful finding. It may share the same semantic role as the base
text only when the hover interaction is on the same approved contrast surface. Otherwise it
needs its own state-specific role. Do not fold it into the text-white decision by assumption.

4. Wave 1 should collapse into the 42.3 ownership slice.

The import-graph overlap still matters for accounting, but only three shared modules contain
paint findings, totaling 49. Since 42.3 already owns the collaborator components, handle those
three files inside the 42.3 slice and record the other eight shared modules as zero-work
overlap. Keep MetadataStudio.tsx as its own named unit with the existing security/ownership
boundary.

5. The actual semantic scope is 769 findings.

That is: 743 raw-family, 17 keyword, 9 config-gradient.

The 1,348 canonical-transitional alias findings are excluded from this semantic backfill and
tracked separately. If the programme later decides that alias normalization is mandatory, it
should be a distinct mechanical phase, not silently added to 42.4b.

6. Measure these items before planning:

- Re-run the census with canonical-transitional separated from true paint violations.
- Add contextual fields for every white-alpha finding: surface/background role, foreground role,
  opacity, state (base/hover), and proposed semantic role.
- Produce counts by alpha level and by rendered context, not only by token.
- Identify every text-white and hover:text-white site and classify whether it is normal-surface,
  inverse-surface, brand-surface, or unresolved.
- Confirm that the proposed alpha roles can be expressed in the token contract without changing
  rendered output.
- Recheck ownership and disjointness after collapsing wave 1.
- Keep the alias-normalization count separate so future estimates do not inflate semantic work.

Planning order:

1. amend the predicate and rerun the census;
2. obtain the alpha-role design ruling;
3. classify full-opacity and hover white by context;
4. collapse wave 1 into 42.3;
5. plan 42.4b around the 769 semantic findings;
6. plan alias normalization separately.
```

### Verification run 2026-12-30, and one answer the data supplies

**All 1,348 `canonical-transitional` findings live inside 42.2's surface, across 33 files.
Zero outside it** — measured over the whole committed census, not inferred.

That answers a question the prompt left open. I had asked whether excluding the aliases "changes
every later batch's size the same way." **It does not.** The amendment changes **only 42.2's**
figure; batches 42.5 through 42.11 and the whole of 42.3 contain no `d9*` aliases at all, so
their populations are unaffected.

Consequence for the backfill's internal shape: of the 769 semantic findings, **42.3 contributes
the overwhelming majority (~588)** and 42.2 only ~181 — the reverse of the raw totals, where
42.2 looked larger at 1,578. 42.2 was never the bigger semantic job; it was the bigger *alias*
job.

