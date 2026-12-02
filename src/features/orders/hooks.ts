import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { qk } from '@/lib/query-keys'
import { useRealtimeStatus } from '@/realtime'
import { orderQueryOptions, pendingOrdersQueryOptions } from './queries'

/**
 * Pedido do usuário atual, com o polling de 3 s como contingência quando o tempo real está fora. Ao
 * virar terminal (por evento ou por polling) o carrinho e as listas de pedidos são relidos: os
 * itens comprados saem do carrinho (o redutor faz o mesmo no evento; aqui cobre o caminho do polling).
 */
export function useOrder(userId: string, orderId: string) {
  const realtime = useRealtimeStatus()
  const queryClient = useQueryClient()
  const query = useQuery(orderQueryOptions(userId, orderId, realtime === 'connected'))
  const status = query.data?.status
  useEffect(() => {
    if (status !== 'confirmed' && status !== 'declined') return
    void queryClient.invalidateQueries({ queryKey: qk.cart(qk.owner.user(userId)), exact: true })
    void queryClient.invalidateQueries({ queryKey: [...qk.owner.user(userId), 'quote'] })
    void queryClient.invalidateQueries({
      predicate: ({ queryKey }) =>
        queryKey[0] === 'user' &&
        queryKey[1] === userId &&
        queryKey[2] === 'orders' &&
        typeof queryKey[3] === 'object',
    })
  }, [status, userId, queryClient])
  return query
}

export function usePendingOrders(userId: string) {
  return useQuery(pendingOrdersQueryOptions(userId))
}
