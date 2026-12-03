import type { SearchSchemaInput } from '@tanstack/react-router'
import * as z from 'zod'
import {
  CATALOG_SORTS,
  CATALOG_TABS,
  CollectionSlugSchema,
  DecimalStringSchema,
  NetworkSchema,
  type CatalogQueryInput,
} from '@/contracts'
import { normalizeCatalogQuery, type NormalizedCatalogQuery } from '@/lib/catalog-query'
import { compare, parse } from '@/lib/money'

export type CatalogSearch = Omit<NormalizedCatalogQuery, 'pageSize'>

export interface CatalogSearchInput extends SearchSchemaInput {
  q?: string | number
  collections?: string | readonly string[]
  chains?: string | readonly string[]
  priceMin?: string | number
  priceMax?: string | number
  tab?: string
  sort?: string
  page?: number | string
}

const MAX_QUERY_LENGTH = 100

function toPieces(raw: unknown): string[] {
  const parts: unknown[] = Array.isArray(raw) ? raw : [raw]
  return parts.flatMap((part) =>
    typeof part === 'string'
      ? part
          .split(',')
          .map((piece) => piece.trim())
          .filter((piece) => piece !== '')
      : [],
  )
}

function listOf<T extends z.ZodType>(item: T) {
  return z.unknown().transform((raw): z.output<T>[] =>
    toPieces(raw).flatMap((piece) => {
      const parsed = item.safeParse(piece)
      return parsed.success ? [parsed.data] : []
    }),
  )
}

const textual = z.preprocess(
  (value) => (typeof value === 'number' ? String(value) : value),
  z.string(),
)

const priceSchema = textual.pipe(DecimalStringSchema).optional().catch(undefined)

const searchSchema = z.object({
  q: textual
    .transform((value) => value.trim().slice(0, MAX_QUERY_LENGTH))
    .optional()
    .catch(undefined),
  collections: listOf(CollectionSlugSchema).catch([]),
  chains: listOf(NetworkSchema).catch([]),
  priceMin: priceSchema,
  priceMax: priceSchema,
  tab: z.enum(CATALOG_TABS).catch('all'),
  sort: z.enum(CATALOG_SORTS).catch('recent'),
  page: z.coerce.number().int().min(1).catch(1),
})

function orderedPrices(min: string | undefined, max: string | undefined) {
  if (min !== undefined && max !== undefined && compare(parse(min), parse(max)) > 0) {
    return { priceMin: max, priceMax: min }
  }
  return { priceMin: min, priceMax: max }
}

function toSearch(query: NormalizedCatalogQuery): CatalogSearch {
  const search = { ...query }
  delete search.pageSize
  return search
}

export function parseCatalogSearch(raw: object): CatalogSearch {
  const parsed = searchSchema.parse(raw)
  return toSearch(
    normalizeCatalogQuery({ ...parsed, ...orderedPrices(parsed.priceMin, parsed.priceMax) }),
  )
}

export function toCatalogQuery(search: CatalogSearch): CatalogQueryInput {
  return normalizeCatalogQuery(search)
}

export function toggleValue<T extends string>(list: readonly T[] | undefined, value: T): T[] {
  const current = list ?? []
  return current.includes(value) ? current.filter((item) => item !== value) : [...current, value]
}

export type CatalogPatch = Partial<CatalogSearch>

export function applyPatch(search: CatalogSearch, patch: CatalogPatch): CatalogSearch {
  const merged: CatalogSearch = { ...search, ...patch }
  if (!('page' in patch)) delete merged.page
  return toSearch(normalizeCatalogQuery(merged))
}

export function countSheetFilters(search: CatalogSearch): number {
  const hasPrice = search.priceMin !== undefined || search.priceMax !== undefined
  return (search.collections?.length ?? 0) + (search.chains?.length ?? 0) + (hasPrice ? 1 : 0)
}

export function hasActiveFilters(search: CatalogSearch): boolean {
  return (
    search.q !== undefined ||
    search.collections !== undefined ||
    search.chains !== undefined ||
    search.priceMin !== undefined ||
    search.priceMax !== undefined
  )
}
