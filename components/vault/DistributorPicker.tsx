'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { apiResponse } from '@/lib/api/request'

// Common independent distributors. "Other" covers anything not listed.
const DISTRIBUTORS = [
  'DistroKid',
  'TuneCore',
  'CD Baby',
  'UnitedMasters',
  'Amuse',
  'Symphonic',
  'AWAL',
  'Ditto Music',
  'Stem',
  'Other',
]

export function DistributorPicker({
  projectId,
  initial,
}: {
  projectId: string
  initial: string | null
}) {
  const router = useRouter()
  const [value, setValue] = useState(initial ?? '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function save(next: string) {
    const previous = value
    setValue(next)
    setSaving(true)
    setError(null)
    try {
      await apiResponse(
        fetch(`/api/vault/${encodeURIComponent(projectId)}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ distributor: next || null }),
        }),
        'Not saved. Try again.'
      )
      router.refresh() // re-pull the recomputed readiness score
    } catch (err) {
      // The select already shows `next` — revert it so the picker never
      // claims a distributor that was never actually saved.
      setValue(previous)
      setError(err instanceof Error ? err.message : 'Not saved. Try again.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="mb-6 flex items-center justify-between gap-3 rounded-[14px] border border-hair bg-card px-[18px] py-4">
      <div>
        <div className="text-[15px] font-bold text-white">Distributor</div>
        <div className="mt-[3px] text-[13px] text-lavdim">
          Where this release gets uploaded to DSPs — required to reach 100%.
        </div>
        {error && <div className="mt-[3px] text-[12px] text-rose-400">{error}</div>}
      </div>
      <select
        value={value}
        onChange={e => save(e.target.value)}
        disabled={saving}
        className="flex-none rounded-[9px] border border-hairstrong bg-card2 px-3 py-2 text-[14px] font-semibold text-white focus:outline-none disabled:opacity-60"
      >
        <option value="">Not chosen yet</option>
        {DISTRIBUTORS.map(d => (
          <option key={d} value={d}>
            {d}
          </option>
        ))}
      </select>
    </div>
  )
}
