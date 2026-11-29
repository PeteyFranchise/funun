# CODEX PROMPT — 260930 — porting the marketing page to the `/` route

Paste everything in the fenced block below into Codex.

---

````text
You are reviewing an implementation decision for Funūn, a rights-management product for
independent musicians. I want your opinion on HOW to ship an existing marketing page,
not on its content.

Return your answer as ONE copy-paste-ready fenced markdown block so it can be saved
verbatim into the repo.

## THE REQUIREMENT — READ THIS BEFORE THE OPTIONS

**The shipped page must be an exact replica of the page as it renders today.** Not
"close", not "in the spirit of". The product owner has been iterating on this design
and copy line by line across several sessions, has signed it off as it stands, and
expects to see the same page on the live site.

Treat visual and textual fidelity as a HARD REQUIREMENT that any recommendation must
satisfy, not as one desirable quality to be traded against code cleanliness. If you
believe a cleaner long-term codebase is worth some fidelity risk, argue for it
explicitly rather than assuming the trade is acceptable — and say what fidelity risk
you are asking the owner to accept.

## THE SITUATION, WITH VERIFIED FACTS

A marketing page exists as a single hand-written file, `private/bench/marketing.html`
(gitignored bench directory, never deployed). Measured today:

- 2,129 lines total: 775 lines of CSS in one `<style>`, 917 lines of vanilla JS in
  `<script>` blocks, the rest markup.
- 40 unique image references.
- ~14 JS-driven interactive pieces: a draggable 3D collaborator sphere, a differentiator
  carousel with tabs, a FAQ accordion, an animated nav cursor, a pricing monthly/annual
  toggle, a footer feature popover, a "welcome back" sign-in panel with its own form,
  and a ship-preview toggle that hides bench-only chrome.
- The copy has been edited line by line by the product owner over several sessions.
  Many lines are claim-bearing (what the product does, what it does not do, pricing).

The live site `www.funun.studio` is served by Vercel running the Next.js 15 App Router
app in the same repo (verified: DNS CNAMEs to vercel-dns, response headers show
`server: Vercel`, `x-powered-by: Next.js`).

Today `/` is `app/page.tsx`, a server component that redirects: logged-out visitors to
`/signin`, staff to STAFF_HOME, buyers to BUYER_HOME, artists to `/dashboard`. So a
visitor who types the domain gets a login form and no explanation of the product.
`/` is NOT in middleware's `isProtected` list, so the redirect is the page's own doing.

HARD CONSTRAINT, verified in `middleware.ts`: the Content-Security-Policy is
`script-src 'self' 'nonce-<per-request>' 'strict-dynamic'` and
`style-src 'self' 'unsafe-inline'`. Inline STYLES are permitted. Inline SCRIPTS are NOT
— so the 917 lines of inline JS will not execute if the HTML is pasted in unchanged.

Stack: Next.js 15.5, React 18.3, TypeScript strict, Tailwind CSS 3.4 (with house design
tokens in `tailwind.config.ts`), Supabase. There is NO shadcn/ui, no Radix, no
class-variance-authority, no lucide-react, no clsx, no tailwind-merge. Jest is present;
there is NO jsdom, so component tests cannot observe interaction state.

## AN EXISTING DOCTRINE THAT MAY BEAR ON THIS

A previous Codex review, `CODEX-RESPONSE-260926-marketing-page-editor-doctrine.md`,
established governance for marketing copy. It includes:

> "Allow the assistant to insert approved claim blocks or approved variants. Do not
> allow it to rewrite locked claim text freely."

I read that as an argument against any approach that re-types owner-approved,
claim-bearing copy. Tell me if you think that reading is wrong or overextended.

## THE THREE OPTIONS

**Option 1 — Extract, don't rewrite.** CSS moves to a stylesheet; the JS moves to a
file loaded with the CSP nonce; the markup is converted to JSX. Design and copy survive
essentially byte-for-byte. Main risk is the mechanical HTML→JSX conversion of ~400 lines
of markup, and the JS being written against `document.getElementById` rather than React
refs.

**Option 2 — Full React rewrite.** Rebuild as React components using Tailwind and the
house tokens. Cleanest long-term codebase, consistent with the rest of the app, but it
re-types every line of copy.

**Option 3 — Static file outside the app.** Serve the HTML from `public/` with a
rewrite. Fastest. But it sits outside the app: no server-side role routing on `/`, no
shared layout or fonts, and a second rendering path to maintain.

## WHAT I WANT FROM YOU

1. **Which option, and why.** Be decisive. If you think the framing is wrong or there is
   a fourth option I have not considered, say so.

2. **If a rewrite (option 2) were chosen, can drift actually be ELIMINATED** — not
   merely reduced? I mean drift in BOTH senses, and I care about both:
   - **Design drift** — spacing, type scale, colour, animation timing, hover and focus
     states, responsive breakpoints, z-order. 775 lines of hand-tuned CSS.
   - **Copy drift** — claim-bearing text retyped and subtly altered.

   My position is that drift can only be bounded, never eliminated, and only at extra
   cost: extract strings to a data module and import them rather than retype;
   screenshot-diff against the current render at several widths; assert each claim
   string appears in the output. That makes option 2 strictly MORE expensive than
   option 1, not less. Is that right? Is there a technique that genuinely eliminates
   drift that I am missing? If your answer is "a careful engineer will get it right",
   say so plainly so the owner can weigh that against a mechanical extraction that
   cannot drift by construction.

3. **The vanilla JS.** Is moving 917 lines of `getElementById` DOM code into a
   nonce-loaded script alongside React-rendered markup a defensible interim, or a trap?
   Specifically: React owning the DOM while a separate script mutates it. If it is a
   trap, what is the minimum that must become React, and what can stay imperative?

4. **The sign-in section.** The marketing page has a "Welcome back" panel with its own
   credential form. The app already has `/signin`. Options: (a) keep the design but link
   into `/signin`, (b) wire the embedded form up for real, (c) drop the section. I lean
   (a) — one auth surface, no second live credential form, and nothing on the page that
   looks like it takes a password but does not. Do you agree?

5. **Anything about making `/` public that I have not asked.** For instance: the page
   must still route logged-in staff, buyers and artists to their own homes; SEO and
   metadata; whether the ship-preview mechanism (a `body[data-ship]` attribute that
   hides bench-only chrome) should survive into production or be stripped at port time.

Be direct about anything you think is a mistake, including in my framing. If you cannot
verify something from what I have given you, say so rather than assuming.
````
