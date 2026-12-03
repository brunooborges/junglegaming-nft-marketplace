import {
  io,
  WebSocket as EngineWebSocket,
  type ManagerOptions,
  type Socket,
  type SocketOptions,
} from 'socket.io-client'
import { env } from '@/lib/env'

class LateBoundWebSocket extends EngineWebSocket {
  override createSocket(uri: string, protocols: string | string[] | undefined): WebSocket {
    return protocols === undefined ? new WebSocket(uri) : new WebSocket(uri, protocols)
  }
}

const defaultFactory: SocketFactory = (url, options) =>
  io(url, { ...options, transports: [LateBoundWebSocket] })

export type SocketFactory = (
  url: string,
  options: Partial<ManagerOptions & SocketOptions>,
) => Socket

export type SocketListener = (socket: Socket | null, generation: number) => void

export interface SocketManagerOptions {
  url?: string

  trustedOrigins?: readonly string[]
  factory?: SocketFactory
  whenReady?: () => Promise<unknown>
}

export interface SocketManager {
  current: () => Socket | null
  generation: () => number

  connect: (token: string | null) => Socket

  disconnect: () => void
  subscribe: (listener: SocketListener) => () => void
}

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

      const origin = originOf(url)
      const trusted = options.trustedOrigins ?? defaultTrustedOrigins()
      const canSendToken = origin !== null && trusted.includes(origin)
      if (token !== null && !canSendToken) {
        console.warn(
          '[socket] origem não confiável: conectando como visitante, sem enviar o token.',
        )
      }

      const gate = options.whenReady?.()
      const created = factory(url, {
        path: '/socket.io',
        transports: ['websocket'],
        auth: token === null || !canSendToken ? {} : { token },
        ...(gate === undefined ? {} : { autoConnect: false }),
      })
      socket = created
      if (gate !== undefined) {
        void gate.then(() => {
          if (socket === created) created.connect()
        })
      }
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
