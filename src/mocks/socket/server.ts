import { toSocketIo } from '@mswjs/socket.io-binding'
import { ws, type WebSocketHandler, type WebSocketHandlerConnection } from 'msw'
import { uuid } from '@/lib/ids'
import { validateToken } from '@/mocks/auth/resolve-auth'
import type { MockDb } from '@/mocks/db/store'
import type { ScenarioRuntime } from '@/mocks/scenarios/runtime'
import { MockHttpError } from '@/mocks/util/http-error'
import { createEmitter, type Emitter } from './emitter'
import { parseClientPacket } from './handshake'
import { createRooms, type Rooms, type SocketPeer } from './rooms'

type Connection = WebSocketHandlerConnection

const SOCKET_IO_PATH = /^\/socket\.io\/?$/

const ENGINE_PING = '2'

export const HEARTBEAT_MS = 20_000

const CLOSE_GOING_AWAY = 1001

const CLOSE_TRY_AGAIN_LATER = 1013

const REFUSE_DELAY_MS = 50

const WEBSOCKET_CLOSING = 2

export interface SocketHost {
  db: MockDb
  scenarios: ScenarioRuntime
}

export interface SocketServer extends Pick<Emitter, 'emit' | 'duplicateLast' | 'stale'> {
  handler: WebSocketHandler

  disconnect: (blockReconnectMs?: number) => void

  reset: () => void

  syncScenarios: () => void

  size: () => number

  dispose: () => void
}

function refuse(client: Connection['client']): void {
  setTimeout(() => {
    const pageSocket: unknown = Reflect.get(client, 'socket')
    if (pageSocket instanceof EventTarget) pageSocket.dispatchEvent(new Event('error'))
    client.close(CLOSE_TRY_AGAIN_LATER, 'mock: reconexão recusada')
  }, REFUSE_DELAY_MS)
}

export function isSocketIoUrl(url: URL): boolean {
  return SOCKET_IO_PATH.test(url.pathname)
}

function createPeer(connection: Connection): SocketPeer {
  const io = toSocketIo(connection)
  return {
    id: uuid(),
    token: null,
    send: (type, event) => {
      io.client.emit(type, event)
    },
    close: (code, reason) => {
      connection.client.close(code, reason)
    },
  }
}

function hasClosed(client: Connection['client']): boolean {
  const pageSocket: unknown = Reflect.get(client, 'socket')
  if (!(pageSocket instanceof EventTarget)) return false
  const state: unknown = Reflect.get(pageSocket, 'readyState')
  return typeof state === 'number' && state >= WEBSOCKET_CLOSING
}

function watchClient(client: Connection['client'], peer: SocketPeer, rooms: Rooms): void {
  const heartbeat = setInterval(() => {
    client.send(ENGINE_PING)
  }, HEARTBEAT_MS)
  client.addEventListener('message', (event) => {
    const packet = parseClientPacket(event.data)
    if (packet.kind === 'connect') peer.token = packet.token
    else if (packet.kind === 'disconnect') rooms.leave(peer)
  })
  const cleanup = (): void => {
    clearInterval(heartbeat)
    rooms.leave(peer)
  }
  client.addEventListener('close', cleanup)

  if (hasClosed(client)) cleanup()
}

function sessionResolver(db: MockDb): (token: string | null) => string | null {
  return (token) => {
    if (token === null) return null
    const session = validateToken(db.read(), token, Date.now())
    return session instanceof MockHttpError ? null : session.id
  }
}

function acceptConnection(connection: Connection, rooms: Rooms, refuses: () => boolean): void {
  const { client, server } = connection
  if (!isSocketIoUrl(client.url)) {
    server.connect()
    return
  }
  if (refuses()) {
    refuse(client)
    return
  }

  const peer = createPeer(connection)
  rooms.join(peer)
  watchClient(client, peer, rooms)
}

export function createSocketServer({ db, scenarios }: SocketHost): SocketServer {
  const rooms = createRooms(sessionResolver(db))
  const emitter = createEmitter(rooms, db)
  let blockedUntilMs = 0
  let unsubscribe: (() => void) | undefined

  const subscribe = (): void => {
    unsubscribe ??= db.subscribe(emitter.onChanges)
  }
  subscribe()

  const refusesConnections = (): boolean =>
    scenarios.isActive('offline') || Date.now() < blockedUntilMs

  const handler = ws.link('*').addEventListener('connection', (connection) => {
    acceptConnection(connection, rooms, refusesConnections)
  })

  return {
    handler,
    emit: emitter.emit,
    duplicateLast: emitter.duplicateLast,
    stale: emitter.stale,
    size: rooms.size,
    disconnect(blockReconnectMs = 0) {
      blockedUntilMs = Date.now() + blockReconnectMs
      rooms.closeAll(CLOSE_GOING_AWAY, 'mock: disconnect')
    },
    reset() {
      subscribe()
      blockedUntilMs = 0
      emitter.reset()
      rooms.closeAll(CLOSE_GOING_AWAY, 'mock: reset')
    },
    syncScenarios() {
      if (scenarios.isActive('offline')) rooms.closeAll(CLOSE_GOING_AWAY, 'mock: offline')
    },
    dispose() {
      unsubscribe?.()
      unsubscribe = undefined
      rooms.closeAll(CLOSE_GOING_AWAY, 'mock: dispose')
    },
  }
}
