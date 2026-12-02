import { describe, expect, it } from 'vitest'
import { quoteKeyParams, quoteRequestBody, type QuoteTarget } from './quote-target'

const oneOff: QuoteTarget = {
  network: 'polygon',
  wallet: {
    kind: 'oneOff',
    wallet: {
      displayName: 'Ana',
      nickname: 'Avulsa',
      network: 'polygon',
      profileName: 'Ana R.',
      address: '0xc7b421082a60bbf441f9229e305ce5814c05e5e2',
      secondaryEnsOrAddress: null,
      walletType: 'metamask',
      referralCode: 'KURIO-2026',
      email: 'ana@kurio.test',
      ensName: 'ana.eth',
    },
  },
}

describe('quoteRequestBody', () => {
  it('is an empty body for the cart page (no wallet, no network)', () => {
    expect(quoteRequestBody({})).toEqual({})
  })

  it('carries only the fields that are set', () => {
    expect(quoteRequestBody({ network: 'solana' })).toEqual({ network: 'solana' })
    expect(quoteRequestBody({ wallet: { kind: 'saved', walletId: 'wal_a_primary' } })).toEqual({
      wallet: { kind: 'saved', walletId: 'wal_a_primary' },
    })
  })
})

describe('quoteKeyParams', () => {
  it('keys the cart page quote by cart version only', () => {
    expect(quoteKeyParams(4, {})).toEqual({ cartVersion: 4, network: null, walletId: null })
  })

  it('uses the saved wallet id and the explicit network', () => {
    expect(
      quoteKeyParams(2, { network: 'ethereum', wallet: { kind: 'saved', walletId: 'wal_1' } }),
    ).toEqual({ cartVersion: 2, network: 'ethereum', walletId: 'wal_1' })
  })

  it('separates one-off wallets by their key (network + address) and falls back to the wallet network', () => {
    const params = quoteKeyParams(1, { wallet: oneOff.wallet })
    expect(params).toEqual({
      cartVersion: 1,
      network: 'polygon',
      walletId: null,
      walletKey: 'oneoff:polygon:0xc7b421082a60bbf441f9229e305ce5814c05e5e2',
    })
  })
})
