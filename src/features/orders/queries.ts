import { queryOptions } from '@tanstack/react-query'
import { qk } from '@/lib/query-keys'
import { fetchOrder, fetchOrders } from './api'

/** Polling de um pedido pendente quando o socket está fora (ARCHITECTURE.md §7 e §11). */
export const ORDER_POLL_INTERVAL_MS = 3000

/**
 * `orders.detail`: staleTime 0; `refetchInterval` de 3 s **somente** se o pedido está `pending` e o
 * tempo real está desconectado. Com o socket no ar, `order.updated` grava no cache. 403 e 404 não
 * repetem (só falhas transitórias repetem, ver `shouldRetry`).
 */
export function orderQueryOptions(userId: string, orderId: string, isRealtimeConnected: boolean) {
  return queryOptions({
    queryKey: qk.orders.detail(userId, orderId),
    queryFn: ({ signal }) => fetchOrder(orderId, signal),
    staleTime: 0,
    refetchInterval: (query) =>
      !isRealtimeConnected && query.state.data?.status === 'pending'
        ? ORDER_POLL_INTERVAL_MS
        : false,
  })
}

/** ORD-3 filtrada por `pending`: recuperação depois de um refresh (checkout). */
export function pendingOrdersQueryOptions(userId: string) {
  return queryOptions({
    queryKey: qk.orders.list(userId, { status: 'pending' }),
    queryFn: ({ signal }) => fetchOrders({ status: 'pending', limit: 5 }, signal),
    staleTime: 0,
  })
}
