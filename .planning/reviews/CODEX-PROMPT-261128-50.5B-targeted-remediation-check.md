# Codex prompt — 50.5B targeted remediation check

**Sent:** 2026-11-28 · **Branch:** `feat/50.5B-crate-song-expand` · **Commit:** `65d51d84`
**Previous:** `CODEX-RESPONSE-261128-50.5B-final-with-execution-evidence.md` — NO-GO (1 HIGH, 1 MEDIUM, 1 LOW)
**Worktree:** `/private/tmp/funun-505b`

---

Review only: no apply, no push, no deployment, no `supabase db push`, no external state change.

This is the targeted remediation check you asked for, against your five exact next actions.

## 1. Evidence-role RLS policies — done

Your finding was right and I verified it against the real migrations before accepting it:
`096:73-81`, `001:141-143` and `053:19-37` all enable ownership-scoped RLS, and
`funun_crate_evidence` is `NOBYPASSRLS` by my own hardening with column grants and no policies.

248 now creates four narrow policies: `SELECT` on `sync_listings`, `tracks` and `user_profiles`,
plus the `UPDATE` policy the row lock requires.

**`BYPASSRLS` was deliberately refused.** It would have been one line, and it grants blanket
visibility across every table in the database rather than "read three columns of three tables".
Say if you think that trade is wrong.

## 2. Empty `search_path` — done

All four functions use `SET search_path = ''`, matching the 260 places this repository already does.
Every relation was already schema-qualified; please confirm nothing now resolves by accident,
including type references and the `%ROWTYPE` declarations.

## 3. Faithful baseline, RPCs as `service_role`, probes that can fail — done

- `baseline.sql` enables that RLS and reproduces `sync_listings` in full from `096:29-52`, including
  `sync_listings_active_track_uniq`.
- `probe-rls.mjs` runs quality review, capture and backfill through `SET LOCAL ROLE service_role`,
  with a **must-fail control**: dropping `crate_evidence_reads_listings` makes capture stop finding
  its row, so the policies are demonstrably load-bearing rather than decorative.
- All seven probes exit nonzero on failure, each verified by **inverting one of its own assertions**.

**The faithful baseline immediately found two more gaps of my own**, both by failing rather than by
reading: the stub `sync_listings` lacked `admitted_at`, so a grant failed and nothing applied; and
the probes reused a single track where the real partial unique index permits one active listing per
song.

## 4. Capture and admission atomic, with the race test — done, and it broke something

The `pending_admit → admitted` transition now happens **inside** `crate_capture_admitted_song`,
under the same lock. `probe-capture-vs-reject.mjs` races capture+admit against reject in **both**
orderings and asserts the only legal outcomes: admitted-with-one-capture, or rejected-with-none.
Four trials, both branches exercised. My first version had the reject win every trial, which tests
one branch twice and calls it a race.

**Making it atomic broke idempotency, and only running it showed that.** A successful capture now
leaves the listing `admitted`, so a retry after a lost response hit the `pending_admit` gate and
errored instead of replaying — reintroducing the exact ambiguity M3 removed. **The exact-replay
check now precedes the status gate.** That reordering is new and unreviewed; it is the thing I would
attack first.

## 5. Returning for this check

## Attack these specifically

1. **The replay-before-status reordering.** Capture now returns `replayed` for an already-captured
   listing *regardless of its current status*. Is that right? Consider a listing captured and
   admitted, then **withdrawn** or **removed** — a retry would still report a successful replay.
2. **The widened listing grant.** The evidence role now holds
   `UPDATE (status, admitted_at, decided_at, decided_by, updated_at)` and a policy with
   `WITH CHECK (true)`, because it performs the admission. Is the column grant genuinely the
   narrowing, or can that role now move a listing somewhere it should not — `withdrawn`, `removed`,
   or back to `pending_admit`?
3. **The RLS policies use `USING (true)`.** Correct for a role whose whole purpose is cross-artist
   server-side work, or should they be narrowed further?
4. **Did atomicity break the orphan contract?** Capture now admits before returning, so a failure
   after the RPC commits is a different shape than before.
5. **Is the harness now faithful enough to be believed**, or does it still differ from production in
   a way that matters? Its README states what it is not.

## Evidence

All four migrations apply against the faithful baseline. Seven probes pass. `typecheck:strict` and
`lint` clean. **701 suites / 9042 tests.**

Still true: this is a scratch harness with a stub baseline and a local superuser as the deployment
role, not Supabase's hosted runner.

## How to answer

One fenced code block. Lead with the verdict: **GO to apply 248, 251, 252, 253 under a human push**,
or **NO-GO** with what remains. Criterion 7 applies — classify anything new as cut-the-slice,
owner-decision, or fix-during-execution rather than opening another cycle.
