import { createFileRoute } from '@tanstack/react-router'
import { CartPage, useCart } from '@/features/cart'
import { RelatedSection } from '@/features/nft'

export const Route = createFileRoute('/cart')({
  component: CartRoute,
})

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
