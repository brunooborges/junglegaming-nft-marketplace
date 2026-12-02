import { Skeleton } from '@/components/ui/skeleton'

/** Router `defaultPendingComponent`: fixed-size skeleton blocks (no layout shift). */
export function RoutePending() {
  return (
    <div
      role="status"
      aria-label="Carregando"
      aria-busy="true"
      className="container-page flex flex-col gap-6 py-12"
    >
      <Skeleton className="h-10 w-2/3 max-w-md" />
      <Skeleton className="h-4 w-full max-w-2xl" />
      <Skeleton className="h-4 w-5/6 max-w-xl" />
      <Skeleton className="h-64 w-full" />
    </div>
  )
}
