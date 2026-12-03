import type { QueryClient } from '@tanstack/react-query'
import type { Cart } from '@/contracts'
import { qk, type QueryOwner } from '@/lib/query-keys'

export async function storeCart(
  queryClient: QueryClient,
  owner: QueryOwner,
  cart: Cart,
): Promise<void> {
  await queryClient.cancelQueries({ queryKey: qk.cart(owner), exact: true })
  queryClient.setQueryData(qk.cart(owner), cart)
}
