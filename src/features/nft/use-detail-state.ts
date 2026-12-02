import { useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import type { Edition, NftDetail } from '@/contracts'
import { useAddToCart } from '@/features/cart'
import { useApplyPendingFavorite, useFavorite, type FavoriteControl } from '@/features/favorites'
import { clampQuantity, isEditionSelectable, maxQuantity, pickDefaultEdition } from './edition'

export interface DetailState {
  /** Edição escolhida (ou a padrão); `null` se nada pode ser comprado. */
  edition: Edition | null
  quantity: number
  /** Limite de quantidade da edição (0 sem edição). */
  cap: number
  /** Preço unitário exibido: o da edição escolhida ou, sem edição, o de listagem. */
  unitPrice: string
  selectEdition: (editionId: string) => void
  increase: () => void
  decrease: () => void
  favorite: FavoriteControl
  isAdding: boolean
  /** Adiciona a edição e a quantidade escolhidas ao carrinho (CART-2). */
  addToCart: () => Promise<boolean>
  /** "Comprar": adiciona ao carrinho e, se o servidor aceitou, abre o carrinho. */
  buyNow: () => Promise<void>
}

/**
 * Estado de compra do detalhe (edição, quantidade, favorito, carrinho), compartilhado pelos layouts
 * desktop e mobile. Tudo que dá para derivar é derivado: a escolha do usuário é só o id da edição e a
 * quantidade pedida; o estoque que muda (nova leitura do detalhe, evento) corrige edição e
 * quantidade na hora, sem efeito de sincronização.
 */
export function useDetailState(nft: NftDetail): DetailState {
  const [chosenId, setChosenId] = useState<string | null>(null)
  const [requested, setRequested] = useState(1)
  const navigate = useNavigate()
  const favorite = useFavorite(nft.id)
  const { addToCart: addItem, isPending: isAdding } = useAddToCart()
  useApplyPendingFavorite(nft.id)

  const chosen = nft.editions.find((edition) => edition.id === chosenId)
  const edition =
    chosen !== undefined && isEditionSelectable(chosen) ? chosen : pickDefaultEdition(nft.editions)
  const quantity = clampQuantity(requested, edition)
  const cap = maxQuantity(edition)

  async function addToCart(): Promise<boolean> {
    if (edition === null) return false
    return addItem({
      nftId: nft.id,
      editionId: edition.id,
      quantity,
      nftName: nft.name,
      editionLabel: edition.label,
    })
  }

  return {
    edition,
    quantity,
    cap,
    unitPrice: edition?.price ?? nft.price,
    selectEdition: (editionId) => {
      setChosenId(editionId)
    },
    increase: () => {
      setRequested(clampQuantity(quantity + 1, edition))
    },
    decrease: () => {
      setRequested(clampQuantity(quantity - 1, edition))
    },
    favorite,
    isAdding,
    addToCart,
    buyNow: async () => {
      if (await addToCart()) await navigate({ to: '/cart' })
    },
  }
}
