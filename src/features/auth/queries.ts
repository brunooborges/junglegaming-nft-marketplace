import { queryOptions } from '@tanstack/react-query'
import { qk } from '@/lib/query-keys'
import { authApi, type AuthApi } from './api'

export const SESSION_STALE_TIME_MS = 5 * 60_000

export function sessionQueryOptions(api: Pick<AuthApi, 'fetchSession'> = authApi) {
  return queryOptions({
    queryKey: qk.session(),
    queryFn: ({ signal }) => api.fetchSession(signal),
    staleTime: SESSION_STALE_TIME_MS,
  })
}
