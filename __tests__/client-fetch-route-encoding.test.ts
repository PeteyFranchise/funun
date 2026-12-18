// ─── The client-side route-encoding contract ──────────────────────────
// lib/api/request.ts states the contract these tests enforce: "The route
// literal, every dynamic path segment's encoding, and the request
// method/headers/body all live at the call site." Fourteen call sites did
// not honour the encoding half, and CodeQL found every one of them as
// `js/request-forgery` (critical) on refs/heads/main.
//
// Why encoding and not a prefix check: CODEX-RESPONSE-261129 established by
// execution that `startsWith('/')`, an origin equality test, and
// `new URL(input, CONSTANT_BASE)` are all NOT barriers for this query —
// the last deliberately keeps the taint. `encodeURIComponent` on a path
// segment is the one barrier the query recognises, and MetadataStudio.tsx
// proved it empirically in a single file: its encoded call sites (192, 249)
// drew no alert while its un-encoded ones (308, 338) did.
//
// The first test is the behavioural one — it shows what an un-encoded
// segment actually does to the resolved URL. The second is the source
// guard that stops the pattern coming back.

import { readFileSync } from 'fs'
import path from 'path'

// Client components whose fetch routes interpolate a dynamic segment the
// browser-side caller does not own. Adding a file here is how a new
// component opts into the contract.
const GUARDED_FILES = [
  // These two carry the identical defect and were in NO alert. Not because
  // the scan was stale -- they date to 2026-09-02/03 -- but because every
  // flagged cluster-A alert reports one taint source, the fs.readFile in
  // lib/vault/demo-store.ts:42. `workId` here is a plain prop and nothing
  // upstream touches the filesystem, so CodeQL sees no source and reports
  // nothing, with a byte-for-byte identical sink. The alert set was a
  // subset of the defect, never its population -- which is the whole
  // reason this guard exists instead of a per-alert fix.
  'components/catalogue/TimedTrackPlayer.tsx',
  'components/catalogue/VersionComparisonPanel.tsx',
  'components/tools/ToolsPanel.tsx',
  'components/vault/AddTrackForm.tsx',
  'components/vault/AssetUpload.tsx',
  'components/vault/CoverArtUpload.tsx',
  'components/vault/DocumentManager.tsx',
  'components/vault/EditProjectForm.tsx',
  'components/vault/MetadataStudio.tsx',
  'components/vault/SampleFlagToggle.tsx',
  'components/vault/TrackList.tsx',
]

// Interpolations that are NOT caller-chosen strings but closed unions of
// server-controlled literals — GitHub's own documented safe pattern for
// this query ("map untrusted input to one of several fixed literals").
// Each entry needs the reason, not just the name.
const CLOSED_UNION_SEGMENTS: Record<string, string> = {
  slug: "ToolSlug — a closed string-literal union in types/, not a free string",
  endpoint: "'embed' | 'sidecar' — assigned from a two-arm ternary on a closed union",
}

describe('an un-encoded path segment lets the caller choose the route', () => {
  const ORIGIN = 'https://app.funun.studio'
  const intended = (p: string) => p.startsWith('/api/vault/') && p.split('/').length === 5

  // Each of these is a value that could arrive as a `[projectId]` route
  // param, which Next.js hands to the page already percent-decoded.
  const hostile = [
    '../../admin/action',
    'abc/../../../api/admin/staff',
    'x?op=delete',
    'x#frag',
  ]

  it.each(hostile)('%j escapes /api/vault/<id>/documents when not encoded', seg => {
    const url = new URL(`/api/vault/${seg}/documents`, ORIGIN)
    expect(intended(url.pathname)).toBe(false)
  })

  it.each(hostile)('%j stays inside /api/vault/<id>/documents when encoded', seg => {
    const url = new URL(`/api/vault/${encodeURIComponent(seg)}/documents`, ORIGIN)
    expect(intended(url.pathname)).toBe(true)
    expect(url.search).toBe('')
  })

  it('leaves a real project id byte-for-byte unchanged', () => {
    const id = '7f3c1e9a-0000-4000-8000-000000000001'
    expect(encodeURIComponent(id)).toBe(id)
  })
})

describe('every guarded client fetch encodes its dynamic path segments', () => {
  // Pulls the template literal out of each `fetch(` call, then reports any
  // `${...}` sitting in the PATH portion (before a `?`) that is neither an
  // encodeURIComponent call nor a declared closed union.
  function unencodedSegments(source: string): string[] {
    const found: string[] = []
    const fetchCall = /\bfetch\(\s*`([^`]*)`/g
    let m: RegExpExecArray | null
    while ((m = fetchCall.exec(source)) !== null) {
      const template = m[1]
      const pathPortion = template.split('?')[0]
      const interp = /\$\{([^}]*)\}/g
      let i: RegExpExecArray | null
      while ((i = interp.exec(pathPortion)) !== null) {
        const expr = i[1].trim()
        if (expr.startsWith('encodeURIComponent(')) continue
        if (Object.prototype.hasOwnProperty.call(CLOSED_UNION_SEGMENTS, expr)) continue
        found.push(`${template}  ->  \${${expr}}`)
      }
    }
    return found
  }

  it('finds at least one fetch template in every guarded file', () => {
    // Without this, a renamed file or a changed call shape would make the
    // guard below scan nothing and pass while enforcing nothing.
    const empty = GUARDED_FILES.filter(f => {
      const src = readFileSync(path.join(process.cwd(), f), 'utf8')
      return !/\bfetch\(\s*`[^`]*`/.test(src)
    })
    expect(empty).toEqual([])
  })

  it.each(GUARDED_FILES)('%s', file => {
    const source = readFileSync(path.join(process.cwd(), file), 'utf8')
    expect(unencodedSegments(source)).toEqual([])
  })

  // The predicate's own before/after proof. This used to be demonstrated by
  // pointing the guard's file reader at a git-historical tree via
  // FUNUN_FETCH_GUARD_ROOT — an environment-controlled filesystem root that
  // was itself the two js/path-injection sinks CodeQL flagged in this file
  // (readFileSync(path.join(ROOT, f)) at the two `readFileSync` call sites
  // above). unencodedSegments is pure: it takes source text, not a path, so
  // the before-case is exercised with an inline fixture string instead of a
  // file reader. The historical 9-failed/19-passed run this proved stays in
  // the security triage as evidence; this test proves the mechanism still
  // works going forward without any env-controlled or caller-chosen path.
  it('flags the un-encoded shape the historical defect actually had', () => {
    const before = "fetch(`/api/vault/${projectId}/documents/${docId}`, { method: 'DELETE' })"
    expect(unencodedSegments(before)).toEqual([
      '/api/vault/${projectId}/documents/${docId}  ->  ${projectId}',
      '/api/vault/${projectId}/documents/${docId}  ->  ${docId}',
    ])
  })

  it('clears once the same shape is encoded, with the closed-union exemption intact', () => {
    const after = "fetch(`/api/vault/${encodeURIComponent(projectId)}/documents/${encodeURIComponent(docId)}`)"
    expect(unencodedSegments(after)).toEqual([])

    const closedUnion = 'fetch(`/api/tools/${slug}`)'
    expect(unencodedSegments(closedUnion)).toEqual([])

    const stillUnsafeAlongsideAClosedUnion = 'fetch(`/api/tools/${slug}/${rawId}`)'
    expect(unencodedSegments(stillUnsafeAlongsideAClosedUnion)).toEqual([
      '/api/tools/${slug}/${rawId}  ->  ${rawId}',
    ])
  })
})
