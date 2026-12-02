import * as z from 'zod'
import {
  CollectionSlugSchema,
  DecimalStringSchema,
  EditionLabelSchema,
  EditionStatusSchema,
  IdSchema,
  ImageRefSchema,
  IsoDateTimeSchema,
  NetworkSchema,
  NftStatusSchema,
  NonNegativeIntSchema,
  UnavailableReasonSchema,
  VersionSchema,
  pageSchema,
} from './common'

/**
 * Catálogo e NFTs (docs/contracts.md §3 "Catálogo / NFT" e §4.2).
 * O cache público de NFT nunca contém dado de usuário (sem `isFavorite`).
 */

export const EditionSchema = z.object({
  id: IdSchema,
  nftId: IdSchema,
  label: EditionLabelSchema,
  /** `null` só quando `status = 'unavailable'`. */
  price: DecimalStringSchema.nullable(),
  supply: NonNegativeIntSchema,
  /** supply − vendidos − reservados (O3). */
  available: NonNegativeIntSchema,
  /** 1/1 → 1, 1/10 → 5, 1/50 → 10, ABERTA → 20. */
  maxPerOrder: z.number().int().min(1),
  status: EditionStatusSchema,
  unavailableReason: UnavailableReasonSchema.nullable(),
})
export type Edition = z.infer<typeof EditionSchema>

export const NftSummarySchema = z.object({
  id: IdSchema,
  name: z.string(),
  creator: z.object({ name: z.string(), handle: z.string() }),
  collection: z.object({ slug: CollectionSlugSchema, name: z.string() }),
  chain: NetworkSchema,
  image: ImageRefSchema,
  /** Menor preço entre edições disponíveis; se nenhuma, o menor preço não-nulo. */
  price: DecimalStringSchema,
  currency: z.literal('ETH'),
  status: NftStatusSchema,
  totalAvailable: NonNegativeIntSchema,
  isNew: z.boolean(),
  trendingScore: z.number(),
  listedAt: IsoDateTimeSchema,
  version: VersionSchema,
})
export type NftSummary = z.infer<typeof NftSummarySchema>

export const NftDetailSchema = NftSummarySchema.extend({
  description: z.string(),
  /** Galeria; `images[0]` = `image`. */
  images: z.array(ImageRefSchema),
  tokenId: z.string(),
  contractAddress: z.string(),
  attributes: z.array(z.object({ trait: z.string(), value: z.string() })),
  /** Somente exibição (F5). */
  rating: z.object({ average: z.number(), count: NonNegativeIntSchema }),
  /** Sempre as 4 edições, na ordem 1/1, 1/10, 1/50, ABERTA. */
  editions: z.array(EditionSchema).length(4),
})
export type NftDetail = z.infer<typeof NftDetailSchema>

export const NftListPageSchema = pageSchema(NftSummarySchema)
export type NftListPage = z.infer<typeof NftListPageSchema>

/** CAT-5: até 4 itens (mesma coleção, depois mesma rede, sem o próprio). */
export const RelatedNftsSchema = z.object({ items: z.array(NftSummarySchema).max(4) })
export type RelatedNfts = z.infer<typeof RelatedNftsSchema>

export const CatalogFacetsSchema = z.object({
  collections: z.array(
    z.object({ slug: CollectionSlugSchema, name: z.string(), count: NonNegativeIntSchema }),
  ),
  chains: z.array(z.object({ id: NetworkSchema, name: z.string(), count: NonNegativeIntSchema })),
  priceRange: z.object({ min: DecimalStringSchema, max: DecimalStringSchema }),
})
export type CatalogFacets = z.infer<typeof CatalogFacetsSchema>

/** CAT-2: `items` com até 8 NFTs. */
export const HighlightsSchema = z.object({
  /** `null` quando o catálogo está vazio (cenário catalog-empty). */
  featured: NftSummarySchema.nullable(),
  items: z.array(NftSummarySchema).max(8),
})
export type Highlights = z.infer<typeof HighlightsSchema>

// ---- CatalogQuery (CAT-3) — mesmos nomes nos search params da rota `/`

export const CATALOG_TABS = ['all', 'new', 'trending'] as const
export const CATALOG_SORTS = ['recent', 'price_asc', 'price_desc', 'popular'] as const
export const DEFAULT_CATALOG_PAGE_SIZE = 12
export const MAX_CATALOG_PAGE_SIZE = 48

/** Aceita parâmetro repetido (`string[]`) ou separado por vírgula (`'a,b'`). */
function csvList<T extends z.ZodType>(item: T) {
  return z.preprocess((value) => {
    const parts = typeof value === 'string' ? [value] : value
    if (!Array.isArray(parts)) return value
    return parts.flatMap((part: unknown) =>
      typeof part === 'string'
        ? part
            .split(',')
            .map((piece) => piece.trim())
            .filter((piece) => piece !== '')
        : [part],
    )
  }, z.array(item).default([]))
}

export const CatalogQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  collections: csvList(CollectionSlugSchema),
  chains: csvList(NetworkSchema),
  priceMin: DecimalStringSchema.optional(),
  priceMax: DecimalStringSchema.optional(),
  tab: z.enum(CATALOG_TABS).default('all'),
  sort: z.enum(CATALOG_SORTS).default('recent'),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce
    .number()
    .int()
    .min(1)
    .max(MAX_CATALOG_PAGE_SIZE)
    .default(DEFAULT_CATALOG_PAGE_SIZE),
})
export type CatalogQuery = z.output<typeof CatalogQuerySchema>
/** Entrada parcial (tudo opcional): o que um chamador pode montar à mão. */
export type CatalogQueryInput = Partial<CatalogQuery>
