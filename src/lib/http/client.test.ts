import type { AxiosAdapter } from 'axios'
import { afterEach, beforeEach, describe, expect, expectTypeOf, it, vi } from 'vitest'
import * as z from 'zod'
import {
  errorBody,
  failWithNetworkError,
  hangUntilAborted,
  recordRequests,
  respondWith,
} from '@/test/http-adapter'
import { isApiError, type ApiError } from './api-error'
import {
  HTTP_TIMEOUT_MS,
  holdRequestsUntil,
  http,
  request,
  requestNoContent,
  requestsReleased,
  setAuthProvider,
} from './client'
import { onSessionExpired, type SessionExpiredEvent } from './session-events'

const original = http.defaults.adapter

function useAdapter(adapter: AxiosAdapter): ReturnType<typeof recordRequests>['requests'] {
  const recorded = recordRequests(adapter)
  http.defaults.adapter = recorded.adapter
  return recorded.requests
}

async function failureOf(promise: Promise<unknown>): Promise<ApiError> {
  try {
    await promise
  } catch (error: unknown) {
    if (isApiError(error)) return error
    throw error
  }
  throw new Error('expected the request to fail with an ApiError')
}

describe('http instance configuration', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.resetModules()
  })

  async function loadHttp() {
    vi.resetModules()
    return (await import('./client')).http
  }

  it('defaults baseURL to /api when VITE_API_BASE_URL is unset', async () => {
    vi.stubEnv('VITE_API_BASE_URL', undefined)

    expect((await loadHttp()).defaults.baseURL).toBe('/api')
  })

  it('defaults baseURL to /api when VITE_API_BASE_URL is an empty string', async () => {
    vi.stubEnv('VITE_API_BASE_URL', '')

    expect((await loadHttp()).defaults.baseURL).toBe('/api')
  })

  it('uses VITE_API_BASE_URL when provided', async () => {
    vi.stubEnv('VITE_API_BASE_URL', 'https://api.example.test/v1')

    expect((await loadHttp()).defaults.baseURL).toBe('https://api.example.test/v1')
  })

  it('applies a 10 second timeout', async () => {
    expect(HTTP_TIMEOUT_MS).toBe(10_000)
    expect((await loadHttp()).defaults.timeout).toBe(10_000)
  })
})

describe('request()', () => {
  const Nft = z.object({ id: z.string(), price: z.string() })

  beforeEach(() => {
    setAuthProvider({ getToken: () => null, getGuestId: () => null })
  })

  afterEach(() => {
    http.defaults.adapter = original
  })

  it('returns the parsed, fully typed body of a 2xx response', async () => {
    useAdapter(respondWith({ data: { id: 'nft_001', price: '0.1', extra: 'dropped' } }))

    const result = await request(Nft, { url: '/nfts/nft_001' })

    expectTypeOf(result).toEqualTypeOf<{ id: string; price: string }>()
    expect(result).toEqual({ id: 'nft_001', price: '0.1' })
  })

  it('passes the AbortSignal through to the transport', async () => {
    const requests = useAdapter(respondWith({ data: { id: 'a', price: '1' } }))
    const controller = new AbortController()

    await request(Nft, { url: '/nfts/a', signal: controller.signal })

    expect(requests[0]?.signal).toBe(controller.signal)
  })

  it('rejects with kind aborted when the signal fires', async () => {
    useAdapter(hangUntilAborted())
    const controller = new AbortController()

    const pending = failureOf(request(Nft, { url: '/nfts', signal: controller.signal }))
    controller.abort()

    expect(await pending).toMatchObject({ kind: 'aborted', code: 'ABORTED' })
  })

  it('throws ApiError kind schema / SCHEMA_MISMATCH when a 2xx body breaks the schema', async () => {
    useAdapter(
      respondWith({
        status: 200,
        data: { id: 'nft_001', price: 12 },
        headers: { 'x-request-id': 'r-9' },
      }),
    )

    const error = await failureOf(request(Nft, { url: '/nfts/nft_001' }))

    expect(error).toMatchObject({
      kind: 'schema',
      code: 'SCHEMA_MISMATCH',
      status: 200,
      requestId: 'r-9',
    })
    expect(error.message).toMatch(/resposta/i)
    expect(error.details).toEqual({
      issues: [{ path: 'price', code: 'invalid_type', message: expect.any(String) as string }],
    })
  })

  it.each([
    ['null body', null],
    ['empty string body (204 mistakenly typed)', ''],
    ['an array', []],
    ['html', '<html></html>'],
  ])('throws a schema error for %s instead of returning it', async (_label, data) => {
    useAdapter(respondWith({ data }))

    const error = await failureOf(request(Nft, { url: '/x' }))

    expect(error.kind).toBe('schema')
  })

  it('normalizes HTTP failures into ApiError (no schema parsing on errors)', async () => {
    useAdapter(respondWith({ status: 404, data: errorBody('NFT_NOT_FOUND', 404) }))

    const error = await failureOf(request(Nft, { url: '/nfts/nft_999' }))

    expect(error).toMatchObject({ kind: 'http', status: 404, code: 'NFT_NOT_FOUND' })
  })

  it('normalizes network failures', async () => {
    useAdapter(failWithNetworkError())

    expect(await failureOf(request(Nft, { url: '/x' }))).toMatchObject({ kind: 'network' })
  })

  it('sends the registered token, guest id and a request id', async () => {
    setAuthProvider({ getToken: () => 'tok_abc', getGuestId: () => 'guest-1' })
    const requests = useAdapter(respondWith({ data: { id: 'a', price: '1' } }))

    await request(Nft, { url: '/x' })

    expect(requests[0]?.headers.get('Authorization')).toBe('Bearer tok_abc')
    expect(requests[0]?.headers.get('X-Guest-Id')).toBe('guest-1')
    expect(requests[0]?.headers.get('X-Request-Id')).toMatch(/^[0-9a-f-]{36}$/)
  })

  it('publishes sessionExpired through the shared emitter', async () => {
    setAuthProvider({ getToken: () => 'tok', getGuestId: () => null })
    useAdapter(respondWith({ status: 401, data: errorBody('SESSION_EXPIRED', 401) }))
    const events: SessionExpiredEvent[] = []
    const unsubscribe = onSessionExpired((event) => events.push(event))

    await failureOf(request(Nft, { url: '/me/profile' }))
    unsubscribe()

    expect(events).toEqual([{ code: 'SESSION_EXPIRED', requestId: 'req-from-body', token: 'tok' }])
  })
})

describe('requestNoContent()', () => {
  afterEach(() => {
    http.defaults.adapter = original
  })

  it('resolves to void on a 204', async () => {
    useAdapter(respondWith({ status: 204, data: '' }))

    expectTypeOf(requestNoContent).returns.resolves.toBeVoid()
    await expect(requestNoContent({ url: '/auth/logout', method: 'POST' })).resolves.toBeUndefined()
  })

  it('normalizes failures', async () => {
    useAdapter(respondWith({ status: 400, data: errorBody('VALIDATION_ERROR', 400) }))

    expect(
      await failureOf(requestNoContent({ url: '/me/password', method: 'POST' })),
    ).toMatchObject({
      kind: 'http',
      code: 'VALIDATION_ERROR',
    })
  })
})

describe('request gate', () => {
  afterEach(() => {
    holdRequestsUntil(Promise.resolve())
    http.defaults.adapter = original
  })

  it('holds requests until the gate settles, then sends them', async () => {
    const requests = useAdapter(respondWith({ data: { ok: true } }))
    let release: () => void = () => undefined
    holdRequestsUntil(
      new Promise<void>((resolve) => {
        release = resolve
      }),
    )

    const pending = request(z.object({ ok: z.boolean() }), { url: '/held' })
    await Promise.resolve()
    await Promise.resolve()
    expect(requests).toHaveLength(0)

    release()

    await expect(pending).resolves.toEqual({ ok: true })
    expect(requests).toHaveLength(1)
  })

  it('exposes the current gate', async () => {
    const gate = Promise.resolve('ready')
    holdRequestsUntil(gate)

    await expect(requestsReleased()).resolves.toBe('ready')
  })
})
