import type { QueryClient } from '@tanstack/react-query'
import type { Socket } from 'socket.io-client'
import { EVENT_TYPES, EventSchema, type AppEvent } from '@/contracts'
import { toastAnnouncer, type Announcer } from './announce'
import { createEventGuard } from './event-guard'
import { reconcileAfterReconnect } from './reconcile'
import { applyEvent, isPrivateVersionKey } from './reducer'
import type { SocketManager } from './socket'

/**
 * Controlador da camada de tempo real (ARCHITECTURE.md §11). Liga-se ao socket que o módulo de sessão
 * possui (`SocketManager`: um por identidade, fechado e recriado em login, logout, troca e expiração)
 * e nunca abre nem fecha conexões. Em cada socket registra só os listeners dele, e os remove ao trocar
 * de socket ou ao parar (desmontagem, logout), então nada vaza entre sessões.
 *
 * Regras de aceitação (docs/contracts.md §6, nesta ordem): schema Zod → `eventId` já visto → evento
 * privado de outro usuário (ou de um socket que já não é o atual) → versão antiga (no redutor).
 */

export type ConnectionStatus = 'connecting' | 'connected' | 'disconnected'

/** O mínimo da sessão que a camada precisa: quem é o usuário agora (a sessão é lida a cada evento). */
export interface RealtimeSession {
  getState: () => { identity: { userId: string } | null }
}

export interface RealtimeControllerOptions {
  queryClient: QueryClient
  sockets: Pick<SocketManager, 'current' | 'generation' | 'subscribe'>
  session: RealtimeSession
  /** Padrão: o Toaster do app (região `aria-live`). */
  announce?: Announcer
}

export interface RealtimeController {
  /** Liga-se ao socket atual e aos seguintes; devolve a função que desfaz tudo (idempotente). */
  start: () => () => void
  /** Aplica um evento recebido (validação, deduplicação, sessão e patch). Exposto para testes. */
  ingest: (raw: unknown) => void
  status: () => ConnectionStatus
  subscribeStatus: (listener: () => void) => () => void
}

interface Binding {
  detach: () => void
}

export function createRealtimeController(options: RealtimeControllerOptions): RealtimeController {
  const { queryClient, sockets, session } = options
  const announce = options.announce ?? toastAnnouncer
  const guard = createEventGuard()
  const statusListeners = new Set<() => void>()
  let status: ConnectionStatus = 'disconnected'
  let binding: Binding | null = null
  let unsubscribeManager: (() => void) | null = null

  const currentUserId = (): string | null => session.getState().identity?.userId ?? null

  function setStatus(next: ConnectionStatus): void {
    if (status === next) return
    status = next
    for (const listener of [...statusListeners]) listener()
  }

  /** Um evento com dono só vale para o usuário atual (nunca para visitante nem para o usuário anterior). */
  function isAddressedToCurrentUser(event: AppEvent): boolean {
    if (event.userId === null) return event.type === 'nft.updated'
    return event.userId === currentUserId()
  }

  function ingest(raw: unknown): void {
    const parsed = EventSchema.safeParse(raw)
    if (!parsed.success) {
      console.warn('[realtime] evento fora do contrato descartado', parsed.error.issues)
      return
    }
    const event = parsed.data
    if (guard.hasSeen(event.eventId)) return
    // Descartado por endereço: não consome o `eventId` (o mesmo evento é legítimo para o dono).
    if (!isAddressedToCurrentUser(event)) return
    guard.markSeen(event.eventId)
    try {
      applyEvent({ queryClient, guard, announce }, event)
    } catch (error: unknown) {
      console.error('[realtime] falha ao aplicar o evento', error)
    }
  }

  function unbind(): void {
    binding?.detach()
    binding = null
  }

  function bind(socket: Socket | null, generation: number): void {
    unbind()
    // Nova identidade/socket: versões de dados privados do anterior não valem mais.
    guard.forgetVersions(isPrivateVersionKey)
    if (socket === null) {
      setStatus('disconnected')
      return
    }

    const isCurrent = (): boolean =>
      sockets.current() === socket && sockets.generation() === generation
    let hasConnected = socket.connected
    setStatus(socket.connected ? 'connected' : 'connecting')

    const onEvent = (raw: unknown): void => {
      if (isCurrent()) ingest(raw)
    }
    const onConnect = (): void => {
      if (!isCurrent()) return
      setStatus('connected')
      // Reconexão (não a primeira): o que aconteceu durante a queda só o REST sabe.
      if (hasConnected) reconcileAfterReconnect(queryClient, currentUserId())
      hasConnected = true
    }
    const onDown = (): void => {
      if (isCurrent()) setStatus('disconnected')
    }

    for (const type of EVENT_TYPES) socket.on(type, onEvent)
    socket.on('connect', onConnect)
    socket.on('disconnect', onDown)
    socket.on('connect_error', onDown)

    binding = {
      detach() {
        for (const type of EVENT_TYPES) socket.off(type, onEvent)
        socket.off('connect', onConnect)
        socket.off('disconnect', onDown)
        socket.off('connect_error', onDown)
      },
    }
  }

  function stop(): void {
    unsubscribeManager?.()
    unsubscribeManager = null
    unbind()
    setStatus('disconnected')
  }

  return {
    start() {
      stop()
      unsubscribeManager = sockets.subscribe(bind)
      bind(sockets.current(), sockets.generation())
      return stop
    },
    ingest,
    status: () => status,
    subscribeStatus(listener) {
      statusListeners.add(listener)
      return () => {
        statusListeners.delete(listener)
      }
    },
  }
}
