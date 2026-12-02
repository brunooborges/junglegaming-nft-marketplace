import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMockApp, type MockApp } from '@/mocks/app'
import type { DbChange } from '@/mocks/db/changes'
import { must } from '@/mocks/util/must'

let app: MockApp
const NOW = Date.parse('2026-06-02T10:00:00.000Z')

function seedPendingOrder(settleAtMs: number | null): void {
  app.db.transaction((draft) => {
    const base = structuredClone(must(draft.orders.ord_a_0001, 'pedido semeado'))
    base.order = {
      ...base.order,
      id: 'ord_000001',
      status: 'pending',
      version: 1,
      settledAt: null,
      receipt: null,
      items: base.order.items.map((item) => ({ ...item, cartItemId: 'ci_000001' })),
    }
    base.settleAtMs = settleAtMs
    base.txHash = `0x${'a'.repeat(64)}`
    draft.orders.ord_000001 = base
    draft.carts['user:usr_a'] = {
      id: 'cart_000001',
      ownerKey: 'user:usr_a',
      items: [
        {
          id: 'ci_000001',
          nftId: 'nft_001',
          editionId: 'nft_001-1of50',
          quantity: 3,
          priceAtAdd: '0.45',
          lockedByOrderId: 'ord_000001',
          addedAt: '2026-06-02T09:00:00.000Z',
        },
      ],
      couponCode: null,
      version: 2,
      updatedAt: '2026-06-02T09:00:00.000Z',
    }
  })
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
  vi.setSystemTime(NOW)
  app = createMockApp({ latency: 'none' })
})

afterEach(() => {
  app.dispose()
  vi.useRealTimers()
})

describe('settlement timers', () => {
  it('settles a pending order at its settleAt, keeping unpurchased quantity in the cart', async () => {
    seedPendingOrder(NOW + 3000)
    const listener = vi.fn<(changes: readonly DbChange[]) => void>()
    app.db.subscribe(listener)
    app.schedule(NOW + 3000)

    await vi.advanceTimersByTimeAsync(2999)
    expect(app.db.read().orders.ord_000001?.order.status).toBe('pending')
    await vi.advanceTimersByTimeAsync(1)

    const order = app.db.read().orders.ord_000001?.order
    expect(order).toMatchObject({
      status: 'confirmed',
      version: 2,
      settledAt: new Date(NOW + 3000).toISOString(),
    })
    const line = app.db.read().carts['user:usr_a']?.items[0]
    expect(line).toMatchObject({ quantity: 1, lockedByOrderId: null })
    expect(listener).toHaveBeenCalledTimes(1)
  })

  it('scheduleAll re-arms pending orders and connections at boot', async () => {
    seedPendingOrder(NOW + 1000)
    app.db.transaction((draft) => {
      draft.connections.wc_000001 = {
        id: 'wc_000001',
        userId: 'usr_a',
        walletId: 'wal_a_primary',
        walletKey: 'wal_a_primary',
        address: '0x088d0c15c2f328c1ca2d56569f04b18bc3856df3',
        network: 'ethereum',
        status: 'connected',
        disconnectReason: null,
        connectedAt: new Date(NOW).toISOString(),
        disconnectedAt: null,
        version: 1,
        dropAtMs: NOW + 2000,
      }
    })

    app.scheduleAll()
    await vi.advanceTimersByTimeAsync(2000)

    expect(app.db.read().orders.ord_000001?.order.status).toBe('confirmed')
    expect(app.db.read().connections.wc_000001).toMatchObject({
      status: 'disconnected',
      disconnectReason: 'provider',
      version: 2,
    })
  })

  it('never settles an order without settleAt (payment-pending-long)', async () => {
    seedPendingOrder(null)
    app.scheduleAll()

    await vi.advanceTimersByTimeAsync(60_000)

    expect(app.db.read().orders.ord_000001?.order.status).toBe('pending')
  })

  it('stale timers become no-ops after a reset', async () => {
    seedPendingOrder(NOW + 3000)
    app.schedule(NOW + 3000)
    app.control.reset()
    seedPendingOrder(NOW + 3000)

    await vi.advanceTimersByTimeAsync(3000)

    expect(app.db.read().orders.ord_000001?.order.status).toBe('pending')
  })

  it('dispose cancels pending timers', async () => {
    seedPendingOrder(NOW + 3000)
    app.schedule(NOW + 3000)
    app.dispose()

    await vi.advanceTimersByTimeAsync(3000)

    expect(app.db.read().orders.ord_000001?.order.status).toBe('pending')
  })

  it('settles lazily when the clock jumped past settleAt without any timer', () => {
    seedPendingOrder(NOW + 3000)
    vi.setSystemTime(NOW + 60_000)

    app.upkeep()

    expect(app.db.read().orders.ord_000001?.order).toMatchObject({
      status: 'confirmed',
      settledAt: new Date(NOW + 3000).toISOString(),
    })
  })
})
