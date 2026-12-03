import { AxiosError, AxiosHeaders, CanceledError, type InternalAxiosRequestConfig } from 'axios'
import { describe, expect, it } from 'vitest'
import { ApiError, isApiError, normalizeAxiosError } from './api-error'

function configWith(headers: Record<string, string> = {}): InternalAxiosRequestConfig {
  return { headers: new AxiosHeaders(headers) }
}

function httpFailure(
  status: number,
  data: unknown,
  headers: Record<string, string> = {},
  requestHeaders: Record<string, string> = {},
): AxiosError {
  const config = configWith(requestHeaders)
  return new AxiosError(
    'failed',
    'ERR_BAD_REQUEST',
    config,
    {},
    {
      data,
      status,
      statusText: '',
      headers: new AxiosHeaders(headers),
      config,
    },
  )
}

describe('ApiError', () => {
  it('exposes the normalized shape and is an Error', () => {
    const cause = new Error('boom')
    const error = new ApiError({
      kind: 'http',
      code: 'VALIDATION_ERROR',
      message: 'Dados inválidos.',
      status: 400,
      fieldErrors: { email: [{ code: 'REQUIRED', message: 'Obrigatório' }] },
      details: { a: 1 },
      retryAfterMs: 1000,
      requestId: 'req-1',
      cause,
    })

    expect(error).toBeInstanceOf(Error)
    expect(error.name).toBe('ApiError')
    expect(error.kind).toBe('http')
    expect(error.code).toBe('VALIDATION_ERROR')
    expect(error.message).toBe('Dados inválidos.')
    expect(error.status).toBe(400)
    expect(error.fieldErrors?.email?.[0]?.code).toBe('REQUIRED')
    expect(error.details).toEqual({ a: 1 })
    expect(error.retryAfterMs).toBe(1000)
    expect(error.requestId).toBe('req-1')
    expect(error.cause).toBe(cause)
  })

  it('isApiError narrows only ApiError instances', () => {
    const error = new ApiError({ kind: 'network', code: 'NETWORK_ERROR', message: 'x' })

    expect(isApiError(error)).toBe(true)
    expect(isApiError(new Error('x'))).toBe(false)
    expect(isApiError({ kind: 'http', code: 'X' })).toBe(false)
    expect(isApiError(null)).toBe(false)
  })
})

describe('normalizeAxiosError', () => {
  it('returns an existing ApiError untouched', () => {
    const existing = new ApiError({ kind: 'schema', code: 'SCHEMA_MISMATCH', message: 'x' })

    expect(normalizeAxiosError(existing)).toBe(existing)
  })

  it('maps a contract error body to kind http with every field', () => {
    const error = normalizeAxiosError(
      httpFailure(409, {
        error: {
          code: 'QUANTITY_EXCEEDS_AVAILABLE',
          message: 'Quantidade acima do disponível.',
          status: 409,
          requestId: 'req-body',
          details: { available: 2, maxPerOrder: 5, inCart: 1 },
        },
      }),
    )

    expect(error).toMatchObject({
      kind: 'http',
      status: 409,
      code: 'QUANTITY_EXCEEDS_AVAILABLE',
      message: 'Quantidade acima do disponível.',
      requestId: 'req-body',
      details: { available: 2, maxPerOrder: 5, inCart: 1 },
    })
    expect(error.fieldErrors).toBeUndefined()
  })

  it('keeps fieldErrors from the body', () => {
    const error = normalizeAxiosError(
      httpFailure(400, {
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Dados inválidos.',
          status: 400,
          requestId: 'r',
          fieldErrors: {
            'collector.ensName': [
              { code: 'ENS_INVALID', message: 'ENS inválido', params: { n: 1 } },
            ],
          },
        },
      }),
    )

    expect(error.fieldErrors).toEqual({
      'collector.ensName': [{ code: 'ENS_INVALID', message: 'ENS inválido', params: { n: 1 } }],
    })
  })

  it('reads retryAfterMs from the body', () => {
    const error = normalizeAxiosError(
      httpFailure(503, {
        error: {
          code: 'SERVICE_UNAVAILABLE',
          message: 'Indisponível',
          status: 503,
          requestId: 'r',
          retryAfterMs: 1000,
        },
      }),
    )

    expect(error.retryAfterMs).toBe(1000)
  })

  it('falls back to the Retry-After header (seconds) when the body has no retryAfterMs', () => {
    const error = normalizeAxiosError(
      httpFailure(503, '<html>bad gateway</html>', { 'retry-after': '2' }),
    )

    expect(error.retryAfterMs).toBe(2000)
    expect(error.code).toBe('SERVICE_UNAVAILABLE')
  })

  it.each(['abc', '-1', '', '1.5e3'])('ignores an invalid Retry-After header %j', (value) => {
    const error = normalizeAxiosError(httpFailure(503, null, { 'retry-after': value }))

    expect(error.retryAfterMs).toBeUndefined()
  })

  it('uses X-Request-Id from the response header, then from the request, when the body has none', () => {
    const fromResponse = normalizeAxiosError(httpFailure(500, null, { 'x-request-id': 'resp-id' }))
    const fromRequest = normalizeAxiosError(
      httpFailure(500, null, {}, { 'X-Request-Id': 'req-id' }),
    )
    const none = normalizeAxiosError(httpFailure(500, null))

    expect(fromResponse.requestId).toBe('resp-id')
    expect(fromRequest.requestId).toBe('req-id')
    expect(none.requestId).toBeUndefined()
  })

  it('prefers the body requestId over headers', () => {
    const error = normalizeAxiosError(
      httpFailure(
        500,
        { error: { code: 'INTERNAL_ERROR', message: 'x', status: 500, requestId: 'body-id' } },
        { 'x-request-id': 'resp-id' },
      ),
    )

    expect(error.requestId).toBe('body-id')
  })

  it.each([
    [503, 'SERVICE_UNAVAILABLE'],
    [500, 'INTERNAL_ERROR'],
    [502, 'INTERNAL_ERROR'],
    [404, 'NOT_FOUND'],
    [403, 'FORBIDDEN'],
    [401, 'UNKNOWN_ERROR'],
    [400, 'UNKNOWN_ERROR'],
    [429, 'UNKNOWN_ERROR'],
  ])('derives a code from status %i when the body is not a contract error (%s)', (status, code) => {
    const error = normalizeAxiosError(httpFailure(status, '<html>oops</html>'))

    expect(error.kind).toBe('http')
    expect(error.status).toBe(status)
    expect(error.code).toBe(code)
    expect(error.message.length).toBeGreaterThan(0)
  })

  it('maps an unknown server code to UNKNOWN_ERROR but keeps the server message', () => {
    const error = normalizeAxiosError(
      httpFailure(429, {
        error: {
          code: 'RATE_LIMITED',
          message: 'Muitas requisições.',
          status: 429,
          requestId: 'r',
        },
      }),
    )

    expect(error.code).toBe('UNKNOWN_ERROR')
    expect(error.message).toBe('Muitas requisições.')
    expect(error.status).toBe(429)
  })

  it('tolerates a 503 body without retryAfterMs (lenient on the client)', () => {
    const error = normalizeAxiosError(
      httpFailure(503, {
        error: { code: 'SERVICE_UNAVAILABLE', message: 'Fora do ar', status: 503, requestId: 'r' },
      }),
    )

    expect(error.code).toBe('SERVICE_UNAVAILABLE')
    expect(error.message).toBe('Fora do ar')
  })

  it('maps ERR_NETWORK without a response to kind network', () => {
    const error = normalizeAxiosError(new AxiosError('Network Error', 'ERR_NETWORK', configWith()))

    expect(error).toMatchObject({ kind: 'network', code: 'NETWORK_ERROR' })
    expect(error.status).toBeUndefined()
    expect(error.message).toMatch(/conex/i)
  })

  it.each(['ECONNABORTED', 'ETIMEDOUT'])('maps %s to kind timeout', (code) => {
    const error = normalizeAxiosError(
      new AxiosError('timeout of 10000ms exceeded', code, configWith()),
    )

    expect(error).toMatchObject({ kind: 'timeout', code: 'TIMEOUT' })
  })

  it('maps ECONNABORTED "Request aborted" (not a timeout) to kind aborted', () => {
    const error = normalizeAxiosError(
      new AxiosError('Request aborted', 'ECONNABORTED', configWith()),
    )

    expect(error).toMatchObject({ kind: 'aborted', code: 'ABORTED' })
  })

  it('maps CanceledError to kind aborted', () => {
    const error = normalizeAxiosError(new CanceledError('canceled'))

    expect(error).toMatchObject({ kind: 'aborted', code: 'ABORTED' })
  })

  it('keeps only the name, message and code of an Axios failure as the cause (no config, headers or body)', () => {
    const config = configWith({ Authorization: 'Bearer secret-token' })
    config.data = JSON.stringify({ password: 'hunter2' })
    const failure = new AxiosError(
      'failed',
      'ERR_BAD_REQUEST',
      config,
      {},
      {
        data: { error: { code: 'UNAUTHORIZED' } },
        status: 401,
        statusText: '',
        headers: new AxiosHeaders(),
        config,
      },
    )

    const { cause } = normalizeAxiosError(failure)

    expect(cause).toBeInstanceOf(Error)
    expect(cause).not.toBe(failure)
    expect(cause).toMatchObject({ name: 'AxiosError', message: 'failed', code: 'ERR_BAD_REQUEST' })
    expect(cause).not.toHaveProperty('config')
    expect(cause).not.toHaveProperty('response')
    expect(cause).not.toHaveProperty('request')
    expect(JSON.stringify(cause)).not.toMatch(/secret-token|hunter2/)
    expect(String((cause as Error).stack)).not.toMatch(/secret-token|hunter2/)
  })

  it('also sanitizes the cause of timeouts and network failures', () => {
    const config = configWith({ Authorization: 'Bearer secret-token' })
    const timeout = normalizeAxiosError(
      new AxiosError('timeout of 1ms exceeded', 'ETIMEDOUT', config),
    )
    const network = normalizeAxiosError(new AxiosError('Network Error', 'ERR_NETWORK', config))

    for (const { cause } of [timeout, network]) {
      expect(cause).not.toHaveProperty('config')
      expect(cause).not.toHaveProperty('request')
    }
  })

  it('maps a non-Axios failure to kind unknown (not retryable) and keeps it as the cause', () => {
    const cause = new TypeError('adapter exploded')

    const error = normalizeAxiosError(cause)

    expect(error).toMatchObject({ kind: 'unknown', code: 'UNKNOWN_ERROR' })
    expect(error.cause).toBe(cause)
  })

  it('maps a non-Error rejection to kind unknown', () => {
    const error = normalizeAxiosError('string rejection')

    expect(error).toMatchObject({ kind: 'unknown', code: 'UNKNOWN_ERROR' })
  })

  it.each(['ERR_INVALID_URL', 'ERR_BAD_OPTION', 'ERR_FR_TOO_MANY_REDIRECTS', undefined])(
    'maps a response-less Axios error with code %s to kind unknown',
    (code) => {
      const error = normalizeAxiosError(new AxiosError('bad request config', code, configWith()))

      expect(error).toMatchObject({ kind: 'unknown', code: 'UNKNOWN_ERROR' })
    },
  )

  it.each(['ERR_NETWORK', 'ECONNREFUSED', 'ECONNRESET', 'ENOTFOUND', 'EAI_AGAIN'])(
    'maps connectivity code %s to kind network',
    (code) => {
      const error = normalizeAxiosError(new AxiosError('offline', code, configWith()))

      expect(error).toMatchObject({ kind: 'network', code: 'NETWORK_ERROR' })
    },
  )
})
