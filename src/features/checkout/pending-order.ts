import type { Order } from '@/contracts'

export function pickPendingOrder(
  orders: readonly Order[],
  attemptOrderId: string | null,
): Order | undefined {
  const own =
    attemptOrderId === null ? undefined : orders.find((order) => order.id === attemptOrderId)
  if (own !== undefined) return own
  return orders.reduce<Order | undefined>(
    (newest, order) =>
      newest === undefined || Date.parse(order.createdAt) > Date.parse(newest.createdAt)
        ? order
        : newest,
    undefined,
  )
}
