import type { AppEvent } from '@/contracts'

export interface SocketPeer {
  readonly id: string

  token: string | null

  send: (type: string, event: AppEvent) => void
  close: (code: number, reason: string) => void
}

export interface Rooms {
  join: (peer: SocketPeer) => void
  leave: (peer: SocketPeer) => void
  size: () => number

  deliver: (event: AppEvent) => number
  closeAll: (code: number, reason: string) => void
}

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
