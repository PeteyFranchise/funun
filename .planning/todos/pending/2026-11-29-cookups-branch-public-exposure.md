---
created: 2026-11-29T06:50:00-05:00
title: Decide whether the pushed cookups-product-doctrine branch stays public
area: privacy-public-repo
priority: deferred-by-owner
status: OPEN — owner said "leave it for now" on 2026-11-29
---

# The exposure

Branch `cookups-product-doctrine` (`2308d067`) is pushed to the PUBLIC remote. It is
unmerged, has no PR, and no other branch contains it. Four of its nine files exist
nowhere else and are therefore public only because this branch is:

- `.planning/deliberations/cookups-product-doctrine.md`
- `.planning/quick/260926-writers-room-cookup-events/PLAN.md`
- `.planning/quick/260926-writers-room-cookup-events/SUMMARY.md`
- `.planning/todos/pending/2026-09-26-writers-room-cookup-events-and-guest-access.md` (757 lines)

They describe an unshipped product, its monetization model and its acquisition channels.

# Why gitignore did not solve it

`.gitignore:76` withholds the LOCAL copy of the doctrine, which is a different and shorter
document (203 lines against the pushed 347). Ignoring an untracked working file does
nothing about a commit already on the remote.

# What deletion would and would not do

`git push origin --delete cookups-product-doctrine` removes the remote pointer only. The
commit and the local branch stay, byte-identical, and one push restores them. It ends
casual discovery — branch list, browsing, indexing — but it is NOT erasure: the commit
stays fetchable by SHA until GitHub Support garbage-collects the repository, same as the
2026-09-19 film-financing incident.

**Risk to avoid:** `2308d067` is reachable from exactly ONE local branch. Deleting the
remote is safe; deleting the local branch as well would lose the work for good.

# Revisit when

The repo goes private (`2026-09-20-make-repo-private-when-affordable.md`), or Cookups is
announced, or the owner decides the exposure is not worth keeping.
