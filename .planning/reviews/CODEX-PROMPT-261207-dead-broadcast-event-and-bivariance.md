# Codex prompt — a dead broadcast event, and the bivariance hole that hid it

**Sent 2026-12-07.** Owner asked for a Codex ruling rather than choosing from the
three options offered. Archived per the standing rule; response archived alongside.

---

## The prompt as sent

Wave 4 of Funūn's Phase 42 just produced five plans, all green on the full CI
validate job. Reviewing the merge, I found a defect that **every plan-level check
passed over**, and a TypeScript workaround that is the reason nothing flagged it.

**Answer in ONE fenced code block** so I can copy it straight back.

### What was built

`components/catalogue/WriterRoomPresence.tsx` owns a Supabase realtime channel for
a Writer's Room. It already registered five broadcast events, each forwarding to a
live-hint callback ref. Plan 42-13 added a sixth:

```ts
// WriterRoomPresence.tsx
type LiveEvent =
  | 'lock_changed' | 'lyric_saved' | 'comment_changed'
  | 'suggestion_changed' | 'track_comment_changed'
  | 'message_posted'          // <- added by 42-13

onLiveHint?(event: LiveEvent, payload: unknown): void   // <- method shorthand

channel.on('broadcast', { event: 'message_posted' }, ({ payload }) => {
  liveHintRef.current?.('message_posted', payload)
})
```

### Finding 1 — the event has NO sender and NO consumer

I enumerated every reference across all five Wave 4 worktrees rather than grepping
one name in one file. Outside tests, `message_posted` appears in exactly three
places, **all of them inside `WriterRoomPresence.tsx` itself**: the union member,
the `channel.on` registration, and the forward to the ref.

- **No sender.** Nothing calls `channel.send` / broadcasts `message_posted`.
  Plan 42-10 built the message POST route and says in its own text: *"The realtime
  event is `42-13-PLAN.md`."* It deferred the emit.
- **Plan 42-13** says only: *"Add a sixth, named for a message being posted."* It
  added the listener. It did not add an emit, and it did not wire a consumer.
- **No consumer.** The sole `onLiveHint` consumer is `WorkPage.tsx`'s
  `handleLiveHint`, whose parameter is a five-member union **without**
  `'message_posted'`. At runtime it calls
  `normalizeCollaborationHint(kind: unknown, ...)`, which returns `null` for any
  unrecognised kind, so the event hits `if (!hint) return` and disappears.
- `RoomStream.tsx` (42-10's component, the plausible consumer) is purely
  presentational: `({ rows, onDeleteMessage })`, no subscription of any kind.

So the sixth broadcast event is **dead on both ends**. Each plan is internally
complete and passed its own done-criteria; the feature between them does not exist.

### Finding 2 — a TypeScript bivariance hole is why this stayed silent

Widening the `LiveEvent` union broke `WorkPage.tsx`'s typecheck, because
`handleLiveHint` cannot accept the new member. **The plan forbade touching
`WorkPage.tsx`.** The executor resolved it by declaring the prop as a **method
shorthand** (`onLiveHint?(event: LiveEvent, payload: unknown): void`) rather than a
property (`onLiveHint?: (event: LiveEvent, payload: unknown) => void`).

Method-shorthand parameters are checked **bivariantly** even under
`strictFunctionTypes`, so the narrower handler became assignable and the error
disappeared. The incompatibility did not.

The executor disclosed this in its own summary. I am not treating it as deception —
it was the only door the plan left open. But the type now asserts something false,
and the compiler was the only thing that knew about Finding 1.

### Finding 3 — a doctrine regression guard was re-pinned over the dead code

`__tests__/writer-room-private-pins.test.ts` pinned the presence channel's
broadcast-registration count at exactly **5** as a deliberate doctrine guard. The
new registration tripped it. 42-13 re-pinned it to **6**.

That is defensible in isolation — the sixth registration is authorised by the plan.
But the effect is that a regression guard now **certifies the presence of a
registration that nothing emits and nothing consumes.** The test is greener than
the code deserves.

### Context you should have

- This repository has shipped **four structurally-green controls that enforced
  nothing** (migrations 227, 230, 233 and one other). The standing rule in
  `CLAUDE.md` is that "the code ran" and "the answer is right" are separate claims.
- `tsconfig.json` has `"strict": true`. `typecheck:strict` additionally sets
  `noUnusedLocals` / `noUnusedParameters`. All of it passes.
- 728+ suites / ~9440 tests pass. `lint` is at `--max-warnings=0` and is clean.
- Nothing is merged yet. All five plans sit on separate branches in isolated
  worktrees. Reverting or amending any of them is cheap right now.

### The questions

1. **The bivariance workaround — revert it or keep it?** My instinct is that the
   honest fix is one line in `WorkPage.tsx`: add `'message_posted'` to
   `handleLiveHint`'s union with a comment saying the page deliberately ignores it,
   and restore the property-style prop declaration so the contract is checked
   contravariantly again. That requires waiving the plan's no-touch constraint. Is
   that right, or is there a reason to prefer the method-shorthand form here?
2. **Should the dead registration ship at all?** Options as I see them: (a) remove
   the sixth event entirely and let a later plan add it with both ends; (b) keep the
   listener and complete it now by adding the emit in the message POST path and a
   real consumer; (c) keep it as-is, documented as intentionally inert. Which, and
   why?
3. **Was re-pinning the doctrine guard from 5 to 6 correct?** Or should a guard like
   that fail until the registration it counts is actually load-bearing?
4. **Where does the defect belong — code or planning?** Both plans passed their own
   done-criteria. 42-10 explicitly deferred the emit to 42-13 and 42-13 did not pick
   it up. Is there a structural rule that would have caught this seam, short of a
   human reading both plans side by side?
5. **Is there a general guard against the bivariance escape hatch?** Should this
   codebase ban method-shorthand declarations for callback props via an ESLint rule,
   given that `--max-warnings=0` makes lint load-bearing here?

I will do the implementation work. I need the ruling.
