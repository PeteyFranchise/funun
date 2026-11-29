'use client'

import { useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import type { CollaboratorProfile } from '@/lib/collaborators'
import { CollaboratorPicker } from '@/components/collaborators/CollaboratorPicker'
import {
  COMPOSER_ROLE_LABELS,
  COMPOSER_ROLE_VALUES,
  LANGUAGES,
  PRO_LABELS,
  PRO_VALUES,
  PERFORMER_ROLES,
  PERFORMER_ROLE_LABELS,
  ORIGINAL_PURPOSES,
  ORIGINAL_PURPOSE_LABELS,
  MOOD_LABELS,
  MOOD_VALUES,
  MOODS_MAX,
  ENERGY_LABELS,
  ENERGY_VALUES,
  VOCAL_LABELS,
  VOCAL_VALUES,
  type Composer,
  type Performer,
  type Mood,
  type EnergyLevel,
  type VocalType,
} from '@/lib/metadata/schema'
import { validateRelease, type ValidationReport } from '@/lib/metadata/validate'
import { isValidIswc, isValidIswcShape } from '@/lib/metadata/identifiers'
import { assessCwrReadiness, type CwrReadiness } from '@/lib/metadata/cwr'
import type { EligibilityResult } from '@/lib/metadata/generate'
import { IdentifierInfoButton } from '@/components/vault/IdentifierGuide'

// Server-computed eligibility (16-11 Task 5) for the release-level
// generatable schemes — never computed client-side, since it depends on
// PRIVATE profile columns and the service-role-only platform config.
export type IdentifierEligibilityMap = {
  upc: EligibilityResult
  grid: EligibilityResult
  catalog_number: EligibilityResult
}

// ─── MetadataStudio ──────────────────────────────────────────────────
// Capture UI for everything a release needs before delivery: release-level
// rights & contact, per-track identifiers and composer splits, a live
// validation report, and the export/embed actions.

type StudioTrack = {
  id: string
  title: string
  track_number: number | null
  isrc: string
  iswc: string
  language: string
  audio_file_url: string | null
  composers: Composer[]
  lyrics: string
  lyricsExplicit: boolean
  performers: Performer[]
  recordingDate: string
  recordingCountry: string
  originalPurpose: string
  commerciallyAvailable: boolean
  descriptorMoods: Mood[]
  // Stored loosely as strings (mirroring originalPurpose above) — the
  // server's sanitizeDescriptors() is the source of validation truth.
  descriptorEnergy: string
  descriptorVocal: string
}

type ReleaseState = {
  upc: string
  label: string
  publisher: string
  c_line: string
  p_line: string
  copyright_year: string
  primary_language: string
  contact_name: string
  contact_email: string
  contact_phone: string
  // DDEX release-level identifiers (migration 082, 16-11).
  grid: string
  catalog_number: string
}

type DeliveryActionState = {
  busy: boolean
  kind?: 'tagged_mp3' | 'metadata_sidecar'
  url?: string
  manifestUrl?: string
  receiptUrl?: string
  msg?: string
}

const LEVEL_DOT: Record<'error' | 'warn' | 'ok', string> = {
  error: 'bg-rose-400',
  warn: 'bg-amber-400',
  ok: 'bg-emerald-400',
}

export function MetadataStudio({
  projectId,
  releaseTitle,
  releaseType,
  coverArtUrl,
  coverWidth,
  coverHeight,
  initialRelease,
  initialTracks,
  identifierEligibility,
  identifierSources,
}: {
  projectId: string
  releaseTitle: string
  releaseType: string
  coverArtUrl: string | null
  coverWidth: number | null
  coverHeight: number | null
  initialRelease: ReleaseState
  initialTracks: StudioTrack[]
  /** Server-computed generation eligibility for upc/grid/catalog_number (16-11 Task 5). */
  identifierEligibility?: IdentifierEligibilityMap
  /** Provenance per identifier id — 'generated' | 'imported' | 'manual' (T-16-11-8). */
  identifierSources?: Record<string, string>
}) {
  const router = useRouter()
  const [release, setRelease] = useState<ReleaseState>(initialRelease)
  const [sources, setSources] = useState<Record<string, string>>(identifierSources ?? {})
  const [tracks, setTracks] = useState<StudioTrack[]>(initialTracks)
  const [savingRelease, setSavingRelease] = useState(false)
  const [releaseSaveFailed, setReleaseSaveFailed] = useState(false)
  const [savingTrack, setSavingTrack] = useState<string | null>(null)
  // Per-track save failure. The component previously declared no error state
  // for this path, so there was nowhere to render a failure even if one had
  // been caught.
  const [trackSaveFailed, setTrackSaveFailed] = useState<Record<string, boolean>>({})
  const [deliveryState, setDeliveryState] = useState<Record<string, DeliveryActionState>>({})
  const [isrcState, setIsrcState] = useState<Record<string, { busy: boolean; msg?: string; needsSetup?: boolean }>>({})

  const report: ValidationReport = useMemo(
    () =>
      validateRelease({
        title: releaseTitle,
        type: releaseType,
        upc: release.upc || null,
        cover_art_url: coverArtUrl,
        cover_width: coverWidth,
        cover_height: coverHeight,
        rights: {
          label: release.label || null,
          publisher: release.publisher || null,
          c_line: release.c_line || null,
          p_line: release.p_line || null,
          copyright_year: release.copyright_year ? Number(release.copyright_year) : null,
          primary_language: release.primary_language || null,
          contact_name: release.contact_name || null,
          contact_email: release.contact_email || null,
          contact_phone: release.contact_phone || null,
        },
        tracks: tracks.map(t => ({
          id: t.id,
          title: t.title,
          isrc: t.isrc || null,
          iswc: t.iswc || null,
          audio_file_url: t.audio_file_url,
          composers: t.composers,
        })),
      }),
    [release, tracks, releaseTitle, releaseType, coverArtUrl, coverWidth, coverHeight]
  )

  const cwrReadiness: CwrReadiness = useMemo(
    () =>
      assessCwrReadiness({
        tracks: tracks.map(t => ({ title: t.title, composers: t.composers })),
        publisher: release.publisher || null,
      }),
    [tracks, release.publisher]
  )

  function setReleaseField(k: keyof ReleaseState, v: string) {
    setRelease(prev => ({ ...prev, [k]: v }))
  }

  // CHECKED, for the same reason as saveTrack below — found by enumerating
  // every awaited fetch in this file rather than trusting a reported list.
  // `release` is client state seeded once from initialRelease with no
  // prop-sync effect, so router.refresh() cannot revert a failed save: the
  // artist keeps seeing the C-line, P-line, publisher and UPC they typed and
  // believes they persisted.
  async function saveRelease() {
    setSavingRelease(true)
    setReleaseSaveFailed(false)
    try {
      const res = await fetch(`/api/vault/${projectId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          upc: release.upc || null,
          label: release.label || null,
          publisher: release.publisher || null,
          c_line: release.c_line || null,
          p_line: release.p_line || null,
          copyright_year: release.copyright_year || null,
          primary_language: release.primary_language || null,
          contact_name: release.contact_name || null,
          contact_email: release.contact_email || null,
          contact_phone: release.contact_phone || null,
          grid: release.grid || null,
          catalog_number: release.catalog_number || null,
        }),
      })

      // A 500 resolves, so a catch alone would never see one.
      if (!res.ok) {
        setReleaseSaveFailed(true)
        return
      }
      router.refresh()
    } catch {
      setReleaseSaveFailed(true)
    } finally {
      setSavingRelease(false)
    }
  }

  // Mint a release-level identifier (upc/grid/catalog_number) via the
  // generalized generator route. Eligibility was already computed
  // server-side (identifierEligibility prop) — this route re-checks it
  // again against the caller's own session, never trusting the client.
  async function generateReleaseIdentifier(scheme: 'upc' | 'grid' | 'catalog_number') {
    const res = await fetch('/api/metadata/generate-identifier', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ scheme, projectId }),
    })
    const json = await res.json()
    if (!res.ok) return { error: json.error ?? 'Could not generate' as string }
    setRelease(prev => ({ ...prev, [scheme]: json.data.value }))
    setSources(prev => ({ ...prev, [scheme]: 'generated' }))
    return { value: json.data.value as string }
  }

  function setTrack(id: string, patch: Partial<StudioTrack>) {
    setTracks(prev => prev.map(t => (t.id === id ? { ...t, ...patch } : t)))
  }

  async function saveTrack(t: StudioTrack) {
    setSavingTrack(t.id)
    setTrackSaveFailed(prev => ({ ...prev, [t.id]: false }))
    try {
      const res = await fetch(`/api/vault/${projectId}/tracks/${t.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          isrc: t.isrc || null,
          iswc: t.iswc || null,
          language: t.language || null,
          metadata: {
            composers: t.composers,
            // composer_ipi_missing signals that at least one roster-picked composer
            // lacks an IPI — consumed by readinessItemsForProject without a DB client
            composer_ipi_missing: t.composers.some(
              c => (c.email || c.phone) && !c.ipi
            ) || false,
            lyrics: t.lyrics.trim()
              ? { text: t.lyrics, language: t.language || undefined, explicit: t.lyricsExplicit }
              : null,
            performers: t.performers,
            recording:
              t.recordingDate || t.recordingCountry || t.originalPurpose
                ? {
                    recordingDate: t.recordingDate || undefined,
                    recordingCountry: t.recordingCountry || undefined,
                    originalPurpose: t.originalPurpose || undefined,
                    commerciallyAvailable: t.commerciallyAvailable,
                  }
                : null,
            // Descriptors are optional creative-discovery metadata (mood/
            // energy/vocal) — omitting all three sends null, which the
            // route's sanitizeDescriptors() treats as "untagged", not an
            // empty object.
            descriptors:
              t.descriptorMoods.length > 0 || t.descriptorEnergy || t.descriptorVocal
                ? {
                    moods: t.descriptorMoods,
                    energy: t.descriptorEnergy || undefined,
                    vocal: t.descriptorVocal || undefined,
                  }
                : null,
          },
        }),
      })

      // CHECKED. `tracks` is client state seeded once from initialTracks
      // (this file has no useEffect, so nothing syncs the prop back), which
      // means router.refresh() cannot revert a failed save — the artist
      // keeps looking at the value they typed and believes it persisted.
      // A 500 also RESOLVES, so the catch below never saw one.
      if (!res.ok) {
        setTrackSaveFailed(prev => ({ ...prev, [t.id]: true }))
        return
      }
      router.refresh()
    } catch {
      setTrackSaveFailed(prev => ({ ...prev, [t.id]: true }))
    } finally {
      setSavingTrack(null)
    }
  }

  async function generateDelivery(t: StudioTrack, kind: 'tagged_mp3' | 'metadata_sidecar') {
    setDeliveryState(s => ({ ...s, [t.id]: { busy: true, kind } }))
    try {
      const endpoint = kind === 'tagged_mp3' ? 'embed' : 'sidecar'
      const res = await fetch(`/api/vault/${projectId}/tracks/${t.id}/metadata/${endpoint}`, {
        method: 'POST',
      })
      const json = await res.json()
      if (!res.ok) {
        setDeliveryState(s => ({
          ...s,
          [t.id]: { busy: false, kind, msg: json.error ?? 'Delivery generation failed' },
        }))
        return
      }
      setDeliveryState(s => ({
        ...s,
        [t.id]: {
          busy: false,
          kind,
          url: json.data?.url,
          manifestUrl: json.data?.manifestUrl,
          receiptUrl: json.data?.receiptUrl,
          msg: kind === 'tagged_mp3' ? 'Tagged delivery copy ready.' : 'Delivery sidecar ready.',
        },
      }))
    } catch {
      setDeliveryState(s => ({ ...s, [t.id]: { busy: false, kind, msg: 'Network error' } }))
    }
  }

  async function generateIsrc(t: StudioTrack) {
    setIsrcState(s => ({ ...s, [t.id]: { busy: true } }))
    try {
      const res = await fetch(`/api/vault/${projectId}/tracks/${t.id}/isrc`, { method: 'POST' })
      const json = await res.json()
      if (!res.ok) {
        setIsrcState(s => ({
          ...s,
          [t.id]: { busy: false, msg: json.error ?? 'Could not generate', needsSetup: json.needsSetup },
        }))
        return
      }
      setTrack(t.id, { isrc: json.data.isrc })
      setIsrcState(s => ({ ...s, [t.id]: { busy: false } }))
    } catch {
      setIsrcState(s => ({ ...s, [t.id]: { busy: false, msg: 'Network error' } }))
    }
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-wide text-white/40">Metadata Studio</p>
          <h1 className="mt-1 text-2xl font-semibold text-white">Prepare the release metadata</h1>
          <p className="mt-1 text-sm text-white/50">
            Everything radio, DJs, licensing, and distributors need — captured once, exported anywhere.
          </p>
        </div>
        <ExportBar projectId={projectId} ready={report.ready} />
      </div>

      {/* Validation summary */}
      <ValidationPanel report={report} />

      {/* Release-level rights & contact */}
      <section className="rounded-xl border border-white/10 bg-white/[0.03] p-5">
        <h2 className="text-sm font-semibold text-white">Release rights & contact</h2>
        <p className="mt-0.5 text-xs text-white/40">
          Shared across every track on {releaseTitle}.
        </p>
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <ReleaseIdentifierField
            scheme="upc"
            label="UPC / Barcode"
            value={release.upc}
            onChange={v => setReleaseField('upc', v)}
            placeholder="12–13 digits (distributor often assigns)"
            eligibility={identifierEligibility?.upc}
            provenance={sources.upc}
            onGenerate={() => generateReleaseIdentifier('upc')}
          />
          <TextField label="Label" value={release.label} onChange={v => setReleaseField('label', v)} placeholder="Your label or imprint" />
          <TextField label="℗ line (sound recording)" value={release.p_line} onChange={v => setReleaseField('p_line', v)} placeholder="℗ 2026 Your Name" />
          <TextField label="© line (composition)" value={release.c_line} onChange={v => setReleaseField('c_line', v)} placeholder="© 2026 Your Name" />
          <TextField label="Publisher" value={release.publisher} onChange={v => setReleaseField('publisher', v)} placeholder="Publishing entity (or self)" />
          <TextField label="Copyright year" value={release.copyright_year} onChange={v => setReleaseField('copyright_year', v.replace(/[^\d]/g, ''))} placeholder="2026" />
          <SelectField label="Primary language" value={release.primary_language} onChange={v => setReleaseField('primary_language', v)} options={[{ value: '', label: '—' }, ...LANGUAGES.map(l => ({ value: l.code, label: l.label }))]} />
          <ReleaseIdentifierField
            scheme="grid"
            label="GRid"
            value={release.grid}
            onChange={v => setReleaseField('grid', v)}
            placeholder="A1-XXXXX-XXXXXXXXXX-X"
            eligibility={identifierEligibility?.grid}
            provenance={sources.grid}
            onGenerate={() => generateReleaseIdentifier('grid')}
          />
          <ReleaseIdentifierField
            scheme="catalog_number"
            label="Catalog number"
            value={release.catalog_number}
            onChange={v => setReleaseField('catalog_number', v)}
            placeholder="FUN-0007"
            eligibility={identifierEligibility?.catalog_number}
            provenance={sources.catalog_number}
            onGenerate={() => generateReleaseIdentifier('catalog_number')}
          />
          <TextField label="Contact name" value={release.contact_name} onChange={v => setReleaseField('contact_name', v)} placeholder="Who to reach" />
          <TextField label="Contact email" value={release.contact_email} onChange={v => setReleaseField('contact_email', v)} placeholder="you@email.com" />
          <TextField label="Contact phone" value={release.contact_phone} onChange={v => setReleaseField('contact_phone', v)} placeholder="Optional" />
        </div>
        <div className="mt-4 flex items-center justify-between gap-3">
          <Link
            href={`/vault/${projectId}/metadata/identifiers`}
            className="text-xs font-medium text-white/50 transition hover:text-white"
          >
            View all identifiers & code sheet →
          </Link>
          <div className="flex items-center gap-3">
            {!savingRelease && releaseSaveFailed && (
              <span className="text-xs text-amber-300">Not saved. Try again.</span>
            )}
            <button
              onClick={saveRelease}
              disabled={savingRelease}
              className="rounded-lg bg-white px-4 py-2 text-sm font-semibold text-black transition hover:bg-white/90 disabled:opacity-40"
            >
              {savingRelease ? 'Saving…' : 'Save release info'}
            </button>
          </div>
        </div>
      </section>

      {/* Per-track */}
      <section className="space-y-4">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-white/50">
          Tracks · {tracks.length}
        </h2>
        <div className="rounded-lg border border-amber-400/20 bg-amber-400/[0.04] p-3 text-xs leading-relaxed text-white/60">
          <span className="font-semibold text-amber-200/90">Get writers paid:</span> enter each writer&rsquo;s{' '}
          <span className="text-white/80">full legal name exactly as registered with their PRO</span> — the same
          spelling on every release (middle name/initial, prefix, and suffix included) — plus their{' '}
          <span className="text-white/80">IPI/CAE number</span>. Stage names, nicknames, or inconsistent spelling
          stop royalty services from matching the money to them, and it can sit unclaimed for years.
        </div>
        {tracks.map(t => {
          const splitTotal = Math.round(t.composers.reduce((s, c) => s + (c.split || 0), 0) * 100) / 100
          const delivery = deliveryState[t.id]
          const canEmbedMp3 = (t.audio_file_url ?? '').toLowerCase().split('?')[0].endsWith('.mp3')
          return (
            <div key={t.id} className="rounded-xl border border-white/10 bg-white/[0.03] p-5">
              <div className="flex items-center justify-between gap-3">
                <p className="text-sm font-medium text-white">
                  {t.track_number != null && <span className="text-white/40">{t.track_number}. </span>}
                  {t.title}
                </p>
                {savingTrack === t.id && <span className="text-xs text-white/40">Saving…</span>}
                {savingTrack !== t.id && trackSaveFailed[t.id] && (
                  <span className="text-xs text-amber-300">Not saved. Try again.</span>
                )}
              </div>

              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
                <IsrcField
                  value={t.isrc}
                  onChange={v => setTrack(t.id, { isrc: v.toUpperCase() })}
                  onGenerate={() => generateIsrc(t)}
                  state={isrcState[t.id]}
                />
                <IswcField value={t.iswc} onChange={v => setTrack(t.id, { iswc: v.toUpperCase() })} />
                <SelectField label="Language" value={t.language} onChange={v => setTrack(t.id, { language: v })} options={[{ value: '', label: 'Use release default' }, ...LANGUAGES.map(l => ({ value: l.code, label: l.label }))]} />
              </div>

              {/* Descriptors — mood, energy, vocal/instrumental. Creative-
                  discovery metadata for sync buyers/supervisors, kept next
                  to the other musical-detail fields rather than inside the
                  rights/credits sections below. Optional — never gates
                  saving or affects readiness scoring. */}
              <div className="mt-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-white/40">Descriptors</p>
                <p className="mt-0.5 text-[11px] text-white/40">
                  How sync buyers and music supervisors find this track — mood, energy, and vocal type.
                </p>
                <DescriptorsEditor
                  moods={t.descriptorMoods}
                  energy={t.descriptorEnergy}
                  vocal={t.descriptorVocal}
                  onMoodsChange={moods => setTrack(t.id, { descriptorMoods: moods })}
                  onEnergyChange={energy => setTrack(t.id, { descriptorEnergy: energy })}
                  onVocalChange={vocal => setTrack(t.id, { descriptorVocal: vocal })}
                />
              </div>

              {/* Composers */}
              <div className="mt-4">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold uppercase tracking-wide text-white/40">Composers & publishing splits</p>
                  <span className={`text-xs font-medium ${splitTotal === 100 ? 'text-emerald-300' : 'text-amber-300'}`}>{splitTotal}%</span>
                </div>
                <ComposerEditor
                  composers={t.composers}
                  onChange={composers => setTrack(t.id, { composers })}
                />
              </div>

              {/* Lyrics */}
              <div className="mt-4">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold uppercase tracking-wide text-white/40">Lyrics</p>
                  <label className="flex items-center gap-1.5 text-xs text-white/50">
                    <input
                      type="checkbox"
                      checked={t.lyricsExplicit}
                      onChange={e => setTrack(t.id, { lyricsExplicit: e.target.checked })}
                      className="accent-fuchsia-500"
                    />
                    Explicit
                  </label>
                </div>
                <textarea
                  value={t.lyrics}
                  onChange={e => setTrack(t.id, { lyrics: e.target.value.slice(0, 20000) })}
                  rows={t.lyrics ? 8 : 3}
                  placeholder={t.language === 'zxx' ? 'Instrumental — no lyrics.' : 'Paste the song lyrics… (embedded into the file as ID3 lyrics and the metadata sidecar)'}
                  className="mt-2 w-full resize-y rounded-lg border border-white/15 bg-card px-3 py-2.5 text-sm text-white placeholder:text-white/30 focus:border-white/30 focus:outline-none"
                />
                <p className="mt-1 text-right text-[11px] text-white/30">{t.lyrics.length.toLocaleString()} / 20,000</p>
              </div>

              {/* Performers & neighbouring rights (DDEX RDR-N / SoundExchange, PPL …) */}
              <div className="mt-4">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold uppercase tracking-wide text-white/40">
                    Performers &amp; neighbouring rights
                  </p>
                  <span className="text-[11px] text-white/30">for SoundExchange / PPL collection</span>
                </div>
                <PerformerEditor
                  performers={t.performers}
                  onChange={performers => setTrack(t.id, { performers })}
                />
                <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-4">
                  <label className="block">
                    <span className="text-xs text-white/40">Recording date</span>
                    <input
                      type="date"
                      value={t.recordingDate}
                      onChange={e => setTrack(t.id, { recordingDate: e.target.value })}
                      className="mt-1 w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm text-white focus:border-white/30 focus:outline-none"
                    />
                  </label>
                  <label className="block">
                    <span className="text-xs text-white/40">Country of recording</span>
                    <input
                      value={t.recordingCountry}
                      onChange={e => setTrack(t.id, { recordingCountry: e.target.value.toUpperCase().slice(0, 2) })}
                      placeholder="US"
                      maxLength={2}
                      className="mt-1 w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm uppercase text-white placeholder:text-white/30 focus:border-white/30 focus:outline-none"
                    />
                  </label>
                  <SelectField
                    label="Original purpose"
                    value={t.originalPurpose}
                    onChange={v => setTrack(t.id, { originalPurpose: v })}
                    options={[{ value: '', label: '—' }, ...ORIGINAL_PURPOSES.map(p => ({ value: p, label: ORIGINAL_PURPOSE_LABELS[p] }))]}
                  />
                  <label className="flex items-end gap-2 pb-2">
                    <input
                      type="checkbox"
                      checked={t.commerciallyAvailable}
                      onChange={e => setTrack(t.id, { commerciallyAvailable: e.target.checked })}
                      className="accent-fuchsia-500"
                    />
                    <span className="text-xs text-white/60">Commercially available</span>
                  </label>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-2">
                <button
                  onClick={() => saveTrack(t)}
                  disabled={savingTrack === t.id}
                  className="rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-black transition hover:bg-white/90 disabled:opacity-40"
                >
                  Save track
                </button>
                <button
                  type="button"
                  onClick={() => generateDelivery(t, 'metadata_sidecar')}
                  disabled={!t.audio_file_url || delivery?.busy}
                  title={t.audio_file_url ? 'Generate a sidecar with hashes, manifest and receipt' : 'Upload audio first'}
                  className="rounded-lg border border-white/15 px-3 py-1.5 text-xs font-medium text-white/70 transition hover:border-white/30 hover:text-white"
                >
                  {delivery?.busy && delivery.kind === 'metadata_sidecar' ? 'Generating…' : 'Generate sidecar'}
                </button>
                <button
                  onClick={() => generateDelivery(t, 'tagged_mp3')}
                  disabled={!canEmbedMp3 || delivery?.busy}
                  title={canEmbedMp3 ? 'Generate a separately tagged MP3 with hashes, manifest and receipt' : 'Embedding needs an MP3 — use the sidecar for other formats'}
                  className="rounded-lg border border-white/15 px-3 py-1.5 text-xs font-medium text-white/70 transition hover:border-white/30 hover:text-white disabled:opacity-30"
                >
                  {delivery?.busy && delivery.kind === 'tagged_mp3' ? 'Generating…' : 'Generate tagged MP3'}
                </button>
                {delivery?.url && (
                  <>
                    <a href={delivery.url} className="text-xs font-medium text-indigo-300 hover:text-indigo-200">
                      Download {delivery.kind === 'tagged_mp3' ? 'tagged MP3' : 'sidecar'} →
                    </a>
                    {delivery.manifestUrl && (
                      <a href={delivery.manifestUrl} className="text-xs text-white/50 hover:text-white">
                        Manifest
                      </a>
                    )}
                    {delivery.receiptUrl && (
                      <a href={delivery.receiptUrl} className="text-xs text-white/50 hover:text-white">
                        Receipt
                      </a>
                    )}
                  </>
                )}
                {delivery?.msg && !delivery.url && <span className="text-xs text-white/40">{delivery.msg}</span>}
              </div>
              {delivery?.url && (
                <p className="mt-2 text-[11px] text-white/35">
                  The original audio remains unchanged. This generated copy has its own manifest and export receipt.
                </p>
              )}
            </div>
          )
        })}
      </section>

      {/* CWR registration readiness */}
      <CwrReadinessPanel readiness={cwrReadiness} projectId={projectId} />

      <div className="flex items-center justify-between border-t border-white/10 pt-6">
        <Link href={`/vault/${projectId}`} className="text-sm text-white/50 transition hover:text-white">
          ← Back to project
        </Link>
        <div className="flex items-center gap-2">
          <Link
            href={`/vault/${projectId}/metadata/identifiers`}
            className="rounded-lg border border-white/15 px-4 py-2 text-sm font-medium text-white/80 transition hover:border-white/30 hover:text-white"
          >
            Identifiers guide →
          </Link>
          <Link
            href={`/vault/${projectId}/metadata/registrations`}
            className="rounded-lg border border-white/15 px-4 py-2 text-sm font-medium text-white/80 transition hover:border-white/30 hover:text-white"
          >
            Registration packages →
          </Link>
          <Link
            href={`/vault/${projectId}/metadata/onesheet`}
            target="_blank"
            className="rounded-lg border border-white/15 px-4 py-2 text-sm font-medium text-white/80 transition hover:border-white/30 hover:text-white"
          >
            Open one-sheet ↗
          </Link>
        </div>
      </div>
    </div>
  )
}

// ─── Validation panel ────────────────────────────────────────────────
function ValidationPanel({ report }: { report: ValidationReport }) {
  const shown = report.checks.filter(c => c.level !== 'ok')
  return (
    <div
      className={`rounded-xl border p-4 ${
        report.errors > 0
          ? 'border-rose-400/30 bg-rose-400/[0.04]'
          : report.warnings > 0
            ? 'border-amber-400/30 bg-amber-400/[0.04]'
            : 'border-emerald-400/30 bg-emerald-400/[0.04]'
      }`}
    >
      <div className="flex items-center justify-between">
        <p className="text-sm font-semibold text-white">
          {report.errors > 0
            ? `${report.errors} ${report.errors === 1 ? 'issue' : 'issues'} to fix before delivery`
            : report.warnings > 0
              ? `Ready — ${report.warnings} ${report.warnings === 1 ? 'recommendation' : 'recommendations'}`
              : 'All checks pass — ready to deliver'}
        </p>
        <span className="text-xs text-white/40">
          {report.errors} errors · {report.warnings} warnings
        </span>
      </div>
      {shown.length > 0 && (
        <ul className="mt-3 space-y-1.5">
          {shown.map(c => (
            <li key={c.key} className="flex items-start gap-2 text-xs">
              <span className={`mt-1 h-1.5 w-1.5 shrink-0 rounded-full ${LEVEL_DOT[c.level]}`} />
              <span className="text-white/70">
                <span className="text-white/90">{c.field}</span>
                {c.trackTitle ? <span className="text-white/40"> · {c.trackTitle}</span> : null} — {c.message}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

// ─── CWR readiness panel ─────────────────────────────────────────────
// Compact summary of how many works are ready for Common Works Registration;
// the full per-work breakdown + export live at /metadata/cwr.
function CwrReadinessPanel({
  readiness,
  projectId,
}: {
  readiness: CwrReadiness
  projectId: string
}) {
  const { totalWorks, readyCount } = readiness
  const allReady = totalWorks > 0 && readyCount === totalWorks
  const noneReady = readyCount === 0

  return (
    <section className="rounded-xl border border-white/10 bg-white/[0.03] p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold text-white">PRO registration (CWR)</h2>
            <span
              className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                totalWorks === 0
                  ? 'bg-white/10 text-white/50'
                  : allReady
                    ? 'bg-emerald-400/15 text-emerald-200'
                    : noneReady
                      ? 'bg-amber-400/15 text-amber-200'
                      : 'bg-amber-400/10 text-amber-200/90'
              }`}
            >
              {totalWorks === 0 ? 'No works yet' : `${readyCount}/${totalWorks} ready`}
            </span>
          </div>
          <p className="mt-1 max-w-xl text-xs text-white/50">
            {totalWorks === 0
              ? 'Add composers to a track to register its work with your PRO and The MLC.'
              : allReady
                ? 'Every work has the IPIs, society, and splits CWR needs. Open the export to download a draft file.'
                : 'Some works are missing the IPIs, society, or splits CWR needs. Open the export to see exactly what each one needs.'}
          </p>
        </div>
        <Link
          href={`/vault/${projectId}/metadata/cwr`}
          className="rounded-lg border border-white/15 px-3 py-1.5 text-xs font-medium text-white/70 transition hover:border-white/30 hover:text-white"
        >
          CWR export →
        </Link>
      </div>

      {totalWorks > 0 && !allReady && (
        <ul className="mt-3 space-y-1.5">
          {readiness.works
            .filter(w => !w.ready)
            .slice(0, 4)
            .map((w, i) => (
              <li key={i} className="flex items-start gap-2 text-xs">
                <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400" />
                <span className="text-white/70">
                  <span className="text-white/90">{w.title}</span> — {w.errors[0]}
                </span>
              </li>
            ))}
        </ul>
      )}
    </section>
  )
}

// ─── Export bar ──────────────────────────────────────────────────────
function ExportBar({ projectId, ready }: { projectId: string; ready: boolean }) {
  return (
    <div className="flex items-center gap-2">
      <a
        href={`/api/vault/${projectId}/metadata/export?format=csv`}
        className="rounded-lg border border-white/15 px-3 py-1.5 text-xs font-medium text-white/70 transition hover:border-white/30 hover:text-white"
      >
        Export CSV
      </a>
      <a
        href={`/api/vault/${projectId}/metadata/export?format=ddex`}
        className="rounded-lg border border-white/15 px-3 py-1.5 text-xs font-medium text-white/70 transition hover:border-white/30 hover:text-white"
      >
        DDEX ERN
      </a>
      <a
        href={`/api/vault/${projectId}/metadata/export?format=rdr`}
        className="rounded-lg border border-white/15 px-3 py-1.5 text-xs font-medium text-white/70 transition hover:border-white/30 hover:text-white"
      >
        RDR-N XML
      </a>
      {!ready && <span className="text-xs text-amber-300/80">exports include current data</span>}
    </div>
  )
}

// ─── Composer editor ─────────────────────────────────────────────────

// Per-row state for roster-pick tracking (kept in component state only —
// not persisted to the Composer JSONB shape per the plan's D-02 constraint).
type PickedRow = {
  collaboratorId: string
  collaboratorName: string
  missingIpi: boolean
}

// The outcome of one save-to-profile write. Tri-state on purpose: the badge
// used to be a boolean, which gave a failed write nowhere to land except the
// same "Saved" that a successful one produced. Absent means "not attempted,
// or cleared".
type SaveOutcome = 'saved' | 'failed'

function ComposerEditor({
  composers,
  onChange,
}: {
  composers: Composer[]
  onChange: (next: Composer[]) => void
}) {
  // Track which rows were populated from the roster and whether their IPI was absent at pick time
  const [pickedRows, setPickedRows] = useState<Record<number, PickedRow>>({})
  // Track "saved" confirmation per row per field
  const [savedState, setSavedState] = useState<Record<string, SaveOutcome>>({})
  // Track nudge timeout refs to clear them
  const nudgeTimers = useRef<Record<string, ReturnType<typeof setTimeout>>>({})

  function set(i: number, patch: Partial<Composer>) {
    onChange(composers.map((c, idx) => (idx === i ? { ...c, ...patch } : c)))
  }

  function add() {
    onChange([...composers, { name: '', role: 'composer_lyricist', pro: 'none', split: 0 }])
  }

  function remove(i: number) {
    onChange(composers.filter((_, idx) => idx !== i))
    // Clean up picker state for removed row
    setPickedRows(prev => {
      const next = { ...prev }
      delete next[i]
      // Shift indices above i down by 1
      const shifted: Record<number, PickedRow> = {}
      for (const [k, v] of Object.entries(next)) {
        const idx = Number(k)
        shifted[idx > i ? idx - 1 : idx] = v
      }
      return shifted
    })
  }

  function handlePick(i: number, collab: CollaboratorProfile) {
    // Auto-fill name/PRO/IPI/email/phone only — never role or split (D-02)
    set(i, {
      name: collab.name,
      pro: (collab.pro as Composer['pro']) ?? 'none',
      ipi: collab.ipi ?? undefined,
      email: collab.email ?? undefined,
      phone: collab.phone ?? undefined,
    })
    setPickedRows(prev => ({
      ...prev,
      [i]: {
        collaboratorId: collab.id,
        collaboratorName: collab.name,
        missingIpi: !collab.ipi,
      },
    }))
  }

  // When a rights-identity field is edited on a picked row, the IPI chip
  // should clear if the user has typed in an IPI
  function handleFieldChange(i: number, field: keyof Composer, value: string) {
    set(i, { [field]: value } as Partial<Composer>)
    // If IPI is being typed, update missingIpi signal on the picked row
    if (field === 'ipi' && pickedRows[i]) {
      setPickedRows(prev => ({
        ...prev,
        [i]: { ...prev[i], missingIpi: !value },
      }))
    }
  }

  // Save a rights-identity field back to the collaborator's profile (D-07)
  //
  // CHECKED. This writes rights identity — IPI, PRO, publisher, email,
  // phone — which is what routes royalties, so a save that did not happen
  // must not read as one that did. The previous version awaited the fetch
  // without binding it and set the "Saved" badge unconditionally; a 500
  // RESOLVES, so it never reached the catch, and the badge printed over a
  // failed write. The old comment called that "non-blocking, silently
  // ignore save failure", which is a defensible policy and is not what a
  // green "Saved" delivers. Non-blocking is kept; silent is not.
  async function saveFieldToProfile(i: number, field: 'ipi' | 'pro' | 'publisher' | 'email' | 'phone', value: string) {
    const picked = pickedRows[i]
    if (!picked) return
    const key = `${i}-${field}`
    if (nudgeTimers.current[key]) clearTimeout(nudgeTimers.current[key])

    let outcome: SaveOutcome = 'failed'
    try {
      const res = await fetch(`/api/collaborators/${picked.collaboratorId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ [field]: value || null }),
      })
      if (res.ok) outcome = 'saved'
    } catch {
      // Network failure, reported through the same badge as a 500.
    }

    setSavedState(prev => ({ ...prev, [key]: outcome }))

    // Clear "Saved" after 2s. A failure stays put until the next attempt —
    // it is the only thing telling the artist to try again.
    if (outcome === 'saved') {
      nudgeTimers.current[key] = setTimeout(() => {
        setSavedState(prev => {
          const next = { ...prev }
          delete next[key]
          return next
        })
      }, 2000)
    }
  }

  return (
    <div className="mt-2 space-y-2">
      {composers.map((c, i) => {
        const picked = pickedRows[i]
        const showMissingIpi = picked?.missingIpi && !c.ipi

        return (
          <div key={i}>
            <div className="grid grid-cols-1 gap-2 rounded-lg border border-white/10 bg-white/[0.02] p-2 sm:grid-cols-12">
              {/* Name input + picker trigger */}
              <div className="flex items-center gap-1.5 sm:col-span-3">
                <input
                  value={c.name}
                  onChange={e => set(i, { name: e.target.value })}
                  placeholder="Full legal name (PRO-registered)"
                  className="min-w-0 flex-1 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-sm text-white placeholder:text-white/30 focus:border-white/30 focus:outline-none"
                />
                <CollaboratorPicker onSelect={collab => handlePick(i, collab)} />
              </div>
              <select
                value={c.role}
                onChange={e => set(i, { role: e.target.value as Composer['role'] })}
                className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-sm text-white focus:border-white/30 focus:outline-none sm:col-span-3"
              >
                {COMPOSER_ROLE_VALUES.map(r => (
                  <option key={r} value={r} className="bg-ink">{COMPOSER_ROLE_LABELS[r]}</option>
                ))}
              </select>
              <select
                value={c.pro}
                onChange={e => {
                  set(i, { pro: e.target.value as Composer['pro'] })
                  if (picked) saveFieldToProfile(i, 'pro', e.target.value)
                }}
                className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-sm text-white focus:border-white/30 focus:outline-none sm:col-span-2"
              >
                {PRO_VALUES.map(p => (
                  <option key={p} value={p} className="bg-ink">{PRO_LABELS[p]}</option>
                ))}
              </select>
              {/* IPI field with save-to-profile nudge */}
              <div className="relative sm:col-span-2">
                <div className="flex items-center gap-1">
                  <input
                    value={c.ipi ?? ''}
                    onChange={e => handleFieldChange(i, 'ipi', e.target.value)}
                    placeholder="IPI #"
                    className="w-full rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-sm text-white placeholder:text-white/30 focus:border-white/30 focus:outline-none"
                  />
                  <IdentifierInfoButton id="ipi" />
                </div>
                {picked && (
                  <NudgeButton
                    name={picked.collaboratorName}
                    field="ipi"
                    rowIndex={i}
                    savedKey={`${i}-ipi`}
                    savedState={savedState}
                    onSave={() => saveFieldToProfile(i, 'ipi', c.ipi ?? '')}
                  />
                )}
              </div>
              <div className="flex items-center gap-1 sm:col-span-2">
                <div className="relative flex-1">
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={c.split || ''}
                    onChange={e => set(i, { split: Number(e.target.value) || 0 })}
                    placeholder="0"
                    className="w-full rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 pr-6 text-sm text-white placeholder:text-white/30 focus:border-white/30 focus:outline-none"
                  />
                  <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-xs text-white/40">%</span>
                </div>
                <button
                  onClick={() => remove(i)}
                  className="shrink-0 rounded-lg border border-white/10 p-1.5 text-white/40 transition hover:border-rose-400/40 hover:text-rose-300"
                  aria-label="Remove writer"
                >
                  <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M6 6l12 12M18 6L6 18" strokeLinecap="round" />
                  </svg>
                </button>
              </div>
              {/* Email with save-to-profile nudge */}
              <div className="relative sm:col-span-6">
                <input
                  type="email"
                  value={c.email ?? ''}
                  onChange={e => handleFieldChange(i, 'email', e.target.value)}
                  placeholder="Writer email — for e-signature"
                  className="w-full rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-sm text-white placeholder:text-white/30 focus:border-white/30 focus:outline-none"
                />
                {picked && (
                  <NudgeButton
                    name={picked.collaboratorName}
                    field="email"
                    rowIndex={i}
                    savedKey={`${i}-email`}
                    savedState={savedState}
                    onSave={() => saveFieldToProfile(i, 'email', c.email ?? '')}
                  />
                )}
              </div>
              {/* Phone with save-to-profile nudge */}
              <div className="relative sm:col-span-6">
                <input
                  type="tel"
                  value={c.phone ?? ''}
                  onChange={e => handleFieldChange(i, 'phone', e.target.value)}
                  placeholder="Writer mobile — for SMS confirmation (optional)"
                  className="w-full rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-sm text-white placeholder:text-white/30 focus:border-white/30 focus:outline-none"
                />
                {picked && (
                  <NudgeButton
                    name={picked.collaboratorName}
                    field="phone"
                    rowIndex={i}
                    savedKey={`${i}-phone`}
                    savedState={savedState}
                    onSave={() => saveFieldToProfile(i, 'phone', c.phone ?? '')}
                  />
                )}
              </div>
            </div>
            {/* Missing-IPI chip (D-03) — appears when roster-picked row has no IPI */}
            {showMissingIpi && (
              <div className="mt-1 flex">
                <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/30 bg-amber-400/10 px-2 py-0.5 text-[11px] font-bold text-amber-300">
                  <svg viewBox="0 0 24 24" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M12 9v4m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                  IPI missing — complete before export
                </span>
              </div>
            )}
          </div>
        )
      })}
      <button
        onClick={add}
        className="w-full rounded-lg border border-dashed border-white/15 px-3 py-1.5 text-xs text-white/50 transition hover:border-white/30 hover:text-white"
      >
        + Add writer
      </button>
    </div>
  )
}

// ─── Save-to-profile nudge button ────────────────────────────────────
// Appears on rights-identity fields (IPI, PRO, email, phone) when a
// row has been populated from the collaborator roster (D-07). Never
// shown on the split field.
function NudgeButton({
  name,
  field,
  rowIndex: _rowIndex,
  savedKey,
  savedState,
  onSave,
}: {
  name: string
  field: string
  rowIndex: number
  savedKey: string
  savedState: Record<string, SaveOutcome>
  onSave: () => void
}) {
  const outcome = savedState[savedKey]

  if (outcome === 'saved') {
    return (
      <span className="absolute right-2 top-1/2 -translate-y-1/2 text-xs text-emerald-300">
        Saved
      </span>
    )
  }

  // 'failed' keeps the button so the write can be retried, and says so
  // rather than falling back to the same idle cloud icon that an untouched
  // field shows. This badge is the only thing standing between a failed
  // IPI or PRO write and an artist who thinks it landed.
  const failed = outcome === 'failed'

  return (
    <button
      type="button"
      onClick={onSave}
      title={failed ? `Could not save to ${name}'s profile. Click to try again.` : `Save to ${name}'s profile?`}
      aria-label={
        failed
          ? `Retry saving ${field} to ${name}'s profile`
          : `Save ${field} to ${name}'s profile`
      }
      className={
        failed
          ? 'absolute right-1.5 top-1/2 -translate-y-1/2 rounded px-1 py-0.5 text-xs text-amber-300 transition hover:text-amber-200'
          : 'absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-white/30 transition hover:text-white/70'
      }
    >
      {failed ? (
        'Not saved'
      ) : (
        /* Cloud-upload icon — 14×14 */
        <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6h.1a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )}
    </button>
  )
}

// ─── Performer editor (neighbouring rights / DDEX RDR-N) ─────────────
function PerformerEditor({
  performers,
  onChange,
}: {
  performers: Performer[]
  onChange: (next: Performer[]) => void
}) {
  function set(i: number, patch: Partial<Performer>) {
    onChange(performers.map((p, idx) => (idx === i ? { ...p, ...patch } : p)))
  }
  function add() {
    onChange([...performers, { name: '', role: 'featured' }])
  }
  function remove(i: number) {
    onChange(performers.filter((_, idx) => idx !== i))
  }

  return (
    <div className="mt-2 space-y-2">
      {performers.map((p, i) => (
        <div key={i} className="grid grid-cols-1 gap-2 rounded-lg border border-white/10 bg-white/[0.02] p-2 sm:grid-cols-12">
          <input
            value={p.name}
            onChange={e => set(i, { name: e.target.value })}
            placeholder="Performer name"
            className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-sm text-white placeholder:text-white/30 focus:border-white/30 focus:outline-none sm:col-span-3"
          />
          <select
            value={p.role}
            onChange={e => set(i, { role: e.target.value as Performer['role'] })}
            className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-sm text-white focus:border-white/30 focus:outline-none sm:col-span-3"
          >
            {PERFORMER_ROLES.map(r => (
              <option key={r} value={r} className="bg-ink">{PERFORMER_ROLE_LABELS[r]}</option>
            ))}
          </select>
          <input
            value={p.contribution ?? ''}
            onChange={e => set(i, { contribution: e.target.value })}
            placeholder="Contribution (e.g. Lead vocals)"
            className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-sm text-white placeholder:text-white/30 focus:border-white/30 focus:outline-none sm:col-span-3"
          />
          <div className="flex items-center gap-1 sm:col-span-2">
            <input
              value={p.isni ?? ''}
              onChange={e => set(i, { isni: e.target.value })}
              placeholder="ISNI / IPN"
              className="w-full rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-sm text-white placeholder:text-white/30 focus:border-white/30 focus:outline-none"
            />
            <IdentifierInfoButton id="isni" />
          </div>
          <div className="flex items-center justify-end sm:col-span-1">
            <button
              onClick={() => remove(i)}
              className="shrink-0 rounded-lg border border-white/10 p-1.5 text-white/40 transition hover:border-rose-400/40 hover:text-rose-300"
              aria-label="Remove performer"
            >
              <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M6 6l12 12M18 6L6 18" strokeLinecap="round" />
              </svg>
            </button>
          </div>
        </div>
      ))}
      <button
        onClick={add}
        className="w-full rounded-lg border border-dashed border-white/15 px-3 py-1.5 text-xs text-white/50 transition hover:border-white/30 hover:text-white"
      >
        + Add performer
      </button>
    </div>
  )
}

// ─── Descriptors editor (mood / energy / vocal-instrumental) ─────────
// Chip-picker interaction mirrors the genre/role pickers in
// components/profile/ProfileForm.tsx (selected = filled lav pill,
// unselected = ghost border). Vocal/instrumental is a two-way toggle,
// never inferred from lyrics presence or the zxx language code.
function DescriptorsEditor({
  moods,
  energy,
  vocal,
  onMoodsChange,
  onEnergyChange,
  onVocalChange,
}: {
  moods: Mood[]
  energy: string
  vocal: string
  onMoodsChange: (next: Mood[]) => void
  onEnergyChange: (next: EnergyLevel | '') => void
  onVocalChange: (next: VocalType | '') => void
}) {
  function toggleMood(mood: Mood) {
    if (moods.includes(mood)) {
      onMoodsChange(moods.filter(m => m !== mood))
      return
    }
    if (moods.length >= MOODS_MAX) return // cap enforced — disabled state below
    onMoodsChange([...moods, mood])
  }

  const chipCls = (selected: boolean, disabled: boolean) =>
    [
      'rounded-full border px-3 py-1.5 text-xs font-semibold transition',
      selected
        ? 'border-lav/50 bg-lav/20 text-white'
        : disabled
          ? 'cursor-not-allowed border-white/5 bg-white/[0.02] text-white/20'
          : 'border-white/10 bg-white/5 text-white/50 hover:border-white/20 hover:text-white/80',
    ].join(' ')

  const toggleCls = (selected: boolean) =>
    [
      'rounded-lg border px-2.5 py-1.5 text-xs font-medium transition',
      selected
        ? 'border-lav/50 bg-lav/20 text-white'
        : 'border-white/10 bg-white/5 text-white/50 hover:border-white/20 hover:text-white/80',
    ].join(' ')

  return (
    <div className="mt-2 space-y-3">
      <div>
        <div className="flex flex-wrap gap-2">
          {MOOD_VALUES.map(mood => {
            const selected = moods.includes(mood)
            const atCap = !selected && moods.length >= MOODS_MAX
            return (
              <button
                key={mood}
                type="button"
                disabled={atCap}
                onClick={() => toggleMood(mood)}
                className={chipCls(selected, atCap)}
              >
                {MOOD_LABELS[mood]}
              </button>
            )
          })}
        </div>
        <p className="mt-1.5 text-[11px] text-white/30">
          {moods.length}/{MOODS_MAX} moods selected
        </p>
      </div>
      <div className="flex flex-wrap items-start gap-5">
        <div>
          <span className="text-xs text-white/40">Energy</span>
          <div className="mt-1 flex gap-1.5">
            {ENERGY_VALUES.map(e => (
              <button
                key={e}
                type="button"
                onClick={() => onEnergyChange(energy === e ? '' : e)}
                className={toggleCls(energy === e)}
              >
                {ENERGY_LABELS[e]}
              </button>
            ))}
          </div>
        </div>
        <div>
          <span className="text-xs text-white/40">Vocal / instrumental</span>
          <div className="mt-1 flex gap-1.5">
            {VOCAL_VALUES.map(v => (
              <button
                key={v}
                type="button"
                onClick={() => onVocalChange(vocal === v ? '' : v)}
                className={toggleCls(vocal === v)}
              >
                {VOCAL_LABELS[v]}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

// ─── Release-level generatable identifier field (upc/grid/catalog_number) ──
// The assignment-guidance affordance for release-level generation
// (16-11 Task 5): when eligible, a Generate control appears with one line
// naming what it will mint from; when NOT eligible (missing prefix), no
// disabled Generate button is rendered at all — the ineligibility reason
// (already phrased for the common, correct case — e.g. "your distributor
// assigns a UPC") is shown instead. Centrally-allocated schemes never
// reach this component at all — it is only ever used for upc/grid/
// catalog_number.
function ReleaseIdentifierField({
  scheme,
  label,
  value,
  onChange,
  placeholder,
  eligibility,
  provenance,
  onGenerate,
}: {
  scheme: 'upc' | 'grid' | 'catalog_number'
  label: string
  value: string
  onChange: (v: string) => void
  placeholder?: string
  eligibility?: EligibilityResult
  provenance?: string
  onGenerate: () => Promise<{ value?: string; error?: string }>
}) {
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)

  async function handleGenerate() {
    setBusy(true)
    setMsg(null)
    const result = await onGenerate()
    if (result.error) setMsg(result.error)
    setBusy(false)
  }

  const canOfferGenerate = Boolean(eligibility?.eligible) && !value
  const provenanceLabel =
    provenance === 'generated' ? 'Generated in Funūn' : provenance === 'imported' ? 'Imported' : provenance === 'manual' ? 'Entered manually' : null

  return (
    <div>
      <label className="block">
        <span className="text-xs text-white/40">
          {label}
          <IdentifierInfoButton id={scheme} />
        </span>
        <div className="mt-1 flex gap-1.5">
          <input
            value={value}
            onChange={e => onChange(e.target.value)}
            placeholder={placeholder}
            className="w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm text-white placeholder:text-white/30 focus:border-white/30 focus:outline-none"
          />
          {canOfferGenerate && (
            <button
              type="button"
              onClick={handleGenerate}
              disabled={busy}
              className="shrink-0 rounded-lg border border-white/15 px-2.5 py-2 text-xs font-medium text-white/70 transition hover:border-white/30 hover:text-white disabled:opacity-30"
            >
              {busy ? '…' : 'Generate'}
            </button>
          )}
        </div>
      </label>
      {canOfferGenerate && eligibility && eligibility.eligible && (
        <p className="mt-1 text-[11px] text-white/40">
          Will mint from{' '}
          {eligibility.source === 'platform' ? "Funūn's platform GRid issuer code" : `your prefix ${eligibility.usingPrefix}`}.
        </p>
      )}
      {!value && eligibility && !eligibility.eligible && (
        <p className="mt-1 text-[11px] leading-relaxed text-white/40">{eligibility.reason}</p>
      )}
      {value && provenanceLabel && <p className="mt-1 text-[11px] text-white/30">{provenanceLabel}</p>}
      {msg && <p className="mt-1 text-xs text-amber-300/90">{msg}</p>}
    </div>
  )
}

// ─── ISRC field (with one-click generation) ──────────────────────────
function IsrcField({
  value,
  onChange,
  onGenerate,
  state,
}: {
  value: string
  onChange: (v: string) => void
  onGenerate: () => void
  state?: { busy: boolean; msg?: string; needsSetup?: boolean }
}) {
  return (
    <label className="block">
      <span className="text-xs text-white/40">
        ISRC
        <IdentifierInfoButton id="isrc" />
      </span>
      <div className="mt-1 flex gap-1.5">
        <input
          value={value}
          onChange={e => onChange(e.target.value)}
          placeholder="CC-XXX-YY-NNNNN"
          className="w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm text-white placeholder:text-white/30 focus:border-white/30 focus:outline-none"
        />
        <button
          type="button"
          onClick={onGenerate}
          disabled={state?.busy || Boolean(value)}
          title={value ? 'Clear the ISRC to mint a new one' : 'Mint an ISRC under your registrant code'}
          className="shrink-0 rounded-lg border border-white/15 px-2.5 py-2 text-xs font-medium text-white/70 transition hover:border-white/30 hover:text-white disabled:opacity-30"
        >
          {state?.busy ? '…' : 'Generate'}
        </button>
      </div>
      {state?.msg && (
        <span className="mt-1 block text-xs text-amber-300/90">
          {state.msg}
          {state.needsSetup && (
            <>
              {' '}
              <Link href="/settings" className="underline hover:text-amber-200">
                Open Settings
              </Link>
            </>
          )}
        </span>
      )}
    </label>
  )
}

// ─── ISWC field (PRO-issued — validate, don't generate) ───────────────
function IswcField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const shapeOk = isValidIswcShape(value)
  const fullOk = isValidIswc(value)
  const hint = !value
    ? 'Issued by your PRO when you register the work — you can’t self-assign it.'
    : !shapeOk
      ? 'Expected T-DDDDDDDDD-C.'
      : !fullOk
        ? 'Check digit doesn’t match — re-check the code from your PRO.'
        : 'Valid ISWC.'
  const tone = !value ? 'text-white/30' : fullOk ? 'text-emerald-300/90' : 'text-amber-300/90'
  return (
    <label className="block">
      <span className="text-xs text-white/40">
        ISWC
        <IdentifierInfoButton id="iswc" />
      </span>
      <input
        value={value}
        onChange={e => onChange(e.target.value)}
        placeholder="T-DDDDDDDDD-C"
        className="mt-1 w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm text-white placeholder:text-white/30 focus:border-white/30 focus:outline-none"
      />
      <span className={`mt-1 block text-xs ${tone}`}>{hint}</span>
    </label>
  )
}

// ─── Inputs ──────────────────────────────────────────────────────────
function TextField({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string
  value: string
  onChange: (v: string) => void
  placeholder?: string
}) {
  return (
    <label className="block">
      <span className="text-xs text-white/40">{label}</span>
      <input
        value={value}
        onChange={e => onChange(e.target.value)}
        placeholder={placeholder}
        className="mt-1 w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm text-white placeholder:text-white/30 focus:border-white/30 focus:outline-none"
      />
    </label>
  )
}

function SelectField({
  label,
  value,
  onChange,
  options,
}: {
  label: string
  value: string
  onChange: (v: string) => void
  options: { value: string; label: string }[]
}) {
  return (
    <label className="block">
      <span className="text-xs text-white/40">{label}</span>
      <select
        value={value}
        onChange={e => onChange(e.target.value)}
        className="mt-1 w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm text-white focus:border-white/30 focus:outline-none"
      >
        {options.map(o => (
          <option key={o.value} value={o.value} className="bg-ink">{o.label}</option>
        ))}
      </select>
    </label>
  )
}
