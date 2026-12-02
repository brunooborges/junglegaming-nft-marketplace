import { QueryObserver } from '@tanstack/react-query'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from './http/api-error'
import {
  MAX_AUTOMATIC_RETRIES,
  RETRY_AFTER_CAP_MS,
  createQueryClient,
  isTransientError,
  retryDelay,
  shouldRetry,
} from './query-client'

function httpError(status: number, retryAfterMs?: number): ApiError {
  return new ApiError({
    kind: 'http',
    code: status === 503 ? 'SERVICE_UNAVAILABLE' : 'INTERNAL_ERROR',
    message: 'x',
    status,
    retryAfterMs,
  })
}

const network = new ApiError({ kind: 'network', code: 'NETWORK_ERROR', message: 'x' })
const timeout = new ApiError({ kind: 'timeout', code: 'TIMEOUT', message: 'x' })
const aborted = new ApiError({ kind: 'aborted', code: 'ABORTED', message: 'x' })
const unknown = new ApiError({ kind: 'unknown', code: 'UNKNOWN_ERROR', message: 'x' })
const schema = new ApiError({ kind: 'schema', code: 'SCHEMA_MISMATCH', message: 'x', status: 200 })

describe('createQueryClient', () => {
  it('applies the cache defaults from ARCHITECTURE.md section 7', () => {
    const queries = createQueryClient().getDefaultOptions().queries

    expect(queries?.staleTime).toBe(30_000)
    expect(queries?.gcTime).toBe(300_000)
    expect(queries?.refetchOnWindowFocus).toBe(true)
  })

  it('returns an isolated client on every call', () => {
    expect(createQueryClient()).not.toBe(createQueryClient())
  })

  it('wires the retry policy and delay into the query defaults', () => {
    const queries = createQueryClient().getDefaultOptions().queries

    expect(queries?.retry).toBe(shouldRetry)
    expect(queries?.retryDelay).toBe(retryDelay)
  })

  it('does not retry mutations', () => {
    expect(createQueryClient().getDefaultOptions().mutations?.retry).toBe(false)
  })
})

describe('isTransientError', () => {
  it.each([
    ['network failure', network],
    ['timeout', timeout],
    ['HTTP 500', httpError(500)],
    ['HTTP 502', httpError(502)],
    ['HTTP 503', httpError(503)],
    ['HTTP 504', httpError(504)],
    ['HTTP 408', httpError(408)],
    ['HTTP 429', httpError(429)],
  ])('treats %s as transient', (_label, error) => {
    expect(isTransientError(error)).toBe(true)
  })

  it.each([400, 401, 403, 404, 409, 410, 422])('never treats HTTP %i as transient', (status) => {
    expect(isTransientError(httpError(status))).toBe(false)
  })

  it('never treats aborted or schema errors as transient', () => {
    expect(isTransientError(aborted)).toBe(false)
    expect(isTransientError(unknown)).toBe(false)
    expect(isTransientError(schema)).toBe(false)
  })

  it('never treats unknown or non-ApiError values as transient', () => {
    expect(isTransientError(new Error('boom'))).toBe(false)
    expect(isTransientError('x')).toBe(false)
    expect(isTransientError(null)).toBe(false)
  })
})

describe('shouldRetry', () => {
  it('retries a transient error at most twice', () => {
    expect(MAX_AUTOMATIC_RETRIES).toBe(2)
    expect(shouldRetry(0, httpError(503))).toBe(true)
    expect(shouldRetry(1, httpError(503))).toBe(true)
    expect(shouldRetry(2, httpError(503))).toBe(false)
  })

  it('never retries non-transient errors', () => {
    expect(shouldRetry(0, httpError(404))).toBe(false)
    expect(shouldRetry(0, httpError(401))).toBe(false)
    expect(shouldRetry(0, aborted)).toBe(false)
    expect(shouldRetry(0, schema)).toBe(false)
  })

  it('allows a per-query cap (quote retries once)', () => {
    expect(shouldRetry(0, network, 1)).toBe(true)
    expect(shouldRetry(1, network, 1)).toBe(false)
  })
})

describe('retryDelay', () => {
  it('uses exponential backoff 500 * 2^n capped at 8000, plus jitter 0-250 ms', () => {
    const noJitter = () => 0
    const maxJitter = () => 0.999999

    expect([0, 1, 2, 3, 4, 5].map((n) => retryDelay(n, network, noJitter))).toEqual([
      500, 1000, 2000, 4000, 8000, 8000,
    ])
    expect(retryDelay(0, network, maxJitter)).toBeGreaterThanOrEqual(500)
    expect(retryDelay(0, network, maxJitter)).toBeLessThan(750)
    expect(retryDelay(9, network, maxJitter)).toBeLessThan(8250)
  })

  it('draws jitter from Math.random by default', () => {
    const random = vi.spyOn(Math, 'random').mockReturnValue(0.5)

    expect(retryDelay(1, network)).toBe(1000 + 125)

    random.mockRestore()
  })

  it('respects retryAfterMs from the error instead of backoff and jitter', () => {
    expect(retryDelay(0, httpError(503, 1000), () => 0.9)).toBe(1000)
    expect(retryDelay(3, httpError(503, 0), () => 0.9)).toBe(0)
  })

  it('caps an absurd retryAfterMs', () => {
    expect(retryDelay(0, httpError(503, 3_600_000))).toBe(RETRY_AFTER_CAP_MS)
  })

  it('ignores a non-finite or negative retryAfterMs', () => {
    expect(retryDelay(0, httpError(503, Number.NaN), () => 0)).toBe(500)
    expect(retryDelay(0, httpError(503, -5), () => 0)).toBe(500)
  })

  it('falls back to backoff for non-ApiError values', () => {
    expect(retryDelay(0, new Error('x'), () => 0)).toBe(500)
  })
})

describe('retry policy end to end with a QueryClient', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  async function runQuery(error: unknown): Promise<number> {
    vi.useFakeTimers()
    const client = createQueryClient()
    const queryFn = vi.fn<() => Promise<never>>().mockRejectedValue(error)
    const observer = new QueryObserver(client, { queryKey: ['t'], queryFn })
    const unsubscribe = observer.subscribe(() => undefined)

    await vi.advanceTimersByTimeAsync(60_000)

    unsubscribe()
    client.clear()
    return queryFn.mock.calls.length
  }

  it('runs the query 3 times (1 + 2 retries) for a 503', async () => {
    expect(await runQuery(httpError(503, 1000))).toBe(3)
  })

  it('runs the query 3 times for network errors and timeouts', async () => {
    expect(await runQuery(network)).toBe(3)
    expect(await runQuery(timeout)).toBe(3)
  })

  it('runs the query exactly once for a 404, a 401 and a schema mismatch', async () => {
    expect(await runQuery(httpError(404))).toBe(1)
    expect(await runQuery(httpError(401))).toBe(1)
    expect(await runQuery(schema)).toBe(1)
  })
})
