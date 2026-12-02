import { keepPreviousData, queryOptions, useQuery, type QueryClient } from '@tanstack/react-query'
import { qk } from '@/lib/query-keys'
import { fetchFacets, fetchHighlights, fetchNfts } from './api'
import { toCatalogQuery, type CatalogSearch } from './search'

/** Facets são estáticas (O4) e os destaques mudam pouco (ARCHITECTURE.md §7). */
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

/**
 * Lista do catálogo. A key traz a consulta normalizada, então URLs equivalentes dividem o cache e
 * uma resposta atrasada de outra consulta nunca cai nesta chave. O `signal` aborta a requisição de
 * uma consulta que ficou sem observadores (S8-r).
 */
export function catalogListQueryOptions(search: CatalogSearch) {
  const query = toCatalogQuery(search)
  return queryOptions({
    queryKey: qk.catalog.list(query),
    queryFn: ({ signal }) => fetchNfts(query, signal),
  })
}

/**
 * Lista com `keepPreviousData`: ao mudar a consulta, a grade anterior fica na tela enquanto a nova
 * carrega (`isPlaceholderData`/`isFetching` alimentam o indicador de segundo plano). O dado mantido
 * é sempre o último SUCESSO de outra chave, nunca um erro.
 */
export function useCatalogList(search: CatalogSearch) {
  return useQuery({ ...catalogListQueryOptions(search), placeholderData: keepPreviousData })
}

/** Aquece o cache no loader da rota sem bloquear nem lançar (S8-a): a falha é engolida, a tela refaz a busca. */
export function prefetchCatalog(queryClient: QueryClient, search: CatalogSearch): void {
  const ignoreFailure = () => undefined
  void queryClient.query(catalogListQueryOptions(search)).catch(ignoreFailure)
  void queryClient.query(facetsQueryOptions()).catch(ignoreFailure)
  void queryClient.query(highlightsQueryOptions()).catch(ignoreFailure)
}
