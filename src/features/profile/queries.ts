import { queryOptions } from '@tanstack/react-query'
import { qk } from '@/lib/query-keys'
import { fetchProfile } from './api'

export const PROFILE_STALE_TIME_MS = 5 * 60_000

export function profileQueryOptions(userId: string) {
  return queryOptions({
    queryKey: qk.profile(userId),
    queryFn: ({ signal }) => fetchProfile(signal),
    staleTime: PROFILE_STALE_TIME_MS,
  })
}
