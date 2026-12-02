import { queryOptions, skipToken } from '@tanstack/react-query'
import { qk } from '@/lib/query-keys'
import { fetchFavorites } from './api'

/** ARCHITECTURE.md §7: favoritos ficam 60 s "frescos"; a mutation otimista mantém o cache em dia. */
export const FAVORITES_STALE_TIME_MS = 60_000

/** Favoritos do usuário. Sem usuário (visitante) a query não roda: `skipToken`. */
export function favoritesQueryOptions(userId: string | null) {
  return queryOptions({
    queryKey: qk.favorites(userId ?? ''),
    queryFn: userId === null ? skipToken : ({ signal }) => fetchFavorites(signal),
    staleTime: FAVORITES_STALE_TIME_MS,
  })
}
