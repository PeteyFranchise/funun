---
created: 2026-12-11T00:00:00-05:00
title: Migrate the admin console off the legacy Tailwind palette keys, and own global legacy-definition deletion
area: token-architecture
priority: blocks-global-legacy-definition-deletion
status: ready-for-its-own-phase
depends_on:
  - 42.1 (the canonical theme-* bridge exists for admin to migrate onto)
  - CODEX-RESPONSE-261211-phase-42.2-scope.md (ruled admin out of 42.2 and created this item)
owns:
  - the eventual deletion of the legacy Tailwind palette keys (ink, card, hair, lav)
files:
  - components/admin/ (12 files, named baseline below)
  - components/admin/console-theme.ts
---

## Why this exists as its own item

**Created by the 42.2 scope ruling, which refused to port admin as collateral work
inside an artist phase.** Admin has its own `.fncon` scope, a dark default, a shipped
light option, independent theme behaviour, and real users.

Admin may keep the legacy keys for now, **but not anonymously or indefinitely** — that
is the whole reason this file exists rather than the usages simply remaining.

**This item owns the global legacy-definition deletion.** The legacy Tailwind keys
cannot be deleted while admin reads them, so no artist phase can delete them. 42.2 and
every later artist cluster close on *zero legacy consumers in a claimed reachable
surface*, never on deleting a definition.

## The named baseline, measured 2026-12-11

**39 usages across 12 files.** Recorded by name, not as a count, because a count passes
when one usage is swapped for another — the exact defect 42.1's verification found in
its own token inventory.

| file | usages |
|---|---|
| `components/admin/ChecklistAdmin.tsx` | 8 |
| `components/admin/BuyerOrgsAdmin.tsx` | 6 |
| `components/admin/MembersAdmin.tsx` | 5 |
| `components/admin/CuratorAdmin.tsx` | 4 |
| `components/admin/ReportsAdmin.tsx` | 3 |
| `components/admin/console-theme.ts` | 2 |
| `components/admin/TipsAdmin.tsx` | 2 |
| `components/admin/SyncReadinessWorklist.tsx` | 2 |
| `components/admin/SyncLibraryAdmin.tsx` | 2 |
| `components/admin/PlacementAdmin.tsx` | 2 |
| `components/admin/CapabilityRequestsAdmin.tsx` | 2 |
| `components/admin/GtmMetricsDashboard.tsx` | 1 |

By key: `bg-ink` 14 · `bg-card` 8 · `text-lav` 7 · `border-hair` 6 · `border-lav` 2 ·
`bg-lav` 2.

Reproduce with:

```
grep -rEo "\b(bg|text|border|ring|fill|stroke|from|to|via)-(ink|card|hair|lav)\b" components/admin/ \
  | sed 's/:.*//' | sort | uniq -c | sort -rn
```

**`components/buyer` holds zero**, so buyer is already clean of the legacy keys. Only
admin blocks their deletion.

## What this item must deliver

1. **A no-new-admin-legacy gate.** The baseline above may shrink, never grow. Written as
   a named set so a one-for-one swap fails.
2. **Migration onto the canonical `theme-*` bridge**, the same bridge 42.1 built.
3. **Admin dark AND light regression coverage.** Admin ships a light option to real
   users; a dark-only proof is not sufficient. Both must be measured after compositing,
   in WCAG relative luminance over linearised sRGB — not BT.709 luma, which 42.1 kept
   only as a discriminator.
4. **The legacy key deletion itself**, once the baseline reaches zero and nothing else
   in the repository reads them.

## What this item does NOT own

**The raw root variables.** `var(--ink)` has **1,161** consumers and `var(--border)`
**535**, serving artist, buyer `.fnbl` (light by default, in production) and admin
`.fncon` alike. A root-token edit is a three-surface change and two of those surfaces
ship light mode to real users. Their retirement is a **platform migration**, separate
from and later than this one.

`var(--lav)` 32 · `var(--card)` 4 · `var(--hair)` 1 are small enough to fold in here if
the analysis supports it, but that is a finding to establish, not an assumption to plan
on.

**Standing rule from the ruling:** do not repoint the root variables globally during any
artist route wave.
