import { DEFAULT_CATALOG_PAGE_SIZE, type CatalogQuery, type CatalogQueryInput } from '@/contracts'
import { isValidDecimalString, parse, toDecimalString } from './money'

/**
 * Forma canônica de uma consulta de catálogo (ARCHITECTURE.md §6): padrões removidos, arrays
 * ordenados e sem duplicatas, `q` aparado, preços em decimal canônico. A mesma forma gera a URL,
 * então consultas equivalentes compartilham a query key.
 */
export type NormalizedCatalogQuery = Partial<CatalogQuery>

function uniqueSorted<T extends string>(values: readonly T[] | undefined): T[] | undefined {
  if (values === undefined || values.length === 0) return undefined
  return [...new Set(values)].sort()
}

function canonicalPrice(value: string | undefined): string | undefined {
  if (value === undefined) return undefined
  return isValidDecimalString(value) ? toDecimalString(parse(value)) : value
}

export function normalizeCatalogQuery(input: CatalogQueryInput): NormalizedCatalogQuery {
  const normalized: NormalizedCatalogQuery = {}
  const q = input.q?.trim()
  const collections = uniqueSorted(input.collections)
  const chains = uniqueSorted(input.chains)
  const priceMin = canonicalPrice(input.priceMin)
  const priceMax = canonicalPrice(input.priceMax)

  if (q) normalized.q = q
  if (collections) normalized.collections = collections
  if (chains) normalized.chains = chains
  if (priceMin !== undefined) normalized.priceMin = priceMin
  if (priceMax !== undefined) normalized.priceMax = priceMax
  if (input.tab !== undefined && input.tab !== 'all') normalized.tab = input.tab
  if (input.sort !== undefined && input.sort !== 'recent') normalized.sort = input.sort
  if (input.page !== undefined && input.page !== 1) normalized.page = input.page
  if (input.pageSize !== undefined && input.pageSize !== DEFAULT_CATALOG_PAGE_SIZE) {
    normalized.pageSize = input.pageSize
  }
  return normalized
}
