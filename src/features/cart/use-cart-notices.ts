import { useState } from 'react'
import type { Cart } from '@/contracts'
import { diffCarts, type CartChange } from './cart-changes'

export interface CartNotices {
  notices: CartChange[]
  dismiss: () => void
}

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
