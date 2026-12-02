import { queryOptions } from '@tanstack/react-query'
import { qk } from '@/lib/query-keys'
import { authApi, type AuthApi } from './api'

/** `GET /auth/session` fica 5 min fresco (ARCHITECTURE.md §7): login e boot já gravam o dado. */
export const SESSION_STALE_TIME_MS = 5 * 60_000

/**
 * Query da sessão (`qk.session()`). Sem `retry` próprio: o padrão do app só repete falhas
 * transitórias (rede, timeout, 5xx), nunca um 401. Um 401 aqui dispara `sessionExpired` pelo
 * interceptor, e o gerenciador de sessão faz a limpeza.
 */
export function sessionQueryOptions(api: Pick<AuthApi, 'fetchSession'> = authApi) {
  return queryOptions({
    queryKey: qk.session(),
    queryFn: ({ signal }) => api.fetchSession(signal),
    staleTime: SESSION_STALE_TIME_MS,
  })
}
