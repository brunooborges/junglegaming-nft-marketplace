import { keepPreviousData, queryOptions, useQuery, type QueryClient } from '@tanstack/react-query'
import { qk } from '@/lib/query-keys'
import { fetchFacets, fetchHighlights, fetchNfts } from './api'
import { toCatalogQuery, type CatalogSearch } from './search'

export const FACETS_STALE_TIME_MS = 60 * 60_000
export const HIGHLIGHTS_STALE_TIME_MS = 5 * 60_000

export function facetsQueryOptions() {
  return queryOptions({
    queryKey: qk.catalog.facets(),
    queryFn: ({ signal }) => fetchFacets(signal),
    staleTime: FACETS_STALE_TIME_MS,
  })
}

export function highlightsQueryOptions() {
  return queryOptions({
    queryKey: qk.catalog.highlights(),
    queryFn: ({ signal }) => fetchHighlights(signal),
    staleTime: HIGHLIGHTS_STALE_TIME_MS,
  })
}

export function catalogListQueryOptions(search: CatalogSearch) {
  const query = toCatalogQuery(search)
  return queryOptions({
    queryKey: qk.catalog.list(query),
    queryFn: ({ signal }) => fetchNfts(query, signal),
  })
}

export function useCatalogList(search: CatalogSearch) {
  return useQuery({ ...catalogListQueryOptions(search), placeholderData: keepPreviousData })
}

export function prefetchCatalog(queryClient: QueryClient, search: CatalogSearch): void {
  const ignoreFailure = () => undefined
  void queryClient.query(catalogListQueryOptions(search)).catch(ignoreFailure)
  void queryClient.query(facetsQueryOptions()).catch(ignoreFailure)
  void queryClient.query(highlightsQueryOptions()).catch(ignoreFailure)
}
