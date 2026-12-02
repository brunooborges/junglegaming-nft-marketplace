import { useQuery } from '@tanstack/react-query'
import { Skeleton } from '@/components/ui/skeleton'
import { NftCard } from '@/features/catalog'
import { relatedQueryOptions } from '../queries'

interface RelatedSectionProps {
  nftId: string
  collectionSlug: string
}

const RELATED_COUNT = 4
const GRID = 'grid grid-cols-2 gap-x-4 gap-y-6 md:grid-cols-4 md:gap-x-6'

/**
 * CAT-5: até quatro NFTs (mesma coleção, depois mesma rede), com o mesmo cartão do catálogo. É
 * complemento da página: vazio ou com falha, a seção some (um erro aqui não derruba o detalhe).
 */
export function RelatedSection({ nftId, collectionSlug }: RelatedSectionProps) {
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

  // O contrato completa com NFTs da mesma rede quando a coleção tem menos de quatro.
  const isSameCollection = data.items.every((item) => item.collection.slug === collectionSlug)
  const title = isSameCollection ? 'Mais desta coleção' : 'Você também pode gostar'

  return (
    <section aria-labelledby="relacionados-titulo" className="mt-12 flex flex-col gap-6">
      <h2
        id="relacionados-titulo"
        className="border-b border-border pb-3 text-body-lg font-bold text-text-accent"
      >
        {title}
      </h2>
      <ul aria-label={title} className={GRID}>
        {data.items.map((item) => (
          <li key={item.id}>
            <NftCard nft={item} />
          </li>
        ))}
      </ul>
    </section>
  )
}
