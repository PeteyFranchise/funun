// ─── SPLIT_SHEET_RPC_WRITES — the pre-C2a RPC slice's one switch ──────────
// Patterned on lib/deals/buyer-song-unit-withholding.ts's
// BUYER_SONG_UNIT_WRITES_WITHHELD: a single exported boolean, no per-route
// copy, so there is never a state where two of the four split-sheet routes
// (approve, send-for-approval, mint-envelope, void) disagree about which
// transaction shape — today's separate supabase-js calls, or migration
// 255's transactional RPCs — is live for a given request.
//
// Default FALSE. Migration 255 (255_pre_c2a_split_sheet_transactional_rpcs
// .sql) is committed but NOT APPLIED to any database (see
// 50.5-PRE-C2A-RPC-PLAN.md's Task 1 header). A route calling an unapplied
// RPC fails 100% of the time — strictly worse than today's intermittent
// exposure to the races this slice closes. Migration 224 sat CREATED and
// NOT APPLIED since 2026-09-13 for exactly this reason; this flag is how
// Task 2 avoids repeating it.
//
// Flipping this to true is NOT part of Task 2. It is the owner's call,
// made only after migration 255 is applied in the target environment.
export const SPLIT_SHEET_RPC_WRITES = false
