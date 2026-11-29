// ─── apiRequest ────────────────────────────────────────────────────────
// A single, tested place to call a mutating API route from client code. A
// resolved fetch promise never implies the mutation succeeded — fetch only
// rejects on a network failure or an abort, never on a non-2xx response, so
// every caller that skips this and reads nothing off the Response is
// treating "the request round-tripped" as "the write happened." This is
// the fix: one call site, one guarantee.
//
// Pure — no React, no DOM beyond the global fetch/Response/AbortSignal the
// browser already provides. Named exports only.

// ─── same-origin only ──────────────────────────────────────────────────
// CodeQL flagged `fetch(url, init)` as js/request-forgery (critical), and
// it was right to: the helper took any string and fetched it, so a server
// caller passing user input would have had a textbook SSRF. Every one of
// this helper's callers passes a same-origin path beginning `/api/`, so
// that is now the only shape it accepts and the dangerous use is
// unrepresentable rather than merely unused.
//
// `//evil.test/x` is rejected explicitly: it begins with a slash but is
// protocol-relative, so the browser resolves it cross-origin.

// The one origin this helper may ever reach. In a browser that is the page
// the user is already on; the constant fallback keeps the module importable
// and still refuses to reach anywhere real.
const SAME_ORIGIN_BASE =
  typeof window !== 'undefined' && window.location
    ? window.location.origin
    : 'http://localhost'

export class InvalidRequestUrlError extends Error {
  readonly url: string

  constructor(url: string) {
    super('apiRequest only calls same origin paths. Pass a path beginning with a single slash.')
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
 * Calls `fetch(url, init)` and resolves with the parsed JSON body on a 2xx
 * response. Throws `ApiError` on every non-2xx response (parsing a JSON
 * error body when present, falling back to a generic message when not),
 * `NetworkError` when fetch itself rejects for a reason other than an
 * abort, and re-throws the original `AbortError` unchanged so callers can
 * tell a cancelled request apart from a failed one.
 *
 * A 204 (or any response with no JSON body) resolves to `undefined`.
 */
export async function apiRequest<T = unknown>(
  url: string,
  init?: RequestInit,
  fallbackErrorMessage = 'Could not complete the request. Try again.'
): Promise<T> {
  // Validated INLINE, not only via assertSameOriginPath, for two reasons.
  // CodeQL does not recognise a cross function guard as a barrier, so the
  // taint survived the extracted helper. More importantly the request is
  // then built against a FIXED origin, which makes the host structurally
  // unreachable from the argument rather than merely checked.
  if (!url.startsWith('/') || url.startsWith('//') || url.startsWith('/\\')) {
    throw new InvalidRequestUrlError(url)
  }
  const safeUrl = new URL(url, SAME_ORIGIN_BASE)
  if (safeUrl.origin !== new URL(SAME_ORIGIN_BASE).origin) {
    throw new InvalidRequestUrlError(url)
  }

  let response: Response
  try {
    response = await fetch(safeUrl, init)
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
