---
slug: 261129-amv-client-mutation-visibility
status: complete
date: 2026-11-29
commits: [c46ffd6c, 0e3b70b2, ebf8b8c2]
gate: "step 1 of the C2a pre-254 gate — CLEARED"
---

# Summary

`lib/api/request.ts` ships `apiRequest<T>` with a typed `ApiError`, 11 real defects are fixed, 7
fire-and-forget sites are exempted with reasons, and
`__tests__/client-mutation-error-handling.test.ts` locks the inventory so a new unchecked mutating
fetch fails CI by name.

## My scoping number was wrong, in both directions

I handed the executor "22 unchecked sites", measured with a fixed 700-character window after each
`fetch(`. It re-derived independently and found the window is the wrong instrument:

- **Five were false positives** — `WorkRoster.tsx:233`, `ChangeBroadcastForm.tsx:43`,
  `EntryEditor.tsx:513`, `PlayComposer.tsx:196`, `SimulationCenter.tsx:88`. Each DOES check its
  response, 18 to 24 lines past the fetch, beyond my cutoff. Spot-verified three by hand.
- **One was missed** — `ConversationView.tsx:113`, the same best-effort read-receipt pattern as
  `DockedWidget.tsx:127`, skipped for the same reason: a long inline body pushed the real code
  past the window.

The committed detector walks to the end of the call's **enclosing function body**, stepping back
out through `try`/`catch`/`if`/`for`/`while`/`switch`/`else`/`finally`/`do` blocks that are not
function boundaries. That is the right unit; a character count never was.

**The number that survived is 11 fixed, not 22.** A count I could not reproduce was not a
measurement.

## Fixed

`MetadataStudio.tsx` ×3 — `saveRelease`, `saveTrack`, `saveFieldToProfile`. Plus
`SelectsBuilder.tsx:309,382`, `ContractLocker.tsx:432`, `Endorsements.tsx:60`,
`DistributorPicker.tsx:35`, `DocumentStage.tsx:95`, `RightsStatusPatch.tsx:27`,
`ToolsPanel.tsx:290`.

`saveFieldToProfile` was the worst of them: it ran `setSavedState(... true)` unconditionally after
an unchecked `await`, printing **"Saved"** over a 500, on IPI, PRO and publisher. Those fields
decide who gets paid. It now shows "Saved" only after the write actually happened.

Eight went through `apiRequest`; `SelectsBuilder` and `Endorsements` kept their existing `res.ok`
idiom to match the surrounding file.

## Exempted, declared not skipped

`PresenceTracker.tsx:35`, `ProducerHandoffTimeline.tsx:142`, `ProducerInbox.tsx:107`,
`TimedTrackPlayer.tsx:243`, `DockedWidget.tsx:127`, `ConversationView.tsx:113`,
`SelectsPlayer.tsx:120` — telemetry, heartbeats, read receipts and self-healing. Several were
already commented best-effort at the call site. Each carries a one-line reason in the allowlist.

Forcing error UI onto a presence heartbeat would be worse than leaving it. The point was never
that nothing is exempt; it is that nothing is exempt **silently**.

## Verified by mutation, after commit

Injecting a new unchecked mutating `fetch` into `DistributorPicker.tsx` fails the lock test and
names `components/vault/DistributorPicker.tsx:86` exactly. The test also carries five positive
controls proving the detector discriminates: it flags a truly unchecked call, clears a checked
one, clears a check past a long body, flags a check that sits in a DIFFERENT function, and clears
a check after a `try`/`catch`.

## Gate

`client-mutation-error-handling` 9/9 · `typecheck:strict` clean · `lint` clean at
`--max-warnings=0` · full suite **705 suites / 9099 tests** · `security:migrations:verify` PASS ·
`audit:gate` clean.

`npm audit --omit=dev --audit-level=moderate` still exits non-zero on pre-existing transitive
advisories (katex via mermaid, minimatch via archiver, qs via stripe). `package.json` untouched;
`audit:gate` is the single audit authority per CLAUDE.md.

## Not done

No server route was touched. The four unchecked writes in the split-sheet money path
(`/approve/[token]`, `/void`, `/mint-envelope`, `/send-for-approval`) are steps 4 through 8 of the
gate and are a separate change already in flight.
