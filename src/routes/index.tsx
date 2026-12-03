import { useMemo } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import {
  HomePage,
  parseCatalogSearch,
  prefetchCatalog,
  type CatalogSearch,
  type CatalogSearchInput,
} from '@/features/catalog'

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
