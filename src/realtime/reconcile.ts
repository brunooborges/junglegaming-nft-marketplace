import type { Query, QueryClient } from '@tanstack/react-query'
import { qk } from '@/lib/query-keys'
import { isOrderListKey, isPendingOrder } from './order-cache'

const GUEST_SCOPED = new Set(['cart', 'quote'])
const USER_SCOPED = new Set(['cart', 'quote', 'wallet-connection'])

function isReconcilable(query: Query, userId: string | null): boolean {
  const key = query.queryKey
  const [scope, owner, kind] = key
  if (scope === 'guest') return typeof kind === 'string' && GUEST_SCOPED.has(kind)
  if (scope !== 'user' || userId === null || owner !== userId) return false
  if (typeof kind === 'string' && USER_SCOPED.has(kind)) return true
  if (isOrderListKey(key, userId)) return true

  return key.length === 4 && kind === 'orders' && isPendingOrder(query.state.data)
}

function isInFlightState(query: Query, userId: string | null): boolean {
  if (!query.isActive()) return false
  const [scope, owner, kind] = query.queryKey
  if (kind === 'cart') return scope === 'guest' || (userId !== null && owner === userId)
  return (
    userId !== null &&
    scope === 'user' &&
    owner === userId &&
    query.queryKey.length === 4 &&
    kind === 'orders' &&
    isPendingOrder(query.state.data)
  )
}

export function reconcileAfterFirstConnect(queryClient: QueryClient, userId: string | null): void {
  void queryClient.invalidateQueries({ predicate: (query) => isInFlightState(query, userId) })
}

export function reconcileAfterReconnect(queryClient: QueryClient, userId: string | null): void {
  void queryClient.invalidateQueries({ queryKey: qk.catalog.lists() })
  void queryClient.invalidateQueries({ queryKey: qk.catalog.highlights() })
  void queryClient.invalidateQueries({ queryKey: qk.nft.all() })
  void queryClient.invalidateQueries({ predicate: (query) => isReconcilable(query, userId) })
}
