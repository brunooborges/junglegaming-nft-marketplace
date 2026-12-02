import { describe, expect, it } from 'vitest'
import { EventSchema, type Order } from '@/contracts'
import type { NftChange, OrderChange, WalletConnectionChange } from '@/mocks/db/changes'
import type { NftRecord } from '@/mocks/db/types'
import { buildSeed } from '@/mocks/seed'
import { envelopeFor, staleNftEnvelope } from './envelopes'

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

function seedNft(id = 'nft_001'): NftRecord {
  const nft = buildSeed().nfts[id]
  if (!nft) throw new Error(`seed sem ${id}`)
  return structuredClone(nft)
}

function nftChange(mutate: (draft: NftRecord) => void, reason: NftChange['reason']): NftChange {
  const before = seedNft()
  const after = structuredClone(before)
  mutate(after)
  after.version += 1
  return { kind: 'nft', id: after.id, version: after.version, reason, before, after }
}

function seedOrder(status: Order['status'] = 'confirmed'): Order {
  const order = Object.values(buildSeed().orders)[0]?.order
  if (!order) throw new Error('seed sem pedido')
  return { ...structuredClone(order), status }
}

describe('nft.updated envelope', () => {
  it('carries the incremented version, a public audience and a full snapshot', () => {
    const change = nftChange((nft) => {
      const edition = nft.editions[0]
      if (edition) edition.price = '9.99'
    }, 'price_changed')

    const event = envelopeFor(change)

    expect(EventSchema.safeParse(event).success).toBe(true)
    expect(event).toMatchObject({
      type: 'nft.updated',
      resource: { kind: 'nft', id: 'nft_001' },
      version: change.after.version,
      userId: null,
    })
    expect(event.eventId).toMatch(UUID_V4)
    expect(Date.parse(event.occurredAt)).not.toBeNaN()
    if (event.type !== 'nft.updated') throw new Error('tipo inesperado')
    expect(event.payload.reason).toBe('price_changed')
    expect(event.payload.editions).toHaveLength(4)
    expect(event.payload.editions[0]).toMatchObject({ price: '9.99', status: 'available' })
  })

  it('flags only "price" when a price changes and stock does not', () => {
    const event = envelopeFor(
      nftChange((nft) => {
        const edition = nft.editions[1]
        if (edition) edition.price = '2.00'
      }, 'price_changed'),
    )

    expect(event.type === 'nft.updated' && event.payload.changed).toEqual(['price'])
  })

  it('flags only "availability" when stock changes', () => {
    const event = envelopeFor(
      nftChange((nft) => {
        const edition = nft.editions[1]
        if (edition) edition.available -= 1
      }, 'reserved'),
    )

    expect(event.type === 'nft.updated' && event.payload.changed).toEqual(['availability'])
    expect(event.type === 'nft.updated' && event.payload.reason).toBe('reserved')
  })

  it('flags both when price and availability change, and reports an unavailable edition', () => {
    const event = envelopeFor(
      nftChange((nft) => {
        const edition = nft.editions[0]
        if (edition) {
          edition.price = null
          edition.unavailableReason = 'PAUSED'
        }
      }, 'availability_changed'),
    )

    expect(EventSchema.safeParse(event).success).toBe(true)
    if (event.type !== 'nft.updated') throw new Error('tipo inesperado')
    expect(event.payload.changed).toEqual(['price', 'availability'])
    expect(event.payload.editions[0]).toMatchObject({
      price: null,
      status: 'unavailable',
      unavailableReason: 'PAUSED',
    })
  })

  it('gives every envelope a distinct eventId', () => {
    const change = nftChange(() => undefined, 'released')

    expect(envelopeFor(change).eventId).not.toBe(envelopeFor(change).eventId)
  })
})

describe('order.updated envelope', () => {
  const change = (after: Order): OrderChange => ({
    kind: 'order',
    id: after.id,
    userId: after.userId,
    version: 2,
    status: after.status,
    before: null,
    after,
  })

  it('goes to the owner only, with the terminal state and the receipt', () => {
    const order = seedOrder('confirmed')
    const event = envelopeFor(change(order))

    expect(EventSchema.safeParse(event).success).toBe(true)
    expect(event).toMatchObject({
      type: 'order.updated',
      resource: { kind: 'order', id: order.id },
      version: 2,
      userId: order.userId,
    })
    expect(event.type === 'order.updated' && event.payload).toEqual({
      status: 'confirmed',
      updatedAt: order.updatedAt,
      declineReason: null,
      receipt: order.receipt,
    })
  })

  it('reports the decline reason and no receipt for a declined order', () => {
    const order: Order = {
      ...seedOrder('declined'),
      declineReason: 'insufficient_funds',
      receipt: null,
    }
    const event = envelopeFor(change(order))

    expect(EventSchema.safeParse(event).success).toBe(true)
    expect(event.type === 'order.updated' && event.payload).toMatchObject({
      status: 'declined',
      declineReason: 'insufficient_funds',
      receipt: null,
    })
  })
})

describe('wallet.disconnected envelope', () => {
  it('goes to the owner with the connection identity and reason', () => {
    const change: WalletConnectionChange = {
      kind: 'wallet-connection',
      id: 'wc_0001',
      userId: 'usr_a',
      version: 2,
      reason: 'timeout',
      disconnectedAt: '2026-06-01T12:00:02.000Z',
      connection: {
        id: 'wc_0001',
        walletId: 'wal_a_primary',
        walletKey: 'wal_a_primary',
        address: '0xabc',
        network: 'ethereum',
        status: 'disconnected',
        disconnectReason: 'timeout',
        connectedAt: '2026-06-01T12:00:00.000Z',
        disconnectedAt: '2026-06-01T12:00:02.000Z',
        version: 2,
      },
    }

    const event = envelopeFor(change)

    expect(EventSchema.safeParse(event).success).toBe(true)
    expect(event).toMatchObject({
      type: 'wallet.disconnected',
      resource: { kind: 'wallet-connection', id: 'wc_0001' },
      version: 2,
      userId: 'usr_a',
      payload: {
        walletId: 'wal_a_primary',
        walletKey: 'wal_a_primary',
        network: 'ethereum',
        reason: 'timeout',
        disconnectedAt: '2026-06-01T12:00:02.000Z',
      },
    })
  })
})

describe('staleNftEnvelope', () => {
  it('uses version - 1, the previous snapshot and a new eventId', () => {
    const change = nftChange((nft) => {
      const edition = nft.editions[0]
      if (edition) edition.price = '9.99'
    }, 'price_changed')
    const fresh = envelopeFor(change)

    const stale = staleNftEnvelope(change.before, change.after.version, 'price_changed')

    expect(EventSchema.safeParse(stale).success).toBe(true)
    expect(stale.version).toBe(change.after.version - 1)
    expect(stale.eventId).not.toBe(fresh.eventId)
    expect(stale.userId).toBeNull()
    expect(stale.payload.editions[0]?.price).toBe(change.before.editions[0]?.price)
  })
})
