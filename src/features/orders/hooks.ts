import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { invalidateAfterTerminalOrder, useRealtimeStatus } from '@/realtime'
import { clearCheckoutDraft } from './checkout-draft'
import { orderQueryOptions, pendingOrdersQueryOptions } from './queries'

export function useOrder(userId: string, orderId: string) {
  const realtime = useRealtimeStatus()
  const queryClient = useQueryClient()
  const query = useQuery(orderQueryOptions(userId, orderId, realtime === 'connected'))
  const status = query.data?.status
  useEffect(() => {
    if (status !== 'confirmed' && status !== 'declined') return
    invalidateAfterTerminalOrder(queryClient, userId)
    clearCheckoutDraft(userId)
  }, [status, userId, queryClient])
  return query
}

export function usePendingOrders(userId: string) {
  return useQuery(pendingOrdersQueryOptions(userId))
}
