import type { Order, OrderStatus, WalletConnection } from '@/contracts'
import type { NftRecord } from './types'

/**
 * Mudanças confirmadas pelo DB (ponto de extensão do Passo 6). A transação coleta e só publica
 * depois do commit; o Passo 6 assina o barramento e emite os eventos Socket.IO. Sem código de
 * socket no Passo 5. Nota: a confirmação de pedido emite só `order` (a razão `sold` de
 * `nft.updated` nunca é produzida porque o estoque já saiu na reserva, O3).
 */

export type NftChangeReason =
  'price_changed' | 'availability_changed' | 'reserved' | 'released' | 'sold'

export interface NftChange {
  kind: 'nft'
  id: string
  /** `version` do NFT após a mudança. */
  version: number
  reason: NftChangeReason
  before: NftRecord
  after: NftRecord
}

export interface OrderChange {
  kind: 'order'
  id: string
  userId: string
  version: number
  status: OrderStatus
  before: Order | null
  after: Order
}

export interface WalletConnectionChange {
  kind: 'wallet-connection'
  id: string
  userId: string
  version: number
  reason: 'provider' | 'timeout'
  disconnectedAt: string
  connection: WalletConnection
}

export type DbChange = NftChange | OrderChange | WalletConnectionChange
export type DbListener = (changes: readonly DbChange[]) => void

export interface ChangeBus {
  subscribe: (listener: DbListener) => () => void
  publish: (changes: readonly DbChange[]) => void
}

export function createChangeBus(): ChangeBus {
  const listeners = new Set<DbListener>()
  return {
    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    publish(changes) {
      if (changes.length === 0) return
      for (const listener of [...listeners]) {
        try {
          listener(changes)
        } catch (error: unknown) {
          console.error('[mock] assinante de mudanças falhou', error)
        }
      }
    },
  }
}
