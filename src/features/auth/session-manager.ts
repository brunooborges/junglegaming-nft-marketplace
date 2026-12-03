import type { QueryClient } from '@tanstack/react-query'
import type { AuthResponse, MergeAdjustment, User } from '@/contracts'
import { setAuthProvider } from '@/lib/http/client'
import { onSessionExpired, type SessionExpiredEvent } from '@/lib/http/session-events'
import { isTransientError } from '@/lib/query-client'
import { qk } from '@/lib/query-keys'
import type { StorageLike } from '@/lib/storage'
import type { SocketManager } from '@/realtime'
import type { AuthApi } from './api'
import { sessionQueryOptions } from './queries'
import { createSessionStorage, type SessionStorage } from './session-storage'

export type SessionStatus = 'restoring' | 'guest' | 'authenticated'

export type SessionEndReason = 'expired' | 'logout' | null

export interface SessionIdentity {
  userId: string
  token: string
  expiresAt: string
}

export interface SessionState {
  status: SessionStatus
  identity: SessionIdentity | null
  endReason: SessionEndReason
  guestId: string
}

export interface AuthOutcome {
  user: User

  mergeAdjustments: MergeAdjustment[]

  mergeFailed: boolean

  sameUserAsExpired: boolean
}

export interface ExpiredInfo {
  userId: string
}

export interface SessionManager {
  getState: () => SessionState
  subscribe: (listener: () => void) => () => void

  start: () => Promise<void>

  ready: () => Promise<void>
  login: (credentials: { email: string; password: string }) => Promise<AuthOutcome>
  register: (body: { username: string; email: string; password: string }) => Promise<AuthOutcome>
  logout: () => Promise<void>

  revalidate: () => Promise<void>
  handleExpired: (event: SessionExpiredEvent) => void

  onExpired: (listener: (info: ExpiredInfo) => void) => () => void
  getGuestId: () => string

  dispose: () => void
}

export interface SessionManagerDeps {
  queryClient: QueryClient
  storage: { local: StorageLike | null; session: StorageLike | null }
  api: AuthApi
  socket: Pick<SocketManager, 'connect' | 'disconnect'>
  now?: () => number
  uuid?: () => string
}

type TeardownReason = 'expired' | 'logout' | 'switch'

const MAX_TIMER_MS = 2 ** 31 - 1

export function createSessionManager(deps: SessionManagerDeps): SessionManager {
  const { queryClient, api, socket } = deps
  const now = deps.now ?? (() => Date.now())
  const persistence: SessionStorage = createSessionStorage({
    local: deps.storage.local,
    session: deps.storage.session,
    ...(deps.uuid ? { uuid: deps.uuid } : {}),
  })

  let state: SessionState = {
    status: 'restoring',
    identity: null,
    endReason: null,
    guestId: persistence.getGuestId(),
  }
  const stateListeners = new Set<() => void>()
  const expiredListeners = new Set<(info: ExpiredInfo) => void>()
  let epoch = 0
  let timer: ReturnType<typeof setTimeout> | null = null
  let stopListening: (() => void) | null = null
  let started = false
  let lastExpiredUserId: string | null = null
  let chain: Promise<unknown> = Promise.resolve()

  let markReady!: () => void
  const readyPromise = new Promise<void>((resolve) => {
    markReady = resolve
  })

  function setState(patch: Partial<SessionState>): void {
    state = { ...state, ...patch }
    for (const listener of [...stateListeners]) listener()
  }

  function runExclusive<T>(task: () => Promise<T>): Promise<T> {
    const run = chain.then(task)
    chain = run.catch(() => undefined)
    return run
  }

  function clearTimer(): void {
    if (timer !== null) clearTimeout(timer)
    timer = null
  }

  function scheduleExpiry(identity: SessionIdentity): void {
    clearTimer()
    const arm = (): void => {
      const remaining = Date.parse(identity.expiresAt) - now()
      if (remaining <= 0) {
        handleExpired({ code: 'SESSION_EXPIRED', token: identity.token })
        return
      }
      timer = setTimeout(arm, Math.min(remaining, MAX_TIMER_MS))
    }
    arm()
  }

  function enterAuthenticated(response: AuthResponse): {
    identity: SessionIdentity
    atEpoch: number
  } {
    const identity: SessionIdentity = {
      userId: response.session.userId,
      token: response.session.token,
      expiresAt: response.session.expiresAt,
    }

    socket.connect(identity.token)
    persistence.writeSession(identity)
    queryClient.setQueryData(qk.session(), response)
    epoch += 1
    setState({ status: 'authenticated', identity, endReason: null })
    scheduleExpiry(identity)
    return { identity, atEpoch: epoch }
  }

  async function teardown(reason: TeardownReason, userId: string | null): Promise<void> {
    const previousGuestId = state.guestId
    epoch += 1
    const atEpoch = epoch
    clearTimer()
    persistence.clearSession()
    setState({ status: 'guest', identity: null, endReason: reason === 'switch' ? null : reason })

    if (userId !== null) {
      await queryClient.cancelQueries({ queryKey: qk.userScope(userId) })

      if (state.identity?.userId !== userId) {
        queryClient.removeQueries({ queryKey: qk.userScope(userId) })
      }
    }

    if (epoch !== atEpoch) return
    queryClient.removeQueries({ queryKey: qk.session() })

    if (reason === 'switch') socket.disconnect()
    else socket.connect(null)

    persistence.clearIntent()
    if (reason === 'expired') {
      lastExpiredUserId = userId
      return
    }
    lastExpiredUserId = null
    if (userId !== null) persistence.clearCheckoutDraft(userId)
    if (reason === 'logout') {
      queryClient.removeQueries({ queryKey: qk.cart(qk.owner.guest(previousGuestId)) })
      persistence.clearMergePending()
      setState({ guestId: persistence.rotateGuestId() })
    }
  }

  async function expire(identity: SessionIdentity): Promise<void> {
    await teardown('expired', identity.userId)
    for (const listener of [...expiredListeners]) {
      try {
        listener({ userId: identity.userId })
      } catch (error: unknown) {
        console.error('[session] assinante de expiração falhou', error)
      }
    }
  }

  function handleExpired(event: SessionExpiredEvent): void {
    const current = state.identity

    if (current === null) return
    if (event.token !== current.token) return
    expire(current).catch((error: unknown) => {
      console.error('[session] falha ao encerrar a sessão expirada', error)
    })
  }

  async function mergeGuestCart(
    userId: string,
    atEpoch: number,
  ): Promise<Pick<AuthOutcome, 'mergeAdjustments' | 'mergeFailed'>> {
    const guestId = state.guestId
    try {
      const result = await api.mergeGuestCart()
      if (epoch !== atEpoch) return { mergeAdjustments: [], mergeFailed: false }
      queryClient.setQueryData(qk.cart(qk.owner.user(userId)), result.cart)
      queryClient.removeQueries({ queryKey: qk.cart(qk.owner.guest(guestId)) })
      persistence.clearMergePending()
      return { mergeAdjustments: result.adjustments, mergeFailed: false }
    } catch {
      if (epoch !== atEpoch) return { mergeAdjustments: [], mergeFailed: false }
      persistence.setMergePending(userId)
      return { mergeAdjustments: [], mergeFailed: true }
    }
  }

  async function applyAuth(response: AuthResponse): Promise<AuthOutcome> {
    const previous = state.identity
    let sameUserAsExpired = false
    if (previous !== null && previous.userId !== response.user.id) {
      await teardown('switch', previous.userId)
    } else if (previous === null) {
      sameUserAsExpired = lastExpiredUserId === response.user.id
      if (lastExpiredUserId !== null && !sameUserAsExpired) {
        persistence.clearCheckoutDraft(lastExpiredUserId)
      }
      lastExpiredUserId = null
    }
    const { atEpoch } = enterAuthenticated(response)
    const merge = await mergeGuestCart(response.user.id, atEpoch)
    return { user: response.user, sameUserAsExpired, ...merge }
  }

  async function restore(): Promise<void> {
    const stored = persistence.readSession()
    if (stored === null) {
      setState({ status: 'guest' })

      socket.connect(null)
      return
    }
    if (Date.parse(stored.expiresAt) <= now()) {
      persistence.clearSession()
      lastExpiredUserId = stored.userId
      setState({ status: 'guest', endReason: 'expired' })
      socket.connect(null)
      return
    }

    const identity: SessionIdentity = { ...stored }
    epoch += 1
    const atEpoch = epoch

    setState({ status: 'restoring', identity })
    try {
      const response = await api.fetchSession()
      if (epoch !== atEpoch) return
      const restored = enterAuthenticated(response)
      await retryPendingMerge(restored.identity, restored.atEpoch)
    } catch (error: unknown) {
      if (epoch !== atEpoch) return

      if (!isTransientError(error)) {
        await expire(identity)
        return
      }

      setState({ status: 'authenticated' })
      socket.connect(identity.token)
      scheduleExpiry(identity)
    }
  }

  async function retryPendingMerge(identity: SessionIdentity, atEpoch: number): Promise<void> {
    const pending = persistence.readMergePending()
    if (pending === null) return
    if (pending.userId !== identity.userId) {
      persistence.clearMergePending()
      return
    }
    await mergeGuestCart(identity.userId, atEpoch)
  }

  async function restoreSafely(): Promise<void> {
    try {
      await restore()
    } catch (error: unknown) {
      console.error('[session] falha ao restaurar a sessão', error)
      if (state.status === 'restoring') {
        setState({ status: 'guest', identity: null })
        socket.connect(null)
      }
    }
  }

  return {
    getState: () => state,
    subscribe(listener) {
      stateListeners.add(listener)
      return () => {
        stateListeners.delete(listener)
      }
    },
    start() {
      if (started) return readyPromise
      started = true
      setAuthProvider({
        getToken: () => state.identity?.token ?? null,
        getGuestId: () => persistence.getGuestId(),
      })
      stopListening = onSessionExpired(handleExpired)
      void runExclusive(restoreSafely).then(markReady)
      return readyPromise
    },
    ready: () => readyPromise,
    login: (credentials) => runExclusive(async () => applyAuth(await api.login(credentials))),
    register: (body) => runExclusive(async () => applyAuth(await api.register(body))),
    logout: () =>
      runExclusive(async () => {
        const current = state.identity

        if (current === null) return

        void api.logout(current.token).catch(() => undefined)
        await teardown('logout', current.userId)
      }),
    async revalidate() {
      if (state.status !== 'authenticated') return
      try {
        await queryClient.query({ ...sessionQueryOptions(api), staleTime: 0, retry: false })
      } catch {}
    },
    handleExpired,
    onExpired(listener) {
      expiredListeners.add(listener)
      return () => {
        expiredListeners.delete(listener)
      }
    },
    getGuestId: () => persistence.getGuestId(),
    dispose() {
      stopListening?.()
      stopListening = null
      clearTimer()
      stateListeners.clear()
      expiredListeners.clear()
    },
  }
}
