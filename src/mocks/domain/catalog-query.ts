import type { CatalogQuery, NftListPage, NftSummary } from '@/contracts'
import { compare, parse } from '@/lib/money'
import type { MockDbState } from '@/mocks/db/types'
import { TRENDING_THRESHOLD } from '@/mocks/seed/constants'
import { normalizeText } from '@/mocks/util/text'
import { allNfts, summaryOf } from './catalog-views'

/** CAT-3: filtros (AND entre eles, OR dentro de cada um), abas relativas à seed, ordenação e página. */

function matchesSearch(summary: NftSummary, needle: string): boolean {
  return [summary.name, summary.creator.name, summary.collection.name].some((field) =>
    normalizeText(field).includes(needle),
  )
}

function matches(summary: NftSummary, query: CatalogQuery, needle: string): boolean {
  if (needle !== '' && !matchesSearch(summary, needle)) return false
  if (query.collections.length > 0 && !query.collections.includes(summary.collection.slug)) {
    return false
  }
  if (query.chains.length > 0 && !query.chains.includes(summary.chain)) return false
  const price = parse(summary.price)
  if (query.priceMin !== undefined && compare(price, parse(query.priceMin)) < 0) return false
  if (query.priceMax !== undefined && compare(price, parse(query.priceMax)) > 0) return false
  if (query.tab === 'new') return summary.isNew
  if (query.tab === 'trending') return summary.trendingScore >= TRENDING_THRESHOLD
  return true
}

const SORTERS: Record<CatalogQuery['sort'], (a: NftSummary, b: NftSummary) => number> = {
  recent: (a, b) => Date.parse(b.listedAt) - Date.parse(a.listedAt),
  price_asc: (a, b) => compare(parse(a.price), parse(b.price)),
  price_desc: (a, b) => compare(parse(b.price), parse(a.price)),
  popular: (a, b) => b.trendingScore - a.trendingScore,
}

export function queryCatalog(state: MockDbState, query: CatalogQuery): NftListPage {
  const needle = normalizeText((query.q ?? '').trim())
  const sorter = SORTERS[query.sort]
  const filtered = allNfts(state)
    .map(summaryOf)
    .filter((summary) => matches(summary, query, needle))
    .sort((a, b) => sorter(a, b) || a.id.localeCompare(b.id))

  const total = filtered.length
  const start = (query.page - 1) * query.pageSize
  return {
    items: filtered.slice(start, start + query.pageSize),
    page: query.page,
    pageSize: query.pageSize,
    total,
    totalPages: Math.ceil(total / query.pageSize),
  }
}
