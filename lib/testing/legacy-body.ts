// Shared helper for the Task 2 "legacy branch has not drifted" tests.
//
// The four split-sheet RPC-flag test files each assert that a route's
// handleLegacy function is byte-identical to what it was before the RPC
// flag existed. They used to prove that by diffing against `origin/main`
// via `git show`, which does not resolve under CI's default depth-1
// checkout (actions/checkout@v4, no fetch-depth override) and fails the
// build on every PR. This helper replaces the git-based baseline with a
// committed sha256 hash of the legacy body, computed once from the known-
// correct source and embedded as a constant in each test file. Drift
// detection is identical in power -- any character added, removed, or
// reordered inside the extracted span changes the hash -- with no git
// dependency and no 1400-line fixture duplicated across four files.

import { readFileSync } from 'node:fs'
import path from 'node:path'
import { createHash } from 'node:crypto'

// Reads routeRelPath from disk, finds the line whose trimmed content
// equals startMarker, then finds the first line AFTER it that is exactly
// "}" at column 0 (every other closing brace inside a handler body is
// indented, so this is the function's own closing brace). Returns the
// inclusive slice, joined by newline.
//
// Throws loudly if either marker is missing, so a future refactor of the
// route fails the test with a clear instruction instead of silently
// comparing an empty string.
export function extractLegacyBody(routeRelPath: string, startMarker: string): string {
  const absPath = path.join(process.cwd(), routeRelPath)
  const source = readFileSync(absPath, 'utf8')
  const lines = source.split('\n')

  const startIndex = lines.findIndex(l => l.trim() === startMarker)
  if (startIndex === -1) {
    throw new Error(
      `extractLegacyBody: start marker ${JSON.stringify(startMarker)} not found in ${routeRelPath}. ` +
        `The route was likely refactored -- update the marker and the committed hash in the same commit.`
    )
  }

  const endIndex = lines.findIndex((l, i) => i > startIndex && l === '}')
  if (endIndex === -1) {
    throw new Error(
      `extractLegacyBody: no column-0 closing brace found after the start marker in ${routeRelPath}. ` +
        `The route was likely refactored -- update the marker and the committed hash in the same commit.`
    )
  }

  return lines.slice(startIndex, endIndex + 1).join('\n')
}

// sha256 hex digest of extractLegacyBody's result, for a committed
// baseline comparison with no git dependency.
export function legacyBodyHash(routeRelPath: string, startMarker: string): string {
  return createHash('sha256').update(extractLegacyBody(routeRelPath, startMarker)).digest('hex')
}
