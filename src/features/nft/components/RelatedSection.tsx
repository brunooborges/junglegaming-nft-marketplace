import { useQuery } from '@tanstack/react-query'
import { cn } from '@/lib/utils'
import { Skeleton } from '@/components/ui/skeleton'
import { NftCard } from '@/features/catalog'
import { relatedQueryOptions } from '../queries'
import { SECTION_HEADING } from './section-heading'

interface RelatedSectionProps {
  nftId: string

  collectionSlug?: string

  title?: string

  inCart?: boolean
}

const RELATED_COUNT = 4

const GRID =
  'grid grid-cols-2 gap-x-4 gap-y-6 md:grid-cols-4 md:gap-x-6 min-[78rem]:grid-cols-[repeat(4,219.5px)] min-[78rem]:gap-x-[26px]'

export function RelatedSection({
  nftId,
  collectionSlug,
  title: fixedTitle,
  inCart = false,
}: RelatedSectionProps) {
  const { data, isPending } = useQuery(relatedQueryOptions(nftId))

  if (isPending) {
    return (
      <section className="mt-12 flex flex-col gap-6">
        <Skeleton className="h-7 w-48" />
        <div role="status" aria-label="Carregando relacionados" className={GRID}>
          {Array.from({ length: RELATED_COUNT }, (_, index) => (
            <div key={index} className="flex flex-col gap-3">
              <Skeleton className="aspect-square w-full rounded-[20px]" />
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-5 w-1/3" />
            </div>
          ))}
        </div>
      </section>
    )
  }
  if (data === undefined || data.items.length === 0) return null

  const isSameCollection = data.items.every((item) => item.collection.slug === collectionSlug)
  const title = fixedTitle ?? (isSameCollection ? 'Mais desta coleção' : 'Você também pode gostar')

  return (
    <section
      aria-labelledby="relacionados-titulo"
      className={cn('mt-12 flex flex-col gap-6 lg:mt-[90px]', inCart && 'lg:gap-8')}
    >
      <h2 id="relacionados-titulo" className={SECTION_HEADING}>
        {title}
      </h2>
      <ul aria-label={title} className={GRID}>
        {data.items.map((item) => (
          <li key={item.id}>
            <NftCard nft={item} related inCart={inCart} />
          </li>
        ))}
      </ul>
    </section>
  )
}
