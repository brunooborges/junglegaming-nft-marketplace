import {
  io,
  WebSocket as EngineWebSocket,
  type ManagerOptions,
  type Socket,
  type SocketOptions,
} from 'socket.io-client'
import { env } from '@/lib/env'

/**
 * Ciclo de vida do socket (ARCHITECTURE.md §11, contracts §6). Aqui só existe a fábrica: quem cuida
 * da identidade (módulo de sessão) chama `connect(token)` em login, logout, troca de usuário e
 * expiração, e `realtime/controller.ts` registra os listeners no socket atual. Um socket por identidade: o
 * anterior é fechado e perde todos os listeners antes de o novo existir.
 */

/**
 * Transporte `websocket` do engine.io que resolve `globalThis.WebSocket` a CADA conexão. O engine.io
 * guarda o construtor quando o módulo é avaliado; o MSW (build de demo) troca `globalThis.WebSocket`
 * depois disso (`enableMocks` roda antes do render, não antes dos imports), então sem isto o app abria
 * um WebSocket de verdade, recusado pelo servidor estático. Mesmo nome (`websocket`) e mesmo protocolo.
 */
class LateBoundWebSocket extends EngineWebSocket {
  override createSocket(uri: string, protocols: string | string[] | undefined): WebSocket {
    return protocols === undefined ? new WebSocket(uri) : new WebSocket(uri, protocols)
  }
}

/** Fábrica padrão: `io` com o transporte de ligação tardia (as opções recebidas seguem `transports: ['websocket']`). */
const defaultFactory: SocketFactory = (url, options) =>
  io(url, { ...options, transports: [LateBoundWebSocket] })

export type SocketFactory = (
  url: string,
  options: Partial<ManagerOptions & SocketOptions>,
) => Socket

/** `generation` identifica a instância: assinantes comparam para descartar eventos de um socket antigo. */
export type SocketListener = (socket: Socket | null, generation: number) => void

export interface SocketManagerOptions {
  /** Padrão: `VITE_SOCKET_URL` ou a origem da página. */
  url?: string
  /** Origens que podem receber o token (padrão: a da página e a da API). Outra origem conecta como visitante. */
  trustedOrigins?: readonly string[]
  factory?: SocketFactory
}

export interface SocketManager {
  current: () => Socket | null
  generation: () => number
  /** Fecha o socket anterior (e seus listeners) e abre outro; `null` conecta como visitante. */
  connect: (token: string | null) => Socket
  /** Fecha o socket atual, se houver. */
  disconnect: () => void
  subscribe: (listener: SocketListener) => () => void
}

/** Origem de `value` (resolvida contra a página), ou `null` se não for uma URL. */
function originOf(value: string): string | null {
  try {
    return new URL(value, window.location.origin).origin
  } catch {
    return null
  }
}

function defaultTrustedOrigins(): string[] {
  const api = originOf(env.VITE_API_BASE_URL)
  return [window.location.origin, ...(api === null ? [] : [api])]
}

function releaseSocket(socket: Socket): void {
  socket.removeAllListeners()
  socket.close()
}

export function createSocketManager(options: SocketManagerOptions = {}): SocketManager {
  const factory: SocketFactory = options.factory ?? defaultFactory
  const listeners = new Set<SocketListener>()
  let socket: Socket | null = null
  let generation = 0

  function publish(): void {
    for (const listener of [...listeners]) {
      try {
        listener(socket, generation)
      } catch (error: unknown) {
        console.error('[socket] assinante falhou', error)
      }
    }
  }

  return {
    current: () => socket,
    generation: () => generation,
    connect(token) {
      if (socket) releaseSocket(socket)
      const url = options.url ?? env.VITE_SOCKET_URL ?? window.location.origin
      // O token só vai a origens nossas (como `targetsApi` faz para o HTTP): um VITE_SOCKET_URL
      // apontando para terceiros receberia a sessão do usuário.
      const origin = originOf(url)
      const trusted = options.trustedOrigins ?? defaultTrustedOrigins()
      const canSendToken = origin !== null && trusted.includes(origin)
      if (token !== null && !canSendToken) {
        console.warn(
          '[socket] origem não confiável: conectando como visitante, sem enviar o token.',
        )
      }
      // Só websocket: o long-polling é HTTP e o transporte mock não o suporta (ARCHITECTURE §13).
      socket = factory(url, {
        path: '/socket.io',
        transports: ['websocket'],
        auth: token === null || !canSendToken ? {} : { token },
      })
      generation += 1
      publish()
      return socket
    },
    disconnect() {
      if (!socket) return
      releaseSocket(socket)
      socket = null
      generation += 1
      publish()
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
  }
}
