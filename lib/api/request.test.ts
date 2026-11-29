import {
  apiRequest,
  ApiError,
  NetworkError,
  assertSameOriginPath,
  InvalidRequestUrlError,
} from './request'

describe('apiRequest', () => {
  afterEach(() => {
    jest.restoreAllMocks()
  })

  it('resolves with the parsed JSON body on a 2xx response', async () => {
    global.fetch = jest.fn().mockResolvedValueOnce(
      new Response(JSON.stringify({ data: { id: 'abc' } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    ) as typeof fetch

    const result = await apiRequest<{ data: { id: string } }>('/api/thing', { method: 'PATCH' })
    expect(result).toEqual({ data: { id: 'abc' } })
  })

  it('resolves with undefined on a 204 No Content', async () => {
    global.fetch = jest.fn().mockResolvedValueOnce(new Response(null, { status: 204 })) as typeof fetch

    const result = await apiRequest('/api/thing', { method: 'DELETE' })
    expect(result).toBeUndefined()
  })

  it('resolves with undefined on a 2xx response with a non-JSON body', async () => {
    global.fetch = jest.fn().mockResolvedValueOnce(
      new Response('ok', { status: 200, headers: { 'Content-Type': 'text/plain' } })
    ) as typeof fetch

    const result = await apiRequest('/api/thing', { method: 'POST' })
    expect(result).toBeUndefined()
  })

  it('throws ApiError on a non-2xx response, carrying status and the server message', async () => {
    global.fetch = jest.fn().mockResolvedValueOnce(
      new Response(JSON.stringify({ error: 'That split sheet is already signed.' }), {
        status: 409,
        headers: { 'Content-Type': 'application/json' },
      })
    ) as typeof fetch

    await expect(apiRequest('/api/thing', { method: 'PATCH' })).rejects.toMatchObject({
      name: 'ApiError',
      status: 409,
      message: 'That split sheet is already signed.',
    })
  })

  it('throws ApiError with a fallback message when the error body is absent', async () => {
    global.fetch = jest.fn().mockResolvedValueOnce(new Response(null, { status: 500 })) as typeof fetch

    await expect(
      apiRequest('/api/thing', { method: 'PATCH' }, 'Could not save. Try again.')
    ).rejects.toMatchObject({ name: 'ApiError', status: 500, message: 'Could not save. Try again.' })
  })

  it('throws ApiError with a fallback message when the error body is not JSON', async () => {
    global.fetch = jest.fn().mockResolvedValueOnce(
      new Response('<html>500</html>', { status: 500, headers: { 'Content-Type': 'text/html' } })
    ) as typeof fetch

    await expect(
      apiRequest('/api/thing', { method: 'PATCH' }, 'Could not save. Try again.')
    ).rejects.toMatchObject({ name: 'ApiError', status: 500, message: 'Could not save. Try again.' })
  })

  it('throws ApiError with a fallback message when the error body has no usable "error" field', async () => {
    global.fetch = jest.fn().mockResolvedValueOnce(
      new Response(JSON.stringify({ ok: false }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      })
    ) as typeof fetch

    await expect(
      apiRequest('/api/thing', { method: 'PATCH' }, 'Could not save. Try again.')
    ).rejects.toMatchObject({ name: 'ApiError', status: 400, message: 'Could not save. Try again.' })
  })

  it('throws NetworkError when fetch rejects for a non-abort reason', async () => {
    global.fetch = jest.fn().mockRejectedValueOnce(new TypeError('Failed to fetch')) as typeof fetch

    await expect(apiRequest('/api/thing', { method: 'POST' })).rejects.toMatchObject({
      name: 'NetworkError',
    })
  })

  it('re-throws the original AbortError unchanged, never wrapping it as NetworkError or ApiError', async () => {
    const abortError = new DOMException('The operation was aborted.', 'AbortError')
    global.fetch = jest.fn().mockRejectedValueOnce(abortError) as typeof fetch

    await expect(apiRequest('/api/thing', { method: 'POST' })).rejects.toBe(abortError)
  })

  it('POSITIVE CONTROL: a genuinely different rejection (not an AbortError) is NOT mistaken for one — proves the abort check discriminates rather than passing everything through', async () => {
    const plainRejection = new Error('ECONNRESET')
    global.fetch = jest.fn().mockRejectedValueOnce(plainRejection) as typeof fetch

    const caught = await apiRequest('/api/thing', { method: 'POST' }).catch(e => e)
    expect(caught).toBeInstanceOf(NetworkError)
    expect(caught).not.toBe(plainRejection)
  })

  it('a resolved fetch promise alone never implies success — a 2xx check is required before trusting the body', async () => {
    // This is the defect the whole module exists to prevent: fetch() only
    // rejects on network failure or abort, so a non-2xx response is a
    // RESOLVED promise. Confirm apiRequest does not treat resolution as
    // success for a server error response.
    global.fetch = jest.fn().mockResolvedValueOnce(
      new Response(JSON.stringify({ error: 'Validation failed' }), {
        status: 422,
        headers: { 'Content-Type': 'application/json' },
      })
    ) as typeof fetch

    let threw = false
    try {
      await apiRequest('/api/thing', { method: 'PATCH' })
    } catch (err) {
      threw = true
      expect(err).toBeInstanceOf(ApiError)
    }
    expect(threw).toBe(true)
  })
})

describe('assertSameOriginPath — the js/request-forgery guard', () => {
  it('accepts the same origin paths every caller actually passes', () => {
    for (const ok of ['/api/vault/abc', '/api/vault/abc/tracks/def', '/api/collaborators/x']) {
      expect(assertSameOriginPath(ok)).toBe(ok)
    }
  })

  it('REFUSES an absolute URL, which is the SSRF shape CodeQL flagged', () => {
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

  it('apiRequest itself refuses before it ever calls fetch', async () => {
    const spy = jest.fn()
    const original = global.fetch
    global.fetch = spy as unknown as typeof fetch
    try {
      await expect(apiRequest('https://evil.test/steal', { method: 'POST' })).rejects.toThrow(
        InvalidRequestUrlError
      )
      expect(spy).not.toHaveBeenCalled()
    } finally {
      global.fetch = original
    }
  })
})
