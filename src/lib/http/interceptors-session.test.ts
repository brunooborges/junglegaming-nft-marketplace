import { describe, expect, it } from 'vitest'
import {
  errorBody,
  failWithNetworkError,
  failWithTimeout,
  failureOf,
  respondWith,
  setup,
} from '@/test/http-adapter'

describe('response interceptor: sessionExpired rules (ARCHITECTURE §5 item 6)', () => {
  it('emits for SESSION_EXPIRED on a request that carried a token', async () => {
    const { instance, expired } = setup(
      respondWith({ status: 401, data: errorBody('SESSION_EXPIRED', 401) }),
      { getToken: () => 'tok' },
    )

    const error = await failureOf(instance.get('/me/profile'))

    expect(error.code).toBe('SESSION_EXPIRED')
    expect(expired).toEqual([{ code: 'SESSION_EXPIRED', requestId: 'req-from-body', token: 'tok' }])
  })

  it('emits for SESSION_EXPIRED even if the request carried no token', async () => {
    const { instance, expired } = setup(
      respondWith({ status: 401, data: errorBody('SESSION_EXPIRED', 401) }),
    )

    await failureOf(instance.get('/cart'))

    expect(expired).toEqual([{ code: 'SESSION_EXPIRED', requestId: 'req-from-body', token: null }])
  })

  it('emits for UNAUTHENTICATED on a request that carried a token', async () => {
    const { instance, expired } = setup(
      respondWith({ status: 401, data: errorBody('UNAUTHENTICATED', 401) }),
      { getToken: () => 'tok' },
    )

    await failureOf(instance.get('/me/profile'))

    expect(expired).toEqual([{ code: 'UNAUTHENTICATED', requestId: 'req-from-body', token: 'tok' }])
  })

  it('still emits when the caller supplied the Authorization header itself', async () => {
    const { instance, expired } = setup(
      respondWith({ status: 401, data: errorBody('UNAUTHENTICATED', 401) }),
    )

    await failureOf(instance.get('/auth/session', { headers: { Authorization: 'Bearer saved' } }))

    expect(expired).toEqual([
      { code: 'UNAUTHENTICATED', requestId: 'req-from-body', token: 'saved' },
    ])
  })

  it('reports the token that was sent, so a stale 401 can be told from the current session', async () => {
    let current = 'old-token'
    const reply = respondWith({ status: 401, data: errorBody('SESSION_EXPIRED', 401) })
    // O usuário troca de sessão enquanto a requisição antiga está em voo.
    const { instance, expired } = setup(
      (config) => {
        current = 'new-token'
        return reply(config)
      },
      { getToken: () => current },
    )

    await failureOf(instance.get('/me/profile'))

    expect(expired[0]?.token).toBe('old-token')
    expect(expired[0]?.token).not.toBe(current)
  })

  it('does NOT emit for UNAUTHENTICATED on a request without a token (guest must log in instead)', async () => {
    const { instance, expired } = setup(
      respondWith({ status: 401, data: errorBody('UNAUTHENTICATED', 401) }),
    )

    const error = await failureOf(instance.get('/me/favorites'))

    expect(error.code).toBe('UNAUTHENTICATED')
    expect(expired).toHaveLength(0)
  })

  it('does NOT emit for INVALID_CREDENTIALS, even with a token and a 401', async () => {
    const { instance, expired } = setup(
      respondWith({ status: 401, data: errorBody('INVALID_CREDENTIALS', 401) }),
      { getToken: () => 'tok' },
    )

    await failureOf(instance.post('/auth/login', {}))

    expect(expired).toHaveLength(0)
  })

  it('does NOT emit for INVALID_CURRENT_PASSWORD (400 with a field error, and even as a 401 code)', async () => {
    const asFieldError = setup(
      respondWith({
        status: 400,
        data: errorBody('VALIDATION_ERROR', 400, {
          fieldErrors: {
            currentPassword: [
              { code: 'INVALID_CURRENT_PASSWORD', message: 'Senha atual incorreta' },
            ],
          },
        }),
      }),
      { getToken: () => 'tok' },
    )
    const asCode = setup(
      respondWith({ status: 401, data: errorBody('INVALID_CURRENT_PASSWORD', 401) }),
      { getToken: () => 'tok' },
    )

    await failureOf(asFieldError.instance.post('/me/password', {}))
    await failureOf(asCode.instance.post('/me/password', {}))

    expect(asFieldError.expired).toHaveLength(0)
    expect(asCode.expired).toHaveLength(0)
  })

  it('does NOT emit on a bare 401 with a non-contract body (never by status alone)', async () => {
    const { instance, expired } = setup(respondWith({ status: 401, data: '<html>nope</html>' }), {
      getToken: () => 'tok',
    })

    const error = await failureOf(instance.get('/me/profile'))

    expect(error.status).toBe(401)
    expect(expired).toHaveLength(0)
  })

  it.each([
    [403, 'FORBIDDEN'],
    [403, 'ORDER_FORBIDDEN'],
    [404, 'NOT_FOUND'],
    [409, 'QUOTE_EXPIRED'],
    [500, 'INTERNAL_ERROR'],
    [503, 'SERVICE_UNAVAILABLE'],
  ])('does NOT emit for %i %s', async (status, code) => {
    const { instance, expired } = setup(respondWith({ status, data: errorBody(code, status) }), {
      getToken: () => 'tok',
    })

    await failureOf(instance.get('/x'))

    expect(expired).toHaveLength(0)
  })

  it('does NOT emit for network, timeout or aborted failures', async () => {
    for (const adapter of [failWithNetworkError(), failWithTimeout()]) {
      const { instance, expired } = setup(adapter, { getToken: () => 'tok' })

      await failureOf(instance.get('/x'))

      expect(expired).toHaveLength(0)
    }
  })

  it('still rejects with the ApiError when the sessionExpired handler throws', async () => {
    const { instance } = setup(
      respondWith({ status: 401, data: errorBody('SESSION_EXPIRED', 401) }),
      {
        onSessionExpired: () => {
          throw new Error('handler bug')
        },
      },
    )

    const error = await failureOf(instance.get('/x'))

    expect(error.code).toBe('SESSION_EXPIRED')
  })
})
