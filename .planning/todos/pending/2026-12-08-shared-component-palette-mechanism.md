---
created: 2026-12-08T00:00:00-05:00
title: Choose the palette-scope mechanism for shared components that straddle migrated and unmigrated routes
area: token-architecture
priority: blocks-42.2-shared-component-port
status: ready-for-42.2-discussion
depends_on:
  - 42.1-06 (D-8 room-wrapper deletion — this todo is a direct consequence of it)
files:
  - components/ui/LearnWhy.tsx
  - components/collaborators/CollaboratorPicker.tsx
  - components/profile/RightsContractsSections.tsx
  - components/vault/MetadataStudio.tsx
  - app/(artist)/layout.tsx
  - .planning/phases/42.1-the-app-wide-d9-palette-port-and-the-token-architecture-it-n/42.1-ROOM-SURFACE-HANDOFF.md
---

## The decision

42.1 found and bounded this gap (D-7); it does not take the decision, and 42.1-06
explicitly does not recolour either component. 42.2 must pick ONE of the three
mechanisms below before porting `LearnWhy.tsx` or `CollaboratorPicker.tsx`.

## Why this is now live, not merely open

Phase 42 (the room shell) already flagged these two components as shared and
deliberately did not drop them into either wave — the external review was right that a
component spanning migrated and unmigrated routes must be decided rather than assumed.

42.1-06 made the gap sharper. Deleting `.d9-room` removed the only mechanism — dead,
never applied, but the only one — by which a shared component could have taken its
palette from where it renders. `app/(artist)/layout.tsx:138` applies no wrapper at all;
it renders literal utility classes directly on the body div. **After 42.1-06, the
artist surface has no palette-scope mechanism whatsoever.** 42.2 cannot port either
shared component by simply recolouring its literal classes — there is nowhere for a
"warm palette, here" declaration to live yet.

## The callers (enumerated by file, marked migrated or not)

**`components/ui/LearnWhy.tsx`** — one legacy-token consumer (`text-lav`):
- `components/catalogue/HumFirstMoment.tsx` — ROOM (migrated to d9)
- `components/catalogue/WorkHeader.tsx` — ROOM (migrated to d9)
- `components/catalogue/WorkRoster.tsx` — ROOM (migrated to d9)
- `components/profile/RightsContractsSections.tsx` — NOT migrated (legacy palette)

**`components/collaborators/CollaboratorPicker.tsx`** — legacy-token consumer
(`bg-card`, `border-hair`, `border-hairstrong`, `text-lavdim` x4):
- `components/catalogue/WorkRoster.tsx` — ROOM (migrated to d9)
- `components/vault/MetadataStudio.tsx` — NOT migrated (legacy palette)

Both components genuinely straddle: one caller inside the ported room, one caller on
an unmigrated surface. Neither can carry a single hard-coded palette and serve both
correctly.

## The three candidate mechanisms, with costs

| mechanism | what it costs |
|---|---|
| A route-level palette wrapper applied by the layout, with shared components reading namespaced bridge keys (`theme-*`) | One copy of each component; the palette follows the mount point automatically. Reintroduces a wrapper — see the note below on why this is not a reversal of D-8. |
| A palette prop threaded through each shared component, explicit at every call site | No wrapper. But the component then carries two colour sets internally, and every new caller must remember to pass the right one — a silent-omission risk at every future call site. |
| A copy per palette (fork the component) | Rejected on sight: two sources of truth for one control, the exact failure mode D-6 exists to prevent for tokens generally. |

**Recommendation: mechanism A** (route-level wrapper, applied by the layout).

**Why this is not a reversal of D-8.** D-8's objection to `.d9-room` was never "a
wrapper exists" — it was that the wrapper was **never applied anywhere**, which
*"creates a silent requirement that every consumer remember a wrapper."* A wrapper a
layout applies once, for everything beneath it, carries no such requirement: no
consumer has to remember anything, because the mount point decides the palette
automatically. The distinction D-8 cares about is **application**, not the existence
of a wrapper class.

## What 42.2 needs to do with this

1. Pick one of the three mechanisms (or propose a fourth, with its own cost table).
2. If mechanism A: decide what the artist-dark route-level wrapper declares (likely
   the same `theme-*` bridge keys 42.1 already added to `tailwind.config.ts`), and
   where it mounts (`app/(artist)/layout.tsx`, replacing the bare `bg-ink text-white`
   on the body div — or a narrower wrapper around the room/vault subtree only).
3. Port `LearnWhy.tsx` and `CollaboratorPicker.tsx` to read the chosen mechanism's
   names, by complete rendered surface (D-7) — not opportunistically alongside an
   unrelated change.
4. Confirm `RightsContractsSections.tsx` and `MetadataStudio.tsx` (the two unmigrated
   callers) either pick up the new mechanism automatically (mechanism A) or are
   updated in the same change (mechanism B/C).
