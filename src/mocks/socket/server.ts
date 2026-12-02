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

/**
 * Servidor Socket.IO mock (ARCHITECTURE §13). `ws.link('*')` intercepta a classe `WebSocket` da
 * PÁGINA (não o Service Worker); a binding `@mswjs/socket.io-binding` fala engine.io/socket.io por
 * cima dela. Só `transports: ['websocket']` funciona: long-polling é HTTP e não é suportado.
 *
 * O handler casa qualquer URL `ws(s)://`, porque o MSW remove o prefixo `/socket.io/` antes de
 * comparar (o HMR do Vite em `/` colidiria). Por isso o corpo do handler filtra: conexões que não
 * são do Socket.IO seguem para o servidor real (`server.connect()`).
 */

type Connection = WebSocketHandlerConnection

/** Caminho do Socket.IO (contracts §6). */
const SOCKET_IO_PATH = /^\/socket\.io\/?$/
/** Engine.io v4: o servidor manda `2` (ping); o cliente responde `3`. */
const ENGINE_PING = '2'
/** Abaixo do `pingInterval` (25 s) anunciado pela binding; o cliente desiste após 25 s + 5 s. */
export const HEARTBEAT_MS = 20_000
/** 1001 "going away": o cliente vê `transport close` e reconecta sozinho (MOCK-9, reset). */
const CLOSE_GOING_AWAY = 1001
/** 1013 "try again later": reconexão recusada (`offline`, janela de MOCK-9). */
const CLOSE_TRY_AGAIN_LATER = 1013
/**
 * Atraso da recusa. O MSW registra o cliente (e o ouvinte de `close` que o remove do
 * `BroadcastChannel`) de forma assíncrona; fechar na mesma volta do laço deixaria um ouvinte órfão
 * por tentativa. Depende dos internos do MSW 2.15.0 / interceptors 0.41.9 (versões fixadas): o
 * `socket` da página é lido por `Reflect.get(client, 'socket')`. O teste "refused connection →
 * connect_error" (`control.test.ts`) quebra se uma atualização mudar isso.
 */
const REFUSE_DELAY_MS = 50
/** `WebSocket.CLOSING`: a partir daqui o socket da página não volta a abrir. */
const WEBSOCKET_CLOSING = 2

export interface SocketHost {
  db: MockDb
  scenarios: ScenarioRuntime
}

export interface SocketServer extends Pick<Emitter, 'emit' | 'duplicateLast' | 'stale'> {
  /** Vai junto dos handlers HTTP em `setupWorker`/`setupServer`. */
  handler: WebSocketHandler
  /** MOCK-9: fecha todos os sockets e recusa reconexões por `blockReconnectMs` (padrão 0). */
  disconnect: (blockReconnectMs?: number) => void
  /** MOCK-1: fecha os sockets, limpa o buffer de envelopes e a janela de bloqueio. */
  reset: () => void
  /** Chamar depois de ativar cenários: `offline` derruba os sockets abertos. */
  syncScenarios: () => void
  /** Sockets conectados agora. */
  size: () => number
  /**
   * Fecha os sockets e desassina o emissor (`app.dispose`). O `reset` seguinte reassina: os kits
   * de teste reaproveitam o mesmo app entre testes.
   */
  dispose: () => void
}

/**
 * Simula um upgrade recusado: o navegador dispara `error` e depois `close`. Só o `error` faz o
 * engine.io-client (ainda "abrindo") emitir `connect_error` e agendar a reconexão; um `close`
 * sozinho deixaria o cliente parado. Ver `REFUSE_DELAY_MS`.
 */
function refuse(client: Connection['client']): void {
  setTimeout(() => {
    // `socket` (o WebSocket da página) existe na classe, mas não no tipo do protocolo.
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

/** O `WebSocket` da página já está fechando ou fechado. */
function hasClosed(client: Connection['client']): boolean {
  const pageSocket: unknown = Reflect.get(client, 'socket')
  if (!(pageSocket instanceof EventTarget)) return false
  const state: unknown = Reflect.get(pageSocket, 'readyState')
  return typeof state === 'number' && state >= WEBSOCKET_CLOSING
}

/** Heartbeat, token do CONNECT e limpeza no fechamento de um socket já registrado nas salas. */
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
  // O cliente pode fechar antes de o MSW entregar a conexão (abre e fecha na mesma volta, como o
  // efeito duplo do StrictMode): o evento `close` já passou e nunca chegaria ao ouvinte acima.
  if (hasClosed(client)) cleanup()
}

/** Dono da sessão válida agora, ou `null` (visitante, token inválido ou expirado). */
function sessionResolver(db: MockDb): (token: string | null) => string | null {
  return (token) => {
    if (token === null) return null
    const session = validateToken(db.read(), token, Date.now())
    return session instanceof MockHttpError ? null : session.id
  }
}

/** Um `WebSocket` interceptado: repassa, recusa ou registra nas salas. */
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
  // Registrado desde a abertura: disconnect/reset também derrubam quem ainda não mandou o CONNECT
  // (o token chega nesse pacote, logo depois).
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
