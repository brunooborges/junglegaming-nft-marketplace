import { describe, expect, it, vi } from 'vitest'
import { ApiError, type ApiErrorInit } from '@/lib/http/api-error'
import { isDefinitiveRejection, runSubmission, type SubmitDeps } from './submit'
import { buildConnection, buildOrder, buildQuote, buildRequest } from './test-fixtures'

const KEY = '8d1c2b6e-4b1a-4c52-9f0e-6a7b8c9d0e1f'

function apiError(init: Partial<ApiErrorInit> & Pick<ApiErrorInit, 'code'>): ApiError {
  return new ApiError({ kind: 'http', status: 409, message: 'x', ...init })
}

function deps(overrides: Partial<SubmitDeps> = {}): SubmitDeps {
  return {
    createOrder: vi.fn<SubmitDeps['createOrder']>(() => Promise.resolve(buildOrder())),
    connect: vi.fn<SubmitDeps['connect']>(() => Promise.resolve(buildConnection())),
    wait: () => Promise.resolve(),
    ...overrides,
  }
}

describe('runSubmission', () => {
  it('creates the order with the frozen request and the attempt key', async () => {
    const d = deps()
    const request = buildRequest()

    const outcome = await runSubmission(d, KEY, request)

    expect(outcome).toEqual({ kind: 'created', order: buildOrder(), request })
    expect(d.createOrder).toHaveBeenCalledTimes(1)
    expect(d.createOrder).toHaveBeenCalledWith(request, KEY)
  })

  it.each([
    ['timeout', new ApiError({ kind: 'timeout', code: 'TIMEOUT', message: 't' })],
    ['network', new ApiError({ kind: 'network', code: 'NETWORK_ERROR', message: 'n' })],
    ['503', apiError({ code: 'SERVICE_UNAVAILABLE', status: 503 })],
  ])('retries a %s failure with the SAME key and body, then succeeds', async (_name, error) => {
    const createOrder = vi
      .fn<SubmitDeps['createOrder']>()
      .mockRejectedValueOnce(error)
      .mockResolvedValueOnce(buildOrder())
    const request = buildRequest()

    const outcome = await runSubmission(deps({ createOrder }), KEY, request)

    expect(outcome.kind).toBe('created')
    expect(createOrder).toHaveBeenCalledTimes(2)
    expect(createOrder).toHaveBeenNthCalledWith(1, request, KEY)
    expect(createOrder).toHaveBeenNthCalledWith(2, request, KEY)
  })

  it('stops after two retries and reports a recoverable failure', async () => {
    const error = new ApiError({ kind: 'timeout', code: 'TIMEOUT', message: 't' })
    const createOrder = vi.fn<SubmitDeps['createOrder']>().mockRejectedValue(error)

    const outcome = await runSubmission(deps({ createOrder }), KEY, buildRequest())

    expect(outcome).toEqual({ kind: 'failed', error })
    expect(createOrder).toHaveBeenCalledTimes(3)
  })

  it.each([
    ['QUOTE_NOT_FOUND', 404],
    ['QUOTE_FORBIDDEN', 403],
    ['WALLET_NOT_FOUND', 404],
    ['WALLET_FORBIDDEN', 403],
    ['IDEMPOTENCY_KEY_MISSING', 400],
    ['IDEMPOTENCY_KEY_INVALID', 400],
    ['FORBIDDEN', 403],
    ['UNKNOWN_ERROR', 418],
  ] as const)('rejects %s (%s) for good, without retrying', async (code, status) => {
    const error = apiError({ code, status })
    const createOrder = vi.fn<SubmitDeps['createOrder']>().mockRejectedValue(error)

    const outcome = await runSubmission(deps({ createOrder }), KEY, buildRequest())

    expect(outcome).toEqual({ kind: 'rejected', error })
    expect(createOrder).toHaveBeenCalledTimes(1)
  })

  it('keeps an ambiguous server failure recoverable with the same key', async () => {
    const error = apiError({ code: 'UNKNOWN_ERROR', status: 501 })
    const createOrder = vi.fn<SubmitDeps['createOrder']>().mockRejectedValue(error)

    expect(await runSubmission(deps({ createOrder }), KEY, buildRequest())).toEqual({
      kind: 'failed',
      error,
    })
  })

  it('treats a non-API error as a failure without retrying', async () => {
    const error = new Error('boom')
    const createOrder = vi.fn<SubmitDeps['createOrder']>().mockRejectedValue(error)

    expect(await runSubmission(deps({ createOrder }), KEY, buildRequest())).toEqual({
      kind: 'failed',
      error,
    })
    expect(createOrder).toHaveBeenCalledTimes(1)
  })

  it('reports an expired or missing session so the session module can send the user to login', async () => {
    for (const code of ['UNAUTHENTICATED', 'SESSION_EXPIRED'] as const) {
      const createOrder = vi
        .fn<SubmitDeps['createOrder']>()
        .mockRejectedValue(apiError({ code, status: 401 }))
      expect(await runSubmission(deps({ createOrder }), KEY, buildRequest())).toEqual({
        kind: 'unauthenticated',
      })
    }
  })

  it('returns the new quote and the changes on QUOTE_STALE', async () => {
    const quote = buildQuote({ id: 'qt_2', hash: 'h2' })
    const changes = [{ itemId: 'ci_1', field: 'unitPrice' as const, from: '0.08', to: '0.088' }]
    const error = apiError({ code: 'QUOTE_STALE', details: { quote, changes } })
    const createOrder = vi.fn<SubmitDeps['createOrder']>().mockRejectedValue(error)

    const outcome = await runSubmission(deps({ createOrder }), KEY, buildRequest())

    expect(outcome).toEqual({ kind: 'quote-changed', reason: 'stale', quote, changes })
  })

  it.each([
    ['QUOTE_EXPIRED', 'expired'],
    ['QUOTE_PARAMS_MISMATCH', 'params'],
    ['IDEMPOTENCY_KEY_REUSED', 'key-reused'],
  ] as const)('maps %s to a re-quote request (%s)', async (code, reason) => {
    const createOrder = vi.fn<SubmitDeps['createOrder']>().mockRejectedValue(apiError({ code }))

    expect(await runSubmission(deps({ createOrder }), KEY, buildRequest())).toEqual({
      kind: 'quote-changed',
      reason,
      quote: null,
      changes: [],
    })
  })

  it('reports blocking issues of QUOTE_NOT_PURCHASABLE and CHAIN_MISMATCH', async () => {
    const issues = [
      {
        code: 'OUT_OF_STOCK' as const,
        severity: 'blocking' as const,
        itemId: 'ci_1',
        message: 'x',
      },
    ]
    const notPurchasable = vi
      .fn<SubmitDeps['createOrder']>()
      .mockRejectedValue(apiError({ code: 'QUOTE_NOT_PURCHASABLE', details: { issues } }))
    expect(await runSubmission(deps({ createOrder: notPurchasable }), KEY, buildRequest())).toEqual(
      {
        kind: 'blocked',
        code: 'QUOTE_NOT_PURCHASABLE',
        issues,
      },
    )

    const chain = vi
      .fn<SubmitDeps['createOrder']>()
      .mockRejectedValue(apiError({ code: 'CHAIN_MISMATCH' }))
    expect(await runSubmission(deps({ createOrder: chain }), KEY, buildRequest())).toEqual({
      kind: 'blocked',
      code: 'CHAIN_MISMATCH',
      issues: [],
    })
  })

  it('returns server field errors of a 400', async () => {
    const fieldErrors = { 'collector.ensName': [{ code: 'ENS_INVALID' as const, message: 'x' }] }
    const createOrder = vi
      .fn<SubmitDeps['createOrder']>()
      .mockRejectedValue(apiError({ code: 'VALIDATION_ERROR', status: 400, fieldErrors }))

    expect(await runSubmission(deps({ createOrder }), KEY, buildRequest())).toEqual({
      kind: 'invalid',
      fieldErrors,
    })
  })

  it('reconnects the wallet once on WALLET_DISCONNECTED and resends with the same key', async () => {
    const createOrder = vi
      .fn<SubmitDeps['createOrder']>()
      .mockRejectedValueOnce(apiError({ code: 'WALLET_DISCONNECTED' }))
      .mockResolvedValueOnce(buildOrder())
    const connect = vi.fn<SubmitDeps['connect']>(() =>
      Promise.resolve(buildConnection({ id: 'wc_9' })),
    )
    const onRequest = vi.fn()
    const request = buildRequest()

    const outcome = await runSubmission(deps({ createOrder, connect }), KEY, request, { onRequest })

    expect(connect).toHaveBeenCalledWith(request.wallet)
    expect(createOrder).toHaveBeenNthCalledWith(2, { ...request, connectionId: 'wc_9' }, KEY)
    expect(onRequest).toHaveBeenCalledWith({ ...request, connectionId: 'wc_9' })
    expect(outcome).toMatchObject({ kind: 'created', request: { connectionId: 'wc_9' } })
  })

  it('gives up after one reconnection that still ends disconnected', async () => {
    const error = apiError({ code: 'WALLET_DISCONNECTED' })
    const createOrder = vi.fn<SubmitDeps['createOrder']>().mockRejectedValue(error)

    const outcome = await runSubmission(deps({ createOrder }), KEY, buildRequest())

    expect(outcome).toEqual({ kind: 'failed', error })
    expect(createOrder).toHaveBeenCalledTimes(2)
  })

  it('reports a refused reconnection', async () => {
    const createOrder = vi
      .fn<SubmitDeps['createOrder']>()
      .mockRejectedValue(apiError({ code: 'WALLET_DISCONNECTED' }))
    const connect = vi
      .fn<SubmitDeps['connect']>()
      .mockRejectedValue(apiError({ code: 'WALLET_REJECTED' }))

    expect(await runSubmission(deps({ createOrder, connect }), KEY, buildRequest())).toEqual({
      kind: 'wallet-rejected',
    })
  })

  it('reports a failed reconnection that is not a refusal', async () => {
    const createOrder = vi
      .fn<SubmitDeps['createOrder']>()
      .mockRejectedValue(apiError({ code: 'CONNECTION_NOT_FOUND', status: 404 }))
    const error = new ApiError({ kind: 'network', code: 'NETWORK_ERROR', message: 'n' })
    const connect = vi.fn<SubmitDeps['connect']>().mockRejectedValue(error)

    expect(await runSubmission(deps({ createOrder, connect }), KEY, buildRequest())).toEqual({
      kind: 'failed',
      error,
    })
  })

  it('rejects for good when the reconnection hits a definitive client error', async () => {
    const createOrder = vi
      .fn<SubmitDeps['createOrder']>()
      .mockRejectedValue(apiError({ code: 'WALLET_DISCONNECTED' }))
    const error = apiError({ code: 'WALLET_NOT_FOUND', status: 404 })
    const connect = vi.fn<SubmitDeps['connect']>().mockRejectedValue(error)

    expect(await runSubmission(deps({ createOrder, connect }), KEY, buildRequest())).toEqual({
      kind: 'rejected',
      error,
    })
  })
})

describe('isDefinitiveRejection', () => {
  it('is true only for a non-transient 4xx answer from the server', () => {
    expect(isDefinitiveRejection(apiError({ code: 'QUOTE_NOT_FOUND', status: 404 }))).toBe(true)
    expect(isDefinitiveRejection(apiError({ code: 'ORDER_FORBIDDEN', status: 403 }))).toBe(true)
    expect(isDefinitiveRejection(apiError({ code: 'SERVICE_UNAVAILABLE', status: 503 }))).toBe(
      false,
    )
    expect(isDefinitiveRejection(apiError({ code: 'UNKNOWN_ERROR', status: 429 }))).toBe(false)
    expect(
      isDefinitiveRejection(new ApiError({ kind: 'network', code: 'NETWORK_ERROR', message: 'n' })),
    ).toBe(false)
    expect(isDefinitiveRejection(new Error('boom'))).toBe(false)
  })
})
