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

/**
 * Search params de `/` (S8-b..e). Tudo que chega da URL é lixo em potencial: cada campo é
 * saneado sozinho (valor inválido vira o padrão, nunca um erro de rota) e a saída segue a forma
 * canônica de `normalizeCatalogQuery` (padrões removidos, listas ordenadas), a mesma da query key.
 * `pageSize` não faz parte da URL (fixo em 12).
 */
export type CatalogSearch = Omit<NormalizedCatalogQuery, 'pageSize'>

/** O que um `Link` ou `navigate` pode passar: `collections` e `chains` aceitam uma string só (M7/L10). */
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

/** `string`, CSV (`'a,b'`) ou lista: tudo vira uma lista de pedaços de texto; o resto vira vazio. */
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

/** Lista cujos itens inválidos são descartados um a um (os válidos ficam). */
function listOf<T extends z.ZodType>(item: T) {
  return z.unknown().transform((raw): z.output<T>[] =>
    toPieces(raw).flatMap((piece) => {
      const parsed = item.safeParse(piece)
      return parsed.success ? [parsed.data] : []
    }),
  )
}

/** O parser JSON do roteador transforma `?q=123` e `?priceMin=0.5` em número. */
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

/** Intervalo invertido (`priceMin > priceMax`) é trocado, não rejeitado (S8-e). */
function orderedPrices(min: string | undefined, max: string | undefined) {
  if (min !== undefined && max !== undefined && compare(parse(min), parse(max)) > 0) {
    return { priceMin: max, priceMax: min }
  }
  return { priceMin: min, priceMax: max }
}

/** A busca da URL não carrega `pageSize` (fixo em 12). */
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

/** A consulta da API (CAT-3) para esta URL; `pageSize` usa o padrão do contrato. */
export function toCatalogQuery(search: CatalogSearch): CatalogQueryInput {
  return normalizeCatalogQuery(search)
}

/** Liga ou desliga `value` numa lista sem alterar a original. */
export function toggleValue<T extends string>(list: readonly T[] | undefined, value: T): T[] {
  const current = list ?? []
  return current.includes(value) ? current.filter((item) => item !== value) : [...current, value]
}

export type CatalogPatch = Partial<CatalogSearch>

/**
 * Aplica uma mudança à busca atual e devolve a forma canônica. Qualquer mudança que não seja a
 * própria página volta para a página 1 (S8-g): a página antiga pode nem existir no novo resultado.
 */
export function applyPatch(search: CatalogSearch, patch: CatalogPatch): CatalogSearch {
  const merged: CatalogSearch = { ...search, ...patch }
  if (!('page' in patch)) delete merged.page
  return toSearch(normalizeCatalogQuery(merged))
}

/** "Limpar filtros" só aparece com algo para limpar: busca, coleção, rede ou preço. */
export function hasActiveFilters(search: CatalogSearch): boolean {
  return (
    search.q !== undefined ||
    search.collections !== undefined ||
    search.chains !== undefined ||
    search.priceMin !== undefined ||
    search.priceMax !== undefined
  )
}
