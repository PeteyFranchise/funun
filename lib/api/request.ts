// ─── apiResponse ───────────────────────────────────────────────────────
// A single, tested place to classify the Response from a mutating API
// call made by client code. A resolved fetch promise never implies the
// mutation succeeded — fetch only rejects on a network failure or an
// abort, never on a non-2xx response, so every caller that skips this and
// reads nothing off the Response is treating "the request round-tripped"
// as "the write happened." This module's guarantee is the classification
// of whatever Response promise it is handed: NetworkError on rejection,
// AbortError re-thrown unchanged, ApiError on non-2xx (with the JSON error
// body parsed when present), and the parsed JSON body (or undefined) on a
// 2xx. It never implies success merely because the promise resolved.
//
// It does NOT call fetch. The route literal, every dynamic path segment's
// encoding, and the request method/headers/body all live at the call
// site, where the owner of that string is. An earlier version of this
// module took a URL string and fetched it directly — a shared sink that
// CodeQL flagged as js/request-forgery. Adding a same-origin guard in
// front of that sink did not clear the finding, and should not have:
// a caller could still pass `/api/vault/abc/../../admin/action`, which
// starts with a single slash and resolves same-origin to
// `/api/admin/action`, so the "guard" let the caller choose the complete
// path either way. Removing the fetch call removes the sink itself —
// there is no longer a function here that takes a string and reaches a
// host with it.
//
// `assertSameOriginPath` stays exported below as a reusable predicate for
// code that wants to assert a string looks like a same-origin path. It is
// not on this module's call path, and it never was a substitute for
// keeping the fetch call — and its route literal and segment encoding —
// at the call site.
//
// Pure — no React, no DOM beyond the global fetch/Response/AbortSignal the
// browser already provides. Named exports only.

export class InvalidRequestUrlError extends Error {
  readonly url: string

  constructor(url: string) {
    super('Not a same-origin path. Pass a path beginning with a single slash.')
    this.name = 'InvalidRequestUrlError'
    this.url = url
  }
}

export function assertSameOriginPath(url: string): string {
  if (!url.startsWith('/') || url.startsWith('//') || url.startsWith('/\\')) {
    throw new InvalidRequestUrlError(url)
  }
  return url
}

export class ApiError extends Error {
  readonly status: number
  readonly body: unknown

  constructor(message: string, status: number, body?: unknown) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.body = body
  }
}

export class NetworkError extends Error {
  readonly cause?: unknown

  constructor(message: string, cause?: unknown) {
    super(message)
    this.name = 'NetworkError'
    this.cause = cause
  }
}

function isAbortError(err: unknown): boolean {
  return (
    err instanceof DOMException && err.name === 'AbortError'
  ) || (
    typeof err === 'object' && err !== null && (err as { name?: unknown }).name === 'AbortError'
  )
}

async function safeErrorMessage(response: Response, fallback: string): Promise<{ message: string; body: unknown }> {
  // 204/205 bodies are empty by spec — never attempt to parse them.
  if (response.status === 204 || response.status === 205) {
    return { message: fallback, body: null }
  }
  const contentType = response.headers.get('content-type') ?? ''
  if (!contentType.includes('application/json')) {
    return { message: fallback, body: null }
  }
  try {
    const body = await response.json()
    const message =
      typeof body === 'object' && body !== null && typeof (body as { error?: unknown }).error === 'string'
        ? (body as { error: string }).error
        : fallback
    return { message: message.trim() || fallback, body }
  } catch {
    return { message: fallback, body: null }
  }
}

/**
 * Awaits `request` (a `fetch(...)` call the caller builds itself) and
 * resolves with the parsed JSON body on a 2xx response. Throws `ApiError`
 * on every non-2xx response (parsing a JSON error body when present,
 * falling back to a generic message when not), `NetworkError` when the
 * request promise rejects for a reason other than an abort, and re-throws
 * the original `AbortError` unchanged so callers can tell a cancelled
 * request apart from a failed one.
 *
 * A 204 (or any response with no JSON body) resolves to `undefined`.
 */
export async function apiResponse<T = unknown>(
  request: Promise<Response>,
  fallbackErrorMessage = 'Could not complete the request. Try again.'
): Promise<T> {
  let response: Response
  try {
    response = await request
  } catch (err) {
    if (isAbortError(err)) throw err
    throw new NetworkError('Could not reach Funūn. Check your connection and try again.', err)
  }

  if (!response.ok) {
    const { message, body } = await safeErrorMessage(response, fallbackErrorMessage)
    throw new ApiError(message, response.status, body)
  }

  if (response.status === 204 || response.status === 205) {
    return undefined as T
  }

  const contentType = response.headers.get('content-type') ?? ''
  if (!contentType.includes('application/json')) {
    return undefined as T
  }

  try {
    return (await response.json()) as T
  } catch {
    // A 2xx with an unparsable body is not a mutation failure — the write
    // already happened server-side — but the caller gets nothing back.
    return undefined as T
  }
}
