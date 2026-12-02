import { describe, expect, it } from 'vitest'
import { CartSchema } from '@/contracts'
import { request, setAuthProvider } from '@/lib/http/client'
import { onSessionExpired } from '@/lib/http/session-events'
import { PUBLIC_FIXTURES } from '@/mocks/seed/constants'
import { GUEST_ID, setupMockServer } from '@/mocks/test/server'
import { fetchSession, login, logout, mergeGuestCart, register } from './api'

const { app, identity } = setupMockServer()

const ana = PUBLIC_FIXTURES.users.a
const NEW_USER = { username: 'carlos.dev', email: 'carlos@kurio.test', password: 'Carlos2026x' }

describe('register (AUTH-1)', () => {
  it('creates the account and answers an authenticated AuthResponse', async () => {
    const response = await register(NEW_USER)

    expect(response.user).toMatchObject({ email: NEW_USER.email, username: NEW_USER.username })
    expect(response.session.token.length).toBeGreaterThan(0)
    expect(response.session.userId).toBe(response.user.id)
  })

  it('answers 409 EMAIL_TAKEN with a field error on email', async () => {
    await expect(register({ ...NEW_USER, email: ana.email })).rejects.toMatchObject({
      status: 409,
      code: 'EMAIL_TAKEN',
      fieldErrors: { email: [{ code: 'EMAIL_TAKEN' }] },
    })
  })

  it('answers 409 USERNAME_TAKEN with a field error on username', async () => {
    await expect(register({ ...NEW_USER, username: ana.username })).rejects.toMatchObject({
      status: 409,
      code: 'USERNAME_TAKEN',
      fieldErrors: { username: [{ code: 'USERNAME_TAKEN' }] },
    })
  })

  it('answers 400 VALIDATION_ERROR with per-field errors for a weak password', async () => {
    await expect(register({ ...NEW_USER, password: 'curta' })).rejects.toMatchObject({
      status: 400,
      code: 'VALIDATION_ERROR',
      fieldErrors: { password: [{ code: 'WEAK_PASSWORD' }] },
    })
  })
})

describe('login (AUTH-2)', () => {
  it('answers the user and a session for valid credentials', async () => {
    const response = await login({ email: ana.email, password: ana.password })

    expect(response.user.id).toBe(ana.id)
    expect(response.session.userId).toBe(ana.id)
  })

  it('answers 401 INVALID_CREDENTIALS without emitting sessionExpired', async () => {
    const expired: unknown[] = []
    const off = onSessionExpired((event) => expired.push(event))

    await expect(login({ email: ana.email, password: 'errada123' })).rejects.toMatchObject({
      status: 401,
      code: 'INVALID_CREDENTIALS',
    })
    off()

    expect(expired).toEqual([])
  })
})

describe('fetchSession (AUTH-3)', () => {
  it('answers the current user and session with the same token', async () => {
    const token = identity.loginAs('a')

    const response = await fetchSession()

    expect(response.session.token).toBe(token)
    expect(response.user.id).toBe(ana.id)
  })

  it('answers 401 for a guest', async () => {
    await expect(fetchSession()).rejects.toMatchObject({ status: 401 })
  })

  it('is abortable through the signal', async () => {
    identity.loginAs('a')
    const controller = new AbortController()
    controller.abort()

    await expect(fetchSession(controller.signal)).rejects.toMatchObject({ kind: 'aborted' })
  })
})

describe('logout (AUTH-4)', () => {
  it('ends the server session and resolves with no content', async () => {
    const token = identity.loginAs('a')

    await expect(logout()).resolves.toBeUndefined()

    expect(app.db.read().sessions[token]).toBeUndefined()
  })

  it('is idempotent for a guest', async () => {
    await expect(logout()).resolves.toBeUndefined()
  })
})

describe('mergeGuestCart (CART-7)', () => {
  it('reports stock adjustments when the guest lines exceed what is left', async () => {
    setAuthProvider({ getToken: () => null, getGuestId: () => GUEST_ID })
    await request(CartSchema, {
      method: 'POST',
      url: '/cart/items',
      data: { nftId: 'nft_006', editionId: 'nft_006-1of10', quantity: 2 },
    })
    const token = identity.loginAs('b')
    setAuthProvider({ getToken: () => token, getGuestId: () => GUEST_ID })

    const result = await mergeGuestCart()

    expect(result.cart.owner).toEqual({ type: 'user', id: 'usr_b' })
    expect(result.adjustments).toEqual([
      expect.objectContaining({ requested: 3, applied: 2, reason: 'CLAMPED_TO_STOCK' }),
    ])
  })

  it('is a no-op for a user without a guest cart', async () => {
    identity.loginAs('a')

    const result = await mergeGuestCart()

    expect(result.adjustments).toEqual([])
  })
})
