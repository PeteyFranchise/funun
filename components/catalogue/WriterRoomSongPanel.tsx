// ─── The Song tab's panel (D-24) ───────────────────────────────────────
//
// Every other tab in this phase presents real content. This one doesn't
// have any yet — the Song builder itself is designed and parked for
// Phase 44, not this phase. A ghosted or absent tab here would be exactly
// the label-integrity defect `WriterRoomTabs.tsx` has always guarded
// against (its header comment's standing rule: none of the shell's tabs
// may be a placeholder). So the Song tab gets a real panel instead — real
// in the sense that it tells the truth about itself: the builder isn't
// here yet, and it says so plainly rather than rendering nothing or a
// greyed-out stub.
//
// Copy follows the standing voice rule — confident, casual, insider, never
// corporate, no dashes in any user-facing string — and deliberately
// carries no roadmap date, since a date here would go stale the moment a
// phase slips.

export function WriterRoomSongPanel() {
  return (
    <div className="rounded-[11px] border border-d9hair bg-d9sf p-5">
      <p className="text-[13px] font-semibold text-d9ink">The song builder isn&apos;t here yet</p>
      <p className="mt-2 text-[12px] leading-5 text-d9mu">
        This is where the whole song comes together once the structure, the arrangement and the
        final mix all live in one place. It&apos;s being built. Keep writing, keep tracking takes,
        and this tab will catch up to the room.
      </p>
    </div>
  )
}
