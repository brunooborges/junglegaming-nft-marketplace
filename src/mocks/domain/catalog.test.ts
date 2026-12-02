import { describe, expect, it } from 'vitest'
import {
  CatalogFacetsSchema,
  CatalogQuerySchema,
  HighlightsSchema,
  NftDetailSchema,
  NftSummarySchema,
  type CatalogQuery,
} from '@/contracts'
import { buildSeed } from '@/mocks/seed'
import { catalogFacets, detailOf, highlightsOf, relatedOf, summaryOf } from './catalog-views'
import { queryCatalog } from './catalog-query'
import { must } from '@/mocks/util/must'

const state = buildSeed()

function run(input: Record<string, unknown> = {}) {
  const query: CatalogQuery = CatalogQuerySchema.parse(input)
  return queryCatalog(state, query)
}

describe('summaryOf / detailOf', () => {
  it('projects a record into a contract NftSummary with derived fields', () => {
    const summary = NftSummarySchema.parse(summaryOf(must(state.nfts.nft_001)))

    expect(summary).toMatchObject({
      id: 'nft_001',
      price: '0.08',
      currency: 'ETH',
      status: 'available',
      isNew: true,
      collection: { slug: 'arte-digital', name: 'Arte Digital' },
    })
    expect(summary.totalAvailable).toBe(1 + 10 + 48 + 1000)
  })

  it('exposes null prices only for unavailable editions in the detail', () => {
    const detail = NftDetailSchema.parse(detailOf(must(state.nfts.nft_008)))

    expect(detail.editions[0]).toMatchObject({
      price: null,
      status: 'unavailable',
      unavailableReason: 'NOT_OFFERED',
    })
    expect(detail.images[0]).toEqual(detail.image)
    expect(detail.editions).toHaveLength(4)
  })

  it('reports sold_out NFTs with their lowest non-null price', () => {
    expect(summaryOf(must(state.nfts.nft_005))).toMatchObject({
      status: 'sold_out',
      totalAvailable: 0,
      price: '0.07',
    })
  })
})

describe('queryCatalog', () => {
  it('paginates 64 NFTs with 12 per page by default, sorted by listing date desc then id', () => {
    const page = run()

    expect(page).toMatchObject({ page: 1, pageSize: 12, total: 64, totalPages: 6 })
    expect(page.items).toHaveLength(12)
    const dates = page.items.map((n) => Date.parse(n.listedAt))
    expect(dates).toEqual([...dates].sort((a, b) => b - a))
  })

  it('returns an empty page with real totals beyond the last page', () => {
    expect(run({ page: '99' })).toMatchObject({ items: [], total: 64, totalPages: 6, page: 99 })
  })

  it('keeps sold-out NFTs listed', () => {
    const all = run({ pageSize: '48' }).items.concat(run({ pageSize: '48', page: '2' }).items)

    expect(all.some((n) => n.status === 'sold_out')).toBe(true)
  })

  it('combines filters with AND and values inside a filter with OR', () => {
    const eth = run({ chains: 'ethereum', pageSize: '48' })
    const both = run({ chains: 'ethereum,polygon', pageSize: '48' })
    const narrowed = run({
      chains: ['ethereum'],
      collections: 'arte-digital,fotografia',
      pageSize: '48',
    })

    expect(eth.total).toBe(30)
    expect(both.total).toBe(50)
    expect(
      narrowed.items.every(
        (n) => n.chain === 'ethereum' && ['arte-digital', 'fotografia'].includes(n.collection.slug),
      ),
    ).toBe(true)
    expect(narrowed.total).toBeGreaterThan(0)
  })

  it('searches name, creator and collection ignoring case and accents', () => {
    expect(run({ q: 'AURORA ciber' }).items.map((n) => n.id)).toEqual(['nft_001'])
    expect(run({ q: 'musica', pageSize: '48' }).total).toBe(7)
    expect(run({ q: 'Música', pageSize: '48' }).total).toBe(7)
    expect(
      run({ q: 'luna ferraz', pageSize: '48' }).items.every(
        (n) => n.creator.name === 'Luna Ferraz',
      ),
    ).toBe(true)
    expect(run({ q: 'zzzz-sem-resultado' })).toMatchObject({ items: [], total: 0, totalPages: 0 })
  })

  it('filters by inclusive price bounds on the listing price', () => {
    const page = run({ priceMin: '0.05', priceMax: '0.08', pageSize: '48' })

    expect(page.total).toBeGreaterThan(0)
    expect(page.items.every((n) => n.price >= '0.05' && n.price <= '0.08')).toBe(true)
    expect(page.items.map((n) => n.id)).toContain('nft_001')
  })

  it('applies the new and trending tabs relative to the seed', () => {
    const fresh = run({ tab: 'new', pageSize: '48' })
    const trending = run({ tab: 'trending', pageSize: '48' })

    expect(fresh.items.every((n) => n.isNew)).toBe(true)
    expect(trending.items.every((n) => n.trendingScore >= 70)).toBe(true)
    expect(fresh.total).toBe(Object.values(state.nfts).filter((n) => summaryOf(n).isNew).length)
  })

  it('sorts by price and popularity with id as the tie-breaker', () => {
    const asc = run({ sort: 'price_asc', pageSize: '48' }).items.map((n) => Number(n.price))
    const desc = run({ sort: 'price_desc', pageSize: '48' }).items.map((n) => Number(n.price))
    const popular = run({ sort: 'popular', pageSize: '48' }).items.map((n) => n.trendingScore)

    expect(asc).toEqual([...asc].sort((a, b) => a - b))
    expect(desc).toEqual([...desc].sort((a, b) => b - a))
    expect(popular).toEqual([...popular].sort((a, b) => b - a))
    expect(run({ sort: 'price_asc' }).items[0]?.price).toBe('0.02')
    expect(run({ sort: 'price_desc' }).items[0]?.price).toBe('12.30')
  })
})

describe('catalogFacets', () => {
  it('returns static global counts and the price range of the listing prices', () => {
    const facets = CatalogFacetsSchema.parse(catalogFacets(state))

    expect(facets.collections).toHaveLength(9)
    expect(facets.collections.reduce((sum, c) => sum + c.count, 0)).toBe(64)
    expect(facets.chains.map((c) => [c.id, c.count])).toEqual([
      ['ethereum', 30],
      ['polygon', 20],
      ['solana', 14],
    ])
    expect(facets.priceRange).toEqual({ min: '0.02', max: '12.30' })
  })
})

describe('highlightsOf', () => {
  it('features nft_001 and lists the top 8 by trending score without the featured one', () => {
    const highlights = HighlightsSchema.parse(highlightsOf(state))

    expect(highlights.featured?.id).toBe('nft_001')
    expect(highlights.items).toHaveLength(8)
    expect(highlights.items.map((n) => n.id)).not.toContain('nft_001')
    const scores = highlights.items.map((n) => n.trendingScore)
    expect(scores).toEqual([...scores].sort((a, b) => b - a))
  })

  it('returns an empty payload when the catalog is empty', () => {
    expect(highlightsOf(state, { empty: true })).toEqual({ featured: null, items: [] })
  })
})

describe('relatedOf', () => {
  it('lists up to 4 NFTs from the same collection first, then the same chain, excluding itself', () => {
    const related = relatedOf(state, 'nft_001') ?? []

    expect(related.length).toBeLessThanOrEqual(4)
    expect(related.map((n) => n.id)).not.toContain('nft_001')
    const sameCollection = related.filter((n) => n.collection.slug === 'arte-digital')
    expect(related.slice(0, sameCollection.length)).toEqual(sameCollection)
    expect(related.length).toBe(4)
  })

  it('returns null for an unknown NFT', () => {
    expect(relatedOf(state, 'nft_999')).toBeNull()
  })
})
