'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { apiResponse } from '@/lib/api/request'

// Generic status-patch button for the rights page. Calls PATCH /api/vault/[projectId]/rights
// with a single field update, then refreshes the server component tree.
export function RightsStatusPatch({
  projectId,
  field,
  value,
  label,
  disabled,
}: {
  projectId: string
  field: 'copyright_status' | 'pro_registration_status' | 'soundexchange_registered' | 'mlc_registered'
  value: string | boolean
  label: string
  disabled?: boolean
}) {
  const router = useRouter()
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleClick() {
    setSaving(true)
    setError(null)
    try {
      await apiResponse(
        fetch(`/api/vault/${encodeURIComponent(projectId)}/rights`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ [field]: value }),
        }),
        'Not saved. Try again.'
      )
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Not saved. Try again.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <span className="inline-flex items-center gap-2">
      <button
        onClick={handleClick}
        disabled={saving || disabled}
        className="rounded-lg border border-indigo-400/30 bg-indigo-400/10 px-3 py-1.5 text-xs font-semibold text-indigo-200 transition hover:bg-indigo-400/20 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {saving ? 'Saving…' : error ? 'Retry' : label}
      </button>
      {error && <span className="text-xs text-rose-300/90">{error}</span>}
    </span>
  )
}
