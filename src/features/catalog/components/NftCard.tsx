import { Link } from '@tanstack/react-router'
import { cn } from 'cn'
import type { NftSummary } from '@/contracts'
import { formatPrice } from '../format-price'

interface NftCardProps {
  nft: NftSummary
  /** Imagem acima da dobra: carrega já e com prioridade (só a primeira fileira). */
  priority?: boolean
  /** Faixa "Mais desta coleção" do detalhe: caixa mais baixa (Figma 70364:239). */
  related?: boolean
  /** Faixa "Colecionadores também viram" do carrinho (Figma 11:1278): nome e preço em 16 px. */
  inCart?: boolean
}

/**
 * Cartão do catálogo (também usado nos relacionados do detalhe). Leva a `/nft/$nftId`. Sem preço antigo nem etiqueta de raridade:
 * o contrato não tem esses campos (FG22, FG23); "Esgotado" vem do `status` real. Sem ações de hover
 * (carrinho, favorito): o detalhe é o lugar delas.
 */
export function NftCard({ nft, priority = false, related = false, inCart = false }: NftCardProps) {
  const price = formatPrice(nft.price)
  return (
    <Link
      to="/nft/$nftId"
      params={{ nftId: nft.id }}
      aria-label={`${nft.name}, ${price}`}
      className={cn(
        'group flex flex-col gap-[9px] rounded-[20px] outline-offset-4 md:gap-3 lg:gap-2',
        inCart && 'lg:gap-1.5',
      )}
    >
      <span
        className={cn(
          'relative block rounded-[20px] bg-linear-[139.5deg,var(--color-surface-card),var(--color-surface-raised)] p-1 max-md:pt-3 max-md:pb-5 lg:rounded-[15px] lg:bg-surface-card lg:bg-none lg:px-1 lg:py-[25px]',
          related && 'lg:pt-5 lg:pb-[23px]',
        )}
      >
        <img
          src={nft.image.src}
          alt={nft.image.alt}
          width={nft.image.width}
          height={nft.image.height}
          loading={priority ? 'eager' : 'lazy'}
          fetchPriority={priority ? 'high' : undefined}
          decoding="async"
          className="aspect-square w-full rounded-2xl object-cover transition-transform duration-200 group-hover:scale-[1.02] lg:rounded-[15px]"
        />
        {nft.status === 'sold_out' ? (
          <span className="absolute top-1 left-1 bg-primary px-3 py-1 text-caption font-medium text-primary-foreground lg:top-[25px] lg:left-1">
            Esgotado
          </span>
        ) : null}
      </span>
      <span className="flex flex-col px-2 md:gap-1 lg:gap-0 lg:px-0">
        <h3 className="text-[15px]/[18px] font-normal md:text-[15px]/normal lg:text-base">
          {nft.name}
        </h3>
        <span
          className={
            inCart
              ? 'mt-0.5 text-base/[18px] font-bold text-text-accent md:text-base/normal lg:text-[16px]/6'
              : 'text-base/[18px] font-bold text-text-accent md:text-base/normal lg:text-body-lg/5'
          }
        >
          {price}
        </span>
      </span>
    </Link>
  )
}
