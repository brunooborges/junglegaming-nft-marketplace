import { useQuery } from '@tanstack/react-query'
import { cn } from 'cn'
import { Skeleton } from '@/components/ui/skeleton'
import { NftCard } from '@/features/catalog'
import { relatedQueryOptions } from '../queries'
import { SECTION_HEADING } from './section-heading'

interface RelatedSectionProps {
  nftId: string
  /** Sem ela o título é escolhido pelos itens devolvidos ("Mais desta coleção" ou "Você também pode gostar"). */
  collectionSlug?: string
  /** Título fixo da seção (o carrinho usa "Colecionadores também viram"). */
  title?: string
  /** Seção do carrinho (Figma 11:1278): cartões do carrinho e 32 px entre o título e a faixa. */
  inCart?: boolean
}

const RELATED_COUNT = 4
// Figma: cartões de 219,5 px com 26 px de intervalo, alinhados à esquerda (a faixa tem 5; o contrato devolve até 4).
const GRID =
  'grid grid-cols-2 gap-x-4 gap-y-6 md:grid-cols-4 md:gap-x-6 min-[78rem]:grid-cols-[repeat(4,219.5px)] min-[78rem]:gap-x-[26px]'

/**
 * CAT-5: até quatro NFTs (mesma coleção, depois mesma rede), com o mesmo cartão do catálogo. É
 * complemento da página: vazio ou com falha, a seção some (um erro aqui não derruba o detalhe).
 */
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

  // O contrato completa com NFTs da mesma rede quando a coleção tem menos de quatro.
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
