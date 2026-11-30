# CODEX RESPONSE — 2026-11-30 — which role executes the pre-C2a split-sheet RPCs

Paired with `CODEX-PROMPT-261130-rpc-role-question.md`.

## Ruling: service_role only, SECURITY INVOKER. Migration 237 unchanged.

**And the plan-check's premise was wrong, not the plan's.** It assumed 198 and 251 expose their
RPCs to authenticated browser sessions. Verified before accepting: `198:253-254` reads *"Every RPC
in this file is granted to `service_role` ONLY"*, and `:264` names "Option B (grant to
`authenticated`, bind `p_actor_id` to `auth.uid()`)" as the road deliberately not taken. 251
grants EXECUTE only to `service_role`. And `237:70-72` says the legitimate exits *"run as the
service role and are unaffected by this branch"* — 237 was designed around service-side writes.

So citing 198 was right. Describing it as an authenticated-session pattern was the loose wording
the checker built a CRITICAL on.

## Why INVOKER and not DEFINER

`service_role` already holds the table privileges. A DEFINER would introduce another privileged
owner identity for no gain. 251 is owned by `funun_crate_evidence` only because it writes an
evidence table whose direct writes are revoked; these four write ordinary application tables.

## Why `authenticated` was never viable, which answers the question I was least sure of

**`auth.role()` is not `current_user`.** It reads `request.jwt.claim.role` from the request GUC. A
`SECURITY DEFINER` function changes `current_user` to its owner **without** rewriting that claim —
so an authenticated caller going through a DEFINER RPC still hits 237's `42501`. The owner's
privileges do not help.

And setting `request.jwt.claim.role` inside the RPC would turn a request-identity value into an
internal authorization flag. Ruled out explicitly: *"would make the boundary difficult to reason
about."*

A sound authenticated design does exist — a dedicated `NOLOGIN NOINHERIT NOBYPASSRLS` owner role,
DEFINER functions owned only by it, identity bound to `auth.uid()`, and 237 recognising
`current_user = '<that role>'`, an unforgeable database identity rather than a settable GUC. It is
a different slice, and it does not fit the token-based approval route. `198:328-342` separately
warns never to whitelist `postgres`, since every `postgres`-owned DEFINER would share the
exemption.

## The honesty requirement it imposes on the plan

> "State plainly that this slice fixes transaction atomicity. It does not remove or materially
> narrow service_role's general privilege boundary."

The routes already hold that key. The plan may not imply otherwise.

## Two things it settles for C2a itself, neither previously reasoned about

**C2a's enqueue trigger does not inherit `service_role`'s privileges.** Inside it `current_user`
becomes `funun_crate_evidence`; its reads use that role's grants and RLS treatment, and the outer
request's BYPASSRLS does not rescue a missing grant. 248 already records this for the existing
writers (`248:1237-1244`, `248:1261-1298`). C2a needs explicit SELECT grants and policies on every
legacy producer and linkage table its enqueue function queries.

A nuance worth keeping: `funun_crate_evidence` normally bypasses RLS on tables it **owns** unless
`FORCE ROW LEVEL SECURITY` is set. `NOBYPASSRLS` matters for the legacy tables it does **not** own.

**Trigger ordering is a fact, not a contract.** 237 is BEFORE UPDATE so it always decides first
and a refused write never reaches any AFTER trigger. 079 and C2a are both AFTER and fire
alphabetically by name. Both must work from OLD and NEW independently and tolerate the other
having run first; if either raises, the statement and every earlier trigger effect roll back
together. A genuine ordering dependency would need one dispatcher trigger calling the functions
explicitly — never a name prefix.

## Bottom line, in its words

> "The RPC premise is not wrong. The authenticated-RPC premise in the plan-check is wrong. The
> slice should proceed as an atomicity repair and should make no claim that it removes the
> existing service-role trust boundary."
