import { describe, expect, it } from 'vitest'
import { qk } from './query-keys'

describe('qk (ARCHITECTURE §6)', () => {
  it('builds public keys', () => {
    expect(qk.session()).toEqual(['session'])
    expect(qk.catalog.facets()).toEqual(['catalog', 'facets'])
    expect(qk.catalog.highlights()).toEqual(['catalog', 'highlights'])
    expect(qk.catalog.lists()).toEqual(['catalog', 'list'])
    expect(qk.nft.all()).toEqual(['nft'])
    expect(qk.nft.detail('nft_001')).toEqual(['nft', 'nft_001'])
    expect(qk.nft.related('nft_001')).toEqual(['nft', 'nft_001', 'related'])
  })

  it('keys the catalog list by the normalized query', () => {
    expect(qk.catalog.list({})).toEqual(['catalog', 'list', {}])
    expect(
      qk.catalog.list({
        q: '  ape ',
        collections: ['jogos', 'arte-3d', 'jogos'],
        page: 1,
        tab: 'all',
      }),
    ).toEqual(['catalog', 'list', { q: 'ape', collections: ['arte-3d', 'jogos'] }])
  })

  it('gives equivalent catalog queries the same key', () => {
    const a = qk.catalog.list({ chains: ['solana', 'ethereum'], sort: 'recent', page: 2 })
    const b = qk.catalog.list({ page: 2, chains: ['ethereum', 'solana', 'ethereum'] })

    expect(a).toEqual(b)
  })

  it('scopes every private key under ["user", userId]', () => {
    expect(qk.favorites('usr_a')).toEqual(['user', 'usr_a', 'favorites'])
    expect(qk.orders.detail('usr_a', 'ord_1')).toEqual(['user', 'usr_a', 'orders', 'ord_1'])
    expect(qk.orders.list('usr_a', { status: 'pending' })).toEqual([
      'user',
      'usr_a',
      'orders',
      { status: 'pending', txHash: undefined },
    ])
    expect(qk.profile('usr_a')).toEqual(['user', 'usr_a', 'profile'])
    expect(qk.wallets('usr_a')).toEqual(['user', 'usr_a', 'wallets'])
    expect(qk.walletConnection('usr_a', 'wc_1')).toEqual([
      'user',
      'usr_a',
      'wallet-connection',
      'wc_1',
    ])
  })

  it('exposes the user scope prefix used to drop all private data on logout', () => {
    const prefix = qk.userScope('usr_a')

    expect(prefix).toEqual(['user', 'usr_a'])
    for (const key of [
      qk.favorites('usr_a'),
      qk.cart(qk.owner.user('usr_a')),
      qk.orders.detail('usr_a', 'o'),
      qk.profile('usr_a'),
      qk.wallets('usr_a'),
    ]) {
      expect(key.slice(0, 2)).toEqual(prefix)
    }
  })

  it('never lets two users share a key', () => {
    expect(qk.favorites('usr_a')).not.toEqual(qk.favorites('usr_b'))
    expect(qk.cart(qk.owner.user('usr_a'))).not.toEqual(qk.cart(qk.owner.user('usr_b')))
  })

  it('builds owner-scoped cart and quote keys for users and guests', () => {
    const user = qk.owner.user('usr_a')
    const guest = qk.owner.guest('g-1')

    expect(user).toEqual(['user', 'usr_a'])
    expect(guest).toEqual(['guest', 'g-1'])
    expect(qk.cart(user)).toEqual(['user', 'usr_a', 'cart'])
    expect(qk.cart(guest)).toEqual(['guest', 'g-1', 'cart'])
    expect(qk.quote(guest, { cartVersion: 3, network: 'polygon', walletId: null })).toEqual([
      'guest',
      'g-1',
      'quote',
      { cartVersion: 3, network: 'polygon', walletId: null },
    ])
  })

  it('changes the quote key when cartVersion, network or walletId change', () => {
    const owner = qk.owner.user('usr_a')
    const base = { cartVersion: 1, network: 'ethereum', walletId: 'wal_1' } as const

    const keys = [
      qk.quote(owner, base),
      qk.quote(owner, { ...base, cartVersion: 2 }),
      qk.quote(owner, { ...base, network: 'solana' }),
      qk.quote(owner, { ...base, walletId: 'wal_2' }),
    ].map((key) => JSON.stringify(key))

    expect(new Set(keys).size).toBe(4)
  })

  it('drops extra fields from the quote params so they cannot leak into the key', () => {
    const owner = qk.owner.user('usr_a')
    const params = { cartVersion: 1, network: null, walletId: null, junk: 'x' }

    expect(qk.quote(owner, params)[3]).toEqual({ cartVersion: 1, network: null, walletId: null })
  })
  it('separates one-off wallets of the same network by walletKey (S12)', () => {
    const owner = qk.owner.user('usr_a')
    const base = { cartVersion: 1, network: 'ethereum', walletId: null } as const

    expect(JSON.stringify(qk.quote(owner, { ...base, walletKey: 'oneoff:ethereum:0xa' }))).not.toBe(
      JSON.stringify(qk.quote(owner, { ...base, walletKey: 'oneoff:ethereum:0xb' })),
    )
    expect(qk.quote(owner, base)[3]).toEqual(base)
  })
})
