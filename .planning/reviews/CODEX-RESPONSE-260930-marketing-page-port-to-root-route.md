# CODEX RESPONSE — 260930 — porting the marketing page to `/`

**Prompt:** `CODEX-PROMPT-260930-marketing-page-port-to-root-route.md` + `-FOLLOWUP.md`
**Verdict:** a **fourth option** — a raw-document adapter inside the Next.js deployment.

Received in two parts (the first was truncated mid-sentence; the follow-up resumed it).
Verification of its checkable claims is recorded at the bottom.

---

## THE DECISION

Do not convert to JSX for the first production release. Do not rewrite the CSS in
Tailwind. Do not put a static file at `/`. Instead:

1. Commit a production-sanitized copy of the approved HTML as the canonical artifact.
2. Preserve its visible HTML, CSS and JavaScript.
3. Inject the per-request CSP nonce into its existing **inline** scripts.
4. Serve it through an internal Next.js Route Handler.
5. Middleware redirects authenticated visitors by role and rewrites anonymous `/` to
   that handler.

Only this satisfies exact fidelity without asking the owner to accept material drift.
It deliberately accepts a less elegant second rendering path.

### Why it beats the three options put to it

- **Option 1 (extract to JSX)** still changes the rendering model: React becomes
  responsible for the element tree, the existing script then mutates a tree React
  believes it owns, and parsing/script timing/hydration all differ. JSX conversion can
  alter entities, attributes, whitespace and invalid-but-rendered markup.
- **Option 2 (React rewrite)** changes the rendering model *and* all 775 hand-tuned CSS
  lines. Cannot meet "exact replica" without a human recreation being perfect.
- **Option 3 (static file)** preserves the document but loses authenticated role routing
  and cannot receive the current request nonce.

## PRODUCTION SHAPE

- `assets/marketing/landing.html` — canonical, production-sanitized document
- `public/marketing/` — the exact image and font files
- `app/marketing-document/route.ts` — reads it, injects the nonce, returns `text/html`
- `middleware.ts` — redirects authenticated `/`, rewrites anonymous `/`
- `scripts/verify-marketing-artifact.mjs` — hashes, nonce placeholders, prohibited bench content
- Browser regression tests against the production URL and the frozen bench baseline

Keep it an actual HTML document, **not** a string inside a React component — a Route
Handler returns it with no hydration, reconciliation or Next layout markup touching the
approved DOM. `next.config.mjs:37-51` already uses `outputFileTracingIncludes` for
runtime-read repo files; follow that pattern so Vercel bundles the artifact.

## CSP — KEEP THE SCRIPT INLINE

**Nonce-less** inline scripts are prohibited; a nonced inline script is explicitly
allowed. Use a placeholder such as `<script nonce="__CSP_NONCE__">`; the handler reads
`x-nonce` and replaces only those placeholders, verifying the expected count and
failing closed if the nonce is absent.

`strict-dynamic` consequence, confirmed: when a valid nonce or hash is present, host and
scheme allowlists **including `'self'`** are ignored for script loading. So:

| | |
|---|---|
| inline script with the request nonce | allowed |
| same-origin external script with the nonce | allowed |
| same-origin external script without it | **blocked** in CSP3 browsers |
| script loaded by an already-trusted non-parser-inserted script | may inherit trust |

Extraction buys nothing as a CSP exemption and adds a fetch that alters execution
timing. Nonce-bearing pages require dynamic rendering, so set
`Cache-Control: private, no-store` on the HTML only; assets keep fingerprinted,
long-lived public caching.

## DESIGN DRIFT CANNOT BE ELIMINATED IN A REWRITE

Screenshots sample a finite set of moments; the rendering surface is continuous,
stateful and combinatorial. Systematically undercovered: continuous viewport
dimensions and the pixels around each breakpoint; scrollbar-driven reflow (overlay vs
space-consuming); browser chrome and `vh`/`svh`/`lvh`/`dvh`; the full pseudo-class
matrix; input capabilities (`hover: none`, coarse pointers, keyboard-only, hybrid
touch laptops); motion/transparency/forced-colors/contrast preferences; animation
mid-frames; timer and visibility behaviour after tab throttling; font fallback and
`font-display` transitions; text rendering across engine, rasterizer, zoom, DPR and
subpixel rounding; asset states (slow, missing, error fallbacks, pre-decode layout);
scroll positions and sticky/IntersectionObserver thresholds; **state combinations**
(the cross-product is not exhaustible); layering and GPU effects; semantic behaviour
(focus order, ARIA, keyboard, screen-reader output); and lifecycle transitions
(resize during animation, bfcache restore, returning from a suspended tab).

Exact copy assertions solve a narrower problem — they do not prove placement, emphasis,
wrapping or interaction fidelity.

The raw-document adapter's residual risks are **environmental and transport-related**
and can be inventoried directly: different font files or loading behaviour; changed
asset paths or bytes; base-URL resolution; nonce injection altering script placement;
bench-element removal changing layout; different headers; externalized script timing;
production browser/CDN differences.

## SIGN-IN PANEL — option (a)

One real credential surface at `/signin`. The raw-document architecture makes (b)
*worse*: a working form there would be a second implementation of credential
submission, error handling, session replacement, role-aware routing, account-switch
validation and invitation completion — all of which `app/(auth)/signin/page.tsx:48-149`
already carries.

Production behaviour: keep the visible "Sign in" nav treatment, make it a normal link,
remove `data-authopen` and the click handler, remove the mock dialog and its controls,
remove the "Bench mock — no auth wired" behaviour. If the dialog design matters, apply
it to the real `/signin` in a separate visual task.

**This is an explicit interaction-fidelity exception**: clicking Sign in navigates
instead of opening the approved mock dialog. Resting appearance is unchanged (the
dialog is closed by default); the clicked experience differs.

> These three cannot all hold without further work: (1) preserve the exact modal
> interaction, (2) maintain only one live credential form, (3) keep the document
> outside React. If exact modal behaviour is non-negotiable, reusable modal
> authentication is a prerequisite project — "an inert or partially wired password form
> is not an acceptable compromise."

## SEO

No Metadata API means ordinary `<head>` tags in the artifact: production `<title>`,
description, `<link rel="canonical">` to the public root, robots directives if wanted,
Open Graph, Twitter card, icons, `lang="en"`, viewport, and JSON-LD only for
approved facts. Respond `200` with the complete document — never a client-side
redirect, never canonicalized to `/marketing-document`. Make direct requests to the
internal handler redirect or return non-indexable, and check the root response does not
inherit an `X-Robots-Tag: noindex` from any internal marker header.

**`private, no-store` does not prevent indexing** — caching and indexing are separate
systems; `noindex` is the exclusion mechanism. But it does cost: no response reuse,
origin regeneration per crawl, no full-page CDN caching, higher latency, worse crawl
efficiency. Measure rather than assume it is free. A later hash-based CSP for this one
document would allow stable caching; do not introduce it during the fidelity port.

**JavaScript-generated content:** crawlers render JS but do not click. Content produced
during initial script execution can be indexed; content behind a tab click may not be.
Social preview crawlers read head metadata only. Moving differentiator/pricing copy into
initial semantic HTML is an approved follow-up, not something to slip into the port.

## SHIP-PREVIEW — STRIP IT, DO NOT TOGGLE IT

The production document should *be* the shipped state, not a runtime toggle set to it.
Remove the bench toolbar, both preview buttons, the `body[data-ship]` code, wrong-origin
dev warnings, hidden flags, placeholder notes and internal commentary.

> "Do not merely set `data-ship="1"` and leave all internal material in the returned
> HTML. CSS-hidden text still ships, can be inspected and may be processed by crawlers
> or assistive technology in unexpected ways."

Procedure: freeze the approved shipped-state screenshot → remove only elements hidden in
that state → **preserve CSS that still affects visible geometry** → preserve current top
spacing and computed layout → compare sanitized artifact against the frozen render →
defer unused-CSS cleanup until parity is proven. `main{padding-top:44px}` survives
independently of the toolbar; removing the toolbar does not authorize "correcting" it.

## ROUTING REFINEMENT — do not duplicate role logic

- Middleware rewrites `/` to the raw handler **only when `user` is null**.
- Authenticated `/` continues to `app/page.tsx`, which keeps its existing staff/buyer/
  artist redirects (`app/page.tsx:18-26`).

This avoids two implementations of role precedence, and — the easily missed part —
preserves the collaborator-claim completion that currently runs for authenticated
non-auth requests at `middleware.ts:156-180`. An early authenticated redirect inserted
above that block would silently skip the side effect.

## OTHER PUBLIC-ROOT CONCERNS

- **Canonical hostname.** Application logic uses `https://funun.studio`; the live host is
  `www.funun.studio`. Pick one, permanently redirect the other, do not publish
  conflicting canonical/OG/origin values.
- **Base URL.** The rewrite displays at `/`, so relative URLs resolve from the public
  root, not the handler path. Verify every asset and link in the browser's final URL
  context.
- **Security headers.** Verify the *final* response for CSP with matching nonce,
  `X-Content-Type-Options`, Referrer-Policy, Permissions-Policy, HSTS,
  `frame-ancestors`, and no reusable disclosure of `x-nonce`.
- **Nonce replacement.** Unique literal placeholder, assert the replacement count, fail
  closed on missing header / remaining placeholder / unnonced script / wrong count. **Do
  not parse and reserialize the document** — a serializer can itself introduce drift.
- **Performance.** Measure TTFB, LCP, CLS, INP, image bytes, main-thread time, and the
  cost of eagerly loading the sphere portraits. Measurement is safe; silent
  recompression, lazy-loading changes and animation simplification are not.
- **Accessibility.** Pixel parity does not prove it. Any remediation that changes the
  signed-off design is a documented exception, not a smuggled edit.
- **Launch gates ≠ technical exactness.** The artifact still warns about placeholder
  testimonials, dead social/contact destinations and `href="#"` controls. The page can
  be technically exact and still not ready to expose at `/`.

---

## VERIFICATION OF CODEX'S CLAIMS (by Claude, 2026-09-30)

Every checkable claim was tested against source. **All held.**

| Claim | Result |
|---|---|
| Nonced inline scripts are allowed; only nonce-less are blocked | **TRUE** — `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'`. Claude had told the owner the inline JS "will not execute". That was wrong. |
| `middleware.ts` forwards the nonce as `x-nonce` | **TRUE** — `middleware.ts:44` |
| Duplicate `<main>` at 881-884 | **TRUE** — two opening tags, one closing. Fixed 2026-09-30. |
| `outputFileTracingIncludes` already ships runtime-read repo files | **TRUE** — `next.config.mjs:37-51` |
| Collaborator-claim side effect for authenticated non-auth requests | **TRUE** — `if (user && !isAuthRoute)` fires claim completion. An early authenticated redirect would skip it. **The most valuable catch in the review.** |
| Canonical host inconsistency | **TRUE** — `https://funun.studio` (no www) in `lib/auth/postSignInPath.ts:22` (`APP_ORIGIN`) and `app/email-preview/page.tsx:10`, while the live host is `www.funun.studio`. Not a live bug in `postSignInPath` (both sides of its same-origin check use the same constant) but a real inconsistency. |
| `main{padding-top:44px}` | **TRUE** — line 48 |
| `data-authopen` present | **TRUE** — 2 occurrences |
| Inventory was stale (2,135 lines, ~43 images) | **TRUE** — because Claude kept editing the file after measuring it. Freeze a revision before implementation. |
