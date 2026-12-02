import { describe, expect, it } from 'vitest'
import { CartSchema, QuoteSchema, type WalletFields } from '@/contracts'
import { request } from '@/lib/http/client'
import { setupMockServer } from '@/mocks/test/server'

const { app, identity } = setupMockServer()

const quote = (data: object = {}, headers: Record<string, string> = {}) =>
  request(QuoteSchema, { method: 'POST', url: '/quotes', data, headers })
const add = (nftId: string, editionId: string, quantity: number) =>
  request(CartSchema, { method: 'POST', url: '/cart/items', data: { nftId, editionId, quantity } })

const oneOff: WalletFields = {
  displayName: 'Davi Prado',
  nickname: 'Avulsa',
  network: 'ethereum',
  profileName: 'Davi P.',
  address: '0x4444444444444444444444444444444444444444',
  secondaryEnsOrAddress: null,
  walletType: 'walletconnect',
  referralCode: 'GREENMINT',
  email: 'davi@kurio.test',
  ensName: 'davi.eth',
}

describe('POST /quotes (QUOTE-1)', () => {
  it('requires a Bearer or a guest id', async () => {
    await expect(quote()).rejects.toMatchObject({ status: 401, code: 'UNAUTHENTICATED' })
  })

  it('accepts a request without any body', async () => {
    identity.asGuest()

    const result = await request(QuoteSchema, { method: 'POST', url: '/quotes' })

    expect(result.issues.map((i) => i.code)).toEqual(['EMPTY_CART', 'WALLET_REQUIRED'])
  })

  it('quotes a guest cart without a wallet: WALLET_REQUIRED and not purchasable', async () => {
    identity.asGuest()
    await add('nft_001', 'nft_001-1of10', 2)

    const result = await quote()

    expect(result).toMatchObject({
      network: 'ethereum',
      subtotal: '2.5',
      networkFee: '0.0042',
      total: '2.5042',
      walletId: null,
      walletKey: null,
      isPurchasable: false,
      cartVersion: 1,
    })
    expect(result.ownerKey).toMatch(/^guest:/)
    expect(result.issues.map((i) => i.code)).toEqual(['WALLET_REQUIRED'])
  })

  it('persists the quote for 1 h with a 5 minute TTL and an id from the sequence', async () => {
    identity.loginAs('a')

    const result = await quote()

    expect(result.id).toMatch(/^qt_\d{6}$/)
    expect(Date.parse(result.expiresAt) - Date.parse(result.createdAt)).toBe(300_000)
    expect(app.db.read().quotes[result.id]?.quote).toEqual(result)
    expect(result).toMatchObject({ ownerKey: 'user:usr_a', cartVersion: 0, subtotal: '0' })
    expect(result.issues.map((i) => i.code)).toEqual(['EMPTY_CART', 'WALLET_REQUIRED'])
  })

  it('drops quotes older than the 1 h retention when a new one is stored', async () => {
    identity.loginAs('a')
    const first = await quote()
    app.db.transaction((draft) => {
      const record = draft.quotes[first.id]
      if (record) record.createdAtMs -= 2 * 3_600_000
    })

    await quote()

    expect(app.db.read().quotes[first.id]).toBeUndefined()
  })

  it('quotes with a saved wallet and is purchasable when networks agree', async () => {
    identity.loginAs('a')
    await add('nft_001', 'nft_001-1of10', 1)

    const result = await quote({ wallet: { kind: 'saved', walletId: 'wal_a_primary' } })

    expect(result).toMatchObject({
      walletId: 'wal_a_primary',
      walletKey: 'wal_a_primary',
      network: 'ethereum',
      isPurchasable: true,
    })
  })

  it('uses the stored network of the saved wallet and flags CHAIN_MISMATCH lines (D1)', async () => {
    identity.loginAs('a')
    await add('nft_001', 'nft_001-1of10', 1)

    const result = await quote({ wallet: { kind: 'saved', walletId: 'wal_a_secondary' } })

    expect(result.network).toBe('polygon')
    expect(result.isPurchasable).toBe(false)
    expect(result.lines[0]?.issues[0]).toMatchObject({ code: 'CHAIN_MISMATCH', target: 'line' })
  })

  it('answers 401 when a wallet is sent as a guest, 404 for unknown and 403 for foreign wallets', async () => {
    identity.asGuest()
    await expect(
      quote({ wallet: { kind: 'saved', walletId: 'wal_a_primary' } }),
    ).rejects.toMatchObject({
      status: 401,
      code: 'UNAUTHENTICATED',
    })
    identity.loginAs('a')
    await expect(quote({ wallet: { kind: 'saved', walletId: 'wal_nope' } })).rejects.toMatchObject({
      status: 404,
      code: 'WALLET_NOT_FOUND',
    })
    identity.loginAs('b')
    await expect(
      quote({ wallet: { kind: 'saved', walletId: 'wal_a_primary' } }),
    ).rejects.toMatchObject({
      status: 403,
      code: 'WALLET_FORBIDDEN',
    })
  })

  it('accepts a one-off wallet, keyed by network and address, without saving it', async () => {
    identity.loginAs('a')
    await add('nft_001', 'nft_001-1of10', 1)

    const result = await quote({ wallet: { kind: 'oneOff', wallet: oneOff } })

    expect(result).toMatchObject({
      walletId: null,
      walletKey: `oneoff:ethereum:${oneOff.address}`,
      isPurchasable: true,
    })
    expect(Object.keys(app.db.read().wallets)).toHaveLength(3)
  })

  it('validates a one-off wallet like WAL-2 with dotted fieldErrors paths', async () => {
    identity.loginAs('a')

    await expect(
      quote({ wallet: { kind: 'oneOff', wallet: { ...oneOff, address: 'curto', ensName: 'x' } } }),
    ).rejects.toMatchObject({
      status: 400,
      code: 'VALIDATION_ERROR',
      fieldErrors: {
        'wallet.wallet.address': [{ code: 'ADDRESS_INVALID' }],
        'wallet.wallet.ensName': [{ code: 'ENS_INVALID' }],
      },
    })
    await expect(
      quote({ wallet: { kind: 'oneOff', wallet: { ...oneOff, referralCode: 'NAOEXISTE' } } }),
    ).rejects.toMatchObject({
      fieldErrors: { 'wallet.wallet.referralCode': [{ code: 'REFERRAL_CODE_INVALID' }] },
    })
  })

  it('rejects an invalid network in the body', async () => {
    identity.asGuest()

    await expect(quote({ network: 'bitcoin' })).rejects.toMatchObject({
      status: 400,
      fieldErrors: { network: [{ code: 'INVALID_FORMAT' }] },
    })
  })

  it('applies the cart coupon; the seeded ethereum line clashes with the solana wallet of B', async () => {
    identity.loginAs('b')
    await request(CartSchema, { method: 'PUT', url: '/cart/coupon', data: { code: 'KURIO10' } })

    const result = await quote({ wallet: { kind: 'saved', walletId: 'wal_b_primary' } })

    expect(result.network).toBe('solana')
    expect(result.lines[0]?.issues[0]).toMatchObject({ code: 'CHAIN_MISMATCH', target: 'line' })
    expect(result.coupon).toMatchObject({ code: 'KURIO10', status: 'applied' })
    expect(result.isPurchasable).toBe(false)
  })

  it('slow scenario delays the quote but not the mutation routes', async () => {
    app.control.setScenarios(['slow'])
    identity.asGuest()

    expect(app.scenarios.latencyFor({ method: 'POST', routeId: 'QUOTE-1' })).toBe(2700)
    expect((await quote()).lines).toEqual([])
  })
})
