import { readFileSync, readdirSync, statSync } from 'fs'
import path from 'path'

// ─── Why this file exists ─────────────────────────────────────────────────
//
// amv-T3 — a reproducible walk of every mutating (POST/PATCH/PUT/DELETE)
// `fetch(` call site in `app/` and `components/`, asserting the UNCHECKED
// set equals an explicit allowlist of declared exemptions. A new mutating
// fetch that never inspects its response fails this test by name — the
// allowlist exists so a genuine fire-and-forget (telemetry, a heartbeat, a
// read receipt) can be declared once, with a reason, rather than silently
// tolerated or forced into an error UI that doesn't belong on it.
//
// Flat __tests__/ path on purpose — a bracketed path parses as a regex
// character class and silently matches zero tests, one of this repo's two
// known harness traps (see __tests__/crate-clearance-authority.test.ts).
// The other, no jsdom, does not apply: nothing here renders a component,
// this only reads source text.
//
// ─── The detector ──────────────────────────────────────────────────────────
// A naive "look at the next N characters after fetch(" window either (a)
// bleeds into an unrelated neighbouring function and wrongly calls checked
// code unchecked, or (b) stops short of a check that sits on the far side
// of a long inline object literal and wrongly calls unchecked code checked.
// This walks to the end of the fetch call's enclosing FUNCTION body (not a
// fixed character count), skipping back out through `try`/`catch`/`if`/
// `for`/`while`/`switch`/`else`/`finally`/`do` blocks that are not
// themselves function boundaries, so the inspection window is exactly "the
// rest of the function this call lives in" — matching how a human reads
// the code.

/** Replaces the interior of every string/template literal and comment with
 * spaces (preserving length and line breaks) so brace/paren counting below
 * never trips over a `{`, `}`, `(`, or `)` that only exists inside text. */
function maskNonCode(src: string): string {
  const out = src.split('')
  const n = src.length
  let i = 0
  while (i < n) {
    const c = src[i]
    if (c === '/' && src[i + 1] === '/') {
      let j = i
      while (j < n && src[j] !== '\n') {
        out[j] = ' '
        j++
      }
      i = j
      continue
    }
    if (c === '/' && src[i + 1] === '*') {
      let j = i
      while (j < n && !(src[j] === '*' && src[j + 1] === '/')) {
        if (src[j] !== '\n') out[j] = ' '
        j++
      }
      if (j < n) {
        out[j] = ' '
        out[j + 1] = ' '
        j += 2
      }
      i = j
      continue
    }
    if (c === "'" || c === '"' || c === '`') {
      const quote = c
      let j = i + 1
      out[i] = ' '
      while (j < n && src[j] !== quote) {
        if (src[j] === '\\') {
          if (src[j] !== '\n') out[j] = ' '
          j++
          if (j < n && src[j] !== '\n') out[j] = ' '
          j++
          continue
        }
        if (src[j] !== '\n') out[j] = ' '
        j++
      }
      if (j < n) {
        out[j] = ' '
        j++
      }
      i = j
      continue
    }
    i++
  }
  return out.join('')
}

function findEnclosingBrace(masked: string, pos: number): number {
  let depth = 0
  for (let i = pos - 1; i >= 0; i--) {
    const c = masked[i]
    if (c === '}') depth++
    else if (c === '{') {
      if (depth === 0) return i
      depth--
    }
  }
  return -1
}

function matchingClose(masked: string, openIdx: number): number {
  let d = 0
  for (let i = openIdx; i < masked.length; i++) {
    const c = masked[i]
    if (c === '{') d++
    else if (c === '}') {
      d--
      if (d === 0) return i
    }
  }
  return masked.length
}

function matchingOpenParen(masked: string, closeParenIdx: number): number {
  let d = 0
  for (let i = closeParenIdx; i >= 0; i--) {
    const c = masked[i]
    if (c === ')') d++
    else if (c === '(') {
      d--
      if (d === 0) return i
    }
  }
  return -1
}

function lastWord(text: string): string {
  const m = /([A-Za-z_$][A-Za-z0-9_$]*)\s*$/.exec(text)
  return m ? m[1] : ''
}

const NOT_A_FUNCTION_BOUNDARY_PAREN_OWNERS = ['if', 'for', 'while', 'switch', 'catch']
const NOT_A_FUNCTION_BOUNDARY_BARE_KEYWORDS = ['else', 'try', 'finally', 'do']

/** Walks outward from `idx` through non-function blocks (try/catch/if/for/
 * while/switch/else/finally/do) until it finds the `{` that actually opens
 * a function body (arrow function, `function` declaration/expression, or a
 * method), then returns that body's [open, close) brace range. */
function findEnclosingFunctionBody(masked: string, idx: number): { openIdx: number; closeIdx: number } | null {
  let pos = idx
  while (true) {
    const openIdx = findEnclosingBrace(masked, pos)
    if (openIdx === -1) return null
    const before = masked.slice(0, openIdx).replace(/\s+$/, '')
    if (before.endsWith('=>')) {
      return { openIdx, closeIdx: matchingClose(masked, openIdx) }
    }
    if (before.endsWith(')')) {
      const openParen = matchingOpenParen(masked, before.length - 1)
      if (openParen === -1) {
        pos = openIdx
        continue
      }
      const beforeParen = masked.slice(0, openParen).replace(/\s+$/, '')
      const word = lastWord(beforeParen)
      if (NOT_A_FUNCTION_BOUNDARY_PAREN_OWNERS.includes(word)) {
        pos = openIdx
        continue
      }
      return { openIdx, closeIdx: matchingClose(masked, openIdx) }
    }
    const word = lastWord(before)
    if (NOT_A_FUNCTION_BOUNDARY_BARE_KEYWORDS.includes(word)) {
      pos = openIdx
      continue
    }
    return { openIdx, closeIdx: matchingClose(masked, openIdx) }
  }
}

type MutatingSite = { line: number; method: string; checked: boolean }

// A `fetch(` call passed directly as the first argument to `apiResponse(`
// (lib/api/request.ts) counts as checked without needing `.ok`/`.status`/
// `.json()` in the enclosing function: apiResponse awaits the Response,
// throws ApiError on any non-2xx, and only ever returns on a 2xx — the
// exact guarantee this test otherwise looks for inline. Matches
// `apiResponse(` or `apiResponse<T>(`, any amount of whitespace, then
// `fetch(` starting immediately — i.e. `fetch(...)` is the first thing
// passed in, not merely present somewhere in the same call.
const WRAPPED_BY_API_RESPONSE = /apiResponse(?:\s*<[^()]*>)?\s*\(\s*$/

/** Finds every mutating (POST/PATCH/PUT/DELETE) `fetch(` call in `src` and
 * reports, for each, whether it is checked: either its enclosing function
 * inspects the response (`.ok`, `.status`, or a `.json()` call), or the
 * fetch call is passed directly into `apiResponse(...)`. A resolved fetch
 * promise never implies success on its own — this is what "checked" means
 * here, and `apiResponse` (lib/api/request.ts) provides the same guarantee
 * centrally rather than requiring every call site to inline it. */
function findMutatingFetchSites(src: string): MutatingSite[] {
  const masked = maskNonCode(src)
  const sites: MutatingSite[] = []
  let idx = 0
  while (true) {
    const fIdx = masked.indexOf('fetch(', idx)
    if (fIdx === -1) break
    idx = fIdx + 6
    const after = src.slice(fIdx, fIdx + 500)
    const methodMatch = /method:\s*['"](POST|PATCH|PUT|DELETE)['"]/.exec(after)
    if (!methodMatch) continue
    const wrappedByApiResponse = WRAPPED_BY_API_RESPONSE.test(masked.slice(0, fIdx))
    const body = findEnclosingFunctionBody(masked, fIdx)
    const windowEnd = body ? body.closeIdx : Math.min(masked.length, fIdx + 700)
    const window = masked.slice(fIdx, windowEnd)
    const checked = wrappedByApiResponse || /\.(ok|status)\b|\.json\s*\(\s*\)/.test(window)
    const line = src.slice(0, fIdx).split('\n').length
    sites.push({ line, method: methodMatch[1], checked })
  }
  return sites
}

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    if (entry === 'node_modules' || entry === '.next') continue
    const full = path.join(dir, entry)
    if (statSync(full).isDirectory()) walk(full, out)
    else if (/\.(ts|tsx)$/.test(entry) && !/\.test\.(ts|tsx)$/.test(entry)) out.push(full)
  }
  return out
}

// ─── The allowlist ──────────────────────────────────────────────────────
// Every entry is a mutating fetch whose enclosing function never inspects
// the response, reviewed and deliberately left as is. A mutating fetch NOT
// on this list, found by the walk below, fails the test by name.
const ALLOWLIST: Array<{ file: string; line: number; reason: string }> = [
  {
    file: 'components/nav/PresenceTracker.tsx',
    line: 35,
    reason:
      'Presence heartbeat POST. Best-effort by design (component doc comment) — a dropped beat is corrected by the next 50s tick or the next visibilitychange re-track.',
  },
  {
    file: 'components/catalogue/ProducerHandoffTimeline.tsx',
    // Moved 142 -> 160 by 42-22's d9 re-skin header. Same recordActivity ping.
    line: 160,
    reason:
      'recordActivity() — a listened/compared engagement ping, fire-and-forget. No UI state asserts this succeeded; a dropped ping just means one fewer timeline dot, never a lied-about save.',
  },
  {
    file: 'components/catalogue/ProducerInbox.tsx',
    line: 107,
    reason: 'Same recordActivity() engagement-ping pattern as ProducerHandoffTimeline.tsx:160, same reasoning.',
  },
  {
    file: 'components/catalogue/TimedTrackPlayer.tsx',
    // Moved 243 -> 295 by 42-21's d9 re-skin (role-table header), then 295 -> 310
    // when the solid-vs-dashed amber rule was recorded there. Same call site,
    // byte-identical each time, same reason.
    line: 310,
    reason:
      "One-time waveform-peaks backfill PATCH, explicitly documented at the call site as best-effort: the current viewer already has the real shape in memory, and a failed write-back just means the next opener triggers another one-time decode. Self-healing by design, not a user-facing save.",
  },
  {
    file: 'components/messages/DockedWidget.tsx',
    line: 127,
    reason:
      'Auto-read-on-open POST (marks a DM thread read). No UI claims "read" off this call; a dropped mark is retried the next time the thread is opened.',
  },
  {
    file: 'components/messages/ConversationView.tsx',
    line: 113,
    reason:
      'Same auto-read-on-open pattern as DockedWidget.tsx:127 (comment at the call site: "best-effort, no await"), same reasoning.',
  },
  {
    file: 'components/selects-player/SelectsPlayer.tsx',
    line: 120,
    reason:
      'postEngagement() — buyer-side listening telemetry, documented at the call site as a background signal that must never surface an error to the viewer.',
  },
]

const ALLOWLIST_KEYS = new Set(ALLOWLIST.map(e => `${e.file}:${e.line}`))

describe('every mutating fetch call site either inspects its response or is an explicit, reasoned exemption', () => {
  const ROOTS = ['app', 'components']
  const files = ROOTS.flatMap(root => walk(path.join(process.cwd(), root)))

  it('walked a non-trivial tree, so a passing result means something', () => {
    expect(files.length).toBeGreaterThan(400)
  })

  it('found a plausible number of mutating fetch call sites, so the detector is not vacuously matching nothing', () => {
    let mutatingCount = 0
    for (const file of files) {
      mutatingCount += findMutatingFetchSites(readFileSync(file, 'utf8')).length
    }
    expect(mutatingCount).toBeGreaterThan(200)
  })

  it('the unchecked set equals the allowlist, by file and line, exactly', () => {
    const uncheckedKeys: string[] = []
    for (const file of files) {
      const rel = path.relative(process.cwd(), file)
      for (const site of findMutatingFetchSites(readFileSync(file, 'utf8'))) {
        if (!site.checked) uncheckedKeys.push(`${rel}:${site.line}`)
      }
    }
    expect(new Set(uncheckedKeys)).toEqual(ALLOWLIST_KEYS)
  })

  it('every allowlist entry carries a one-line reason — no silent exemptions', () => {
    for (const entry of ALLOWLIST) {
      expect(entry.reason.trim().length).toBeGreaterThan(0)
    }
  })
})

describe('POSITIVE CONTROL: the detector can tell a real check apart from none', () => {
  it('flags a mutating fetch whose enclosing function never reads the response', () => {
    const src = `
      async function save() {
        await fetch('/api/thing', { method: 'PATCH' })
        doSomethingElse()
      }
    `
    const sites = findMutatingFetchSites(src)
    expect(sites).toHaveLength(1)
    expect(sites[0].checked).toBe(false)
  })

  it('does NOT flag the same call once the function checks res.ok', () => {
    const src = `
      async function save() {
        const res = await fetch('/api/thing', { method: 'PATCH' })
        if (!res.ok) throw new Error('failed')
      }
    `
    const sites = findMutatingFetchSites(src)
    expect(sites).toHaveLength(1)
    expect(sites[0].checked).toBe(true)
  })

  it('does NOT flag a call whose check is on the far side of a long inline body, past any fixed character window', () => {
    const longComment = Array.from({ length: 40 }, (_, i) => `        // padding line ${i} to push the check well past 700 characters`).join('\n')
    const src = `
      async function save() {
        const res = await fetch('/api/thing', {
          method: 'PATCH',
${longComment}
        })
        if (!res.ok) throw new Error('failed')
      }
    `
    const sites = findMutatingFetchSites(src)
    expect(sites).toHaveLength(1)
    expect(sites[0].checked).toBe(true)
  })

  it('DOES flag a call whose check lives in a sibling function, never the one the call is actually in', () => {
    const src = `
      function recordPing(id) {
        fetch('/api/ping/' + id, { method: 'POST' }).catch(() => undefined)
      }
      async function unrelatedSave() {
        const res = await fetch('/api/thing', { method: 'PATCH' })
        if (!res.ok) throw new Error('failed')
      }
    `
    const sites = findMutatingFetchSites(src)
    expect(sites).toHaveLength(2)
    expect(sites[0].checked).toBe(false)
    expect(sites[1].checked).toBe(true)
  })

  it('does NOT flag a check that happens after the whole try/catch, in the enclosing function body', () => {
    const src = `
      async function save() {
        let res
        try {
          res = await fetch('/api/thing', { method: 'PATCH' })
        } catch {
          return
        }
        if (!res.ok) throw new Error('failed')
      }
    `
    const sites = findMutatingFetchSites(src)
    expect(sites).toHaveLength(1)
    expect(sites[0].checked).toBe(true)
  })

  it('DOES flag a mutating fetch passed to apiResponse once apiResponse is removed from the picture — a bare unchecked fetch must still fail, apiResponse recognition is not a blanket exemption', () => {
    const src = `
      async function save() {
        await fetch('/api/thing', { method: 'PATCH' })
      }
    `
    const sites = findMutatingFetchSites(src)
    expect(sites).toHaveLength(1)
    expect(sites[0].checked).toBe(false)
  })

  it('does NOT flag a mutating fetch passed directly into apiResponse(...)', () => {
    const src = `
      async function save() {
        await apiResponse(
          fetch('/api/thing', { method: 'PATCH' }),
          'Not saved. Try again.'
        )
      }
    `
    const sites = findMutatingFetchSites(src)
    expect(sites).toHaveLength(1)
    expect(sites[0].checked).toBe(true)
  })

  it('does NOT flag a mutating fetch passed into a generic apiResponse<T>(...)', () => {
    const src = `
      async function save() {
        await apiResponse<{ id: string }>(
          fetch('/api/thing', { method: 'POST' }),
          'Not saved. Try again.'
        )
      }
    `
    const sites = findMutatingFetchSites(src)
    expect(sites).toHaveLength(1)
    expect(sites[0].checked).toBe(true)
  })

  it('DOES flag a mutating fetch that merely sits near an apiResponse call without being passed into it — apiResponse recognition requires the fetch to be the thing actually passed in, not just nearby', () => {
    const src = `
      async function save() {
        const req = fetch('/api/thing', { method: 'PATCH' })
        await apiResponse(Promise.resolve(new Response()))
        return req
      }
    `
    const sites = findMutatingFetchSites(src)
    expect(sites).toHaveLength(1)
    expect(sites[0].checked).toBe(false)
  })
})
