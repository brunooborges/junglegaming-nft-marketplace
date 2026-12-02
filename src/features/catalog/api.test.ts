import { describe, expect, it } from 'vitest'
import { isApiError } from '@/lib/http/api-error'
import { setupMockServer } from '@/mocks/test/server'
import { fetchFacets, fetchHighlights, fetchNfts } from './api'

const { app } = setupMockServer()

describe('fetchFacets (CAT-1)', () => {
  it('answers the nine collections, the three chains and the price range', async () => {
    const facets = await fetchFacets()

    expect(facets.collections).toHaveLength(9)
    expect(facets.chains.map((chain) => chain.id)).toEqual(['ethereum', 'polygon', 'solana'])
    expect(facets.priceRange).toEqual({ min: '0.02', max: '12.30' })
  })
})

describe('fetchHighlights (CAT-2)', () => {
  it('answers the featured NFT and up to eight items', async () => {
    const highlights = await fetchHighlights()

    expect(highlights.featured?.id).toBe('nft_001')
    expect(highlights.items.length).toBeGreaterThan(0)
    expect(highlights.items.length).toBeLessThanOrEqual(8)
  })

  it('answers no featured NFT when the catalog is empty (catalog-empty)', async () => {
    app.control.reset(['catalog-empty'])

    await expect(fetchHighlights()).resolves.toEqual({ featured: null, items: [] })
  })
})

describe('fetchNfts (CAT-3)', () => {
  it('answers the first page of 12 by default', async () => {
    const page = await fetchNfts({})

    expect(page).toMatchObject({ page: 1, pageSize: 12, total: 64, totalPages: 6 })
    expect(page.items).toHaveLength(12)
  })

  it('sends array filters as repeated parameters, which the server reads with getAll', async () => {
    const page = await fetchNfts({ collections: ['musica', 'arte-3d'], chains: ['ethereum'] })

    expect(page.total).toBeGreaterThan(0)
    expect(page.items.every((nft) => ['musica', 'arte-3d'].includes(nft.collection.slug))).toBe(
      true,
    )
    expect(page.items.every((nft) => nft.chain === 'ethereum')).toBe(true)
  })

  it('applies search, price bounds, tab, sort and page together', async () => {
    const page = await fetchNfts({
      priceMin: '0.5',
      priceMax: '3',
      tab: 'trending',
      sort: 'price_desc',
      page: 1,
    })

    const prices = page.items.map((nft) => Number(nft.price))
    expect(prices.every((price) => price >= 0.5 && price <= 3)).toBe(true)
    expect(prices).toEqual([...prices].sort((a, b) => b - a))
  })

  it('answers a page beyond the last with no items and the real totals', async () => {
    const page = await fetchNfts({ page: 99 })

    expect(page.items).toEqual([])
    expect(page.total).toBe(64)
  })

  it('rejects with the INVALID_QUERY field errors of a 400', async () => {
    const failure = await fetchNfts({ priceMin: '5', priceMax: '1' }).catch(
      (error: unknown) => error,
    )

    expect(isApiError(failure)).toBe(true)
    expect(failure).toMatchObject({
      status: 400,
      code: 'INVALID_QUERY',
      fieldErrors: { priceMin: [{ code: 'OUT_OF_RANGE' }] },
    })
  })

  it('rejects with an aborted ApiError when the signal fires', async () => {
    const controller = new AbortController()
    const pending = fetchNfts({}, controller.signal)
    controller.abort()

    await expect(pending).rejects.toMatchObject({ kind: 'aborted', code: 'ABORTED' })
  })
})
