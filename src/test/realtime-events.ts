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

const OCCURRED_AT = '2026-06-01T12:00:00.000Z'
let counter = 0

export function nextEventId(): string {
  counter += 1
  const tail = counter.toString(16).padStart(12, '0')
  return `3f1c2b6e-4b1a-4c52-9f0e-${tail}`
}

export interface NftEventOptions {
  version: number
  eventId?: string

  price?: string

  firstEditionPrice?: string | null
  firstEditionAvailable?: number
  changed?: NftUpdatedEvent['payload']['changed']
  reason?: NftUpdatedEvent['payload']['reason']
  userId?: string | null
}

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

export const parseEvent = (value: unknown) => EventSchema.parse(value)
