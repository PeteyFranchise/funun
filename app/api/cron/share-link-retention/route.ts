import { NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

const BATCH_SIZE = 10_000
const MAX_BATCHES = 10

// ─── One combined retention job for H3's take-share rails (42-14 Task 3) ─
// `vercel.json` already carries eight cron entries, one of them running
// every minute, and `42-RESEARCH.md` Pitfall 11 records the account's cron
// budget as unverified — so this plan adds exactly ONE entry, calling two
// RPCs, rather than two new entries.
//
// CRON ORDER IS LOAD-BEARING, not stylistic (263's own header comment): a
// parent link is deletable only once it has no remaining opens, so this
// route prunes opens FIRST, then parents. Running it the other way around
// cannot corrupt anything — it only wastes a pass, because `NOT EXISTS`
// in the parent prune would simply leave that parent for the next
// invocation.
//
// NEITHER call supplies or reimplements a cutoff. The single EXECUTABLE
// retention period in this database lives in
// `prune_work_version_share_link_opens()` (migration 261); the parent
// prune (migration 263) deliberately carries no interval and depends on
// the opens prune instead. A second copy of the number here could drift
// from the migration, and that drift would silently SHORTEN the audit
// window rather than fail loudly — so this route never names the period
// at all. If this route ever needs to mention it, point at the migration.
//
// `CRON_SECRET` already exists — five live cron routes require it — so no
// new secret is needed and the Dashlane note does not change.

type PruneRpcName = 'prune_work_version_share_link_opens' | 'prune_work_version_share_links'

type PruneResult = { deleted: number; activated: boolean }

/**
 * Bounded batch loop over one prune RPC, modelled on
 * `app/api/cron/cleanup-rate-limits/route.ts:4-30`: one call cannot lock
 * an unbounded table, because each call deletes at most `BATCH_SIZE` rows
 * and the loop stops the moment a batch comes back smaller than that.
 *
 * Also copies the branch from
 * `app/api/cron/auth-diagnostics-retention/route.ts:12-20`: a missing
 * function (PostgREST's `PGRST202`) is treated as "not yet activated"
 * rather than a failure, so an application deploy may precede the
 * human-gated migration that creates it — every migration in Phase 42 is
 * human-gated, and without this branch the first deploy after this plan
 * would page on a 500 from a scheduled job.
 */
async function pruneInBatches(
  service: ReturnType<typeof createServiceClient>,
  rpcName: PruneRpcName
): Promise<PruneResult> {
  let deleted = 0
  let batches = 0

  while (batches < MAX_BATCHES) {
    const { data, error } = await service.rpc(rpcName, { p_batch_size: BATCH_SIZE })
    if (error) {
      if (error.code === 'PGRST202') return { deleted, activated: false }
      throw error
    }

    const batchDeleted = typeof data === 'number' ? data : 0
    deleted += batchDeleted
    batches += 1
    if (batchDeleted < BATCH_SIZE) break
  }

  return { deleted, activated: true }
}

export async function GET(request: Request) {
  const authHeader = request.headers.get('authorization')
  if (!process.env.CRON_SECRET || authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return new NextResponse('Unauthorized', { status: 401 })
  }

  const service = createServiceClient()

  try {
    // Opens first, parents second — load-bearing (see header comment).
    const opens = await pruneInBatches(service, 'prune_work_version_share_link_opens')
    const parents = await pruneInBatches(service, 'prune_work_version_share_links')

    return NextResponse.json({ ok: true, opens, parents })
  } catch {
    return NextResponse.json({ error: 'Share link retention failed' }, { status: 500 })
  }
}
