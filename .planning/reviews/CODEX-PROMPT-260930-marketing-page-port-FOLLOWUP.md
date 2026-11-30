# CODEX PROMPT — 260930 — follow-up: the answer was truncated

Sent after the raw-document-adapter recommendation. Paste the fenced block below.

---

````text
Your previous answer on the Funūn marketing-page port was cut off mid-sentence. Please
continue it. Do not restate what you already sent — I have it.

Your last complete text was:

  "## OPTION 2 AND WHETHER DRIFT CAN BE ELIMINATED
   [...]
   ### Design drift
   Design drift cannot be eliminated in a Tailwind/React reconstruction.
   Screenshot comparisons sample a finite"

So the design-drift argument stops mid-sentence, and these were never answered:

**(a) Finish the design-drift reasoning.** Specifically: if screenshot comparison only
samples a finite set of states, what is the actual residual risk surface — which states
does it systematically fail to cover? I am thinking of hover and focus states, reduced
motion, scrollbar-driven reflow, font-loading transitions, animation mid-frames, and
breakpoints between the widths sampled. Tell me if that list is wrong or incomplete.

**(b) Question 4, the sign-in panel.** The marketing page carries a "Welcome back"
panel with its own credential form. The app already has `/signin`. Options: (a) keep
the design but link into `/signin`, (b) wire the embedded form up for real, (c) drop
the section. I lean (a) — one auth surface, no second live credential form to keep
secure, and nothing on the page that looks like it takes a password but does not.

Note this now interacts with your chosen architecture: under a raw-document adapter the
page is served outside React, so a working form there would be a hand-rolled credential
form posting to Supabase from a non-React document. Does that change your answer?

**(c) Question 5, anything about making `/` public that I did not ask.** You partly
covered routing. Still open: SEO and metadata for a document served by a Route Handler
rather than a Next page (no Metadata API — what replaces it, and does
`Cache-Control: private, no-store` hurt indexing?); whether the ship-preview mechanism
(a `body[data-ship]` attribute that hides bench-only chrome) should survive into
production or be stripped when the artifact is sanitized; and anything else you think
matters that I have not thought to ask.

## TWO THINGS I VERIFIED SINCE YOUR ANSWER

You were right and I was wrong on the CSP. I had told the owner that the inline scripts
could not run. The policy is `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'`, and
`middleware.ts:44` already forwards the value as an `x-nonce` request header, so a Route
Handler can read it. Confirmed in source.

A sharper consequence neither of us stated: because `strict-dynamic` is present, `'self'`
is IGNORED for `script-src`. So an external `<script src="/marketing.js">` would ALSO be
blocked unless it carried the nonce. Extraction therefore buys nothing on CSP while
still changing execution timing — which strengthens your inline-plus-nonce conclusion.
Please confirm I have that right, or correct it.

Your other corrections also checked out: the duplicate `<main>` at lines 881-884 was
real (two opening tags, one closing — now fixed), `outputFileTracingIncludes` exists and
already ships runtime-read repository files, and my line and image counts were stale
because I had been editing the file after taking them.

Return your answer as ONE copy-paste-ready fenced markdown block. Be direct about
anything you think is a mistake, including in my framing, and say so rather than
assuming if you cannot verify something from what I have given you.
````
