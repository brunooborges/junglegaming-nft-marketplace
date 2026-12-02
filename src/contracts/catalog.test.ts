import { describe, expect, it } from 'vitest'
import {
  CatalogFacetsSchema,
  CatalogQuerySchema,
  EditionSchema,
  HighlightsSchema,
  NftDetailSchema,
  NftListPageSchema,
  NftSummarySchema,
  RelatedNftsSchema,
  type NftSummary,
} from './catalog'

const image = { src: '/images/nfts/nft_001.webp', alt: 'Macaco', width: 640, height: 640 }

const summary: NftSummary = {
  id: 'nft_001',
  name: 'Macaco Neon',
  creator: { name: 'Studio X', handle: '@studiox' },
  collection: { slug: 'arte-digital', name: 'Arte digital' },
  chain: 'ethereum',
  image,
  price: '0.08',
  currency: 'ETH',
  status: 'available',
  totalAvailable: 1061,
  isNew: true,
  trendingScore: 91,
  listedAt: '2026-05-30T10:00:00.000Z',
  version: 1,
}

const edition = {
  id: 'nft_001-1of1',
  nftId: 'nft_001',
  label: '1/1',
  price: '4.20',
  supply: 1,
  available: 1,
  maxPerOrder: 1,
  status: 'available',
  unavailableReason: null,
}

const detail = {
  ...summary,
  description: 'Descrição',
  images: [image],
  tokenId: '1',
  contractAddress: '0x0000000000000000000000000000000000000001',
  attributes: [{ trait: 'Fundo', value: 'Neon' }],
  rating: { average: 4.5, count: 12 },
  editions: [
    edition,
    { ...edition, id: 'nft_001-1of10', label: '1/10', price: '1.25', supply: 10, maxPerOrder: 5 },
    { ...edition, id: 'nft_001-1of50', label: '1/50', price: '0.45', supply: 50, maxPerOrder: 10 },
    {
      ...edition,
      id: 'nft_001-open',
      label: 'ABERTA',
      price: '0.08',
      supply: 1000,
      maxPerOrder: 20,
    },
  ],
}

describe('EditionSchema', () => {
  it('accepts an available edition', () => {
    expect(EditionSchema.safeParse(edition).success).toBe(true)
  })

  it('accepts an unavailable edition with a null price and a reason', () => {
    const unavailable = {
      ...edition,
      price: null,
      status: 'unavailable',
      unavailableReason: 'NOT_OFFERED',
      available: 0,
    }

    expect(EditionSchema.safeParse(unavailable).success).toBe(true)
  })

  it.each([
    ['float price', { price: 4.2 }],
    ['bad label', { label: '1/5' }],
    ['bad status', { status: 'gone' }],
    ['negative available', { available: -1 }],
    ['bad reason', { unavailableReason: 'BROKEN' }],
  ])('rejects %s', (_label, patch) => {
    expect(EditionSchema.safeParse({ ...edition, ...patch }).success).toBe(false)
  })
})

describe('NftSummarySchema', () => {
  it('accepts a valid sample and strips unknown keys', () => {
    const parsed = NftSummarySchema.parse({ ...summary, isFavorite: true })

    expect(parsed).toEqual(summary)
  })

  it.each([
    ['numeric price', { price: 0.08 }],
    ['unknown chain', { chain: 'bitcoin' }],
    ['unknown collection', { collection: { slug: 'x', name: 'X' } }],
    ['non-ETH currency', { currency: 'USD' }],
    ['version 0', { version: 0 }],
    ['bad date', { listedAt: 'yesterday' }],
    ['missing image', { image: undefined }],
  ])('rejects %s', (_label, patch) => {
    expect(NftSummarySchema.safeParse({ ...summary, ...patch }).success).toBe(false)
  })
})

describe('NftDetailSchema', () => {
  it('accepts a detail with the 4 editions', () => {
    expect(NftDetailSchema.safeParse(detail).success).toBe(true)
  })

  it('rejects a detail missing the extra fields', () => {
    expect(NftDetailSchema.safeParse(summary).success).toBe(false)
  })

  it.each([
    ['3 editions', { editions: detail.editions.slice(0, 3) }],
    ['bad rating', { rating: { average: 'high', count: 1 } }],
    ['bad attributes', { attributes: [{ trait: 'x' }] }],
  ])('rejects %s', (_label, patch) => {
    expect(NftDetailSchema.safeParse({ ...detail, ...patch }).success).toBe(false)
  })
})

describe('list-like responses', () => {
  it('accepts a page of summaries and rejects a page with a bad item', () => {
    const page = { items: [summary], page: 1, pageSize: 12, total: 1, totalPages: 1 }

    expect(NftListPageSchema.safeParse(page).success).toBe(true)
    expect(
      NftListPageSchema.safeParse({ ...page, items: [{ ...summary, price: 1 }] }).success,
    ).toBe(false)
  })

  it('accepts null featured with empty lists (catalog-empty scenario)', () => {
    expect(HighlightsSchema.parse({ featured: null, items: [] })).toEqual({
      featured: null,
      items: [],
    })
    expect(HighlightsSchema.safeParse({ items: [] }).success).toBe(false)
  })

  it('caps highlights at 8 items and related at 4', () => {
    const items = (n: number) => Array.from({ length: n }, () => summary)

    expect(HighlightsSchema.safeParse({ featured: summary, items: items(8) }).success).toBe(true)
    expect(HighlightsSchema.safeParse({ featured: summary, items: items(9) }).success).toBe(false)
    expect(RelatedNftsSchema.safeParse({ items: items(4) }).success).toBe(true)
    expect(RelatedNftsSchema.safeParse({ items: items(5) }).success).toBe(false)
  })

  it('validates facets', () => {
    const facets = {
      collections: [{ slug: 'musica', name: 'Música', count: 7 }],
      chains: [{ id: 'solana', name: 'Solana', count: 20 }],
      priceRange: { min: '0.02', max: '12.30' },
    }

    expect(CatalogFacetsSchema.safeParse(facets).success).toBe(true)
    expect(
      CatalogFacetsSchema.safeParse({ ...facets, priceRange: { min: 0.02, max: 12.3 } }).success,
    ).toBe(false)
  })
})

describe('CatalogQuerySchema', () => {
  it('applies defaults to an empty query', () => {
    expect(CatalogQuerySchema.parse({})).toEqual({
      collections: [],
      chains: [],
      tab: 'all',
      sort: 'recent',
      page: 1,
      pageSize: 12,
    })
  })

  it('accepts comma separated and repeated array params', () => {
    const parsed = CatalogQuerySchema.parse({
      collections: 'musica,jogos',
      chains: ['ethereum', 'solana,polygon'],
    })

    expect(parsed.collections).toEqual(['musica', 'jogos'])
    expect(parsed.chains).toEqual(['ethereum', 'solana', 'polygon'])
  })

  it('trims array pieces and drops empty ones', () => {
    const parsed = CatalogQuerySchema.parse({
      collections: ' musica , ,jogos,',
      chains: ['', ' solana ', ','],
    })

    expect(parsed.collections).toEqual(['musica', 'jogos'])
    expect(parsed.chains).toEqual(['solana'])
  })

  it('coerces numeric query-string values and trims q', () => {
    const parsed = CatalogQuerySchema.parse({
      q: '  ape ',
      page: '3',
      pageSize: '24',
      priceMin: '0.5',
    })

    expect(parsed).toMatchObject({ q: 'ape', page: 3, pageSize: 24, priceMin: '0.5' })
  })

  it.each([
    ['page 0', { page: '0' }],
    ['non-numeric page', { page: 'abc' }],
    ['pageSize 49', { pageSize: '49' }],
    ['pageSize 0', { pageSize: '0' }],
    ['q too long', { q: 'x'.repeat(101) }],
    ['unknown sort', { sort: 'cheapest' }],
    ['unknown tab', { tab: 'hot' }],
    ['unknown collection', { collections: 'nope' }],
    ['unknown chain', { chains: 'bitcoin' }],
    ['float price', { priceMin: '1e3' }],
  ])('rejects %s', (_label, query) => {
    expect(CatalogQuerySchema.safeParse(query).success).toBe(false)
  })
})
