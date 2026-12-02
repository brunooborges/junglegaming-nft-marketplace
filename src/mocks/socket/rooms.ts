import type { AppEvent } from '@/contracts'

/**
 * Salas emuladas (ARCHITECTURE §13): não há adapter do Socket.IO, só o conjunto de sockets
 * conectados. Evento público (`userId: null`) vai a todos, visitantes incluídos; evento privado só
 * aos sockets cuja sessão AINDA pertence ao dono. A sessão é reavaliada a cada entrega
 * (`userOf`), então uma sessão expirada (MOCK-10, `session-expired`, TTL) rebaixa o socket a
 * visitante sem derrubá-lo e eventos privados nunca atravessam usuários.
 */

export interface SocketPeer {
  readonly id: string
  /** Token enviado em `auth` no handshake (chega no pacote CONNECT); `null` = visitante. */
  token: string | null
  /** Nome do evento Socket.IO = `type` do envelope; argumento único = o envelope. */
  send: (type: string, event: AppEvent) => void
  close: (code: number, reason: string) => void
}

export interface Rooms {
  join: (peer: SocketPeer) => void
  leave: (peer: SocketPeer) => void
  size: () => number
  /** Entrega o envelope à sua audiência; devolve quantos sockets o receberam. */
  deliver: (event: AppEvent) => number
  closeAll: (code: number, reason: string) => void
}

/** `userOf(token)`: dono da sessão válida agora, ou `null` (visitante, token inválido/expirado). */
export function createRooms(userOf: (token: string | null) => string | null): Rooms {
  const peers = new Set<SocketPeer>()

  const isAudience = (peer: SocketPeer, event: AppEvent): boolean =>
    event.userId === null || userOf(peer.token) === event.userId

  return {
    join: (peer) => {
      peers.add(peer)
    },
    leave: (peer) => {
      peers.delete(peer)
    },
    size: () => peers.size,
    deliver(event) {
      let delivered = 0
      for (const peer of [...peers]) {
        if (!isAudience(peer, event)) continue
        try {
          peer.send(event.type, event)
          delivered += 1
        } catch (error: unknown) {
          console.error(`[mock] falha ao enviar ${event.type} ao socket ${peer.id}`, error)
        }
      }
      return delivered
    },
    closeAll(code, reason) {
      const closing = [...peers]
      peers.clear()
      for (const peer of closing) {
        try {
          peer.close(code, reason)
        } catch (error: unknown) {
          console.error(`[mock] falha ao fechar o socket ${peer.id}`, error)
        }
      }
    },
  }
}
