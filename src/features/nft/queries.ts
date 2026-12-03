import { queryOptions, type QueryClient } from '@tanstack/react-query'
import { qk } from '@/lib/query-keys'
import { fetchNft, fetchRelated } from './api'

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

export function prefetchNft(queryClient: QueryClient, nftId: string): void {
  const ignoreFailure = () => undefined
  void queryClient.query(nftDetailQueryOptions(nftId)).catch(ignoreFailure)
  void queryClient.query(relatedQueryOptions(nftId)).catch(ignoreFailure)
}
