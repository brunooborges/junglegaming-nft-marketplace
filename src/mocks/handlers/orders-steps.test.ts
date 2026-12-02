import { afterEach, describe, expect, it, vi } from 'vitest'
import { QuoteSchema, WalletConnectionSchema, type Quote } from '@/contracts'
import { request, requestNoContent } from '@/lib/http/client'
import { collector, addItem, prepare, orderBody, post, atTime } from '@/mocks/test/orders-kit'
import { setupMockServer } from '@/mocks/test/server'

const { app, identity } = setupMockServer()

afterEach(() => {
  vi.useRealTimers()
  app.options.latency = 'none'
})

describe('POST /orders: steps 4 to 11', () => {
  it('validates the body and the seeded referral code (step 4)', async () => {
    identity.loginAs('a')
    const setup = await prepare()

    await expect(
      post(orderBody(setup, { collector: { ...collector, ensName: 'ana.com' } })),
    ).rejects.toMatchObject({
      status: 400,
      code: 'VALIDATION_ERROR',
      fieldErrors: { 'collector.ensName': [{ code: 'ENS_INVALID' }] },
    })
    await expect(
      post(orderBody(setup, { collector: { ...collector, referralCode: 'NAOEXISTE' } })),
    ).rejects.toMatchObject({
      fieldErrors: { 'collector.referralCode': [{ code: 'REFERRAL_CODE_INVALID' }] },
    })
  })

  it('answers 404 WALLET_NOT_FOUND and 403 WALLET_FORBIDDEN (step 5)', async () => {
    identity.loginAs('a')
    const setup = await prepare()

    await expect(
      post(orderBody(setup, { wallet: { kind: 'saved', walletId: 'wal_zzz' } })),
    ).rejects.toMatchObject({
      status: 404,
      code: 'WALLET_NOT_FOUND',
    })
    await expect(
      post(orderBody(setup, { wallet: { kind: 'saved', walletId: 'wal_b_primary' } })),
    ).rejects.toMatchObject({
      status: 403,
      code: 'WALLET_FORBIDDEN',
    })
  })

  it('answers the quote errors (step 6)', async () => {
    identity.loginAs('a')
    const setup = await prepare()
    await expect(post(orderBody(setup, { quoteId: 'qt_nope' }))).rejects.toMatchObject({
      status: 404,
      code: 'QUOTE_NOT_FOUND',
    })
    await expect(post(orderBody(setup, { network: 'polygon' }))).rejects.toMatchObject({
      status: 400,
      code: 'QUOTE_PARAMS_MISMATCH',
    })
    await expect(
      post(orderBody(setup, { wallet: { kind: 'saved', walletId: 'wal_a_secondary' } })),
    ).rejects.toMatchObject({ code: 'QUOTE_PARAMS_MISMATCH' })

    identity.loginAs('b')
    await expect(
      post(orderBody(setup, { wallet: { kind: 'saved', walletId: 'wal_b_primary' } })),
    ).rejects.toMatchObject({
      status: 403,
      code: 'QUOTE_FORBIDDEN',
    })
  })

  it('answers the connection errors (step 7)', async () => {
    identity.loginAs('a')
    const setup = await prepare()
    await expect(post(orderBody(setup, { connectionId: 'wc_nope' }))).rejects.toMatchObject({
      status: 404,
      code: 'CONNECTION_NOT_FOUND',
    })

    await requestNoContent({ method: 'DELETE', url: `/wallet-connections/${setup.connection.id}` })
    await expect(post(orderBody(setup))).rejects.toMatchObject({
      status: 409,
      code: 'WALLET_DISCONNECTED',
    })
  })

  it('answers 409 WALLET_DISCONNECTED after a provider drop and accepts the same key after reconnecting', async () => {
    identity.loginAs('a')
    const setup = await prepare()
    await requestNoContent({
      method: 'POST',
      url: `/__mock/wallet-connections/${setup.connection.id}/disconnect`,
    })
    await expect(post(orderBody(setup))).rejects.toMatchObject({ code: 'WALLET_DISCONNECTED' })

    const reconnect = await request(WalletConnectionSchema, {
      method: 'POST',
      url: '/wallet-connections',
      data: { wallet: setup.wallet },
    })

    expect((await post(orderBody(setup, { connectionId: reconnect.id }))).status).toBe(201)
  })

  it('answers 409 QUOTE_EXPIRED after the 5 minute TTL (step 8)', async () => {
    identity.loginAs('a')
    const setup = await prepare()
    atTime(5 * 60_000 + 1)

    await expect(post(orderBody(setup))).rejects.toMatchObject({
      status: 409,
      code: 'QUOTE_EXPIRED',
    })
  })

  it('answers 409 CHAIN_MISMATCH with typed details (step 9, D1)', async () => {
    identity.loginAs('a')
    await addItem('nft_001-1of10')
    const wallet = { kind: 'saved', walletId: 'wal_a_secondary' }
    const connection = await request(WalletConnectionSchema, {
      method: 'POST',
      url: '/wallet-connections',
      data: { wallet },
    })
    const quote = await request(QuoteSchema, {
      method: 'POST',
      url: '/quotes',
      data: { wallet, network: 'ethereum' },
    })

    await expect(
      post({
        quoteId: quote.id,
        wallet,
        connectionId: connection.id,
        network: 'ethereum',
        collector,
      }),
    ).rejects.toMatchObject({
      status: 409,
      code: 'CHAIN_MISMATCH',
      details: { network: 'ethereum', walletNetwork: 'polygon', itemIds: [] },
    })
  })

  it('answers 409 QUOTE_STALE with the new quote and the changes when the price moved (step 10)', async () => {
    identity.loginAs('a')
    const setup = await prepare()
    app.control.patchNft('nft_001', { editions: [{ id: 'nft_001-1of10', price: '2.00' }] })

    const error = await post(orderBody(setup)).catch(
      (e: unknown) => e as { code: string; details: { quote: Quote; changes: unknown[] } },
    )

    expect(error).toMatchObject({ status: 409, code: 'QUOTE_STALE' })
    const { quote, changes } = (error as { details: { quote: Quote; changes: unknown[] } }).details
    expect(quote.id).not.toBe(setup.quote.id)
    expect(quote.subtotal).toBe('2')
    expect(changes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ field: 'unitPrice', from: '1.25', to: '2.00' }),
      ]),
    )
    expect(app.db.read().quotes[quote.id]).toBeDefined()
    expect(Object.keys(app.db.read().orders)).toEqual(['ord_a_0001'])
    expect((await post({ ...orderBody(setup), quoteId: quote.id })).status).toBe(201)
  })

  it('answers 409 QUOTE_NOT_PURCHASABLE with the blocking issues (step 11)', async () => {
    identity.loginAs('a')
    await addItem('nft_001-1of10')
    app.control.patchNft('nft_001', { editions: [{ id: 'nft_001-1of10', available: 0 }] })
    const wallet = { kind: 'saved', walletId: 'wal_a_primary' }
    const connection = await request(WalletConnectionSchema, {
      method: 'POST',
      url: '/wallet-connections',
      data: { wallet },
    })
    const quote = await request(QuoteSchema, { method: 'POST', url: '/quotes', data: { wallet } })

    await expect(
      post({
        quoteId: quote.id,
        wallet,
        connectionId: connection.id,
        network: 'ethereum',
        collector,
      }),
    ).rejects.toMatchObject({
      status: 409,
      code: 'QUOTE_NOT_PURCHASABLE',
      details: {
        issues: [expect.objectContaining({ code: 'OUT_OF_STOCK', severity: 'blocking' })],
      },
    })
  })
})
