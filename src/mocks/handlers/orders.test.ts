import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  CartSchema,
  OrderListSchema,
  OrderSchema,
  WalletConnectionSchema,
  type Order,
} from '@/contracts'
import { request } from '@/lib/http/client'
import type { DbChange } from '@/mocks/db/changes'
import { KEY, collector, prepare, orderBody, post, place } from '@/mocks/test/orders-kit'
import { setupMockServer } from '@/mocks/test/server'

const { app, identity } = setupMockServer()

afterEach(() => {
  vi.useRealTimers()
  app.options.latency = 'none'
})

describe('POST /orders: creation (step 12)', () => {
  it('creates a pending order from the quote snapshot', async () => {
    identity.loginAs('a')
    const setup = await prepare()

    const response = await post(orderBody(setup))
    const order = OrderSchema.parse(response.data)

    expect(response.status).toBe(201)
    expect(order).toMatchObject({
      id: 'ord_000001',
      userId: 'usr_a',
      status: 'pending',
      version: 1,
      quoteId: setup.quote.id,
      network: 'ethereum',
      subtotal: '1.25',
      discount: '0',
      networkFee: '0.0042',
      total: '1.2542',
      coupon: null,
      settledAt: null,
      declineReason: null,
      receipt: null,
      wallet: {
        id: 'wal_a_primary',
        role: 'primary',
        address: '0x088d0c15c2f328c1ca2d56569f04b18bc3856df3',
      },
    })
    expect(order.items).toEqual([
      expect.objectContaining({
        editionId: 'nft_001-1of10',
        quantity: 1,
        unitPrice: '1.25',
        lineTotal: '1.25',
      }),
    ])
    expect(order.collector).toEqual(collector)
  })

  it('reserves stock (O3), publishes nft changes and locks the cart lines', async () => {
    identity.loginAs('a')
    const setup = await prepare()
    const listener = vi.fn<(changes: readonly DbChange[]) => void>()
    app.db.subscribe(listener)

    const order = await place(orderBody(setup))

    const nft = app.db.read().nfts.nft_001
    expect(nft?.editions[1]?.available).toBe(9)
    expect(nft?.version).toBe(2)
    expect(listener.mock.calls[0]?.[0]).toEqual([
      expect.objectContaining({ kind: 'nft', id: 'nft_001', version: 2, reason: 'reserved' }),
    ])
    const cart = await request(CartSchema, { url: '/cart' })
    expect(cart.items[0]).toMatchObject({ lockedByOrderId: order.id, issues: [] })
    expect(cart.version).toBe(setup.quote.cartVersion + 1)
    expect(app.db.read().orders[order.id]?.settleAtMs).toBeGreaterThan(Date.now())
  })

  it('charges the coupon discount in the snapshot', async () => {
    identity.loginAs('a')
    await request(CartSchema, { method: 'PUT', url: '/cart/coupon', data: { code: 'KURIO10' } })
    const setup = await prepare()

    const order = await place(orderBody(setup))

    expect(order).toMatchObject({
      discount: '0.125',
      coupon: { code: 'KURIO10', discount: '0.125' },
      total: '1.1292',
    })
  })

  it('lists the new order in GET /orders and reads it back by id', async () => {
    identity.loginAs('a')
    const order = await place(orderBody(await prepare()))

    expect((await request(OrderSchema, { url: `/orders/${order.id}` })).id).toBe(order.id)
    const list = await request(OrderListSchema, { url: '/orders' })
    expect(list.items.map((o) => o.id)).toEqual([order.id, 'ord_a_0001'])
  })
})

describe('POST /orders: steps 1 to 3', () => {
  it('answers 401 without a session (step 1)', async () => {
    await expect(post({}, KEY)).rejects.toMatchObject({ status: 401, code: 'UNAUTHENTICATED' })
    identity.loginAs('a')
    app.control.expireSessions()
    await expect(post({}, KEY)).rejects.toMatchObject({ status: 401, code: 'SESSION_EXPIRED' })
  })

  it('requires a uuid v4 Idempotency-Key (step 2)', async () => {
    identity.loginAs('a')

    await expect(post({}, null)).rejects.toMatchObject({
      status: 400,
      code: 'IDEMPOTENCY_KEY_MISSING',
    })
    await expect(post({}, 'nao-e-uuid')).rejects.toMatchObject({
      status: 400,
      code: 'IDEMPOTENCY_KEY_INVALID',
    })
  })

  it('replays the same key and body with 200 and Idempotent-Replayed, creating one order', async () => {
    identity.loginAs('a')
    const setup = await prepare()
    const first = await post(orderBody(setup))

    const second = await post(orderBody(setup))

    expect([first.status, second.status]).toEqual([201, 200])
    expect(second.headers['idempotent-replayed']).toBe('true')
    expect(first.headers['idempotent-replayed']).toBeUndefined()
    expect((second.data as Order).id).toBe((first.data as Order).id)
    expect(Object.keys(app.db.read().orders)).toHaveLength(2)
  })

  it('replays after reconnecting (connectionId is not part of the body hash) and with equivalent spellings', async () => {
    identity.loginAs('a')
    const setup = await prepare()
    await post(orderBody(setup))
    const reconnect = await request(WalletConnectionSchema, {
      method: 'POST',
      url: '/wallet-connections',
      data: { wallet: setup.wallet },
    })

    const replay = await post(
      orderBody(setup, {
        connectionId: reconnect.id,
        collector: { ...collector, email: ' ANA@kurio.test ', note: '  ' },
      }),
    )

    expect(replay.status).toBe(200)
  })

  it('answers 409 IDEMPOTENCY_KEY_REUSED when the same key comes with a different body', async () => {
    identity.loginAs('a')
    const setup = await prepare()
    await post(orderBody(setup))

    await expect(
      post(orderBody(setup, { collector: { ...collector, note: 'outra observação' } })),
    ).rejects.toMatchObject({ status: 409, code: 'IDEMPOTENCY_KEY_REUSED' })
  })

  it('isolates keys per user', async () => {
    identity.loginAs('a')
    await post(orderBody(await prepare()))
    identity.loginAs('b')
    await expect(post({ quoteId: 'qt_x' })).rejects.toMatchObject({
      status: 400,
      code: 'VALIDATION_ERROR',
    })
  })

  it('creates one order and one replay for two concurrent requests with the same key', async () => {
    identity.loginAs('a')
    const setup = await prepare()

    const results = await Promise.all([post(orderBody(setup)), post(orderBody(setup))])

    expect(results.map((r) => r.status).sort()).toEqual([200, 201])
    expect(Object.keys(app.db.read().orders)).toHaveLength(2)
    expect(app.db.read().nfts.nft_001?.editions[1]?.available).toBe(9)
  })

  it('does not record failures against the key', async () => {
    identity.loginAs('a')
    const setup = await prepare()
    await expect(post({ ...orderBody(setup), quoteId: 'qt_nope' })).rejects.toMatchObject({
      code: 'QUOTE_NOT_FOUND',
    })

    expect((await post(orderBody(setup))).status).toBe(201)
  })
})
