# CODEX PROMPT — 2026-11-29 — a critical js/request-forgery that three fixes have not cleared

Blocking PR #223, step 1 of the C2a pre-254 gate. Archived per the standing rule. NOT COMMITTED.

---

## HOW TO FORMAT YOUR ANSWER, READ THIS FIRST

Return your ENTIRE answer inside ONE single fenced code block so it can be copied in one action.

Previous answers arrived split because they contained triple-backtick fences, which terminate the
outer fence early. Inside your single outer fence:

- Do NOT use triple backticks anywhere.
- Show code using FOUR-SPACE INDENTATION.
- Plain hyphens and simple text tables only.

One block. Nothing before it, nothing after it.

---

You are advising on **Funūn** (Next.js 15, TypeScript, Supabase) at /Users/peterzora/Desktop/funun.
The repository is PUBLIC.

## The situation

PR #223 adds `lib/api/request.ts`, a shared `apiRequest` helper, because eleven client handlers
were treating a resolved `fetch` as a successful mutation. A 500 resolves rather than throwing, so
they proceeded as though the write had happened. One of them printed "Saved" over a 500 on IPI,
PRO and publisher fields.

`validate`, Vercel and both Analyze jobs pass. **CodeQL does not**, on one alert:

    js/request-forgery   CRITICAL   lib/api/request.ts:129
    "The URL of this request depends on a user-provided value."

The `main` ruleset blocks at `security_alerts_threshold: high_or_higher`, so this is a hard stop.

**This is shipped application code, not a scratch harness.** In an earlier review you correctly
told me to dismiss two alerts in `scripts/crate-scratch-verify/` because that code ships nowhere.
That reasoning does not transfer here, and I am not treating it as if it does.

## What I have tried, in order

**Attempt 1 — an extracted guard.** `assertSameOriginPath(url)` threw on anything not a same
origin path, and `fetch` was called with its return. The alert survived: CodeQL does not appear to
recognise a cross function guard as a barrier, so the taint reached the sink looking unconstrained.

**Attempt 2 — inline validation plus construction against a fixed origin.** This is the current
state and the alert still fires. The code:

    // --- module scope ---
    const SAME_ORIGIN_BASE =
      typeof window !== 'undefined' && window.location
        ? window.location.origin
        : 'http://localhost'
    
    export class InvalidRequestUrlError extends Error {
      readonly url: string
    
      constructor(url: string) {
        super('apiRequest only calls same origin paths. Pass a path beginning with a single slash.')
        this.name = 'InvalidRequestUrlError'
        this.url = url
      }
    }
    
    export function assertSameOriginPath(url: string): string {
      if (!url.startsWith('/') || url.startsWith('//') || url.startsWith('/\\')) {
        throw new InvalidRequestUrlError(url)
      }
      return url

    // --- inside apiRequest ---
     * tell a cancelled request apart from a failed one.
     *
     * A 204 (or any response with no JSON body) resolves to `undefined`.
     */
    export async function apiRequest<T = unknown>(
      url: string,
      init?: RequestInit,
      fallbackErrorMessage = 'Could not complete the request. Try again.'
    ): Promise<T> {
      // Validated INLINE, not only via assertSameOriginPath, for two reasons.
      // CodeQL does not recognise a cross function guard as a barrier, so the
      // taint survived the extracted helper. More importantly the request is
      // then built against a FIXED origin, which makes the host structurally
      // unreachable from the argument rather than merely checked.
      if (!url.startsWith('/') || url.startsWith('//') || url.startsWith('/\\')) {
        throw new InvalidRequestUrlError(url)
      }
      const safeUrl = new URL(url, SAME_ORIGIN_BASE)
      if (safeUrl.origin !== new URL(SAME_ORIGIN_BASE).origin) {
        throw new InvalidRequestUrlError(url)
      }
    
      let response: Response
      try {
        response = await fetch(safeUrl, init)

**Attempt 3 would be guessing at what the analyser models.** In your earlier review you warned me
specifically against shipping a sanitiser whose only job is to quiet the tool, and said plainly
that a normalise-then-check is not a barrier the SQL query recognises. I would rather stop and ask
than iterate blindly against a taint engine.

## Facts about actual usage

All eight call sites pass a same origin template literal:

    /api/vault/${projectId}
    /api/vault/${projectId}/tracks/${t.id}
    /api/vault/${projectId}/rights
    /api/collaborators/${picked.collaboratorId}
    /api/contracts/documents/${row.id}/hide
    /api/launchpad/${projectId}/campaigns/${c.id}/slots/${slot.id}

Every one is a React client component. Nothing server-side imports the helper today. `lib/` is
importable from server code, which is the reason I treated the finding as real rather than
theoretical: a future server route passing user input would have had a textbook SSRF reaching
internal services or the metadata endpoint at 169.254.169.254.

Five tests cover the guard, including one asserting `fetch` is never called on a refused URL. Full
gate otherwise clean: typecheck:strict, lint at --max-warnings=0, 705 suites / 9104 tests,
security:migrations:verify PASS, audit:gate clean.

## What I want from you

1. **Is the taint flow real, or does my control actually terminate it and CodeQL simply cannot
   model it?** Be specific about what `js/request-forgery` treats as a barrier. If
   `new URL(input, CONSTANT_BASE)` followed by an origin equality check is not recognised, say so
   plainly and say what IS.

2. **Is there a formulation that is both genuinely safer AND recognised?** I care about the order
   of those two. Candidates I can see: an allowlist of literal path prefixes checked with
   `startsWith` against a frozen array; a tagged template that builds the path from constant
   segments so the caller cannot pass a whole URL at all; splitting the signature into
   `(pathTemplate, params)` so no caller ever hands over a complete string. Which, if any, is
   worth doing on its merits rather than to satisfy the tool?

3. **Is the right answer to narrow the TYPE rather than validate the value?** If `apiRequest`
   accepted a branded `ApiPath` type produced only by a constructor that takes literal segments,
   the dangerous call would not typecheck. Does that help with CodeQL, and is it worth the
   ergonomics cost across eleven call sites?

4. **If nothing clears it, is dismissal defensible here?** Argue both sides honestly. It is
   shipped code and a critical alert, which is a materially different posture from the scratch
   harness. If you think dismissal is right, give the exact reason string and the conditions that
   should reopen it. If you think it is not, say so.

5. **Is there a case for abandoning the shared helper entirely** and inlining `res.ok` checks at
   all eleven sites? It loses the single guarantee and the lock test gets weaker, but there is no
   shared wrapper for CodeQL to flag. I think this is the worst option and want to be argued out
   of or into it.

Cite file:line. If my control is genuinely insufficient, say that first and plainly.

---

Remember: ONE fenced block, four-space indentation, no triple backticks inside.
