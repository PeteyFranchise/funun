# CODEX RESPONSE — 2026-11-29 — the critical js/request-forgery on the shared fetch helper

Paired with `CODEX-PROMPT-261129-request-forgery-helper.md`.

## Verdict

> "The current control blocks cross-origin SSRF, but it does not fully constrain request forgery
> because the caller still controls the complete same-origin path. **Do not dismiss the alert in
> its present form.**"

No presently exploitable critical vulnerability in the current caller graph — every caller is a
client component using same-origin `/api` templates. But a valid architectural boundary problem
in shipped code.

## The hole in my control, verified by execution before acting on it

My guard rejected absolute and protocol-relative URLs and built against a fixed origin, which
does genuinely stop `https://evil.test/`, `http://169.254.169.254/` and `//evil.test/`. So the
metadata-endpoint reasoning I used to justify the first fix was no longer accurate after it.

What it did not stop, confirmed by running it:

    /api/vault/abc/../../admin/action   PASSES  ->  resolves to /api/admin/action
    /admin/internal-action              PASSES
    /api/x?op=delete                    PASSES

URL normalisation changes the pathname while keeping the origin. My comment claimed the dangerous
use was "unrepresentable". **It was representable.** I fixed one half and asserted I had fixed
all of it — the same defect shape this phase keeps finding elsewhere.

## Why three attempts failed, which is a fact about CodeQL worth keeping

`js/request-forgery` treats only recognised `Sanitizer` nodes as barriers, and **models the first
argument of `new URL(input, base)` as an additional FLOW STEP that keeps the taint** — not a
sanitiser. So:

- `startsWith('/')` is not a barrier
- an origin equality check is not a barrier
- moving the same validation into another function does not help
- `new URL(input, CONSTANT_BASE)` deliberately retains taint
- a frozen prefix allowlist followed by `fetch(originalUrl)` would also retain it
- TypeScript branding is not a sanitiser; it is erased at runtime and bypassable by assertion
- **`encodeURIComponent` on a path segment IS recognised**

GitHub's documented safe pattern maps untrusted input to one of several fixed server-controlled
literals. It does not validate and then keep using the original tainted string. Every attempt I
made was the second shape.

## The recommendation, adopted

Keep shared response handling; stop passing a URL into it. `apiResponse(request: Promise<Response>)`
means the shared module has no URL parameter and no fetch call, so there is no sink to guard.
Callers build their own literal `/api` route with every dynamic segment encoded.

Its reasoning for preferring this over a closed route union: the union works and is safe, but it
turns a low-level HTTP helper into a central registry of product routes, which does not scale past
the current eight shapes.

It also recommended `import 'client-only'`. **Not done, and flagged rather than silently skipped:**
`client-only` is not a direct dependency, only transitive via Next.js, and I would not add a
package to satisfy a review note without asking.

## Argued out of the option I liked least

Removing the shared helper and inlining eleven `res.ok` checks would duplicate parsing, make
network and abort behaviour inconsistent, make future unchecked mutations easier to introduce, and
**recreate the exact defect PR #223 exists to close.** Correct, and I had asked to be argued into
or out of it.

## On dismissal

Not defensible in the then-current form, and it listed the arguments both ways honestly. Its
conditions for when dismissal would become defensible are moot: the structural change cleared the
alert on the fourth CI run, with zero open alerts on the PR.

It was explicit that `used in tests` would be the wrong reason here, unlike the scratch-harness
dismissal it approved earlier. That distinction — shipped code versus a harness that ships
nowhere — is the one I had flagged in the prompt and it held.

## Outcome

`apiResponse` merged at `0c96f4f7`. The orphaned `assertSameOriginPath` was deleted rather than
kept: once the helper took no URL, nothing called it, and a tested export with a reassuring name
that does **not** catch the traversal case reads as load-bearing to whoever finds it next.

**The alert was never a false positive. The tool was right for three rounds while I looked for a
way to satisfy it.**
