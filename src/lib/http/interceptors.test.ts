import axios from 'axios'
import { describe, expect, it, vi } from 'vitest'
import {
  errorBody,
  failWithNetworkError,
  failWithTimeout,
  failureOf,
  hangUntilAborted,
  recordRequests,
  respondWith,
  setup,
} from '@/test/http-adapter'
import { attachInterceptors } from './interceptors'
import type { SessionExpiredEvent } from './session-events'

describe('request interceptor', () => {
  it('adds Authorization: Bearer when a session token exists', async () => {
    const { instance, requests } = setup(respondWith({ data: {} }), { getToken: () => 'tok_123' })

    await instance.get('/me/profile')

    expect(requests[0]?.headers.get('Authorization')).toBe('Bearer tok_123')
  })

  it('omits Authorization when there is no token', async () => {
    const { instance, requests } = setup(respondWith({ data: {} }))

    await instance.get('/nfts')

    expect(requests[0]?.headers.has('Authorization')).toBe(false)
  })

  it('reads the token on every request, so a new session is picked up', async () => {
    let token: string | null = null
    const { instance, requests } = setup(respondWith({ data: {} }), { getToken: () => token })

    await instance.get('/a')
    token = 'tok_new'
    await instance.get('/b')

    expect(requests[0]?.headers.has('Authorization')).toBe(false)
    expect(requests[1]?.headers.get('Authorization')).toBe('Bearer tok_new')
  })

  it('adds X-Guest-Id when a guest id exists and omits it otherwise', async () => {
    let guestId: string | null = 'guest-uuid'
    const { instance, requests } = setup(respondWith({ data: {} }), { getGuestId: () => guestId })

    await instance.get('/cart')
    guestId = null
    await instance.get('/cart')

    expect(requests[0]?.headers.get('X-Guest-Id')).toBe('guest-uuid')
    expect(requests[1]?.headers.has('X-Guest-Id')).toBe(false)
  })

  it('sends both Authorization and X-Guest-Id (needed by POST /cart/merge)', async () => {
    const { instance, requests } = setup(respondWith({ data: {} }), {
      getToken: () => 'tok',
      getGuestId: () => 'g',
    })

    await instance.post('/cart/merge')

    expect(requests[0]?.headers.get('Authorization')).toBe('Bearer tok')
    expect(requests[0]?.headers.get('X-Guest-Id')).toBe('g')
  })

  it('generates a fresh X-Request-Id per request', async () => {
    let counter = 0
    const { instance, requests } = setup(respondWith({ data: {} }), {
      createRequestId: () => `req-${String(++counter)}`,
    })

    await instance.get('/a')
    await instance.get('/b')

    expect(requests.map((r) => r.headers.get('X-Request-Id'))).toEqual(['req-1', 'req-2'])
  })

  it('does not overwrite headers the caller set explicitly', async () => {
    const { instance, requests } = setup(respondWith({ data: {} }), {
      getToken: () => 'tok',
      getGuestId: () => 'g',
    })

    await instance.get('/x', {
      headers: {
        Authorization: 'Bearer other',
        'X-Request-Id': 'mine',
        'X-Guest-Id': 'other-guest',
      },
    })

    expect(requests[0]?.headers.get('Authorization')).toBe('Bearer other')
    expect(requests[0]?.headers.get('X-Request-Id')).toBe('mine')
    expect(requests[0]?.headers.get('X-Guest-Id')).toBe('other-guest')
  })

  it('uses the default uuid generator when none is injected', async () => {
    const expired: SessionExpiredEvent[] = []
    const recorded = recordRequests(respondWith({ data: {} }))
    const instance = axios.create({ adapter: recorded.adapter })
    attachInterceptors(instance, {
      getToken: () => null,
      getGuestId: () => null,
      onSessionExpired: (event) => expired.push(event),
    })

    await instance.get('/x')

    expect(recorded.requests[0]?.headers.get('X-Request-Id')).toMatch(/^[0-9a-f-]{36}$/)
  })

  it('returns a function that ejects both interceptors', async () => {
    const recorded = recordRequests(respondWith({ status: 500, data: null }))
    const instance = axios.create({ adapter: recorded.adapter })
    const detach = attachInterceptors(instance, {
      getToken: () => 'tok',
      getGuestId: () => null,
      onSessionExpired: vi.fn(),
    })

    detach()
    let caught: unknown
    try {
      await instance.get('/x')
    } catch (error: unknown) {
      caught = error
    }

    expect(axios.isAxiosError(caught)).toBe(true)
    expect(recorded.requests[0]?.headers.has('Authorization')).toBe(false)
  })
})

describe('request interceptor: credentials only go to the API', () => {
  const credentials = { getToken: () => 'tok', getGuestId: () => 'guest' }

  async function headersSentTo(
    url: string,
    baseURL: string,
  ): Promise<{ auth: boolean; guest: boolean; requestId: boolean }> {
    const { instance, requests } = setup(respondWith({ data: {} }), credentials, baseURL)
    await instance.get(url)
    const headers = requests[0]?.headers
    return {
      auth: headers?.has('Authorization') ?? false,
      guest: headers?.has('X-Guest-Id') ?? false,
      requestId: headers?.has('X-Request-Id') ?? false,
    }
  }

  it.each([
    ['a relative path under a relative baseURL', '/me/profile', '/api'],
    ['a relative path under an absolute baseURL', '/me/profile', 'https://api.example.test/v1'],
    [
      'an absolute URL on the baseURL origin',
      'https://api.example.test/v1/x',
      'https://api.example.test/v1',
    ],
    [
      'an absolute URL on the page origin when baseURL is relative',
      `${window.location.origin}/api/x`,
      '/api',
    ],
  ])('sends the token and guest id for %s', async (_label, url, baseURL) => {
    expect(await headersSentTo(url, baseURL)).toEqual({ auth: true, guest: true, requestId: true })
  })

  it.each([
    ['another origin', 'https://other.example.test/x', 'https://api.example.test/v1'],
    ['an absolute third-party URL with a relative baseURL', 'https://evil.example.test/x', '/api'],
    ['a protocol-relative URL', '//evil.example.test/x', '/api'],
    [
      'another port of the same host',
      'https://api.example.test:8443/x',
      'https://api.example.test/v1',
    ],
  ])('withholds the token and guest id for %s', async (_label, url, baseURL) => {
    expect(await headersSentTo(url, baseURL)).toEqual({
      auth: false,
      guest: false,
      requestId: true,
    })
  })
})

describe('response interceptor: every ApiError kind', () => {
  it('passes 2xx responses through unchanged', async () => {
    const { instance } = setup(respondWith({ data: { ok: true } }))

    const response = await instance.get<{ ok: boolean }>('/x')

    expect(response.data).toEqual({ ok: true })
  })

  it('kind http: contract error body with status, code, message, fieldErrors, requestId', async () => {
    const { instance } = setup(
      respondWith({
        status: 400,
        data: errorBody('VALIDATION_ERROR', 400, {
          fieldErrors: { email: [{ code: 'INVALID_FORMAT', message: 'E-mail inválido' }] },
        }),
      }),
    )

    const error = await failureOf(instance.post('/auth/login', {}))

    expect(error).toMatchObject({
      kind: 'http',
      status: 400,
      code: 'VALIDATION_ERROR',
      message: 'mensagem para VALIDATION_ERROR',
      requestId: 'req-from-body',
    })
    expect(error.fieldErrors?.email?.[0]?.code).toBe('INVALID_FORMAT')
  })

  it('kind http: 503 carries retryAfterMs', async () => {
    const { instance } = setup(
      respondWith({
        status: 503,
        data: errorBody('SERVICE_UNAVAILABLE', 503, { retryAfterMs: 1000 }),
        headers: { 'retry-after': '1' },
      }),
    )

    const error = await failureOf(instance.get('/nfts'))

    expect(error).toMatchObject({ kind: 'http', status: 503, retryAfterMs: 1000 })
  })

  it('kind network: no response from the server', async () => {
    const { instance } = setup(failWithNetworkError())

    const error = await failureOf(instance.get('/nfts'))

    expect(error).toMatchObject({ kind: 'network', code: 'NETWORK_ERROR' })
    expect(error.status).toBeUndefined()
  })

  it.each(['ECONNABORTED', 'ETIMEDOUT'] as const)('kind timeout: %s', async (code) => {
    const { instance } = setup(failWithTimeout(code))

    const error = await failureOf(instance.get('/nfts'))

    expect(error).toMatchObject({ kind: 'timeout', code: 'TIMEOUT' })
  })

  it('kind aborted: the AbortSignal fires while the request is in flight', async () => {
    const { instance } = setup(hangUntilAborted())
    const controller = new AbortController()

    const pending = failureOf(instance.get('/nfts', { signal: controller.signal }))
    controller.abort()
    const error = await pending

    expect(error).toMatchObject({ kind: 'aborted', code: 'ABORTED' })
  })

  it('kind aborted: the AbortSignal was already aborted before sending', async () => {
    const { instance, requests } = setup(respondWith({ data: {} }))
    const controller = new AbortController()
    controller.abort()

    const error = await failureOf(instance.get('/nfts', { signal: controller.signal }))

    expect(error).toMatchObject({ kind: 'aborted', code: 'ABORTED' })
    expect(requests).toHaveLength(0)
  })

  it('attaches the request id sent by the client when the server did not echo one', async () => {
    const { instance } = setup(respondWith({ status: 500, data: '<html></html>' }))

    const error = await failureOf(instance.get('/x'))

    expect(error.requestId).toBe('generated-id')
    expect(error.code).toBe('INTERNAL_ERROR')
  })
})
