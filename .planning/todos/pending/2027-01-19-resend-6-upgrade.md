# Resend 4 -> 6 upgrade (deferral expires 2027-01-19)

**Created:** 2026-12-22
**Due:** 2027-01-19 — the date two `audit:gate` deferrals stop suppressing
**Status:** pending
**Owner decision required at expiry:** yes (renewal is not a date edit)

## Why this exists

On 2026-12-22 `npm run audit:gate` was red repo-wide with ten FAIL lines, blocking
every PR. Two of the three advisory groups were patched through `overrides`
(`es-toolkit` 1.52.0 -> 1.53.1, `fast-uri` 3.1.8 -> 3.1.9, commit `46130c0f`). The
third was the `domutils` chain:

```
resend@4.8.0 -> @react-email/render -> html-to-text -> htmlparser2 -> domutils <= 4.0.2
```

npm's only offered fix is `resend@6.51.0` — two major versions on the live
transactional-email path, in a repository that has already had an email-delivery
incident (invites silently failing; root cause was an API key pasted into
`RESEND_FROM_EMAIL` in Vercel). Taking `--force` during an unrelated CI incident
would have added more operational risk than it removed.

So the two advisories were deferred until **2027-01-19** on a reachability premise,
and this file tracks the upgrade that is supposed to make the deferral unnecessary.

**The ruling that authorized this:**
`.planning/reviews/CODEX-PROMPT-261222-audit-gate-resend-chain.md` — the prompt half
carries the reachability analysis, the response half carries the decision, the exact
deferral reason text and the gate-hardening list.

## Where the deferral lives

- `scripts/audit-gate.ts` — `AUDIT_DEFERRALS`, the two entries
  (`GHSA-42H4-GPJH-8XHF`, `GHSA-67QX-9G9R-35QR`, both `package: "domutils"`), with
  the renewal conditions recorded in a comment beside them.
- `scripts/resend-reachability-guard.ts` — the five enforced premises that keep the
  deferral's own justification falsifiable. `REVIEWED_RESEND_VERSION` is pinned to
  `4.8.0` there; **bumping resend without editing that constant fails the gate on
  purpose**, because the analysis is version-specific.
- `scripts/audit-gate.test.ts`, `scripts/resend-reachability-guard.test.ts` — the
  must-fail partners for each premise.

## The reachability premise, stated plainly

The advisories are denial of service in `domutils` (`removeSubsets()` burning CPU on
deeply nested documents; `getFeed()` multiplying media objects). Funūn does not
reach them: `resend@4.8.0` imports `@react-email/render` only inside
`if (payload.react)` / `if (email.react)` — verified by hand in **both** builds,
`dist/index.js:191,224,474` and `dist/index.mjs:158,191,441`, covering single sends,
batch sends and broadcasts — and `lib/email/index.ts` builds a raw `html`/optional
`text` payload from an allowlist and never sets `react`.

Note what the premise is **not**: it is not "our templates, so the input is not
attacker-controlled." That reasoning was considered and rejected as false — several
emails do interpolate user- and AI-authored content (`app/api/tools/pitchplug/send/route.ts`
passes `bodyToHtml(b.body)`; split-sheet approval emails interpolate names and
titles). The premise is unreachability of the parser, nothing weaker.

## Completion conditions — ALL of these, or the gate goes red

- [ ] resend upgraded to a non-vulnerable version (npm currently recommends `6.51.0`)
- [ ] the `resend -> @react-email/render -> html-to-text -> htmlparser2 -> domutils`
      chain no longer appears in `npm audit`
- [ ] both deferrals removed from `AUDIT_DEFERRALS`
- [ ] `npm run audit:gate` passing with **no deferral for either advisory**
- [ ] wrapper unit tests passing for: HTML, optional `text`, `replyTo`, sender
      override, suppression behaviour, idempotency-key forwarding
- [ ] a real Resend **test-domain delivery** succeeded, and the delivered message's
      HTML / text / from / reply-to behaviour was inspected (not just a 200 from the
      API — running the code is a separate claim from the answer being right)
- [ ] at least one webhook delivery or webhook regression test confirming the SDK
      upgrade did not disturb existing event handling
      (`app/api/webhooks/resend/route.ts`, `lib/webhooks/resend-verify.ts`)
- [ ] `REVIEWED_RESEND_VERSION` in `scripts/resend-reachability-guard.ts` updated or
      the guard retired along with the deferrals

## If the work is incomplete on 2027-01-19

The gate goes red. **That is the mechanism working, not a bug.** Renewal requires a
fresh reachability review against whatever version is then locked, plus an explicit
owner decision. A date-only edit to `expires` is not an acceptable response, and the
reason text says so in its own last sentence.

## Scope notes for whoever picks this up

- `resend` 4 -> 6 is two majors; read the changelog for `emails.send` option
  renames (`replyTo`, `react`), batch/broadcast signatures, and error-shape changes
  before touching `lib/email/index.ts`.
- The wrapper fails open on suppression lookups and no-ops when unconfigured; keep
  both behaviours, they are load-bearing for invites and magic links.
- Do not take `npm audit fix --force`. Move the version deliberately, inspect the
  lockfile diff, and confirm only expected packages moved.
- Production email callers all go through `sendEmail()`; the guard enforces that, so
  the blast radius of the upgrade is one file plus its tests.
