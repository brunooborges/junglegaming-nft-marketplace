import { Link } from '@tanstack/react-router'
import { Button } from '@/components/ui/button'
import type { NftDetail } from '@/contracts'
import { quantityLimitNote } from '../edition'
import { formatEth } from '../format'
import type { DetailState } from '../use-detail-state'
import { DetailsSection } from './DetailsSection'
import { EditionSelector } from './EditionSelector'
import { FavoriteButton } from './FavoriteButton'
import { Gallery } from './Gallery'
import { MetaLines } from './MetaLines'
import { QuantityStepper } from './QuantityStepper'
import { Rating } from './Rating'
import { RelatedSection } from './RelatedSection'
import { ShareLinks } from './ShareLinks'

interface DetailDesktopProps {
  nft: NftDetail
  state: DetailState
}

/** Detalhe a partir de 768 px: duas colunas (galeria | informações) em lg+, empilhado em md. */
export function DetailDesktop({ nft, state }: DetailDesktopProps) {
  const { edition, quantity, cap, isAdding } = state
  const canBuy = edition !== null

  return (
    <div className="container-page pt-6 pb-16 lg:pt-[29px]">
      <nav aria-label="Trilha de navegação" className="text-[15px] font-bold">
        <ol className="flex gap-1.5 lg:gap-[9.5px]">
          <li>
            <Link to="/" className="hover:text-text-accent">
              Início
            </Link>
          </li>
          <li aria-hidden="true">/</li>
          <li>
            <Link to="/" hash="catalogo" className="hover:text-text-accent">
              Mercado
            </Link>
          </li>
        </ol>
      </nav>

      <section
        aria-labelledby="nft-titulo"
        className="mt-4 flex flex-col gap-8 lg:mt-[8.5px] lg:flex-row lg:gap-[33px]"
      >
        <Gallery images={nft.images.length > 0 ? nft.images : [nft.image]} layout="desktop" />

        {/* Figma 70342:2770: espaçamentos fixos (nada de justify-between); medidas relativas ao topo da galeria. */}
        <div className="flex min-w-0 flex-1 flex-col gap-4 lg:gap-0">
          <div className="flex flex-col gap-3 lg:mt-px lg:gap-1.5">
            <h1 id="nft-titulo" className="text-[28px] leading-9 font-bold">
              {nft.name}
            </h1>
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-border pb-3 lg:-mb-[1.5px] lg:border-b-0 lg:pb-0">
              <p className="text-[22px] font-bold text-text-accent">{formatEth(state.unitPrice)}</p>
              <Rating rating={nft.rating} variant="stars" />
            </div>
            {/* Linha de meio pixel (primary a 62 %) com a largura do bloco de imagens, como no Figma. */}
            <div
              aria-hidden="true"
              className="hidden h-px w-[573px] max-w-full origin-top scale-y-50 bg-primary/[0.62] lg:block"
            />
          </div>

          <div className="flex flex-col gap-1 lg:mt-[10.5px] lg:gap-[8.5px]">
            <p className="text-[15px] font-bold">Sobre este NFT:</p>
            <p className="text-body leading-6 text-text-secondary">{nft.description}</p>
          </div>

          <EditionSelector
            className="lg:mt-[4.5px]"
            editions={nft.editions}
            selectedId={edition?.id ?? null}
            onSelect={state.selectEdition}
          />
          {canBuy ? null : <p className="text-body font-bold text-destructive">Esgotado</p>}

          <div className="flex flex-wrap items-start justify-between gap-4 lg:mt-[13px]">
            <QuantityStepper
              variant="inline"
              value={quantity}
              max={cap}
              disabled={!canBuy}
              limitNote={quantityLimitNote(edition)}
              onDecrease={state.decrease}
              onIncrease={state.increase}
            />
            <div className="flex gap-3 lg:gap-2">
              <Button
                type="button"
                disabled={!canBuy}
                aria-disabled={isAdding || undefined}
                aria-busy={isAdding}
                onClick={() => void state.buyNow()}
                className="h-10 w-[130px] rounded-md px-0 text-body font-bold uppercase aria-disabled:opacity-70"
              >
                Comprar
              </Button>
              <FavoriteButton favorite={state.favorite} variant="button" />
            </div>
          </div>

          <MetaLines
            nft={nft}
            className="flex flex-col gap-1 text-[15px] text-secondary lg:mt-[13px] lg:gap-[9.5px]"
          />
          <ShareLinks className="lg:mt-[7.5px]" />
        </div>
      </section>

      <DetailsSection nft={nft} />
      <RelatedSection nftId={nft.id} collectionSlug={nft.collection.slug} />
    </div>
  )
}
