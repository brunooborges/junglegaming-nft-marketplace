import { queryOptions } from '@tanstack/react-query'
import { qk } from '@/lib/query-keys'
import { fetchOrder, fetchOrders } from './api'

export const ORDER_POLL_INTERVAL_MS = 3000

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

export function pendingOrdersQueryOptions(userId: string) {
  return queryOptions({
    queryKey: qk.orders.list(userId, { status: 'pending' }),
    queryFn: ({ signal }) => fetchOrders({ status: 'pending', limit: 5 }, signal),
    staleTime: 0,
  })
}
