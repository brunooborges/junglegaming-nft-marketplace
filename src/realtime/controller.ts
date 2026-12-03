import type { QueryClient } from '@tanstack/react-query'
import type { Socket } from 'socket.io-client'
import { EVENT_TYPES, EventSchema, type AppEvent } from '@/contracts'
import { toastAnnouncer, type Announcer } from './announce'
import { createEventGuard } from './event-guard'
import { reconcileAfterFirstConnect, reconcileAfterReconnect } from './reconcile'
import { applyEvent, isPrivateVersionKey } from './reducer'
import type { SocketManager } from './socket'

export type ConnectionStatus = 'connecting' | 'connected' | 'disconnected'

export interface RealtimeSession {
  getState: () => { identity: { userId: string } | null }
}

export interface RealtimeControllerOptions {
  queryClient: QueryClient
  sockets: Pick<SocketManager, 'current' | 'generation' | 'subscribe'>
  session: RealtimeSession

  announce?: Announcer
}

export interface RealtimeController {
  start: () => () => void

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

    guard.forgetVersions(isPrivateVersionKey)
    if (socket === null) {
      setStatus('disconnected')
      return
    }

    const isCurrent = (): boolean =>
      sockets.current() === socket && sockets.generation() === generation
    let hasConnected = socket.connected
    setStatus(socket.connected ? 'connected' : 'connecting')
    if (socket.connected) reconcileAfterFirstConnect(queryClient, currentUserId())

    const onEvent = (raw: unknown): void => {
      if (isCurrent()) ingest(raw)
    }
    const onConnect = (): void => {
      if (!isCurrent()) return
      setStatus('connected')

      if (hasConnected) reconcileAfterReconnect(queryClient, currentUserId())
      else reconcileAfterFirstConnect(queryClient, currentUserId())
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
