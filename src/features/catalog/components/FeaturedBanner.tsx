import { Link } from '@tanstack/react-router'
import { linkTo } from '@/components/layout/nav'
import type { NftSummary } from '@/contracts'
import { nftPath } from '@/lib/paths'
import { formatPrice } from '../format-price'

interface FeaturedBannerProps {
  nft: NftSummary
}

/**
 * "NFT em destaque" (CAT-2 `featured`), na barra lateral do desktop. O Figma mostra "OFERTA
 * LIMITADA" sobre a obra; aqui entram o nome e o preço reais do item (FG21): o contrato não tem
 * oferta nem prazo, e o texto prometeria o que o dado não sustenta.
 */
export function FeaturedBanner({ nft }: FeaturedBannerProps) {
  return (
    <Link
      to={linkTo(nftPath(nft.id))}
      aria-label={`NFT em destaque: ${nft.name}, ${formatPrice(nft.price)}`}
      className="group relative flex flex-col gap-3 overflow-hidden rounded-lg bg-linear-[180deg,rgb(210_138_76/0.1),rgb(210_138_76/0.03)] pt-5"
    >
      <span className="px-5 text-heading font-bold text-text-accent">NFT EM DESTAQUE</span>
      <span className="px-5 text-body-lg font-bold">{nft.name}</span>
      <span className="px-5 text-body-lg font-bold text-text-accent">{formatPrice(nft.price)}</span>
      <img
        src={nft.image.src}
        alt={nft.image.alt}
        width={nft.image.width}
        height={nft.image.height}
        loading="lazy"
        decoding="async"
        className="mt-2 aspect-square w-full rounded-[22px] object-cover transition-transform duration-200 group-hover:scale-[1.02]"
      />
    </Link>
  )
}
