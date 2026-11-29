import {
  apiResponse,
  ApiError,
  NetworkError,
  assertSameOriginPath,
  InvalidRequestUrlError,
} from './request'

describe('apiResponse', () => {
  afterEach(() => {
    jest.restoreAllMocks()
  })

  it('resolves with the parsed JSON body on a 2xx response', async () => {
    const request = Promise.resolve(
      new Response(JSON.stringify({ data: { id: 'abc' } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    )

    const result = await apiResponse<{ data: { id: string } }>(request)
    expect(result).toEqual({ data: { id: 'abc' } })
  })

  it('resolves with undefined on a 204 No Content', async () => {
    const request = Promise.resolve(new Response(null, { status: 204 }))

    const result = await apiResponse(request)
    expect(result).toBeUndefined()
  })

  it('resolves with undefined on a 2xx response with a non-JSON body', async () => {
    const request = Promise.resolve(
      new Response('ok', { status: 200, headers: { 'Content-Type': 'text/plain' } })
    )

    const result = await apiResponse(request)
    expect(result).toBeUndefined()
  })

  it('throws ApiError on a non-2xx response, carrying status and the server message', async () => {
    const request = Promise.resolve(
      new Response(JSON.stringify({ error: 'That split sheet is already signed.' }), {
        status: 409,
        headers: { 'Content-Type': 'application/json' },
      })
    )

    await expect(apiResponse(request)).rejects.toMatchObject({
      name: 'ApiError',
      status: 409,
      message: 'That split sheet is already signed.',
    })
  })

  it('throws ApiError with a fallback message when the error body is absent', async () => {
    const request = Promise.resolve(new Response(null, { status: 500 }))

    await expect(apiResponse(request, 'Could not save. Try again.')).rejects.toMatchObject({
      name: 'ApiError',
      status: 500,
      message: 'Could not save. Try again.',
    })
  })

  it('throws ApiError with a fallback message when the error body is not JSON', async () => {
    const request = Promise.resolve(
      new Response('<html>500</html>', { status: 500, headers: { 'Content-Type': 'text/html' } })
    )

    await expect(apiResponse(request, 'Could not save. Try again.')).rejects.toMatchObject({
      name: 'ApiError',
      status: 500,
      message: 'Could not save. Try again.',
    })
  })

  it('throws ApiError with a fallback message when the error body has no usable "error" field', async () => {
    const request = Promise.resolve(
      new Response(JSON.stringify({ ok: false }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      })
    )

    await expect(apiResponse(request, 'Could not save. Try again.')).rejects.toMatchObject({
      name: 'ApiError',
      status: 400,
      message: 'Could not save. Try again.',
    })
  })

  it('throws NetworkError when the request promise rejects for a non-abort reason', async () => {
    const request = Promise.reject(new TypeError('Failed to fetch'))

    await expect(apiResponse(request)).rejects.toMatchObject({
      name: 'NetworkError',
    })
  })

  it('re-throws the original AbortError unchanged, never wrapping it as NetworkError or ApiError', async () => {
    const abortError = new DOMException('The operation was aborted.', 'AbortError')
    const request = Promise.reject(abortError)

    await expect(apiResponse(request)).rejects.toBe(abortError)
  })

  it('POSITIVE CONTROL: a genuinely different rejection (not an AbortError) is NOT mistaken for one — proves the abort check discriminates rather than passing everything through', async () => {
    const plainRejection = new Error('ECONNRESET')
    const request = Promise.reject(plainRejection)

    const caught = await apiResponse(request).catch(e => e)
    expect(caught).toBeInstanceOf(NetworkError)
    expect(caught).not.toBe(plainRejection)
  })

  it('a resolved fetch promise alone never implies success — a 2xx check is required before trusting the body', async () => {
    // This is the defect the whole module exists to prevent: fetch() only
    // rejects on network failure or abort, so a non-2xx response is a
    // RESOLVED promise. Confirm apiResponse does not treat resolution as
    // success for a server error response.
    const request = Promise.resolve(
      new Response(JSON.stringify({ error: 'Validation failed' }), {
        status: 422,
        headers: { 'Content-Type': 'application/json' },
      })
    )

    let threw = false
    try {
      await apiResponse(request)
    } catch (err) {
      threw = true
      expect(err).toBeInstanceOf(ApiError)
    }
    expect(threw).toBe(true)
  })
})

describe('assertSameOriginPath — a reusable same-origin predicate, no longer on the apiResponse call path', () => {
  it('accepts the same origin paths every caller actually passes', () => {
    for (const ok of ['/api/vault/abc', '/api/vault/abc/tracks/def', '/api/collaborators/x']) {
      expect(assertSameOriginPath(ok)).toBe(ok)
    }
  })

  it('REFUSES an absolute URL', () => {
    expect(() => assertSameOriginPath('https://evil.test/steal')).toThrow(InvalidRequestUrlError)
    expect(() => assertSameOriginPath('http://169.254.169.254/latest/meta-data/')).toThrow(
      InvalidRequestUrlError
    )
  })

  it('REFUSES a protocol relative URL, which begins with a slash but leaves the origin', () => {
    expect(() => assertSameOriginPath('//evil.test/steal')).toThrow(InvalidRequestUrlError)
  })

  it('REFUSES a bare or relative path that could resolve anywhere', () => {
    expect(() => assertSameOriginPath('api/vault/abc')).toThrow(InvalidRequestUrlError)
    expect(() => assertSameOriginPath('')).toThrow(InvalidRequestUrlError)
  })

  it('does NOT catch a same-origin-shaped traversal — documented limitation, not a regression: this predicate only ever asserted "starts with a single slash and is not protocol-relative", never "resolves to the path the caller intended"; it is not on the apiResponse call path for exactly this reason', () => {
    expect(assertSameOriginPath('/api/vault/abc/../../admin/action')).toBe(
      '/api/vault/abc/../../admin/action'
    )
  })
})
