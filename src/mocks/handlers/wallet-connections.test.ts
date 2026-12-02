import { describe, expect, it, vi } from 'vitest'
import { WalletConnectionSchema, type WalletFields } from '@/contracts'
import { request, requestNoContent } from '@/lib/http/client'
import type { DbChange } from '@/mocks/db/changes'
import { setupMockServer } from '@/mocks/test/server'

const { app, identity } = setupMockServer()

const connect = (wallet: object) =>
  request(WalletConnectionSchema, { method: 'POST', url: '/wallet-connections', data: { wallet } })
const get = (id: string) => request(WalletConnectionSchema, { url: `/wallet-connections/${id}` })
const saved = { kind: 'saved', walletId: 'wal_a_primary' }

const oneOff: WalletFields = {
  displayName: 'Davi Prado',
  nickname: 'Avulsa',
  network: 'polygon',
  profileName: 'Davi P.',
  address: '0x4444444444444444444444444444444444444444',
  secondaryEnsOrAddress: null,
  walletType: 'walletconnect',
  referralCode: 'GREENMINT',
  email: 'davi@kurio.test',
  ensName: 'davi.eth',
}

describe('POST /wallet-connections (WC-1)', () => {
  it('requires authentication', async () => {
    await expect(connect(saved)).rejects.toMatchObject({ status: 401, code: 'UNAUTHENTICATED' })
  })

  it('connects a saved wallet (201, connected, version 1)', async () => {
    identity.loginAs('a')

    const connection = await connect(saved)

    expect(connection).toMatchObject({
      walletId: 'wal_a_primary',
      walletKey: 'wal_a_primary',
      network: 'ethereum',
      status: 'connected',
      disconnectReason: null,
      disconnectedAt: null,
      version: 1,
    })
    expect(connection.id).toMatch(/^wc_\d{6}$/)
    expect(connection.address).toBe('0x088d0c15c2f328c1ca2d56569f04b18bc3856df3')
  })

  it('connects a one-off wallet with walletId null and the one-off address', async () => {
    identity.loginAs('a')

    const connection = await connect({ kind: 'oneOff', wallet: oneOff })

    expect(connection).toMatchObject({
      walletId: null,
      walletKey: `oneoff:polygon:${oneOff.address}`,
      address: oneOff.address,
      network: 'polygon',
    })
  })

  it('answers 404 WALLET_NOT_FOUND and 403 WALLET_FORBIDDEN', async () => {
    identity.loginAs('a')
    await expect(connect({ kind: 'saved', walletId: 'wal_zzz' })).rejects.toMatchObject({
      status: 404,
      code: 'WALLET_NOT_FOUND',
    })
    identity.loginAs('b')
    await expect(connect(saved)).rejects.toMatchObject({ status: 403, code: 'WALLET_FORBIDDEN' })
  })

  it('answers 409 WALLET_REJECTED under the wallet-rejected scenario', async () => {
    identity.loginAs('a')
    app.control.setScenarios(['wallet-rejected'])

    await expect(connect(saved)).rejects.toMatchObject({ status: 409, code: 'WALLET_REJECTED' })
  })

  it('wallet-rejected does not mask authentication: anonymous callers still get 401', async () => {
    app.control.setScenarios(['wallet-rejected'])

    await expect(connect(saved)).rejects.toMatchObject({ status: 401, code: 'UNAUTHENTICATED' })
  })

  it('validates the body', async () => {
    identity.loginAs('a')

    await expect(connect({ kind: 'saved' })).rejects.toMatchObject({
      status: 400,
      code: 'VALIDATION_ERROR',
    })
  })
})

describe('GET and DELETE /wallet-connections/:id (WC-2, WC-3)', () => {
  it('reads the connection of the owner and hides it from others', async () => {
    identity.loginAs('a')
    const { id } = await connect(saved)

    expect((await get(id)).id).toBe(id)
    await expect(get('wc_nope')).rejects.toMatchObject({
      status: 404,
      code: 'CONNECTION_NOT_FOUND',
    })
    identity.loginAs('b')
    await expect(get(id)).rejects.toMatchObject({ status: 403, code: 'FORBIDDEN' })
  })

  it('disconnects by user without an event and idempotently', async () => {
    identity.loginAs('a')
    const { id } = await connect(saved)
    const listener = vi.fn<(changes: readonly DbChange[]) => void>()
    app.db.subscribe(listener)

    await requestNoContent({ method: 'DELETE', url: `/wallet-connections/${id}` })
    await requestNoContent({ method: 'DELETE', url: `/wallet-connections/${id}` })

    expect(await get(id)).toMatchObject({
      status: 'disconnected',
      disconnectReason: 'user',
      version: 2,
    })
    expect(listener).not.toHaveBeenCalled()
  })

  it('answers 204 without effect for unknown ids and other users connections', async () => {
    identity.loginAs('a')
    const { id } = await connect(saved)
    identity.loginAs('b')

    await requestNoContent({ method: 'DELETE', url: `/wallet-connections/${id}` })
    await requestNoContent({ method: 'DELETE', url: '/wallet-connections/wc_nope' })

    identity.loginAs('a')
    expect((await get(id)).status).toBe('connected')
    identity.anonymous()
    await expect(
      requestNoContent({ method: 'DELETE', url: `/wallet-connections/${id}` }),
    ).rejects.toMatchObject({ status: 401 })
  })
})

describe('provider disconnects', () => {
  it('MOCK-6 drops the connection, bumps the version and publishes wallet.disconnected data', async () => {
    identity.loginAs('a')
    const { id } = await connect(saved)
    const listener = vi.fn<(changes: readonly DbChange[]) => void>()
    app.db.subscribe(listener)

    await requestNoContent({ method: 'POST', url: `/__mock/wallet-connections/${id}/disconnect` })

    expect(await get(id)).toMatchObject({
      status: 'disconnected',
      disconnectReason: 'provider',
      version: 2,
    })
    expect(listener.mock.calls[0]?.[0][0]).toMatchObject({
      kind: 'wallet-connection',
      id,
      userId: 'usr_a',
      version: 2,
      reason: 'provider',
    })
    await requestNoContent({ method: 'POST', url: `/__mock/wallet-connections/${id}/disconnect` })
    expect((await get(id)).version).toBe(2)
  })

  it('wallet-disconnect drops the connection 2000 ms after it was created (lazy, Date driven)', async () => {
    identity.loginAs('a')
    app.control.setScenarios(['wallet-disconnect'])
    const { id } = await connect(saved)
    expect((await get(id)).status).toBe('connected')

    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(Date.now() + 2001)
    try {
      expect(await get(id)).toMatchObject({ status: 'disconnected', disconnectReason: 'provider' })
    } finally {
      vi.useRealTimers()
    }
  })
})
