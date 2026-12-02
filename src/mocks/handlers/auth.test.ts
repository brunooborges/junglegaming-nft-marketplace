import { afterEach, describe, expect, it, vi } from 'vitest'
import { AuthResponseSchema } from '@/contracts'
import { request, requestNoContent } from '@/lib/http/client'
import { PUBLIC_FIXTURES } from '@/mocks/seed/constants'
import { setupMockServer } from '@/mocks/test/server'

const { app, identity } = setupMockServer()
const ana = PUBLIC_FIXTURES.users.a

const register = (body: object) =>
  request(AuthResponseSchema, { method: 'POST', url: '/auth/register', data: body })
const login = (email: string, password: string) =>
  request(AuthResponseSchema, { method: 'POST', url: '/auth/login', data: { email, password } })

afterEach(() => {
  vi.useRealTimers()
})

describe('POST /auth/register (AUTH-1)', () => {
  it('creates the user with displayName = username and returns an authenticated session', async () => {
    const response = await register({
      username: 'novo_user',
      email: 'Novo@Kurio.test',
      password: 'Senha@1234',
    })

    expect(response.user).toMatchObject({
      displayName: 'novo_user',
      username: 'novo_user',
      email: 'novo@kurio.test',
      avatarUrl: null,
    })
    expect(response.user.id).toMatch(/^usr_\d{6}$/)
    const issued = Date.parse(response.session.issuedAt)
    expect(Date.parse(response.session.expiresAt) - issued).toBe(3_600_000)
    expect(JSON.stringify(app.db.read())).not.toContain('Senha@1234')
  })

  it('validates the body with per-field codes', async () => {
    await expect(register({ username: 'AB', email: 'x', password: 'fraca' })).rejects.toMatchObject(
      {
        status: 400,
        code: 'VALIDATION_ERROR',
        fieldErrors: {
          username: [{ code: 'INVALID_FORMAT' }],
          email: [{ code: 'INVALID_FORMAT' }],
          password: [{ code: 'WEAK_PASSWORD' }],
        },
      },
    )
  })

  it('answers 409 EMAIL_TAKEN case-insensitively', async () => {
    await expect(
      register({ username: 'outro_nome', email: 'ANA@kurio.test', password: 'Senha@1234' }),
    ).rejects.toMatchObject({
      status: 409,
      code: 'EMAIL_TAKEN',
      fieldErrors: { email: [{ code: 'EMAIL_TAKEN' }] },
    })
  })

  it('answers 409 USERNAME_TAKEN, and EMAIL_TAKEN with both fieldErrors when both clash', async () => {
    await expect(
      register({ username: 'anaribeiro', email: 'livre@kurio.test', password: 'Senha@1234' }),
    ).rejects.toMatchObject({
      code: 'USERNAME_TAKEN',
      fieldErrors: { username: [{ code: 'USERNAME_TAKEN' }] },
    })
    await expect(
      register({ username: 'anaribeiro', email: ana.email, password: 'Senha@1234' }),
    ).rejects.toMatchObject({
      code: 'EMAIL_TAKEN',
      fieldErrors: { email: [{ code: 'EMAIL_TAKEN' }], username: [{ code: 'USERNAME_TAKEN' }] },
    })
  })

  it('rejects an unreadable JSON body as VALIDATION_ERROR', async () => {
    await expect(
      request(AuthResponseSchema, {
        method: 'POST',
        url: '/auth/register',
        data: '{nope',
        headers: { 'Content-Type': 'application/json' },
      }),
    ).rejects.toMatchObject({ status: 400, code: 'VALIDATION_ERROR' })
  })
})

describe('POST /auth/login (AUTH-2)', () => {
  it('logs the seeded user in with the public fixture password', async () => {
    const response = await login(ana.email, ana.password)

    expect(response.user).toMatchObject({ id: 'usr_a', username: 'anaribeiro' })
    expect(response.session.userId).toBe('usr_a')
  })

  it('answers 401 INVALID_CREDENTIALS for a wrong password and for an unknown e-mail', async () => {
    await expect(login(ana.email, 'errada123')).rejects.toMatchObject({
      status: 401,
      code: 'INVALID_CREDENTIALS',
    })
    await expect(login('ninguem@kurio.test', 'Qualquer1')).rejects.toMatchObject({
      code: 'INVALID_CREDENTIALS',
    })
  })

  it('answers 400 when the body is incomplete', async () => {
    await expect(login('', '')).rejects.toMatchObject({ status: 400, code: 'VALIDATION_ERROR' })
  })
})

describe('GET /auth/session (AUTH-3) and POST /auth/logout (AUTH-4)', () => {
  it('returns the same token and does not slide the TTL', async () => {
    const token = identity.loginAs('a')
    const first = await request(AuthResponseSchema, { url: '/auth/session' })
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(Date.now() + 30 * 60_000)
    const second = await request(AuthResponseSchema, { url: '/auth/session' })

    expect(first.session.token).toBe(token)
    expect(second.session.expiresAt).toBe(first.session.expiresAt)
  })

  it('answers 401 UNAUTHENTICATED without a token or with an unknown one', async () => {
    await expect(request(AuthResponseSchema, { url: '/auth/session' })).rejects.toMatchObject({
      status: 401,
      code: 'UNAUTHENTICATED',
    })
    await expect(
      request(AuthResponseSchema, {
        url: '/auth/session',
        headers: { Authorization: 'Bearer nope' },
      }),
    ).rejects.toMatchObject({ code: 'UNAUTHENTICATED' })
    await expect(
      request(AuthResponseSchema, {
        url: '/auth/session',
        headers: { Authorization: 'Basic abc' },
      }),
    ).rejects.toMatchObject({ code: 'UNAUTHENTICATED' })
  })

  it('answers 401 SESSION_EXPIRED after the 60 minute TTL (Date.now driven)', async () => {
    identity.loginAs('a')
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(Date.now() + 61 * 60_000)

    await expect(request(AuthResponseSchema, { url: '/auth/session' })).rejects.toMatchObject({
      status: 401,
      code: 'SESSION_EXPIRED',
    })
  })

  it('expires every session when the session-expired scenario is activated', async () => {
    identity.loginAs('b')
    app.control.setScenarios(['session-expired'])

    await expect(request(AuthResponseSchema, { url: '/auth/session' })).rejects.toMatchObject({
      code: 'SESSION_EXPIRED',
    })
  })

  it('logs out idempotently: known token, no token and unknown token all give 204', async () => {
    identity.loginAs('a')
    await requestNoContent({ method: 'POST', url: '/auth/logout' })
    await expect(request(AuthResponseSchema, { url: '/auth/session' })).rejects.toMatchObject({
      code: 'UNAUTHENTICATED',
    })

    identity.anonymous()
    await requestNoContent({ method: 'POST', url: '/auth/logout' })
    await requestNoContent({
      method: 'POST',
      url: '/auth/logout',
      headers: { Authorization: 'Bearer desconhecido' },
    })
  })
})
