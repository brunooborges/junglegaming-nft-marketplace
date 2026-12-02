import { describe, expect, it } from 'vitest'
import {
  CatalogFacetsSchema,
  HighlightsSchema,
  NftDetailSchema,
  NftListPageSchema,
  RelatedNftsSchema,
} from '@/contracts'
import { request } from '@/lib/http/client'
import { setupMockServer } from '@/mocks/test/server'

const { app } = setupMockServer()

describe('GET /nfts (CAT-3)', () => {
  it('returns the first page of 12 of 64 NFTs', async () => {
    const page = await request(NftListPageSchema, { url: '/nfts' })

    expect(page).toMatchObject({ page: 1, pageSize: 12, total: 64, totalPages: 6 })
    expect(page.items).toHaveLength(12)
  })

  it('applies repeated and comma separated filters', async () => {
    const repeated = await request(NftListPageSchema, {
      url: '/nfts?chains=ethereum&chains=polygon&pageSize=48',
    })
    const csv = await request(NftListPageSchema, {
      url: '/nfts?chains=ethereum,polygon&pageSize=48',
    })

    expect(repeated.total).toBe(50)
    expect(csv.total).toBe(50)
  })

  it('rejects an invalid parameter with INVALID_QUERY and per-parameter fieldErrors', async () => {
    await expect(
      request(NftListPageSchema, { url: '/nfts?tab=bogus&pageSize=99' }),
    ).rejects.toMatchObject({
      status: 400,
      code: 'INVALID_QUERY',
      fieldErrors: { tab: [{ code: 'INVALID_FORMAT' }], pageSize: [{ code: 'OUT_OF_RANGE' }] },
    })
  })

  it('rejects priceMin greater than priceMax', async () => {
    await expect(
      request(NftListPageSchema, { url: '/nfts?priceMin=2&priceMax=1' }),
    ).rejects.toMatchObject({
      status: 400,
      code: 'INVALID_QUERY',
      fieldErrors: { priceMin: [{ code: 'OUT_OF_RANGE' }] },
    })
  })

  it('returns an empty page beyond the last page', async () => {
    const page = await request(NftListPageSchema, { url: '/nfts?page=99' })

    expect(page.items).toEqual([])
    expect(page.total).toBe(64)
  })

  it('is empty under catalog-empty but keeps the facets', async () => {
    app.control.setScenarios(['catalog-empty'])

    const page = await request(NftListPageSchema, { url: '/nfts' })
    const facets = await request(CatalogFacetsSchema, { url: '/catalog/facets' })

    expect(page).toMatchObject({ items: [], total: 0, totalPages: 0 })
    expect(facets.collections.reduce((sum, c) => sum + c.count, 0)).toBe(64)
  })
})

describe('other catalog endpoints', () => {
  it('serves facets (CAT-1) and highlights (CAT-2)', async () => {
    const facets = await request(CatalogFacetsSchema, { url: '/catalog/facets' })
    const highlights = await request(HighlightsSchema, { url: '/highlights' })

    expect(facets.priceRange).toEqual({ min: '0.02', max: '12.30' })
    expect(highlights.featured?.id).toBe('nft_001')
    expect(highlights.items).toHaveLength(8)
  })

  it('returns null featured under catalog-empty', async () => {
    app.control.setScenarios(['catalog-empty'])

    expect(await request(HighlightsSchema, { url: '/highlights' })).toEqual({
      featured: null,
      items: [],
    })
  })

  it('serves the NFT detail (CAT-4) with the four editions', async () => {
    const detail = await request(NftDetailSchema, { url: '/nfts/nft_001' })

    expect(detail.editions.map((edition) => edition.price)).toEqual([
      '4.20',
      '1.25',
      '0.45',
      '0.08',
    ])
  })

  it('answers 404 NFT_NOT_FOUND for nft_999 on detail and related', async () => {
    await expect(request(NftDetailSchema, { url: '/nfts/nft_999' })).rejects.toMatchObject({
      status: 404,
      code: 'NFT_NOT_FOUND',
    })
    await expect(
      request(RelatedNftsSchema, { url: '/nfts/nft_999/related' }),
    ).rejects.toMatchObject({
      status: 404,
      code: 'NFT_NOT_FOUND',
    })
  })

  it('lists up to 4 related NFTs (CAT-5)', async () => {
    const related = await request(RelatedNftsSchema, { url: '/nfts/nft_001/related' })

    expect(related.items).toHaveLength(4)
  })

  it('answers unknown API routes with the NOT_FOUND envelope', async () => {
    await expect(request(NftDetailSchema, { url: '/nao-existe' })).rejects.toMatchObject({
      status: 404,
      code: 'NOT_FOUND',
    })
  })

  it('echoes the request id sent by the client', async () => {
    await expect(
      request(NftDetailSchema, { url: '/nfts/nft_999', headers: { 'X-Request-Id': 'req-abc' } }),
    ).rejects.toMatchObject({ requestId: 'req-abc' })
  })
})
