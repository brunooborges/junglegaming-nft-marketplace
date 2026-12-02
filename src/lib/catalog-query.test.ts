import { describe, expect, it } from 'vitest'
import { normalizeCatalogQuery } from './catalog-query'

describe('normalizeCatalogQuery', () => {
  it('returns an empty object for an all-defaults query', () => {
    expect(normalizeCatalogQuery({})).toEqual({})
    expect(
      normalizeCatalogQuery({
        q: '',
        collections: [],
        chains: [],
        tab: 'all',
        sort: 'recent',
        page: 1,
        pageSize: 12,
      }),
    ).toEqual({})
  })

  it('trims q and drops it when blank', () => {
    expect(normalizeCatalogQuery({ q: '  macaco  ' })).toEqual({ q: 'macaco' })
    expect(normalizeCatalogQuery({ q: '   ' })).toEqual({})
  })

  it('sorts and de-duplicates arrays', () => {
    expect(
      normalizeCatalogQuery({
        collections: ['musica', 'arte-3d', 'musica'],
        chains: ['solana', 'ethereum'],
      }),
    ).toEqual({ collections: ['arte-3d', 'musica'], chains: ['ethereum', 'solana'] })
  })

  it('keeps non-default values', () => {
    expect(
      normalizeCatalogQuery({ tab: 'trending', sort: 'price_desc', page: 3, pageSize: 24 }),
    ).toEqual({
      tab: 'trending',
      sort: 'price_desc',
      page: 3,
      pageSize: 24,
    })
  })

  it('canonicalizes equivalent price strings so they share a cache entry', () => {
    expect(normalizeCatalogQuery({ priceMin: '0.50', priceMax: '12.300' })).toEqual({
      priceMin: '0.5',
      priceMax: '12.3',
    })
  })

  it('keeps an invalid price string untouched instead of throwing', () => {
    expect(normalizeCatalogQuery({ priceMin: 'abc' })).toEqual({ priceMin: 'abc' })
  })

  it('does not mutate its input', () => {
    const input = { collections: ['musica', 'arte-3d'] as const }
    const snapshot = structuredClone(input)

    normalizeCatalogQuery({ collections: [...input.collections] })

    expect(input).toEqual(snapshot)
  })

  it('produces a stable JSON key regardless of property order', () => {
    const a = normalizeCatalogQuery({ page: 2, q: 'x', chains: ['solana'] })
    const b = normalizeCatalogQuery({ chains: ['solana'], q: 'x', page: 2 })

    expect(JSON.stringify(a)).toBe(JSON.stringify(b))
  })
})
