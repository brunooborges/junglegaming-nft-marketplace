import {
  CatalogFacetsSchema,
  HighlightsSchema,
  NftListPageSchema,
  type CatalogFacets,
  type CatalogQueryInput,
  type Highlights,
  type NftListPage,
} from '@/contracts'
import { request } from '@/lib/http/client'

export function fetchFacets(signal?: AbortSignal): Promise<CatalogFacets> {
  return request(CatalogFacetsSchema, { method: 'GET', url: '/catalog/facets', signal })
}

export function fetchHighlights(signal?: AbortSignal): Promise<Highlights> {
  return request(HighlightsSchema, { method: 'GET', url: '/highlights', signal })
}

export function fetchNfts(query: CatalogQueryInput, signal?: AbortSignal): Promise<NftListPage> {
  return request(NftListPageSchema, {
    method: 'GET',
    url: '/nfts',
    params: query,
    paramsSerializer: { indexes: null },
    signal,
  })
}
