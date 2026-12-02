import {
  EventSchema,
  NftUpdatedEventSchema,
  OrderUpdatedEventSchema,
  WalletDisconnectedEventSchema,
  type NftDetail,
  type NftUpdatedEvent,
  type OrderUpdatedEvent,
  type WalletDisconnectedEvent,
} from '@/contracts'

/**
 * Envelopes de evento para os testes da camada de tempo real. Cada um passa pelo schema do contrato
 * (um helper nunca produz um evento que o cliente descartaria por forma). Só testes importam.
 */

const OCCURRED_AT = '2026-06-01T12:00:00.000Z'
let counter = 0

/** uuid v4 determinístico por chamada (o schema exige o formato, não a aleatoriedade). */
export function nextEventId(): string {
  counter += 1
  const tail = counter.toString(16).padStart(12, '0')
  return `3f1c2b6e-4b1a-4c52-9f0e-${tail}`
}

export interface NftEventOptions {
  version: number
  eventId?: string
  /** Preço de listagem do NFT (menor entre as edições). */
  price?: string
  /** Preço da primeira edição; padrão = o do snapshot atual. */
  firstEditionPrice?: string | null
  firstEditionAvailable?: number
  changed?: NftUpdatedEvent['payload']['changed']
  reason?: NftUpdatedEvent['payload']['reason']
  userId?: string | null
}

/** `nft.updated` a partir do detalhe REST atual (snapshot completo das edições). */
export function nftUpdatedEvent(detail: NftDetail, options: NftEventOptions): NftUpdatedEvent {
  const price = options.price ?? detail.price
  const editions = detail.editions.map((edition, index) => ({
    id: edition.id,
    price: index === 0 ? (options.firstEditionPrice ?? edition.price) : edition.price,
    available:
      index === 0 ? (options.firstEditionAvailable ?? edition.available) : edition.available,
    status: edition.status,
    unavailableReason: edition.unavailableReason,
  }))
  return NftUpdatedEventSchema.parse({
    eventId: options.eventId ?? nextEventId(),
    type: 'nft.updated',
    resource: { kind: 'nft', id: detail.id },
    version: options.version,
    occurredAt: OCCURRED_AT,
    userId: options.userId ?? null,
    payload: {
      price,
      status: detail.status,
      totalAvailable: editions.reduce((sum, edition) => sum + edition.available, 0),
      editions,
      changed: options.changed ?? ['price'],
      reason: options.reason ?? 'price_changed',
    },
  })
}

export interface OrderEventOptions {
  orderId?: string
  userId: string
  version?: number
  eventId?: string
  status?: 'confirmed' | 'declined'
}

export function orderUpdatedEvent(options: OrderEventOptions): OrderUpdatedEvent {
  const { status = 'declined' } = options
  return OrderUpdatedEventSchema.parse({
    eventId: options.eventId ?? nextEventId(),
    type: 'order.updated',
    resource: { kind: 'order', id: options.orderId ?? 'ord_rt_1' },
    version: options.version ?? 2,
    occurredAt: OCCURRED_AT,
    userId: options.userId,
    payload:
      status === 'confirmed'
        ? {
            status,
            updatedAt: OCCURRED_AT,
            declineReason: null,
            receipt: {
              txHash: `0x${'ab'.repeat(32)}`,
              explorerPath: `/explorer/tx/0x${'ab'.repeat(32)}`,
              blockNumber: 19_000_000,
              confirmedAt: OCCURRED_AT,
            },
          }
        : { status, updatedAt: OCCURRED_AT, declineReason: 'insufficient_funds', receipt: null },
  })
}

export function walletDisconnectedEvent(options: {
  connectionId: string
  userId: string
  version?: number
  eventId?: string
}): WalletDisconnectedEvent {
  return WalletDisconnectedEventSchema.parse({
    eventId: options.eventId ?? nextEventId(),
    type: 'wallet.disconnected',
    resource: { kind: 'wallet-connection', id: options.connectionId },
    version: options.version ?? 2,
    occurredAt: OCCURRED_AT,
    userId: options.userId,
    payload: {
      walletId: 'wal_a_primary',
      walletKey: 'wal_a_primary',
      network: 'ethereum',
      reason: 'provider',
      disconnectedAt: OCCURRED_AT,
    },
  })
}

/** Valida um objeto qualquer como evento (para montar entradas inválidas por mutação). */
export const parseEvent = (value: unknown) => EventSchema.parse(value)
