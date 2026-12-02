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

/**
 * Dono único do ciclo de vida da sessão (ARCHITECTURE.md §8): login, cadastro, logout, expiração,
 * troca de usuário, merge do carrinho de visitante e o socket. Não conhece React nem o roteador:
 * a UI o lê por contexto (`useAuth`) e o roteador por `context.session` (guards). Dados do usuário
 * ficam no Query (`qk.session()`); aqui só vive a identidade `{ userId, token, expiresAt }`.
 *
 * Disciplina de concorrência:
 * - login, cadastro, logout e o boot são serializados (`runExclusive`): nunca há dois em voo;
 * - um contador de época sobe a cada mudança de identidade, e toda continuação assíncrona confere
 *   a época antes de escrever (uma resposta tardia do usuário A nunca grava no B);
 * - a limpeza vira o estado para visitante de forma síncrona, antes de qualquer `await`.
 */

export type SessionStatus = 'restoring' | 'guest' | 'authenticated'
/** Por que a última sessão acabou; `expired` faz os guards pedirem login com `reason=expired`. */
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
  /** Ajustes de estoque do merge do carrinho de visitante (vazio se nada foi ajustado). */
  mergeAdjustments: MergeAdjustment[]
  /** O merge falhou: o login vale, o carrinho de visitante segue no servidor e será tentado de novo. */
  mergeFailed: boolean
  /** O login é do mesmo usuário cuja sessão expirou (o rascunho de checkout foi mantido). */
  sameUserAsExpired: boolean
}

export interface ExpiredInfo {
  userId: string
}

export interface SessionManager {
  getState: () => SessionState
  subscribe: (listener: () => void) => () => void
  /** Registra o provedor de auth e restaura a sessão guardada. Idempotente. */
  start: () => Promise<void>
  /** Resolve quando o boot terminou (sessão restaurada ou visitante). */
  ready: () => Promise<void>
  login: (credentials: { email: string; password: string }) => Promise<AuthOutcome>
  register: (body: { username: string; email: string; password: string }) => Promise<AuthOutcome>
  logout: () => Promise<void>
  /** Pergunta ao servidor se a sessão ainda vale (guards); falha transitória mantém a sessão. */
  revalidate: () => Promise<void>
  handleExpired: (event: SessionExpiredEvent) => void
  /** Chamado depois da limpeza de uma expiração (uma vez por sessão encerrada). */
  onExpired: (listener: (info: ExpiredInfo) => void) => () => void
  getGuestId: () => string
  /** Para testes: solta o assinante global de `sessionExpired` e o timer. */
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

/** `setTimeout` guarda o atraso em 32 bits com sinal: acima disso dispara na hora. */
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

  /** Devolve a identidade e a época que esta entrada criou (as continuações comparam com ela). */
  function enterAuthenticated(response: AuthResponse): {
    identity: SessionIdentity
    atEpoch: number
  } {
    const identity: SessionIdentity = {
      userId: response.session.userId,
      token: response.session.token,
      expiresAt: response.session.expiresAt,
    }
    // O socket primeiro: se a fábrica falhar nada foi gravado e o login inteiro falha (atômico).
    socket.connect(identity.token)
    persistence.writeSession(identity)
    queryClient.setQueryData(qk.session(), response)
    epoch += 1
    setState({ status: 'authenticated', identity, endReason: null })
    scheduleExpiry(identity)
    return { identity, atEpoch: epoch }
  }

  /**
   * Encerra a identidade atual. O estado vira visitante e o token some de forma síncrona (nenhuma
   * requisição seguinte leva o Bearer antigo); depois cancela e remove tudo de `['user', U]`, nunca
   * `clear()` (o catálogo público continua em cache).
   */
  async function teardown(reason: TeardownReason, userId: string | null): Promise<void> {
    const previousGuestId = state.guestId
    epoch += 1
    const atEpoch = epoch
    clearTimer()
    persistence.clearSession()
    setState({ status: 'guest', identity: null, endReason: reason === 'switch' ? null : reason })

    if (userId !== null) {
      await queryClient.cancelQueries({ queryKey: qk.userScope(userId) })
      // Um login pode ter terminado durante o `await` (a expiração não é serializada). O dado do
      // mesmo usuário agora é do login novo e fica; o de outro usuário sai sempre.
      if (state.identity?.userId !== userId) {
        queryClient.removeQueries({ queryKey: qk.userScope(userId) })
      }
    }
    // Superada por um login: nada de `['session']`, socket nem armazenamento (são do login novo).
    if (epoch !== atEpoch) return
    queryClient.removeQueries({ queryKey: qk.session() })
    // Na troca de usuário o login seguinte abre o socket do novo: não criamos um de visitante à toa.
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
    // 401 atrasado de uma sessão anterior: o token do evento não é o atual.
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
      // A sessão acabou no meio (época mudou): nada a registrar, o próximo login faz o merge.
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
      // Visitante também tem socket: `nft.updated` chega a ele (contracts §6).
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
    // Com a identidade já no estado, o `GET /auth/session` leva o Bearer.
    setState({ status: 'restoring', identity })
    try {
      const response = await api.fetchSession()
      if (epoch !== atEpoch) return
      const restored = enterAuthenticated(response)
      await retryPendingMerge(restored.identity, restored.atEpoch)
    } catch (error: unknown) {
      if (epoch !== atEpoch) return
      // Só rede, timeout e 5xx são transitórios. 401 e qualquer outra falha (resposta fora do
      // contrato, 4xx inesperado) invalidam a sessão guardada.
      if (!isTransientError(error)) {
        await expire(identity)
        return
      }
      // Rede fora ou 5xx no boot: não deslogamos quem só está offline. A sessão vale até o
      // servidor dizer o contrário (o primeiro 401 dispara a expiração).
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
        // Sem sessão (segundo clique, expirou antes): nada a encerrar nem a rotacionar.
        if (current === null) return
        // A revogação sai com o token capturado e não é esperada: o estado local vira visitante
        // na hora (a UI não espera a rede) e uma falha no servidor é ignorada (contracts §4.1).
        void api.logout(current.token).catch(() => undefined)
        await teardown('logout', current.userId)
      }),
    async revalidate() {
      if (state.status !== 'authenticated') return
      try {
        // `staleTime: 0`: o guard sempre pergunta ao servidor (a expiração tem de ser percebida na
        // navegação). 401 dispara `sessionExpired` pelo interceptor; falha transitória mantém a sessão.
        await queryClient.query({ ...sessionQueryOptions(api), staleTime: 0, retry: false })
      } catch {
        // Tratado pelo evento (401) ou ignorado (rede): a decisão é lida do estado pelo guard.
      }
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
