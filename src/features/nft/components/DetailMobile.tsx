import { useCanGoBack, useNavigate, useRouter } from '@tanstack/react-router'
import { cn } from 'cn'
import { ChevronLeft } from 'lucide-react'
import shopSrc from '@/assets/figma/icon-shop.svg'
import { MaskIcon } from '@/components/layout/MaskIcon'
import type { NftDetail } from '@/contracts'
import { quantityLimitNote } from '../edition'
import { formatEth, formatLineTotal } from '../format'
import type { DetailState } from '../use-detail-state'
import { DetailsSection } from './DetailsSection'
import { EditionSelector } from './EditionSelector'
import { FavoriteButton } from './FavoriteButton'
import { Gallery } from './Gallery'
import { MetaLines } from './MetaLines'
import { QuantityStepper } from './QuantityStepper'
import { Rating } from './Rating'
import { RelatedSection } from './RelatedSection'

interface DetailMobileProps {
  nft: NftDetail
  state: DetailState
}

/** Volta uma página; sem histórico (acesso direto pelo link) vai ao início. */
function BackButton() {
  const router = useRouter()
  const canGoBack = useCanGoBack()
  const navigate = useNavigate()
  return (
    <button
      type="button"
      aria-label="Voltar"
      onClick={() => {
        if (canGoBack) router.history.back()
        else void navigate({ to: '/' })
      }}
      className="inline-flex size-9 items-center justify-center rounded-full border border-primary/60 bg-ink/40 text-text-accent backdrop-blur-sm transition-colors hover:bg-surface-raised"
    >
      <ChevronLeft aria-hidden="true" className="size-5" />
    </button>
  )
}

/**
 * Detalhe abaixo de 768 px (Figma 15:5536): herói com a obra e os controles de voltar e favoritar,
 * folha de detalhes que a cobre por baixo e barra de compra fixa. Sem cabeçalho, rodapé nem tab bar
 * (a raiz os esconde neste tamanho). O espaço da barra é reservado no fim da página.
 */
export function DetailMobile({ nft, state }: DetailMobileProps) {
  const { edition, quantity, cap, isAdding } = state
  const canBuy = edition !== null

  return (
    <div className="flex min-h-dvh flex-col pb-52">
      {/* A folha cobre 36 px da base do herói: com miniaturas, o herói ganha esse espaço a mais. */}
      <div className={cn('relative pt-[66px] pr-[25px] pl-7', nft.images.length > 1 && 'pb-9')}>
        <div className="absolute inset-x-0 top-[23px] flex items-center justify-between pr-[25px] pl-7">
          <BackButton />
          <FavoriteButton favorite={state.favorite} variant="icon" />
        </div>
        <Gallery images={nft.images.length > 0 ? nft.images : [nft.image]} layout="mobile" />
      </div>

      <section
        aria-labelledby="nft-titulo"
        className="relative -mt-9 flex flex-col gap-3 rounded-t-[30px] bg-surface-card px-6 pt-6 pb-6"
      >
        <div className="flex items-start justify-between gap-3">
          <h1 id="nft-titulo" className="text-[20px] leading-7 font-bold">
            {nft.name}
          </h1>
          <Rating rating={nft.rating} variant="pill" />
        </div>
        <p className="text-[14px] leading-6 text-text-secondary">{nft.description}</p>
        <EditionSelector
          editions={nft.editions}
          selectedId={edition?.id ?? null}
          onSelect={state.selectEdition}
        />
        {canBuy ? null : <p className="text-body font-bold text-destructive">Esgotado</p>}
        <MetaLines
          nft={nft}
          className="mt-1 flex flex-col gap-[9.5px] text-[15px] text-secondary"
        />
      </section>

      <div className="px-6">
        <DetailsSection nft={nft} />
        <RelatedSection nftId={nft.id} collectionSlug={nft.collection.slug} />
      </div>

      <section
        aria-label="Comprar"
        className="fixed inset-x-0 bottom-0 z-30 flex flex-col gap-5 rounded-t-[40px] bg-surface-card px-6 pt-5 pb-[max(2.125rem,env(safe-area-inset-bottom))] shadow-[0_0_10px_rgb(10_6_4/0.45)]"
      >
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="text-[15px] font-medium text-text-secondary">Qtd.</span>
            <QuantityStepper
              variant="bar"
              value={quantity}
              max={cap}
              disabled={!canBuy}
              limitNote={quantityLimitNote(edition)}
              onDecrease={state.decrease}
              onIncrease={state.increase}
            />
          </div>
          <p className="text-[20px] font-bold text-text-accent">
            {canBuy ? formatLineTotal(state.unitPrice, quantity) : formatEth(state.unitPrice)}
          </p>
        </div>
        <div className="flex items-center gap-4">
          <button
            type="button"
            disabled={!canBuy}
            aria-disabled={isAdding || undefined}
            aria-busy={isAdding}
            onClick={() => void state.buyNow()}
            className="h-[60px] w-[196px] rounded-full bg-linear-[100deg,#d28a4c,rgb(210_138_76/0.8)] text-[16px] font-bold text-primary-foreground transition-opacity disabled:cursor-not-allowed disabled:opacity-50 aria-disabled:opacity-70"
          >
            Comprar NFT
          </button>
          <button
            type="button"
            aria-label="Adicionar ao carrinho"
            disabled={!canBuy}
            aria-disabled={isAdding || undefined}
            aria-busy={isAdding}
            onClick={() => void state.addToCart()}
            className="inline-flex size-[60px] items-center justify-center rounded-full border border-border bg-surface-raised text-secondary transition-colors hover:bg-surface-dark disabled:cursor-not-allowed disabled:opacity-50 aria-disabled:opacity-70"
          >
            <MaskIcon src={shopSrc} className="size-5" />
          </button>
        </div>
      </section>
    </div>
  )
}
