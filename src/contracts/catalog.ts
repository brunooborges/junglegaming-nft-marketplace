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

export const EditionSchema = z.object({
  id: IdSchema,
  nftId: IdSchema,
  label: EditionLabelSchema,

  price: DecimalStringSchema.nullable(),
  supply: NonNegativeIntSchema,

  available: NonNegativeIntSchema,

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

  images: z.array(ImageRefSchema),
  tokenId: z.string(),
  contractAddress: z.string(),
  attributes: z.array(z.object({ trait: z.string(), value: z.string() })),

  rating: z.object({ average: z.number(), count: NonNegativeIntSchema }),

  editions: z.array(EditionSchema).length(4),
})
export type NftDetail = z.infer<typeof NftDetailSchema>

export const NftListPageSchema = pageSchema(NftSummarySchema)
export type NftListPage = z.infer<typeof NftListPageSchema>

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

export const HighlightsSchema = z.object({
  featured: NftSummarySchema.nullable(),
  items: z.array(NftSummarySchema).max(8),
})
export type Highlights = z.infer<typeof HighlightsSchema>

export const CATALOG_TABS = ['all', 'new', 'trending'] as const
export const CATALOG_SORTS = ['recent', 'price_asc', 'price_desc', 'popular'] as const
export const DEFAULT_CATALOG_PAGE_SIZE = 12
export const MAX_CATALOG_PAGE_SIZE = 48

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

export type CatalogQueryInput = Partial<CatalogQuery>
