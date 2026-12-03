import { QueryClient, QueryObserver, type QueryKey } from '@tanstack/react-query'
import { io } from 'socket.io-client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  CartSchema,
  HighlightsSchema,
  NftDetailSchema,
  NftListPageSchema,
  OrderSchema,
  WalletConnectionSchema,
  type NftDetail,
  type Order,
} from '@/contracts'
import { request } from '@/lib/http/client'
import { format, parse } from '@/lib/money'
import { qk } from '@/lib/query-keys'
import { orderBody, place, prepare } from '@/mocks/test/orders-kit'
import { setupMockServer } from '@/mocks/test/server'
import { eventually, settle } from '@/mocks/test/socket-client'
import { nftUpdatedEvent, orderUpdatedEvent, walletDisconnectedEvent } from '@/test/realtime-events'
import type { Announcer } from './announce'
import {
  createRealtimeController,
  type RealtimeController,
  type RealtimeSession,
} from './controller'
import { createSocketManager, type SocketManager } from './socket'

const { app, identity } = setupMockServer()

const NFT = 'nft_001'
const FIRST_EDITION = 'nft_001-1of1'
const detailKey = qk.nft.detail(NFT)
const RECONNECT_TIMEOUT_MS = 5000

interface Harness {
  queryClient: QueryClient
  sockets: SocketManager
  controller: RealtimeController
  announce: ReturnType<typeof vi.fn<Announcer>>

  setUser: (userId: string | null) => void
  stop: () => void
}

const cleanups: (() => void)[] = []
afterEach(() => {
  for (const cleanup of cleanups.splice(0).reverse()) cleanup()
})

function harness(initialUser: string | null = null): Harness {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })

  const sockets = createSocketManager({
    url: window.location.origin,
    factory: (url, options) =>
      io(url, {
        ...options,
        reconnectionDelay: 25,
        reconnectionDelayMax: 25,
        randomizationFactor: 0,
      }),
  })
  let userId = initialUser
  const session: RealtimeSession = {
    getState: () => ({ identity: userId === null ? null : { userId } }),
  }
  const announce = vi.fn<Announcer>()
  const controller = createRealtimeController({ queryClient, sockets, session, announce })
  const stop = controller.start()
  cleanups.push(() => {
    stop()
    sockets.disconnect()
    queryClient.clear()
  })
  return {
    queryClient,
    sockets,
    controller,
    announce,
    setUser: (next) => {
      userId = next
    },
    stop,
  }
}

async function connect(h: Harness, token: string | null = null) {
  const socket = h.sockets.connect(token)
  await vi.waitFor(() => {
    expect(socket.connected).toBe(true)
  })
  return socket
}

async function observe<T>(h: Harness, queryKey: QueryKey, fetcher: () => Promise<T>) {
  let fetches = 0
  const observer = new QueryObserver<T>(h.queryClient, {
    queryKey,
    queryFn: () => {
      fetches += 1
      return fetcher()
    },
    staleTime: 60_000,
  })
  const unsubscribe = observer.subscribe(() => undefined)
  cleanups.push(unsubscribe)
  await vi.waitFor(() => {
    expect(observer.getCurrentResult().data).toBeDefined()
  })
  return { fetches: () => fetches }
}

const fetchDetail = (): Promise<NftDetail> => request(NftDetailSchema, { url: `/nfts/${NFT}` })
const fetchList = () => request(NftListPageSchema, { url: '/nfts' })
const fetchOrder = (id: string): Promise<Order> => request(OrderSchema, { url: `/orders/${id}` })
const cachedDetail = (h: Harness) => h.queryClient.getQueryData<NftDetail>(detailKey)
const invalidated = (h: Harness, key: QueryKey) => h.queryClient.getQueryState(key)?.isInvalidated
const patchFirstEditionPrice = (price: string) =>
  app.control.patchNft(NFT, { editions: [{ id: FIRST_EDITION, price }] })

describe('nft.updated', () => {
  it('patches detail, catalog list and highlights, and the cache then equals REST', async () => {
    const h = harness()
    const listKey = qk.catalog.list({})
    await observe(h, detailKey, fetchDetail)
    await observe(h, listKey, fetchList)
    await observe(h, qk.catalog.highlights(), () =>
      request(HighlightsSchema, { url: '/highlights' }),
    )
    await connect(h)

    patchFirstEditionPrice('0.55')
    await eventually(() => cachedDetail(h)?.editions[0]?.price === '0.55')

    const rest = await fetchDetail()
    expect(cachedDetail(h)).toEqual(rest)
    const listed = h.queryClient
      .getQueryData<Awaited<ReturnType<typeof fetchList>>>(listKey)
      ?.items.find((item) => item.id === NFT)
    expect(listed).toMatchObject({ price: rest.price, version: rest.version })
    expect(
      h.queryClient.getQueryData<{ featured: { price: string; version: number } }>(
        qk.catalog.highlights(),
      )?.featured,
    ).toMatchObject({ price: rest.price, version: rest.version })

    expect(invalidated(h, listKey)).toBe(true)
  })

  it('announces a price change of the NFT being viewed exactly once', async () => {
    const h = harness()
    await observe(h, detailKey, fetchDetail)
    await connect(h)

    patchFirstEditionPrice('0.55')
    await eventually(() => h.announce.mock.calls.length === 1)

    const rest = await fetchDetail()
    expect(h.announce).toHaveBeenCalledWith({
      id: `nft:${NFT}:${String(rest.version)}`,
      tone: 'info',
      message: `O preço de "${rest.name}" mudou, agora a partir de ${format(parse(rest.price))} ETH.`,
    })
  })

  it('does not announce when nobody is viewing the NFT, but still patches the cache', async () => {
    const h = harness()
    h.queryClient.setQueryData(detailKey, await fetchDetail())
    await connect(h)

    patchFirstEditionPrice('0.55')
    await eventually(() => cachedDetail(h)?.editions[0]?.price === '0.55')

    expect(h.announce).not.toHaveBeenCalled()
  })

  it('announces availability changes without mentioning the price', async () => {
    const h = harness()
    await observe(h, detailKey, fetchDetail)
    await connect(h)

    app.control.patchNft(NFT, { editions: [{ id: FIRST_EDITION, available: 0 }] })
    await eventually(() => h.announce.mock.calls.length === 1)

    const rest = await fetchDetail()
    expect(h.announce.mock.calls[0]?.[0].message).toBe(`A disponibilidade de "${rest.name}" mudou.`)
  })

  it('ignores a duplicated event: no state change and no second announcement', async () => {
    const h = harness()
    await observe(h, detailKey, fetchDetail)
    await connect(h)
    patchFirstEditionPrice('0.55')
    await eventually(() => h.announce.mock.calls.length === 1)
    const afterFirst = cachedDetail(h)

    app.socket.duplicateLast()
    await settle()

    expect(h.announce).toHaveBeenCalledTimes(1)
    expect(cachedDetail(h)).toBe(afterFirst)
  })

  it('ignores a stale event (older version, new eventId)', async () => {
    const h = harness()
    await observe(h, detailKey, fetchDetail)
    await connect(h)
    patchFirstEditionPrice('0.55')
    await eventually(() => h.announce.mock.calls.length === 1)
    const afterFirst = cachedDetail(h)

    app.socket.stale(NFT)
    await settle()

    expect(cachedDetail(h)).toBe(afterFirst)
    expect(cachedDetail(h)?.editions[0]?.price).toBe('0.55')
    expect(h.announce).toHaveBeenCalledTimes(1)
  })

  it('does not apply an event the cache is already ahead of (REST refetched first)', async () => {
    const h = harness()

    const ahead = patchFirstEditionPrice('0.55')
    await observe(h, detailKey, fetchDetail)
    await connect(h)
    const base = cachedDetail(h)

    app.socket.emit(nftUpdatedEvent(ahead, { version: ahead.version, price: '9.99' }))
    await settle()

    expect(cachedDetail(h)).toBe(base)
    expect(h.announce).not.toHaveBeenCalled()
  })

  it('drops an event delivered by a socket that is no longer current', async () => {
    const h = harness()
    await observe(h, detailKey, fetchDetail)
    const old = await connect(h)
    const listener = old.listeners('nft.updated')[0]
    expect(listener).toBeDefined()
    await connect(h)
    const detail = await fetchDetail()

    listener?.(nftUpdatedEvent(detail, { version: detail.version + 1, price: '9.99' }))

    expect(cachedDetail(h)).toEqual(detail)
    expect(h.announce).not.toHaveBeenCalled()
  })

  it('discards events that fail the contract schema', async () => {
    const h = harness()
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    await observe(h, detailKey, fetchDetail)
    const detail = cachedDetail(h)

    h.controller.ingest({ type: 'nft.updated', eventId: 'not-a-uuid' })
    h.controller.ingest(null)

    expect(cachedDetail(h)).toBe(detail)
    expect(warn).toHaveBeenCalledTimes(2)
    warn.mockRestore()
  })

  it('invalidates the cart and the quotes of the owner when the NFT is in the cart', async () => {
    const h = harness()
    identity.asGuest()
    const cart = await request(CartSchema, {
      method: 'POST',
      url: '/cart/items',
      data: { nftId: NFT, editionId: FIRST_EDITION, quantity: 1 },
    })
    const owner = qk.owner.guest('guest-1')
    const cartKey = qk.cart(owner)
    const quoteKey = qk.quote(owner, { cartVersion: cart.version, network: null, walletId: null })
    const otherCartKey = qk.cart(qk.owner.guest('guest-2'))
    h.queryClient.setQueryData(cartKey, cart)
    h.queryClient.setQueryData(quoteKey, { any: 'quote' })
    h.queryClient.setQueryData(otherCartKey, { ...cart, items: [] })
    await connect(h)

    patchFirstEditionPrice('0.55')
    await eventually(() => invalidated(h, cartKey) === true)

    expect(invalidated(h, quoteKey)).toBe(true)

    expect(invalidated(h, otherCartKey)).toBe(false)
  })

  it('leaves the cart alone when its item already reflects the event version', async () => {
    const h = harness()
    identity.asGuest()
    const cart = await request(CartSchema, {
      method: 'POST',
      url: '/cart/items',
      data: { nftId: NFT, editionId: FIRST_EDITION, quantity: 1 },
    })
    const cartKey = qk.cart(qk.owner.guest('guest-1'))
    h.queryClient.setQueryData(cartKey, cart)
    const detail = await fetchDetail()

    h.controller.ingest(nftUpdatedEvent(detail, { version: cart.items[0]?.nft.version ?? 1 }))

    expect(invalidated(h, cartKey)).toBe(false)
  })
})

describe('a GET in flight while an event arrives', () => {
  async function observeWithStaleSecondFetch<T>(
    h: Harness,
    queryKey: QueryKey,
    fetcher: () => Promise<T>,
  ) {
    let release: () => void = () => undefined
    const held = new Promise<void>((resolve) => {
      release = resolve
    })
    let calls = 0
    let snapshot: T | undefined
    const observer = new QueryObserver<T>(h.queryClient, {
      queryKey,
      queryFn: async () => {
        calls += 1
        const fresh = await fetcher()
        if (calls === 1) {
          snapshot = fresh
          return fresh
        }
        if (calls === 2 && snapshot !== undefined) {
          await held
          return snapshot
        }
        return fresh
      },
      staleTime: 60_000,
    })
    cleanups.push(observer.subscribe(() => undefined))
    await vi.waitFor(() => {
      expect(observer.getCurrentResult().data).toBeDefined()
    })
    return { release, calls: () => calls }
  }

  it('does not let the stale NFT response overwrite the patch of a newer event', async () => {
    const h = harness()
    const view = await observeWithStaleSecondFetch(h, detailKey, fetchDetail)
    await connect(h)
    const refetch = h.queryClient.refetchQueries({ queryKey: detailKey })
    await eventually(() => view.calls() === 2)

    patchFirstEditionPrice('0.55')
    await eventually(() => cachedDetail(h)?.editions[0]?.price === '0.55')
    view.release()
    await refetch
    await settle()

    expect(cachedDetail(h)).toEqual(await fetchDetail())
    expect(cachedDetail(h)?.editions[0]?.price).toBe('0.55')
  })

  it('does not let the stale order response overwrite the terminal state of order.updated', async () => {
    const h = harness('usr_a')
    const token = identity.loginAs('a')
    app.control.setScenarios(['payment-pending-long'])
    const order = await place(orderBody(await prepare()))
    const orderKey = qk.orders.detail('usr_a', order.id)
    const view = await observeWithStaleSecondFetch(h, orderKey, () => fetchOrder(order.id))

    await connect(h, token)
    await eventually(() => view.calls() === 2)

    app.control.settleOrder(order.id, { status: 'confirmed' })
    await eventually(() => h.queryClient.getQueryData<Order>(orderKey)?.status === 'confirmed')
    view.release()
    await settle()

    expect(h.queryClient.getQueryData<Order>(orderKey)?.status).toBe('confirmed')
    expect(h.queryClient.getQueryData(orderKey)).toEqual(await fetchOrder(order.id))
  })
})

describe('private events', () => {
  async function pendingOrderForAna(): Promise<{ order: Order; token: string }> {
    const token = identity.loginAs('a')
    app.control.setScenarios(['payment-pending-long'])
    const order = await place(orderBody(await prepare()))
    return { order, token }
  }

  it('patches the order and announces the terminal state exactly once', async () => {
    const h = harness('usr_a')
    const { order, token } = await pendingOrderForAna()
    const orderKey = qk.orders.detail('usr_a', order.id)
    await observe(h, orderKey, () => fetchOrder(order.id))
    const cartKey = qk.cart(qk.owner.user('usr_a'))
    h.queryClient.setQueryData(cartKey, await request(CartSchema, { url: '/cart' }))
    const listKey = qk.orders.list('usr_a', {})
    h.queryClient.setQueryData(listKey, { items: [order] })
    await connect(h, token)

    app.control.settleOrder(order.id, { status: 'confirmed' })
    await eventually(() => h.queryClient.getQueryData<Order>(orderKey)?.status === 'confirmed')

    expect(h.queryClient.getQueryData(orderKey)).toEqual(await fetchOrder(order.id))
    expect(invalidated(h, cartKey)).toBe(true)
    expect(invalidated(h, listKey)).toBe(true)
    expect(h.announce).toHaveBeenCalledTimes(1)
    expect(h.announce).toHaveBeenCalledWith(
      expect.objectContaining({ id: `order:${order.id}:confirmed`, tone: 'success' }),
    )

    app.socket.duplicateLast()
    await settle()
    expect(h.announce).toHaveBeenCalledTimes(1)
  })

  it('announces a declined order as an error with the reason', () => {
    const h = harness('usr_a')

    h.controller.ingest(orderUpdatedEvent({ userId: 'usr_a', status: 'declined' }))

    expect(h.announce).toHaveBeenCalledWith(
      expect.objectContaining({
        tone: 'error',
        message: 'Seu pedido foi recusado: saldo insuficiente.',
      }),
    )
  })

  it('drops a private event of another user and of a guest', () => {
    const asGuest = harness(null)
    asGuest.controller.ingest(orderUpdatedEvent({ userId: 'usr_a' }))
    const asB = harness('usr_b')
    const orderKey = qk.orders.detail('usr_a', 'ord_rt_1')
    asB.queryClient.setQueryData(orderKey, { status: 'pending', version: 1 })

    asB.controller.ingest(orderUpdatedEvent({ userId: 'usr_a' }))

    expect(asGuest.announce).not.toHaveBeenCalled()
    expect(asB.announce).not.toHaveBeenCalled()
    expect(asB.queryClient.getQueryData(orderKey)).toEqual({ status: 'pending', version: 1 })
    expect(asB.queryClient.getQueryState(qk.cart(qk.owner.user('usr_a')))).toBeUndefined()
  })

  it('does not apply an event of the previous user after the session changed', () => {
    const h = harness('usr_a')
    h.setUser('usr_b')

    h.controller.ingest(orderUpdatedEvent({ userId: 'usr_a' }))

    expect(h.announce).not.toHaveBeenCalled()
  })

  it('does not consume the version or the eventId of a dropped private event', () => {
    const h = harness('usr_b')
    const event = orderUpdatedEvent({ userId: 'usr_a', orderId: 'ord_shared' })
    h.controller.ingest(event)
    h.setUser('usr_a')

    h.controller.ingest(event)

    expect(h.announce).toHaveBeenCalledTimes(1)
  })

  it('patches the wallet connection on wallet.disconnected, once', async () => {
    const h = harness('usr_a')
    identity.loginAs('a')
    const setup = await prepare()
    const key = qk.walletConnection('usr_a', setup.connection.id)
    h.queryClient.setQueryData(key, setup.connection)
    const event = walletDisconnectedEvent({
      connectionId: setup.connection.id,
      userId: 'usr_a',
      version: setup.connection.version + 1,
    })

    h.controller.ingest(event)
    const patched = h.queryClient.getQueryData(key)
    h.controller.ingest({ ...event, eventId: '5f1c2b6e-4b1a-4c52-9f0e-000000000001' })

    expect(WalletConnectionSchema.parse(patched)).toMatchObject({
      status: 'disconnected',
      disconnectReason: 'provider',
      version: setup.connection.version + 1,
    })
    expect(h.queryClient.getQueryData(key)).toBe(patched)
  })
})

describe('reconnection', () => {
  it('on the first connection only re-reads what an event could have changed meanwhile', async () => {
    const h = harness('usr_a')
    const token = identity.loginAs('a')
    const owner = qk.owner.user('usr_a')
    const cartKey = qk.cart(owner)
    const pendingKey = qk.orders.detail('usr_a', 'ord_pending')
    const doneKey = qk.orders.detail('usr_a', 'ord_done')
    const pendingView = await observe(h, pendingKey, () =>
      Promise.resolve({ status: 'pending' } as unknown as Order),
    )
    const doneView = await observe(h, doneKey, () =>
      Promise.resolve({ status: 'confirmed' } as unknown as Order),
    )
    const cartView = await observe(h, cartKey, () => request(CartSchema, { url: '/cart' }))
    const detailView = await observe(h, detailKey, fetchDetail)

    await connect(h, token)
    await settle()

    await eventually(() => pendingView.fetches() === 2)
    await eventually(() => cartView.fetches() === 2)
    expect(doneView.fetches()).toBe(1)
    expect(detailView.fetches()).toBe(1)
  })

  it('does not refetch on the first connection', async () => {
    const h = harness()
    const view = await observe(h, detailKey, fetchDetail)

    await connect(h)
    await settle()

    expect(view.fetches()).toBe(1)
  })

  it('refetches active resources after a reconnect, so the UI matches REST', async () => {
    const h = harness()
    const view = await observe(h, detailKey, fetchDetail)
    const listKey = qk.catalog.list({})
    await observe(h, listKey, fetchList)
    const socket = await connect(h)

    app.socket.disconnect(150)
    await eventually(() => !socket.connected)

    patchFirstEditionPrice('0.55')
    await eventually(() => view.fetches() === 2, RECONNECT_TIMEOUT_MS)

    await eventually(() => cachedDetail(h)?.editions[0]?.price === '0.55')
    expect(cachedDetail(h)).toEqual(await fetchDetail())
    await eventually(
      () =>
        h.queryClient
          .getQueryData<Awaited<ReturnType<typeof fetchList>>>(listKey)
          ?.items.find((item) => item.id === NFT)?.version === cachedDetail(h)?.version,
      RECONNECT_TIMEOUT_MS,
    )
    expect(h.announce).not.toHaveBeenCalled()
  })

  it('marks inactive resources stale without fetching them', async () => {
    const h = harness()
    h.queryClient.setQueryData(detailKey, await fetchDetail())
    const socket = await connect(h)

    app.socket.disconnect(0)
    await eventually(() => !socket.connected)
    await eventually(() => socket.connected, RECONNECT_TIMEOUT_MS)

    expect(invalidated(h, detailKey)).toBe(true)
    expect(h.queryClient.isFetching()).toBe(0)
  })

  it('invalidates the private resources of the current user, and only the pending orders', async () => {
    const h = harness('usr_a')
    const owner = qk.owner.user('usr_a')
    const cartKey = qk.cart(owner)
    const quoteKey = qk.quote(owner, { cartVersion: 1, network: null, walletId: null })
    const connectionKey = qk.walletConnection('usr_a', 'wc_1')
    const pendingKey = qk.orders.detail('usr_a', 'ord_pending')
    const doneKey = qk.orders.detail('usr_a', 'ord_done')
    const listKey = qk.orders.list('usr_a', {})
    const otherKey = qk.cart(qk.owner.user('usr_b'))
    const seeded: [QueryKey, unknown][] = [
      [cartKey, { items: [] }],
      [quoteKey, {}],
      [connectionKey, {}],
      [pendingKey, { status: 'pending' }],
      [doneKey, { status: 'confirmed' }],
      [listKey, { items: [] }],
      [otherKey, { items: [] }],
    ]
    for (const [key, data] of seeded) h.queryClient.setQueryData(key, data)
    const socket = await connect(h, identity.loginAs('a'))

    app.socket.disconnect(0)
    await eventually(() => !socket.connected)
    await eventually(() => socket.connected, RECONNECT_TIMEOUT_MS)

    expect(invalidated(h, cartKey)).toBe(true)
    expect(invalidated(h, quoteKey)).toBe(true)
    expect(invalidated(h, connectionKey)).toBe(true)
    expect(invalidated(h, pendingKey)).toBe(true)
    expect(invalidated(h, listKey)).toBe(true)
    expect(invalidated(h, doneKey)).toBe(false)
    expect(invalidated(h, otherKey)).toBe(false)
  })

  it('invalidates the guest cart after a reconnect as a guest', async () => {
    const h = harness()
    const cartKey = qk.cart(qk.owner.guest('guest-1'))
    h.queryClient.setQueryData(cartKey, { items: [] })
    const socket = await connect(h)

    app.socket.disconnect(0)
    await eventually(() => !socket.connected)
    await eventually(() => socket.connected, RECONNECT_TIMEOUT_MS)

    expect(invalidated(h, cartKey)).toBe(true)
  })
})

describe('status and lifecycle', () => {
  it('reports connecting, connected, disconnected and connected again', async () => {
    const h = harness()
    const seen: string[] = []
    h.controller.subscribeStatus(() => {
      seen.push(h.controller.status())
    })
    expect(h.controller.status()).toBe('disconnected')

    const socket = h.sockets.connect(null)
    await eventually(() => socket.connected)
    app.socket.disconnect(100)
    await eventually(() => !socket.connected)
    await eventually(() => socket.connected, RECONNECT_TIMEOUT_MS)

    expect(seen).toEqual(['connecting', 'connected', 'disconnected', 'connected'])
  })

  it('removes every listener it added when stopped, leaving the socket itself open', async () => {
    const h = harness()
    const socket = await connect(h)
    const counts = () => [
      socket.listeners('nft.updated').length,
      socket.listeners('order.updated').length,
      socket.listeners('wallet.disconnected').length,
      socket.listeners('connect').length,
      socket.listeners('disconnect').length,
      socket.listeners('connect_error').length,
    ]
    expect(counts()).toEqual([1, 1, 1, 1, 1, 1])

    h.stop()

    expect(counts()).toEqual([0, 0, 0, 0, 0, 0])
    expect(socket.connected).toBe(true)
    expect(h.controller.status()).toBe('disconnected')
  })

  it('binds to the socket that already exists when it starts', async () => {
    const sockets = createSocketManager({ url: window.location.origin })
    const socket = sockets.connect(null)
    cleanups.push(() => {
      sockets.disconnect()
    })
    await vi.waitFor(() => {
      expect(socket.connected).toBe(true)
    })

    const controller = createRealtimeController({
      queryClient: new QueryClient(),
      sockets,
      session: { getState: () => ({ identity: null }) },
      announce: vi.fn(),
    })
    cleanups.push(controller.start())

    expect(controller.status()).toBe('connected')
    expect(socket.listeners('nft.updated')).toHaveLength(1)
  })

  it('rebinds on every logout/login and leaves no listener behind', async () => {
    const h = harness()
    const seen = new Set<Awaited<ReturnType<typeof connect>>>()
    seen.add(await connect(h, null))
    for (let round = 0; round < 3; round += 1) {
      seen.add(await connect(h, identity.loginAs('a')))

      seen.add(await connect(h, null))
      seen.add(await connect(h, identity.loginAs('b')))
    }

    const previous = [...seen].filter((socket) => socket !== h.sockets.current())
    expect(previous.length).toBeGreaterThan(5)
    for (const socket of previous) {
      expect(socket.hasListeners('nft.updated')).toBe(false)
      expect(socket.hasListeners('order.updated')).toBe(false)
      expect(socket.hasListeners('connect')).toBe(false)
    }
    expect(h.sockets.current()?.listeners('nft.updated')).toHaveLength(1)
    expect(h.sockets.current()?.listeners('order.updated')).toHaveLength(1)

    h.stop()
    expect(h.sockets.current()?.listeners('nft.updated')).toHaveLength(0)
  })

  it('applies a private event only for the identity that is current after a user switch', async () => {
    const h = harness('usr_a')
    await connect(h, identity.loginAs('a'))
    h.setUser('usr_b')
    await connect(h, identity.loginAs('b'))

    app.socket.emit(orderUpdatedEvent({ userId: 'usr_a', orderId: 'ord_for_a' }))
    app.socket.emit(orderUpdatedEvent({ userId: 'usr_b', orderId: 'ord_for_b' }))
    await eventually(() => h.announce.mock.calls.length === 1)
    await settle()

    expect(h.announce).toHaveBeenCalledTimes(1)
    expect(h.announce).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'order:ord_for_b:declined', tone: 'error' }),
    )
  })

  it('survives an exception while applying an event', () => {
    const h = harness('usr_a')
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    h.announce.mockImplementation(() => {
      throw new Error('boom')
    })

    expect(() => {
      h.controller.ingest(orderUpdatedEvent({ userId: 'usr_a' }))
    }).not.toThrow()

    expect(error).toHaveBeenCalled()
    error.mockRestore()
  })
})
