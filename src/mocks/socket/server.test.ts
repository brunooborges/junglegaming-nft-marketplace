import { describe, expect, it, vi } from 'vitest'
import { OrderSchema, type AppEvent, type NftDetail } from '@/contracts'
import { NftDetailSchema } from '@/contracts'
import { request, requestNoContent } from '@/lib/http/client'
import { orderBody, place, prepare } from '@/mocks/test/orders-kit'
import { setupMockServer } from '@/mocks/test/server'
import { connectSocket, eventually, settle } from '@/mocks/test/socket-client'
import { HEARTBEAT_MS, isSocketIoUrl } from './server'

/**
 * O transporte mock exercitado por um `socket.io-client` REAL (`transports: ['websocket']`) através
 * do `msw/node`: handshake com auth, salas por usuário e um evento por mudança do DB.
 */

const { app, identity } = setupMockServer()

const patchPrice = (nftId: string, editionId: string, price: string) =>
  request(NftDetailSchema, {
    method: 'PATCH',
    url: `/__mock/nfts/${nftId}`,
    data: { editions: [{ id: editionId, price }] },
  })

const settleOrder = (orderId: string, status: 'confirmed' | 'declined') =>
  request(OrderSchema, {
    method: 'POST',
    url: `/__mock/orders/${orderId}/settle`,
    data: status === 'declined' ? { status, declineReason: 'insufficient_funds' } : { status },
  })

const nftEvent = (event: AppEvent | undefined) => {
  if (event?.type !== 'nft.updated') throw new Error('esperava nft.updated')
  return event
}

describe('handshake and public events', () => {
  it('connects a guest with no token and delivers nft.updated with the REST version', async () => {
    const guest = await connectSocket()

    const detail: NftDetail = await patchPrice('nft_001', 'nft_001-1of1', '9.99')
    await eventually(() => guest.of('nft.updated').length === 1)

    const event = nftEvent(guest.of('nft.updated')[0])
    expect(event).toMatchObject({
      resource: { kind: 'nft', id: 'nft_001' },
      version: detail.version,
      userId: null,
    })
    expect(event.payload.reason).toBe('price_changed')
    expect(event.payload.editions[0]?.price).toBe('9.99')
  })

  it('increments the version on every mutation, in the same counter as REST', async () => {
    const guest = await connectSocket()

    await patchPrice('nft_001', 'nft_001-1of1', '9.99')
    await patchPrice('nft_001', 'nft_001-1of1', '8.88')
    await eventually(() => guest.of('nft.updated').length === 2)

    expect(guest.of('nft.updated').map((event) => event.version)).toEqual([2, 3])
  })

  it('delivers public events to authenticated sockets too', async () => {
    const token = identity.loginAs('a')
    const ana = await connectSocket({ token })

    await patchPrice('nft_002', 'nft_002-1of10', '3.33')
    await eventually(() => ana.of('nft.updated').length === 1)
  })

  it.each([
    ['an unknown token', 'tok_inexistente'],
    ['an empty token', ''],
  ])('connects as a guest with %s (public events only)', async (_label, token) => {
    const sock = await connectSocket({ token })

    app.socket.emit(privateEvent('usr_a'))
    await patchPrice('nft_001', 'nft_001-1of1', '9.99')
    await eventually(() => sock.of('nft.updated').length === 1)
    await settle()

    expect(sock.of('order.updated')).toHaveLength(0)
  })

  it('connects as a guest with an expired token', async () => {
    const token = identity.loginAs('a')
    await requestNoContent({ method: 'POST', url: '/__mock/sessions/expire' })
    const sock = await connectSocket({ token })

    app.socket.emit(privateEvent('usr_a'))
    app.socket.emit(publicEvent())
    await eventually(() => sock.of('nft.updated').length === 1)
    await settle()

    expect(sock.of('order.updated')).toHaveLength(0)
  })

  it('stops delivering private events once the session expires (MOCK-10)', async () => {
    const token = identity.loginAs('a')
    const ana = await connectSocket({ token })
    app.socket.emit(privateEvent('usr_a'))
    await eventually(() => ana.of('order.updated').length === 1)

    await requestNoContent({ method: 'POST', url: '/__mock/sessions/expire', data: {} })
    app.socket.emit(privateEvent('usr_a'))
    app.socket.emit(publicEvent())
    await eventually(() => ana.of('nft.updated').length === 1)
    await settle()

    expect(ana.of('order.updated')).toHaveLength(1)
  })

  it('sends an engine.io ping every HEARTBEAT_MS so the client never times out', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
    try {
      const sock = await connectSocket()
      const pings = vi.fn()
      sock.socket.io.on('ping', pings)

      vi.advanceTimersByTime(HEARTBEAT_MS * 2)
      await eventually(() => pings.mock.calls.length === 2)
    } finally {
      vi.useRealTimers()
    }
  })

  it('does not hijack unrelated WebSocket URLs: it only serves /socket.io/', () => {
    expect(isSocketIoUrl(new URL('ws://localhost:4174/socket.io/?EIO=4&transport=websocket'))).toBe(
      true,
    )
    expect(isSocketIoUrl(new URL('ws://localhost:5173/?token=abc'))).toBe(false)
  })
})

describe('per-user rooms', () => {
  it('delivers order.updated only to the owner (never to user B or a guest)', async () => {
    const tokenA = identity.loginAs('a')
    const tokenB = identity.loginAs('b')
    const ana = await connectSocket({ token: tokenA })
    const anaSecondTab = await connectSocket({ token: tokenA })
    const bia = await connectSocket({ token: tokenB })
    const guest = await connectSocket()

    identity.useSession(tokenA)
    app.control.setScenarios(['payment-pending-long'])
    const order = await place(orderBody(await prepare()))
    await settleOrder(order.id, 'confirmed')
    await eventually(() => ana.of('order.updated').length === 1)
    await eventually(() => anaSecondTab.of('order.updated').length === 1)
    await settle()

    const event = ana.of('order.updated')[0]
    expect(event).toMatchObject({
      type: 'order.updated',
      resource: { kind: 'order', id: order.id },
      version: 2,
      userId: 'usr_a',
      payload: { status: 'confirmed' },
    })
    expect(bia.of('order.updated')).toHaveLength(0)
    expect(guest.of('order.updated')).toHaveLength(0)
  })

  it('delivers a private event injected for B only to B', async () => {
    const ana = await connectSocket({ token: identity.loginAs('a') })
    const bia = await connectSocket({ token: identity.loginAs('b') })

    app.socket.emit(privateEvent('usr_b'))
    await eventually(() => bia.of('order.updated').length === 1)
    await settle()

    expect(ana.of('order.updated')).toHaveLength(0)
  })
})

describe('one event per DbChange kind', () => {
  it('emits nft.updated "reserved" then "released" + order.updated when an order is declined', async () => {
    identity.loginAs('a')
    const token = identity.token() ?? ''
    const ana = await connectSocket({ token })
    app.control.setScenarios(['payment-pending-long'])

    const order = await place(orderBody(await prepare()))
    await eventually(() => ana.of('nft.updated').length === 1)
    await settleOrder(order.id, 'declined')
    await eventually(() => ana.of('order.updated').length === 1)
    await eventually(() => ana.of('nft.updated').length === 2)

    const [reserved, released] = ana.of('nft.updated').map(nftEvent)
    expect(reserved?.payload.reason).toBe('reserved')
    expect(released?.payload.reason).toBe('released')
    expect(released?.version).toBe((reserved?.version ?? 0) + 1)
    expect(ana.of('order.updated')[0]).toMatchObject({
      payload: { status: 'declined', declineReason: 'insufficient_funds', receipt: null },
    })
  })

  it('emits wallet.disconnected to the owner when a connection drops (MOCK-6)', async () => {
    const tokenA = identity.loginAs('a')
    const ana = await connectSocket({ token: tokenA })
    const bia = await connectSocket({ token: identity.loginAs('b') })
    identity.useSession(tokenA)
    const { connection } = await prepare()

    await requestNoContent({
      method: 'POST',
      url: `/__mock/wallet-connections/${connection.id}/disconnect`,
    })
    await eventually(() => ana.of('wallet.disconnected').length === 1)
    await settle()

    expect(ana.of('wallet.disconnected')[0]).toMatchObject({
      resource: { kind: 'wallet-connection', id: connection.id },
      version: 2,
      userId: 'usr_a',
      payload: { walletKey: 'wal_a_primary', reason: 'provider' },
    })
    expect(bia.of('wallet.disconnected')).toHaveLength(0)
  })

  it('wallet-disconnect scenario: the lazy drop emits wallet.disconnected with reason provider', async () => {
    identity.loginAs('a')
    const ana = await connectSocket({ token: identity.token() ?? '' })
    app.control.setScenarios(['wallet-disconnect'])
    const { connection } = await prepare()

    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(Date.now() + 2001)
    try {
      await request(NftDetailSchema, { url: '/nfts/nft_001' })
    } finally {
      vi.useRealTimers()
    }
    await eventually(() => ana.of('wallet.disconnected').length === 1)

    expect(ana.of('wallet.disconnected')[0]?.resource.id).toBe(connection.id)
  })
})

function publicEvent(): AppEvent {
  return {
    eventId: '6f1c2d3e-4a5b-4c6d-8e7f-9a0b1c2d3e4f',
    type: 'nft.updated',
    resource: { kind: 'nft', id: 'nft_001' },
    version: 9,
    occurredAt: '2026-06-01T12:00:00.000Z',
    userId: null,
    payload: {
      price: '1.00',
      status: 'available',
      totalAvailable: 1,
      editions: [],
      changed: ['price'],
      reason: 'price_changed',
    },
  }
}

function privateEvent(userId: string): AppEvent {
  return {
    eventId: '0a1b2c3d-4e5f-4a6b-9c7d-8e9f0a1b2c3d',
    type: 'order.updated',
    resource: { kind: 'order', id: 'ord_x' },
    version: 2,
    occurredAt: '2026-06-01T12:00:00.000Z',
    userId,
    payload: {
      status: 'declined',
      updatedAt: '2026-06-01T12:00:00.000Z',
      declineReason: 'insufficient_funds',
      receipt: null,
    },
  }
}
