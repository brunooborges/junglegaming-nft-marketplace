import { describe, expect, it } from 'vitest'
import { NftDetailSchema, OrderSchema } from '@/contracts'
import { request, requestNoContent } from '@/lib/http/client'
import { createWindowMock } from '@/mocks/control/window'
import { orderBody, place, prepare } from '@/mocks/test/orders-kit'
import { setupMockServer } from '@/mocks/test/server'
import { connectSocket, eventually, settle } from '@/mocks/test/socket-client'

/** MOCK-7/8/9, reset (MOCK-1) e as metades de socket dos cenários `offline` e de sessão. */

const { app, identity } = setupMockServer()

const post = (url: string, data?: unknown) => requestNoContent({ method: 'POST', url, data })
const patchPrice = (price: string) =>
  request(NftDetailSchema, {
    method: 'PATCH',
    url: '/__mock/nfts/nft_001',
    data: { editions: [{ id: 'nft_001-1of1', price }] },
  })

describe('MOCK-7 duplicate-last', () => {
  it('re-emits the last envelope with the SAME eventId and version', async () => {
    const sock = await connectSocket()
    await patchPrice('9.99')
    await eventually(() => sock.of('nft.updated').length === 1)

    await post('/__mock/socket/duplicate-last')
    await eventually(() => sock.of('nft.updated').length === 2)

    const [first, second] = sock.of('nft.updated')
    expect(second?.eventId).toBe(first?.eventId)
    expect(second).toEqual(first)
  })

  it('narrows to the last envelope of the given type', async () => {
    const tokenA = identity.loginAs('a')
    const ana = await connectSocket({ token: tokenA })
    app.control.setScenarios(['payment-pending-long'])
    const order = await place(orderBody(await prepare()))
    await request(OrderSchema, {
      method: 'POST',
      url: `/__mock/orders/${order.id}/settle`,
      data: { status: 'confirmed' },
    })
    await eventually(() => ana.of('order.updated').length === 1)

    await post('/__mock/socket/duplicate-last', { type: 'nft.updated' })
    await eventually(() => ana.of('nft.updated').length === 2)
    await post('/__mock/socket/duplicate-last')
    await eventually(() => ana.of('order.updated').length === 2)

    expect(ana.of('nft.updated')).toHaveLength(2)
    expect(ana.of('order.updated')[1]?.eventId).toBe(ana.of('order.updated')[0]?.eventId)
  })

  it('keeps the audience: a duplicated private event never reaches another user', async () => {
    const tokenA = identity.loginAs('a')
    await connectSocket({ token: tokenA })
    const bia = await connectSocket({ token: identity.loginAs('b') })
    identity.useSession(tokenA)
    app.control.setScenarios(['payment-pending-long'])
    const order = await place(orderBody(await prepare()))
    await request(OrderSchema, {
      method: 'POST',
      url: `/__mock/orders/${order.id}/settle`,
      data: { status: 'declined' },
    })

    await post('/__mock/socket/duplicate-last')
    await settle()

    expect(bia.of('order.updated')).toHaveLength(0)
  })

  it('answers 404 when there is nothing to duplicate (no silent no-op)', async () => {
    await expect(post('/__mock/socket/duplicate-last')).rejects.toMatchObject({
      status: 404,
      code: 'NOT_FOUND',
    })
    await patchPrice('9.99')
    await expect(
      post('/__mock/socket/duplicate-last', { type: 'order.updated' }),
    ).rejects.toMatchObject({ status: 404 })
  })
})

describe('MOCK-8 stale', () => {
  it('emits nft.updated with version - 1, the previous snapshot and a new eventId', async () => {
    const sock = await connectSocket()
    const detail = await patchPrice('9.99')
    await eventually(() => sock.of('nft.updated').length === 1)

    await post('/__mock/socket/stale', { nftId: 'nft_001' })
    await eventually(() => sock.of('nft.updated').length === 2)

    const [fresh, stale] = sock.of('nft.updated')
    if (fresh?.type !== 'nft.updated' || stale?.type !== 'nft.updated') throw new Error('tipo')
    expect(fresh.version).toBe(detail.version)
    expect(stale.version).toBe(detail.version - 1)
    expect(stale.eventId).not.toBe(fresh.eventId)
    expect(stale.payload.editions[0]?.price).toBe('4.20')
    expect(fresh.payload.editions[0]?.price).toBe('9.99')
  })

  it('falls back to the current snapshot when no earlier change was recorded', async () => {
    const sock = await connectSocket()
    await patchPrice('9.99')
    await eventually(() => sock.of('nft.updated').length === 1)
    app.socket.reset()
    const resumed = await connectSocket()

    await post('/__mock/socket/stale', { nftId: 'nft_001' })
    await eventually(() => resumed.of('nft.updated').length === 1)

    expect(resumed.of('nft.updated')[0]).toMatchObject({ version: 1, userId: null })
  })

  it('rejects an unknown NFT with 404 NFT_NOT_FOUND', async () => {
    await expect(post('/__mock/socket/stale', { nftId: 'nft_999' })).rejects.toMatchObject({
      status: 404,
      code: 'NFT_NOT_FOUND',
    })
  })

  it('rejects an NFT that still is at version 1 (no earlier version exists)', async () => {
    await expect(post('/__mock/socket/stale', { nftId: 'nft_002' })).rejects.toMatchObject({
      status: 400,
      code: 'VALIDATION_ERROR',
    })
  })

  it('rejects a body without nftId', async () => {
    await expect(post('/__mock/socket/stale', {})).rejects.toMatchObject({
      status: 400,
      code: 'VALIDATION_ERROR',
    })
  })
})

describe('MOCK-9 disconnect', () => {
  it('closes the sockets and the client reconnects on its own', async () => {
    const sock = await connectSocket()

    await post('/__mock/socket/disconnect')
    await eventually(() => sock.disconnectReasons.length === 1)
    await eventually(() => sock.connects() === 2)

    expect(sock.disconnectReasons).toEqual(['transport close'])
    expect(sock.socket.connected).toBe(true)
  })

  it('refuses reconnection for blockReconnectMs, then lets the client back in', async () => {
    const sock = await connectSocket()
    const blockMs = 400

    const closedAt = Date.now()
    await post('/__mock/socket/disconnect', { blockReconnectMs: blockMs })
    await eventually(() => sock.disconnectReasons.length === 1)
    await settle(blockMs / 2)

    expect(sock.socket.connected).toBe(false)
    expect(sock.connects()).toBe(1)

    await eventually(() => sock.connects() === 2, 3000)
    expect(Date.now() - closedAt).toBeGreaterThanOrEqual(blockMs - 20)
    expect(sock.socket.connected).toBe(true)
  })

  it('delivers events again after the client reconnects', async () => {
    const sock = await connectSocket()
    await post('/__mock/socket/disconnect')
    await eventually(() => sock.connects() === 2)

    await patchPrice('9.99')
    await eventually(() => sock.of('nft.updated').length === 1)
  })

  it('loses events emitted while the client is away (no buffer, no state recovery)', async () => {
    const sock = await connectSocket()
    await post('/__mock/socket/disconnect', { blockReconnectMs: 300 })
    await eventually(() => !sock.socket.connected)

    await patchPrice('9.99')
    await eventually(() => sock.connects() === 2, 3000)
    await settle()

    expect(sock.of('nft.updated')).toHaveLength(0)
  })

  it('rejects a negative or fractional blockReconnectMs', async () => {
    await expect(post('/__mock/socket/disconnect', { blockReconnectMs: -1 })).rejects.toMatchObject(
      { status: 400 },
    )
    await expect(
      post('/__mock/socket/disconnect', { blockReconnectMs: 1.5 }),
    ).rejects.toMatchObject({ status: 400 })
  })
})

describe('MOCK-1 reset', () => {
  it('closes the sockets and clears the last-envelope buffer', async () => {
    const sock = await connectSocket()
    await patchPrice('9.99')
    await eventually(() => sock.of('nft.updated').length === 1)

    await post('/__mock/reset')
    await eventually(() => sock.disconnectReasons.length === 1)

    expect(sock.disconnectReasons).toEqual(['transport close'])
    await expect(post('/__mock/socket/duplicate-last')).rejects.toMatchObject({ status: 404 })
    await eventually(() => sock.connects() === 2)
  })

  it('lifts a pending reconnect block', async () => {
    const sock = await connectSocket()
    await post('/__mock/socket/disconnect', { blockReconnectMs: 60_000 })
    await eventually(() => !sock.socket.connected)

    await post('/__mock/reset')

    await eventually(() => sock.connects() === 2, 3000)
  })
})

describe('offline scenario (socket half)', () => {
  it('drops the sockets on activation and refuses reconnection while it is active', async () => {
    const sock = await connectSocket()

    await requestNoContent({
      method: 'PUT',
      url: '/__mock/scenarios',
      data: { scenarios: ['offline'] },
    })
    await eventually(() => sock.disconnectReasons.length === 1)
    await settle(250)

    expect(sock.socket.connected).toBe(false)
    expect(sock.connects()).toBe(1)
  })

  it('lets the client back in as soon as the scenario is deactivated', async () => {
    const sock = await connectSocket()
    await requestNoContent({
      method: 'PUT',
      url: '/__mock/scenarios',
      data: { scenarios: ['offline'] },
    })
    await eventually(() => !sock.socket.connected)
    await settle(100)

    await requestNoContent({ method: 'PUT', url: '/__mock/scenarios', data: { scenarios: [] } })

    await eventually(() => sock.connects() === 2, 3000)
  })

  it('refuses a brand-new connection while offline', async () => {
    app.control.setScenarios(['offline'])

    // Guarda a dependência de `refuse()` nos internos do MSW: sem o evento `error` na página, o
    // cliente real nunca emitiria `connect_error` (e não tentaria de novo).
    await expect(connectSocket({ reconnection: false })).rejects.toMatchObject({
      message: 'websocket error',
    })
  })

  it('a refused connection makes the real client emit connect_error again on each retry', async () => {
    const sock = await connectSocket()
    const errors: string[] = []
    sock.socket.on('connect_error', (error) => {
      errors.push(error.message)
    })

    await post('/__mock/socket/disconnect', { blockReconnectMs: 60_000 })
    await eventually(() => errors.length >= 2, 3000)

    expect(new Set(errors)).toEqual(new Set(['websocket error']))
    expect(sock.connects()).toBe(1)
  })

  it('activating a scenario other than offline keeps the sockets', async () => {
    const sock = await connectSocket()

    await requestNoContent({
      method: 'PUT',
      url: '/__mock/scenarios',
      data: { scenarios: ['slow'] },
    })
    await settle(100)

    expect(sock.socket.connected).toBe(true)
    expect(sock.disconnectReasons).toEqual([])
  })
})

describe('window.__mock socket hooks', () => {
  it('emitEvent delivers a validated envelope to the right audience', async () => {
    const hooks = createWindowMock(app)
    const tokenB = identity.loginAs('b')
    const bia = await connectSocket({ token: tokenB })
    const guest = await connectSocket()

    await hooks.emitEvent({
      eventId: '0a1b2c3d-4e5f-4a6b-9c7d-8e9f0a1b2c3d',
      type: 'order.updated',
      resource: { kind: 'order', id: 'ord_x' },
      version: 2,
      occurredAt: '2026-06-01T12:00:00.000Z',
      userId: 'usr_b',
      payload: {
        status: 'declined',
        updatedAt: '2026-06-01T12:00:00.000Z',
        declineReason: 'insufficient_funds',
        receipt: null,
      },
    })
    await eventually(() => bia.of('order.updated').length === 1)
    await settle()

    expect(guest.of('order.updated')).toHaveLength(0)
  })

  it('emitEvent rejects an envelope that breaks the contract', async () => {
    const hooks = createWindowMock(app)

    await expect(hooks.emitEvent({ type: 'nft.updated' } as never)).rejects.toThrow()
  })

  it('duplicateLast, staleNft and disconnectSockets act on the mock server', async () => {
    const hooks = createWindowMock(app)
    const sock = await connectSocket()
    await hooks.patchNft('nft_001', { editions: [{ id: 'nft_001-1of1', price: '9.99' }] })
    await eventually(() => sock.of('nft.updated').length === 1)

    await hooks.duplicateLast()
    await hooks.staleNft('nft_001')
    await eventually(() => sock.of('nft.updated').length === 3)
    await hooks.disconnectSockets({ blockReconnectMs: 0 })
    await eventually(() => sock.connects() === 2)

    expect(sock.of('nft.updated').map((event) => event.version)).toEqual([2, 2, 1])
  })
})

describe('app.dispose', () => {
  it('closes the sockets and unsubscribes the emitter until the next reset', async () => {
    const sock = await connectSocket()

    app.dispose()
    await eventually(() => sock.disconnectReasons.length === 1)
    expect(app.socket.size()).toBe(0)
    await patchPrice('9.99')
    await eventually(() => sock.connects() === 2)
    await settle()
    expect(sock.of('nft.updated')).toHaveLength(0)

    app.control.reset([])
    await eventually(() => sock.connects() === 3)
    await patchPrice('8.88')
    await eventually(() => sock.of('nft.updated').length === 1)
  })
})
