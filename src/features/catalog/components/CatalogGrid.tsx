import { Skeleton } from '@/components/ui/skeleton'
import type { NftSummary } from '@/contracts'
import { NftCard } from './NftCard'

const EAGER_CARDS = 3

const GRID_CLASS =
  'grid grid-cols-2 gap-x-4 gap-y-8 pb-8 md:grid-cols-3 md:gap-x-6 md:gap-y-10 md:pb-0 lg:gap-x-[48.5px] lg:gap-y-[72px] [&>*:nth-child(even)]:translate-y-8 md:[&>*:nth-child(even)]:translate-y-0'

interface CatalogGridProps {
  items: readonly NftSummary[]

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
