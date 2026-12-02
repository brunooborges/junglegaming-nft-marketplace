import { Skeleton } from '@/components/ui/skeleton'

interface DetailSkeletonProps {
  layout: 'desktop' | 'mobile'
}

/**
 * Esqueleto do detalhe com as dimensões do conteúdo (sem salto de layout): galeria, título, preço,
 * texto, pílulas e botões. O shimmer some com `prefers-reduced-motion` (`Skeleton`).
 *
 * No desktop, `lg:min-h-[1300px]` ≈ altura do detalhe carregado (hero + abas + relacionados): o
 * rodapé não salta quando o conteúdo chega (CLS 0,22 no Lighthouse, ARCHITECTURE.md §15).
 */
export function DetailSkeleton({ layout }: DetailSkeletonProps) {
  if (layout === 'mobile') {
    return (
      <div role="status" aria-label="Carregando NFT" aria-busy="true" className="flex flex-col">
        <div className="px-7 pt-[66px]">
          <Skeleton className="aspect-square w-full rounded-3xl" />
        </div>
        <div className="-mt-9 flex flex-col gap-3 rounded-t-[30px] bg-surface-card px-6 pt-6 pb-6">
          <Skeleton className="h-7 w-2/3" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-5/6" />
          <Skeleton className="mt-2 h-7 w-3/4 rounded-full" />
        </div>
      </div>
    )
  }
  return (
    <div
      role="status"
      aria-label="Carregando NFT"
      aria-busy="true"
      className="container-page flex flex-col gap-8 pt-6 pb-16 lg:min-h-[1300px] lg:flex-row lg:items-start"
    >
      <Skeleton className="aspect-square w-full max-w-[444px] rounded-md lg:size-[444px] lg:max-w-none lg:shrink-0" />
      <div className="flex flex-1 flex-col gap-4">
        <Skeleton className="h-9 w-2/3" />
        <Skeleton className="h-7 w-32" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-5/6" />
        <Skeleton className="h-7 w-64 rounded-full" />
        <Skeleton className="h-10 w-72" />
      </div>
    </div>
  )
}
