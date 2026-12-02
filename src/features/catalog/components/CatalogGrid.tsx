import { Skeleton } from '@/components/ui/skeleton'
import type { NftSummary } from '@/contracts'
import { NftCard } from './NftCard'

/** Cartões da primeira fileira carregam já (LCP); o resto é preguiçoso. */
const EAGER_CARDS = 3

/** Duas colunas com a da direita 32 px mais baixa (Figma mobile); três colunas retas a partir de md. */
const GRID_CLASS =
  'grid grid-cols-2 gap-x-4 gap-y-4 pb-8 md:grid-cols-3 md:gap-x-6 md:gap-y-10 md:pb-0 lg:gap-x-[34px] lg:gap-y-[76px] [&>*:nth-child(even)]:translate-y-8 md:[&>*:nth-child(even)]:translate-y-0'

interface CatalogGridProps {
  items: readonly NftSummary[]
  /** Há uma consulta nova em andamento: a grade segue visível, mais clara (`aria-busy`). */
  isBusy: boolean
}

export function CatalogGrid({ items, isBusy }: CatalogGridProps) {
  return (
    <ul
      aria-label="NFTs do catálogo"
      aria-busy={isBusy}
      className={`${GRID_CLASS} transition-opacity aria-busy:opacity-60`}
    >
      {items.map((nft, index) => (
        <li key={nft.id}>
          <NftCard nft={nft} priority={index < EAGER_CARDS} />
        </li>
      ))}
    </ul>
  )
}

/** Doze cartões de tamanho fixo (sem salto de layout) com a mesma grade do resultado. */
export function CatalogSkeleton() {
  return (
    <div role="status" aria-label="Carregando NFTs" className={GRID_CLASS}>
      {Array.from({ length: 12 }, (_, index) => (
        <div key={index} className="flex flex-col gap-3">
          <Skeleton className="aspect-square w-full rounded-[20px] lg:aspect-auto lg:h-[300px]" />
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="h-5 w-1/3" />
        </div>
      ))}
    </div>
  )
}
