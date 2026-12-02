import { createFileRoute } from '@tanstack/react-router'
import { CartPage } from '@/features/cart'

/** Carrinho: público (visitante ou usuário). Finalizar leva ao `/checkout`, que exige login. */
export const Route = createFileRoute('/cart')({
  component: CartPage,
})
