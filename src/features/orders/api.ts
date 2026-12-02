import {
  OrderListSchema,
  OrderSchema,
  type Order,
  type OrderList,
  type OrderStatus,
} from '@/contracts'
import { request } from '@/lib/http/client'

/** ORD-2 e ORD-3 (docs/contracts.md §4.7). A criação (ORD-1, idempotente) é do checkout. */

export function fetchOrder(orderId: string, signal?: AbortSignal): Promise<Order> {
  return request(OrderSchema, {
    url: `/orders/${encodeURIComponent(orderId)}`,
    signal,
  })
}

export function fetchOrders(
  filter: { status?: OrderStatus | undefined; limit?: number | undefined },
  signal?: AbortSignal,
): Promise<OrderList> {
  return request(OrderListSchema, {
    url: '/orders',
    params: { status: filter.status, limit: filter.limit },
    signal,
  })
}
