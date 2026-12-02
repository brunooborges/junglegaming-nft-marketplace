import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useRef } from 'react'
import { toast } from 'sonner'
import type { AddCartItemRequest, Cart } from '@/contracts'
import { notifyError } from '@/lib/notify'
import { qk, type QueryOwner } from '@/lib/query-keys'
import { addCartItem } from './api'
import { addToCartErrorMessage, isStockError } from './errors'
import { isSameOwner, useCurrentOwner } from './owner'

/** O que a tela sabe ao adicionar: o pedido ao servidor + os nomes para o aviso (o servidor não os devolve). */
export interface AddToCartInput extends AddCartItemRequest {
  nftName: string
  editionLabel: string
}

interface AddVariables {
  owner: QueryOwner
  input: AddToCartInput
}

export interface AddToCart {
  /** Resolve `true` se o servidor aceitou; `false` se falhou (o erro já foi anunciado). */
  addToCart: (input: AddToCartInput) => Promise<boolean>
  isPending: boolean
}

/**
 * Adiciona ao carrinho pela API real (CART-2). Pessimista (ARCHITECTURE.md §7): depende de estoque
 * no servidor, então não há patch otimista. Sucesso grava o carrinho devolvido em `qk.cart(owner)`
 * e avisa; falha explica o motivo e, se for de estoque, invalida o detalhe do NFT (o limite do
 * stepper muda). Só um pedido por vez. S7-o: o dono (usuário ou visitante) é capturado ao chamar e
 * comparado com o atual antes de gravar ou avisar.
 */
export function useAddToCart(): AddToCart {
  const queryClient = useQueryClient()
  const currentOwner = useCurrentOwner()
  // Em ref: dois cliques no mesmo instante chegam antes de o React renderizar `isPending`.
  const inFlight = useRef(false)

  const mutation = useMutation<Cart, Error, AddVariables>({
    mutationFn: ({ input }) =>
      addCartItem({ nftId: input.nftId, editionId: input.editionId, quantity: input.quantity }),

    onSuccess: (cart, { owner, input }) => {
      if (!isSameOwner(owner, currentOwner())) return
      queryClient.setQueryData(qk.cart(owner), cart)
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
      // Já anunciado em `onError`; quem chamou só precisa saber que não deu certo.
      return false
    } finally {
      inFlight.current = false
    }
  }

  return { addToCart, isPending: mutation.isPending }
}
