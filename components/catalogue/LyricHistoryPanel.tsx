'use client'

import { useState } from 'react'
import type { LyricBlockSnapshotView } from '@/types/catalogue'

// d9 role mapping + anchored treatment: see LyricCommentsPanel.tsx's header
// (42-25). The current-version and each snapshot card use the plain
// surface/hairline/small-square-radius anchored treatment rather than an
// accent tint; "Restore this version" is the primary action in that row
// and takes ink inversion, matching the room's other primary actions.

export type LyricHistoryPanelProps = {
  label: string
  currentText: string
  snapshots: LyricBlockSnapshotView[]
  loading: boolean
  error: string | null
  restoringId: string | null
  onRestore: (snapshotId: string) => void
  onClose: () => void
}

function formatDate(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Time unavailable'
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date)
}

function snapshotContext(snapshot: LyricBlockSnapshotView): string {
  return snapshot.reason === 'before_restore'
    ? `Saved before ${snapshot.actorName} restored an earlier version`
    : `Saved before ${snapshot.actorName} edited this section`
}

function LyricText({ text }: { text: string }) {
  return text.length > 0 ? (
    <p className="whitespace-pre-wrap text-[12px] leading-6 text-d9mu">{text}</p>
  ) : (
    <p className="text-[12px] italic text-d9mu">Blank section</p>
  )
}

export function LyricHistoryPanel({
  label,
  currentText,
  snapshots,
  loading,
  error,
  restoringId,
  onRestore,
  onClose,
}: LyricHistoryPanelProps) {
  const [confirmingId, setConfirmingId] = useState<string | null>(null)

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="lyric-history-title"
      className="max-h-full w-full max-w-[640px] overflow-y-auto rounded-[14px] border border-d9hair bg-d9bg p-5 shadow-2xl"
    >
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[.16em] text-d9mu">Recovery history</p>
          <h2 id="lyric-history-title" className="mt-1 text-[20px] font-bold text-d9ink">
            {label}
          </h2>
          <p className="mt-1 max-w-[520px] text-[11px] leading-5 text-d9mu">
            A recovery point is saved when a writer begins changing this section—not for every keystroke.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          disabled={restoringId !== null}
          aria-label="Close lyric history"
          className="text-[16px] text-d9mu hover:text-d9ink disabled:opacity-40"
        >
          ✕
        </button>
      </div>

      <div className="mt-4 rounded-[4px] border border-d9hair bg-d9sf p-4">
        <p className="mb-2 text-[10px] font-semibold uppercase tracking-[.12em] text-d9mu">Current version</p>
        <LyricText text={currentText} />
      </div>

      {error && (
        <p role="alert" className="mt-4 rounded-[9px] border border-rose-300/20 bg-rose-300/[.06] px-3 py-2 text-[11px] text-rose-200">
          {error}
        </p>
      )}

      <div className="mt-5 space-y-3">
        {loading ? (
          <p className="text-[12px] text-d9mu">Loading recovery points…</p>
        ) : snapshots.length === 0 ? (
          <div className="rounded-[4px] border border-d9hair bg-d9sf px-4 py-4">
            <p className="text-[12px] font-semibold text-d9ink">No earlier version yet</p>
            <p className="mt-1 text-[11px] leading-5 text-d9mu">
              The first recovery point appears after this section is changed and saved.
            </p>
          </div>
        ) : (
          snapshots.map(snapshot => {
            const confirming = confirmingId === snapshot.id
            const restoring = restoringId === snapshot.id
            return (
              <div key={snapshot.id} className="rounded-[4px] border border-d9hair bg-d9sf p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-semibold text-d9ink">{snapshotContext(snapshot)}</p>
                    <p className="mt-0.5 text-[10px] text-d9mu">{formatDate(snapshot.created_at)}</p>
                  </div>
                  {!confirming ? (
                    <button
                      type="button"
                      onClick={() => setConfirmingId(snapshot.id)}
                      disabled={restoringId !== null}
                      className="rounded-[8px] border border-d9hair px-3 py-1.5 text-[11px] font-semibold text-d9mu hover:border-d9ink hover:text-d9ink disabled:opacity-50"
                    >
                      Review restore
                    </button>
                  ) : (
                    <div className="flex flex-wrap items-center justify-end gap-2">
                      <span className="text-[10px] text-d9mu">Current words stay recoverable.</span>
                      <button
                        type="button"
                        onClick={() => onRestore(snapshot.id)}
                        disabled={restoring}
                        className="rounded-[8px] bg-d9ink px-3 py-1.5 text-[11px] font-semibold text-d9bg disabled:opacity-50"
                      >
                        {restoring ? 'Restoring…' : 'Restore this version'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmingId(null)}
                        disabled={restoring}
                        className="text-[10px] text-d9mu hover:text-d9ink disabled:opacity-50"
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                </div>
                <div className="mt-3 border-t border-d9hair pt-3">
                  <LyricText text={snapshot.text} />
                </div>
              </div>
            )
          })
        )}
      </div>
    </div>
  )
}
