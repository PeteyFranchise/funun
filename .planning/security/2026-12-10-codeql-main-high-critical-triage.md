# CodeQL triage — the 33 open high/critical alerts on `refs/heads/main`

Date: 2026-12-10. Scanned commit: `2995cd54` (PR #250). Rebased onto `1879419f` (Phase 42.1) before
landing; see "The alert set was never a census of the defect" below.

Found while verifying that PR #251 introduced no new alerts. All 33 are on
`refs/heads/main` and zero are on `phase-42-execution`, so they were pre-existing and
correctly outside that PR's scope. Nothing was tracking them.

CodeQL here is **default setup** (`analysis_key: dynamic/github-code-scanning/codeql:analyze`).
There is no workflow file to edit, and a committed config YAML does not take effect without the
`github-codeql-config-file` repository property — established in
`.planning/reviews/CODEX-RESPONSE-261128-50.5B-codeql-scratch-harness.md`.

**Nothing in this triage has been dismissed.** Clusters C–H are written up as recommendations
for the owner; dismissal is the owner's call and dismissing to clear a board is the failure mode
this repo guards against.

---

## The number that matters

Of 33 alerts, **one defect accounts for 17** of them. Thirteen client-component `fetch()` calls
interpolate a dynamic path segment without encoding it; CodeQL reports each as
`js/request-forgery` (critical), and then reports three more as `js/xss` because it carries taint
from a tainted request URL into that request's response, which lands in an `<a href>`.

The remaining 16 split into one genuine regex defect with no security reachability, and 15 false
positives in four distinct shapes.

| Cluster | Alerts | Count | Root cause | Class |
|---|---|---|---|---|
| A | 5, 6, 7, 9, 10, 11, 12, 13, 14, 15, 17, 18, 19, 20 | 14 | Un-encoded dynamic path segment in a shipped client `fetch()` route | **Real — FIXED** |
| B | 38, 39, 40 | 3 | `<a href={delivery.*}>`, tainted only via cluster A's URL | **Real, downstream of A — expected to clear with A** |
| C | 37 | 1 | `<img src={coverUrl}>`, server-generated Supabase URL | False positive |
| D | 36 | 1 | `<a href>` from `process.env.NEXT_PUBLIC_APP_URL` | False positive |
| E | 34, 35 | 2 | `URL.createObjectURL(file)` assigned to `.src` | False positive |
| F | 22, 23, 24, 25, 26, 27, 28 | 7 | `fetch()` in operator-run verification/provisioning scripts | False positive — `used in tests` |
| G | 42, 43, 44 | 3 | `new RegExp` from a `([a-z0-9_]+)` capture | False positive, provable |
| H | 41 | 1 | `new RegExp(sqlPatternMatch[1])` — compiling the SQL's own pattern *is* the assertion | False positive, unfixable |
| I | 1 | 1 | Ambiguous alternation in the test-only PDF extractor | **Real regex defect, no security reachability — FIXED** |

---

## A — 14 critical `js/request-forgery`: the real one (FIXED)

### What the code did

```
fetch(`/api/vault/${projectId}/documents/${docId}`, { method: 'DELETE' })
```

`projectId` reaches these components from the `[projectId]` route segment, which Next.js hands
to the page **already percent-decoded**. So the caller chooses the complete path, not just the id.
Measured, not argued:

| `projectId` | resolves to | escapes `/api/vault/<id>/documents`? |
|---|---|---|
| `../../admin/action` | `/admin/action/documents` | yes |
| `abc/../../../api/admin/staff` | `/api/admin/staff/documents` | yes |
| `x?op=delete` | `/api/vault/x?op=delete/documents` | yes |
| `x#frag` | `/api/vault/x` | yes |
| `7f3c1e9a-…-000000000001` | unchanged | no |

With `encodeURIComponent` on the segment, all four hostile inputs stay inside
`/api/vault/<id>/documents` and the real UUID is unchanged byte-for-byte.

### Why `encodeURIComponent` and not a prefix check

`.planning/reviews/CODEX-RESPONSE-261129-request-forgery-helper.md` settled this **by execution**
over three failed attempts: `startsWith('/')` is not a barrier, an origin equality check is not a
barrier, moving the validation into another function does not help, and
`new URL(input, CONSTANT_BASE)` is modelled as a flow step that *deliberately keeps* the taint.
`encodeURIComponent` on a path segment is the one barrier this query recognises.

### The evidence that it clears the alert — a controlled comparison already in the repo

`components/vault/MetadataStudio.tsx` was **half-converted** before this triage. Same file, same
query, same taint source (`lib/vault/demo-store.ts:42`):

- line 192 `fetch(\`/api/vault/${encodeURIComponent(projectId)}\`…)` — **no alert**
- line 249 encoded — **no alert**
- line 905 encoded — **no alert**
- line 308 un-encoded — **alert 17**
- line 338 un-encoded — **alert 18**

`components/tools/ToolsPanel.tsx` shows the same split: line 295 encodes all three segments and
is unflagged; line 273 does not and is alert 7. This is stronger than citing the query's
documentation, because it is this repository, this CodeQL version, this taint source.

### What changed

14 flagged call sites across 9 files, plus 3 un-flagged `<a href={\`/api/vault/${projectId}/…\`}>`
siblings in `MetadataStudio.tsx` that carry the identical defect — leaving those would have left
a half-fixed file, which is precisely the shape the 261129 review faulted.

Two interpolations in the touched files were deliberately **left alone**, with reasons:

- `fetch(\`/api/tools/${slug}\`)` — `slug` is `ToolSlug`, a closed string-literal union. Mapping
  untrusted input onto one of several fixed literals is GitHub's own documented safe pattern for
  this query. Unflagged, and correctly so.
- `<Link href={\`/vault/${projectId}/…\`}>` — client-side navigation, not a request sink and not
  an XSS sink (the template begins with a literal `/`, so no scheme is reachable). Unflagged.

### Regression guard

`__tests__/client-fetch-route-encoding.test.ts`. Two parts:

1. **Behavioural** — the four hostile segments above, asserted to escape the intended route when
   un-encoded and to stay inside it when encoded.
2. **Source guard** — for nine named client components, every `${…}` in the path portion of a
   `fetch` template must be an `encodeURIComponent(…)` call or a declared closed union (with its
   reason recorded in the test, not just its name).

The guard was first run against the pre-fix sources (`git show HEAD:…` into a temp root via
`FUNUN_FETCH_GUARD_ROOT`, so the predicate was identical in both runs): **9 failed → 19 passed**.
It also asserts each guarded file contains at least one `fetch` template, so a rename cannot
make it scan nothing and pass while enforcing nothing.

**Correction (2026-12-18):** `FUNUN_FETCH_GUARD_ROOT` was itself the thing CodeQL flagged —
`js/path-injection` at `__tests__/client-fetch-route-encoding.test.ts:116,123`, because that
environment variable fed `readFileSync(path.join(ROOT, f))` directly, and `GUARDED_FILES` is a
hardcoded literal array contributing nothing to the taint, so the env var was the whole source.
Per `CODEX-RESPONSE-261218-phase-42.3-discuss.md` Q1, these two alerts were **fixed, not
dismissed**: `FUNUN_FETCH_GUARD_ROOT` is removed from the committed test entirely, the real scan
now always reads from `process.cwd()`, and the historical 9-failed/19-passed before/after
comparison recorded above is preserved as evidence in this document rather than reproduced by a
permanent env-controlled file reader. The guard's forward demonstrability is now two tests that
feed inline fixture strings directly to the `unencodedSegments` predicate (which is pure — it
takes source text, not a path) rather than a historical git tree: one asserting the predicate
flags the real `/api/vault/${projectId}/documents/${docId}` shape the defect actually had, one
asserting it clears once encoded and that the closed-union exemption still only exempts the
declared name. No `readFileSync` in that test file takes a path derived from `process.env`
anymore — confirmed by `grep -n 'readFileSync' __tests__/client-fetch-route-encoding.test.ts`,
which shows both call sites now joined against `process.cwd()`.

### Not fixed here, and worth its own task

The pattern is repo-wide: **217** interpolated `fetch()` URLs across `app/` and `components/`.
Only the 14 with a taint path CodeQL could see are flagged. `lib/api/request.ts` already states
the contract in its header — "every dynamic path segment's encoding … live[s] at the call site" —
so the other ~200 are unaudited against a contract the repo has already written down. Converting
them is a separate, mechanical, reviewable change; doing it inside this triage would have made
the triage unreviewable.

---

## B — 3 high `js/xss` in MetadataStudio: downstream of A

Sinks are `<a href={delivery.url}>`, `{delivery.manifestUrl}`, `{delivery.receiptUrl}` at lines
614/618/623. `delivery.*` is assigned from `json.data?.url` of the `POST
/api/vault/{projectId}/tracks/{t.id}/metadata/{embed|sidecar}` response — the very call that was
alert 17. CodeQL's reported source is `lib/vault/demo-store.ts:42` for all three, the same source
as alert 17, which is the signature of taint arriving through the request URL and out of the
response.

**Prediction, not a claim: cutting the URL taint should cut these three.** That has to be
confirmed by a CodeQL run on the branch, and is recorded here as unverified until it is. If they
survive, they are then a separate question about the response path and should be re-triaged on
their own facts rather than folded into A.

---

## C — alert 37, `js/xss` at `components/vault/CoverArtUpload.tsx:77` — false positive

Sink is `<img src={coverUrl}>`. `coverUrl` is the `coverUrl` prop, passed at
`app/(artist)/vault/[projectId]/page.tsx:369` as `project.cover_art_url`.

`cover_art_url` is written in exactly one place, `app/api/vault/[projectId]/assets/route.ts:132`,
from `publicUrl` — the return of `supabase.storage.from(…).getPublicUrl(path)`, an SDK-constructed
`https://<ref>.supabase.co/storage/v1/object/public/…`. The client supplies the file, never the
URL. The PATCH route at `app/api/vault/[projectId]/route.ts` builds its update from an explicit
field allowlist and `cover_art_url` is not in it.

Two independent reasons this is not XSS: the value is server-generated, and `<img src>` has not
executed `javascript:` in any shipping browser for well over a decade. CodeQL names
`demo-store.ts:42` as the source because `fs.readFile` is a modelled taint source and Supabase
client calls are not — the demo path is a proxy for "server data reaches this sink", and the
server data is a URL the server minted.

Recommendation: dismiss as **false positive**, citing `assets/route.ts:105-132` and the PATCH
allowlist.

## D — alert 36, `js/xss` at `app/join/[inviteToken]/page.tsx:158` — false positive

Sink is `<a href={signupUrl}>`; `signupUrl = \`${appUrl}/signup\``; `appUrl =
process.env.NEXT_PUBLIC_APP_URL ?? ''`. The reported source is column 18-29 of line 98 —
`process.env` itself.

Anyone who can set this process's environment can already run arbitrary code in it. The repository
being public does not make Vercel environment variables remotely settable; that exact reasoning
was accepted for the scratch harness in the 261128 review. Note also that the template's
interpolation is at the **start** of the href, so the concern class is real in principle — it is
the source that is wrong, not the sink.

Recommendation: dismiss as **false positive** (`process.env` is deployment configuration, not user
input).

## E — alerts 34 and 35, `js/xss-through-dom` — false positive, one mechanism

- `components/admin/StaffAdmin.tsx:997` — `<img src={addAvatarPreview}>`, where
  `addAvatarPreview` is set at line 623 to `URL.createObjectURL(file)`.
- `components/vault/TrackList.tsx:43` — `a.src = url` inside `readDuration`, where `url` is
  `URL.createObjectURL(file)` from line 32.

Both reported sources are `e.target.files?.[0]` — a `File` from a file input. The `File`
contributes **no characters** to the sink: `URL.createObjectURL` returns a user-agent-generated
`blob:<origin>/<uuid>` per the File API specification. No property of the `File` (not `name`, not
`type`) is read into the URL. `URL.createObjectURL` is a sanitiser CodeQL does not model.

Corroborating detail: `components/vault/CoverArtUpload.tsx:21` has the identical
`img.src = URL.createObjectURL(file)` shape and is **not** flagged, which is consistent with this
being an incidental modelling gap rather than a property of the code.

Recommendation: dismiss both as **false positive**, same comment.

## F — alerts 22–28, 7 critical `js/request-forgery` in `scripts/` — `used in tests`

`scripts/provision-test-admin.mjs` (3), `scripts/verify-064-split-sheet-rls.mjs` (2),
`scripts/verify-115-split-sheet-token-privacy.mjs` (2). In every case the reported source is a
`process.env` read in the same file (lines 31, 39, 38 respectively) feeding a Supabase REST URL.

The path alone does not make these defensible, so here is the reachability: these are
operator-invoked Node scripts. They are not imported by `app/`, `components/`, or `lib/`, are not
in any build graph, and ship nowhere. The operator who sets `SUPABASE_URL` is the same operator
who holds the service-role key the script sends, controls the filesystem the script is read from,
and invokes it. Redirecting the request grants no capability that running a different Node process
would not.

This is the same trust model Codex accepted for the scratch harness on 2026-11-28, and it
explicitly distinguished that case from shipped code — which is why cluster A was fixed rather
than dismissed. `paths-ignore` was rejected there as worse than dismissal (it would suppress
future real findings in the same directory) and that still holds.

Recommendation: dismiss as **`used in tests`**, with the reachability stated per script.

## G — alerts 42, 43, 44, `js/regex-injection` in `__tests__/migration-198.test.ts` — provable FP

Sinks at 584, 595, 2450 build a `RegExp` from an interpolated identifier:

```
new RegExp(`REVOKE EXECUTE ON FUNCTION public\\.${name}\\s*\\([^)]*\\)\\s*FROM PUBLIC, anon, authenticated`)
```

`name` comes from `rpcFunctionNames()` → `functionNames()` (line 138), whose capture group is
`([a-z0-9_]+)`. Alert 2450's `trigger` comes from `/DROP TRIGGER(?:\s+IF EXISTS)?\s+([a-z0-9_]+)/`.
**The interpolated value cannot contain a regex metacharacter** — the capture group that produced
it admits none. This is not an argument about who could write a migration; it is a property of the
extraction.

One thing worth recording even though it is not a security finding: had the capture been laxer,
these three tests would have been the repo's recurring defect — an assertion that passes while
proving something other than what its name claims. The capture group is what prevents that, so it
is load-bearing and should not be relaxed. A future edit widening it needs
`name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')` at the same time.

Recommendation: dismiss as **false positive**, citing line 138's capture group.

## H — alert 41, `js/regex-injection` at `__tests__/migration-134.test.ts:86` — FP, unfixable

```
const compiled = new RegExp(sqlPatternMatch![1])
```

The reported source is the `readFileSync` of `supabase/migrations/134_handle_format_and_backfill.sql`
at lines 19-22. **Compiling the pattern out of the migration is the entire point of the test** —
its comment says the pattern is "read out of BOTH files and compared — never hardcoded here,
which would only move the drift." Escaping the input would make the test assert that a literal
string matches itself, which is the fake-green shape this repo has shipped four times.

The only "attacker" is someone who can land a migration in this repository, which already means
the SQL runs against production. No new capability.

Recommendation: dismiss as **false positive**, and note in the comment that escaping would destroy
the assertion.

---

## I — alert 1, high `js/redos` (FIXED)

`lib/vault/pdf/test-utils/extract-pdf-text.ts:243`. CodeQL: "exponential backtracking on strings
starting with `[` and containing many repetitions of `()`." Exactly right.

The TJ-array alternative was
`\[((?:<[0-9a-fA-F]*>|\([^)]*\)|[^[\]])*)\]\s*TJ`. The catch-all `[^[\]]` matches `(` and `)`
individually while the sibling `\([^)]*\)` matches the same pair as one unit — two parses per
`()`, 2^n for n pairs, all of them walked once the closing `]` never arrives.

Measured on `'[' + '()'.repeat(n)`:

| n | before (ms) | after (ms) |
|---|---|---|
| 14 | 1.1 | 0.140 |
| 18 | 5.3 | 0.119 |
| 22 | 48.6 | 0.003 |
| 24 | 234.3 | 0.003 |
| 26 | 1070.0 | 0.005 |
| 28 | 2870.5 | 0.002 |

Clean doubling per two pairs before; flat after. Fix: exclude `(` and `)` from the catch-all
(`[^[\]()]`), which leaves `()` exactly one parse.

**Reachability, stated rather than assumed from the path:** `extractPdfText` is imported only by
`__tests__/pdf-unicode.test.ts` and `lib/vault/pdf/split-sheet.test.ts`, and its own header says
"TEST-ONLY HELPER. Never imported by production code." Its input is a PDF this repo's own
`@react-pdf/renderer` code just produced. So there is no untrusted input and no denial-of-service
boundary — this was fixed because it is a genuine regex defect that was cheap to fix and cheap to
prove, not because it was exploitable.

Regression guard: `__tests__/pdf-extract-redos.test.ts`. The pattern source was hoisted to an
exported `OP_PATTERN_SOURCE` so the test times **the pattern the module actually builds its RegExp
from** rather than a copy that would keep passing after a regression. The `RegExp` is still
constructed per call, because the `/g` flag's `lastIndex` would otherwise resume mid-stream on a
document's second content stream. The suite carries a **positive control** asserting the old
pattern still exceeds 150ms on the same input — without it, a green run could not distinguish "the
fix works" from "the timing harness measures nothing." The 27 existing tests in the two consuming
suites pass unchanged, which is the behaviour check on the narrowed character class.

---

## The alert set was never a census of the defect

Ten further call sites of cluster A sit in `components/catalogue/TimedTrackPlayer.tsx` (8) and
`components/catalogue/VersionComparisonPanel.tsx` (2) — `/api/works/${workId}/versions/${versionId}/…`,
with `workId` an ordinary prop. **None of the ten appeared in the 33 alerts**, and they are not new:

| check | result |
|---|---|
| files exist at the triage base `2995cd54`? | yes, both |
| call-site count, base vs `origin/main` | 8 vs 8, and 2 vs 2 |
| those lines byte-identical across the range? | yes (`shasum` of the matching lines) |
| total change to both files across the range | 2 files, 2 insertions, 2 deletions |
| first added | `a34d7eaf` 2026-09-02 and `86bf830b` 2026-09-03 |

The two changed lines are the waveform `className` at `TimedTrackPlayer.tsx:942` and
`VersionComparisonPanel.tsx:446` — which is why `verify-token-contract`'s two assertions sit there.
The defect is three months old and the recent phase work did not touch it.

### Why the board omitted them

Every one of the 14 flagged cluster-A alerts reports the same taint source: `lib/vault/demo-store.ts:42`,
`JSON.parse(await fs.readFile(STORE_PATH))`. A filesystem read is a source CodeQL models. The
catalogue components have no such thing upstream — `workId` is declared `workId: string` as a prop
(`TimedTrackPlayer.tsx:102`), no page under `app/` in the catalogue or works path imports
`demo-store`, and the only `fs` reads anywhere in `components/catalogue/` are inside `.test.tsx`
files. **No modelled source, therefore no alert, despite a byte-for-byte identical sink shape.**

This is the load-bearing conclusion of the whole triage:

> The 14 alerts were not the population of this defect. They were the subset that happened to sit
> downstream of one `fs.readFile` in demo-mode code that cannot even run in production
> (`next.config.mjs` throws if `NEXT_PUBLIC_VAULT_DEMO=true` under `NODE_ENV=production`).

Delete or restructure that one demo file and the alert count for this defect class moves
arbitrarily — in either direction — with no change whatsoever to the real exposure. "21 critical
`js/request-forgery`" was never 21 problems; it was 14 sinks with a modelled source upstream plus
7 operator scripts, against a true population of at least 24 in shipped client code and 217
interpolated `fetch()` URLs repo-wide.

A count that reads like an answer, measuring something other than what its name implies, is the
exact failure mode this repository already tracks under label integrity. The number here is
`open high/critical alerts`, and it does not mean `outstanding defects`.

### What this changes

Fixed all ten, and added both files to the guard — which now covers 11 files, **fails 11-for-11**
against `origin/main`'s sources and passes 21-for-21 here. The justification is not that the board
would have regrown (nothing regrew); it is that the board never listed them and would not have
listed them at any point in the last three months.

`components/buyer/BriefBuilder.tsx` has two `fetch` calls, both static literals, needing no change.

**Note for Phase 42.2:** these edits change string literals inside existing `fetch()` calls only.
No import was added or removed in either file, so neither component's import graph changed and no
new shared-component edge was introduced. `components/collaborators/CollaboratorPicker.tsx` was
not touched. `npm run verify:token-contract` passes 55/55, including its two checks on
`TimedTrackPlayer.tsx:942` and `VersionComparisonPanel.tsx:446`.

### Correction

An earlier version of this section said Phase 42.1 "regrew the defect within the hour" and had
"added two client components." That was wrong. It came from reading
`git diff --name-only 2995cd54 origin/main` — a list of **changed** files — and inferring
*added*. A single `--diff-filter=A`, or the `git rev-parse 2995cd54:<file>` existence check already
run against the other ten files in this task, would have caught it. The Phase 42.1/42.2 session
measured it and pushed back before the claim reached a public PR body.

---

## Verification

Run on the rebase onto `1879419f`, against that commit's own `package-lock.json`.

| step | result |
|---|---|
| `security:migrations:verify` | PASS |
| `verify:token-contract` | 55/55 named checks |
| `typecheck:strict` | clean |
| `lint` (`--max-warnings=0`) | clean |
| `npm test -- --runInBand` | 762 suites, 9876 tests, all pass |
| `audit:gate` | clean, no active deferrals |

`verify:token-contract` is a **required** step, added by Phase 42.1 and running before Jest. An
earlier note in this task said it did not exist in the repo; that was true of the pre-42.1 base
this triage started from and wrong about `main`. `main` at 42.1 is 760 suites / 9850 tests, so
762/9876 is that baseline plus this branch's two new suites and their 26 tests — which doubles as
the check that nothing else moved.

`node_modules` was absent in this worktree at the start, and reinstalled again after the rebase
because 42.1 changed `package.json` and added 374 lockfile lines. Running the gate against a
stale tree is the documented trap that once invented 348 type errors and 38 failing suites by
resolving up to the parent checkout.

---

## Open items

1. **Cluster B is a prediction until a CodeQL run confirms it.** Do not record those three as
   fixed before then.
2. **~200 un-audited interpolated `fetch()` URLs** elsewhere in `app/` and `components/`, against
   a contract `lib/api/request.ts` already states. Own task — and 42.1 demonstrated that new ones
   arrive faster than a per-alert triage can clear them, so the guard's file list is a stopgap and
   the real fix is a lint rule that covers the whole tree by default.
3. **15 alerts (C–H) await the owner's dismissal decision.** Comments are drafted above. None has
   been dismissed.
4. **Alert #63 appeared on `main` on 2026-12-10 and is not triaged here.** `js/regex-injection`
   (high) at `lib/tailwind-guard/decision-contract.ts:59` — `new RegExp(\`\\b${id.replace('-', '\\-')}\\b\`)`,
   sourced from the `readFileSync` at line 49. It took the open high/critical count from 33 to 34
   (high 12 → 13). It is **not** from this branch, which is unpushed. It belongs to the
   Phase 42.1/42.2 area and is left to that session, with two observations handed over:
   the module is imported only by `__tests__/decision-contract.test.ts`, so its reachability is the
   same class as clusters F–H; but unlike cluster G it is **not** provably safe, because
   `parseDecisionIds` applies no charset constraint (`split(',').map(trim).filter(Boolean)`), and
   `.replace('-', '\\-')` with a string first argument replaces only the FIRST hyphen — while
   escaping a hyphen outside a character class is a no-op anyway. So any other metacharacter in a
   requirement id passes through into the pattern and the citation check would silently test
   something other than what it claims. That is a decision-gate integrity question, not a security
   one, and it is the same shape as `owner_segment`.
