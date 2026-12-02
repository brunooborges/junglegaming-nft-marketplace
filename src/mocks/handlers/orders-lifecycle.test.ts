import { afterEach, describe, expect, it, vi } from 'vitest'
import { CartSchema, OrderListSchema, OrderSchema } from '@/contracts'
import { sha256Hex } from '@/lib/hash'
import { request } from '@/lib/http/client'
import type { DbChange } from '@/mocks/db/changes'
import { OTHER_KEY, prepare, orderBody, post, place, atTime } from '@/mocks/test/orders-kit'
import { setupMockServer } from '@/mocks/test/server'

const { app, identity } = setupMockServer()

afterEach(() => {
  vi.useRealTimers()
  app.options.latency = 'none'
})

describe('order scenarios', () => {
  it('price-changed: the first POST raises the first line price 10% and answers QUOTE_STALE once', async () => {
    identity.loginAs('a')
    const setup = await prepare()
    app.control.setScenarios(['price-changed'])
    const listener = vi.fn<(changes: readonly DbChange[]) => void>()
    app.db.subscribe(listener)

    await expect(post(orderBody(setup))).rejects.toMatchObject({
      status: 409,
      code: 'QUOTE_STALE',
      details: { quote: { lines: [expect.objectContaining({ unitPrice: '1.375' })] } },
    })
    expect(listener.mock.calls[0]?.[0][0]).toMatchObject({ kind: 'nft', reason: 'price_changed' })
    expect(app.db.read().nfts.nft_001?.editions[1]?.price).toBe('1.375')
    const fresh = [...Object.values(app.db.read().quotes)].at(-1)?.quote.id ?? ''
    expect((await post({ ...orderBody(setup), quoteId: fresh })).status).toBe(201)
  })

  it('edition-sold-out: sets available to 0 and answers QUOTE_STALE with an OUT_OF_STOCK quote', async () => {
    identity.loginAs('a')
    const setup = await prepare()
    app.control.setScenarios(['edition-sold-out'])

    await expect(post(orderBody(setup))).rejects.toMatchObject({
      status: 409,
      code: 'QUOTE_STALE',
      details: {
        quote: {
          isPurchasable: false,
          lines: [{ issues: [expect.objectContaining({ code: 'OUT_OF_STOCK' })] }],
        },
      },
    })
    expect(app.db.read().nfts.nft_001?.editions[1]?.available).toBe(0)
  })

  it('session-expire-on-checkout: the first POST expires the session with 401 and creates nothing', async () => {
    identity.loginAs('a')
    const setup = await prepare()
    app.control.setScenarios(['session-expire-on-checkout'])

    await expect(post(orderBody(setup))).rejects.toMatchObject({
      status: 401,
      code: 'SESSION_EXPIRED',
    })
    expect(Object.keys(app.db.read().orders)).toEqual(['ord_a_0001'])
    await expect(request(CartSchema, { url: '/cart' })).rejects.toMatchObject({
      code: 'SESSION_EXPIRED',
    })
  })

  it('payment-pending-long: the order stays pending until MOCK-5 settles it', async () => {
    identity.loginAs('a')
    const order = await place(orderBody(await prepare()))
    app.control.setScenarios(['payment-pending-long'])
    const second = await prepare('wal_a_primary', 'nft_001-1of50')
    const pending = await place(orderBody(second, { quoteId: second.quote.id }), OTHER_KEY)

    atTime(60_000)
    expect((await request(OrderSchema, { url: `/orders/${pending.id}` })).status).toBe('pending')
    const settled = await request(OrderSchema, {
      method: 'POST',
      url: `/__mock/orders/${pending.id}/settle`,
      data: { status: 'confirmed' },
    })
    expect(settled).toMatchObject({ status: 'confirmed', version: 2 })
    expect(order.id).not.toBe(pending.id)
  })
})

describe('settlement', () => {
  it('confirms after 3000 ms: receipt, purchased quantity removed, lines unlocked', async () => {
    identity.loginAs('a')
    const order = await place(orderBody(await prepare('wal_a_primary', 'nft_001-1of10', 2)))
    expect((await request(OrderSchema, { url: `/orders/${order.id}` })).status).toBe('pending')
    const cartVersion = (await request(CartSchema, { url: '/cart' })).version
    const listener = vi.fn<(changes: readonly DbChange[]) => void>()
    app.db.subscribe(listener)

    atTime(3001)
    const settled = await request(OrderSchema, { url: `/orders/${order.id}` })

    const hash = `0x${await sha256Hex(order.id)}`
    expect(settled).toMatchObject({
      status: 'confirmed',
      version: 2,
      declineReason: null,
      receipt: { txHash: hash, explorerPath: `/explorer/tx/${hash}` },
    })
    expect(settled.receipt?.blockNumber).toBeGreaterThanOrEqual(19_000_000)
    expect(settled.settledAt).toBe(settled.receipt?.confirmedAt)
    const cart = await request(CartSchema, { url: '/cart' })
    expect(cart.items).toEqual([])
    expect(cart.version).toBe(cartVersion + 1)
    expect(app.db.read().nfts.nft_001?.editions[1]?.available).toBe(8)
    expect(listener.mock.calls[0]?.[0]).toEqual([
      expect.objectContaining({
        kind: 'order',
        id: order.id,
        status: 'confirmed',
        version: 2,
        userId: 'usr_a',
      }),
    ])
  })

  it('declines under payment-declined: releases stock, unlocks the cart untouched, no receipt', async () => {
    identity.loginAs('a')
    app.control.setScenarios(['payment-declined'])
    const order = await place(orderBody(await prepare()))
    const listener = vi.fn<(changes: readonly DbChange[]) => void>()
    app.db.subscribe(listener)

    atTime(3001)
    const settled = await request(OrderSchema, { url: `/orders/${order.id}` })

    expect(settled).toMatchObject({
      status: 'declined',
      version: 2,
      declineReason: 'insufficient_funds',
      receipt: null,
    })
    expect(app.db.read().nfts.nft_001?.editions[1]?.available).toBe(10)
    expect(app.db.read().nfts.nft_001?.version).toBe(3)
    const cart = await request(CartSchema, { url: '/cart' })
    expect(cart.items[0]).toMatchObject({ quantity: 1, lockedByOrderId: null })
    const kinds = (listener.mock.calls[0]?.[0] ?? []).map((c) =>
      c.kind === 'nft' ? `nft:${c.reason}` : c.kind,
    )
    expect(kinds).toEqual(['nft:released', 'order'])
  })

  it('settles with MOCK-5 and keeps terminal orders unchanged', async () => {
    identity.loginAs('a')
    const order = await place(orderBody(await prepare()))

    const declined = await request(OrderSchema, {
      method: 'POST',
      url: `/__mock/orders/${order.id}/settle`,
      data: { status: 'declined', declineReason: 'risk_declined' },
    })

    expect(declined).toMatchObject({ status: 'declined', declineReason: 'risk_declined' })
    await expect(
      request(OrderSchema, {
        method: 'POST',
        url: `/__mock/orders/${order.id}/settle`,
        data: { status: 'confirmed' },
      }),
    ).rejects.toMatchObject({ status: 409, code: 'ORDER_NOT_PENDING' })
    atTime(10_000)
    expect((await request(OrderSchema, { url: `/orders/${order.id}` })).status).toBe('declined')
  })
})

describe('GET /orders/:orderId and GET /orders (ORD-2, ORD-3)', () => {
  it('reads the seeded confirmed order with its receipt, only for its owner', async () => {
    identity.loginAs('a')
    const order = await request(OrderSchema, { url: '/orders/ord_a_0001' })
    expect(order.status).toBe('confirmed')
    expect(order.receipt?.txHash).toBe(`0x${await sha256Hex('ord_a_0001')}`)

    identity.loginAs('b')
    await expect(request(OrderSchema, { url: '/orders/ord_a_0001' })).rejects.toMatchObject({
      status: 403,
      code: 'ORDER_FORBIDDEN',
    })
    await expect(request(OrderSchema, { url: '/orders/ord_zzz' })).rejects.toMatchObject({
      status: 404,
      code: 'ORDER_NOT_FOUND',
    })
    identity.anonymous()
    await expect(request(OrderSchema, { url: '/orders/ord_a_0001' })).rejects.toMatchObject({
      status: 401,
    })
  })

  it('lists own orders newest first with status, txHash and limit filters', async () => {
    identity.loginAs('a')
    const created = await place(orderBody(await prepare()))
    const hash = `0x${await sha256Hex('ord_a_0001')}`

    expect(
      (await request(OrderListSchema, { url: '/orders?status=pending' })).items.map((o) => o.id),
    ).toEqual([created.id])
    expect(
      (await request(OrderListSchema, { url: '/orders?status=confirmed' })).items.map((o) => o.id),
    ).toEqual(['ord_a_0001'])
    expect((await request(OrderListSchema, { url: `/orders?txHash=${hash}` })).items).toHaveLength(
      1,
    )
    expect((await request(OrderListSchema, { url: '/orders?limit=1' })).items).toHaveLength(1)
    identity.loginAs('b')
    expect((await request(OrderListSchema, { url: '/orders' })).items).toEqual([])
  })

  it('rejects invalid filters with 400', async () => {
    identity.loginAs('a')

    await expect(
      request(OrderListSchema, { url: '/orders?status=done&limit=99' }),
    ).rejects.toMatchObject({
      status: 400,
      fieldErrors: { status: [{ code: 'INVALID_FORMAT' }], limit: [{ code: 'OUT_OF_RANGE' }] },
    })
    await expect(request(OrderListSchema, { url: '/orders?txHash=0x12' })).rejects.toMatchObject({
      status: 400,
    })
  })
})
