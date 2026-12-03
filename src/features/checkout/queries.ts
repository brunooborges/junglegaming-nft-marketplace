import { queryOptions } from '@tanstack/react-query'
import { qk } from '@/lib/query-keys'
import { fetchProfile, fetchWalletConnection, fetchWallets } from './api'

/** Perfil e carteiras: 5 min (ARCHITECTURE.md §7). Só leitura aqui; a edição é de `features/profile`. */
export const PROFILE_STALE_TIME_MS = 5 * 60_000

export function walletsQueryOptions(userId: string) {
  return queryOptions({
    queryKey: qk.wallets(userId),
    queryFn: ({ signal }) => fetchWallets(signal),
    staleTime: PROFILE_STALE_TIME_MS,
  })
}

export function profileQueryOptions(userId: string) {
  return queryOptions({
    queryKey: qk.profile(userId),
    queryFn: ({ signal }) => fetchProfile(signal),
    staleTime: PROFILE_STALE_TIME_MS,
  })
}

/** `walletConnection`: staleTime 0; `wallet.disconnected` grava no cache e a reconexão do socket invalida. */
export function connectionQueryOptions(userId: string, connectionId: string) {
  return queryOptions({
    queryKey: qk.walletConnection(userId, connectionId),
    queryFn: ({ signal }) => fetchWalletConnection(connectionId, signal),
    staleTime: 0,
  })
}
