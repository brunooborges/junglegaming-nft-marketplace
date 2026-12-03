import { queryOptions, type QueryClient } from '@tanstack/react-query'
import { qk } from '@/lib/query-keys'
import { fetchNft, fetchRelated } from './api'

/** ARCHITECTURE.md §7: relacionados mudam pouco (5 min); o detalhe segue o padrão (30 s, sem retry em 404). */
export const RELATED_STALE_TIME_MS = 5 * 60_000

export function nftDetailQueryOptions(nftId: string) {
  return queryOptions({
    queryKey: qk.nft.detail(nftId),
    queryFn: ({ signal }) => fetchNft(nftId, signal),
  })
}

export function relatedQueryOptions(nftId: string) {
  return queryOptions({
    queryKey: qk.nft.related(nftId),
    queryFn: ({ signal }) => fetchRelated(nftId, signal),
    staleTime: RELATED_STALE_TIME_MS,
  })
}

/**
 * Aquece o cache no loader da rota sem bloquear nem lançar (mesma razão de `prefetchCatalog`: um loader aguardado
 * mostraria o pendente genérico e não o skeleton do detalhe). A falha é engolida: a tela refaz a busca
 * e trata 404 e erro.
 */
export function prefetchNft(queryClient: QueryClient, nftId: string): void {
  const ignoreFailure = () => undefined
  void queryClient.query(nftDetailQueryOptions(nftId)).catch(ignoreFailure)
  void queryClient.query(relatedQueryOptions(nftId)).catch(ignoreFailure)
}
