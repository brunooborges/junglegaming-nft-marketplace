import { useState } from 'react'
import type { Cart } from '@/contracts'
import { diffCarts, type CartChange } from './cart-changes'

export interface CartNotices {
  notices: CartChange[]
  dismiss: () => void
}

/**
 * Avisos de mudança de preço ou disponibilidade vistos nesta tela (S11): compara cada leitura nova do
 * carrinho (a que o `nft.updated` invalida e refaz) com a anterior do MESMO dono. Padrão "ajustar o
 * estado durante o render" (sem efeito de sincronização). Um dono diferente (login, logout) zera tudo.
 */
/** `null` quando o dono é outro (login ou logout entre as leituras): nada a comparar. */
function changesBetween(previous: Cart, next: Cart): CartChange[] | null {
  return previous.owner.id === next.owner.id ? diffCarts(previous, next) : null
}

export function useCartNotices(cart: Cart | undefined): CartNotices {
  const [seen, setSeen] = useState<Cart | undefined>(cart)
  const [notices, setNotices] = useState<CartChange[]>([])

  if (cart !== seen) {
    setSeen(cart)
    const changes = seen !== undefined && cart !== undefined ? changesBetween(seen, cart) : null
    if (changes === null) setNotices([])
    else if (changes.length > 0) setNotices(changes)
  }

  return {
    notices,
    dismiss: () => {
      setNotices([])
    },
  }
}
