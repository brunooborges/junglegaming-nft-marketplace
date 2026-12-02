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

/** CAT-1..CAT-3 (docs/contracts.md §4.2). Cada função valida o corpo com o schema do contrato. */

export function fetchFacets(signal?: AbortSignal): Promise<CatalogFacets> {
  return request(CatalogFacetsSchema, { method: 'GET', url: '/catalog/facets', signal })
}

export function fetchHighlights(signal?: AbortSignal): Promise<Highlights> {
  return request(HighlightsSchema, { method: 'GET', url: '/highlights', signal })
}

/**
 * `signal` é o do TanStack Query: uma consulta que perde o último observador (o usuário já mudou
 * o filtro) cancela a requisição no Axios. Listas saem como parâmetro repetido (`collections=a&collections=b`),
 * que o servidor lê com `getAll`; sem `indexes: null` o Axios usaria `collections[]=a`.
 */
export function fetchNfts(query: CatalogQueryInput, signal?: AbortSignal): Promise<NftListPage> {
  return request(NftListPageSchema, {
    method: 'GET',
    url: '/nfts',
    params: query,
    paramsSerializer: { indexes: null },
    signal,
  })
}
