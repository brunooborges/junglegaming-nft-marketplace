import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useRef } from 'react'
import { toast } from 'sonner'
import type { AddCartItemRequest, Cart } from '@/contracts'
import { notifyError } from '@/lib/notify'
import { qk, type QueryOwner } from '@/lib/query-keys'
import { addCartItem } from './api'
import { storeCart } from './cart-cache'
import { addToCartErrorMessage, isStockError } from './errors'
import { isSameOwner, useCurrentOwner } from './owner'

export interface AddToCartInput extends AddCartItemRequest {
  nftName: string
  editionLabel: string
}

interface AddVariables {
  owner: QueryOwner
  input: AddToCartInput
}

export interface AddToCart {
  addToCart: (input: AddToCartInput) => Promise<boolean>
  isPending: boolean
}

export function useAddToCart(): AddToCart {
  const queryClient = useQueryClient()
  const currentOwner = useCurrentOwner()

  const inFlight = useRef(false)

  const mutation = useMutation<Cart, Error, AddVariables>({
    mutationFn: ({ input }) =>
      addCartItem({ nftId: input.nftId, editionId: input.editionId, quantity: input.quantity }),

    onSuccess: async (cart, { owner, input }) => {
      if (!isSameOwner(owner, currentOwner())) return
      await storeCart(queryClient, owner, cart)
      toast.success(
        `Adicionado ao carrinho: ${input.nftName}, edição ${input.editionLabel} × ${String(input.quantity)}.`,
      )
    },

    onError: (error, { owner, input }) => {
      if (!isSameOwner(owner, currentOwner())) return
      if (isStockError(error)) {
        void queryClient.invalidateQueries({ queryKey: qk.nft.detail(input.nftId) })
      }
      notifyError(addToCartErrorMessage(error))
    },
  })

  async function addToCart(input: AddToCartInput): Promise<boolean> {
    if (inFlight.current) return false
    inFlight.current = true
    try {
      await mutation.mutateAsync({ owner: currentOwner(), input })
      return true
    } catch {
      return false
    } finally {
      inFlight.current = false
    }
  }

  return { addToCart, isPending: mutation.isPending }
}
