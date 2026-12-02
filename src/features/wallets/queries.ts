import { queryOptions } from '@tanstack/react-query'
import { qk } from '@/lib/query-keys'
import { fetchWallets } from './api'

/** Carteiras: 5 min fresco (ARCHITECTURE.md §7); as mutations gravam a lista com `setQueryData`. */
export const WALLETS_STALE_TIME_MS = 5 * 60_000

export function walletsQueryOptions(userId: string) {
  return queryOptions({
    queryKey: qk.wallets(userId),
    queryFn: ({ signal }) => fetchWallets(signal),
    staleTime: WALLETS_STALE_TIME_MS,
  })
}
