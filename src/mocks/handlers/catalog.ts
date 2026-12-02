import {
  CatalogFacetsSchema,
  CatalogQuerySchema,
  HighlightsSchema,
  NftDetailSchema,
  NftListPageSchema,
  RelatedNftsSchema,
} from '@/contracts'
import { compare, parse } from '@/lib/money'
import type { MockApp } from '@/mocks/app'
import { catalogFacets, detailOf, highlightsOf, relatedOf } from '@/mocks/domain/catalog-views'
import { queryCatalog } from '@/mocks/domain/catalog-query'
import { REPORT_INPUT, fieldError, fieldErrorsFromZod } from '@/mocks/util/field-errors'
import { httpError } from '@/mocks/util/http-error'
import { route, type RouteContext } from './route'
import { getOwn } from '@/mocks/util/own'

/** Query string → objeto; parâmetro repetido vira `string[]`. */
function queryObject(url: URL): Record<string, string | string[]> {
  const result: Record<string, string | string[]> = {}
  for (const key of new Set(url.searchParams.keys())) {
    const values = url.searchParams.getAll(key)
    result[key] = values.length > 1 ? values : (values[0] ?? '')
  }
  return result
}

function parseCatalogQuery(ctx: RouteContext) {
  const parsed = CatalogQuerySchema.safeParse(queryObject(ctx.url), REPORT_INPUT)
  if (!parsed.success) {
    throw httpError.badRequest('INVALID_QUERY', { fieldErrors: fieldErrorsFromZod(parsed.error) })
  }
  const { priceMin, priceMax } = parsed.data
  if (
    priceMin !== undefined &&
    priceMax !== undefined &&
    compare(parse(priceMin), parse(priceMax)) > 0
  ) {
    throw httpError.badRequest('INVALID_QUERY', {
      fieldErrors: { priceMin: [fieldError('OUT_OF_RANGE')] },
    })
  }
  return parsed.data
}

/** CAT-1..CAT-5 (contracts §4.2). */
export function catalogHandlers(app: MockApp) {
  const { db, scenarios } = app

  return [
    route(app, 'get', '/catalog/facets', 'CAT-1', () => ({ body: catalogFacets(db.read()) }), {
      schema: CatalogFacetsSchema,
    }),

    route(
      app,
      'get',
      '/highlights',
      'CAT-2',
      () => ({ body: highlightsOf(db.read(), { empty: scenarios.isActive('catalog-empty') }) }),
      { schema: HighlightsSchema },
    ),

    route(
      app,
      'get',
      '/nfts',
      'CAT-3',
      (ctx) => {
        const query = parseCatalogQuery(ctx)
        if (scenarios.isActive('catalog-empty')) {
          const empty = {
            items: [],
            page: query.page,
            pageSize: query.pageSize,
            total: 0,
            totalPages: 0,
          }
          return { body: empty }
        }
        return { body: queryCatalog(db.read(), query) }
      },
      { schema: NftListPageSchema },
    ),

    route(
      app,
      'get',
      '/nfts/:nftId',
      'CAT-4',
      (ctx) => {
        const nft = getOwn(db.read().nfts, ctx.param('nftId'))
        if (!nft) throw httpError.notFound('NFT_NOT_FOUND')
        return { body: detailOf(nft) }
      },
      { schema: NftDetailSchema },
    ),

    route(
      app,
      'get',
      '/nfts/:nftId/related',
      'CAT-5',
      (ctx) => {
        const items = relatedOf(db.read(), ctx.param('nftId'))
        if (!items) throw httpError.notFound('NFT_NOT_FOUND')
        return { body: { items } }
      },
      { schema: RelatedNftsSchema },
    ),
  ]
}
