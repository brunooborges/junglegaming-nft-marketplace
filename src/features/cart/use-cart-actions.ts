import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import type { Cart } from '@/contracts'
import { qk, type QueryOwner } from '@/lib/query-keys'
import { applyCoupon, removeCartItem, removeCoupon, updateCartItem } from './api'
import { cartActionErrorMessage, couponErrorMessage, shouldRefreshCart } from './errors'
import { isSameOwner, useCurrentOwner } from './owner'

export type ActionResult = { ok: true } | { ok: false; message: string }

export interface CartActions {
  /** Troca a quantidade de uma linha (CART-3). Nunca lança: o resultado diz se deu certo. */
  setQuantity: (itemId: string, quantity: number) => Promise<ActionResult>
  /** Remove uma linha (CART-4). */
  remove: (itemId: string) => Promise<ActionResult>
  /** Aplica um cupom (CART-5); a falha volta como mensagem para o campo. */
  applyCoupon: (code: string) => Promise<ActionResult>
  /** Remove o cupom (CART-6). */
  removeCoupon: () => Promise<ActionResult>
  /** Linha com uma mutação em voo (os controles dela ficam desabilitados). */
  pendingItemId: string | null
  isCouponPending: boolean
}

interface Variables {
  owner: QueryOwner
  run: () => Promise<Cart>
}

/**
 * Mutations do carrinho (ARCHITECTURE.md §7): pessimistas, a resposta do servidor vira o cache
 * (`setQueryData`) e a key da cotação muda com `cartVersion`. S7-o: o dono é capturado ao chamar e
 * comparado com o atual antes de gravar. Uma falha de estoque, linha travada ou linha inexistente
 * refaz a leitura do carrinho. As ações nunca lançam: devolvem `ActionResult`.
 */
export function useCartActions(): CartActions {
  const queryClient = useQueryClient()
  const currentOwner = useCurrentOwner()
  const [pendingItemId, setPendingItemId] = useState<string | null>(null)
  const [isCouponPending, setCouponPending] = useState(false)
  // Em ref: dois cliques no mesmo instante chegam antes de o React renderizar o estado.
  const busy = useRef(false)

  const mutation = useMutation<Cart, Error, Variables>({
    mutationFn: ({ run }) => run(),
    onSuccess: (cart, { owner }) => {
      if (!isSameOwner(owner, currentOwner())) return
      queryClient.setQueryData(qk.cart(owner), cart)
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
    if (busy.current) return { ok: false, message: 'Aguarde a atualização em andamento.' }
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
  }
}
