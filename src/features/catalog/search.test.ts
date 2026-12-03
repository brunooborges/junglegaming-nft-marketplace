import { defaultParseSearch, defaultStringifySearch } from '@tanstack/react-router'
import { describe, expect, it } from 'vitest'
import { qk } from '@/lib/query-keys'
import {
  applyPatch,
  countSheetFilters,
  hasActiveFilters,
  parseCatalogSearch,
  toCatalogQuery,
  toggleValue,
  type CatalogSearch,
} from './search'

describe('parseCatalogSearch', () => {
  it('turns an empty or garbage input into the default (empty) search', () => {
    expect(parseCatalogSearch({})).toEqual({})
    expect(
      parseCatalogSearch({
        q: { nested: true },
        collections: 42,
        chains: null,
        tab: 'bogus',
        sort: ['recent'],
        page: 'abc',
        priceMin: 'x',
        priceMax: {},
      }),
    ).toEqual({})
  })

  it('strips unknown keys, including the mock scenario selector', () => {
    expect(parseCatalogSearch({ scenario: 'slow', utm_source: 'x', q: 'ape' })).toEqual({
      q: 'ape',
    })
  })

  it('accepts a single string, a CSV string and an array for the list filters', () => {
    expect(parseCatalogSearch({ collections: 'arte-digital' })).toEqual({
      collections: ['arte-digital'],
    })
    expect(parseCatalogSearch({ collections: 'musica,arte-3d' })).toEqual({
      collections: ['arte-3d', 'musica'],
    })
    expect(parseCatalogSearch({ collections: ['jogos', 'jogos', 'fotografia'] })).toEqual({
      collections: ['fotografia', 'jogos'],
    })
    expect(parseCatalogSearch({ chains: 'polygon' })).toEqual({ chains: ['polygon'] })
    expect(parseCatalogSearch({ chains: ['solana', 'ethereum'] })).toEqual({
      chains: ['ethereum', 'solana'],
    })
  })

  it('drops invalid list items one by one and keeps the valid ones', () => {
    expect(parseCatalogSearch({ collections: ['musica', 'nao-existe', 7, ''] })).toEqual({
      collections: ['musica'],
    })
    expect(parseCatalogSearch({ chains: 'bitcoin' })).toEqual({})
  })

  it('converts numbers produced by the JSON search parser into strings', () => {
    expect(parseCatalogSearch({ q: 123 })).toEqual({ q: '123' })
    expect(parseCatalogSearch({ priceMin: 0.5, priceMax: 2 })).toEqual({
      priceMin: '0.5',
      priceMax: '2',
    })
  })

  it('trims q, drops a blank q and caps it at 100 characters', () => {
    expect(parseCatalogSearch({ q: '  ape  ' })).toEqual({ q: 'ape' })
    expect(parseCatalogSearch({ q: '   ' })).toEqual({})
    expect(parseCatalogSearch({ q: 'a'.repeat(150) })).toEqual({ q: 'a'.repeat(100) })
  })

  it('swaps priceMin and priceMax when they come reversed', () => {
    expect(parseCatalogSearch({ priceMin: '5', priceMax: '1.5' })).toEqual({
      priceMin: '1.5',
      priceMax: '5',
    })
  })

  it('canonicalizes decimal strings and rejects malformed ones', () => {
    expect(parseCatalogSearch({ priceMin: '1.50' })).toEqual({ priceMin: '1.5' })
    expect(parseCatalogSearch({ priceMin: '-1', priceMax: '1e3' })).toEqual({})
  })

  it('keeps valid tab and sort and drops the defaults', () => {
    expect(parseCatalogSearch({ tab: 'trending', sort: 'price_desc' })).toEqual({
      tab: 'trending',
      sort: 'price_desc',
    })
    expect(parseCatalogSearch({ tab: 'all', sort: 'recent' })).toEqual({})
  })

  it('coerces the page to a positive integer', () => {
    expect(parseCatalogSearch({ page: 3 })).toEqual({ page: 3 })
    expect(parseCatalogSearch({ page: '4' })).toEqual({ page: 4 })
    expect(parseCatalogSearch({ page: 0 })).toEqual({})
    expect(parseCatalogSearch({ page: -2 })).toEqual({})
    expect(parseCatalogSearch({ page: 2.5 })).toEqual({})
    expect(parseCatalogSearch({ page: 1 })).toEqual({})
  })

  it('does not expose pageSize (it is not part of the URL)', () => {
    expect(parseCatalogSearch({ pageSize: 48 })).toEqual({})
  })

  it('is idempotent: parsing its own output changes nothing', () => {
    const once = parseCatalogSearch({
      q: ' ape ',
      collections: 'musica,arte-3d',
      priceMin: '5',
      priceMax: '1',
      sort: 'popular',
      page: '2',
    })
    expect(parseCatalogSearch({ ...once })).toEqual(once)
  })
})

describe('toCatalogQuery', () => {
  it('maps the search to the API query (defaults are omitted by the contract)', () => {
    expect(toCatalogQuery({ q: 'ape', collections: ['musica'], page: 2 })).toEqual({
      q: 'ape',
      collections: ['musica'],
      page: 2,
    })
  })

  it('yields the same query key for equivalent searches', () => {
    const a = parseCatalogSearch({ collections: 'musica,arte-3d', q: ' x ' })
    const b = parseCatalogSearch({ collections: ['arte-3d', 'musica'], q: 'x', page: 1 })
    expect(qk.catalog.list(toCatalogQuery(a))).toEqual(qk.catalog.list(toCatalogQuery(b)))
  })
})

describe('toggleValue', () => {
  it('adds a missing value and removes a present one without mutating the input', () => {
    const list = ['a'] as const
    expect(toggleValue(list, 'b')).toEqual(['a', 'b'])
    expect(toggleValue(['a', 'b'], 'a')).toEqual(['b'])
    expect(toggleValue(undefined, 'a')).toEqual(['a'])
    expect(list).toEqual(['a'])
  })
})

describe('applyPatch', () => {
  const base: CatalogSearch = { q: 'ape', collections: ['musica'], sort: 'popular', page: 3 }

  it('resets the page on any filter, tab, sort or query change', () => {
    expect(applyPatch(base, { q: 'gorila' })).not.toHaveProperty('page')
    expect(applyPatch(base, { collections: ['jogos'] })).not.toHaveProperty('page')
    expect(applyPatch(base, { chains: ['polygon'] })).not.toHaveProperty('page')
    expect(applyPatch(base, { tab: 'new' })).not.toHaveProperty('page')
    expect(applyPatch(base, { sort: 'price_asc' })).not.toHaveProperty('page')
    expect(applyPatch(base, { priceMin: '1', priceMax: '2' })).not.toHaveProperty('page')
  })

  it('keeps the page only when the patch sets it', () => {
    expect(applyPatch(base, { page: 5 }).page).toBe(5)
    expect(applyPatch(base, { page: 1 })).not.toHaveProperty('page')
  })

  it('clears a field with undefined and normalizes the result', () => {
    expect(applyPatch(base, { q: undefined, collections: [] })).toEqual({ sort: 'popular' })
    expect(applyPatch(base, { sort: 'recent' })).toEqual({ q: 'ape', collections: ['musica'] })
  })

  it('does not mutate the original search', () => {
    const frozen = Object.freeze({ ...base })
    applyPatch(frozen, { q: 'x' })
    expect(frozen).toEqual(base)
  })
})

describe('hasActiveFilters', () => {
  it('is false for the default search, tab and sort alone', () => {
    expect(hasActiveFilters({})).toBe(false)
    expect(hasActiveFilters({ tab: 'new', sort: 'popular', page: 2 })).toBe(false)
  })

  it('is true for q, collections, chains or any price bound', () => {
    expect(hasActiveFilters({ q: 'a' })).toBe(true)
    expect(hasActiveFilters({ collections: ['musica'] })).toBe(true)
    expect(hasActiveFilters({ chains: ['solana'] })).toBe(true)
    expect(hasActiveFilters({ priceMax: '2' })).toBe(true)
  })
})

describe('countSheetFilters', () => {
  it('is zero when nothing the filters sheet controls is applied', () => {
    expect(countSheetFilters({})).toBe(0)
    expect(countSheetFilters({ q: 'ape', tab: 'new', sort: 'popular', page: 3 })).toBe(0)
  })

  it('counts every selected collection and chain', () => {
    expect(countSheetFilters({ collections: ['musica', 'jogos'], chains: ['solana'] })).toBe(3)
  })

  it('counts the price range once, whether one or both bounds are set', () => {
    expect(countSheetFilters({ priceMin: '1' })).toBe(1)
    expect(countSheetFilters({ priceMax: '2' })).toBe(1)
    expect(countSheetFilters({ priceMin: '1', priceMax: '2' })).toBe(1)
  })

  it('adds collections, chains and price together', () => {
    expect(countSheetFilters({ collections: ['musica'], chains: ['polygon'], priceMin: '1' })).toBe(
      3,
    )
  })
})

describe('URL round trip with the router serializer', () => {
  it.each<CatalogSearch>([
    {},
    { q: '123' },
    { q: 'macaco #042', collections: ['arte-3d', 'musica'], chains: ['polygon'] },
    { priceMin: '0.02', priceMax: '12.3', tab: 'trending', sort: 'price_desc', page: 4 },
  ])('keeps %j intact through stringify, parse and validate', (search) => {
    const url = defaultStringifySearch(search)
    expect(parseCatalogSearch(defaultParseSearch(url))).toEqual(search)
  })
})
