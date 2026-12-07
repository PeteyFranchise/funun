// ─── Take browser — pure partition/sort/filter/search for the Takes tab ────
//
// Every input here already reaches the client on `VersionCardData`
// (`components/catalogue/WorkPage.tsx:105-124`). There is no new server
// work for sort, filter, or search — this module is pure and I/O-free.
//
// Label-integrity table (label-integrity-funun) — one row per label a
// caller renders from this module, stating what the label must actually
// be and the trap it exists to avoid:
//
// | Label        | What it actually is                                      | The trap it avoids |
// |--------------|-----------------------------------------------------------|---------------------|
// | Recent       | The non-working active takes, sorted by createdAt desc    | Folding the working take back into the list (even as its first row) makes "Recent" false the moment that row is no longer the most recent — it would be pinned, not sorted (D-12). |
// | Starred      | The keeper subset of the non-working active takes, same sort | "Starred" must mean the shared `is_keeper` fact (D-10), not a per-viewer favorite the row cannot carry twice. |
// | Source chips | The stored `source` enum's three values, verbatim         | Inventing a fourth chip for a value the enum does not carry would silently stop matching real data if that value ever showed up; a filter call for an unknown value throws instead of returning an empty, misleading result. |
// | Archived     | Takes with `archivedAt != null`, excluded from every view here | `VersionsList` already splits active/archived upstream; this module must not re-admit an archived take into Recent, Starred, a source chip, a search result, or a day group just because it matches that view's own predicate. |
//
// Naming (D-32): the column is `is_keeper`; the UI word is "Starred". This
// module's input field is named `isKeeper`, after the column; the view it
// feeds is `starredTakes`, named for the UI it renders. Keep that split —
// a later reader must not assume `isKeeper` and "Starred" are two
// different facts, nor rename one to match the other.
//
// Deliberately not built on the existing "working take first" helper
// (`lib/catalogue/take-workflow.ts:40`). That helper returns
// `[working, ...rest]` — the working take as the first row of the same
// list — which is exactly the shape D-12 forbids. That helper and its
// tests are left untouched; it is still correct for the old flat list
// until that list is retired.

export type TakeSource = 'hum' | 'upload' | 'recording'

const TAKE_SOURCES: readonly TakeSource[] = ['hum', 'upload', 'recording']

export type TakeBrowserItem = {
  id: string
  label?: string | null
  createdAt: string
  archivedAt?: string | null
  source?: TakeSource
  /** The shared `is_keeper` fact (D-10, D-32) — never a per-viewer favorite. */
  isKeeper?: boolean
}

export type PartitionedTakes<T> = {
  /** The room's current working take, outside the list. Null if there is
   * none, or the saved working id no longer names an active take. */
  working: T | null
  list: T[]
}

export type TakeDayGroup<T> = {
  /** Calendar day in the viewer-locale-independent `YYYY-MM-DD` form, taken
   * verbatim from the ISO 8601 `createdAt` prefix. */
  day: string
  takes: T[]
}

function isActive<T extends TakeBrowserItem>(take: T): boolean {
  return !take.archivedAt
}

function byCreatedAtDesc<T extends TakeBrowserItem>(a: T, b: T): number {
  return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
}

/**
 * Splits active takes into the room's working take (outside any list) and
 * the remaining active takes. An archived take is never the working take —
 * mirrors the same precondition the existing helper already encodes
 * (`lib/catalogue/take-workflow.ts:42`: `take.id === workingVersionId && !take.archivedAt`) —
 * so a stale working id pointing at an archived take yields `working: null`,
 * not a phantom working slot.
 */
export function partitionTakes<T extends TakeBrowserItem>(
  takes: T[],
  workingVersionId: string | null
): PartitionedTakes<T> {
  const active = takes.filter(isActive)
  if (!workingVersionId) return { working: null, list: active }
  const working = active.find(take => take.id === workingVersionId) ?? null
  const list = working ? active.filter(take => take.id !== working.id) : active
  return { working, list }
}

/** The non-working active takes, sorted by creation time descending (D-12). */
export function recentTakes<T extends TakeBrowserItem>(
  takes: T[],
  workingVersionId: string | null
): T[] {
  return partitionTakes(takes, workingVersionId).list.slice().sort(byCreatedAtDesc)
}

/** The keeper subset of the non-working active takes, same sort as Recent (D-10). */
export function starredTakes<T extends TakeBrowserItem>(
  takes: T[],
  workingVersionId: string | null
): T[] {
  return recentTakes(takes, workingVersionId).filter(take => take.isKeeper === true)
}

/**
 * Filters active takes to one stored source value. A value outside the
 * stored enum's three members throws rather than silently returning an
 * empty, misleading result.
 */
export function filterBySource<T extends TakeBrowserItem>(takes: T[], source: TakeSource): T[] {
  if (!TAKE_SOURCES.includes(source)) {
    throw new Error(`Unknown take source: ${String(source)}`)
  }
  return takes.filter(isActive).filter(take => take.source === source)
}

/**
 * Case-insensitive substring match over the take label among active takes.
 * A null label is excluded from a non-empty search rather than throwing.
 */
export function searchByLabel<T extends TakeBrowserItem>(takes: T[], query: string): T[] {
  const active = takes.filter(isActive)
  const needle = query.trim().toLowerCase()
  if (!needle) return active
  return active.filter(take => (take.label ?? '').toLowerCase().includes(needle))
}

/**
 * Buckets active takes by calendar day (the `YYYY-MM-DD` prefix of the
 * stored ISO 8601 `createdAt`, so the grouping is locale-independent) and
 * preserves the input's within-group order — callers pass an already
 * sorted list (e.g. the output of `recentTakes`) when order matters.
 */
export function groupTakesByDay<T extends TakeBrowserItem>(takes: T[]): TakeDayGroup<T>[] {
  const groups = new Map<string, T[]>()
  for (const take of takes.filter(isActive)) {
    const day = take.createdAt.slice(0, 10)
    const bucket = groups.get(day)
    if (bucket) bucket.push(take)
    else groups.set(day, [take])
  }
  return Array.from(groups.entries()).map(([day, dayTakes]) => ({ day, takes: dayTakes }))
}
