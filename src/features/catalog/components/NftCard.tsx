import { Link } from '@tanstack/react-router'
import { linkTo } from '@/components/layout/nav'
import type { NftSummary } from '@/contracts'
import { nftPath } from '@/lib/paths'
import { formatPrice } from '../format-price'

interface NftCardProps {
  nft: NftSummary
  /** Imagem acima da dobra: carrega já e com prioridade (só a primeira fileira). */
  priority?: boolean
}

/**
 * Cartão do catálogo. Leva ao detalhe (rota do Passo 9). Sem preço antigo nem etiqueta de raridade:
 * o contrato não tem esses campos (FG22, FG23); "Esgotado" vem do `status` real. Ações de hover
 * (carrinho, favorito) são dos Passos 9 e 11.
 */
export function NftCard({ nft, priority = false }: NftCardProps) {
  const price = formatPrice(nft.price)
  return (
    <Link
      to={linkTo(nftPath(nft.id))}
      aria-label={`${nft.name}, ${price}`}
      className="group flex flex-col gap-3 rounded-[20px] outline-offset-4"
    >
      <span className="relative block rounded-[20px] bg-linear-[139.5deg,var(--color-surface-card),var(--color-surface-raised)] p-1 lg:rounded-[15px] lg:bg-surface-card lg:bg-none lg:p-[25px]">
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
          <span className="absolute top-1 left-1 bg-primary px-3 py-1 text-caption font-medium text-primary-foreground lg:top-[25px] lg:left-[25px]">
            Esgotado
          </span>
        ) : null}
      </span>
      <span className="flex flex-col gap-1 px-2 lg:px-0">
        <h3 className="text-[15px] font-normal lg:text-base">{nft.name}</h3>
        <span className="text-base font-bold text-text-accent lg:text-body-lg">{price}</span>
      </span>
    </Link>
  )
}
