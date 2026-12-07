import type { GuidingLineStep } from '@/lib/catalogue/guiding-line'

// ─── The guiding line — one sentence, or nothing (sketch 005-C) ───────
// DESIGN RULE, VERBATIM FROM THE SKETCH/lib/catalogue/guiding-line.ts:
// the line rotates through the song's single most important next step,
// never stacks, and is absent when nothing is needed. This component
// renders exactly what `resolveGuidingLine()` (plan 03) returned.
//
// The prop is a single `GuidingLineStep | null` — deliberately, never an
// array. A component whose prop type admitted a list would eventually be
// handed one, and the "never a stack" rule would degrade from structural
// to a convention someone could quietly violate. See
// GuidingLine.test.tsx for the type-level assertion that a stack cannot
// even be constructed here.
//
// Dismissal is per-step-per-song and is a courtesy on top of
// resolveGuidingLine()'s own cadence gates (fired-once-per-contributor,
// the doors-only silencer) — this component never decides WHETHER to
// show a step, only HOW. onDismiss just reports the choice upward; the
// parent (plan 12's page) is the one that persists it and recomputes the
// snapshot passed back in on the next render.
//
// d9 ROLE MAPPING (42-24, reusing 42-21's table in TimedTrackPlayer.tsx's
// header): under Decision 3 there are no gradients, app-wide — this row
// previously spent a two-colour gradient wash as its background (the
// predecessor to this comment described it as a deliberate "border tint
// and wash, never the full gradient"; that whole budget is retired now,
// not just the full spend). The row is a plain surface
// (border-d9hair/bg-d9sf) and the step's one action is ink inversion
// (bg-d9ink/text-d9bg) — d9's own primary-button treatment — rather than
// an accent fill. No gradient remains anywhere in this file.

export type GuidingLineProps = {
  step: GuidingLineStep | null
  onDoIt: (step: GuidingLineStep) => void
  onDismiss: (step: GuidingLineStep) => void
}

export function GuidingLine({ step, onDoIt, onDismiss }: GuidingLineProps) {
  // Absent when nothing is needed — not an empty container, not a
  // placeholder. Literally nothing.
  if (!step) return null

  return (
    <div className="relative mt-2 flex flex-col gap-[8px] rounded-[10px] border border-d9hair bg-d9sf px-[14px] py-[13px]">
      <button
        type="button"
        onClick={() => onDismiss(step)}
        aria-label="Dismiss"
        title="Dismiss"
        className="absolute right-[12px] top-[12px] border-0 bg-transparent p-0 text-[12px] text-d9mu hover:text-d9ink"
      >
        ✕
      </button>
      <p className="flex items-center gap-2 pr-6 text-[12.5px] font-bold text-d9ink">
        <span aria-hidden="true">💡</span> {step.headline}
      </p>
      <button
        type="button"
        onClick={() => onDoIt(step)}
        className="self-start rounded-[8px] bg-d9ink px-3 py-1.5 text-[11px] font-bold text-d9bg transition-colors hover:opacity-90"
      >
        {step.actionLabel} →
      </button>
    </div>
  )
}
