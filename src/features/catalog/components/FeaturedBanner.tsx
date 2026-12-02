import { Link } from '@tanstack/react-router'
import type { NftSummary } from '@/contracts'
import { formatPrice } from '../format-price'

interface FeaturedBannerProps {
  nft: NftSummary
}

/**
 * "NFT em destaque" (CAT-2 `featured`), na barra lateral do desktop: 310x470 do Figma (70485:381).
 * O Figma escreve "OFERTA LIMITADA" sobre a obra; aqui entra o nome real do item e o preço vai em
 * uma etiqueta sobre a obra (FG21): o contrato não tem oferta nem prazo, e o texto prometeria o
 * que o dado não sustenta.
 */
export function FeaturedBanner({ nft }: FeaturedBannerProps) {
  const price = formatPrice(nft.price)
  return (
    <Link
      to="/nft/$nftId"
      params={{ nftId: nft.id }}
      aria-label={`NFT em destaque: ${nft.name}, ${price}`}
      className="group relative flex h-[470px] flex-col overflow-hidden bg-linear-[180deg,rgb(210_138_76/0.1),rgb(210_138_76/0.03)] pt-6"
    >
      <span className="px-5 text-heading font-bold text-text-accent">NFT EM DESTAQUE</span>
      <span className="mt-[11px] truncate px-5 text-center text-[22px]/7 font-bold">
        {nft.name}
      </span>
      <span className="relative mt-[9px] min-h-0 flex-1">
        <img
          src={nft.image.src}
          alt={nft.image.alt}
          width={nft.image.width}
          height={nft.image.height}
          loading="lazy"
          decoding="async"
          className="size-full rounded-[22px] object-cover transition-transform duration-200 group-hover:scale-[1.02]"
        />
        <span className="absolute bottom-4 left-4 rounded-md bg-ink/85 px-3 py-1 text-body-lg font-bold text-text-accent">
          {price}
        </span>
      </span>
    </Link>
  )
}
