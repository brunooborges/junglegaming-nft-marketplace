import { QueryClient } from '@tanstack/react-query'
import { io } from 'socket.io-client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AuthResponseSchema, CartSchema, type AuthResponse, type MergeResult } from '@/contracts'
import { ApiError } from '@/lib/http/api-error'
import { request, requestNoContent } from '@/lib/http/client'
import { emitSessionExpired } from '@/lib/http/session-events'
import { qk } from '@/lib/query-keys'
import { createSocketManager, type SocketFactory } from '@/realtime'
import { PUBLIC_FIXTURES } from '@/mocks/seed/constants'
import { GUEST_ID, setupMockServer } from '@/mocks/test/server'
import { authApi, type AuthApi } from './api'
import { createSessionManager, type SessionManager } from './session-manager'

/**
 * O gerenciador de sessão contra o mock completo (MSW em Node, `socket.io-client` real). Corridas
 * (merge atrasado, expiração durante o login) usam um `api` com promessas controladas por cima da
 * API real.
 */

const { app, identity } = setupMockServer()
const ana = PUBLIC_FIXTURES.users.a
const bia = PUBLIC_FIXTURES.users.b
const NEW_USER = { username: 'carlos.dev', email: 'carlos@kurio.test', password: 'Carlos2026x' }

function memoryStorage(initial: Record<string, string> = {}): Storage {
  const data = new Map(Object.entries(initial))
  return {
    get length() {
      return data.size
    },
    clear: () => {
      data.clear()
    },
    getItem: (key) => data.get(key) ?? null,
    key: (index) => [...data.keys()][index] ?? null,
    removeItem: (key) => {
      data.delete(key)
    },
    setItem: (key, value) => {
      data.set(key, value)
    },
  }
}

interface Harness {
  manager: SessionManager
  queryClient: QueryClient
  local: Storage
  session: Storage
  socketFactory: ReturnType<typeof vi.fn<SocketFactory>>
  sockets: ReturnType<typeof createSocketManager>
  api: AuthApi
}

const live: Harness[] = []

interface HarnessOptions {
  api?: Partial<AuthApi>
  local?: Record<string, string>
  session?: Record<string, string>
  now?: () => number
}

function harness(options: HarnessOptions = {}): Harness {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const local = memoryStorage(options.local)
  const session = memoryStorage(options.session)
  const socketFactory = vi.fn<SocketFactory>(io)
  const sockets = createSocketManager({ url: window.location.origin, factory: socketFactory })
  const api: AuthApi = { ...authApi, ...options.api }
  const manager = createSessionManager({
    queryClient,
    storage: { local, session },
    api,
    socket: sockets,
    ...(options.now ? { now: options.now } : {}),
  })
  const created = { manager, queryClient, local, session, socketFactory, sockets, api }
  live.push(created)
  return created
}

afterEach(() => {
  for (const item of live.splice(0)) {
    item.manager.dispose()
    item.sockets.disconnect()
  }
  vi.useRealTimers()
})

const credentials = (user: { email: string; password: string }) => ({
  email: user.email,
  password: user.password,
})
const isoIn = (ms: number) => new Date(Date.now() + ms).toISOString()
const tokenOf = (item: Harness) => item.manager.getState().identity?.token ?? null
const socketTokens = (item: Harness) =>
  item.socketFactory.mock.calls.map((call) => (call[1].auth as { token?: string }).token ?? null)

function storedSession(token: string, userId: string, expiresAt = isoIn(3_600_000)) {
  return JSON.stringify({ token, userId, expiresAt })
}

function fakeAuthResponse(userId: string, token: string, ttlMs = 3_600_000): AuthResponse {
  return AuthResponseSchema.parse({
    user: {
      id: userId,
      email: `${userId}@kurio.test`,
      displayName: userId,
      username: userId,
      avatarUrl: null,
    },
    session: {
      token,
      userId,
      issuedAt: new Date(Date.now()).toISOString(),
      expiresAt: new Date(Date.now() + ttlMs).toISOString(),
    },
  })
}

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

const emptyMerge = (userId: string): MergeResult => ({
  cart: CartSchema.parse({
    id: 'cart_pending',
    owner: { type: 'user', id: userId },
    version: 0,
    items: [],
    itemCount: 0,
    couponCode: null,
    updatedAt: '2026-06-01T12:00:00.000Z',
  }),
  adjustments: [],
})

describe('boot / restore', () => {
  it('is a guest with no network call when nothing is stored', async () => {
    const fetchSession = vi.fn(authApi.fetchSession)
    const h = harness({ api: { fetchSession } })

    await h.manager.start()

    expect(h.manager.getState()).toMatchObject({ status: 'guest', identity: null, endReason: null })
    expect(fetchSession).not.toHaveBeenCalled()
    // Um visitante também recebe `nft.updated` (contracts §6): o boot abre o socket de visitante.
    expect(socketTokens(h)).toEqual([null])
  })

  it('restores a valid stored session: query, socket token and authenticated status', async () => {
    const token = identity.loginAs('a')
    const h = harness({ local: { 'kurio:session': storedSession(token, ana.id) } })

    await h.manager.start()

    expect(h.manager.getState()).toMatchObject({
      status: 'authenticated',
      identity: { token, userId: ana.id },
    })
    expect(h.queryClient.getQueryData<AuthResponse>(qk.session())?.user.id).toBe(ana.id)
    expect(socketTokens(h)).toEqual([token])
  })

  it('keeps `ready()` pending until the restore settles', async () => {
    const token = identity.loginAs('a')
    const gate = deferred<AuthResponse>()
    const h = harness({
      local: { 'kurio:session': storedSession(token, ana.id) },
      api: { fetchSession: () => gate.promise },
    })

    void h.manager.start()
    expect(h.manager.getState().status).toBe('restoring')
    let settled = false
    void h.manager.ready().then(() => {
      settled = true
    })
    await Promise.resolve()
    expect(settled).toBe(false)

    gate.resolve(fakeAuthResponse(ana.id, token))
    await h.manager.ready()

    expect(h.manager.getState().status).toBe('authenticated')
  })

  it('treats a locally expired stored session as expired, without asking the server', async () => {
    const fetchSession = vi.fn(authApi.fetchSession)
    const h = harness({
      local: { 'kurio:session': storedSession('tok_old', ana.id, isoIn(-1000)) },
      api: { fetchSession },
    })

    await h.manager.start()

    expect(h.manager.getState()).toMatchObject({ status: 'guest', endReason: 'expired' })
    expect(h.local.getItem('kurio:session')).toBeNull()
    expect(fetchSession).not.toHaveBeenCalled()
    expect(socketTokens(h)).toEqual([null])
  })

  it('goes back to guest and clears storage when the server answers 401', async () => {
    const token = identity.loginAs('a')
    await requestNoContent({ method: 'POST', url: '/__mock/sessions/expire' })
    const h = harness({ local: { 'kurio:session': storedSession(token, ana.id) } })
    const onExpired = vi.fn()
    h.manager.onExpired(onExpired)

    await h.manager.start()

    expect(h.manager.getState()).toMatchObject({ status: 'guest', identity: null })
    expect(h.local.getItem('kurio:session')).toBeNull()
    expect(onExpired).toHaveBeenCalledTimes(1)
  })

  it('keeps the stored session when the server is unreachable (transient failure)', async () => {
    const token = identity.loginAs('a')
    const h = harness({
      local: { 'kurio:session': storedSession(token, ana.id) },
      api: {
        fetchSession: () =>
          Promise.reject(
            new ApiError({ kind: 'network', code: 'NETWORK_ERROR', message: 'sem rede' }),
          ),
      },
    })

    await h.manager.start()

    expect(h.manager.getState()).toMatchObject({ status: 'authenticated', identity: { token } })
    expect(h.local.getItem('kurio:session')).not.toBeNull()
  })

  it.each([
    [
      'a 503',
      new ApiError({ kind: 'http', code: 'SERVICE_UNAVAILABLE', status: 503, message: 'x' }),
    ],
    ['a timeout', new ApiError({ kind: 'timeout', code: 'TIMEOUT', message: 'x' })],
  ])('keeps the stored session after %s at boot', async (_label, failure) => {
    const h = harness({
      local: { 'kurio:session': storedSession('tok_k', ana.id) },
      api: { fetchSession: () => Promise.reject(failure) },
    })

    await h.manager.start()

    expect(h.manager.getState().status).toBe('authenticated')
    expect(h.local.getItem('kurio:session')).not.toBeNull()
  })

  it.each([
    ['a schema mismatch', new ApiError({ kind: 'schema', code: 'SCHEMA_MISMATCH', message: 'x' })],
    [
      'an unexpected 403',
      new ApiError({ kind: 'http', code: 'FORBIDDEN', status: 403, message: 'x' }),
    ],
    ['a programming error', new Error('boom')],
  ])('does not treat %s as transient: the stored session is dropped', async (_label, failure) => {
    const h = harness({
      local: { 'kurio:session': storedSession('tok_k', ana.id) },
      api: { fetchSession: () => Promise.reject(failure) },
    })

    await h.manager.start()

    expect(h.manager.getState()).toMatchObject({ status: 'guest', endReason: 'expired' })
    expect(h.local.getItem('kurio:session')).toBeNull()
    expect(socketTokens(h).at(-1)).toBeNull()
  })

  it.each([
    ['corrupt JSON', '{oops'],
    ['a value outside the schema', JSON.stringify({ token: 1 })],
  ])('starts as a guest and drops %s from storage', async (_label, raw) => {
    const h = harness({ local: { 'kurio:session': raw } })

    await h.manager.start()

    expect(h.manager.getState().status).toBe('guest')
    expect(h.local.getItem('kurio:session')).toBeNull()
  })

  it('does not register twice when started again', async () => {
    const fetchSession = vi.fn(authApi.fetchSession)
    const token = identity.loginAs('a')
    const h = harness({
      local: { 'kurio:session': storedSession(token, ana.id) },
      api: { fetchSession },
    })

    await Promise.all([h.manager.start(), h.manager.start()])

    expect(fetchSession).toHaveBeenCalledTimes(1)
  })
})

describe('login and register', () => {
  it('stores the session, fills the session query, attaches the token and connects the socket', async () => {
    const h = harness()
    await h.manager.start()

    const outcome = await h.manager.login(credentials(ana))

    const token = tokenOf(h)
    expect(token).not.toBeNull()
    expect(outcome.user.id).toBe(ana.id)
    expect(outcome).toMatchObject({ sameUserAsExpired: false, mergeFailed: false })
    expect(JSON.parse(h.local.getItem('kurio:session') ?? 'null')).toMatchObject({
      token,
      userId: ana.id,
    })
    expect(h.queryClient.getQueryData<AuthResponse>(qk.session())?.user.id).toBe(ana.id)
    expect(socketTokens(h)).toEqual([null, token])
    // O provedor de auth do cliente HTTP passou a enviar o Bearer: o servidor reconhece a sessão.
    const current = await request(AuthResponseSchema, { url: '/auth/session' })
    expect(current.session.token).toBe(token)
  })

  it('stays a guest, with nothing stored, after a wrong password', async () => {
    const h = harness()
    await h.manager.start()
    const onExpired = vi.fn()
    h.manager.onExpired(onExpired)

    await expect(
      h.manager.login({ email: ana.email, password: 'errada123' }),
    ).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS' })

    expect(h.manager.getState().status).toBe('guest')
    expect(h.local.getItem('kurio:session')).toBeNull()
    expect(onExpired).not.toHaveBeenCalled()
  })

  it('registers and logs in the new user', async () => {
    const h = harness()
    await h.manager.start()

    const outcome = await h.manager.register(NEW_USER)

    expect(outcome.user.username).toBe(NEW_USER.username)
    expect(h.manager.getState()).toMatchObject({
      status: 'authenticated',
      identity: { userId: outcome.user.id },
    })
  })

  it('rejects a duplicate registration with the field errors and stays a guest', async () => {
    const h = harness()
    await h.manager.start()

    await expect(h.manager.register({ ...NEW_USER, email: ana.email })).rejects.toMatchObject({
      status: 409,
      fieldErrors: { email: [{ code: 'EMAIL_TAKEN' }] },
    })

    expect(h.manager.getState().status).toBe('guest')
  })

  it('serializes two logins in flight: the second only starts after the first finished', async () => {
    const first = deferred<AuthResponse>()
    const login = vi
      .fn<AuthApi['login']>()
      .mockReturnValueOnce(first.promise)
      .mockResolvedValueOnce(fakeAuthResponse(bia.id, 'tok_second'))
    const h = harness({
      api: { login, mergeGuestCart: () => Promise.resolve(emptyMerge('x')) },
    })
    await h.manager.start()

    const one = h.manager.login(credentials(ana))
    const two = h.manager.login(credentials(bia))
    await Promise.resolve()
    expect(login).toHaveBeenCalledTimes(1)

    first.resolve(fakeAuthResponse(ana.id, 'tok_first'))
    await Promise.all([one, two])

    expect(login).toHaveBeenCalledTimes(2)
    const stored = JSON.parse(h.local.getItem('kurio:session') ?? 'null') as { token: string }
    expect(stored.token).toBe('tok_second')
    expect(h.manager.getState().identity).toMatchObject({ userId: bia.id, token: 'tok_second' })
    expect(socketTokens(h).at(-1)).toBe('tok_second')
  })

  it('a logout racing an in-flight login runs after it and ends as a guest', async () => {
    const gate = deferred<AuthResponse>()
    const h = harness({
      api: {
        login: () => gate.promise,
        mergeGuestCart: () => Promise.resolve(emptyMerge('usr_a')),
        logout: () => Promise.resolve(),
      },
    })
    await h.manager.start()

    const pendingLogin = h.manager.login(credentials(ana))
    const pendingLogout = h.manager.logout()
    gate.resolve(fakeAuthResponse(ana.id, 'tok_race'))
    await Promise.all([pendingLogin, pendingLogout])

    expect(h.manager.getState()).toMatchObject({ status: 'guest', identity: null })
    expect(h.local.getItem('kurio:session')).toBeNull()
    expect(socketTokens(h).at(-1)).toBeNull()
  })

  it('notifies subscribers when the state changes', async () => {
    const h = harness()
    await h.manager.start()
    const listener = vi.fn()
    const off = h.manager.subscribe(listener)

    await h.manager.login(credentials(ana))
    off()

    expect(listener).toHaveBeenCalled()
  })
})

describe('logout', () => {
  async function loggedIn() {
    const h = harness()
    await h.manager.start()
    await h.manager.login(credentials(ana))
    return h
  }

  it('ends the server session with the Bearer, clears local state and rotates the guest id', async () => {
    const h = await loggedIn()
    const token = tokenOf(h) ?? ''
    const guestBefore = h.manager.getGuestId()
    h.session.setItem('kurio:checkout:usr_a', '{"x":1}')
    h.session.setItem('kurio:intent', '{"type":"favorite"}')
    h.local.setItem('kurio:mergePending', '{"userId":"usr_a"}')

    await h.manager.logout()

    expect(h.manager.getState()).toMatchObject({
      status: 'guest',
      identity: null,
      endReason: 'logout',
    })
    // A revogação no servidor sai em segundo plano, com o Bearer capturado.
    await vi.waitFor(() => {
      expect(app.db.read().sessions[token]).toBeUndefined()
    })
    expect(h.local.getItem('kurio:session')).toBeNull()
    expect(h.local.getItem('kurio:mergePending')).toBeNull()
    expect(h.manager.getGuestId()).not.toBe(guestBefore)
    expect(h.session.getItem('kurio:checkout:usr_a')).toBeNull()
    expect(h.session.getItem('kurio:intent')).toBeNull()
    expect(h.queryClient.getQueryData(qk.session())).toBeUndefined()
    // O socket passa a ser de visitante (sem token).
    expect(socketTokens(h).at(-1)).toBeNull()
  })

  it('flips to guest without waiting for the revocation request, and revokes the captured token', async () => {
    const gate = deferred<undefined>()
    const logout = vi.fn<AuthApi['logout']>(() => gate.promise)
    const h = harness({ api: { logout } })
    await h.manager.start()
    await h.manager.login(credentials(ana))
    const token = tokenOf(h)

    await h.manager.logout()

    expect(h.manager.getState().status).toBe('guest')
    expect(logout).toHaveBeenCalledWith(token)
    gate.resolve(undefined)
  })

  it('ignores a second logout click (one revocation, one guest id rotation)', async () => {
    const logout = vi.fn<AuthApi['logout']>(() => Promise.resolve())
    const h = harness({ api: { logout } })
    await h.manager.start()
    await h.manager.login(credentials(ana))

    await Promise.all([h.manager.logout(), h.manager.logout()])
    const guestAfter = h.manager.getGuestId()
    await h.manager.logout()

    expect(logout).toHaveBeenCalledTimes(1)
    expect(h.manager.getGuestId()).toBe(guestAfter)
  })

  it('still cleans up when the logout request fails', async () => {
    const h = harness({
      api: {
        logout: () =>
          Promise.reject(new ApiError({ kind: 'network', code: 'NETWORK_ERROR', message: 'x' })),
      },
    })
    await h.manager.start()
    await h.manager.login(credentials(ana))

    await h.manager.logout()

    expect(h.manager.getState().status).toBe('guest')
    expect(h.local.getItem('kurio:session')).toBeNull()
  })

  it('removes the private cache of the user but keeps the public catalog', async () => {
    const h = await loggedIn()
    h.queryClient.setQueryData(qk.profile(ana.id), { name: 'Ana' })
    h.queryClient.setQueryData(qk.catalog.highlights(), { items: [] })

    await h.manager.logout()

    expect(h.queryClient.getQueryData(qk.profile(ana.id))).toBeUndefined()
    expect(h.queryClient.getQueryData(qk.catalog.highlights())).toEqual({ items: [] })
  })
})

describe('expiry', () => {
  async function loggedIn(options: HarnessOptions = {}) {
    const h = harness(options)
    await h.manager.start()
    await h.manager.login(credentials(ana))
    return h
  }

  it('ignores an expiry event carrying another (stale) token', async () => {
    const h = await loggedIn()
    const onExpired = vi.fn()
    h.manager.onExpired(onExpired)

    emitSessionExpired({ code: 'SESSION_EXPIRED', token: 'tok_de_outra_sessao' })
    emitSessionExpired({ code: 'UNAUTHENTICATED', token: null })
    await Promise.resolve()

    expect(h.manager.getState().status).toBe('authenticated')
    expect(onExpired).not.toHaveBeenCalled()
  })

  it('tears down once for many events, keeps the draft and remembers why', async () => {
    const h = await loggedIn()
    const token = tokenOf(h) ?? ''
    h.session.setItem('kurio:checkout:usr_a', '{"step":2}')
    h.queryClient.setQueryData(qk.profile(ana.id), { name: 'Ana' })
    const onExpired = vi.fn()
    h.manager.onExpired(onExpired)
    const connects = h.socketFactory.mock.calls.length

    for (let i = 0; i < 5; i += 1) emitSessionExpired({ code: 'SESSION_EXPIRED', token })
    await vi.waitFor(() => {
      expect(onExpired).toHaveBeenCalled()
    })

    expect(onExpired).toHaveBeenCalledTimes(1)
    expect(onExpired).toHaveBeenCalledWith({ userId: ana.id })
    expect(h.manager.getState()).toMatchObject({
      status: 'guest',
      identity: null,
      endReason: 'expired',
    })
    expect(h.local.getItem('kurio:session')).toBeNull()
    expect(h.session.getItem('kurio:checkout:usr_a')).toBe('{"step":2}')
    expect(h.queryClient.getQueryData(qk.profile(ana.id))).toBeUndefined()
    expect(h.socketFactory.mock.calls.length).toBe(connects + 1)
    expect(socketTokens(h).at(-1)).toBeNull()
  })

  it('expires by itself at `expiresAt` (timer) without any request', async () => {
    vi.useFakeTimers()
    const h = harness({
      api: {
        login: () => Promise.resolve(fakeAuthResponse('usr_t', 'tok_t', 60 * 60_000)),
        mergeGuestCart: () => Promise.resolve(emptyMerge('usr_t')),
      },
    })
    await h.manager.start()
    await h.manager.login({ email: 'a@a.test', password: 'x' })
    const onExpired = vi.fn()
    h.manager.onExpired(onExpired)

    await vi.advanceTimersByTimeAsync(59 * 60_000)
    expect(h.manager.getState().status).toBe('authenticated')
    await vi.advanceTimersByTimeAsync(2 * 60_000)

    expect(h.manager.getState()).toMatchObject({ status: 'guest', endReason: 'expired' })
    expect(onExpired).toHaveBeenCalledTimes(1)
  })

  it('a login finishing while the expiry cleanup is awaiting keeps its session and socket', async () => {
    const h = harness({
      api: {
        login: vi
          .fn<AuthApi['login']>()
          .mockResolvedValueOnce(fakeAuthResponse(ana.id, 'tok_old'))
          .mockResolvedValueOnce(fakeAuthResponse(bia.id, 'tok_new')),
        mergeGuestCart: () => Promise.resolve(emptyMerge(bia.id)),
      },
    })
    await h.manager.start()
    await h.manager.login(credentials(ana))
    const oldToken = tokenOf(h) ?? ''
    const gate = deferred<undefined>()
    vi.spyOn(h.queryClient, 'cancelQueries').mockImplementation(() => gate.promise)
    h.queryClient.setQueryData(qk.profile(ana.id), { name: 'Ana' })

    emitSessionExpired({ code: 'SESSION_EXPIRED', token: oldToken })
    await h.manager.login(credentials(bia))
    gate.resolve(undefined)
    await new Promise((resolve) => setTimeout(resolve, 0))

    expect(h.manager.getState()).toMatchObject({ status: 'authenticated', endReason: null })
    expect(h.queryClient.getQueryData<AuthResponse>(qk.session())?.user.id).toBe(bia.id)
    expect(socketTokens(h).at(-1)).toBe('tok_new')
    expect(h.local.getItem('kurio:session')).toContain('tok_new')
    // O dado do usuário anterior sai de qualquer forma.
    expect(h.queryClient.getQueryData(qk.profile(ana.id))).toBeUndefined()
  })

  it('resumes the same user keeping the draft (sameUserAsExpired)', async () => {
    const h = await loggedIn()
    h.session.setItem('kurio:checkout:usr_a', '{"step":2}')
    emitSessionExpired({ code: 'SESSION_EXPIRED', token: tokenOf(h) })
    await vi.waitFor(() => {
      expect(h.manager.getState().status).toBe('guest')
    })

    const outcome = await h.manager.login(credentials(ana))

    expect(outcome.sameUserAsExpired).toBe(true)
    expect(h.session.getItem('kurio:checkout:usr_a')).toBe('{"step":2}')
    expect(h.manager.getState().endReason).toBeNull()
  })

  it('discards the expired user draft when someone else logs in', async () => {
    const h = await loggedIn()
    h.session.setItem('kurio:checkout:usr_a', '{"step":2}')
    emitSessionExpired({ code: 'SESSION_EXPIRED', token: tokenOf(h) })
    await vi.waitFor(() => {
      expect(h.manager.getState().status).toBe('guest')
    })

    const outcome = await h.manager.login(credentials(bia))

    expect(outcome.sameUserAsExpired).toBe(false)
    expect(h.session.getItem('kurio:checkout:usr_a')).toBeNull()
  })
})

describe('user switch (A then B)', () => {
  it('leaves nothing of A in the cache, aborts A in-flight queries and keeps public data', async () => {
    const h = harness()
    await h.manager.start()
    await h.manager.login(credentials(ana))
    h.queryClient.setQueryData(qk.profile(ana.id), { name: 'Ana' })
    h.queryClient.setQueryData(qk.catalog.highlights(), { items: [1] })
    let abortedByCancel = false
    const inFlight = h.queryClient.query({
      queryKey: qk.orders.list(ana.id, {}),
      queryFn: ({ signal }) =>
        new Promise((_resolve, reject) => {
          signal.addEventListener('abort', () => {
            abortedByCancel = true
            reject(new Error('abortada'))
          })
        }),
    })
    inFlight.catch(() => undefined)

    await h.manager.login(credentials(bia))

    expect(abortedByCancel).toBe(true)
    expect(h.queryClient.getQueryCache().findAll({ queryKey: qk.userScope(ana.id) })).toEqual([])
    expect(h.queryClient.getQueryData(qk.catalog.highlights())).toEqual({ items: [1] })
    expect(h.queryClient.getQueryData<AuthResponse>(qk.session())?.user.id).toBe(bia.id)
    expect(h.manager.getState().identity?.userId).toBe(bia.id)
  })

  it('closes A socket and ends with exactly one new socket carrying B token', async () => {
    const h = harness()
    await h.manager.start()
    await h.manager.login(credentials(ana))
    const socketOfA = h.sockets.current()
    const tokenA = tokenOf(h)

    await h.manager.login(credentials(bia))

    const tokenB = tokenOf(h)
    expect(tokenB).not.toBe(tokenA)
    expect(socketOfA?.active).toBe(false)
    expect(socketTokens(h)).toEqual([null, tokenA, tokenB])
    expect(h.sockets.current()).not.toBe(socketOfA)
  })

  it('discards the draft of A, and the intent, when B logs in', async () => {
    const h = harness()
    await h.manager.start()
    await h.manager.login(credentials(ana))
    h.session.setItem('kurio:checkout:usr_a', '{"step":2}')
    h.session.setItem('kurio:intent', '{"type":"favorite"}')

    await h.manager.login(credentials(bia))

    expect(h.session.getItem('kurio:checkout:usr_a')).toBeNull()
    expect(h.session.getItem('kurio:intent')).toBeNull()
  })

  it('keeps the draft when the same user logs in again while authenticated', async () => {
    const h = harness()
    await h.manager.start()
    await h.manager.login(credentials(ana))
    h.session.setItem('kurio:checkout:usr_a', '{"step":2}')

    await h.manager.login(credentials(ana))

    expect(h.session.getItem('kurio:checkout:usr_a')).toBe('{"step":2}')
  })
})

describe('guest cart merge', () => {
  it('moves the guest lines to the user cache and removes the guest cart key', async () => {
    const h = harness({ local: { 'kurio:guestId': GUEST_ID } })
    await h.manager.start()
    await request(CartSchema, {
      method: 'POST',
      url: '/cart/items',
      data: { nftId: 'nft_001', editionId: 'nft_001-1of10', quantity: 2 },
    })
    h.queryClient.setQueryData(qk.cart(qk.owner.guest(GUEST_ID)), { stale: true })

    const outcome = await h.manager.login(credentials(ana))

    const cart = h.queryClient.getQueryData<MergeResult['cart']>(qk.cart(qk.owner.user(ana.id)))
    expect(cart?.items.some((item) => item.editionId === 'nft_001-1of10')).toBe(true)
    expect(h.queryClient.getQueryData(qk.cart(qk.owner.guest(GUEST_ID)))).toBeUndefined()
    expect(outcome.mergeAdjustments).toEqual([])
    expect(app.db.read().carts[`guest:${GUEST_ID}`]).toBeUndefined()
  })

  it('reports the stock adjustments in the outcome', async () => {
    const h = harness({ local: { 'kurio:guestId': GUEST_ID } })
    await h.manager.start()
    await request(CartSchema, {
      method: 'POST',
      url: '/cart/items',
      data: { nftId: 'nft_006', editionId: 'nft_006-1of10', quantity: 2 },
    })

    const outcome = await h.manager.login(credentials(bia))

    expect(outcome.mergeAdjustments).toEqual([
      expect.objectContaining({ requested: 3, applied: 2, reason: 'CLAMPED_TO_STOCK' }),
    ])
  })

  it('keeps the user logged in when the merge fails, flags it, and retries on the next start', async () => {
    const failing = harness({
      local: { 'kurio:guestId': GUEST_ID },
      api: {
        mergeGuestCart: () =>
          Promise.reject(new ApiError({ kind: 'http', code: 'INTERNAL_ERROR', message: 'x' })),
      },
    })
    await failing.manager.start()

    const outcome = await failing.manager.login(credentials(ana))

    expect(outcome.mergeFailed).toBe(true)
    expect(failing.manager.getState().status).toBe('authenticated')
    expect(JSON.parse(failing.local.getItem('kurio:mergePending') ?? 'null')).toEqual({
      userId: ana.id,
    })
    expect(failing.manager.getGuestId()).toBe(GUEST_ID)

    const mergeGuestCart = vi.fn(authApi.mergeGuestCart)
    const next = harness({
      local: {
        'kurio:guestId': GUEST_ID,
        'kurio:session': failing.local.getItem('kurio:session') ?? '',
        'kurio:mergePending': failing.local.getItem('kurio:mergePending') ?? '',
      },
      api: { mergeGuestCart },
    })
    await next.manager.start()

    expect(mergeGuestCart).toHaveBeenCalledTimes(1)
    expect(next.local.getItem('kurio:mergePending')).toBeNull()
    expect(next.queryClient.getQueryData(qk.cart(qk.owner.user(ana.id)))).toBeDefined()
  })

  it('discards a merge that finishes after the session ended', async () => {
    const gate = deferred<MergeResult>()
    const h = harness({
      api: {
        login: () => Promise.resolve(fakeAuthResponse(ana.id, 'tok_late')),
        mergeGuestCart: () => gate.promise,
      },
    })
    await h.manager.start()
    const pending = h.manager.login({ email: 'a@a.test', password: 'x' })
    await vi.waitFor(() => {
      expect(h.manager.getState().status).toBe('authenticated')
    })

    emitSessionExpired({ code: 'SESSION_EXPIRED', token: 'tok_late' })
    await vi.waitFor(() => {
      expect(h.manager.getState().status).toBe('guest')
    })
    gate.resolve(emptyMerge(ana.id))
    await pending

    expect(h.queryClient.getQueryData(qk.cart(qk.owner.user(ana.id)))).toBeUndefined()
  })
})

describe('revalidate (guards)', () => {
  it('asks the server and tears down when the session expired meanwhile', async () => {
    const h = harness()
    await h.manager.start()
    await h.manager.login(credentials(ana))
    await requestNoContent({ method: 'POST', url: '/__mock/sessions/expire' })

    await h.manager.revalidate()

    expect(h.manager.getState()).toMatchObject({ status: 'guest', endReason: 'expired' })
  })

  it('keeps the session on a transient failure', async () => {
    const h = harness({
      api: {
        fetchSession: () =>
          Promise.reject(new ApiError({ kind: 'network', code: 'NETWORK_ERROR', message: 'x' })),
      },
    })
    await h.manager.start()
    await h.manager.login(credentials(ana))

    await expect(h.manager.revalidate()).resolves.toBeUndefined()
    expect(h.manager.getState().status).toBe('authenticated')
  })

  it('asks the server without retries (a slow server must not block navigation)', async () => {
    const h = harness()
    await h.manager.start()
    await h.manager.login(credentials(ana))
    const query = vi.spyOn(h.queryClient, 'query')

    await h.manager.revalidate()

    expect(query).toHaveBeenCalledWith(expect.objectContaining({ retry: false, staleTime: 0 }))
  })

  it('does nothing for a guest', async () => {
    const fetchSession = vi.fn(authApi.fetchSession)
    const h = harness({ api: { fetchSession } })
    await h.manager.start()

    await h.manager.revalidate()

    expect(fetchSession).not.toHaveBeenCalled()
  })
})

describe('guest id', () => {
  it('keeps answering the guest id while logged in (the merge needs it)', async () => {
    const h = harness({ local: { 'kurio:guestId': GUEST_ID } })
    await h.manager.start()
    await h.manager.login(credentials(ana))

    expect(h.manager.getGuestId()).toBe(GUEST_ID)
  })
})
