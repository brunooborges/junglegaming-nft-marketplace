import type { Query, QueryClient } from '@tanstack/react-query'
import { qk } from '@/lib/query-keys'
import { isOrderListKey, isPendingOrder } from './reducer'

/**
 * Reconexão do socket: os eventos emitidos durante a queda se perderam (sem buffer, contracts §6),
 * então o REST volta a ser a fonte da verdade (ARCHITECTURE.md §7 e §11). `invalidateQueries` refaz
 * o fetch só das queries ATIVAS; as demais ficam velhas e buscam no próximo uso.
 */

const GUEST_SCOPED = new Set(['cart', 'quote'])
const USER_SCOPED = new Set(['cart', 'quote', 'wallet-connection'])

function isReconcilable(query: Query, userId: string | null): boolean {
  const key = query.queryKey
  const [scope, owner, kind] = key
  if (scope === 'guest') return typeof kind === 'string' && GUEST_SCOPED.has(kind)
  if (scope !== 'user' || userId === null || owner !== userId) return false
  if (typeof kind === 'string' && USER_SCOPED.has(kind)) return true
  if (isOrderListKey(key, userId)) return true
  // Detalhe de pedido: só os pendentes podem ter mudado sem o cliente saber.
  return key.length === 4 && kind === 'orders' && isPendingOrder(query.state.data)
}

export function reconcileAfterReconnect(queryClient: QueryClient, userId: string | null): void {
  void queryClient.invalidateQueries({ queryKey: qk.catalog.lists() })
  void queryClient.invalidateQueries({ queryKey: qk.catalog.highlights() })
  void queryClient.invalidateQueries({ queryKey: qk.nft.all() })
  void queryClient.invalidateQueries({ predicate: (query) => isReconcilable(query, userId) })
}
