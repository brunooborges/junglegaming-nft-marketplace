import type { QueryClient, QueryKey } from '@tanstack/react-query'
import * as z from 'zod'
import { OrderStatusSchema } from '@/contracts'
import { qk } from '@/lib/query-keys'

const StatusOnlySchema = z.object({ status: OrderStatusSchema })

export function isPendingOrder(data: unknown): boolean {
  const parsed = StatusOnlySchema.safeParse(data)
  return parsed.success && parsed.data.status === 'pending'
}

export const isOrderListKey = (key: QueryKey, userId: string): boolean =>
  key.length === 4 &&
  key[0] === 'user' &&
  key[1] === userId &&
  key[2] === 'orders' &&
  typeof key[3] === 'object'

export function invalidateAfterTerminalOrder(queryClient: QueryClient, userId: string): void {
  void queryClient.invalidateQueries({ queryKey: qk.cart(qk.owner.user(userId)), exact: true })
  void queryClient.invalidateQueries({ queryKey: [...qk.owner.user(userId), 'quote'] })
  void queryClient.invalidateQueries({
    predicate: (query) => isOrderListKey(query.queryKey, userId),
  })
}
