import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import type { Cart } from '@/contracts'
import { qk, type QueryOwner } from '@/lib/query-keys'
import { storeCart } from './cart-cache'
import { applyCoupon, removeCartItem, removeCoupon, updateCartItem } from './api'
import { cartActionErrorMessage, couponErrorMessage, shouldRefreshCart } from './errors'
import { isSameOwner, useCurrentOwner } from './owner'

export type ActionResult = { ok: true } | { ok: false; message: string; busy?: true }

export interface CartActions {
  setQuantity: (itemId: string, quantity: number) => Promise<ActionResult>

  remove: (itemId: string) => Promise<ActionResult>

  applyCoupon: (code: string) => Promise<ActionResult>

  removeCoupon: () => Promise<ActionResult>

  pendingItemId: string | null
  isCouponPending: boolean

  isBusy: boolean
}

interface Variables {
  owner: QueryOwner
  run: () => Promise<Cart>
}

export function useCartActions(): CartActions {
  const queryClient = useQueryClient()
  const currentOwner = useCurrentOwner()
  const [pendingItemId, setPendingItemId] = useState<string | null>(null)
  const [isCouponPending, setCouponPending] = useState(false)

  const busy = useRef(false)

  const mutation = useMutation<Cart, Error, Variables>({
    mutationFn: ({ run }) => run(),
    onSuccess: async (cart, { owner }) => {
      if (!isSameOwner(owner, currentOwner())) return
      await storeCart(queryClient, owner, cart)
    },
    onError: (error, { owner }) => {
      if (!isSameOwner(owner, currentOwner())) return
      if (shouldRefreshCart(error)) {
        void queryClient.invalidateQueries({ queryKey: qk.cart(owner), exact: true })
      }
    },
  })

  async function execute(
    run: () => Promise<Cart>,
    toMessage: (error: unknown) => string,
    mark: (on: boolean) => void,
  ): Promise<ActionResult> {
    if (busy.current)
      return { ok: false, busy: true, message: 'Aguarde a atualização em andamento.' }
    busy.current = true
    mark(true)
    try {
      await mutation.mutateAsync({ owner: currentOwner(), run })
      return { ok: true }
    } catch (error) {
      return { ok: false, message: toMessage(error) }
    } finally {
      busy.current = false
      mark(false)
    }
  }

  const forItem = (itemId: string) => (on: boolean) => {
    setPendingItemId(on ? itemId : null)
  }

  return {
    setQuantity: (itemId, quantity) =>
      execute(() => updateCartItem(itemId, quantity), cartActionErrorMessage, forItem(itemId)),
    remove: (itemId) =>
      execute(() => removeCartItem(itemId), cartActionErrorMessage, forItem(itemId)),
    applyCoupon: (code) => execute(() => applyCoupon(code), couponErrorMessage, setCouponPending),
    removeCoupon: () => execute(() => removeCoupon(), cartActionErrorMessage, setCouponPending),
    pendingItemId,
    isCouponPending,
    isBusy: pendingItemId !== null || isCouponPending,
  }
}
