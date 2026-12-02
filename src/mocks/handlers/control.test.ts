import { describe, expect, it, vi } from 'vitest'
import {
  AuthResponseSchema,
  MockStateSchema,
  NftDetailSchema,
  OrderSchema,
  SCENARIO_IDS,
} from '@/contracts'
import { request, requestNoContent } from '@/lib/http/client'
import { buildSeed, serializeState } from '@/mocks/seed'
import { SEED_VERSION } from '@/mocks/seed/constants'
import { setupMockServer } from '@/mocks/test/server'
import type { DbChange } from '@/mocks/db/changes'

const { app, identity } = setupMockServer()

const state = () => request(MockStateSchema, { url: '/__mock/state' })
const post = (url: string, data?: unknown) => requestNoContent({ method: 'POST', url, data })

describe('MOCK-2 state and MOCK-3 scenarios', () => {
  it('reports the default state with every available scenario id (S5-Q2)', async () => {
    const current = await state()

    expect(current).toMatchObject({ scenarios: [], seedVersion: SEED_VERSION })
    expect(current.available).toEqual([...SCENARIO_IDS])
    expect(Date.parse(current.now)).not.toBeNaN()
  })

  it('activates scenarios in order and treats default as no scenario', async () => {
    await requestNoContent({
      method: 'PUT',
      url: '/__mock/scenarios',
      data: { scenarios: ['slow', 'offline'] },
    })
    expect((await state()).scenarios).toEqual(['slow', 'offline'])

    await requestNoContent({
      method: 'PUT',
      url: '/__mock/scenarios',
      data: { scenarios: ['default'] },
    })
    expect((await state()).scenarios).toEqual([])
  })

  it('rejects an unknown scenario id with VALIDATION_ERROR', async () => {
    await expect(
      requestNoContent({
        method: 'PUT',
        url: '/__mock/scenarios',
        data: { scenarios: ['nao-existe'] },
      }),
    ).rejects.toMatchObject({ status: 400, code: 'VALIDATION_ERROR' })
  })
})

describe('MOCK-1 reset', () => {
  it('restores the seed byte for byte and clears sessions, keys, quotes and connections', async () => {
    identity.loginAs('a')
    await request(AuthResponseSchema, { url: '/auth/session' })
    await request(NftDetailSchema, {
      method: 'PATCH',
      url: '/__mock/nfts/nft_001',
      data: { editions: [{ id: 'nft_001-1of1', price: '9.99' }] },
    })
    app.db.transaction((draft) => {
      draft.idempotency['usr_a:k'] = { bodyHash: 'h', orderId: 'ord_x', expiresAtMs: 1 }
    })
    expect(app.db.serialize()).not.toBe(serializeState(buildSeed()))

    await post('/__mock/reset')

    expect(app.db.serialize()).toBe(serializeState(buildSeed()))
    expect(Object.keys(app.db.read().sessions)).toEqual([])
  })

  it('applies the requested scenarios and replaces the previous ones', async () => {
    await post('/__mock/reset', { scenarios: ['http-500'] })
    expect((await state()).scenarios).toEqual(['http-500'])
    await post('/__mock/reset', { scenarios: [] })
    expect((await state()).scenarios).toEqual([])
  })

  it('keeps the active scenarios when none are given and rearms one-shots (S5-c)', async () => {
    app.control.setScenarios(['price-changed'])
    expect(app.scenarios.consumeOneShot('price-changed')).toBe(true)

    await post('/__mock/reset')

    expect((await state()).scenarios).toEqual(['price-changed'])
    expect(app.scenarios.consumeOneShot('price-changed')).toBe(true)
  })

  it('rejects an invalid scenario list', async () => {
    await expect(post('/__mock/reset', { scenarios: ['x'] })).rejects.toMatchObject({ status: 400 })
  })
})

describe('MOCK-4 patch NFT', () => {
  const patch = (nftId: string, editions: object[]) =>
    request(NftDetailSchema, { method: 'PATCH', url: `/__mock/nfts/${nftId}`, data: { editions } })

  it('changes the price, bumps the version and publishes an nft change', async () => {
    const listener = vi.fn<(changes: readonly DbChange[]) => void>()
    app.db.subscribe(listener)

    const detail = await patch('nft_001', [{ id: 'nft_001-1of10', price: '2.50' }])

    expect(detail.version).toBe(2)
    expect(detail.editions[1]?.price).toBe('2.50')
    expect(listener).toHaveBeenCalledTimes(1)
    const [change] = listener.mock.calls[0]?.[0] ?? []
    expect(change).toMatchObject({
      kind: 'nft',
      id: 'nft_001',
      version: 2,
      reason: 'price_changed',
    })
  })

  it('handles availability and status patches', async () => {
    const soldOut = await patch('nft_001', [{ id: 'nft_001-1of50', status: 'sold_out' }])
    expect(soldOut.editions[2]).toMatchObject({ available: 0, status: 'sold_out' })

    const paused = await patch('nft_001', [{ id: 'nft_001-1of10', status: 'unavailable' }])
    expect(paused.editions[1]).toMatchObject({
      price: null,
      status: 'unavailable',
      unavailableReason: 'PAUSED',
    })

    const back = await patch('nft_001', [
      { id: 'nft_001-1of10', status: 'available', price: '1.25' },
      { id: 'nft_001-1of50', available: 7 },
    ])
    expect(back.editions[1]).toMatchObject({ price: '1.25', status: 'available' })
    expect(back.editions[2]).toMatchObject({ available: 7, status: 'available' })
    expect(back.version).toBe(4)
  })

  it("status 'available' keeps the stock it finds: with available 0 the edition reads as sold_out", async () => {
    const detail = await patch('nft_005', [{ id: 'nft_005-1of10', status: 'available' }])

    expect(detail.editions[1]).toMatchObject({
      available: 0,
      status: 'sold_out',
      unavailableReason: null,
    })
  })

  it('validates input and targets', async () => {
    await expect(patch('nft_999', [{ id: 'x', price: '1' }])).rejects.toMatchObject({
      status: 404,
      code: 'NFT_NOT_FOUND',
    })
    await expect(patch('nft_001', [{ id: 'nope', price: '1' }])).rejects.toMatchObject({
      status: 404,
      code: 'EDITION_NOT_FOUND',
    })
    await expect(patch('nft_001', [{ id: 'nft_001-1of1', price: '1,5' }])).rejects.toMatchObject({
      status: 400,
      code: 'VALIDATION_ERROR',
    })
    await expect(patch('nft_001', [{ id: 'nft_001-1of1', available: 5 }])).rejects.toMatchObject({
      status: 400,
    })
    await expect(
      patch('nft_008', [{ id: 'nft_008-1of1', status: 'available' }]),
    ).rejects.toMatchObject({ status: 400 })
    await expect(patch('nft_001', [])).rejects.toMatchObject({ status: 400 })
  })

  it('does not apply a partially failing patch', async () => {
    await expect(
      patch('nft_001', [
        { id: 'nft_001-1of1', price: '9.99' },
        { id: 'nope', price: '1' },
      ]),
    ).rejects.toMatchObject({ status: 404 })

    expect(app.db.read().nfts.nft_001?.editions[0]?.price).toBe('4.20')
    expect(app.db.read().nfts.nft_001?.version).toBe(1)
  })
})

describe('MOCK-5, MOCK-6 and MOCK-10', () => {
  it('answers 409 ORDER_NOT_PENDING when settling a terminal order (S5-Q3)', async () => {
    await expect(
      request(OrderSchema, {
        method: 'POST',
        url: '/__mock/orders/ord_a_0001/settle',
        data: { status: 'declined' },
      }),
    ).rejects.toMatchObject({ status: 409, code: 'ORDER_NOT_PENDING' })
    await expect(
      request(OrderSchema, {
        method: 'POST',
        url: '/__mock/orders/ord_zzz/settle',
        data: { status: 'confirmed' },
      }),
    ).rejects.toMatchObject({ status: 404, code: 'ORDER_NOT_FOUND' })
  })

  it('answers 404 CONNECTION_NOT_FOUND when disconnecting a missing connection', async () => {
    await expect(post('/__mock/wallet-connections/wc_x/disconnect')).rejects.toMatchObject({
      status: 404,
      code: 'CONNECTION_NOT_FOUND',
    })
  })

  it('expires every session, or only the sessions of one user', async () => {
    identity.loginAs('a')
    const tokenA = identity.token() ?? ''
    identity.loginAs('b')
    const tokenB = identity.token() ?? ''

    await post('/__mock/sessions/expire', { userId: 'usr_a' })
    expect(Date.parse(app.db.read().sessions[tokenA]?.expiresAt ?? '')).toBeLessThanOrEqual(
      Date.now(),
    )
    expect(Date.parse(app.db.read().sessions[tokenB]?.expiresAt ?? '')).toBeGreaterThan(Date.now())

    await post('/__mock/sessions/expire')
    expect(Date.parse(app.db.read().sessions[tokenB]?.expiresAt ?? '')).toBeLessThanOrEqual(
      Date.now(),
    )
  })

  it('does not implement the socket controls of Step 6 (MOCK-7/8/9)', async () => {
    await expect(post('/__mock/socket/duplicate-last')).rejects.toMatchObject({
      status: 404,
      code: 'NOT_FOUND',
    })
    await expect(post('/__mock/socket/stale', { nftId: 'nft_001' })).rejects.toMatchObject({
      status: 404,
    })
    await expect(post('/__mock/socket/disconnect')).rejects.toMatchObject({ status: 404 })
  })
})
