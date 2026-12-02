import { createFileRoute } from '@tanstack/react-router'
import { CartPage, useCart } from '@/features/cart'
import { RelatedSection } from '@/features/nft'

/** Carrinho: público (visitante ou usuário). Finalizar leva ao `/checkout`, que exige login. */
export const Route = createFileRoute('/cart')({
  component: CartRoute,
})

/** "Colecionadores também viram": os relacionados (CAT-5) do primeiro item do carrinho (FG35). */
function CartRoute() {
  const firstItem = useCart().data?.items[0]
  return (
    <CartPage
      related={
        firstItem === undefined ? null : (
          <RelatedSection nftId={firstItem.nftId} title="Colecionadores também viram" inCart />
        )
      }
    />
  )
}
