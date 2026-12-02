import { useMemo } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import {
  HomePage,
  parseCatalogSearch,
  prefetchCatalog,
  type CatalogSearch,
  type CatalogSearchInput,
} from '@/features/catalog'

/**
 * Início. A URL é o estado do catálogo (docs/contracts.md §4.2): `validateSearch` sanea cada campo
 * (nunca lança) e devolve a forma canônica; a navegação por filtro empurra uma entrada no histórico
 * (voltar/avançar restaura o resultado exato) e a digitação a substitui. O loader só aquece o cache,
 * sem aguardar: um loader bloqueante mostraria o `RoutePending` a cada filtro e anularia o
 * `keepPreviousData` (S8-a).
 *
 * O roteador mescla a busca CRUA da URL com a validada (`{ ...crua, ...validada }`): uma chave que o
 * validador omite (valor padrão ou inválido) volta a aparecer com o valor cru. Por isso quem lê a busca
 * (loader e componente) normaliza de novo com `parseCatalogSearch`, que é idempotente (S8-b).
 */
export const Route = createFileRoute('/')({
  validateSearch: (search: CatalogSearchInput): CatalogSearch => parseCatalogSearch(search),
  loaderDeps: ({ search }) => parseCatalogSearch(search),
  loader: ({ context, deps }) => {
    prefetchCatalog(context.queryClient, deps)
  },
  component: Home,
})

function Home() {
  const rawSearch = Route.useSearch()
  const search = useMemo(() => parseCatalogSearch(rawSearch), [rawSearch])
  const navigate = Route.useNavigate()

  return (
    <HomePage
      search={search}
      onSearchChange={(next, options) => {
        void navigate({ search: next, replace: options?.replace ?? false, resetScroll: false })
      }}
    />
  )
}
