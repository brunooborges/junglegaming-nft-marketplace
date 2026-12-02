import { existsSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { NftDetailSchema, OrderSchema, WalletSchema, isValidWalletAddress } from '@/contracts'
import { sha256Hex } from '@/lib/hash'
import { compare, parse } from '@/lib/money'
import { derivePasswordHash } from '@/mocks/auth/password'
import {
  editionStatus,
  editionView,
  isNewListing,
  listingPrice,
  nftStatus,
  totalAvailable,
} from '@/mocks/domain/editions'
import { txHashFor } from '@/mocks/domain/receipt'
import type { NftRecord } from '@/mocks/db/types'
import { COLLECTIONS } from './collections'
import {
  COUPON_SEEDS,
  PUBLIC_FIXTURES,
  SEED_EPOCH,
  SEED_PASSWORDS,
  SEED_VERSION,
  ORD_A_TX_HASH,
} from './constants'
import { buildSeed, serializeState } from './index'
import { must } from '@/mocks/util/must'

const seed = buildSeed()
const nfts = Object.values(seed.nfts)

/** Sobe a versão da seed junto: o hash fixado abaixo trava mudanças acidentais de dados. */
const PINNED_SEED_SHA256 = 'ddfc87212cd6489901ff2b9ab37be62890af88f05cd8d7f992e31e6eb82c35b4'

function toDetail(nft: NftRecord): unknown {
  return {
    id: nft.id,
    name: nft.name,
    creator: nft.creator,
    collection: {
      slug: nft.collectionSlug,
      name: COLLECTIONS.find((c) => c.slug === nft.collectionSlug)?.name,
    },
    chain: nft.chain,
    image: nft.images[0],
    price: listingPrice(nft),
    currency: 'ETH',
    status: nftStatus(nft),
    totalAvailable: totalAvailable(nft),
    isNew: isNewListing(nft),
    trendingScore: nft.trendingScore,
    listedAt: nft.listedAt,
    version: nft.version,
    description: nft.description,
    images: nft.images,
    tokenId: nft.tokenId,
    contractAddress: nft.contractAddress,
    attributes: nft.attributes,
    rating: nft.rating,
    editions: nft.editions.map(editionView),
  }
}

describe('buildSeed determinism', () => {
  it('serializes identically on every call', () => {
    expect(serializeState(buildSeed())).toBe(serializeState(buildSeed()))
  })

  it('matches the pinned digest (bump SEED_VERSION and re-pin when the seed changes)', async () => {
    expect(SEED_VERSION).toBe(2)
    expect(await sha256Hex(serializeState(seed))).toBe(PINNED_SEED_SHA256)
  })

  it('does not depend on the wall clock', () => {
    const original = Date.now
    Date.now = () => 0
    try {
      expect(serializeState(buildSeed())).toBe(serializeState(seed))
    } finally {
      Date.now = original
    }
  })
})

describe('seed catalog invariants', () => {
  it('has 64 NFTs numbered nft_001..nft_064', () => {
    expect(nfts).toHaveLength(64)
    expect(nfts.map((nft) => nft.id)).toEqual(
      Array.from({ length: 64 }, (_, i) => `nft_${String(i + 1).padStart(3, '0')}`),
    )
  })

  it('matches the Figma collection counts (9 collections) and chain counts', () => {
    for (const collection of COLLECTIONS) {
      expect(nfts.filter((nft) => nft.collectionSlug === collection.slug)).toHaveLength(
        collection.count,
      )
    }
    expect(COLLECTIONS).toHaveLength(9)
    const count = (chain: string) => nfts.filter((nft) => nft.chain === chain).length
    expect([count('ethereum'), count('polygon'), count('solana')]).toEqual([30, 20, 14])
  })

  it('gives every NFT four ordered editions with the contract limits and 4-decimal prices', () => {
    for (const nft of nfts) {
      expect(nft.editions.map((e) => e.label)).toEqual(['1/1', '1/10', '1/50', 'ABERTA'])
      expect(nft.editions.map((e) => e.supply)).toEqual([1, 10, 50, 1000])
      expect(nft.editions.map((e) => e.maxPerOrder)).toEqual([1, 5, 10, 20])
      for (const edition of nft.editions) {
        expect(edition.available).toBeLessThanOrEqual(edition.supply)
        expect(edition.price === null).toBe(edition.unavailableReason !== null)
        if (edition.price !== null) {
          expect(edition.price).toMatch(/^\d+\.\d{2,4}$|^\d+\.\d$/)
          expect(compare(parse(edition.price), parse('0.02'))).toBeGreaterThanOrEqual(0)
        }
      }
    }
  })

  it('keeps listing prices within 0.02..12.30 and hits both bounds exactly', () => {
    const prices = nfts.map((nft) => parse(listingPrice(nft)))
    expect(prices.every((p) => p >= parse('0.02') && p <= parse('12.30'))).toBe(true)
    expect(prices.some((p) => p === parse('0.02'))).toBe(true)
    expect(prices.some((p) => p === parse('12.30'))).toBe(true)
  })

  it('has some unavailable editions and some sold-out NFTs', () => {
    const unavailable = nfts
      .flatMap((n) => n.editions)
      .filter((e) => editionStatus(e) === 'unavailable')
    expect(unavailable.length).toBeGreaterThanOrEqual(3)
    expect(nfts.filter((n) => nftStatus(n) === 'sold_out').length).toBeGreaterThanOrEqual(3)
  })

  it('has new and trending listings consistent with the tab rules', () => {
    const fresh = nfts.filter(isNewListing)
    const trending = nfts.filter((n) => n.trendingScore >= 70)
    expect(fresh.length).toBeGreaterThanOrEqual(6)
    expect(trending.length).toBeGreaterThanOrEqual(10)
    expect(nfts.every((n) => n.trendingScore >= 0 && n.trendingScore <= 100)).toBe(true)
    const epoch = Date.parse(SEED_EPOCH)
    expect(nfts.every((n) => Date.parse(n.listedAt) <= epoch)).toBe(true)
  })

  it('has about a dozen creators, unique names and 1-3 gallery images with pt-BR alt text', () => {
    expect(new Set(nfts.map((n) => n.creator.handle)).size).toBeGreaterThanOrEqual(10)
    expect(new Set(nfts.map((n) => n.name)).size).toBe(64)
    for (const nft of nfts) {
      expect(nft.images.length).toBeGreaterThanOrEqual(1)
      expect(nft.images.length).toBeLessThanOrEqual(3)
      expect(nft.images[0]?.src).toMatch(/^\/images\/nfts\/art-\d{2}\.webp$/)
      expect(nft.attributes.length).toBeGreaterThanOrEqual(2)
      expect(nft.contractAddress).toMatch(/^0x[0-9a-f]{40}$/)
    }
  })

  it('cycles over the four artworks that exist in public/ (S8-q), no broken image path', () => {
    const sources = new Set(nfts.flatMap((n) => n.images.map((image) => image.src)))
    expect([...sources].sort()).toEqual([
      '/images/nfts/art-01.webp',
      '/images/nfts/art-02.webp',
      '/images/nfts/art-03.webp',
      '/images/nfts/art-04.webp',
    ])
    for (const src of sources) {
      expect(existsSync(path.join(process.cwd(), 'public', src))).toBe(true)
    }
  })

  it('parses every NFT as a contract NftDetail', () => {
    for (const nft of nfts) NftDetailSchema.parse(toDetail(nft))
  })
})

describe('reference NFTs (docs/contracts.md §8)', () => {
  const ref = (id: string): NftRecord => {
    const nft = seed.nfts[id]
    if (!nft) throw new Error(`missing ${id}`)
    return nft
  }

  it('nft_001: featured ethereum NFT with the four listed prices and rating count 19', () => {
    const nft = ref('nft_001')
    expect(nft.chain).toBe('ethereum')
    expect(nft.editions.map((e) => e.price)).toEqual(['4.20', '1.25', '0.45', '0.08'])
    expect(nft.editions.every((e) => editionStatus(e) === 'available')).toBe(true)
    expect(nft.rating.count).toBe(19)
    expect(listingPrice(nft)).toBe('0.08')
  })

  it('nft_002..nft_008 follow the guaranteed properties', () => {
    expect(editionStatus(must(ref('nft_002').editions[0]))).toBe('sold_out')
    expect(
      ref('nft_002')
        .editions.slice(1)
        .every((e) => editionStatus(e) === 'available'),
    ).toBe(true)
    expect(ref('nft_003').chain).toBe('polygon')
    expect(ref('nft_004').chain).toBe('solana')
    expect(ref('nft_005').editions.every((e) => editionStatus(e) === 'sold_out')).toBe(true)
    expect(nftStatus(ref('nft_005'))).toBe('sold_out')
    expect(ref('nft_006').editions[1]?.available).toBe(2)
    expect(ref('nft_007').editions[2]?.price).toBe('0.1')
    expect(ref('nft_007').editions[3]?.price).toBe('0.2')
    expect(ref('nft_008').chain).toBe('polygon')
    expect(ref('nft_008').editions[0]).toMatchObject({
      price: null,
      unavailableReason: 'NOT_OFFERED',
    })
    expect(seed.nfts.nft_999).toBeUndefined()
  })
})

describe('seed accounts', () => {
  it('has users A and B, favorites newest first, and the seeded cart of B', () => {
    expect(seed.users.usr_a).toMatchObject({ email: 'ana@kurio.test', username: 'anaribeiro' })
    expect(seed.users.usr_b).toMatchObject({ email: 'beatriz@kurio.test' })
    expect(seed.favorites.usr_a?.map((f) => f.nftId)).toEqual(['nft_001', 'nft_003', 'nft_010'])
    expect(seed.favorites.usr_b?.map((f) => f.nftId)).toEqual(['nft_004'])
    expect(seed.carts['user:usr_a']).toBeUndefined()
    expect(seed.carts['user:usr_b']?.items).toMatchObject([
      { editionId: 'nft_006-1of10', quantity: 1 },
    ])
  })

  it('has wallets with addresses valid for their networks', () => {
    const wallets = Object.values(seed.wallets)
    expect(wallets.map((w) => `${w.userId}:${w.role}:${w.network}:${w.walletType}`)).toEqual([
      'usr_a:primary:ethereum:metamask',
      'usr_a:secondary:polygon:walletconnect',
      'usr_b:primary:solana:coinbase',
    ])
    for (const wallet of wallets) {
      expect(isValidWalletAddress(wallet.network, wallet.address)).toBe(true)
      expect(seed.referralCodes).toContain(wallet.referralCode)
      WalletSchema.parse({ ...wallet, userId: undefined })
    }
  })

  it('seeds the coupons and referral codes of the contract', () => {
    expect(COUPON_SEEDS.map((c) => c.code)).toEqual(['KURIO10', 'MINT15', 'EXPIRED20'])
    expect(seed.coupons.MINT15).toMatchObject({
      kind: 'percent',
      value: '15',
      minSubtotal: '1.0',
    })
    expect(Date.parse(seed.coupons.EXPIRED20?.expiresAt ?? '')).toBeLessThan(Date.parse(SEED_EPOCH))
    expect(Date.parse(seed.coupons.KURIO10?.expiresAt ?? '')).toBeGreaterThan(
      Date.parse('2098-12-31'),
    )
    expect(seed.referralCodes).toEqual(['KURIO-2026', 'GREENMINT', 'AMIGO-MINT'])
  })

  it('stores PBKDF2 hashes that verify against the public fixture passwords', async () => {
    for (const key of ['a', 'b'] as const) {
      const fixture = PUBLIC_FIXTURES.users[key]
      const stored = SEED_PASSWORDS[key]
      expect(JSON.stringify(seed)).not.toContain(fixture.password)
      expect(seed.users[fixture.id]?.password).toEqual(stored)
      expect(await derivePasswordHash(fixture.password, stored.salt, stored.iterations)).toBe(
        stored.hash,
      )
    }
  })

  it('seeds the confirmed order ord_a_0001 with a verifiable receipt and consistent totals', async () => {
    const record = seed.orders.ord_a_0001
    expect(record).toBeDefined()
    const order = OrderSchema.parse(record?.order)
    expect(order).toMatchObject({ status: 'confirmed', version: 2, userId: 'usr_a' })
    expect(order.receipt?.txHash).toBe(await txHashFor('ord_a_0001'))
    expect(ORD_A_TX_HASH).toBe(await txHashFor('ord_a_0001'))
    expect(order.receipt?.explorerPath).toBe(`/explorer/tx/${order.receipt?.txHash ?? ''}`)
    // 2 × 0.45 = 0.9; KURIO10 → 0.09; + 0.0042 fee = 0.8142
    expect([order.subtotal, order.discount, order.networkFee, order.total]).toEqual([
      '0.9',
      '0.09',
      '0.0042',
      '0.8142',
    ])
    const edition = seed.nfts.nft_001?.editions[2]
    expect(edition?.available).toBe(48)
  })
})
